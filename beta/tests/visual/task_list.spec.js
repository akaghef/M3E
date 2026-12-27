const { test, expect } = require("@playwright/test");
const { laneServer, surfaceAction } = require("./lane_helpers");
const { webgl } = require("../disperse_fixture");
const { clickNode, read, selectedNodeId } = require("../paint_scene");
const { DUE_ORDER, LIST, NOW, PRIORITY_ORDER, TASK, TITLES, due, taskState } = require("../fixtures/task_map");

test.use({ ...webgl, timezoneId: "Asia/Tokyo" });
const openMap = laneServer(test);
const board = (page) => page.locator("#board");

async function open(page, { state = taskState(), renderer = "webgl", access = "" } = {}) {
  await page.clock.setFixedTime(new Date(NOW));
  const map = await openMap(page, { state }, { renderer, surfaceReady: true });
  if (access) {
    await page.goto(`${page.url()}&access=${access}`);
    await expect(board(page)).toHaveAttribute("data-ready", "true");
  }
  await expect.poll(async () => (await rows(page)).length).toBeGreaterThan(0);
  await still(page);
  return map;
}

const parts = async (page) => (await read(page))?.parts ?? [];
const rows = async (page) => (await parts(page)).filter(({ act }) => act.kind === "select").map(({ act }) => act.nodeId);
const listTexts = async (page) => (await read(page)).nodes.find((node) => node.id === "root").texts;
const chosen = async (page) => (await read(page)).selectedNodeIds.sort();
const field = async (page, nodeId, name, owner = "root") =>
  (await read(page)).fields.find((item) => item.nodeId === nodeId && item.key === `${TASK}/${name}` && item.owner === owner);

/** Waits until neither the opening fit nor a camera move is under way. */
async function still(page) {
  let last = "";
  await expect.poll(async () => {
    const now = JSON.stringify((await read(page)).camera), same = now === last;
    last = now;
    return same;
  }, { intervals: [120] }).toBe(true);
}

async function clickBox(page, { x, y, width, height }, options = {}) {
  for (const key of options.modifiers ?? []) await page.keyboard.down(key);
  await page.mouse.click(x + width / 2, y + height / 2, options);
  for (const key of options.modifiers ?? []) await page.keyboard.up(key);
}
async function clickRow(page, nodeId, options) {
  const { act: { label }, viewport } = (await parts(page)).find(({ act }) => act.kind === "select" && act.nodeId === nodeId);
  const { zoom } = (await read(page)).camera;
  await clickBox(page, { ...viewport, x: viewport.x + label.x * zoom, width: Math.min(60, label.w * zoom) }, options);
}
async function press(page, kind, match) {
  const part = (await parts(page)).find(({ act }) => act.kind === kind && match(act));
  await clickBox(page, part.viewport);
}
const pressOrder = (page, value) => press(page, "set", (act) => act.value === value);
const pressView = (page, name) => press(page, "view", (act) => act.name === name);
const attributes = async (map, nodeId) => (await map.read()).nodes[nodeId].attributes;

test("lists the tasks below in due order, and in the order of importance once asked", async ({ page }) => {
  const map = await open(page);
  expect(await rows(page)).toEqual(DUE_ORDER);
  const texts = await listTexts(page);
  for (const text of ["未完了 6", "期限切れ 1", "2日超過", "今日", "あす", "最高", "停止", "あおき", "家庭 › 引っ越し", "直下", TITLES.house]) {
    expect(texts).toContain(text);
  }
  expect(texts).not.toContain(TITLES.cancelled);
  expect(texts.join(" ")).not.toMatch(/m3e:|\baoki\b/);

  await pressOrder(page, "priority");
  await expect.poll(() => rows(page)).toEqual(PRIORITY_ORDER);
  await expect.poll(async () => (await attributes(map, "root"))[`${LIST}/order`]).toBe("priority");
  await page.keyboard.press("Meta+z");
  await expect.poll(() => rows(page)).toEqual(DUE_ORDER);
});

