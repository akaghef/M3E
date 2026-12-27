const { openInspector } = require("../helpers/viewer_test_utils");
const { test, expect } = require("@playwright/test");
const { createHash } = require("node:crypto");
const fs = require("node:fs"), http = require("node:http");
const sharp = require("sharp");
const { blobStoreFor } = require("../../dist/node/blob/blob_store.js");
const { handleBlobHttp } = require("../../dist/node/blob/blob_http.js");
const { keysBetween } = require("../../dist/shared/record_model/order_key.js");
const { THEMES } = require("../../dist/shared/design_tokens.js");
const { clickNode, edgePairs, nodeBox, nodeText, selectedNodeId } = require("../paint_scene");

// Image files dropped on the page and pasted into it. The drags are Chromium's own, with files on disk, and the
// images go to the real blob store. What the viewer saves is read from its Commands.

test.use({ viewport: { width: 1500, height: 1200 },
  launchOptions: { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] } });

const X = "m3e:nodeType:image";
const OLD = { [`${X}/blob`]: `sha256:${"a".repeat(64)}`, [`${X}/width`]: 700, [`${X}/height`]: 500, [`${X}/mime`]: "image/png", [`${X}/thumb`]: `sha256:${"b".repeat(64)}` };

function savedMap(kind, more) {
  const nodes = {};
  const add = (id, parentId, text, extra = {}) => {
    nodes[id] = { id, parentId, text, nodeType: "text", children: [], collapsed: false, details: "", note: "", attributes: {}, link: "", ...extra };
    if (parentId) nodes[parentId].children.push(id);
  };
  const image = (id, text) => add(id, "wing", text, { nodeType: "image", extensions: [`${X}@1`], attributes: { ...OLD, "judge:keep": "yes" } });
  add("root", null, "機体");
  add("wing", "root", "翼");
  add("boom", "root", "ブーム");
  add("other", "root", "", { nodeType: "alias", targetNodeId: "boom", aliasLabel: "別名", access: "read" });
  image("hub", "共用ハブ");
  image("plate", "板");
  if (more) {
    add("many", "root", "多数", { collapsed: true });
    for (let i = 0; i < more; i++) add(`n${i}`, "many", `部品 ${i}`);
  }
  for (const { children } of Object.values(nodes)) {
    const keys = keysBetween(undefined, undefined, children.length); // As the store keeps them.
    children.forEach((id, i) => { nodes[id].edgeOrder = keys[i]; });
  }
  const surface = `surface:root:${kind}`;
  return { version: 1, savedAt: "2026-01-01T00:00:00.000Z", state: { rootId: "root", nodes,
    scopes: { "scope:root": { id: "scope:root", label: "機体", rootNodeIds: ["root"], relationIds: ["made"], primarySurfaceId: surface } },
    surfaces: { [surface]: { id: surface, scopeId: "scope:root", kind, layout: kind, surfaceView: { direction: "right", space: "normal" }, nodeViews: {} } },
    links: { made: { id: "made", sourceNodeId: "plate", targetNodeId: "hub", relationType: "m3e:consist-of", direction: "forward" } } } };
}

let blobs;
test.beforeEach(async ({}, testInfo) => {
  const store = blobStoreFor(testInfo.outputPath("data"));
  blobs = http.createServer((req, res) => void handleBlobHttp(req, res, { store }));
  await new Promise((resolve) => blobs.listen(0, "127.0.0.1", resolve));
});
test.afterEach(async () => { blobs.closeAllConnections(); await new Promise((resolve) => blobs.close(resolve)); });

