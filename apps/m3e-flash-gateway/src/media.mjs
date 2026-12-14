import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {normalize, hash} from './structure.mjs';
const exec=promisify(execFile);
const fileHash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export const MEDIA_SEGMENT_SECONDS=3600;
const binary=(name)=>process.env[name==='ffmpeg'?'FLASH_FFMPEG':'FLASH_FFPROBE']||path.join(root,'.media-runtime/node_modules',`@${name}-installer`,`darwin-${process.arch}`,name);
async function run(name,args){
 try{return(await exec(binary(name),args,{timeout:180000,maxBuffer:256*1024*1024,encoding:'utf8'})).stdout;}
 catch(e){const err=new Error(e.code==='ENOENT'?'media_runtime_unavailable':'media_processing_failed');err.detail={stage:'prepare',operation:name,code:typeof e.code==='string'?e.code:'media_tool_failed'};throw err;}
}
async function probe(file){
 const raw=await run('ffprobe',['-v','error','-protocol_whitelist','file,pipe','-format_whitelist','mov,mp3,wav,ogg,flac,matroska,webm,aac','-show_streams','-show_format','-show_packets','-show_data_hash','sha256','-show_entries','stream=index,codec_type,codec_name:format=duration,format_name:packet=stream_index,pts_time,dts_time,duration_time,size,flags,data_hash','-of','json',file]);
 const p=JSON.parse(raw);if(!p.packets?.length||p.packets.length>1500000)throw new Error('invalid_media_packets');return p;
}
function outputFormat(info,type){
 const video=info.streams.filter(s=>s.codec_type==='video');
 const audio=info.streams.filter(s=>s.codec_type==='audio');
 if(type==='audio'&&!audio.length||type==='video'&&!video.length)throw new Error('invalid_media_streams');
 const format=info.format.format_name;
 if(format.includes('mov'))return{ext:type==='audio'?'m4a':'mp4',muxer:'mp4',mime:type+'/mp4'};
 if(type==='video')return{ext:'mkv',muxer:'matroska',mime:'video/x-matroska'};
 if(audio.length!==1)throw new Error('unsupported_audio_stream_layout');
 const known={mp3:['mp3','mp3','audio/mpeg'],wav:['wav','wav','audio/wav'],flac:['flac','flac','audio/flac'],ogg:['ogg','ogg','audio/ogg'],aac:['aac','adts','audio/aac']};
 const hit=known[format];if(!hit)throw new Error('unsupported_media_format');return{ext:hit[0],muxer:hit[1],mime:hit[2]};
}
function packetEvidence(info,indices){
 const out={};for(const index of indices)out[index]=[];
 for(const p of info.packets){if(!out[p.stream_index])continue;if(!p.data_hash)throw new Error('media_packet_hash_missing');out[p.stream_index].push(p.data_hash);}
 return out;
}
export async function planMedia(job,dir,options={}){
 const s=job.input.source,maxSeconds=options.maxSeconds||Number(process.env.FLASH_MEDIA_SEGMENT_SECONDS||3600);
 if(!Number.isFinite(maxSeconds)||maxSeconds<1||maxSeconds>3600)throw new Error('invalid_media_time_policy');
 if(!['audio','video'].includes(s.type)||!s.base64)return null;
 const folder=path.join(dir,'media',job.id);fs.mkdirSync(folder,{recursive:true,mode:0o700});
 const manifestFile=path.join(folder,'manifest.json'),bytes=Buffer.from(s.base64,'base64'),sourceHash=fileHash(bytes);
 if(fs.existsSync(manifestFile)){
  const old=JSON.parse(fs.readFileSync(manifestFile));
  if(old.source_sha256!==sourceHash||old.max_seconds!==maxSeconds)throw new Error('media_manifest_mismatch');
  for(const part of old.parts)if(fileHash(fs.readFileSync(path.join(folder,part.file)))!==part.sha256)throw new Error('media_segment_corrupted');
  return old;
 }
 const input=path.join(folder,'source.bin');fs.writeFileSync(input,bytes,{mode:0o600});
 const info=await probe(input),format=outputFormat(info,s.type);
 const selected=info.streams.filter(x=>x.codec_type==='audio'||s.type==='video'&&x.codec_type==='video');
 const indices=selected.map(x=>x.index),original=packetEvidence(info,indices);
 const relevant=info.packets.filter(p=>indices.includes(p.stream_index));
 const start=relevant.reduce((n,p)=>Math.min(n,Number(p.pts_time??p.dts_time??0)),0);
 const end=relevant.reduce((n,p)=>Math.max(n,Number(p.pts_time??p.dts_time??0)+Number(p.duration_time||0)),0);
 const duration=end-start;
 if(duration<=maxSeconds+0.05){fs.rmSync(input,{force:true});return null;}
 const reference=selected.find(x=>x.codec_type===(s.type==='video'?'video':'audio'));
 const boundaries=relevant.filter(p=>p.stream_index===reference.index&&(s.type==='audio'||p.flags?.includes('K'))).map(p=>Number(p.pts_time??p.dts_time)).filter(Number.isFinite).sort((a,b)=>a-b);
 const reorder=relevant.reduce((n,p)=>Math.max(n,Math.abs(Number(p.pts_time||0)-Number(p.dts_time||p.pts_time||0))),0);
 const guard=Math.min(maxSeconds/3,0.25+reorder);
 const times=[];let cursor=0,last=0;
 // Cut at a valid packet/keyframe just before each hour; no packet is discarded.
 while(end-last>maxSeconds-guard){
  let candidate;const target=last+maxSeconds-guard;
  while(cursor<boundaries.length&&boundaries[cursor]<=target){if(boundaries[cursor]>last)candidate=boundaries[cursor];cursor++;}
  if(candidate===undefined)throw new Error('media_cannot_split_at_safe_boundary');
  times.push(candidate);last=candidate;
  if(times.length>=32)throw new Error('media_segment_count_limit');
 }
 if(!times.length)throw new Error('media_cannot_split_at_safe_boundary');
 const temp=path.join(folder,'segments');fs.mkdirSync(temp,{recursive:true,mode:0o700});
 const args=['-hide_banner','-loglevel','error','-nostdin','-y','-protocol_whitelist','file,pipe','-format_whitelist','mov,mp3,wav,ogg,flac,matroska,webm,aac','-i',input];
 for(const index of indices)args.push('-map','0:'+index);
 args.push('-c','copy','-map_metadata','-1','-f','segment','-segment_format',format.muxer,'-segment_times',times.join(','),'-reset_timestamps','1',path.join(temp,'part-%03d.'+format.ext));
 await run('ffmpeg',args);
 const files=fs.readdirSync(temp).filter(f=>/^part-\d+\./.test(f)).sort();
 if(files.length<2||files.length!==times.length+1)throw new Error('media_segment_count_mismatch');
 const combined=Object.fromEntries(indices.map(i=>[i,[]])),parts=[];let offset=0;
 for(const [index,name]of files.entries()){
  const file=path.join(temp,name);fs.chmodSync(file,0o600);const piece=await probe(file);
  const pieceStreams=piece.streams.filter(s=>s.codec_type==='audio'||s.codec_type==='video');
  if(pieceStreams.length!==indices.length)throw new Error('media_stream_coverage_failed');
  const evidence=packetEvidence(piece,pieceStreams.map(s=>s.index));
  for(let k=0;k<indices.length;k++)combined[indices[k]]=combined[indices[k]].concat(evidence[pieceStreams[k].index]);
  const duration=piece.packets.reduce((max,p)=>Math.max(max,Number(p.pts_time??p.dts_time??0)+Number(p.duration_time||0)),-Infinity)-piece.packets.reduce((min,p)=>Math.min(min,Number(p.pts_time??p.dts_time??0)),Infinity);
  if(duration>maxSeconds+0.1)throw new Error('media_segment_exceeds_time_limit');
  if(fs.statSync(file).size>200*1024*1024)throw new Error('media_segment_exceeds_upload_limit');
  const destination=`part-${String(index).padStart(3,'0')}.${format.ext}`;
  fs.copyFileSync(file,path.join(folder,destination));fs.chmodSync(path.join(folder,destination),0o600);
  parts.push({index,file:destination,filename:destination,mime_type:format.mime,bytes:fs.statSync(file).size,sha256:fileHash(fs.readFileSync(file)),duration_seconds:duration,start_seconds:offset,task_id:index===0?job.task_id:crypto.randomUUID(),submit_attempts:0,completed:false});offset+=duration;
 }
 for(const i of indices)if(hash(combined[i])!==hash(original[i]))throw new Error('media_packet_coverage_failed');
 const manifest={schema_version:1,policy:'hourly_lossless_media_v1',source_sha256:sourceHash,source_bytes:bytes.length,duration_seconds:duration,max_seconds:maxSeconds,reencoded:false,coverage_verified:true,packet_count:Object.values(original).reduce((n,a)=>n+a.length,0),packet_hash:hash(original),current:0,parts};
 fs.writeFileSync(manifestFile+'.tmp',JSON.stringify(manifest,null,2),{mode:0o600});fs.renameSync(manifestFile+'.tmp',manifestFile);
 fs.rmSync(input,{force:true});fs.rmSync(temp,{recursive:true,force:true});return manifest;
}
export function partSource(job,dir){
 const p=job.media.parts[job.media.current],file=path.join(dir,'media',job.id,p.file),bytes=fs.readFileSync(file);
 if(fileHash(bytes)!==p.sha256||bytes.length>200*1024*1024)throw new Error('media_segment_corrupted');
 return{type:job.input.source.type,filename:p.filename,mime_type:p.mime_type,duration_seconds:p.duration_seconds,base64:bytes.toString('base64')};
}
export function mergeContents(contents,title,jobId){
 const id=label=>crypto.createHash('sha256').update(jobId+'|'+label).digest('hex').slice(0,32);
 const rootTopic={id:id('root'),class:'topic',title:title||'構造化結果',structureClass:'org.xmind.ui.map.unbalanced',children:{attached:[]}};
 for(const[index,content]of contents.entries()){
  normalize(content);
  for(const[sheetIndex,sheet]of content.entries()){
   const clone=structuredClone(sheet.rootTopic);
   const remap=(n)=>{n.id=id(`${index}:${sheetIndex}:${n.id}`);for(const c of(Array.isArray(n.children)?n.children:[...(n.children?.attached||[]),...(n.children?.detached||[])]))remap(c);};remap(clone);rootTopic.children.attached.push(clone);
  }
 }
 const result=[{id:id('sheet'),class:'sheet',title:rootTopic.title,rootTopic}];normalize(result);return result;
}
export function contentMarkdown(content){
 const g=normalize(content),lines=[];
 for(const n of g.nodes){lines.push(n.depth===0?'# '+n.title:'  '.repeat(n.depth-1)+'- '+n.title);if(n.notes)for(const line of n.notes.split('\n'))lines.push('  '.repeat(n.depth+1)+line);}
 return lines.join('\n')+'\n';
}
