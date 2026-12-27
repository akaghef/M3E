const { test, expect } = require("@playwright/test");
const { fixture, surfaceId, ready, webgl } = require("../disperse_fixture");
const { read, clickNode, nodeBox, clickLink } = require("../paint_scene");
test.use(webgl);

async function open(page, initial) {
  let saved = structuredClone(initial);
  const writes = [];
  await page.route("**/api/**", async route => {
    const request = route.request(), path = new URL(request.url()).pathname;
    if (path.endsWith("/commands")) return route.fulfill({ status: 404 });
    if (path === "/api/maps/circular-nav") {
      if (request.method() === "POST") {
        const { state, version, savedAt } = request.postDataJSON();
        saved = { state, version, savedAt };
        writes.push(saved);
        return route.fulfill({ json: { ok: true, savedAt } });
      }
      return route.fulfill({ json: saved });
    }
    return route.fulfill({ json: { enabled: false, available: false } });
  });
  await page.goto("/viewer.html?map=circular-nav&renderer=webgl");
  await ready(page);
  await page.locator("#board").focus();
  await page.keyboard.press("Meta+0");
  return { writes, saved: () => saved.state };
}

// Disperse has no permanent panel. Its tools are in Progressive Navigation (Decision Pool 2026-12-28-001).
const DISPERSE_PN = { Force: "scatter-force", Circular: "scatter-circular", "近傍の強調": "scatter-neighbours" };
async function disperse(page, name) {
  await page.locator('[aria-label="Surface PN root"]').hover();
  await page.locator('[data-pn-node="scatter"]').hover();
  await page.locator(`[data-pn-node="${DISPERSE_PN[name]}"]`).click();
}
const pressed = (page, name) => page.locator(`#${DISPERSE_PN[name]}`);
const options = state => state.surfaces[surfaceId].surfaceView.disperse;
async function select(page, id) {
  await clickNode(page, id);
  await selected(page, id);
  // The selection state changes before the retained paint frame is presented.
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
}
async function selected(page, id) {
  await expect.poll(async () => (await read(page)).primarySelectedNodeId).toBe(id);
}

async function centres(page) {
  return Object.fromEntries((await read(page)).nodes.map(n => [n.id, [n.x + n.width / 2, n.y + n.height / 2]]));
}

async function paint(page) {
  return page.evaluate(() => {
    const result = {};
    for (const c of window.__m3eWebGLProjection.getSnapshot().paintScene.commands) {
      const key = c.nodeId || c.scatterLinkId;
      if (key) (result[key] ??= []).push([c.kind, c.path, c.style]);
    }
    return result;
  });
}
function differences(a, b) {
  return Object.keys(a).filter(key => JSON.stringify(a[key]) !== JSON.stringify(b[key])).sort();
}

test("A1 Circular centres, spacing, relation groups and saved Force positions", async ({ page }) => {
  const initial = fixture();
  const storage = await open(page, initial);
  const before = await centres(page);
  await disperse(page, "Circular");
  await expect.poll(() => options(storage.saved()).placement).toBe("circular");
  const points = await centres(page);
  expect(Object.keys(points).sort()).toEqual(["A", "B", "C", "D", "E", "F"]);
  const [cx, cy] = [0, 1].map(i => Object.values(points).reduce((sum, p) => sum + p[i], 0) / 6);
  const angles = Object.entries(points).map(([id, [x, y]]) =>
    ({ id, angle: Math.atan2(y - cy, x - cx), radius: Math.hypot(x - cx, y - cy) })).sort((a,b) => a.angle - b.angle);
  expect(angles[0].radius).toBeGreaterThan(0);
  angles.forEach(({ angle, radius }, i) => {
    expect(radius).toBeCloseTo(angles[0].radius, 5);
    if (i) expect(angle - angles[i-1].angle).toBeCloseTo(Math.PI / 3, 5);
  });
  const order = angles.map(p => p.id).join("");
  for (const group of ["ACE", "BD"]) {
    expect(angles.some((_, i) => (order + order).slice(i, i + group.length).split("").sort().join("") === group)).toBe(true);
  }
  await page.reload();
  await ready(page);
  expect(await centres(page)).toEqual(points);
  await disperse(page, "Force");
  await expect.poll(() => options(storage.saved()).placement).toBe("force");
  expect(await centres(page)).toEqual(before);
  for (const { state } of storage.writes) {
    expect(state.surfaces[surfaceId].nodeViews).toEqual(initial.state.surfaces[surfaceId].nodeViews);
    expect(state.nodes).toEqual(initial.state.nodes);
    expect(state.links).toEqual(initial.state.links);
    expect(state.scopes).toEqual(initial.state.scopes);
  }
});

