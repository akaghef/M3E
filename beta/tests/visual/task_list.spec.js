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
/** The field as the list draws it, or with CARD as the node's own card or item tree does. */
const CARD = null;
const field = async (page, nodeId, name, owner = "root") =>
  (await read(page)).fields.find((item) => item.nodeId === nodeId && item.key === `${TASK}/${name}` && (item.owner ?? CARD) === owner);
const editor = (page) => page.locator(".m3e-field-editor");
const mark = async (page, nodeId) => (await read(page)).fieldToggles.find((toggle) => toggle.nodeId === nodeId);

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
/** Where the title of the row begins. */
async function rowBox(page, nodeId) {
  const { act: { label }, viewport } = (await parts(page)).find(({ act }) => act.kind === "select" && act.nodeId === nodeId);
  const { zoom } = (await read(page)).camera;
  return { ...viewport, x: viewport.x + label.x * zoom, width: Math.min(60, label.w * zoom) };
}
const clickRow = async (page, nodeId, options) => clickBox(page, await rowBox(page, nodeId), options);
const edit = async (page, ...where) => clickBox(page, (await field(page, ...where)).viewport);
/** The open editor stands where the field is drawn now. */
async function expectEditorOn(page, ...where) {
  await expect.poll(async () => {
    const box = await editor(page).boundingBox(), { viewport } = await field(page, ...where);
    return Math.hypot(box.x - viewport.x, box.y + box.height / 2 - viewport.y - viewport.height / 2);
  }).toBeLessThan(2);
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
  await edit(page, "talk", "due");
  await expect(editor(page).locator("input")).toHaveValue("2026-12-28");
  await editor(page).locator("input").fill("2026-12-20");
  await page.keyboard.press("Enter");
  await expect.poll(async () => (await attributes(map, "talk"))[`${TASK}/due`]).toBe(due("2026-12-20"));
  await expect.poll(() => rows(page)).toEqual(["talk", "house", "order", "contract", "address", "figure"]);

  await edit(page, "contract", "priority");
  await editor(page).locator("select").selectOption("0");
  await expect.poll(async () => (await attributes(map, "contract"))[`${TASK}/priority`]).toBe("0");

  await edit(page, "contract", "assignee");
  await editor(page).getByLabel("いとう").check();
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

  // With Shift the key E is for the eraser, not for the Task in the tree.
  await clickRow(page, "house");
  await page.keyboard.press("Shift+E");
  await expect(board(page)).toHaveClass(/eraser-mode/);
  await page.keyboard.press("Shift+E");
  await page.keyboard.press("ArrowDown");
  await expect.poll(() => selectedNodeId(page)).toBe("order");

  await clickRow(page, "contract");
  await page.keyboard.press("Enter");
  const title = editor(page).locator("textarea");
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
  await edit(page, "house", "status");
  await editor(page).locator("select").selectOption("done");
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

test("a press that ends an edit acts on what was pressed, also when the edit moves it", async ({ page }) => {
  const map = await open(page);
  await edit(page, "house", "due");
  await editor(page).locator("input").fill("2027-02-01");
  await edit(page, "order", "due");
  await expect.poll(() => rows(page)).toEqual(["order", "talk", "contract", "address", "house", "figure"]);
  await expect(editor(page).locator("input")).toHaveValue("2026-12-27");
  await expectEditorOn(page, "order", "due");
  await editor(page).locator("input").fill("2026-12-31");
  await clickRow(page, "contract");
  await expect.poll(() => selectedNodeId(page)).toBe("contract");
  await expect(editor(page)).toHaveCount(0);
  await expect.poll(async () => [(await attributes(map, "house"))[`${TASK}/due`], (await attributes(map, "order"))[`${TASK}/due`]])
    .toEqual([due("2027-02-01"), due("2026-12-31")]);

  // Also by a double click: the second press finds another row there.
  await edit(page, "order", "due");
  await editor(page).locator("input").fill("2027-03-01");
  await clickRow(page, "contract", { clickCount: 2 });
  await expect.poll(() => rows(page)).toEqual(["talk", "contract", "address", "house", "order", "figure"]);
  await expect(editor(page).locator("textarea")).toHaveValue(TITLES.contract);
  expect(await selectedNodeId(page)).toBe("contract");
  await page.keyboard.press("Escape");

  // On a card a shorter value moves the ones after it to the left.
  await edit(page, "contract", "due", CARD);
  await editor(page).locator("input").fill("");
  await edit(page, "contract", "assignee", CARD);
  await expect(editor(page).getByLabel("あおき")).toBeVisible();
  await expect.poll(async () => (await attributes(map, "contract"))[`${TASK}/due`]).toBeUndefined();
});

test("a double click edits the node that its first press was on, also when that press moves the node", async ({ page }) => {
  const state = taskState();
  state.nodes.talk.attributes[`${TASK}/doneCondition`] = "案が三つ";
  state.nodes.talk.children = ["note"];
  state.nodes.note = { ...state.nodes.slides, id: "note", parentId: "talk", children: [], text: "控え" };
  const map = await open(page, { state });
  await edit(page, "talk", "doneCondition", CARD);
  await editor(page).locator("textarea").fill("案が三つあり、そのうち一つを選んだ理由が書いてある");
  const at = (await read(page)).nodes.find((node) => node.id === "note").viewport;
  await clickBox(page, at, { clickCount: 2 });
  await expect(page.locator("textarea.inline-node-editor")).toHaveValue("控え");
  await expect(editor(page)).toHaveCount(0);
  const { nodes } = await read(page);
  expect(nodes.find((node) => node.id === "note").viewport.x).toBeGreaterThan(at.x + at.width);
  await expect.poll(async () => (await attributes(map, "talk"))[`${TASK}/doneCondition`]).toBe("案が三つあり、そのうち一つを選んだ理由が書いてある");
});

test("a double click of which the page saw only the second half edits what that was on", async ({ page }) => {
  await open(page);
  await clickRow(page, "house");
  // On a window behind another one, the first click only brings it to the front.
  const { x, y, width, height } = await rowBox(page, "talk");
  await page.mouse.move(x + width / 2, y + height / 2);
  await page.mouse.down({ clickCount: 2 });
  await page.mouse.up({ clickCount: 2 });
  await expect(editor(page).locator("textarea")).toHaveValue(TITLES.talk);
});

test("while a drawing tool is on, a double click edits nothing", async ({ page }) => {
  await open(page);
  await board(page).focus();
  await page.keyboard.press("Shift+E");
  await expect(board(page)).toHaveClass(/eraser-mode/);
  await clickRow(page, "talk", { clickCount: 2 });
  await clickNode(page, "people", { clickCount: 2 });
  await expect(page.locator(".m3e-field-editor, textarea.inline-node-editor")).toHaveCount(0);
  await page.keyboard.press("Shift+E");
  await clickNode(page, "people", { clickCount: 2 });
  await expect(page.locator("textarea.inline-node-editor")).toHaveValue("担当");
});

test("the mark ends an edit and goes on with it in the other form", async ({ page }) => {
  const map = await open(page);
  await edit(page, "talk", "due", CARD);
  await editor(page).locator("input").fill("2026-12-30");
  for (const opened of [true, false]) {
    await clickBox(page, (await mark(page, "talk")).viewport);
    await expect.poll(async () => (await mark(page, "talk")).open).toBe(opened);
    await expect(editor(page).locator("input")).toHaveValue("2026-12-30");
    await expectEditorOn(page, "talk", "due", CARD);
  }
  await expect.poll(async () => (await attributes(map, "talk"))[`${TASK}/due`]).toBe(due("2026-12-30"));
});

test("an unfinished date changes nothing and says so, and an emptied one takes the due away", async ({ page }) => {
  const map = await open(page);
  const said = () => expect(page.locator("#status")).toHaveText("日付が最後まで入っていない（年は 4 桁）ので、値は変えていません。");
  await edit(page, "talk", "due");
  // The month alone is gone now. That reads as empty, just like a date that was cleared.
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Enter");
  await said();
  await expect(editor(page)).toHaveCount(1);
  await clickRow(page, "contract");
  await said();
  await expect(editor(page)).toHaveCount(0);
  // The year on its way to 2027.
  await edit(page, "talk", "due");
  await editor(page).locator("input").fill("0202-12-28");
  await page.keyboard.press("Enter");
  await said();
  await page.keyboard.press("Escape");
  expect((await attributes(map, "talk"))[`${TASK}/due`]).toBe(due("2026-12-28"));
  await edit(page, "talk", "due");
  await editor(page).locator("input").fill("");
  await page.keyboard.press("Enter");
  await expect.poll(async () => (await attributes(map, "talk"))[`${TASK}/due`]).toBeUndefined();
});

test("a text keeps its line breaks, and Escape keeps the draft of a title", async ({ page }) => {
  const state = taskState();
  state.nodes.talk.text = "発表の\n題を決める";
  state.nodes.talk.attributes[`${TASK}/doneCondition`] = "案が三つ\n選んだ理由";
  const map = await open(page, { state });
  const before = await map.read(), text = editor(page).locator("textarea");
  await clickRow(page, "talk", { clickCount: 2 });
  await expect(text).toHaveValue("発表の\n題を決める");
  await clickRow(page, "house");
  await edit(page, "talk", "doneCondition", CARD);
  await expect(text).toHaveValue("案が三つ\n選んだ理由");
  await clickRow(page, "house");
  await expect(editor(page)).toHaveCount(0);
  expect(await map.read()).toEqual(before);

  await edit(page, "talk", "doneCondition", CARD);
  await text.fill("やめる");
  await page.keyboard.press("Escape");
  await clickRow(page, "talk", { clickCount: 2 });
  await text.press("ArrowRight");
  await text.press("Shift+Enter");
  await text.pressSequentially("明日まで");
  // Escape during a conversion belongs to the IME.
  await text.dispatchEvent("keydown", { key: "Escape", isComposing: true, bubbles: true, cancelable: true });
  await expect(editor(page)).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(editor(page)).toHaveCount(0);
  await expect.poll(async () => (await map.read()).nodes.talk.text).toBe("発表の\n題を決める\n明日まで");
  expect((await attributes(map, "talk"))[`${TASK}/doneCondition`]).toBe("案が三つ\n選んだ理由");
});

test("an open editor follows its row, and gives way to what another page writes", async ({ page, context }) => {
  const map = await open(page);
  const other = await context.newPage();
  await other.clock.setFixedTime(new Date(NOW));
  await other.goto(page.url());
  await expect.poll(async () => (await rows(other)).length).toBe(DUE_ORDER.length);
  await still(other);

  await edit(page, "talk", "due");
  await edit(other, "talk", "due");
  await editor(other).locator("input").fill("2027-03-01");
  await other.keyboard.press("Enter");
  await expect.poll(() => rows(page)).toEqual(["house", "order", "contract", "address", "talk", "figure"]);
  await expectEditorOn(page, "talk", "due");
  await clickRow(page, "contract", { clickCount: 2 });
  await expect(editor(page).locator("textarea")).toHaveValue(TITLES.contract);
  await expect.poll(async () => (await attributes(map, "talk"))[`${TASK}/due`]).toBe(due("2027-03-01"));

  await editor(page).locator("textarea").fill("更新するかを決める");
  await clickRow(other, "contract");
  await other.keyboard.press("Delete");
  await expect.poll(() => rows(page)).toEqual(["house", "order", "address", "talk", "figure"]);
  await expect(editor(page).locator("textarea")).toHaveValue("更新するかを決める");
  await page.keyboard.press("Enter");
  await expect(page.locator("#status")).toHaveText("編集していた node がもうこの画面に無いので、書き込めませんでした。書いていた文：更新するかを決める");
});

test("a Task that another type draws keeps its name and its fields in the row", async ({ page }) => {
  const state = taskState();
  state.nodes.house.extensions = ["m3e:nodeType:image@1", `${TASK}@1`];
  const map = await open(page, { state });
  expect(await listTexts(page)).not.toContain("（名前なし）");
  await edit(page, "house", "status");
  await editor(page).locator("select").selectOption("in_progress");
  await expect.poll(async () => (await attributes(map, "house"))[`${TASK}/status`]).toBe("in_progress");
});

test("keys in the popup for the assignee stay there, and the stored order of names stays", async ({ page }) => {
  const map = await open(page);
  await edit(page, "talk", "assignee");
  await editor(page).getByLabel("あおき").check();
  await page.keyboard.press("Enter");
  const assignee = async () => (await attributes(map, "talk"))[`${TASK}/assignee`];
  await expect.poll(assignee).toBe('["ito","aoki"]');
  await edit(page, "talk", "assignee");
  await page.keyboard.press("Enter");

  const before = await map.read();
  await edit(page, "contract", "assignee");
  await expect(board(page)).toHaveAttribute("data-keyboard-mode", "edit");
  // The rim of the popup, where nothing can be ticked.
  const box = await editor(page).boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + 1);
  for (const key of ["Delete", "Backspace", "ArrowDown", "e"]) await page.keyboard.press(key);
  await expect(editor(page)).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(board(page)).toHaveAttribute("data-keyboard-mode", "navigate");
  expect(await selectedNodeId(page)).toBe("contract");
  expect(await map.read()).toEqual(before);
});

