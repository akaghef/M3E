const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
function fixture(count = 12) {
  const rootId = 'root';
  const nodes = { root: { id: rootId, parentId: null, children: [], nodeType: 'folder', text: 'Force verification', collapsed: false, attributes: {}, details: '', note: '', link: '' } };
  for (let i = 0; i < count; i++) {
    const id = 'node' + i, parentId = i > 2 && i % 4 !== 0 ? 'node' + (i % 3) : rootId;
    nodes[id] = { id, parentId, children: [], nodeType: 'text', text: '課題の分岐と検証条件 ' + (i + 1), collapsed: false, attributes: {}, details: '', note: '', link: '' };
    nodes[parentId].children.push(id);
  }
  return { version: 1, savedAt: new Date().toISOString(), state: { rootId, nodes, links: {}, surfaces: {}, scopes: {}, annotations: {} } };
}
async function load(page, count) {
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log(m.text().slice(0, 300)); });
  await page.goto('/viewer.html?ws=ws_disperse_acceptance&map=map_disperse_acceptance');
  await page.setInputFiles('#file-input', { name: 'force.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(fixture(count))) });
  await page.locator('#view-scatter').dispatchEvent('click');
  await expect(page.locator('#webgl-canvas')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.disperseDiagnostics()?.snapshot?.nodes.length)).toBe(count);
}
async function stop(page) {
  try {
    await expect.poll(() => page.evaluate(() => window.disperseDiagnostics()?.pendingFrame), { timeout: 30000 }).toBe(false);
  } catch (error) {
    console.log('Stop diagnostic', await page.evaluate(() => { const d = window.disperseDiagnostics(); return { ...d, snapshot: { ...d.snapshot, nodes: d.snapshot?.nodes.length, groups: d.snapshot?.groups.length } }; }));
    throw error;
  }
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}
async function download(page) {
  const event = page.waitForEvent('download'); await page.locator('#download-btn').dispatchEvent('click');
  const d = await event; return JSON.parse(fs.readFileSync(await d.path(), 'utf8'));
}
async function point(page, id) {
  return page.evaluate(id => {
    const node = window.__m3eWebGLProjection.getSnapshot().nodes.find(n => n.id === id);
    const { camera } = window.__m3eWebGLProjection.getDebugState(), r = document.querySelector('#webgl-canvas').getBoundingClientRect();
    return { x: r.left + camera.x + (node.x + node.width / 2) * camera.zoom, y: r.top + camera.y + (node.y + node.height / 2) * camera.zoom };
  }, id);
}
test('ordinary Disperse reheats, stops, drags, saves and reloads the actual app database', async ({ page }) => {
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await load(page, 12); await stop(page);
  const initial = await page.evaluate(() => window.disperseDiagnostics());
  expect(initial.engine).toBe('ot-barnes-hut'); expect(initial.snapshot.status).not.toBe('running');
  const p = await point(page, 'node4');
  await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.move(p.x + 45, p.y + 35, { steps: 4 });
  const held = await page.evaluate(() => window.disperseDiagnostics().snapshot.nodes.find(n => n.id === 'node4'));
  await page.waitForTimeout(150);
  const heldAfter = await page.evaluate(() => window.disperseDiagnostics().snapshot.nodes.find(n => n.id === 'node4'));
  expect(heldAfter.x).toBe(held.x); expect(heldAfter.y).toBe(held.y);
  await page.mouse.up(); await stop(page);
  const saved = await download(page), surface = Object.values(saved.state.surfaces).find(s => s.kind === 'scatter');
  expect(Object.keys(surface.nodeViews).length).toBeGreaterThanOrEqual(12);
  const positions = Object.fromEntries(Object.entries(surface.nodeViews).filter(([, p]) => Number.isFinite(p.x) && Number.isFinite(p.y)).map(([id, p]) => [id, { x: p.x, y: p.y }]));
  expect(Object.keys(positions)).toHaveLength(12);
  // Wait for real autosave, then reload through the normal server/SQLite path.
  await page.waitForTimeout(1600); await page.reload(); await stop(page);
  const restored = await download(page), rs = Object.values(restored.state.surfaces).find(s => s.kind === 'scatter');
  for (const id of Object.keys(positions)) expect(rs.nodeViews[id]).toMatchObject(positions[id]);
  await page.locator('#scatter-edge-length').evaluate(e => { e.value = '280'; e.dispatchEvent(new Event('input')); e.dispatchEvent(new Event('change')); });
  await expect.poll(() => page.evaluate(() => window.disperseDiagnostics().snapshot.parameters.length)).toBe(280);
  await stop(page); expect(errors).toEqual([]);
  await page.screenshot({ path: 'tmp/disperse-ordinary.png' });
});
test('ordinary Disperse 400-node physics and rendering run together and stop', async ({ page }) => {
  await load(page, 400);
  await stop(page);
  const state = await page.evaluate(() => ({ ...window.disperseDiagnostics(), render: window.__m3eWebGLProjection.getDebugState() }));
  if (state.snapshot.violations) {
    fs.writeFileSync('tmp/disperse-400-diagnostic.json', JSON.stringify(state.snapshot));
    const all = [...state.snapshot.nodes.map(n => ({ ...n, x:n.x-n.w/2, y:n.y-n.h/2, members:[n.id] })), ...state.snapshot.groups];
    const bad = [];
    for (let i=0;i<all.length;i++) for(let j=i+1;j<all.length;j++) {
      const a=all[i],b=all[j];
      if (a.members.includes(b.id)||b.members.includes(a.id)) continue;
      const px=Math.min(a.x+a.w-b.x,b.x+b.w-a.x)+16,py=Math.min(a.y+a.h-b.y,b.y+b.h-a.y)+16;
      if(px>1e-5 && py>1e-5) bad.push({a:a.id,b:b.id,px,py});
    }
    console.log(JSON.stringify(bad.slice(0,15)));
  }
  expect(state.fastFrames).toBeGreaterThan(0);
  expect(state.snapshot.nodes).toHaveLength(400);
  expect(state.snapshot.violations).toBe(0); expect(state.render.active).toBe(true);
  console.log(JSON.stringify({ nodes: 400, steps: state.snapshot.steps, status: state.snapshot.status, violations: state.snapshot.violations, stepMs: state.stepMs, p95FrameMs: [...state.frameTimes].sort((a,b) => a-b)[Math.floor(state.frameTimes.length*.95)] }));
  expect(state.snapshot.steps).toBeGreaterThan(0); expect(state.pendingFrame).toBe(false);
  await page.screenshot({ path: 'tmp/disperse-400.png' });
});

