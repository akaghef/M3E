// node behave.cjs <beta> <port> <label>: Tree behaviours checked through saved state and screenshots, not SVG.
const path=require("path"),fs=require("fs"),os=require("os"),{spawn}=require("child_process");
const [beta,port,label]=process.argv.slice(2),base=`http://127.0.0.1:${port}`;const {chromium}=require(path.join(beta,"node_modules/playwright"));
const n=(id,parentId,text,children=[],more={})=>({id,parentId,children,nodeType:"text",text,collapsed:false,details:"",note:"",attributes:{},link:"",...more});
const state={rootId:"root",nodes:{root:n("root",null,"Root",["a","b","c"]),a:n("a","root","Alpha",["a1"],{edgeLabel:"blocks"}),a1:n("a1","a","Alpha one"),b:n("b","root","Beta",[]),c:n("c","root","Gamma",[])},
 links:{l1:{id:"l1",sourceNodeId:"a1",targetNodeId:"c",direction:"forward",style:"default",label:"relates"}},
 annotations:{p1:{id:"p1",kind:"pen",scopeId:"root",d:"M 60 40 Q 200 160 420 40",points:[{x:60,y:40},{x:200,y:160},{x:420,y:40}],stroke:"#e64980",strokeWidth:6,opacity:0.95,createdAt:"2026-05-20T00:00:00.000Z"}}};
(async()=>{const data=fs.mkdtempSync(path.join(os.tmpdir(),"m3e-beh-"));const server=spawn("node",["dist/node/start_viewer.js"],{cwd:beta,env:{...process.env,M3E_PORT:port,M3E_DATA_DIR:data},stdio:"ignore"});let browser;
try{for(;;){if(server.exitCode!==null)throw new Error("server exited");try{if((await fetch(base+"/viewer.html")).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
const r=await(await fetch(base+"/api/maps/import-file",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({filename:"t.json",content:JSON.stringify(state)})})).json();
browser=await chromium.launch({args:["--use-angle=swiftshader","--enable-unsafe-swiftshader"]});const page=await browser.newPage({viewport:{width:1600,height:1000}});const errors=[];page.on("pageerror",e=>errors.push(e.message));
await page.goto(`${base}/viewer.html?map=${r.id}&surface=tree`);await page.waitForSelector('#board[data-ready="true"]');
const hide=page.getByRole("button",{name:"Hide inspector",exact:true});if(await hide.count())await hide.click();await page.locator("#board").focus();await page.keyboard.press("Meta+0");
const settle=()=>page.evaluate(async()=>{let p;for(;;){await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));const c=JSON.stringify(window.__m3eWebGLProjection.getDebugState().camera);if(c===p)return;p=c;}});
const box=async id=>{await settle();return page.evaluate(id=>{const p=window.__m3eWebGLProjection,x=p.getSnapshot().nodes.find(q=>q.id===id),{camera:c}=p.getDebugState(),b=document.querySelector("#webgl-canvas").getBoundingClientRect();return{x:b.left+c.x+x.x*c.zoom,y:b.top+c.y+x.y*c.zoom,w:x.width*c.zoom,h:x.height*c.zoom};},id);};
const saved=async()=>{const j=await(await fetch(`${base}/api/maps/${r.id}`)).json();return j.state||j.map?.state||j;};
const until=async(f,ms=8000)=>{const t=Date.now();for(;;){const v=await f().catch(()=>false);if(v)return true;if(Date.now()-t>ms)return false;await new Promise(r=>setTimeout(r,100));}};
const meta=()=>page.evaluate(()=>({...document.getElementById("meta").dataset,text:document.getElementById("meta").textContent,link:window.__m3eWebGLProjection.getDebugState().selectedGraphLinkId}));
const out={};await settle();await page.screenshot({path:`behave-${label}-start.png`});
let b=await box("b");await page.mouse.click(b.x+b.w*0.35,b.y+b.h/2);out.clickSelectsNode=(await meta()).selectedNodeId==="b";
const ra=await box("root"),a=await box("a");
await page.mouse.click((ra.x+ra.w+a.x)/2,(ra.y+ra.h/2+a.y+a.h/2)/2);await page.screenshot({path:`behave-${label}-parentedge.png`});out.afterParentEdgeClick=(await meta()).text.match(/selected: [^|]*/)?.[0];
await page.keyboard.press("Escape");
b=await box("b");const g=await box("a");await page.mouse.move(b.x+b.w*0.35,b.y+b.h/2);await page.mouse.down();await page.mouse.move(g.x+g.w*0.4,g.y+g.h/2,{steps:12});out.dropTarget=(await meta()).text.match(/drop-target: [^|]*/)?.[0];await page.mouse.up();
out.dragReparentSaved=await until(async()=>(await saved()).nodes.b.parentId==="a");
await page.keyboard.press("Meta+z");if(!(await until(async()=>(await saved()).nodes.b.parentId==="root",3000)))await page.keyboard.press("Control+z");out.undoSaved=await until(async()=>(await saved()).nodes.b.parentId==="root");
b=await box("b");await page.mouse.dblclick(b.x+b.w*0.35,b.y+b.h/2);await page.keyboard.press("Meta+a");await page.keyboard.press("Control+a");await page.keyboard.type("Edited");await page.keyboard.press("Enter");
out.inlineEditSaved=await until(async()=>(await saved()).nodes.b.text.includes("Edited"));
await page.keyboard.press("Escape");await settle();await page.screenshot({path:`behave-${label}-end.png`});out.pageErrors=[...new Set(errors)];console.log(label,JSON.stringify(out,null,1));
}finally{await browser?.close();server.kill();fs.rmSync(data,{recursive:true,force:true});}})().catch(e=>{console.error(label,"FAILED",e.message);process.exit(1)});