test("a value written in a row is saved to its Task, and the row takes its new place", async ({ page }) => {
  const map = await open(page);
  await clickBox(page, (await field(page, "talk", "due")).viewport);
  const editor = page.locator(".m3e-field-editor");
  await expect(editor.locator("input")).toHaveValue("2026-12-28");
  await editor.locator("input").fill("2026-12-20");
  await page.keyboard.press("Enter");
  await expect.poll(async () => (await attributes(map, "talk"))[`${TASK}/due`]).toBe(due("2026-12-20"));
  await expect.poll(() => rows(page)).toEqual(["talk", "house", "order", "contract", "address", "figure"]);

  await clickBox(page, (await field(page, "contract", "priority")).viewport);
  await editor.locator("select").selectOption("0");
  await expect.poll(async () => (await attributes(map, "contract"))[`${TASK}/priority`]).toBe("0");

  await clickBox(page, (await field(page, "contract", "assignee")).viewport);
  await editor.getByLabel("いとう").check();
  await page.keyboard.press("Enter");
  await expect.poll(async () => (await attributes(map, "contract"))[`${TASK}/assignee`]).toBe('["ito"]');

  for (let step = 0; step < 3; step += 1) await page.keyboard.press("Meta+z");
  await expect.poll(() => rows(page)).toEqual(DUE_ORDER);
  await expect.poll(async () => await attributes(map, "contract")).toEqual({ [`${TASK}/status`]: "open", [`${TASK}/due`]: due("2027-01-08") });
});

test("rows are walked, ranged, renamed and left by keys", async ({ page }) => {
  const map = await open(page);
  await clickRow(page, "house");
  expect(await selectedNodeId(page)).toBe("house");
  await page.keyboard.press("ArrowDown");
  await expect.poll(() => selectedNodeId(page)).toBe("order");
  await page.keyboard.press("Shift+ArrowDown");
  await expect.poll(() => chosen(page)).toEqual(["order", "talk"]);
  await clickRow(page, "address", { modifiers: ["Shift"] });
  await expect.poll(() => chosen(page)).toEqual(["address", "contract", "order", "talk"]);

  await clickRow(page, "contract");
  await page.keyboard.press("Enter");
  const title = page.locator(".m3e-field-editor input");
  await expect(title).toHaveValue(TITLES.contract);
  await title.fill("更新の条件を選ぶ");
  await page.keyboard.press("Enter");
  await expect.poll(async () => (await map.read()).nodes.contract.text).toBe("更新の条件を選ぶ");
  await clickRow(page, "talk", { clickCount: 2 });
  await expect(title).toHaveValue(TITLES.talk);
  await page.keyboard.press("Escape");
  await expect(title).toHaveCount(0);

  await page.keyboard.press("ArrowLeft");
  await expect.poll(() => selectedNodeId(page)).toBe("root");
});

test("the arrow to the right and the place both go to the Task in the tree, through a collapsed parent", async ({ page }) => {
  const state = taskState();
  state.nodes.home.collapsed = true;
  await open(page, { state });
  expect((await read(page)).nodes.some((node) => node.id === "house")).toBe(false);
  await clickRow(page, "house");
  await page.keyboard.press("ArrowRight");
  await expect.poll(async () => (await read(page)).nodes.some((node) => node.id === "house" && node.primary)).toBe(true);
  await still(page);
  await press(page, "reveal", (act) => act.nodeId === "figure");
  await expect.poll(async () => (await read(page)).nodes.some((node) => node.id === "figure" && node.primary)).toBe(true);
});

test("a folded list opens to show the Task that its place leads to", async ({ page }) => {
  const state = taskState();
  state.nodes.root.collapsed = true;
  await open(page, { state });
  expect((await read(page)).nodes.map((node) => node.id)).toEqual(["root"]);
  expect(await rows(page)).toEqual(DUE_ORDER);
  await press(page, "reveal", (act) => act.nodeId === "talk");
  await expect.poll(async () => (await read(page)).nodes.some((node) => node.id === "talk" && node.primary)).toBe(true);
});

test("holding M on a row takes hold of its Task where it stands in the tree", async ({ page }) => {
  const state = taskState();
  state.nodes.root.collapsed = true;
  await open(page, { state });
  await clickRow(page, "house");
  await page.keyboard.down("m");
  await expect(page.locator("#board")).toHaveAttribute("data-keyboard-mode", "grab");
  expect((await read(page)).nodes.some((node) => node.id === "house" && node.primary)).toBe(true);
  await page.keyboard.up("m");
});