test('edit, insert, collapse, Undo/Redo and scope navigation keep the shared force lifecycle', async ({ page }) => {
  await load(page, 12); await stop(page);
  const p = await point(page, 'node0'); await page.mouse.click(p.x, p.y);
  await page.keyboard.press('F2'); const editor = page.locator('textarea.inline-node-editor');
  await expect(editor).toBeFocused(); await editor.fill('更新したカテゴリと長い検証条件'); await page.keyboard.press('Escape');
  await expect.poll(() => page.evaluate(() => window.disperseDiagnostics().snapshot.nodes.find(n => n.id === 'node0')?.label)).toBe('更新したカテゴリと長い検証条件');
  await stop(page);
  await page.keyboard.press('Meta+z');
  await expect.poll(() => page.evaluate(() => window.disperseDiagnostics().snapshot.nodes.find(n => n.id === 'node0')?.label)).toBe('課題の分岐と検証条件 1');
  await page.keyboard.press('Meta+Shift+z');
  await expect.poll(() => page.evaluate(() => window.disperseDiagnostics().snapshot.nodes.find(n => n.id === 'node0')?.label)).toBe('更新したカテゴリと長い検証条件');
  // Restore automatic force through the normal control after explicit Undo freeze.
  const animate = page.locator('#scatter-animate'); if ((await animate.getAttribute('aria-pressed')) !== 'true') await animate.dispatchEvent('click');
  await stop(page);
  const current = await point(page, 'node0'); await page.mouse.click(current.x, current.y);
  await page.locator('#scatter-collapse').dispatchEvent('click');
  await expect.poll(() => page.evaluate(() => window.disperseDiagnostics().snapshot.nodes.length)).toBeLessThan(12);
  await stop(page); await page.locator('#scatter-collapse').dispatchEvent('click');
  await expect.poll(() => page.evaluate(() => window.disperseDiagnostics().snapshot.nodes.length)).toBe(12);
  await stop(page);
  const selected = await point(page, 'node0'); await page.mouse.click(selected.x, selected.y);
  await page.keyboard.press('Tab'); await expect(editor).toBeFocused(); await editor.fill('追加した検証項目'); await page.keyboard.press('Escape');
  await expect.poll(() => page.evaluate(() => window.disperseDiagnostics().snapshot.nodes.some(n => n.label === '追加した検証項目'))).toBe(true);
  await stop(page);
  // Enter the existing selected subtree scope via the standard command.
  await page.keyboard.press(']');
  await expect(page.locator('#meta')).not.toHaveAttribute('data-scope-id', 'root');
  await page.keyboard.press('['); await expect(page.locator('#meta')).toHaveAttribute('data-scope-id', 'root');
});

