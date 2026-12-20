// node repro.cjs <beta> <port> <graph.json> <label>: select and drag nodes in Disperse, report page errors and a screenshot.
const path=require("path"),fs=require("fs"),os=require("os"),{spawn}=require("child_process");
const [beta,port,graph,label]=process.argv.slice(2),base=`http://127.0.0.1:${port}`;const {chromium}=require(path.join(beta,"node_modules/playwright"));
(async()=>{const data=fs.mkdtempSync(path.join(os.tmpdir(),"m3e-rep-"));const server=spawn("node",["dist/node/start_viewer.js"],{cwd:beta,env:{...process.env,M3E_PORT:port,M3E_DATA_DIR:data},stdio:"ignore"});let browser;
try{for(;;){if(server.exitCode!==null)throw new Error("server exited");try{if((await fetch(base+"/viewer.html")).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
const r=await(await fetch(base+"/api/maps/import-file",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({filename:"g.json",content:fs.readFileSync(graph,"utf8")})})).json();
browser=await chromium.launch({args:["--use-gl=angle","--use-angle=swiftshader"]});const page=await browser.newPage({viewport:{width:1600,height:1000}});const errors=[];page.on("pageerror",e=>errors.push(String(e.message)));
await page.goto(`${base}/viewer.html?map=${r.id}&surface=scatter`);await page.waitForSelector('#board[data-ready="true"]');
const pts=()=>page.evaluate(()=>{const s=window.disperseDiagnostics().snapshot;return s&&s.nodes.map(n=>({id:n.id,x:n.x-n.w/2+20,y:n.y}));});
await page.waitForFunction(()=>window.disperseDiagnostics().snapshot&&!window.disperseDiagnostics().pendingFrame,null,{timeout:30000}).catch(()=>console.log(label,"layout did not settle in 30 s"));
const before=errors.length;const cam=()=>page.evaluate(()=>{const c=document.getElementById("canvas");const t=c.style.transform||getComputedStyle(c).transform;return t;});
console.log(label,"camera",await cam());
const scr=await page.evaluate(()=>{const c=document.getElementById("canvas");const m=new DOMMatrix(getComputedStyle(c).transform==="none"?c.style.transform:getComputedStyle(c).transform);const b=document.getElementById("board").getBoundingClientRect();return {a:m.a,e:m.e,f:m.f,bx:b.x,by:b.y};});
let hits=0;for(const p of (await pts()).slice(0,8)){const x=scr.bx+scr.e+p.x*scr.a,y=scr.by+scr.f+p.y*scr.a;if(x<80||x>1250||y<150||y>900)continue;
await page.mouse.click(x,y);const sel=await page.evaluate(()=>document.getElementById("meta").dataset.selectedNodeId);if(sel===p.id)hits++;await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+40,y+30,{steps:6});await page.mouse.up();await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));}
await page.screenshot({path:`repro-${label}.png`});console.log(label,"selected by click",hits,"| errors before interaction",before,"| after",errors.length,[...new Set(errors)]);
}finally{await browser?.close();server.kill();fs.rmSync(data,{recursive:true,force:true});}})().catch(e=>{console.error(label,"FAILED",e.message);process.exit(1)});
