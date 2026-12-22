const { test, expect } = require("@playwright/test");
const sharp = require("sharp");

// Image nodes on the real page. The thumbnail is green and the original blue, so the colour on the
// screen says which of the two is painted.

test.use({ viewport: { width: 1600, height: 1000 },
  launchOptions: { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] } });

const X = "m3e:nodeType:image";
const hex = (digit) => digit.repeat(64);
const GREEN = [22, 163, 74], BLUE = [37, 99, 235];

function savedMap() {
  const nodes = {};
  const add = (id, parentId, text, extra = {}) => {
    nodes[id] = { id, parentId, text, children: [], collapsed: false, details: "", note: "", attributes: {}, link: "", ...extra };
    if (parentId) nodes[parentId].children.push(id);
  };
  const image = (id, text, blob, thumb) => add(id, "root", text, { nodeType: "image", extensions: [`${X}@1`], attributes: {
    [`${X}/blob`]: `sha256:${hex(blob)}`, [`${X}/thumb`]: `sha256:${hex(thumb)}`,
    [`${X}/width`]: 1200, [`${X}/height`]: 900, [`${X}/mime`]: "image/png",
  } });
  add("root", null, "全機");
  image("wing", "主翼", "a", "b");
  image("gone", "尾翼", "c", "d");
  add("plain", "root", "胴体");
  return { version: 1, savedAt: "2026-01-01T00:00:00.000Z", state: { rootId: "root", nodes, links: {} } };
}

/** Opens the map. No blob is answered before `release` is called; `asked` counts the requests. */
async function open(page, surface, renderer) {
  const solid = (width, height, [r, g, b]) => sharp({ create: { width, height, channels: 3, background: { r, g, b } } }).png().toBuffer();
  const held = { [hex("b")]: await solid(480, 360, GREEN), [hex("a")]: await solid(1200, 900, BLUE) };
  const asked = [];
  let release;
  const released = new Promise((resolve) => { release = resolve; });
  await page.route(/\/api\/maps\/[^/?]+$/, async (route) => {
    if (route.request().method() === "GET") await route.fulfill({ json: savedMap() });
    else await route.fulfill({ json: { ok: true } });
  });
  await page.route(/\/api\/blobs\//, async (route) => {
    const name = route.request().url().split("/").pop();
    asked.push(name[0]);
    await released;
    if (held[name]) await route.fulfill({ status: 200, contentType: "image/png", body: held[name] });
    else await route.fulfill({ status: 404, json: { ok: false, code: "BLOB_MISSING" } });
  });
  await page.goto(`/viewer.html?map=image-node&surface=${surface}&renderer=${renderer}`);
  await expect(page.locator("#board")).toHaveAttribute("data-ready", "true");
  return { asked, release };
}

const read = (page, id) => page.evaluate((id) => {
  const { nodes, camera } = window.m3ePaintRead();
  const { x, y, width, height, viewport, texts } = nodes.find((node) => node.id === id);
  return { box: [x, y, width, height], viewport, zoom: camera.zoom, texts };
}, id);

/** The colour on the screen at a place inside a node; `down` counts from its top, in heights. */
async function colour(page, id, down) {
  const { viewport: { x, y, width, height } } = await read(page, id);
  const spot = { left: Math.round(x + width / 2), top: Math.round(y + height * down), width: 1, height: 1 };
  const { data } = await sharp(await page.screenshot()).removeAlpha().extract(spot).raw().toBuffer({ resolveWithObject: true });
  return [...data];
}
const near = (left, right) => left.every((value, index) => Math.abs(value - right[index]) <= 12);

for (const renderer of ["webgl", "svg"]) {
  test(`a picture arrives, and a closer look brings the original, on tree ${renderer}`, async ({ page }) => {
    const { asked, release } = await open(page, "tree", renderer);
    await expect.poll(() => page.evaluate(() => Boolean(window.__m3eWebGLProjection?.getDebugState().active))).toBe(renderer === "webgl");
    await expect.poll(() => asked.length).toBe(2);
    const before = { wing: (await read(page, "wing")).box, gone: (await read(page, "gone")).box, plain: (await read(page, "plain")).box };
    expect(near(await colour(page, "wing", 0.4), GREEN)).toBe(false);
    release();
    await expect.poll(async () => near(await colour(page, "wing", 0.4), GREEN)).toBe(true);
    // Neither the picture that came nor the one that is gone moved anything.
    const after = { wing: (await read(page, "wing")).box, gone: (await read(page, "gone")).box, plain: (await read(page, "plain")).box };
    expect(after).toEqual(before);
    // The missing thumbnail was looked for once, and then its original.
    await expect.poll(() => [...asked].sort()).toEqual(["b", "c", "d"]);
    expect((await page.evaluate(() => window.m3eRenderDiagnostics())).svgSceneBuilt).toBe(false);

    const { viewport } = await read(page, "wing");
    await page.mouse.move(viewport.x + viewport.width / 2, viewport.y + viewport.height * 0.4);
    await page.keyboard.down("Control");
    for (let turn = 0; turn < 12 && (await read(page, "wing")).zoom < 2.2; turn++) await page.mouse.wheel(0, -200);
    await page.keyboard.up("Control");
    await expect.poll(async () => near(await colour(page, "wing", 0.4), BLUE)).toBe(true);
    expect([...asked].sort()).toEqual(["a", "b", "c", "d"]);
  });

  test(`a picture stands in its disc on scatter ${renderer}`, async ({ page }) => {
    const { asked, release } = await open(page, "scatter", renderer);
    release();
    await expect.poll(async () => near(await colour(page, "wing", 0.5), GREEN)).toBe(true);
    expect(asked.filter((name) => name === "b")).toHaveLength(1);
    expect(asked).not.toContain("a");
  });
}

test("the name is edited under the picture", async ({ page }) => {
  const { asked, release } = await open(page, "tree", "webgl");
  release();
  await expect.poll(async () => near(await colour(page, "wing", 0.4), GREEN)).toBe(true);
  const requests = asked.length;
  const { viewport } = await read(page, "wing");
  await page.mouse.dblclick(viewport.x + viewport.width / 2, viewport.y + viewport.height * 0.4);
  const editor = page.locator(".inline-node-editor");
  await expect(editor).toHaveValue("主翼");
  const at = await editor.boundingBox();
  const { viewport: node } = await read(page, "wing");
  expect(at.y).toBeGreaterThan(node.y + node.height * 0.75);
  expect(at.y + at.height).toBeLessThan(node.y + node.height + 4);
  expect(Math.abs(at.x + at.width / 2 - (node.x + node.width / 2))).toBeLessThan(2);
  expect(near(await colour(page, "wing", 0.4), GREEN)).toBe(true);
  // The handle that sets the width of a label has nothing to set here.
  await expect(page.locator(".node-resize-handle")).toBeHidden();
  await editor.fill("右の主翼");
  await page.keyboard.press("Enter");
  await expect.poll(async () => (await read(page, "wing")).texts).toEqual(["右の主翼"]);
  await expect(page.locator(".node-resize-handle")).toBeHidden();
  expect(near(await colour(page, "wing", 0.4), GREEN)).toBe(true);
  expect(asked).toHaveLength(requests);
});
