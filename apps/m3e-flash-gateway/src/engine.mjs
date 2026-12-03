import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { markdownToContent, normalize, hash } from './structure.mjs';
import { terminal } from './store.mjs';
import {planMedia,partSource,mergeContents,contentMarkdown} from './media.mjs';
import {providerFailure} from './diagnostics.mjs';
import {isPdfInput, MAX_SOURCE_CHARACTERS, readVerifiedSource, SourceError} from './input-content.mjs';

const TYPES=['topic','text','url','document','image','audio','video'];
const MAX_BYTES=200*1024*1024;
export function validateInput(input) {
  if(!input || !input.source || !TYPES.includes(input.source.type)) throw new Error('invalid_source_type');
  const s=input.source;
  if(['topic','text'].includes(s.type) && (typeof s.text!=='string'||!s.text.trim()||s.text.length>2_000_000)) throw new Error('invalid_text');
  if(s.type==='url' || s.url) { const u=new URL(s.url); if(!['https:','http:'].includes(u.protocol)||u.username||u.password||u.hostname==='localhost'||/^(127\.|10\.|192\.168\.|169\.254\.|\[)/.test(u.hostname)) throw new Error('invalid_url'); }
  const files=[...(!['topic','text','url'].includes(s.type)&&!s.url?[s]:[]),...(input.attachments||[])];
  if(files.length>10 || (input.attachments && !Array.isArray(input.attachments))) throw new Error('invalid_attachments');
  let total=0;
  for(const f of files) {
    if(!['document','image','audio','video'].includes(f.type)||typeof f.filename!=='string'||!f.filename||/[\/\\\0]/.test(f.filename)||typeof f.mime_type!=='string'||typeof f.base64!=='string'||!/^[a-zA-Z0-9+/]*={0,2}$/.test(f.base64)) throw new Error('invalid_file');
    const size=Buffer.byteLength(f.base64,'base64'); total+=size;
    if(!size || size>MAX_BYTES || (f.type==='image' && size>15*1024*1024)) throw new Error('file_size_limit');
    if(f.type==='image'&&!f.mime_type.startsWith('image/')) throw new Error('invalid_image_mime');
    if(f.type==='audio'&&!f.mime_type.startsWith('audio/')) throw new Error('invalid_audio_mime');
    if(f.type==='video'&&!f.mime_type.startsWith('video/')) throw new Error('invalid_video_mime');
  }
  if(total>MAX_BYTES) throw new Error('file_size_limit');
  if((input.attachments||[]).some(f=>['audio','video'].includes(f.type))) throw new Error('media_must_be_primary_source');
  if(['audio','video'].includes(s.type) && input.attachments?.length) throw new Error('media_does_not_accept_attachments');
  if(input.provider_copy!==undefined&&!['keep','delete'].includes(input.provider_copy)) throw new Error('invalid_provider_copy');
  return {source:s,...input.attachments?.length?{attachments:input.attachments}:{},language:input.language||'ja',model:input.model==='powerful'?'powerful':'instant',instruction:typeof input.instruction==='string'?input.instruction:'', title:typeof input.title==='string'?input.title:'',...input.provider_copy==='delete'?{provider_copy:'delete'}:{}};
}
export function publicJob(j) {
  return {job_id:j.id,state:terminal.has(j.phase)?j.phase:'processing',stage:j.phase,created_at:new Date(j.created_at).toISOString(),deadline_at:new Date(j.deadline).toISOString(),failure_class:j.failure_class||null,...j.input_verification?{input_verification:j.input_verification}:{},...j.diagnostic?{diagnostic:j.diagnostic}:{},...j.phase==='succeeded'?{title:j.result_title,node_count:j.node_count,...j.provider_copy==='deleted'?{}:{map_url:`https://mapify.so/ja/app/${j.saved_file_id}`},...j.provider_copy?{provider_copy:j.provider_copy}:{}}:{}};
}
const needsTextVerification = source => source.type === 'url' || (source.type === 'document' && Boolean(source.url)) || isPdfInput(source);
const needsVerification = input => [input.source, ...(input.attachments ?? [])].some(needsTextVerification);

export class Engine {
  constructor(store,rpc,options={}){this.store=store;this.rpc=rpc;this.busy=new Set();this.planMedia=options.planMedia||planMedia;this.readVerifiedSource=options.readVerifiedSource||readVerifiedSource;}
  artifact(j,name,data) { const dir=path.join(this.store.dir,'artifacts',j.id);fs.mkdirSync(dir,{recursive:true,mode:0o700});const p=path.join(dir,name);fs.writeFileSync(p,typeof data==='string'?data:JSON.stringify(data,null,2),{mode:0o600});return p; }
  read(j,name) {return JSON.parse(fs.readFileSync(path.join(this.store.dir,'artifacts',j.id,name),'utf8'));}
  async call(action,body) {const r=await this.rpc(action,body),error=providerFailure(r,action);if(error)throw error;return r.data;}
  async operate(id,lease,action) {
    let j=this.store.get(id);
    if(this.busy.has(id)) throw new Error('operation_in_progress');
    if(j.lease_token!==lease||terminal.has(j.phase)) throw new Error('stale_lease');
    const allowed={queued:'prepare',prepared:'submit',observing:'poll',generated:'save',saved:'resolve',resolved:'fetch',fetched:'verify'};
    if(allowed[j.phase]!==action)throw new Error('invalid_operation_for_phase');
    this.busy.add(id);
    let outcome='ready',reason=null;
    try {
      if(action==='prepare') await this.prepare(j);
      else if (needsVerification(j.input) && j.input_verification?.status !== 'verified') {
        throw new SourceError('source_verification_required');
      }
      if(action==='submit') {
        const part=j.media?.parts[j.media.current];
        if(part?part.submit_attempts:j.attempts.submit) { outcome='ready';reason='submission_not_repeated'; }
        else {
          if(part)part.submit_attempts=1;else j.attempts.submit=1;this.store.save(j);this.store.event(j.id,'submit_intent',{task_id:part?.task_id||j.task_id});
          try { const r=await this.call(j.prepared.method,j.prepared.payload);this.artifact(j,part?`media-submit-${part.index}.json`:'submit.json',r); }
          catch(e){ if(e.message==='auth_required'||e.message==='upstream_rejected')throw e;reason='submission_acceptance_uncertain';j.diagnostic={stage:action,kind:e.message,...e.detail,acceptance:'unknown',next_action:'observe_existing_task',safe_to_resubmit:false};this.artifact(j,'submit-error.json',j.diagnostic); }
        }
      }
      if(action==='poll') {
        const part=j.media?.parts[j.media.current],taskId=part?.task_id||j.task_id;
        const r=await this.call('query',{taskId});const tasks=r?.data?.tasks;
        if(!Array.isArray(tasks))throw new Error('upstream_schema_changed');
        if(!tasks.length)outcome='wait';
        else {
          if(tasks.length!==1 || (tasks[0].taskId && tasks[0].taskId!==taskId) || (tasks[0].id && tasks[0].id!==taskId))throw new Error('task_identity_mismatch');
          const task=tasks[0]; const status=task.agenticStatus||task.status||task.metadata?.status;
          this.artifact(j,'task.json',task);
          if(status==='error'||status==='failed')throw new Error('upstream_rejected');
          if(['waiting_clarify','waiting_route'].includes(status))throw new Error('upstream_requires_input');
          if(status==='completed' && typeof task.textContent==='string' && task.textContent.trim()) {
            if(part){
              const filename=`media-content-${part.index}.json`;
              if(!part.completed){const content=markdownToContent(task.textContent);normalize(content);this.artifact(j,filename,content);this.artifact(j,`media-generated-${part.index}.md`,task.textContent);part.structure_hash=hash(normalize(content));part.generated_hash=hash(task.textContent);part.completed=true;}
              if(j.media.current<j.media.parts.length-1){outcome='next';reason='continue_processing';}
              else {
                const contents=j.media.parts.map(p=>{if(!p.completed)throw new Error('media_incomplete');const c=this.read(j,`media-content-${p.index}.json`);if(hash(normalize(c))!==p.structure_hash)throw new Error('media_segment_corrupted');return c;});
                const title=j.input.title||path.parse(j.input.source.filename).name;
                const content=mergeContents(contents,title,j.id),markdown=contentMarkdown(content);
                this.artifact(j,'merged-content.json',content);this.artifact(j,'generated.md',markdown);this.artifact(j,'task.json',{taskId:j.task_id,agenticStatus:'completed',textContent:markdown,server_merged:true});j.generated_hash=hash(markdown);j.diagnostic=undefined;
              }
            } else {this.artifact(j,'generated.md',task.textContent);j.generated_hash=hash(task.textContent);j.diagnostic=undefined;}
          }
          else outcome='wait';
        }
      }
      if(action==='save') {
        if(!j.expected_hash) {
          const task=this.read(j,'task.json');
          const content=j.media?this.read(j,'merged-content.json'):markdownToContent(task.textContent);const graph=normalize(content);
          j.expected_hash=hash(graph);j.result_title=graph.nodes[0].title;
          const metadata={title:j.input.title||j.result_title,isSharing:false,layout:'map',defaultLayout:'map',generateInfo:{currentMode:'ask-agentic',actualMode:j.input.source.type,taskId:j.task_id,m3eFlashJobId:j.id,filename:j.id+'__'+(j.input.source.filename||j.input.source.type)},m3eFlash:{jobId:j.id,taskId:j.task_id,sourceHash:j.input_hash,generatedHash:j.generated_hash,structureHash:j.expected_hash}};
          this.artifact(j,'expected-content.json',content);this.artifact(j,'expected-metadata.json',metadata);this.store.save(j);
        }
        const content=this.read(j,'expected-content.json'),metadata=this.read(j,'expected-metadata.json');
        const chatlog={id:j.saved_file_id,name:j.result_title,version:'1.0.0',messages:[],isMindMapReady:true,generateStep:-1,isRegenerate:false,generateInfo:metadata.generateInfo,relatedFile:{content,metadata:{dataStructureVersion:'2'},resources:[]}};
        this.artifact(j,'expected-chatlog.json',chatlog);
        const r=await this.call('save',{fileId:j.saved_file_id,content,metadata,chatlog});
        this.artifact(j,'save-receipt.json',r);
      }
      if(action==='resolve') {
        const r=await this.call('history',{});const files=r?.data?.files||r?.data;
        if(!Array.isArray(files))throw new Error('upstream_schema_changed');
        const matches=files.filter(f=>f.id===j.saved_file_id);
        if(matches.length>1)throw new Error('ambiguous_identity');
        if(!matches.length)outcome='wait';
        else {const meta=await this.call('download',{fileId:j.saved_file_id,subFilename:'metadata.json'});if(meta?.generateInfo?.filename!==j.id+'__'+(j.input.source.filename||j.input.source.type))throw new Error('artifact_identity_mismatch');this.artifact(j,'metadata.json',meta);}
      }
      if(action==='fetch') {const content=await this.call('download',{fileId:j.saved_file_id,subFilename:'content.json'});normalize(content);this.artifact(j,'content.json',content);}
      // A repeated verify after the provider copy was deleted has nothing left to download; the verified result stands.
      if(action==='verify'&&!(j.verified&&j.provider_copy)) {
        const chatlog=await this.call('download',{fileId:j.saved_file_id,subFilename:'chatlog.json'});this.artifact(j,'chatlog.json',chatlog);
        const checks={identity_match:chatlog?.id===j.saved_file_id,ready:chatlog?.isMindMapReady===true,expected_hash:j.expected_hash};
        try{checks.chatlog_hash=hash(normalize(chatlog?.relatedFile?.content));}catch{checks.chatlog_hash=null;}
        const graph=normalize(this.read(j,'content.json'));checks.content_hash=hash(graph);
        this.artifact(j,'verification.json',checks);
        if(!checks.identity_match||!checks.ready||checks.chatlog_hash!==checks.expected_hash||checks.content_hash!==checks.expected_hash){const e=new Error('content_verification_failed');e.detail={...checks,reverify_available:true,next_action:'reverify_existing_result',safe_to_resubmit:false};throw e;}
        const task=this.read(j,'task.json');if(hash(task.textContent)!==j.generated_hash)throw new Error('generation_verification_failed');
        j.node_count=graph.nodes.length;this.artifact(j,'structure.json',graph);j.verified=true;
        this.artifact(j,'provenance.json',{job_id:j.id,task_id:j.task_id,saved_file_id:j.saved_file_id,input_hash:j.input_hash,generated_hash:j.generated_hash,structure_hash:j.expected_hash,verified_at:new Date().toISOString(),mapping:'client_assigned_saved_id_and_roundtrip_content_verification',provider:'Mapify',note:j.media?'Mapify generated each source interval; Flash preserved each hierarchy under one root and verified the saved map.':'Mapify generated markdown; Flash serialized it to a Mapify map and downloaded content.json for verification.',...(j.media?{server_processing:{policy:j.media.policy,max_seconds:j.media.max_seconds,reencoded:false,coverage_verified:j.media.coverage_verified,packet_count:j.media.packet_count,parts:j.media.parts.map(p=>({index:p.index,task_id:p.task_id,duration_seconds:p.duration_seconds,source_sha256:p.sha256,generated_hash:p.generated_hash,structure_hash:p.structure_hash}))}}:{})});
        if(j.input.provider_copy==='delete') {
          // Mapify keeps at most 1,000 saved maps per account. The verified structure is already stored here, so a
          // failed delete leaves the job succeeded and is reported, not retried.
          this.store.save(j);
          try{await this.call('delete',{fileId:j.saved_file_id});j.provider_copy='deleted';}
          catch(e){j.provider_copy='delete_failed';this.artifact(j,'delete-error.json',{kind:e.message,...e.detail});}
        }
      }
    }catch(e){
      reason=e.message;j.diagnostic={stage:action,kind:reason,...e.detail,safe_to_resubmit:false};if(e.detail)this.artifact(j,action+'-error.json',j.diagnostic);
      if(e instanceof SourceError || ['auth_required','upstream_rejected'].includes(reason))outcome='failed';
      else if(/^(media_|invalid_media|unsupported_media|unsupported_audio)/.test(reason))outcome='indeterminate';
      else if(['upstream_requires_input','task_identity_mismatch','artifact_identity_mismatch','content_verification_failed','generation_verification_failed','ambiguous_identity','invalid_generated_content','no_hierarchical_structure','empty_heading','invalid_topic','invalid_sheets','empty_structure'].includes(reason))outcome='indeterminate';
      else outcome='wait';
    }finally{this.busy.delete(id);}
    j.stage_attempts++;
    const observation={id:crypto.randomUUID(),action,outcome,reason,at:Date.now()};j.observation=observation;this.store.save(j);this.store.event(id,'observation',observation);
    return {job_id:id,lease_token:lease,phase:j.phase,outcome,reason,observation_id:observation.id,attempt:j.stage_attempts,deadline:j.deadline};
  }
  async prepare(j) {
    const auth=await this.rpc('auth',{});if(!auth.authenticated)throw new Error([401,403].includes(auth.upstream_status)?'auth_required':'provider_unavailable');
    if(!j.media){const media=await this.planMedia(j,this.store.dir);if(media){j.media=media;j.deadline=Math.max(j.deadline,j.created_at+(media.parts.length*30+10)*60*1000);this.store.save(j);}}
    const {attachments=[],language,model,instruction}=j.input;
    const s=j.media?partSource(j,this.store.dir):j.input.source;
    const modelName=model==='powerful'?'v3-powerful':'v3-instant';
    const media=['audio','video'].includes(s.type);
    let files=[],images=[];
    if(media) {
      const payload={taskId:j.media?.parts[j.media.current]?.task_id||j.task_id,model:modelName,language,taskMode:s.type==='video'?'youtube':'audio',mimeType:s.mime_type,customPrompt:instruction||undefined};
      if(s.url){await this.call('prepare-video-link',{url:s.url});payload.link=s.url;payload.linkType='video';}
      else {const r=await this.call('upload-media',{filename:j.id+'__'+s.filename,mimeType:s.mime_type,base64:s.base64});if(!r?.data?.fileId)throw new Error('upstream_schema_changed');payload.fileId=r.data.fileId;payload.fileHash=r.data.fileId;if(Number.isFinite(s.duration_seconds))payload.duration=s.duration_seconds;}
      j.prepared={method:'submit-media',payload};return;
    }
    const verified = [];
    const blocks = [];
    let characters = 0;
    for(const f of [...(['url','document','image'].includes(s.type)?[s]:[]),...attachments]) {
      if (needsTextVerification(f)) {
        const { text, kind, pages, bytes } = await this.readVerifiedSource(f);
        characters += text.length;
        if (characters > MAX_SOURCE_CHARACTERS) throw new SourceError('source_incomplete', { reason: 'text_size_limit' });
        blocks.push(text);
        verified.push({ kind, bytes, characters: text.length, ...(pages !== undefined ? { pages } : {}) });
        continue;
      }
      if(f.type==='image')images.push({imageId:crypto.randomUUID(),filename:j.id+'__'+f.filename,mimeType:f.mime_type,dataUrl:`data:${f.mime_type};base64,${f.base64}`});
      else {const r=await this.call('upload-document',{filename:j.id+'__'+f.filename,mimeType:f.mime_type,base64:f.base64});if(!r?.data?.fileId)throw new Error('upstream_schema_changed');files.push({fileId:r.data.fileId,filename:j.id+'__'+f.filename,mimeType:f.mime_type,pages:r.data.fileInfo?.totalPages,source:'local'});}
    }
    const query=s.type==='topic'?`${s.text}\nこのテーマのマインドマップを生成してください。一般的な範囲で適切に分類し、追加質問はせず、見出しと階層付き箇条書きで具体例まで整理してください。`:s.type==='text'?`次の文章をマインドマップに構造化してください。\n\n${s.text}`:'提供された資料の内容をマインドマップに構造化してください。追加質問は不要です。';
    const references = blocks.map((text, index) => `[Source ${index + 1}]\n${text}`);
    const prompt = [query, instruction, ...references].filter(Boolean).join('\n\n');
    if (verified.length && prompt.length > MAX_SOURCE_CHARACTERS) throw new SourceError('source_incomplete', { reason: 'text_size_limit' });
    if (verified.length) j.input_verification = { status: 'verified', sources: verified };
    j.prepared={method:'submit',payload:{taskId:j.task_id,query:prompt,model:modelName,language,attachments:{files,images},webSearchEnabled:false}};
  }
  commit(id,lease,observationId,next,reason) {
    const j=this.store.get(id);if(j.lease_token!==lease||terminal.has(j.phase)||this.busy.has(id))throw new Error('stale_lease');
    const deadline=reason==='deadline_exceeded' && Date.now()>=j.deadline;
    if(!deadline && j.observation?.id!==observationId)throw new Error('stale_observation');
    const advance={queued:'prepared',prepared:'observing',observing:'generated',generated:'saved',saved:'resolved',resolved:'fetched',fetched:'succeeded'};
    if(next==='succeeded'&&(!j.verified||j.phase!=='fetched'||j.observation?.outcome!=='ready'||(needsVerification(j.input)&&j.input_verification?.status!=='verified')))throw new Error('unverified_success');
    const nextPart=next==='queued'&&j.phase==='observing'&&j.observation?.outcome==='next'&&j.media?.parts[j.media.current]?.completed&&j.media.current<j.media.parts.length-1;
    if(!terminal.has(next)&&next!==j.phase&&advance[j.phase]!==next&&!nextPart)throw new Error('invalid_transition');
    if(!terminal.has(next)&&next!==j.phase&&j.observation?.outcome!=='ready'&&!nextPart)throw new Error('not_ready');
    if(next==='failed'&&j.observation?.outcome!=='failed')throw new Error('failure_not_proven');
    const prior=j.phase;j.phase=next;j.failure_class=terminal.has(next)&&next!=='succeeded'?(reason||j.observation?.reason||'observation_boundary'):undefined;
    if(nextPart){j.media.current++;delete j.prepared;j.diagnostic=undefined;}
    if(prior!==next)j.stage_attempts=0;
    this.store.save(j,Date.now()+(prior===next?Math.min(60000,5000*2**Math.min(j.stage_attempts-1,4)):0),true);
    this.store.event(id,'transition',{from:prior,to:next,reason:j.failure_class,observation_id:observationId});return publicJob(j);
  }
}