test('WebGL node and GraphLink authoring use the same canonical commands as SVG', async ({ page }) => {
  await load(page,12); await stop(page);
  await page.keyboard.press('e');
  let p=await point(page,'node4'); await page.mouse.click(p.x,p.y);
  p=await point(page,'node5'); await page.mouse.click(p.x,p.y);
  await expect.poll(()=>page.evaluate(()=>window.__m3eWebGLProjection.getSnapshot().graphLinks.length)).toBe(1);
  await expect.poll(()=>page.evaluate(()=>window.disperseDiagnostics().snapshot.links.length)).toBe(1);
  await stop(page);
  await page.keyboard.press('v');
  await page.mouse.click(900,600);
  await expect(page.locator('#meta')).toContainText('nodes: 14');
  await expect.poll(()=>page.evaluate(()=>window.disperseDiagnostics().snapshot.nodes.length)).toBe(13);
  await page.keyboard.press('Escape');
  await stop(page);
});

test('repeated drag reheats keep the force set where the camera is', async ({ page }) => {
  // Each drag ends in a fresh run. Pulling towards the world origin and the
  // uneven parent/branch constraint split each walked the whole set ~70 world
  // units per run, so a few drags carried it off-camera.
  await load(page, 12); await stop(page);
  const centroid = () => page.evaluate(() => {
    const nodes = window.disperseDiagnostics().snapshot.nodes;
    return { x: nodes.reduce((sum, n) => sum + n.x, 0) / nodes.length, y: nodes.reduce((sum, n) => sum + n.y, 0) / nodes.length };
  });
  const start = await centroid();
  for (let run = 0; run < 6; run++) {
    const sign = run % 2 ? -1 : 1, p = await point(page, 'node4');
    await page.mouse.move(p.x, p.y); await page.mouse.down();
    await page.mouse.move(p.x + sign * 45, p.y + sign * 35, { steps: 4 }); await page.mouse.up();
    await stop(page);
  }
  const end = await centroid();
  // The drags themselves move the set a little (~10); the old drift was ~180.
  expect(Math.hypot(end.x - start.x, end.y - start.y)).toBeLessThan(40);
  const r = await page.locator('#webgl-canvas').boundingBox();
  for (let i = 0; i < 12; i++) {
    const p = await point(page, 'node' + i);
    expect(p.x).toBeGreaterThan(r.x); expect(p.x).toBeLessThan(r.x + r.width);
    expect(p.y).toBeGreaterThan(r.y); expect(p.y).toBeLessThan(r.y + r.height);
  }
});