test("fitting a Task frames its card, not its row in the list", async ({ page }) => {
  await open(page);
  await clickNode(page, "figure");
  // The whole graph first, then the chosen node with what is below it.
  for (let step = 0; step < 2; step += 1) await page.keyboard.press("Alt+v");
  await expect(board(page)).toHaveAttribute("data-fit-mode", "subtree");
  await still(page);
  const card = (await read(page)).nodes.find((node) => node.id === "figure").viewport;
  expect(card.width / page.viewportSize().width).toBeGreaterThan(0.6);
});

for (const direction of ["left-right", "up-down"]) {
  test(`the displayed root shows its item tree beside its children, ${direction}`, async ({ page }) => {
    const state = taskState();
    Object.assign(state.nodes.root, { extensions: [`${TASK}@1`], attributes: { [`${TASK}/status`]: "open" } });
    await openMap(page, { state }, { renderer: "webgl", surfaceReady: true });
    await surfaceAction(page, "view", "layout", "layout-direction", `layout-direction-${direction}`);
    await clickNode(page, "root");
    await page.keyboard.press("b");
    const items = async () => (await read(page)).fields.filter((item) => item.nodeId === "root");
    await expect.poll(async () => (await items()).length).toBe(5);
    const { nodes } = await read(page), apart = (a, b) => a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;
    for (const item of await items()) for (const node of nodes) expect(apart(item.viewport, node.viewport), `${item.key} ${node.id}`).toBe(true);
  });
}