test("a finished task leaves the rows and waits behind the foot line", async ({ page }) => {
  const map = await open(page);
  await clickBox(page, (await field(page, "house", "status")).viewport);
  await page.locator(".m3e-field-editor select").selectOption("done");
  await expect.poll(async () => (await attributes(map, "house"))[`${TASK}/status`]).toBe("done");
  await expect.poll(() => rows(page)).toEqual(DUE_ORDER.slice(1));
  expect(await listTexts(page)).toEqual(expect.arrayContaining(["未完了 5", "完了・取りやめ 2 件を出す"]));
  await pressView(page, "over");
  await expect.poll(() => rows(page)).toEqual([...DUE_ORDER.slice(1), "cancelled", "house"]);
  await pressView(page, "over");
  await expect.poll(() => rows(page)).toEqual(DUE_ORDER.slice(1));
  // Showing them is a matter of this page. Nothing about it is saved.
  expect(Object.keys(await attributes(map, "root"))).toEqual([`${LIST}/order`]);
});

test("deleting a chosen row goes on in the list, and undo brings it back", async ({ page }) => {
  const map = await open(page);
  await clickRow(page, "talk");
  await page.keyboard.press("Delete");
  await expect.poll(() => rows(page)).toEqual(DUE_ORDER.filter((id) => id !== "talk"));
  await expect.poll(() => selectedNodeId(page)).toBe("contract");
  await expect.poll(async () => Boolean((await map.read()).nodes.talk)).toBe(false);
  await page.keyboard.press("ArrowDown");
  await expect.poll(() => selectedNodeId(page)).toBe("address");
  await page.keyboard.press("Meta+z");
  await expect.poll(() => rows(page)).toEqual(DUE_ORDER);
  // Undo selects the Task it brought back. The keys go on from its row.
  await expect.poll(() => selectedNodeId(page)).toBe("talk");
  await page.keyboard.press("ArrowDown");
  await expect.poll(() => selectedNodeId(page)).toBe("contract");
});

test("a read-only link sorts for itself and writes nothing", async ({ page }) => {
  const map = await open(page, { access: "view" });
  const before = await map.read();
  await press(page, "view", (act) => act.name === "order" && act.value === "priority");
  await expect.poll(() => rows(page)).toEqual(PRIORITY_ORDER);
  await clickBox(page, (await field(page, "house", "due")).viewport);
  expect(await selectedNodeId(page)).toBe("house");
  await page.keyboard.press("Enter");
  await expect(page.locator(".m3e-field-editor")).toHaveCount(0);
  expect(await map.read()).toEqual(before);
});

test("without WebGL the same rows are painted and can be pressed", async ({ page }) => {
  await open(page, { renderer: "svg" });
  expect(await page.evaluate(() => window.m3eRenderDiagnostics())).toMatchObject({ directPaint: true, webglActive: false });
  expect(await rows(page)).toEqual(DUE_ORDER);
  await pressOrder(page, "priority");
  await expect.poll(() => rows(page)).toEqual(PRIORITY_ORDER);
  await clickBox(page, (await field(page, "talk", "status")).viewport);
  await expect(page.locator(".m3e-field-editor select")).toHaveValue("open");
});

async function toggleType(page, id) {
  await board(page).focus();
  await page.keyboard.press("Space");
  await page.locator('[data-pn-node="node-type"]').hover();
  await page.locator(`[data-pn-node="${id}"]`).click();
}

test("Space, Node type attaches and detaches the two types on the selected nodes in one step", async ({ page }) => {
  const map = await open(page);
  const attach = (id) => toggleType(page, id);
  await clickNode(page, "home");
  await clickNode(page, "work", { modifiers: ["Meta"] });
  await attach("component-task");
  const extensions = async () => { const { nodes } = await map.read(); return ["home", "work"].map((id) => nodes[id].extensions ?? []); };
  await expect.poll(extensions).toEqual([[`${TASK}@1`], [`${TASK}@1`]]);
  await expect.poll(() => rows(page)).toEqual([...DUE_ORDER, "home", "work"]);
  await attach("component-task-list");
  await expect.poll(extensions).toEqual([[`${LIST}@1`], [`${LIST}@1`]]);
  await attach("component-task-list");
  await expect.poll(extensions).toEqual([[], []]);
  for (let step = 0; step < 2; step += 1) await page.keyboard.press("Meta+z");
  await expect.poll(extensions).toEqual([[`${TASK}@1`], [`${TASK}@1`]]);
});

