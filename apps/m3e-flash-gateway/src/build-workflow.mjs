import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import runtimeState from './runtime-state.cjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');const nodes=[],connections={};
const state=runtimeState(root);
function node(name,type,parameters,x,y,typeVersion=1){nodes.push({id:crypto.randomUUID(),name,type:'n8n-nodes-base.'+type,typeVersion,position:[x,y],parameters});return name;}
function edge(a,b,out=0){(connections[a]??={main:[]}).main[out]??=[];connections[a].main[out].push({node:b,type:'main',index:0});}
function http(name,route,body,x,y){node(name,'httpRequest',{method:'POST',url:'http://127.0.0.1:8792/internal/'+route,authentication:'genericCredentialType',genericAuthType:'httpHeaderAuth',sendBody:true,specifyBody:'json',jsonBody:body,options:{timeout:690000}},x,y,4.2);nodes.at(-1).credentials={httpHeaderAuth:{id:'m3e-flash-worker',name:'M3E Flash workflow authority'}};return name;}
const cond=(left,op,right,type='string')=>({conditions:{options:{caseSensitive:true,leftValue:'',typeValidation:'strict',version:2},conditions:[{id:crypto.randomUUID(),leftValue:left,rightValue:right,operator:{type,operation:op}}],combinator:'and'}});
function sw(name,key,values,x,y){node(name,'switch',{rules:{values:values.map(v=>({...cond('={{ $json.'+key+' }}','equals',v),renameOutput:true,outputKey:v}))},options:{fallbackOutput:'extra'}},x,y,3.2);}
node('Every 5 seconds','scheduleTrigger',{rule:{interval:[{field:'seconds',secondsInterval:5}]}},0,0,1.2);
http('Claim one durable job','claim','={}',220,0);edge('Every 5 seconds','Claim one durable job');
node('Observation deadline reached?','if',cond('={{ Date.now() }}','gte','={{ $json.deadline }}','number'),440,0,2.2);edge('Claim one durable job','Observation deadline reached?');
http('Deadline → INDETERMINATE','commit','={{ {...$json, next:"indeterminate", reason:"deadline_exceeded"} }}',660,-240);edge('Observation deadline reached?','Deadline → INDETERMINATE',0);
const phases=['queued','prepared','observing','generated','saved','resolved','fetched'];sw('Current phase','phase',phases,660,160);edge('Observation deadline reached?','Current phase',1);
const actions=['prepare','submit','poll','save','resolve','fetch','verify'];const names=['Authenticate and prepare source','Submit once with task ID','Observe exact task','Save map with assigned ID','Confirm identity in history','Download content.json','Verify content and structure'];const next=['prepared','observing','generated','saved','resolved','fetched','succeeded'];
http('FAILED — explicit rejection','commit','={{ {...$json, next:"failed"} }}',1760,1200);
http('Continue next source interval','commit','={{ {...$json, next:"queued"} }}',1760,1500);
http('INDETERMINATE — unproven result','commit','={{ {...$json, next:"indeterminate"} }}',1760,1400);
node('Read retry budget exceeded?','if',cond('={{ $json.phase !== "observing" && $json.attempt >= 8 }}','true',true,'boolean'),1520,1600,2.2);
http('Release lease and wait','commit','={{ {...$json, next:$json.phase} }}',1760,1680);
edge('Read retry budget exceeded?','INDETERMINATE — unproven result',0);edge('Read retry budget exceeded?','Release lease and wait',1);
for(let i=0;i<phases.length;i++){const y=i*260;http(names[i],actions[i],'={{ {job_id:$json.job_id,lease_token:$json.lease_token} }}',900,y);edge('Current phase',names[i],i);sw('Result — '+actions[i],'outcome',['ready','wait','failed','indeterminate','next'],1160,y);edge(names[i],'Result — '+actions[i]);http('Commit '+next[i].toUpperCase(),'commit','={{ {...$json, next:"'+next[i]+'"} }}',1480,y);edge('Result — '+actions[i],'Commit '+next[i].toUpperCase(),0);edge('Result — '+actions[i],'Read retry budget exceeded?',1);edge('Result — '+actions[i],'FAILED — explicit rejection',2);edge('Result — '+actions[i],'INDETERMINATE — unproven result',3);edge('Result — '+actions[i],'Continue next source interval',4);edge('Result — '+actions[i],'INDETERMINATE — unproven result',5);}
const workflow={id:'m3eflashstructure',name:'M3E Flash · Multimodal structure lifecycle',nodes,connections,active:false,settings:{executionOrder:'v1',saveDataSuccessExecution:'all',saveDataErrorExecution:'all',executionTimeout:720},versionId:crypto.randomUUID(),pinData:{}};
const token=fs.readFileSync(path.join(state,'workflow-token'),'utf8').trim();
fs.mkdirSync(path.join(state,'workflows'),{recursive:true,mode:0o700});
fs.writeFileSync(path.join(state,'workflows','structure.json'),JSON.stringify(workflow,null,2),{mode:0o600});
fs.writeFileSync(path.join(state,'n8n-credentials.json'),JSON.stringify([{id:'m3e-flash-worker',name:'M3E Flash workflow authority',type:'httpHeaderAuth',data:{name:'Authorization',value:'Bearer '+token}}]),{mode:0o600});
console.log('Workflow nodes:',nodes.length);
