const { openInspector } = require("../helpers/viewer_test_utils");
const { test, expect } = require("@playwright/test");
const { fixture, ready, webgl } = require("../disperse_fixture");
const { laneServer } = require("./lane_helpers");
const { choose } = require("./viewer_filter_helpers");
const { clickNode, hoverNode } = require("../paint_scene");

test.use(webgl);
const open = laneServer(test);
const options = { surfaceReady: true, renderer: "webgl" };
function agents() {
  const doc = fixture();
  const { nodes, links } = doc.state;
  function icon(id, text, fields) {
    const name = "m3e:nodeType:agent-icon";
    Object.assign(nodes[id], { text, extensions: [name + "@1"],
      attributes: Object.fromEntries(Object.entries(fields).map(([k, v]) => [name + "/" + k, v])) });
  }
  icon("A", "Ada", { state: "running", activity: "ask", role: "設計", task: "仕様を確認",
    model: "claude-sonnet-4-5", provider: "anthropic", contextRemaining: 19, lastActive: "2026-12-25T01:02:03.000Z" });
  icon("C", "Carol", { state: "running", activity: "waiting" });
  icon("E", "Eli", { state: "finished" });
  links.EA.relationType = links.AC.relationType = "m3e:spawned";
  links.EA.attributes.confidence = "system-evidenced";
  links.AC.attributes.confidence = "declared";
  return doc;
}

function paint(page) {
  return page.evaluate(() => {
    const { commands } = window.__m3eWebGLProjection.getSnapshot().paintScene;
    const ring = id => commands.find(c => c.nodeId === id)?.style.stroke;
    return { rings: ["E", "A", "C"].map(ring),
      order: [...new Set(commands.map(c => c.nodeId).filter(Boolean))],
      marks: commands.filter(c => c.nodeId === "A").map(c => c.text || c.style.stroke) };
  });
}

test("spawned follows visible links and attention paints above running nodes", async ({ page }) => {
  await open(page, agents(), options);
  await ready(page);
  const { rings, marks, order } = await paint(page);
  expect(rings).toEqual(["#ff9d2e", "#3fd6a0", "#9d7bff"]);
  expect(marks).toEqual(expect.arrayContaining(["!", "A", "#dc3a25"]));
  expect(order.slice(-2)).toEqual(["C", "A"]);
  await choose(page, "実現段階", "CURRENT");
  await expect.poll(async () => (await paint(page)).rings).toEqual(["#ff9d2e", "#9d7bff", expect.not.stringMatching(/#9d7bff/)]);
});

test("legend and readable details follow the displayed nodes", async ({ page }) => {
  await open(page, agents(), options);
  await ready(page);
  const legend = page.getByTestId("agent-legend");
  await expect(legend).toBeVisible();
  await expect(legend).toHaveJSProperty("open", false);
  await legend.locator("summary").click();
  await expect(legend.getByText("系統の輪")).toBeVisible();
  await legend.locator("summary").click();
  await page.locator("#board").focus();
  await page.keyboard.press("Meta+0");
  const tip = page.getByRole("tooltip");
  await openInspector(page);
  const inspector = page.locator(".wb-selected-card");
  const fields = ["Ada", "設計", "claude-sonnet-4-5", "anthropic", "稼働中", "承認待ち", "19%", "仕様を確認", "2026-12-25 01:02:03 UTC"];
  await hoverNode(page, "A");
  for (const field of fields) await expect(tip).toContainText(field);
  await clickNode(page, "A");
  for (const field of fields) await expect(inspector).toContainText(field);
  for (const card of [tip, inspector]) await expect(card).not.toContainText(/scope:|lane-|m3e:|\bA\b/);
  await page.screenshot({ path: test.info().outputPath("details.png") });
  await page.mouse.move(1, 1);
  await expect(tip).toHaveCount(0);
  await open(page, fixture(), options);
  await ready(page);
  await expect(legend).toHaveCount(0);
});

test("deleting and undoing a visible spawn changes both rings without editing nodes", async ({ page }) => {
  const { read } = await open(page, agents(), options);
  await ready(page);
  const before = await read();
  await page.locator("#board").focus();
  await page.keyboard.press("Meta+0");
  await clickNode(page, "E");
  const middle = await page.evaluate(() => {
    const { nodes, graphLinks, camera } = window.m3ePaintRead();
    const { viewport, x, y } = nodes.find(node => node.id === "E");
    const [, x1, y1, , x2, y2] = graphLinks.find(link => link.id === "EA").d.split(" ").map(Number);
    return { x: viewport.x + ((x1 + x2) / 2 - x) * camera.zoom,
      y: viewport.y + ((y1 + y2) / 2 - y) * camera.zoom };
  });
  await page.mouse.click(middle.x, middle.y);
  await expect.poll(() => page.locator("#board").evaluate(board => board.edgeGraphlinkSelection().selection))
    .toMatchObject({ kind: "graph-link", linkIds: ["EA"] });
  await page.keyboard.press("Delete");
  await expect.poll(async () => (await paint(page)).rings).toEqual([expect.not.stringMatching(/#ff9d2e/), "#ff9d2e", "#9d7bff"]);
  await expect.poll(async () => (await read()).links.EA).toBeUndefined();
  expect((await read()).nodes).toEqual(before.nodes);
  await page.keyboard.press("ControlOrMeta+z");
  await expect.poll(async () => (await paint(page)).rings).toEqual(["#ff9d2e", "#3fd6a0", "#9d7bff"]);
});

test("Tree details suppress raw identifiers from text and fields", async ({ page }) => {
  const doc = agents();
  doc.state.scopes = {};
  doc.state.surfaces = {};
  const node = doc.state.nodes.A;
  node.text = "acct_private";
  node.attributes["m3e:nodeType:agent-icon/role"] = "codex-bj5nil788";
  node.attributes["m3e:nodeType:agent-icon/task"] = "確認 4388d692-677d-49a4-90a0-9343dad45174";
  await open(page, doc, options);
  await expect.poll(() => page.evaluate(() => window.m3eRenderDiagnostics())).toMatchObject({
    surface: "tree", directPaint: true, webglActive: true, svgSceneBuilt: false,
  });
  await expect.poll(async () => (await paint(page)).rings).toEqual(["#ff9d2e", "#3fd6a0", "#9d7bff"]);
  await page.locator("#board").focus();
  await page.keyboard.press("Meta+0");
  // Open it before the click: the tooltip follows the pointer on the node.
  await openInspector(page);
  await clickNode(page, "A");
  for (const card of [page.getByRole("tooltip"), page.locator(".wb-selected-card")]) {
    await expect(card).toContainText("承認待ち");
    await expect(card).not.toContainText(/acct_|4388d692|bj5nil788|scope:|lane-/);
  }
});