test("deleting goes on with the row that came to the empty place, and never with the list itself", async ({ page }) => {
  const state = taskState();
  // A list on a node that can be deleted, and a Task that goes away together with the one above it.
  Object.assign(state.nodes.home, { extensions: [`${LIST}@1`], attributes: { [`${LIST}/order`]: "due" } });
  state.nodes.slides.children = ["talk"];
  state.nodes.talk.children = ["figure"];
  Object.assign(state.nodes.figure, { parentId: "talk" });
  state.nodes.figure.attributes[`${TASK}/due`] = due("2026-12-26");
  const map = await open(page, { state });
  const undo = async () => { await page.keyboard.press("Meta+z"); await expect.poll(async () => (await listed("root")).length).toBe(6); };
  const listed = async (owner) => (await parts(page)).filter((part) => part.owner === owner && part.act.kind === "select").map(({ act }) => act.nodeId);
  await expect.poll(() => listed("root")).toEqual(["house", "figure", "order", "talk", "contract", "address"]);

  await clickRow(page, "talk");
  await page.keyboard.press("Delete");
  await expect.poll(() => listed("root")).toEqual(["house", "order", "contract", "address"]);
  await expect.poll(() => selectedNodeId(page)).toBe("contract");
  await undo();
  await clickRow(page, "figure");
  await clickRow(page, "order", { modifiers: ["Shift"] });
  await page.keyboard.press("Delete");
  await expect.poll(() => selectedNodeId(page)).toBe("talk");
  await undo();
  // A finished Task has left the rows and is still selected.
  await edit(page, "order", "status");
  await editor(page).locator("select").selectOption("done");
  await expect.poll(async () => (await listed("root")).length).toBe(5);
  await page.keyboard.press("Delete");
  await expect.poll(async () => Boolean((await map.read()).nodes.order)).toBe(false);
  await expect.poll(() => selectedNodeId(page)).toBe("talk");

  const inner = (await parts(page)).find((part) => part.owner === "home" && part.act.kind === "select");
  expect(inner.act.nodeId).toBe("house");
  const { zoom } = (await read(page)).camera, { label } = inner.act;
  await clickBox(page, { ...inner.viewport, x: inner.viewport.x + label.x * zoom, width: Math.min(60, label.w * zoom) });
  // Held down, the key takes one row.
  for (let step = 0; step < 4; step += 1) await page.keyboard.down("Delete");
  await page.keyboard.up("Delete");
  await expect.poll(() => listed("home")).toEqual(["address"]);
  for (let step = 0; step < 3; step += 1) await page.keyboard.press("Delete");
  await expect.poll(() => selectedNodeId(page)).toBe("home");
  await expect(page.locator("#status")).toHaveText("この一覧に、消す行はもうありません。一覧の node を消すときは、押して選び直してください。");
  await expect.poll(async () => { const { nodes } = await map.read(); return [nodes.house, nodes.address, nodes.home, nodes.moving].map(Boolean); }).toEqual([false, false, true, true]);
  await clickNode(page, "home");
  await page.keyboard.press("Delete");
  await expect.poll(async () => Boolean((await map.read()).nodes.home)).toBe(false);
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
  await edit(page, "house", "due");
  expect(await selectedNodeId(page)).toBe("house");
  await page.keyboard.press("Enter");
  await expect(editor(page)).toHaveCount(0);
  expect(await map.read()).toEqual(before);
});

