// node shot.cjs <beta> <port> <label> <graph.json> <query...>: one screenshot per query once two frames match.
const path=require("path"),fs=require("fs"),os=require("os"),{spawn}=require("child_process");
const [beta,port,label,graph,...queries]=process.argv.slice(2),base=`http://127.0.0.1:${port}`;const {chromium}=require(path.join(beta,"node_modules/playwright"));
(async()=>{const data=fs.mkdtempSync(path.join(os.tmpdir(),"m3e-shot-"));const server=spawn("node",["dist/node/start_viewer.js"],{cwd:beta,env:{...process.env,M3E_PORT:port,M3E_DATA_DIR:data},stdio:"ignore"});let browser;
try{for(;;){if(server.exitCode!==null)throw new Error("server exited");try{if((await fetch(base+"/viewer.html")).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
const r=await(await fetch(base+"/api/maps/import-file",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({filename:"g.json",content:fs.readFileSync(graph,"utf8")})})).json();
browser=await chromium.launch({args:["--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
for(const q of queries){const page=await browser.newPage({viewport:{width:1600,height:1000}});const errors=[];const open=new Set();page.on("request",q=>{if(["image","script"].includes(q.resourceType()))open.add(q);});for(const ev of ["requestfinished","requestfailed"])page.on(ev,q=>open.delete(q));const loaded=async()=>{const t=Date.now();while(open.size&&Date.now()-t<20000)await new Promise(r=>setTimeout(r,50));if(open.size)console.log("still loading",open.size);};page.on("pageerror",e=>errors.push(e.message));
await page.goto(`${base}/viewer.html?map=${r.id}&${q}`);await page.waitForSelector('#board[data-ready="true"]');await loaded();await page.waitForFunction(()=>{const p=window.m3eRenderDiagnostics?window.__m3eWebGLProjection?.getSnapshot()?.paintScene:null;return !p||!p.commands.some(c=>c.text&&c.text.includes("\\int"));},null,{timeout:20000}).catch(()=>console.log("formula source still shown"));
const hide=page.getByRole("button",{name:"Hide inspector",exact:true});if(await hide.count())await hide.click();await page.locator("#board").focus();await page.keyboard.press("Meta+0");
await page.waitForFunction(()=>!window.disperseDiagnostics?.().pendingFrame,null,{timeout:40000}).catch(()=>{});await page.keyboard.press("Meta+0");
await loaded();let prev;for(let i=0;i<12;i++){const s=await page.screenshot();if(prev&&s.equals(prev))break;prev=s;await page.evaluate(()=>new Promise(r=>setTimeout(r,250)));}
const f=`shot-${label}-${q.replace(/[^a-z]+/g,"_")}.png`;fs.writeFileSync(f,prev);
console.log(f,JSON.stringify(await page.evaluate(()=>window.m3eRenderDiagnostics?.()??null)),"errors",errors.length,[...new Set(errors)].slice(0,3));await page.close();}
}finally{await browser?.close();server.kill();fs.rmSync(data,{recursive:true,force:true});}})().catch(e=>{console.error(label,"FAILED",e.message);process.exit(1)});
