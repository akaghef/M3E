import fs from 'node:fs';import path from 'node:path';import{spawn}from'node:child_process';import{createRequire}from'node:module';import{fileURLToPath}from'node:url';
import runtimeState from './runtime-state.cjs';
const require=createRequire(import.meta.url),root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),state=runtimeState(root);
fs.mkdirSync(path.join(state,'logs'),{recursive:true,mode:0o700});
const lock=path.join(state,'supervisor.pid');
if(fs.existsSync(lock)){try{process.kill(Number(fs.readFileSync(lock,'utf8')),0);console.error('M3E Flash is already running');process.exit(1);}catch{}}
fs.writeFileSync(lock,String(process.pid),{mode:0o600});
let closing=false;const children=new Map();
const config=fs.existsSync(path.join(state,'service.json'))?JSON.parse(fs.readFileSync(path.join(state,'service.json'))):{};
const common={...process.env,PATH:path.dirname(process.execPath)+':'+(process.env.PATH||'/usr/bin:/bin:/usr/sbin:/sbin'),FLASH_STATE:state,FLASH_TAILNET_IP:config.tailnet_ip||''};delete common.ELECTRON_RUN_AS_NODE;
function start(name,command,args,env={}){if(closing)return;const log=fs.openSync(path.join(state,'logs',name+'.log'),'a',0o600);const child=spawn(command,args,{cwd:root,env:{...common,...env},stdio:['ignore',log,log]});fs.closeSync(log);children.set(name,child);child.on('error',e=>console.error(name,e.code));child.on('exit',(code,signal)=>{children.delete(name);if(!closing)setTimeout(()=>start(name,command,args,env),3000);else if(!children.size){fs.rmSync(lock,{force:true});process.exit(0);}});}
start('provider',require('electron'),[root]);
start('gateway',process.execPath,['src/server.mjs']);
start('n8n',process.execPath,['.runtime/node_modules/n8n/bin/n8n','start'],{N8N_USER_FOLDER:path.join(state,'n8n'),N8N_LISTEN_ADDRESS:'127.0.0.1',N8N_HOST:'localhost',N8N_PORT:'5678',N8N_DIAGNOSTICS_ENABLED:'false',N8N_VERSION_NOTIFICATIONS_ENABLED:'false',N8N_PERSONALIZATION_ENABLED:'false',N8N_SECURE_COOKIE:'false',N8N_RUNNERS_ENABLED:'false',N8N_UNVERIFIED_PACKAGES_ENABLED:'false',EXECUTIONS_DATA_PRUNE:'true',EXECUTIONS_DATA_MAX_AGE:'168',EXECUTIONS_DATA_PRUNE_MAX_COUNT:'10000',GENERIC_TIMEZONE:'Asia/Tokyo'});
for(const s of ['SIGTERM','SIGINT'])process.on(s,()=>{if(closing)return;closing=true;for(const [name,c] of children) { c.kill('SIGTERM'); if(name==='provider') setTimeout(()=>{if(children.get(name)===c)c.kill('SIGKILL');},5000).unref(); }setTimeout(()=>{for(const c of children.values())c.kill('SIGKILL');fs.rmSync(lock,{force:true});process.exit(0);},730000).unref();});
