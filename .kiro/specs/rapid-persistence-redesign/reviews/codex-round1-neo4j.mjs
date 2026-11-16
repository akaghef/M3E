// Synthetic data only. Run with M3E_FORBID_LIVE_DATA=1 against an isolated instance.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { performance } from 'node:perf_hooks';
const require = createRequire(import.meta.url);
if (process.env.M3E_FORBID_LIVE_DATA !== '1') throw Error('M3E_FORBID_LIVE_DATA=1 required');
const neo4j = require(process.env.NEO4J_DRIVER_PATH || '/Users/akaghef/dev/M3E/beta/node_modules/neo4j-driver');
const uri = process.env.NEO4J_BENCH_URI || 'bolt://127.0.0.1:27687';
if (uri !== 'bolt://127.0.0.1:27687') throw Error('isolated URI required');
const out = process.argv[2];
if (!out) throw Error('output JSON path required');
const driver = neo4j.driver(uri, neo4j.auth.none(), { disableLosslessIntegers: true });
const session = driver.session({ database: 'neo4j' });
const report = { started: new Date().toISOString(), uri, probes: [], timings: [], queries: {} };
const checkpoint = () => fs.writeFileSync(out, JSON.stringify(report, null, 2));
async function run(query, params = {}) { return session.run(query, params); }
async function probe(name, query, params = {}) {
  const t = performance.now();
  try {
    const r = await run(query, params);
    const p = { name, query, params, ok: true, ms: performance.now()-t, rows: r.records.map(x=>x.toObject()) };
    report.probes.push(p); checkpoint(); return p;
  } catch(e) {
    const p = { name, query, params, ok: false, ms: performance.now()-t, code:e.code, message:e.message };
    report.probes.push(p); checkpoint(); return p;
  }
}
async function timing(name, query, params={}, repeats=31) {
  report.queries[name] = query;
  const samples=[]; let rows;
  for(let i=0;i<repeats;i++) { const t=performance.now(); const r=await run(query,params); samples.push(performance.now()-t); rows=r.records.map(x=>x.toObject()); }
  const sorted=samples.slice(1).sort((a,b)=>a-b);
  report.timings.push({name, params, firstMs:samples[0], medianMs:sorted[Math.floor(sorted.length/2)], p90Ms:sorted[Math.ceil(sorted.length*.9)-1], samplesMs:samples, rows}); checkpoint();
}
try {
  await probe('version','CALL dbms.components() YIELD name, versions, edition RETURN name,versions,edition');
  await probe('rel_unique','CREATE CONSTRAINT rel_unique FOR ()-[r:UniqueRel]-() REQUIRE r.id IS UNIQUE');
  await probe('rel_index','CREATE RANGE INDEX rel_index FOR ()-[r:IndexedRel]-() ON (r.id)');
  await probe('node_exists','CREATE CONSTRAINT node_exists FOR (n:ExistsProbe) REQUIRE n.value IS NOT NULL');
  await probe('node_type','CREATE CONSTRAINT node_type FOR (n:TypeProbe) REQUIRE n.value IS :: STRING');
  await probe('null','CREATE (n:ValueProbe {id:1, value:123}) SET n.value=null RETURN properties(n), n.value IS NULL AS absent');
  await probe('mixed_array',"CREATE (n:ValueProbe {value:[1,'x',true]}) RETURN n.value");
  await probe('array_with_null','CREATE (n:ValueProbe {value:[1,null]}) RETURN n.value');
  await probe('nested_map',"CREATE (n:ValueProbe {value:{x:'y'}}) RETURN n.value");
  await probe('homogeneous_array',"CREATE (n:ValueProbe {value:['x','y']}) RETURN n.value");
  await probe('cross_type_id',"CREATE (a)-[:UniqueRel {id:'same'}]->(b), (a)-[:IndexedRel {id:'same'}]->(b) RETURN count(*) AS n");
  await probe('duplicate_rel_id',"CREATE ()-[:UniqueRel {id:'same'}]->() RETURN 1");
  for(const type of ['RANGE','TEXT']) {
    await run(`CREATE ${type} INDEX length_${type.toLowerCase()} FOR (n:Length${type}) ON (n.value)`);
    await run('CALL db.awaitIndexes(120)');
    for(const char of ['a','あ']) {
      let low=0, high=65537;
      const attempts=[];
      while(high-low>1) {
        const size=Math.floor((low+high)/2); let ok,code,message;
        try { await run(`CREATE (n:Length${type} {value:$value})`,{value:char.repeat(size)}); ok=true; await run(`MATCH (n:Length${type}) DELETE n`); }
        catch(e) {ok=false;code=e.code;message=e.message;}
        attempts.push({size,utf8Bytes:Buffer.byteLength(char.repeat(size)),ok,code,message});
        if(ok)low=size; else high=size;
      }
      report.probes.push({name:`length_${type}_${char}`,query:`CREATE (n:Length${type} {value:$value})`,character:char,largestAcceptedCharacters:low,largestAcceptedUtf8Bytes:Buffer.byteLength(char.repeat(low)),firstRejectedCharacters:high,attempts}); checkpoint();
    }
  }
  // Rollback probes bound measured transaction size; do not claim a maximum.
  for(const size of [1000,10000,50000,100000,250000]) {
    const tx=session.beginTransaction(); const t=performance.now(); let result;
    const query='UNWIND range(1,$size) AS i CREATE (:TxProbe {id:i, text:$text})';
    try {await tx.run(query,{size:neo4j.int(size),text:'x'.repeat(128)});result={ok:true};}
    catch(e){result={ok:false,code:e.code,message:e.message};}
    const createMs=performance.now()-t; await tx.rollback();
    report.probes.push({name:'transaction_rollback',size,query,textBytes:128,createMs,...result});checkpoint();
    if(!result.ok) break;
  }
  const N=1000000;
  const items=[{id:0,parent:null,isScope:true,text:'root',depth:0}];
  const scopes=[]; const children=new Int32Array(N+1);
  let next=1, k=0;
  while(next<=N) {
    const u=k%1000;
    let size=u<250?5:u<550?11:u<750?20:u<910?30:u<989?100:u<999?219:1141;
    size=Math.min(size,N-next+1);
    const root=next; const parent=k===0?0:scopes[Math.floor((k-1)/645)].id;
    const rootDepth=items[parent].depth+1;
    for(let j=0;j<size;j++) {
      // Large scopes have fanout 646. A depth-15 chain reaches total depth 18.
      let p=j===0?parent:(size===1141?(j<=646?root:root+1):(j<=15?root+j-1:root));
      const depth=items[p].depth+1;
      items.push({id:next,parent:p,isScope:j===0,text:`synthetic ${next}`,depth});
      children[p]++; next++;
    }
    scopes.push({id:root,size,depth:rootDepth}); k++;
  }
  const sizes=scopes.map(x=>x.size).sort((a,b)=>a-b);
  report.dataset={m3eNodes:N,extraRootNodes:1,relationships:N,scopes:scopes.length,medianScopeSize:sizes[Math.floor(sizes.length/2)],p90ScopeSize:sizes[Math.ceil(sizes.length*.9)-1],maxScopeSize:sizes.at(-1),maxChildren:children.reduce((a,b)=>Math.max(a,b),0),maxDepth:items.reduce((a,b)=>Math.max(a,b.depth),0),text:'synthetic decimal node label',batchSize:10000};
  await run('CREATE CONSTRAINT item_id FOR (n:Item) REQUIRE n.id IS UNIQUE');
  await run('CREATE CONSTRAINT connection_id FOR (n:Connection) REQUIRE n.id IS UNIQUE');
  for(const representation of ['relationship','connection-node']) {
    const start=performance.now(); const batches=[];
    if(representation==='relationship') {
      for(let i=0;i<items.length;i+=10000) {
        const t=performance.now();const rows=items.slice(i,i+10000).map(({id,isScope,text})=>({id:neo4j.int(id),isScope,text}));
        await run('UNWIND $rows AS row CREATE (n:Item) SET n=row',{rows});batches.push(performance.now()-t);
      }
      report.importNodesMs=performance.now()-start;
    }
    const relStart=performance.now();const relBatches=[];
    const query=representation==='relationship'
      ?'UNWIND $rows AS row MATCH (p:Item {id:row.parent}), (n:Item {id:row.id}) CREATE (p)-[:EDGE {id:row.id, order:row.id}]->(n)'
      :'UNWIND $rows AS row MATCH (p:Item {id:row.parent}), (n:Item {id:row.id}) CREATE (p)-[:SOURCE]->(c:Connection {id:row.id, kind:"edge", order:row.id})-[:TARGET]->(n)';
    report.queries[`import_${representation}`]=query;
    for(let i=1;i<items.length;i+=10000) {
      const rows=items.slice(i,i+10000).map(({id,parent})=>({id:neo4j.int(id),parent:neo4j.int(parent)}));const t=performance.now();await run(query,{rows});relBatches.push(performance.now()-t);
    }
    report[representation]={importMs:performance.now()-start,relationshipsImportMs:performance.now()-relStart,nodeBatchesMs:batches,relationshipBatchesMs:relBatches};checkpoint();
    for(const size of [11,30,219,1141]) {
      const s=scopes.find(x=>x.size===size && x.depth===2)||scopes.find(x=>x.size===size);
      const path=representation==='relationship'?'((a)-[:EDGE]->(b) WHERE NOT b.isScope){0,18}':'((a)-[:SOURCE]->(:Connection)-[:TARGET]->(b) WHERE NOT b.isScope){0,18}';
      await timing(`scope_count_${representation}_${size}`,`MATCH (r:Item {id:$id}) MATCH (r) ${path} (n) RETURN count(n) AS n`,{id:neo4j.int(s.id)});
      await timing(`scope_rows_${representation}_${size}`,`MATCH (r:Item {id:$id}) MATCH (r) ${path} (n) RETURN n.id AS id, n.text AS text`,{id:neo4j.int(s.id)},11);
    }
    const deep=items.find(x=>x.depth===18);
    const ancestor=representation==='relationship'?'<-[:EDGE*0..18]-':'(<-[:TARGET]-(:Connection)<-[:SOURCE]-){0,18}';
    const ancestorQuery=representation==='relationship'
      ?'MATCH (p:Item {id:$parent}) MATCH (p)<-[:EDGE*0..18]-(ancestor) RETURN count(ancestor) AS n, any(x IN collect(ancestor.id) WHERE x=$moving) AS cycle'
      :'MATCH (p:Item {id:$parent}) MATCH (p) ((b)<-[:TARGET]-(:Connection)<-[:SOURCE]-(a)){0,18} (ancestor) RETURN count(ancestor) AS n, any(x IN collect(ancestor.id) WHERE x=$moving) AS cycle';
    await timing(`cycle_${representation}`,ancestorQuery,{parent:neo4j.int(deep.id),moving:neo4j.int(0)});
  }
  await probe('counts','MATCH (n:Item) WITH count(n) AS items MATCH ()-[r:EDGE]->() WITH items,count(r) AS edges MATCH (c:Connection) RETURN items,edges,count(c) AS connections');
  await probe('connection_endpoint','MATCH (a:Connection {id:1}),(b:Connection {id:2}) CREATE (a)-[:SOURCE]->(c:Connection {id:1000001,kind:"GraphLink"})-[:TARGET]->(b) RETURN c.kind');
} catch(e) { report.fatal={code:e.code,message:e.message,stack:e.stack}; process.exitCode=1; }
finally { report.finished=new Date().toISOString();checkpoint();await session.close();await driver.close(); }