test("without WebGL the same rows are painted and can be pressed", async ({ page }) => {
  await open(page, { renderer: "svg" });
  expect(await page.evaluate(() => window.m3eRenderDiagnostics())).toMatchObject({ directPaint: true, webglActive: false });
  expect(await rows(page)).toEqual(DUE_ORDER);
  await pressOrder(page, "priority");
  await expect.poll(() => rows(page)).toEqual(PRIORITY_ORDER);
  await edit(page, "talk", "status");
  await expect(editor(page).locator("select")).toHaveValue("open");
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
  await edit(page, "contract", "assignee");
  await expect(editor(page)).toContainText("「人・AI agent」を付けてください");
  // There is nothing to tick, and the keys still do not reach the map. Tab leaves.
  await page.keyboard.press("Delete");
  await expect(editor(page)).toHaveCount(1);
  await page.keyboard.press("Tab");
  await expect(editor(page)).toHaveCount(0);
  await expect(board(page)).toHaveAttribute("data-keyboard-mode", "navigate");
  expect(await rows(page)).toEqual(DUE_ORDER);
  await clickNode(page, "ito");
  await toggleType(page, "component-agent");
  await expect.poll(async () => (await map.read()).nodes.ito.extensions).toEqual(["m3e:nodeType:agent-icon@1"]);
  await edit(page, "contract", "assignee");
  await editor(page).locator("label").click();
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
