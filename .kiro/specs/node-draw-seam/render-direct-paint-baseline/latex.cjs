// node latex.cjs <beta> <port>: load a formula map several times; does the painted scene ever show the formula?
const path=require("path"),fs=require("fs"),os=require("os"),{spawn}=require("child_process");const [beta,port]=process.argv.slice(2),base=`http://127.0.0.1:${port}`;const {chromium}=require(path.join(beta,"node_modules/playwright"));
(async()=>{const data=fs.mkdtempSync(path.join(os.tmpdir(),"m3e-tex-"));const server=spawn("node",["dist/node/start_viewer.js"],{cwd:beta,env:{...process.env,M3E_PORT:port,M3E_DATA_DIR:data},stdio:"ignore"});let browser;
try{for(;;){if(server.exitCode!==null)throw new Error("server exited");try{if((await fetch(base+"/viewer.html")).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
const r=await(await fetch(base+"/api/maps/import-file",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({filename:"g.json",content:fs.readFileSync("kinds.json","utf8")})})).json();
browser=await chromium.launch({args:["--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
for(const q of ["surface=tree","surface=scatter"])for(let i=1;i<=3;i++){const ctx=await browser.newContext({viewport:{width:1600,height:1000}});const page=await ctx.newPage();
await page.goto(`${base}/viewer.html?map=${r.id}&${q}`);await page.waitForFunction(()=>window.m3ePaintRead?.());const t=Date.now();
const ok=await page.waitForFunction(()=>{const n=window.m3ePaintRead()?.nodes.find(n=>n.id==="tex");return n&&!n.texts.some(x=>x.includes("int_0"));},null,{timeout:15000}).then(()=>true,()=>false);
await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const info=await page.evaluate(()=>{const s=window.m3ePaintRead(),p=window.__m3eWebGLProjection,snap=p.getSnapshot();const f=n=>n&&[n.x,n.y,n.width,n.height].map(Math.round).join(",");const paint=(snap.paintScene?.commands||[]);
return {readTex:f(s.nodes.find(n=>n.id==="tex")),gpuNodeTex:f(snap.nodes.find(n=>n.id==="tex")),gpuStillSource:paint.some(c=>c.text&&c.text.includes("int_0")),readRoot:f(s.nodes.find(n=>n.isRoot)),gpuRoot:f(snap.nodes.find(n=>n.id==="root"))};});
await page.screenshot({path:`latex-${q.split("=")[1]}-${i}.png`});console.log(q,i,"formula in read scene after ms",ok?Date.now()-t:"never (15 s)",JSON.stringify(info));await ctx.close();}
}finally{await browser?.close();server.kill();fs.rmSync(data,{recursive:true,force:true});}})().catch(e=>{console.error("FAILED",e.message);process.exit(1)});