/** Opens the map. With `held` the uploads wait until `release` is called. */
async function open(page, { surface = "tree", renderer = "webgl", more = 0, held = false, access = "edit" } = {}) {
  const commands = [], uploads = [], errors = [];
  let release;
  const released = held ? new Promise((resolve) => { release = resolve; }) : Promise.resolve();
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/api/**", async (route) => {
    const request = route.request(), { pathname } = new URL(request.url());
    if (pathname.startsWith("/api/blobs")) {
      if (request.method() === "POST") { uploads.push(request.headers()["content-type"]); await released; }
      await route.continue({ url: `http://127.0.0.1:${blobs.address().port}${pathname}` });
    } else if (pathname === "/api/maps/image-input" && request.method() === "GET") await route.fulfill({ json: savedMap(surface, more) });
    else if (pathname === "/api/maps/image-input/commands") {
      // Disperse saves where its nodes come to rest as well. That is not about the images.
      const changes = request.postDataJSON().changes.filter((one) => ["node", "attribute", "edge", "graph-link"].includes(one.kind));
      if (changes.length) commands.push(changes);
      await route.fulfill({ json: { ok: true, savedAt: "2026-01-01T00:00:01.000Z" } });
    } else await route.fulfill({ json: { ok: true, enabled: false, available: false } });
  });
  await page.goto(`/viewer.html?map=image-input&surface=${surface}&renderer=${renderer}&access=${access}`);
  await expect(page.locator("#board")).toHaveAttribute("data-ready", "true");
  if (surface !== "radial") await expect.poll(() => page.evaluate(() => Boolean(window.__m3eWebGLProjection?.getDebugState().active))).toBe(renderer === "webgl");
  return { commands, uploads, errors, release: () => release() };
}

const picture = (width, height, colour, format = "png") => sharp({ create: { width, height, channels: 3, background: colour } })[format]().toBuffer();
async function write(testInfo, files) {
  const paths = {};
  for (const [name, bytes] of Object.entries(files)) fs.writeFileSync(paths[name] = testInfo.outputPath(name), await bytes);
  return paths;
}
const refOf = (file) => `sha256:${createHash("sha256").update(fs.readFileSync(file)).digest("hex")}`;

/** The middle of a node, once Disperse is at rest and the camera, which fits it one frame later, has moved. */
async function middle(page, id) {
  let last = null;
  await expect.poll(async () => {
    const before = last;
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    last = await page.evaluate(() => window.disperseDiagnostics().pendingFrame) ? null : await nodeBox(page, id);
    return last !== null && JSON.stringify(last) === JSON.stringify(before);
  }, { intervals: [100], timeout: 20_000 }).toBe(true);
  return { x: last.x + last.width / 2, y: last.y + last.height / 2 };
}

/** A place on the board with no node near it. */
async function emptySpace(page) {
  await middle(page, "boom");
  return page.evaluate(() => {
    const board = document.querySelector("#board"), area = board.getBoundingClientRect(), nodes = window.m3ePaintRead().nodes.map((node) => node.viewport);
    for (let y = area.bottom - 160; y > area.top + 130; y -= 40) for (let x = area.left + 110; x < area.right - 340; x += 40) {
      if (board.contains(document.elementFromPoint(x, y)) && nodes.every((n) => x < n.x - 60 || x > n.x + n.width + 60 || y < n.y - 40 || y > n.y + n.height + 40)) return { x, y };
    }
    throw new Error("no empty space");
  });
}

async function drag(page, files, { x, y }, steps = ["dragEnter", "dragOver", "drop"]) {
  const cdp = await page.context().newCDPSession(page);
  for (const type of steps) await cdp.send("Input.dispatchDragEvent", { type, x, y, data: { items: [], files, dragOperationsMask: 1 } });
  await cdp.detach();
}

/** Presses the paste key. The clipboard holds `files` and not what was copied on this machine. */
async function paste(page, files) {
  const given = files.map(([name, file]) => ({ name, bytes: fs.readFileSync(file).toString("base64") }));
  await page.evaluate((given) => window.addEventListener("paste", (event) => {
    const clipboardData = new DataTransfer();
    for (const { name, bytes } of given) clipboardData.items.add(new File([Uint8Array.from(atob(bytes), (c) => c.charCodeAt(0))], name, { type: "image/png" }));
    Object.defineProperty(event, "clipboardData", { value: clipboardData });
  }, { capture: true, once: true }), given);
  await page.keyboard.press("ControlOrMeta+v");
}

const status = (page) => page.locator("#status");
const nodeCount = (page, count) => expect(page.locator("#meta")).toContainText(`nodes: ${count} `);
/** The saved Command number `index`, when it has come. */
async function saved(commands, index) {
  await expect.poll(() => commands.length).toBeGreaterThan(index);
  return commands[index];
}
const created = (changes) => changes.filter((one) => one.kind === "node" && one.op === "create").sort((a, b) =>
  parentEdge(changes, a.key[0]).ord < parentEdge(changes, b.key[0]).ord ? -1 : 1).map((one) => ({ id: one.key[0], text: one.after.text, parentId: parentEdge(changes, one.key[0]).parentId }));
const parentEdge = (changes, id) => changes.find((one) => one.kind === "edge" && one.key[0] === id).after;
const attributes = (changes, id) => Object.fromEntries(changes.filter((one) => one.kind === "attribute" && one.key[1] === id).map((one) => [one.key[2], one.after?.value]));

const MARK = [1, 3, 5].map((at) => parseInt(THEMES.light.target.slice(at, at + 2), 16));
/** How much of the screen around a node has the colour of the drop mark. The edges beside it can have that colour too. */
async function markAround(page, id) {
  const { x, y, width, height } = await nodeBox(page, id);
  const clip = { x: Math.max(0, x - 14), y: Math.max(0, y - 14), width: width + 28, height: height + 28 };
  const { data } = await sharp(await page.screenshot({ clip })).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let count = 0;
  for (let i = 0; i < data.length; i += 3) if (Math.abs(data[i] - MARK[0]) + Math.abs(data[i + 1] - MARK[1]) + Math.abs(data[i + 2] - MARK[2]) < 30) count++;
  return count;
}

for (const [surface, renderer] of [["tree", "webgl"], ["tree", "svg"], ["scatter", "webgl"], ["scatter", "svg"]]) {
  test.describe(`${surface} ${renderer}`, () => {
    test("files dropped on a node become its last children in one step", async ({ page }, testInfo) => {
      const { commands, errors } = await open(page, { surface, renderer });
      const files = await write(testInfo, { "翼.リブ.png": picture(900, 600, "#2a7"), "桁.jpg": picture(300, 200, "#a42", "jpeg") });
      await drag(page, Object.values(files), await middle(page, "wing"));
      await expect(status(page)).toHaveText("画像を 2 枚入れました。");
      await nodeCount(page, 8);
      const changes = await saved(commands, 0), [rib, spar] = created(changes);
      expect([rib.text, rib.parentId, spar.text, spar.parentId]).toEqual(["翼.リブ", "wing", "桁", "wing"]);
      expect(attributes(changes, rib.id)).toEqual({ [`${X}/blob`]: refOf(files["翼.リブ.png"]), [`${X}/width`]: 900, [`${X}/height`]: 600, [`${X}/mime`]: "image/png",
        [`${X}/thumb`]: expect.stringMatching(/^sha256:[0-9a-f]{64}$/) });
      expect(attributes(changes, spar.id)).toEqual({ [`${X}/blob`]: refOf(files["桁.jpg"]), [`${X}/width`]: 300, [`${X}/height`]: 200, [`${X}/mime`]: "image/jpeg" });
      expect(parentEdge(changes, rib.id).ord > keysBetween(undefined, undefined, 2)[1]).toBe(true); // After the children that were there.
      expect(changes).toHaveLength(2 + 2 + 9);
      expect(await selectedNodeId(page)).toBe(rib.id);
      expect(await nodeText(page, rib.id)).toBe("翼.リブ");
      const framed = () => page.evaluate(() => window.__m3eWebGLProjection.getDebugState().selectedNodeIds);
      if (renderer === "webgl") await expect.poll(framed).toEqual([rib.id]);

      await page.keyboard.press("ControlOrMeta+z");
      await nodeCount(page, 6);
      if (renderer === "webgl") await expect.poll(framed).toEqual(["root"]);
      expect((await saved(commands, 1)).filter((one) => one.kind === "node").map((one) => [one.op, one.key[0]]).sort()).toEqual([["delete", rib.id], ["delete", spar.id]].sort());
      await page.keyboard.press("ControlOrMeta+Shift+z");
      await nodeCount(page, 8);
      expect(created(await saved(commands, 2))).toEqual([rib, spar]);
      expect(errors).toEqual([]);
    });

    test("one file on an image node replaces the picture and nothing else", async ({ page }, testInfo) => {
      const { commands, uploads } = await open(page, { surface, renderer });
      const files = await write(testInfo, { "小.webp": picture(120, 80, "#46c", "webp"), "別.png": picture(200, 200, "#83a") });
      await drag(page, [files["小.webp"]], await middle(page, "hub"));
      await expect(status(page)).toHaveText("画像を差し替えました。");
      const changes = await saved(commands, 0);
      expect(changes.every((one) => one.kind === "attribute" && one.key[1] === "hub")).toBe(true);
      // A picture that is small already has no thumbnail, so the old one goes.
      expect(attributes(changes, "hub")).toEqual({ [`${X}/blob`]: refOf(files["小.webp"]), [`${X}/width`]: 120, [`${X}/height`]: 80, [`${X}/mime`]: "image/webp", [`${X}/thumb`]: undefined });
      await page.keyboard.press("ControlOrMeta+z");
      expect(attributes(await saved(commands, 1), "hub")).toEqual(OLD);

      await drag(page, Object.values(files), await middle(page, "hub"));
      await expect(status(page)).toHaveText("画像 node に落とせるのは 1 枚です。");
      await drag(page, [files["別.png"]], await middle(page, "other"));
      await expect(status(page)).toHaveText("Alias nodes cannot own children.");
      await page.waitForTimeout(900); // Past the autosave.
      expect([commands.length, uploads.length]).toEqual([2, 1]);
      await nodeCount(page, 6);
    });

    test("empty space and a paste mean the selected node", async ({ page }, testInfo) => {
      const { commands } = await open(page, { surface, renderer });
      const { "新しい.png": file } = await write(testInfo, { "新しい.png": picture(300, 200, "#83a") });
      await middle(page, "boom");
      await clickNode(page, "boom");
      await expect.poll(() => selectedNodeId(page)).toBe("boom");
      await drag(page, [file], await emptySpace(page));
      const [dropped] = created(await saved(commands, 0));
      expect(dropped).toMatchObject({ text: "新しい", parentId: "boom" });
      // The new node is selected now. A pasted image becomes its child, although an image node is selected.
      expect(await selectedNodeId(page)).toBe(dropped.id);
      await paste(page, [["image.png", file]]);
      expect(created(await saved(commands, 1))).toMatchObject([{ text: "画像", parentId: dropped.id }]);
    });

    test("the node that would receive the files is marked", async ({ page }, testInfo) => {
      const { commands } = await open(page, { surface, renderer });
      const { "a.png": file } = await write(testInfo, { "a.png": picture(30, 20, "#83a") });
      const wing = await middle(page, "wing"), other = await middle(page, "other"), mark = () => markAround(page, "wing");
      const unmarked = await mark();
      await drag(page, [file], wing, ["dragEnter", "dragOver"]);
      await expect.poll(mark).toBeGreaterThan(unmarked + 40);
      await drag(page, [file], other, ["dragOver"]);
      await expect.poll(mark).toBe(unmarked);
      await drag(page, [file], wing, ["dragOver"]);
      await expect.poll(mark).toBeGreaterThan(unmarked + 40);
      // The files leave the window. The protocol has no drag event for it.
      await page.evaluate(() => document.querySelector("#board").dispatchEvent(new DragEvent("dragleave", { bubbles: true, relatedTarget: null })));
      await expect.poll(mark).toBe(unmarked);
      expect(commands).toEqual([]);
    });
  });
}

test("a surface that draws SVG takes files on its nodes too", async ({ page }, testInfo) => {
  const { commands } = await open(page, { surface: "radial", renderer: "svg" });
  const { "a.png": file } = await write(testInfo, { "a.png": picture(30, 20, "#83a") });
  const wing = await middle(page, "wing");
  await drag(page, [file], wing, ["dragEnter", "dragOver"]);
  await expect(page.locator('.drop-target[data-node-id="wing"]').first()).toBeAttached();
  await drag(page, [file], wing, ["drop"]);
  expect(created(await saved(commands, 0))).toMatchObject([{ text: "a", parentId: "wing" }]);
  await expect(page.locator(".drop-target")).toHaveCount(0);
});

test("files that are not taken are named with the reason, the others become nodes", async ({ page }, testInfo) => {
  const { commands, uploads } = await open(page);
  const files = await write(testInfo, { "偽物.png": Buffer.from("not an image"), "図.svg": Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>'),
    "大きい.png": Buffer.alloc(16 * 1024 * 1024, 1), "壊れ.png": (await picture(90, 60, "#2a7")).subarray(0, 60), "良い.png": picture(90, 60, "#2a7") });
  await drag(page, Object.values(files), await middle(page, "boom"));
  await expect(status(page)).toHaveText("画像を 1 枚入れました。入れられなかったファイル: 偽物.png、図.svg（PNG・JPEG・WebP ではありません）、大きい.png（15 MB を超えています）、壊れ.png（画像が壊れています）。");
  expect(created(await saved(commands, 0)).map((one) => one.text)).toEqual(["良い"]);
  expect(uploads).toEqual(["image/png", "image/png"]); // Only what looks like an image leaves the browser.
  await page.waitForTimeout(4000);
  const notice = page.locator(".wb-toast");
  await expect(notice).toContainText("壊れ.png（画像が壊れています）。"); // It stays long enough to be read,
  expect(await notice.evaluate((element) => [element.scrollWidth - element.clientWidth, element.scrollHeight - element.clientHeight])).toEqual([0, 0]); // and whole.
  await page.screenshot({ path: testInfo.outputPath("refused.png") });
});

test("a file dropped beside the board stays without effect", async ({ page }, testInfo) => {
  const { commands, uploads } = await open(page);
  const { "a.png": file } = await write(testInfo, { "a.png": picture(30, 20, "#83a") });
  await middle(page, "wing");
  await openInspector(page);
  const panel = await page.getByTestId("workbench-right-panel").boundingBox();
  await drag(page, [file], { x: panel.x + panel.width / 2, y: panel.y + 60 });
  await page.waitForTimeout(500);
  expect(new URL(page.url()).pathname).toBe("/viewer.html");
  await nodeCount(page, 6);
  expect([commands, uploads]).toEqual([[], []]);
});

test("a view that is read only takes nothing", async ({ page }, testInfo) => {
  const { uploads } = await open(page, { access: "view" });
  const { "a.png": file } = await write(testInfo, { "a.png": picture(30, 20, "#83a") });
  await drag(page, [file], await middle(page, "wing"));
  await expect(status(page)).not.toHaveText("");
  await paste(page, [["a.png", file]]);
  await page.waitForTimeout(300);
  expect(uploads).toEqual([]);
  await nodeCount(page, 6);
});

test("a person who goes on working while the files are sent is not disturbed", async ({ page }, testInfo) => {
  const { commands, release, errors } = await open(page, { held: true });
  const { "a.png": file } = await write(testInfo, { "a.png": picture(600, 400, "#83a") });
  await drag(page, [file], await middle(page, "wing"));
  await expect(status(page)).toHaveText("画像を送っています（0/1）。");
  await clickNode(page, "boom");
  await page.keyboard.press("F2");
  const editor = page.locator("textarea.inline-node-editor");
  await editor.fill("長いブー");
  const view = () => page.evaluate(() => { const { camera, nodes } = window.m3ePaintRead(); return { camera, boom: nodes.find((node) => node.id === "boom").viewport }; });
  const before = await view();
  release();
  await expect(status(page)).toHaveText("画像を 1 枚入れました。");
  await nodeCount(page, 7);
  await expect(editor).toBeFocused();
  await expect(editor).toHaveValue("長いブー");
  // The taller subtree above moves the node on the map. On the screen it stays where the person is typing.
  const after = await view();
  expect(Math.abs(after.boom.x - before.boom.x) + Math.abs(after.boom.y - before.boom.y)).toBeLessThan(1);
  const at = await editor.boundingBox();
  expect(at.y).toBeGreaterThan(after.boom.y - 12);
  expect(at.y + at.height).toBeLessThan(after.boom.y + after.boom.height + 12);
  await page.keyboard.type("ム");
  await page.keyboard.press("Escape");
  await expect.poll(() => nodeText(page, "boom")).toBe("長いブーム");
  expect(await selectedNodeId(page)).toBe("boom");
  await expect.poll(() => commands.flat().filter((one) => one.kind === "node").map((one) => one.after.text).sort()).toEqual(["a", "長いブーム"]);
  await page.keyboard.press("ControlOrMeta+z");
  await expect.poll(() => nodeText(page, "boom")).toBe("ブーム");
  await page.keyboard.press("ControlOrMeta+z");
  await nodeCount(page, 6);
  expect(errors).toEqual([]);
});

test("images that arrive during a Grab leave its move and its undo whole", async ({ page }, testInfo) => {
  const { release, errors } = await open(page, { held: true });
  const { "a.png": file } = await write(testInfo, { "a.png": picture(60, 40, "#83a") });
  const order = () => page.evaluate(() => window.m3ePaintRead().nodes.filter((node) => ["wing", "boom", "other"].includes(node.id)).sort((a, b) => a.y + a.height / 2 - b.y - b.height / 2).map((node) => node.id));
  await clickNode(page, "wing");
  await drag(page, [file], await emptySpace(page)); // Into the node that is about to be moved.
  await page.locator("#board").focus();
  await page.keyboard.down("m");
  await page.keyboard.press("ArrowDown");
  await expect.poll(order).toEqual(["boom", "wing", "other"]);
  release();
  await nodeCount(page, 7);
  await page.keyboard.up("m");
  await expect.poll(order).toEqual(["boom", "wing", "other"]);
  await page.keyboard.press("ControlOrMeta+z");
  await nodeCount(page, 6);
  await expect.poll(order).toEqual(["boom", "wing", "other"]);
  await page.keyboard.press("ControlOrMeta+z");
  await expect.poll(order).toEqual(["wing", "boom", "other"]);
  await page.keyboard.press("ControlOrMeta+Shift+z");
  await page.keyboard.press("ControlOrMeta+Shift+z");
  await nodeCount(page, 7);
  await expect.poll(order).toEqual(["boom", "wing", "other"]);
  expect(errors).toEqual([]);
});

test("copied and cut nodes are pasted as before", async ({ page }, testInfo) => {
  const { uploads } = await open(page);
  const { "a.png": file } = await write(testInfo, { "a.png": picture(60, 40, "#83a") });
  await middle(page, "plate");
  await clickNode(page, "plate");
  await page.keyboard.press("ControlOrMeta+c");
  await clickNode(page, "boom");
  await paste(page, []);
  await nodeCount(page, 7);
  // Cut nodes wait with a mark on the map: they go first, whatever the clipboard holds.
  await middle(page, "plate");
  await clickNode(page, "plate");
  await page.keyboard.press("ControlOrMeta+x");
  await clickNode(page, "boom");
  await paste(page, [["a.png", file]]);
  await expect.poll(() => edgePairs(page)).toContainEqual(["boom", "plate"]);
  await nodeCount(page, 7);
  expect(uploads).toEqual([]);
});

test("a drop on a map of 5,000 nodes costs what it adds, and another tab gets only that", async ({ page, context }, testInfo) => {
  test.setTimeout(60_000);
  const { commands } = await open(page, { more: 5000 });
  const files = await write(testInfo, { "a.png": picture(60, 40, "#83a"), "b.png": picture(40, 60, "#2a7") });
  const second = await context.newPage();
  await open(second, { more: 5000 });
  await nodeCount(second, 5007);
  await page.bringToFront();
  await page.evaluate(() => { window.sent = []; new BroadcastChannel("m3e-map-image-input").onmessage = (event) => window.sent.push(event.data); });
  await drag(page, Object.values(files), await middle(page, "boom"));
  const changes = await saved(commands, 0), added = created(changes).map((one) => one.id);
  expect(added).toHaveLength(2);
  expect(changes).toHaveLength(2 + 2 + 2 * 4);
  const sent = await page.evaluate(() => window.sent.filter((one) => one.type !== "STATE_REQUEST" && (one.state || one.patch.records.length)));
  expect(sent.map((one) => one.type)).toEqual(["STATE_DELTA"]);
  expect(sent[0].patch.records.filter((one) => one.collection === "nodes").map((one) => one.id)).toEqual(added);
  expect(JSON.stringify(sent[0]).length).toBeLessThan(4000);
  await nodeCount(second, 5009);
  await expect.poll(() => nodeText(second, added[1])).toBe("b");
  const work = JSON.parse(await page.locator("#board").getAttribute("data-edit-work"));
  expect(work.measured).toBeLessThanOrEqual(3);
});