test("graph reading shares the filtered slice with downloads and returns to the Viewer", async ({page}, testInfo) => {
  const errors = [];
  page.on("pageerror", error=>{ errors.push(error.message); console.log(error.message); });
  await page.goto('/viewer.html?ws=ws_disperse_acceptance&map=map_disperse_acceptance');
  const data = fixture(8);
  data.state.nodes.node0.details = "```mermaid\ngraph LR\nA --> B\n```";
  data.state.links = {ab:{id:"ab",sourceNodeId:"node0",targetNodeId:"node1",direction:"forward",label:"根拠"},
    bc:{id:"bc",sourceNodeId:"node1",targetNodeId:"node2",direction:"forward",label:"前提"}};
  await page.setInputFiles('#file-input', {name:'reading.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
  await page.locator('#view-scatter').dispatchEvent('click');
  await expect.poll(()=>page.evaluate(()=>window.disperseDiagnostics()?.snapshot?.nodes.length)).toBe(8);
  const menu = page.getByRole("button",{name:"View",exact:true});
  const open = async () => {
    await menu.click();
    await page.locator("#wb-view-menu").getByText("関係と履歴").click();
  };
  await menu.click();
  await page.locator("#wb-view-menu").getByText("Rank-flow").click();
  await expect.poll(()=>page.evaluate(()=>window.disperseDiagnostics().snapshot.nodes.find(n=>n.id==="node2").rankX)).toBeGreaterThan(350);
  await open();
  const dialog=page.locator("dialog.reading");
  await expect(dialog).toBeVisible();
  const rows = dialog.locator("tbody tr");
  await expect(rows).toHaveCount(8);
  await rows.first().click();
  await dialog.locator(".radius").selectOption("1");
  await expect(rows).toHaveCount(4);
  await dialog.locator("textarea").fill("再確認");
  const exportFile = async (kind) => {
    await dialog.locator(".format").selectOption(kind);
    const promise=page.waitForEvent("download",{timeout:5000});
    await dialog.locator(".save").click();
    return fs.readFileSync(await (await promise).path());
  };
  const reading=JSON.parse((await exportFile("4")).toString());
  expect(reading.nodes).toHaveLength(4);
  expect(reading.annotations.node0).toBe("再確認");
  await dialog.locator(".mode").selectOption("1");
  await expect(dialog.locator("svg [data-card]")).toHaveCount(4);
  await dialog.getByText("全体を表示").click();
  expect(await dialog.locator(".results").evaluate(el=>el.scrollWidth <= el.clientWidth+1)).toBe(true);
  await dialog.getByText("実寸に戻す").click();
  await dialog.getByText("向きの例を再生").click();
  await dialog.getByText("再生を停止").click();
  const html=(await exportFile("0")).toString();
  expect(html).toContain("<svg"); expect(html).not.toContain("検証条件 8");
  await dialog.locator(".layout").selectOption("1");
  await expect(dialog.locator(".results svg")).toBeVisible();
  const svg=(await exportFile("1")).toString();
  expect(svg).toContain("<path");
  expect(svg).toContain("data:image/png");
  expect(svg).not.toContain("検証条件 8");
  expect((await exportFile("2")).subarray(1,4).toString()).toBe("PNG");
  const thumb=await exportFile("3");
  expect(Math.max(thumb.readUInt32BE(16),thumb.readUInt32BE(20))).toBeLessThanOrEqual(384);
  await dialog.locator(".radius").selectOption("0");
  await dialog.locator(".mode").selectOption("0");
  await page.screenshot({path:testInfo.outputPath("reading.png")});
  const input=dialog.locator('input[type="file"]');
  const upload=async (name,obj)=>input.setInputFiles({name,mimeType:"application/json",buffer:Buffer.from(JSON.stringify(obj))});
  await upload("notes.canvas",{nodes:[{id:"c",type:"file",file:"日本語/文書.md",x:0,y:0},{id:"t",type:"text",text:"検討",x:400,y:0}],edges:[{id:"l",fromNode:"c",toNode:"t"}]});
  await expect(dialog.getByText("Obsidian で開く")).toHaveAttribute("href",/^obsidian:/);
  await dialog.getByText("別マップに取り込む").click();
  const created=dialog.locator(".summary a");
  await expect(created).toBeVisible();
  const tab=await page.context().newPage();
  await tab.goto(await created.evaluate(a=>a.href));
  await expect(tab.locator("#webgl-canvas")).toBeVisible();
  const persisted=await download(tab);
  expect(Object.values(persisted.state.nodes).find(n=>n.text==="文書").link).toMatch(/^obsidian:/);
  expect(Object.values(persisted.state.links)).toHaveLength(1);
  await tab.close();
  await upload("atlas.json",{nodes:[{name:"Scope.base",module:"Scope",kind:"def"},{name:"Scope.test",module:"Scope",kind:"theorem",dependencies:["Scope.base"]}]});
  await expect(rows.last()).toContainText("Scope.base");
  await expect(rows.last().locator("td").first()).toHaveText("1");
  await upload("chain.json", {nodes: [
    {name:"表示.定義", module:"A"},
    {name:"範囲外の補題", module:"B", dependencies:["表示.定義"]},
    {name:"表示.定理", module:"C", dependencies:["範囲外の補題"]},
  ]});
  await dialog.locator(".inferred").check();
  expect(JSON.parse(await exportFile("4")).edges.find(e=>e.inferred)?.evidence).toContain("範囲外の補題");
  await dialog.getByRole("searchbox").fill("表示.");
  await expect(rows).toHaveCount(2);
  expect(JSON.parse(await exportFile("4")).edges).toEqual([]);
  await expect(dialog.locator(".inspected")).not.toContainText("範囲外の補題");
  await dialog.locator(".inferred").uncheck();
  const proposal=JSON.parse(JSON.stringify(reading));
  proposal.nodes[0].title="検証済みの案";
  await upload("proposal.json",proposal);
  await expect(rows.first()).toContainText("検証済みの案");
  await dialog.locator(".mode").selectOption("4");
  await dialog.getByText("名前を採用").click();
  await expect(dialog).toHaveCount(0);
  expect((await download(page)).state.nodes.node0.text).toBe("検証済みの案");
  await open();
  await dialog.locator(".inspected button").first().click();
  await expect(dialog).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("home node search opens the saved target", async ({page})=>{
  for (const name of ["設計","実装"]) {
    const doc=fixture(8);
    doc.state.nodes.root.text=name;
    const saved=await page.request.post("/api/maps/import-file",{data:{filename:"example.json",content:JSON.stringify(doc)}});
    expect(saved.ok()).toBeTruthy();
  }
  await page.goto("/home.html");
  const query=page.locator("#home-search");
  await query.fill("課題の分岐");
  await query.press("Enter");
  const hits=page.locator("#home-content-results a");
  await expect(hits).toHaveCount(16);
  await hits.first().click();
  await expect(page).toHaveURL(/[?&]node=/);
  await expect(page.locator("#webgl-canvas")).toBeVisible();
  const node=new URL(page.url()).searchParams.get("node");
  await expect.poll(()=>page.evaluate(()=>window.__m3eWebGLProjection.getDebugState().selectedNodeIds)).toContain(node);
});

for (const [direction, axis] of [["横", "y"], ["縦", "x"]]) {
test("context menu aligns a selection and edits the saved Disperse map along " + axis, async ({page})=>{
  const doc=fixture(8);
  const {id}=await (await page.request.post("/api/maps/import-file",{data:{filename:"example.json",content:JSON.stringify(doc)}})).json();
  page.on("pageerror",e=>console.log("page error",e.message));
  page.on("response",async r=>{if (r.status()>=400) console.log(r.url(),(await r.text()).slice(0,240));});
  await page.goto("/viewer.html?ws=ws_disperse_acceptance&map="+id);
  await expect.poll(()=>page.evaluate(()=>window.__m3eWebGLProjection?.getSnapshot()?.nodes.length)).toBe(9);
  await page.getByRole("button",{name:"View",exact:true}).click();
  await page.locator("#wb-view-menu").getByText("Disperse",{exact:true}).click({timeout:3000});
  await expect.poll(()=>page.evaluate(()=>window.disperseDiagnostics()?.snapshot?.nodes.length)).toBe(8);
  await stop(page);
  const click=async (id,options)=>{
    const p=await point(page,id);
    await page.mouse.click(p.x,p.y,options);
  };
  await click("node4");
  await page.keyboard.press("F2");
  const editor=page.locator("textarea.inline-node-editor");
  await expect(editor).toBeFocused({timeout:3500});
  await editor.fill("接続元"); await page.keyboard.press("Escape");
  await stop(page);
  await click("node4");
  await page.keyboard.down("Meta");
  await click("node5");
  await page.keyboard.up("Meta");
  await click("node4",{button:"right"});
  await page.locator(".scope-context-menu-item",{hasText:"選択を"+direction+"にそろえる"}).click({timeout:3500});
  expect((await point(page,"node4"))[axis]).toBeCloseTo((await point(page,"node5"))[axis]);
  await click("node4",{button:"right"});
  await page.getByText("ここから線を引く",{exact:true}).click({timeout:3500});
  await click("node5");
  await expect.poll(()=>page.evaluate(()=>window.__m3eWebGLProjection.getSnapshot().graphLinks.length),{timeout:4000}).toBe(1);
  await page.waitForTimeout(1600);
  await page.reload();
  await expect(page.locator("#webgl-canvas")).toBeVisible();
  const restored=(await download(page)).state;
  expect(Object.keys(restored.links)).toHaveLength(1);
  expect(restored.nodes.node4.text).toBe("接続元");
  const stored=Object.values(restored.surfaces).find(s=>s.kind==="scatter");
  expect(stored.nodeViews.node4).toBeDefined();
  if (axis === "y") expect(stored.nodeViews.node4.y).toBeCloseTo(stored.nodeViews.node5.y);
  expect((await point(page,"node4"))[axis]).toBeCloseTo((await point(page,"node5"))[axis]);
});
}
