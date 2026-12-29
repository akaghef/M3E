// @ts-check
const { test, expect } = require("@playwright/test");
const { expectNode, nodeBox } = require("../paint_scene");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

// SVG shapes may cover the node-hit element with the same node id. Exercise the visible node
// through real pointer coordinates instead of requiring node-hit to be the topmost DOM element.
async function hoverNode(page, id) {
  await expectNode(page, id);
  const box = await nodeBox(page, id);
  if (!box) throw new Error(`Node has no visible box: ${id}`);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
}

async function clickNode(page, id) {
  await expectNode(page, id);
  const box = await nodeBox(page, id);
  if (!box) throw new Error(`Node has no visible box: ${id}`);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

test.use({ viewport: { width: 1800, height: 1100 } });
let previewRoot;
test.beforeAll(() => {
  previewRoot = fs.mkdtempSync(path.join(os.tmpdir(), "m3e-details-hover-"));
  fs.writeFileSync(path.join(previewRoot, "preview.md"), "# File document\n\nFile content.\n", "utf8");
});
test.afterAll(() => {
  if (previewRoot) fs.rmSync(previewRoot, { recursive: true, force: true });
});

async function open(page, request, surface, renderer = "svg", fit = true) {
  const mapId = `details-hover-${surface}-${crypto.randomUUID()}`;
  const makeNode = (id, parentId, children, text, details = "") => ({
    id, parentId, children, text, details, nodeType: "text", collapsed: false, note: "", link: "", attributes: {},
  });
  const nodes = {
    root: makeNode("root", null, ["section"], "Preview examples", "Scope overview"),
    section: makeNode("section", "root", ["details", "both", "file", "none", "alias", "long"], "Examples", "Lane overview"),
    details: makeNode("details", "section", [], "Mixed Case 名前", "# Details heading\n\nFirst line\nSecond line\n\nAnother paragraph."),
    both: makeNode("both", "section", [], "Both sources", "**Details first**"),
    file: makeNode("file", "section", [], "File only"),
    none: makeNode("none", "section", [], "Whitespace only", " \t\n　"),
    alias: { ...makeNode("alias", "section", [], "Alias"), nodeType: "alias", targetNodeId: "details", access: "read" },
    long: makeNode("long", "section", [], "Long details", Array.from({ length: 180 }, (_, i) => `Paragraph ${i}`).join("\n\n")),
  };
  nodes.both.link = "preview.md";
  nodes.file.link = "preview.md";
  const surfaceId = `surface:root:${surface}`;
  const state = { rootId: "root", nodes, links: {},
    scopes: { "scope:root": { id: "scope:root", label: "Preview examples", rootNodeIds: ["root"], relationIds: [], primarySurfaceId: surfaceId } },
    surfaces: { [surfaceId]: { id: surfaceId, scopeId: "scope:root", kind: surface,
      layout: surface === "system" ? "flow-lr" : surface,
      nodeViews: Object.fromEntries(Object.keys(nodes).map((id, i) => [id, { x: 240 + (i % 2) * 300, y: 180 + Math.floor(i / 2) * 150 }])) } },
  };
  expect((await request.post(`/api/maps/${mapId}`, { data: { version: 1, savedAt: new Date().toISOString(), state } })).ok()).toBeTruthy();
  await page.addInitScript(({ mapId, root }) => {
    localStorage.setItem(`m3e:local-fs:${mapId}`, JSON.stringify({ rootPath: root }));
  }, { mapId, root: previewRoot });
  await page.goto(`/viewer.html?map=${mapId}&renderer=${renderer}`);
  await expectNode(page, surface === "system" ? "section" : "details");
  await page.locator("#board").focus();
  if (fit) await page.keyboard.press("Alt+v");
  await expect(page.locator("#canvas")).toHaveAttribute("data-direct-paint", surface === "tree" || surface === "scatter" ? "1" : "0");
  await expect(page.locator("html")).toHaveAttribute("data-surface-view-mode", surface);
  return page.locator("#markdown-preview-panel");
}

for (const surface of ["tree", "lane"]) {
  test(`${surface}: details use the existing Markdown panel, preserve lines, switch hover, pin and close`, async ({ page, request }) => {
    const panel = await open(page, request, surface);
    await hoverNode(page, "details");
    await expect(panel).toBeVisible();
    await expect(panel).toHaveAttribute("data-preview-source", "details");
    await expect(panel).toHaveAttribute("data-preview-mode", "hover");
    await expect(panel.locator(".markdown-preview-title")).toHaveText("Mixed Case 名前");
    await expect(panel.locator("h1")).toHaveText("Details heading");
    await expect(panel.locator("p")).toHaveCount(2);
    await expect(panel.locator("p br")).toHaveCount(1);
    await expect(panel.locator("#markdown-preview-switch")).toBeHidden();

    await hoverNode(page, "both");
    await expect(panel.locator("strong")).toHaveText("Details first");
    await panel.hover();
    await page.waitForTimeout(450); // Past the 300 ms close delay.
    await expect(panel).toBeVisible();
    await panel.locator(".markdown-preview-title").click();
    await expect(panel).toHaveAttribute("data-preview-mode", "pinned");
    await hoverNode(page, "none");
    await page.waitForTimeout(500);
    await expect(panel.locator("strong")).toHaveText("Details first");
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();

    await hoverNode(page, "details");
    await expect(panel).toBeVisible();
    await page.mouse.move(30, 1000);
    await expect(panel).toBeHidden();
  });

  test(`${surface}: details take precedence, file and details switch in the same panel, file-only stays compatible`, async ({ page, request }) => {
    const panel = await open(page, request, surface);
    await hoverNode(page, "both");
    await expect(panel.locator("strong")).toHaveText("Details first");
    await panel.getByRole("button", { name: "文書を開く", exact: true }).click();
    await expect(panel.locator("h1")).toHaveText("File document");
    await expect(page.locator("#markdown-preview-panel:visible")).toHaveCount(1);
    await panel.getByRole("button", { name: "details に戻る", exact: true }).click();
    await expect(panel.locator("strong")).toHaveText("Details first");
    await page.keyboard.press("Escape");
    await hoverNode(page, "file");
    await expect(panel.locator("h1")).toHaveText("File document");
    await expect(panel.locator("#markdown-preview-switch")).toBeHidden();
    await clickNode(page, "file");
    await expect(panel).toHaveAttribute("data-preview-mode", "pinned");
    await page.keyboard.press("Escape");
    await hoverNode(page, "none");
    await page.waitForTimeout(550);
    await expect(panel).toBeHidden();
  });

  test(`${surface}: alias reads target details, long content scrolls inside the panel`, async ({ page, request }) => {
    const panel = await open(page, request, surface);
    await hoverNode(page, "alias");
    await expect(panel.locator("h1")).toHaveText("Details heading");
    await expect(panel.locator(".markdown-preview-title")).toHaveText("Mixed Case 名前");
    await page.keyboard.press("Escape");
    await hoverNode(page, "long");
    await expect(panel).toContainText("Paragraph 179");
    const body = panel.locator("#markdown-preview-body");
    expect(await body.evaluate(el => el.scrollHeight > el.clientHeight)).toBe(true);
    await body.hover();
    await page.mouse.wheel(0, 700);
    await expect.poll(() => body.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
  });

  test(`${surface}: hover does not open during label editing, dragging or panning`, async ({ page, request }) => {
    const panel = await open(page, request, surface);
    await clickNode(page, "none");
    await page.keyboard.press("Enter");
    await expect(page.locator("textarea.inline-node-editor")).toBeVisible();
    await hoverNode(page, "details");
    await page.waitForTimeout(550);
    await expect(panel).toBeHidden();
    await page.keyboard.press("Escape");
    await hoverNode(page, "details");
    await page.mouse.down(); // Cancel a pending open before its 400 ms delay.
    const box = await nodeBox(page, "details");
    await page.mouse.move(box.x + box.width / 2 + 30, box.y + box.height / 2 + 20, { steps: 4 });
    await page.waitForTimeout(550);
    await expect(panel).toBeHidden();
    await page.keyboard.press("Escape");
    await page.mouse.up();
    await page.mouse.move(30, 1000);
    await page.mouse.down();
    await hoverNode(page, "details");
    await page.waitForTimeout(550);
    await expect(panel).toBeHidden();
    await page.mouse.up();
  });
}

for (const surface of ["scatter", "system", "timeline", "radial"]) {
  test(`${surface}: details hover works without node configuration`, async ({ page, request }) => {
    const panel = await open(page, request, surface);
    await hoverNode(page, surface === "system" ? "section" : "details");
    if (surface === "system") await expect(panel).toContainText("Lane overview");
    else await expect(panel.locator("h1")).toHaveText("Details heading");
  });
}

test("Tree WebGL direct paint also opens details", async ({ page, request }) => {
  const panel = await open(page, request, "tree", "webgl");
  await hoverNode(page, "details");
  await expect(panel.locator("h1")).toHaveText("Details heading");
});

test("Lane headings show details and pin like node bodies; the marks follow zoom and light/dark themes", async ({ page, request }, info) => {
  const panel = await open(page, request, "lane");
  const heading = page.locator('.lane-title[data-node-id="section"]');
  await heading.hover();
  await expect(panel).toContainText("Lane overview");
  await heading.click();
  await expect(panel).toHaveAttribute("data-preview-mode", "pinned");
  await page.keyboard.press("Escape");
  await page.locator("#board").focus();
  await page.keyboard.press("0");
  const marks = page.locator("#canvas .node-details-indicator");
  await expect(marks).toHaveCount(6);
  await expect(marks.first()).toBeVisible();
  for (const theme of ["light", "dark"]) {
    if (await page.locator("html").getAttribute("data-theme") !== theme) {
      await page.getByRole("button", { name: `Switch to ${theme} mode`, exact: true }).click();
    }
    await expect(marks.first()).toBeVisible();
    expect(await marks.first().locator("path").evaluate(el => getComputedStyle(el).fill)).not.toBe("none");
    await page.screenshot({ path: info.outputPath(`lane-details-${theme}.png`) });
  }
  await page.locator("#board").focus();
  for (let i = 0; i < 10; i++) await page.keyboard.press("-");
  await expect(page.locator("#canvas")).toHaveAttribute("data-details-indicators", "hidden");
  await expect(marks.first()).toBeHidden();
  await page.keyboard.press("0");
  await expect(marks.first()).toBeVisible();
});

async function indicatorState(page) {
  return page.evaluate(() => {
    const scene = window.m3ePaintRead?.();
    if (scene?.direct) return { zoom: scene.camera.zoom, shown: Boolean(scene.nodes.find(n => n.id === "details")?.detailsIndicator), diameter: scene.nodes.find(n => n.id === "details")?.detailsIndicator?.diameter || 0 };
    const svg = document.querySelector("#canvas");
    const mark = svg.querySelector(".node-details-indicator");
    const zoom = svg.getScreenCTM().a;
    return { zoom, shown: getComputedStyle(mark).display !== "none", diameter: 16 * zoom };
  });
}
for (const surface of ["tree", "lane"]) {
  test(`${surface}: initial paint, fit and zoom agree on details marks`, async ({ page, request }) => {
    await open(page, request, surface, "svg", false);
    const consistent = async () => {
      const s = await indicatorState(page);
      return s.shown === (s.zoom >= 5 / 16);
    };
    await expect.poll(consistent).toBe(true); // First display, before any test-driven camera change.
    await page.keyboard.press("Alt+v");
    await expect.poll(consistent).toBe(true);
    await page.keyboard.press("0");
    // Stop in the band just above the threshold using the product's zoom keys.
    while ((await indicatorState(page)).zoom > 0.38) await page.keyboard.press("-");
    await expect.poll(async () => (await indicatorState(page)).shown).toBe(true);
    expect((await indicatorState(page)).diameter).toBeGreaterThanOrEqual(5);
    while ((await indicatorState(page)).zoom >= 5 / 16) await page.keyboard.press("-");
    await expect.poll(async () => (await indicatorState(page)).shown).toBe(false);
    await page.keyboard.press("0");
    await expect.poll(async () => (await indicatorState(page)).shown).toBe(true);
  });
}
for (const width of [1600, 800]) {
  for (const filter of [true, false]) {
    test(`preview stays clear of chrome at ${width}px, filter=${filter}`, async ({ page, request }) => {
      await page.setViewportSize({ width, height: 1000 });
      const panel = await open(page, request, "lane");
      // Absence is a layout case; leave all remaining chrome at its real geometry.
      if (!filter) await page.locator(".viewer-filter-bar").evaluate(el => el.remove());
      await page.locator('.lane-title[data-node-id="section"]').hover();
      await expect(panel).toBeVisible();
      await expect.poll(() => panel.locator(".markdown-preview-header").evaluate(el => {
        const r = el.getBoundingClientRect();
        return Boolean(el.closest("#markdown-preview-panel").contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)));
      })).toBe(true);
      const clear = await panel.evaluate(el => {
        const p = el.getBoundingClientRect();
        return [...document.querySelectorAll(".viewer-filter-bar, .wb-topbar, .wb-right-panel")].every(other => {
          const r = other.getBoundingClientRect();
          return !r.width || !r.height || p.right <= r.left || p.left >= r.right || p.bottom <= r.top || p.top >= r.bottom;
        });
      });
      expect(clear).toBe(true);
    });
  }
}
