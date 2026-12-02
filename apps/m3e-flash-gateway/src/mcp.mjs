import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import { lookup } from 'mime-types';
import runtimeState from './runtime-state.cjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const token=process.env.FLASH_TOKEN||fs.readFileSync(path.join(runtimeState(root),'client-token'),'utf8').trim();
const base=process.env.FLASH_URL||'http://127.0.0.1:8790';
async function call(route,body,key){const r=await fetch(base+route,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',...(key?{'Idempotency-Key':key}:{})},...(body?{body:JSON.stringify(body)}:{})});const d=await r.json();if(!r.ok)throw new Error(d.error||'gateway_error');return{content:[{type:'text',text:JSON.stringify(d)}]};}
const server=new McpServer({name:'m3e-flash',version:'0.1.0'});
const file=z.object({path:z.string(),type:z.enum(['document','image','audio','video']).optional()});
async function loadFile(f){const stat=fs.statSync(f.path);if(!stat.isFile()||stat.size>200*1024*1024)throw new Error('file_size_limit');const mime=lookup(f.path)||'application/octet-stream';const type=f.type||(mime.startsWith('image/')?'image':mime.startsWith('audio/')?'audio':mime.startsWith('video/')?'video':'document');return{type,filename:path.basename(f.path),mime_type:mime,base64:fs.readFileSync(f.path).toString('base64')};}
server.registerTool('submit_structure',{description:'Submit a topic, text, URL, document, image, audio or video to the authenticated Mac mini. n8n owns processing and outcome classification. Reuse request_id for retries.',inputSchema:{source:z.union([z.object({type:z.enum(['topic','text']),text:z.string()}),z.object({type:z.enum(['url','audio','video']),url:z.string().url()}),file]),attachments:z.array(file).max(10).optional(),language:z.string().default('ja'),instruction:z.string().optional(),request_id:z.string().default(crypto.randomUUID)}},async args=>{const source='path'in args.source?await loadFile(args.source):args.source;const attachments=await Promise.all((args.attachments||[]).map(loadFile));return call('/v1/jobs',{source,attachments,language:args.language,instruction:args.instruction},args.request_id);});
server.registerTool('get_structure_job',{description:'Get durable job status: processing, succeeded, failed, or indeterminate.',inputSchema:{job_id:z.string()}},({job_id})=>call('/v1/jobs/'+encodeURIComponent(job_id)));
server.registerTool('get_structure',{description:'Get the verified canonical graph after success. Never guesses Mapify artifact identity.',inputSchema:{job_id:z.string()}},({job_id})=>call('/v1/jobs/'+encodeURIComponent(job_id)+'/structure'));
await server.connect(new StdioServerTransport());
