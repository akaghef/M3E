import fs from 'node:fs';
import {createRequire} from 'node:module';
import {performance} from 'node:perf_hooks';
if(process.env.M3E_FORBID_LIVE_DATA!=='1')throw Error('guard required');
const neo4j=createRequire(import.meta.url)(process.env.NEO4J_DRIVER_PATH||'/Users/akaghef/dev/M3E/beta/node_modules/neo4j-driver');
const driver=neo4j.driver('bolt://127.0.0.1:27687',neo4j.auth.none(),{disableLosslessIntegers:true});
const s=driver.session({database:'neo4j'}), results=[];
async function probe(name,query,params={}){const t=performance.now();try{const r=await s.run(query,params);results.push({name,query,params,ok:true,ms:performance.now()-t,rows:r.records.map(x=>x.toObject())});}catch(e){results.push({name,query,params,ok:false,ms:performance.now()-t,code:e.code,message:e.message});}}
try{
 await probe('relationship_endpoint','MATCH ()-[r:EDGE {id:1}]->(), (n:Item {id:2}) CREATE (r)-[:ABOUT]->(n)');
 await probe('missing_unique_property','CREATE ()-[:UniqueRel]->() RETURN 1');
 await probe('index_states','SHOW INDEXES YIELD name,type,state,populationPercent,failureMessage RETURN name,type,state,populationPercent,failureMessage');
 await probe('settings',"SHOW SETTINGS YIELD name,value WHERE name IN ['server.memory.heap.max_size','server.memory.pagecache.size','db.memory.transaction.total.max'] RETURN name,value");
 await probe('null_in_property_map','CREATE (n:NullProbe {a:null,b:0,c:false,d:""}) RETURN properties(n)');
 await probe('large_unindexed','CREATE (:LongUnindexed {value:$value}) RETURN size($value) AS characters',{value:'x'.repeat(100000)});
 for(const size of [10000,100000,250000]){
  await s.run('CREATE (:TxRoot)');
  const query='MATCH (root:TxRoot) UNWIND range(1,$size) AS i CREATE (root)-[:TXEDGE {id:i,order:i}]->(:TxCommitted {id:i,text:$text})';
  await probe('transaction_commit_nodes_and_edges',query,{size:neo4j.int(size),text:'x'.repeat(128)});
  let removed;
  do{const r=await s.run('MATCH (n:TxCommitted) WITH n LIMIT 10000 DETACH DELETE n RETURN count(*) AS n');removed=r.records[0].get('n');}while(removed);
  await s.run('MATCH (n:TxRoot) DETACH DELETE n');
 }
 await probe('final_counts','MATCH (n:Item) WITH count(n) AS nodes MATCH ()-[r:EDGE]->() WITH nodes,count(r) AS edges MATCH (c:Connection) RETURN nodes,edges,count(c) AS connections');
}finally{fs.writeFileSync(process.argv[2],JSON.stringify(results,null,2));await s.close();await driver.close();}
