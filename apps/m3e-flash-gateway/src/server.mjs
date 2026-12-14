import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { Store } from './store.mjs';
import readJsonBody from './http-body.cjs';
import { Engine, validateInput, publicJob } from './engine.mjs';
import runtimeState from './runtime-state.cjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const state=runtimeState(root);
fs.mkdirSync(state,{recursive:true,mode:0o700});
function secret(name){const p=path.join(state,name);if(!fs.existsSync(p))fs.writeFileSync(p,crypto.randomBytes(32).toString('hex'),{mode:0o600});return fs.readFileSync(p,'utf8').trim();}
const clientToken=secret('client-token'),workflowToken=secret('workflow-token');
const store=new Store(state);
const rpc=async(action,body)=>{
  const token=fs.readFileSync(path.join(state,'provider-token'),'utf8').trim();
  try {const r=await fetch('http://127.0.0.1:8791/rpc/'+action,{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(660000)});return {...await r.json(),provider_http_status:r.status};}
  catch(e){return {error:'provider_rpc_failed',transport:{kind:['TimeoutError','AbortError'].includes(e.name)?'timeout':'network',timeout_ms:660000}};}
};
const engine=new Engine(store,rpc);
function authorized(req,token){const a=Buffer.from(req.headers.authorization||''),b=Buffer.from('Bearer '+token);return a.length===b.length&&crypto.timingSafeEqual(a,b);}
const publicFiles=new Set(['content.json','structure.json','metadata.json','provenance.json','generated.md']);
const handler=internal=>async(req,res)=>{
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
  const reply=(status,body)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(body));};
  try{
    const url=new URL(req.url,'http://localhost');
    if(!internal&&url.pathname==='/'&&req.method==='GET'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:"});res.end(fs.readFileSync(path.join(root,'src','portal.html')));return;}
    if(!internal&&url.pathname==='/portal.js'&&req.method==='GET'){res.writeHead(200,{'Content-Type':'text/javascript'});res.end(fs.readFileSync(path.join(root,'src','portal.js')));return;}
    if(!authorized(req,internal?workflowToken:clientToken))return reply(401,{error:'unauthorized'});
    const body=req.method==='POST'?await readJsonBody(req):{};
    if(internal){
      if(url.pathname==='/internal/claim'&&req.method==='POST'){const j=store.claim();return reply(200,j?[{job_id:j.id,lease_token:j.lease_token,phase:j.phase,deadline:j.deadline}]:[]);}
      const match=url.pathname.match(/^\/internal\/(prepare|submit|poll|save|resolve|fetch|verify)$/);
      if(match&&req.method==='POST')return reply(200,await engine.operate(body.job_id,body.lease_token,match[1]));
      if(url.pathname==='/internal/commit'&&req.method==='POST')return reply(200,engine.commit(body.job_id,body.lease_token,body.observation_id,body.next,body.reason));
    }else{
      if(url.pathname==='/v1/health'&&req.method==='GET'){let auth={authenticated:false};try{auth=await rpc('auth',{});}catch{}return reply(200,{service:'m3e-flash',version:'0.2.0',media_processing:'server_managed',authenticated:auth.authenticated,modalities:['topic','text','url','document','image','audio','video'],workflow:'n8n',deadline_seconds:1800});}
      if(url.pathname==='/v1/jobs'&&req.method==='POST'){const input=validateInput(body);const key=req.headers['idempotency-key']||body.request_id;if(typeof key!=='string'||!key||key.length>128)return reply(400,{error:'idempotency_key_required'});return reply(202,publicJob(store.create(input,key)));}
      const reverify=url.pathname.match(/^\/v1\/jobs\/(m3ef_[a-f0-9-]+)\/reverify$/);
      if(reverify&&req.method==='POST'){
        const j=store.get(reverify[1]);
        if(['resolved','fetched'].includes(j.phase))return reply(202,publicJob(j));
        if(j.phase!=='indeterminate'||j.failure_class!=='content_verification_failed'||!j.expected_hash)return reply(409,{error:'reverification_unavailable'});
        const prior=j.phase;j.phase='resolved';j.deadline=Date.now()+10*60*1000;j.stage_attempts=0;j.verified=false;delete j.failure_class;delete j.diagnostic;
        store.save(j,Date.now(),true);store.event(j.id,'reverification_requested',{from:prior,to:'resolved',regeneration:false});return reply(202,publicJob(j));
      }
      const m=url.pathname.match(/^\/v1\/jobs\/(m3ef_[a-f0-9-]+)(?:\/(structure|events|artifacts\/([^/]+)))?$/);
      if(m&&req.method==='GET'){
        const j=store.get(m[1]);if(!m[2])return reply(200,publicJob(j));
        if(m[2]==='events')return reply(200,{events:store.events(j.id).map(e=>({...e,data:{...e.data,task_id:undefined}}))});
        if(j.phase!=='succeeded')return reply(409,{error:'structure_not_ready',...publicJob(j)});
        const name=m[2]==='structure'?'structure.json':m[3];if(!publicFiles.has(name))return reply(404,{error:'not_found'});
        const content=fs.readFileSync(path.join(state,'artifacts',j.id,name));res.writeHead(200,{'Content-Type':name.endsWith('.md')?'text/markdown; charset=utf-8':'application/json'});res.end(content);return;
      }
    }
    reply(404,{error:'not_found'});
  }catch(e){const safe=['request_too_large','idempotency_conflict','job_not_found','stale_lease','stale_observation','invalid_transition','unverified_success','operation_in_progress'];const message=/^(invalid_|file_size_|media_|idempotency_)/.test(e.message)||safe.includes(e.message)?e.message:'request_failed';reply(e.message==='request_too_large'?413:e.message==='job_not_found'?404:e.message==='idempotency_conflict'?409:400,{error:message});}
};
const local=http.createServer(handler(true));local.requestTimeout=700000;local.listen(8792,'127.0.0.1',()=>{store.db.prepare('UPDATE jobs SET lease=0 WHERE lease>0').run();});
const client=http.createServer(handler(false));client.requestTimeout=400000;client.listen(Number(process.env.FLASH_PORT||8790),process.env.FLASH_BIND||'127.0.0.1',()=>console.log('M3E Flash API ready on port '+(process.env.FLASH_PORT||8790)));
let closing=false;
const tailnet=process.env.FLASH_TAILNET_IP?http.createServer(handler(false)).listen(Number(process.env.FLASH_PORT||8790),process.env.FLASH_TAILNET_IP):null;
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{if(closing)return;closing=true;local.close();client.close();tailnet?.close();const finish=()=>{if(engine.busy.size)return setTimeout(finish,100);store.close();process.exit(0);};finish();});