test("A2 only incident shafts and opposite endpoints change, move and reload", async ({ page }) => {
  const storage = await open(page, fixture());
  await select(page, "A");
  const off = await paint(page);
  await disperse(page, "近傍の強調");
  await expect.poll(() => options(storage.saved()).neighbourEmphasis).toBe(true);
  const on = await paint(page);
  expect(differences(off, on)).toEqual(["AC", "C", "E", "EA"]);
  for (const id of ["AC", "EA"]) expect(on[id][0][2].width).toBeGreaterThan(off[id][0][2].width);
  await page.reload();
  await ready(page);
  await expect(pressed(page, "近傍の強調")).toHaveAttribute("aria-pressed", "true");
  await select(page, "A");
  await expect.poll(() => paint(page)).toEqual(on);
  await select(page, "D");
  await expect.poll(async () => differences(off, await paint(page))).toContain("BD");
  const moved = await paint(page);
  for (const id of ["AC", "EA", "C", "E"]) expect(moved[id]).toEqual(off[id]);
  await select(page, "A");
  await disperse(page, "近傍の強調");
  await expect.poll(() => paint(page)).toEqual(off);
});

for (const placement of ["force", "circular"]) {
  test(`A3 A5 ${placement} exact wheel vector, pointer and preview before release`, async ({ page }) => {
    const storage = await open(page, fixture(placement));
    await select(page, "D");
    const off = await paint(page);
    await page.keyboard.down("r");
    await page.mouse.wheel(-20, 34);
    await expect.poll(async () => differences(off, await paint(page))).toEqual(["A"]);
    await selected(page, "D");
    await page.keyboard.up("r");
    await expect.poll(() => paint(page)).toEqual(off);
    await page.keyboard.down("r");
    await page.mouse.wheel(0, 42);
    await page.mouse.wheel(-24, 0);
    await selected(page, "A");
    await page.keyboard.up("r");
    await select(page, "D");
    await page.keyboard.down("r");
    const box = (await read(page)).nodes.find(n => n.id === "D").viewport;
    await page.mouse.move(box.x + box.width / 2 + 25, box.y + box.height / 2 - 43);
    await selected(page, "A");
    await page.keyboard.up("r");
    await page.keyboard.press("Meta+z");
    await selected(page, "A");
    expect(storage.writes).toEqual([]);
  });

  test(`A4 ${placement} navigation follows visible edges only`, async ({ page }) => {
    await open(page, fixture(placement, true));
    await select(page, "D");
    await page.keyboard.down("r");
    const wheel = page.evaluate(() => new Promise(resolve =>
      document.addEventListener("wheel", () => requestAnimationFrame(() => resolve()), { once: true, capture: true })));
    await page.mouse.wheel(-25, 43);
    await wheel;
    await selected(page, "D");
    await page.keyboard.up("r");
    await page.keyboard.press("ArrowUp");
    await selected(page, "D");
    await page.keyboard.press(placement === "force" ? "ArrowLeft" : "ArrowRight");
    await selected(page, "B");
  });
}

test("A3 Circular arrows follow the axes, including the top and left boundaries", async ({ page }) => {
  await open(page, fixture("circular"));
  await select(page, "D");
  for (const [direction, id] of [["Left", "D"], ["Up", "F"], ["Up", "F"], ["Right", "C"], ["Down", "E"], ["Left", "D"]]) {
    await page.keyboard.press("Arrow" + direction);
    await selected(page, id);
  }
});

test("A3 arrows move on four axes, stop at the boundary and follow an offscreen target", async ({ page }) => {
  await open(page, fixture());
  for (const [direction, id] of [["Up", "C"], ["Down", "F"], ["Left", "B"], ["Right", "E"]]) {
    await select(page, "D");
    await page.keyboard.press("Arrow" + direction);
    await selected(page, id);
    await page.keyboard.press("Arrow" + direction);
    await selected(page, id);
  }
  await select(page, "D");
  for (let i = 0; i < 12; i++) await page.keyboard.press("=");
  const inside = async () => page.evaluate(() => {
    const box = window.m3ePaintRead().nodes.find(n => n.id === "E").viewport;
    const board = document.querySelector("#board").getBoundingClientRect();
    return box.x >= board.left && box.x + box.width <= board.right;
  });
  await expect.poll(inside).toBe(false);
  await page.keyboard.press("ArrowRight");
  await selected(page, "E");
  await expect.poll(inside).toBe(true);
});

test("Circular keeps tree groups without treating a frame as a visible line", async ({ page }) => {
  const doc = fixture("circular", true);
  const { nodes } = doc.state;
  nodes.root.children = nodes.root.children.filter(id => id !== "F");
  nodes.D.children = ["F"];
  nodes.F.parentId = "D";
  await open(page, doc);
  const scene = await read(page);
  const frame = scene.groups.find(g => g.id === "D");
  expect(frame?.memberIds.sort()).toEqual(["D", "F"]);
  expect(await page.evaluate(() =>
    window.__m3eWebGLProjection.getSnapshot().paintScene.commands.some(c => c.groupId === "D"))).toBe(true);
  await select(page, "D");
  await page.keyboard.press("ArrowUp");
  await selected(page, "D");
  await disperse(page, "近傍の強調");
  await page.keyboard.press("ArrowUp");
  await selected(page, "F");
});

