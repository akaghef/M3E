const { test, expect } = require("@playwright/test");
const { surfaceAction } = require("./lane_helpers");
const { THEMES } = require("../../dist/shared/design_tokens");
const { nodeText, textFills, worldRows, cssColor } = require("../paint_scene");

test.use({ launchOptions: { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] } });

const node = (id, parentId, children, text, attributes = {}) => ({
  id, parentId, children, text, attributes, nodeType: "text",
  collapsed: false, details: "", note: "", link: "",
});
const fixture = {
  version: 1,
  state: {
    rootId: "root",
    nodes: {
      root: node("root", null, ["a", "b"], "Theme map"),
      a: node("a", "root", ["a1"], "Alpha", { "m3e:edge-label": "Parent edge" }),
      b: node("b", "root", ["b1"], "Beta"),
      a1: node("a1", "a", [], "Item A"),
      b1: node("b1", "b", [], "Item B"),
    },
    links: {
      related: { id: "related", sourceNodeId: "a", targetNodeId: "b",
        relationType: "related", label: "Relation", direction: "forward", style: "default" },
    },
    annotations: {
      date: { id: "date", kind: "text", scopeId: "root", variant: "date",
        text: "10/20", x: 100, y: 100, fontSize: 24 },
    },
    scopes: {}, surfaces: {},
  },
};

async function load(page, renderer) {
  await page.addInitScript(() => localStorage.setItem("m3e:viewer-theme", "light"));
  await page.goto(`/viewer.html?renderer=${renderer}&testRun=theme-${renderer}-${Date.now()}`);
  await page.setInputFiles("#file-input", {
    name: "theme.json", mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(fixture)),
  });
  await expect.poll(() => nodeText(page, "a")).toBe("Alpha");
}

// Expected colors come from the token table, not from the renderer snapshot.
// A CSS-only assertion cannot detect stale WebGL paint.
const textColors = ({ ink, lineLabel }) => ({
  Alpha: cssColor(ink), "Parent edge": cssColor(lineLabel), Relation: cssColor(lineLabel), "10/20": cssColor(ink),
});
const colors = { light: textColors(THEMES.light), dark: textColors(THEMES.dark) };

for (const renderer of ["webgl", "svg"]) {
  test(`${renderer} surface text changes light → dark → light without reload`, async ({ page }) => {
    await load(page, renderer);
    if (renderer === "webgl") {
      // Do not skip or silently accept SVG fallback.
      await expect.poll(() => page.evaluate(() =>
        window.__m3eWebGLProjection?.getDebugState().active)).toBe(true);
      await expect(page.locator("#webgl-canvas")).toBeVisible();
      await expect(page.locator("#canvas")).toBeHidden();
    } else {
      await expect(page.locator("#canvas")).toBeVisible();
      await expect(page.locator("#webgl-canvas")).toBeHidden();
    }
    const themeTexts = ["Alpha", "Parent edge", "Relation", "10/20"];
    const readColors = () => textFills(page, themeTexts);
    await expect.poll(readColors).toEqual(colors.light);
    const geometry = () => worldRows(page);
    const beforeGeometry = await geometry();
    const documentHandle = await page.evaluateHandle(() => document);
    for (const theme of ["dark", "light"]) {
      const uploads = renderer === "webgl" ? await page.evaluate(() =>
        window.__m3eWebGLProjection.getDebugState().textureUploads) : 0;
      await page.getByRole("button", { name: `Switch to ${theme} mode`, exact: true }).click();
      await expect.poll(readColors).toEqual(colors[theme]);
      if (renderer === "webgl") {
        await expect.poll(() => page.evaluate(() =>
          window.__m3eWebGLProjection.getDebugState().textureUploads)).toBeGreaterThan(uploads);
        await expect.poll(async () => cssColor(await page.evaluate(() =>
          window.__m3eWebGLProjection.getSnapshot().nodes.find(node => node.id === "a").textColor)))
          .toBe(colors[theme].Alpha);
      }
      expect(await geometry()).toEqual(beforeGeometry);
      expect(await documentHandle.evaluate(original => original === document)).toBe(true);
    }
  });
}

test("Lane heading, names and counts use theme tokens live in both directions", async ({ page }) => {
  await load(page, "svg");
  await surfaceAction(page, "view", "lane-surface", "lane-direction", "lane-direction-right");
  await expect(page.locator(".lane-title").first()).toBeVisible();
  const read = () => page.locator("#canvas").evaluate(canvas => {
    const fill = selector => getComputedStyle(canvas.querySelector(selector)).fill;
    return { heading: fill(".lane-heading"), name: fill(".lane-title"), count: fill(".lane-count") };
  });
  const light = await read();
  const selected = await page.locator("#canvas").evaluate(canvas => ({
    heading: canvas.querySelector(".lane-heading").classList.contains("selected"),
    name: canvas.querySelector(".lane-title").classList.contains("selected"),
  }));
  await page.getByRole("button", { name: "Switch to dark mode", exact: true }).click();
  await expect.poll(read).toEqual({
    heading: cssColor(selected.heading ? THEMES.dark.accentInk : THEMES.dark.ink),
    name: cssColor(selected.name ? THEMES.dark.accentInk : THEMES.dark.ink),
    count: cssColor(THEMES.dark.inkSoft),
  });
  await page.getByRole("button", { name: "Switch to light mode", exact: true }).click();
  await expect.poll(read).toEqual(light);
});