test("a person is made from the menu, and can then be chosen as the assignee", async ({ page }) => {
  const state = taskState();
  for (const id of ["aoki", "ito"]) delete state.nodes[id].extensions;
  for (const id of ["house", "talk"]) delete state.nodes[id].attributes[`${TASK}/assignee`];
  const map = await open(page, { state });
  const openAssignee = async () => clickBox(page, (await field(page, "contract", "assignee")).viewport);
  const editor = page.locator(".m3e-field-editor");
  await openAssignee();
  await expect(editor).toContainText("「人・AI agent」を付けてください");
  await page.keyboard.press("Escape");
  await clickNode(page, "ito");
  await toggleType(page, "component-agent");
  await expect.poll(async () => (await map.read()).nodes.ito.extensions).toEqual(["m3e:nodeType:agent-icon@1"]);
  await openAssignee();
  await editor.locator("label").click();
  await page.keyboard.press("Enter");
  await expect.poll(async () => (await attributes(map, "contract"))[`${TASK}/assignee`]).toBe('["ito"]');
  await expect.poll(() => listTexts(page)).toContain("いとう");
});

test("Space on a chosen row opens the menu beside that row, and leaves the map where it is", async ({ page }) => {
  await open(page);
  await clickRow(page, "address");
  const { camera } = await read(page);
  const { viewport: row, act: { label } } = (await parts(page)).find(({ act }) => act.kind === "select" && act.nodeId === "address");
  await page.keyboard.press("Space");
  const entry = await page.locator('[data-pn-node="node-type"]').boundingBox();
  const titleEnd = row.x + (label.x + label.w) * camera.zoom;
  expect(entry.x).toBeGreaterThanOrEqual(titleEnd);
  expect(entry.x - titleEnd).toBeLessThan(80);
  expect((await read(page)).camera).toEqual(camera);
});

test("an alias takes no node type, and says where to put it", async ({ page }) => {
  const state = taskState();
  state.nodes.window = { ...state.nodes.home, id: "window", parentId: "work", children: [], nodeType: "alias", targetNodeId: "home" };
  state.nodes.work.children.push("window");
  const map = await open(page, { state });
  const before = await map.read();
  await clickNode(page, "window");
  await toggleType(page, "component-task");
  await expect(page.locator("#status")).toHaveText("alias には付けられません。指している node に付けてください。");
  expect(await map.read()).toEqual(before);
});

for (const [name, mode, path] of [
  ["Lane", "lane", ["view", "lane-surface", "lane-direction", "lane-direction-right"]],
  ["Radial", "radial", ["view", "radial-surface"]],
  ["Axial", "timeline", ["view", "timeline-surface", "timeline-space", "timeline-space-normal"]],
  ["System", "system", ["view", "system"]],
  ["Disperse", "scatter", ["view", "scatter-surface"]],
]) {
  test(`${name} draws a list and its rows`, async ({ page }) => {
    const state = taskState();
    // Lane draws a child of the root as the head of a lane, and System shows nothing below one. So put a list on both levels.
    for (const id of ["home", "moving"]) Object.assign(state.nodes[id], { extensions: [`${LIST}@1`], attributes: { [`${LIST}/order`]: "due" } });
    const errors = [];
    page.on("pageerror", (error) => errors.push(String(error)));
    await open(page, { state });
    await surfaceAction(page, ...path);
    await expect(page.locator("html")).toHaveAttribute("data-surface-view-mode", mode);
    const texts = () => page.evaluate(() => {
      const direct = window.m3ePaintRead?.();
      return direct ? direct.nodes.find((node) => node.id === "moving")?.texts ?? []
        : [...document.querySelectorAll("#canvas text")].map((element) => element.textContent);
    });
    // Nothing in a box can be pressed here, so the order is a word and there is no switch.
    await expect.poll(texts).toEqual(expect.arrayContaining(["未完了 2", "期限順", TITLES.house, TITLES.address]));
    expect(await texts()).not.toContain("重要度順");
    expect(errors).toEqual([]);
    await page.screenshot({ path: test.info().outputPath("surface.png") });
  });
}
