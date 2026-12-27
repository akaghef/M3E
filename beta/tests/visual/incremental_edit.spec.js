const { openInspector } = require("../helpers/viewer_test_utils");
const {test,expect}=require("@playwright/test");
const { nodeClass, rememberNode, rememberedNode, nodeWidth, edgePathByTarget, nodeWorld, nodeText, graphLinkPath } = require("../paint_scene");
const {keysBetween}=require("../../dist/shared/record_model/order_key.js");
const base=require("../fixtures/shortcut_test.json");
test.use({launchOptions:{args:["--use-angle=swiftshader","--enable-unsafe-swiftshader"]}});

for(const renderer of ["svg","webgl"]) {
  test.describe(`${renderer} incremental editing`,()=>{
    let errors,saved;
    test.beforeEach(async({page})=>{
      errors=[]; saved=[]; page.on("pageerror",error=>errors.push(error.message));
      const fixture=structuredClone(base);
      for(let i=0;i<300;i++) {
        const id=`extra-${i}`;
        fixture.state.nodes[id]={...fixture.state.nodes["child-b"],id,text:`Node ${i}`,children:[]};
        fixture.state.nodes.root.children.push(id);
      }
      if(test.info().title.includes("alias")) {
        Object.assign(fixture.state.nodes["extra-299"],{nodeType:"alias",targetNodeId:"child-b",aliasLabel:"",access:"read"});
        fixture.state.links={related:{id:"related",sourceNodeId:"child-b",targetNodeId:"child-c",label:"関連",style:"default",direction:"forward",color:"#7c3aed"}};
      }
      if(test.info().title.includes("as itself")) for(const {children} of Object.values(fixture.state.nodes)) {
        const keys=keysBetween(undefined,undefined,children.length); // As the store keeps them.
        children.forEach((id,i)=>{fixture.state.nodes[id].edgeOrder=keys[i];});
      }
      await page.addInitScript(()=>Object.defineProperty(navigator,"platform",{get:()=>"MacIntel"}));
      await page.route("**/api/**",route=>{
        const url=new URL(route.request().url());
        if(url.pathname==="/api/maps/incremental-fixture" && route.request().method()==="GET") return route.fulfill({json:fixture});
        if(url.pathname==="/api/maps/incremental-fixture/commands") saved.push(...route.request().postDataJSON().changes);
        return route.fulfill({json:{ok:true,enabled:false,available:false}});
      });
      await page.goto(`/viewer.html?renderer=${renderer}&map=incremental-fixture&testRun=incremental-${renderer}-${Date.now()}`);
      await expect(page.locator("#board")).toHaveAttribute("data-ready","true");
      await expect(page.locator("#meta")).toContainText("nodes: 307");
      if(renderer==="webgl") await expect.poll(()=>page.evaluate(()=>Boolean(window.__m3eWebGLProjection?.getDebugState().active))).toBe(true);
      await openInspector(page);
      await page.locator("#board").focus();
      await expect(page.locator("#board")).toBeFocused();
      await page.keyboard.press("ArrowRight"); await page.keyboard.press("ArrowDown");
      await expect(page.locator("#meta")).toHaveAttribute("data-selected-node-id","child-b");
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    });
    test.afterEach(()=>expect(errors).toEqual([]));

    test("selection and range selection retain layout and unrelated SVG fragments",async({page})=>{
      const revision=await page.locator("#board").getAttribute("data-render-revision");
      await rememberNode(page, "extra-299");
      await page.keyboard.press("ArrowDown");
      await expect(page.locator("#meta")).toHaveAttribute("data-selected-node-id","child-c");
      await expect.poll(() => nodeClass(page, "child-c")).toMatch(/primary-selected/);
      await expect.poll(() => nodeClass(page, "child-b")).not.toMatch(/selected/);
      await page.keyboard.press("Shift+ArrowUp");
      await expect.poll(() => nodeClass(page, "child-b")).toMatch(/selected/);
      await expect.poll(() => nodeClass(page, "child-c")).toMatch(/selected/);
      expect(await page.locator("#board").getAttribute("data-render-revision")).toBe(revision);
      expect(await rememberedNode(page, "extra-299")).toBe(true);
    });

    test("remeasures a resized label only, keeps distant DOM, updates curve and hit box",async({page},testInfo)=>{
      await rememberNode(page, "extra-299");
      const oldHit = await nodeWidth(page, "child-b");
      const oldEdge = await edgePathByTarget(page, "child-b");
      await page.keyboard.press("F2");
      const editor=page.locator("textarea.inline-node-editor");
      await editor.fill("日本語の編集で横幅が伸びるラベル");
      const revision=await page.locator("#board").getAttribute("data-render-revision");
      await page.keyboard.press("Escape");
      await expect(editor).toHaveCount(0);
      const work=await page.locator("#board").evaluate(el=>JSON.parse(el.dataset.editWork));
      expect(work.incremental).toBe(true); expect(work.measured).toBe(1);
      expect(work.nodes).toBeLessThan(10);
      expect(Number(await page.locator("#board").getAttribute("data-render-revision"))).toBe(Number(revision)+1);
      expect(await rememberedNode(page, "extra-299")).toBe(true);
      expect(Number(await nodeWidth(page, "child-b"))>Number(oldHit)).toBe(true);
      if(renderer==="webgl") {
        await expect.poll(()=>page.evaluate(()=>window.__m3eWebGLProjection.getSnapshot().nodes.find(n=>n.id==="child-b").label)).toContain("日本語");
        const box=await nodeWorld(page, "child-b");
        const hit=await page.evaluate(()=>window.__m3eWebGLProjection.getSnapshot().nodes.find(n=>n.id==="child-b"));
        expect(hit.x).toBe(box.x); expect(hit.width).toBe(box.width);
      }
      await page.keyboard.press("F2"); await editor.fill("複数行\n二行目\n三行目\n四行目"); await page.keyboard.press("Escape");
      expect(await edgePathByTarget(page, "child-b")).not.toBe(oldEdge);
      await page.keyboard.press("0"); await page.keyboard.press("F2"); await page.keyboard.press("Escape");
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      // The camera intentionally refines raster quality 120 ms after zoom stops.
      await page.waitForTimeout(200);
      await page.screenshot({path:testInfo.outputPath(`incremental-${renderer}.png`)});
      await page.keyboard.press("Meta+z");
      await expect.poll(() => nodeText(page, "child-b")).toContain("日本語");
    });

    test("commit + sibling/child insertion renders once and preserves two Undo steps",async({page})=>{
      const editor=page.locator("textarea.inline-node-editor");
      await page.keyboard.press("F2"); await editor.fill("確定した名前");
      const revision=Number(await page.locator("#board").getAttribute("data-render-revision"));
      await page.keyboard.press("Enter");
      await expect(editor).toBeFocused(); await expect(editor).toHaveValue("");
      await expect(page.locator("#meta")).toContainText("nodes: 308");
      expect(Number(await page.locator("#board").getAttribute("data-render-revision"))).toBe(revision+1);
      const work=await page.locator("#board").evaluate(el=>JSON.parse(el.dataset.editWork));
      expect(work.measured).toBe(2);
      await page.keyboard.press("Escape"); await page.keyboard.press("Meta+z");
      await expect(page.locator("#meta")).toContainText("nodes: 307");
      await expect.poll(() => nodeText(page, "child-b")).toBe("確定した名前");
      await page.keyboard.press("Meta+z");
      await expect.poll(() => nodeText(page, "child-b")).toBe("Child B");
      await page.keyboard.press("F2"); await editor.fill("子を持つ親");
      const beforeTab=Number(await page.locator("#board").getAttribute("data-render-revision"));
      await page.keyboard.press("Tab");
      await expect(editor).toBeFocused(); await expect(editor).toHaveValue("");
      expect(Number(await page.locator("#board").getAttribute("data-render-revision"))).toBe(beforeTab+1);
      await expect(page.locator("#meta")).toContainText("nodes: 308");
    });

    if(renderer==="webgl") test("the selection frame comes back with an undo",async({page})=>{
      const selected=id=>expect(page.locator("#meta")).toHaveAttribute("data-selected-node-id",id);
      const framed=()=>page.evaluate(()=>window.__m3eWebGLProjection.getDebugState().selectedNodeIds);
      await page.keyboard.press("Delete"); await selected("root"); await expect.poll(framed).toEqual(["root"]);
      await page.keyboard.press("Meta+z"); await selected("child-b"); await expect.poll(framed).toEqual(["child-b"]);
    });

    test("a node added with Enter or Tab is saved and sent to the other tabs as itself",async({page})=>{
      await page.evaluate(()=>{window.sent=[];new BroadcastChannel("m3e-map-incremental-fixture").onmessage=event=>window.sent.push(event.data);});
      const editor=page.locator("textarea.inline-node-editor"),added=[];
      await page.keyboard.press("F2");
      for(const key of ["Enter","Tab"]) {
        await page.keyboard.press(key); await expect(editor).toHaveValue("");
        added.push(await page.locator("#meta").getAttribute("data-selected-node-id"));
        await editor.fill(`${key} で足した`);
      }
      await page.keyboard.press("Escape");
      await expect(page.locator("#meta")).toContainText("nodes: 309");
      const about=changes=>[...new Set(changes.filter(one=>["node","edge","attribute"].includes(one.kind)).map(one=>one.key[0]))];
      await expect.poll(()=>about(saved)).toEqual(added);
      const sent=await page.evaluate(()=>window.sent.filter(one=>one.type!=="STATE_REQUEST"));
      expect([...new Set(sent.map(one=>one.type))]).toEqual(["STATE_DELTA"]);
      expect([...new Set(sent.flatMap(one=>one.patch.records.filter(record=>record.collection==="nodes").map(record=>record.id)))]).toEqual(added);
    });

    test("alias followers and GraphLink geometry update with the resized target",async({page})=>{
      const before=await graphLinkPath(page, "related");
      await page.keyboard.press("F2");
      await page.locator("textarea.inline-node-editor").fill("参照先の文字を変更\n複数行のサイズ");
      await page.keyboard.press("Escape");
      const work=await page.locator("#board").evaluate(el=>JSON.parse(el.dataset.editWork));
      expect(work.measured).toBe(2);
      await expect.poll(() => nodeText(page, "extra-299")).toContain("参照先の文字を変更");
      expect(await graphLinkPath(page, "related")).not.toBe(before);
      if(renderer==="webgl") {
        await expect.poll(()=>page.evaluate(()=>window.__m3eWebGLProjection.getSnapshot().nodes.find(n=>n.id==="extra-299").label)).toContain("参照先の文字を変更");
        expect(await page.evaluate(()=>window.__m3eWebGLProjection.getSnapshot().graphLinks[0].points.length)).toBeGreaterThan(2);
      }
    });
  });
}