test("Disperse has no permanent panel and keeps its tools in Progressive Navigation in both placements", async ({ page }) => {
  await open(page, fixture());
  // Decision Pool 2026-12-27-011 and 2026-12-28-001: no editing buttons and no permanent panel.
  await expect(page.getByTestId("workbench-scatter-panel")).toHaveCount(0);
  for (const placement of ["Force", "Circular"]) {
    await disperse(page, placement);
    await expect(pressed(page, placement)).toHaveAttribute("aria-pressed", "true");
    // The old viewer toolbar under the workbench is transparent and takes no pointer, so count only the workbench.
    for (const name of ["Normal", "Add Node", "Add Edge", "Colorize", "Delete", "折り畳み・展開", "Animate", "Reflow"]) {
      await expect(page.locator("#workbench-root").getByRole("button", { name, exact: true })).toHaveCount(0);
    }
    await page.locator('[aria-label="Surface PN root"]').hover();
    await page.locator('[data-pn-node="scatter"]').hover();
    for (const id of ["scatter-force", "scatter-circular", "scatter-neighbours", "scatter-animate", "scatter-reflow", "scatter-repel", "scatter-length"]) {
      await expect(page.locator(`[data-pn-node="${id}"]`)).toBeVisible();
    }
  }
  await disperse(page, "Force");
  await page.locator('[aria-label="Surface PN root"]').hover();
  await page.locator('[data-pn-node="scatter"]').hover();
  await page.locator('[data-pn-node="scatter-repel"]').hover();
  await page.locator('[data-pn-node="scatter-repel-strong"]').click();
  await expect(page.locator("#scatter-repulsion")).toHaveValue("400000");
  await page.locator('[aria-label="Surface PN root"]').hover();
  await page.locator('[data-pn-node="scatter"]').hover();
  await page.locator('[data-pn-node="scatter-length"]').hover();
  await page.locator('[data-pn-node="scatter-length-short"]').click();
  await expect(page.locator("#scatter-edge-length")).toHaveValue("120");
});

const menuItems = page => page.locator(".scope-context-menu .scope-context-menu-item");
async function choose(page, label) {
  await page.locator(".scope-context-menu .scope-context-menu-item", { hasText: label }).click();
  await expect(page.locator(".scope-context-menu")).toHaveCount(0);
}

test("the right-click menu adds a child, draws an edge, adds a node on empty space and deletes an edge", async ({ page }) => {
  const storage = await open(page, fixture());
  const nodes = () => storage.saved().nodes;
  const links = () => Object.values(storage.saved().links);

  await clickNode(page, "A", { button: "right" });
  await expect(menuItems(page)).toHaveText(["子ノードを追加", "ここから線を引く", "色を変える", "削除"]);
  await choose(page, "子ノードを追加");
  await page.keyboard.type("子");
  // Escape ends naming with the text kept; Enter would add the next sibling.
  await page.keyboard.press("Escape");
  await expect.poll(() => Object.values(nodes()).filter(n => n.parentId === "A").map(n => n.text)).toEqual(["子"]);

  // The edge mode started from the menu ends after one edge.
  await clickNode(page, "B", { button: "right" });
  await choose(page, "ここから線を引く");
  await clickNode(page, "E");
  await expect.poll(() => links().some(l => l.sourceNodeId === "B" && l.targetNodeId === "E")).toBe(true);
  const count = links().length;
  await clickNode(page, "C");
  await clickNode(page, "F");
  await page.waitForTimeout(300);
  expect(links().length).toBe(count);

  // Empty space between B and C holds no node and no edge.
  const [b, c] = [await nodeBox(page, "B"), await nodeBox(page, "C")];
  const before = Object.keys(nodes()).length;
  await page.mouse.click((b.x + c.x + c.width) / 2, (b.y + c.y + c.height) / 2, { button: "right" });
  await expect(menuItems(page)).toHaveText(["ここにノードを追加"]);
  await choose(page, "ここにノードを追加");
  await page.keyboard.type("空き");
  await page.keyboard.press("Escape");
  await expect.poll(() => Object.keys(nodes()).length).toBe(before + 1);
  expect(Object.values(nodes()).filter(n => n.text === "空き").map(n => n.parentId)).toEqual(["root"]);

  await clickLink(page, "BD", { button: "right" });
  await expect(menuItems(page)).toHaveText(["色を変える", "削除"]);
  await choose(page, "削除");
  await expect.poll(() => links().some(l => l.id === "BD")).toBe(false);
});

test("§3.5 R previews and enters the first drawn child before following visible edges", async ({ page }) => {
  const storage = await open(page, fixture("force", true));
  const scene = await read(page);
  expect(scene.nodes.some(node => node.id === "root")).toBe(false);
  expect(scene.primarySelectedNodeId).toBe("root");
  await page.locator("#board").hover();
  const before = await paint(page);
  await page.keyboard.down("r");
  await page.mouse.wheel(24, 0);
  await expect.poll(async () => differences(before, await paint(page))).toEqual(["A"]);
  await selected(page, "root");
  await page.mouse.wheel(24, 0);
  await selected(page, "A");
  await page.mouse.wheel(48, 0);
  await selected(page, "C");
  await page.keyboard.up("r");
  expect(storage.writes).toEqual([]);
});
