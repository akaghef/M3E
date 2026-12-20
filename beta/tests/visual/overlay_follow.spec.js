const { test, expect } = require("@playwright/test");
const { read, clickNode, nodeCount } = require("../paint_scene");

test.use({ viewport: { width: 1600, height: 1000 }, reducedMotion: "reduce",
  launchOptions: { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] } });

const node = (id, parentId, text, children = []) => ({
  id, parentId, text, children, nodeType: "text", collapsed: false, details: "", note: "", attributes: {}, link: "",
});
const saved = { version: 1, savedAt: "2026-01-01T00:00:00.000Z", state: { rootId: "root", nodes: Object.fromEntries([
  node("root", null, "Root", ["a", "z"]), node("a", "root", "Branch", ["b"]),
  node("b", "a", "Deep child with a long label", ["c"]), node("c", "b", "Deepest child here"), node("z", "root", "Other"),
].map((item) => [item.id, item])) } };

/** Space between the painted tree and the memo panel beside it. */
async function panelGap(page) {
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const right = Math.max(...(await read(page)).nodes.map((item) => item.viewport.x + item.viewport.width));
  return (await page.locator(".linear-panel").boundingBox()).x - right;
}

for (const renderer of ["webgl", "svg"]) {
  test(`${renderer}: the memo panel stays beside the tree when a branch collapses and expands`, async ({ page }) => {
    await page.route(/\/api\/maps\/[^/?]+$/, (route) => route.request().method() === "GET"
      ? route.fulfill({ json: saved }) : route.fulfill({ json: { ok: true, savedAt: "2026-01-01T00:00:01.000Z" } }));
    await page.goto(`/viewer.html?map=overlay-follow&surface=tree&renderer=${renderer}`);
    await expect(page.locator("#board")).toHaveAttribute("data-ready", "true");
    // Without this, a browser that lacks WebGL would pass on the canvas path.
    await expect.poll(() => page.evaluate(() => Boolean(window.__m3eWebGLProjection?.getDebugState().active))).toBe(renderer === "webgl");
    await clickNode(page, "a");
    const gap = await panelGap(page);
    for (const visible of [3, 5]) {
      await page.keyboard.press("e");
      await expect.poll(() => nodeCount(page)).toBe(visible);
      expect(Math.abs(await panelGap(page) - gap)).toBeLessThan(2);
    }
  });
}
