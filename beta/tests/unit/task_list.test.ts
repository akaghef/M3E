import { describe, expect, it } from "vitest";
import "../../src/rendering/image_node_paint";
import "../../src/rendering/task_card";
import "../../src/rendering/task_list";
import { TASK_LIST_ROWS } from "../../src/rendering/task_list";
import { PaintContexts, markRows, type PaintContextSource } from "../../src/rendering/paint_context";
import { emptyPaintInput, fieldPainter, resolvePainter, type NodePaintInput, type PaintPart } from "../../src/rendering/node_draw_registry";
import { DEFAULT_THEME, DIRECT_THEMES } from "../../src/rendering/paint_factory";
import { SigmaContext, evaluateDerived } from "../../src/shared/derived_values";
import { BUILTIN_SIGMA_TYPES } from "../../src/shared/money_card";
import { IMAGE_EXTENSION_REF } from "../../src/shared/image_node";
import { TASK_LIST_ORDER_ATTR } from "../../src/shared/task_order";
import { TASK_ATTR, TASK_EXTENSION_REF } from "../../src/shared/task_node";
import type { AppState, TreeNode } from "../../src/shared/types";
import taskMap from "../fixtures/task_map.js";

const { TITLES, DUE_ORDER, PRIORITY_ORDER, NOW } = taskMap;
const titles = (ids: readonly string[]) => ids.map((id) => TITLES[id as keyof typeof TITLES]);
const taskState = () => taskMap.taskState() as AppState;

function contexts(state: AppState, more: Partial<PaintContextSource> = {}): PaintContexts {
  const sigma = new SigmaContext(BUILTIN_SIGMA_TYPES);
  return new PaintContexts({
    state, surface: "tree", now: Date.parse(NOW), readOnly: false, picture: false, label: (node) => node.text,
    derived: (node) => evaluateDerived(state, sigma, node.id) as never, fieldsOpen: () => false, view: () => undefined, unloaded: () => false, ...more,
  });
}

/** The list as the common side paints it: finished rows, and the box that measure asked for. */
function painted(state: AppState, more: Partial<PaintContextSource> & Partial<NodePaintInput> = {}) {
  const node = state.nodes.root as TreeNode;
  const { theme = DEFAULT_THEME, fontSize = 44, ...source } = more;
  const input = emptyPaintInput({ id: node.id, text: node.text, extensions: node.extensions, attributes: node.attributes, theme, fontSize, surface: "tree", ...contexts(state, source).of(node) });
  const painter = resolvePainter(input);
  const { w, h } = painter.measure(input);
  const placed = { ...input, width: w, height: h };
  const texts = painter.draw(placed).filter((command) => command.kind === "text");
  const known = new Set(Object.values(TITLES));
  return {
    input: placed, w, h, texts: texts.map((command) => command.text ?? ""), commands: painter.draw(placed),
    rows: texts.filter((command) => known.has(command.text ?? "")).sort((a, b) => a.bounds.y - b.bounds.y).map((command) => command.text),
    parts: painter.parts!(placed), fields: painter.rowFields!(placed),
    acts: (kind: PaintPart["act"]["kind"]) => painter.parts!(placed).filter(({ act }) => act.kind === kind).map(({ act }) => act),
  };
}

// The list of docs/03_Spec/Task_Node.md 4, drawn from finished rows.
describe("list of tasks", () => {
  it("draws the rows in the order it holds, with the counts in the heading", () => {
    const state = taskState();
    const byDue = painted(state);
    expect(byDue.rows).toEqual(titles(DUE_ORDER));
    expect(byDue.texts).toEqual(expect.arrayContaining(["受け箱（架空）", "未完了 6", "期限切れ 1", "期限順", "重要度順", "家庭 › 引っ越し", "直下", "2日超過", "あおき", "完了・取りやめ 1 件を出す"]));
    state.nodes.root!.attributes![TASK_LIST_ORDER_ATTR] = "priority";
    expect(painted(state).rows).toEqual(titles(PRIORITY_ORDER));
  });

  it("keeps every text, field and part inside its box at any size of plain text", () => {
    const state = taskState();
    state.nodes.house!.text = "とても長い題名".repeat(20);
    state.nodes.moving!.text = "とても長い場所の名前".repeat(20);
    state.nodes.root!.text = "とても長い一覧の題".repeat(20);
    state.nodes.aoki!.text = "とても長い名前".repeat(20);
    for (const fontSize of [13, 44]) for (const picture of [false, true]) {
      const list = painted(state, { fontSize, picture });
      for (const { bounds, text } of list.commands) {
        expect([bounds.x >= 0, bounds.y >= 0, bounds.x + bounds.width <= list.w + 0.01, bounds.y + bounds.height <= list.h + 0.01], `${fontSize} ${text}`).toEqual([true, true, true, true]);
      }
      for (const box of [...list.parts, ...list.fields]) {
        expect([box.x >= 0, box.y >= 0, box.x + box.w <= list.w + 0.01, box.y + box.h <= list.h + 0.01]).toEqual([true, true, true, true]);
      }
    }
  });

  it("does not move the columns when the order changes", () => {
    const state = taskState();
    const heads = () => painted(state).commands.filter((command) => ["期限", "重要度", "状態", "題", "担当", "場所"].includes(command.text ?? "")).map((command) => [command.text, command.bounds.x]);
    const before = heads();
    expect(before.map(([text]) => text)).toEqual(["期限", "重要度", "状態", "題", "担当", "場所"]);
    state.nodes.root!.attributes![TASK_LIST_ORDER_ATTR] = "priority";
    expect(heads()).toEqual(before);
  });

  it("writes a value of a row to the node of that row", () => {
    const { fields } = painted(taskState());
    expect(fields).toHaveLength(6 * 4);
    expect(fields.slice(0, 4).map(({ nodeId, key }) => [nodeId, key])).toEqual([
      ["house", TASK_ATTR.due], ["house", TASK_ATTR.priority], ["house", TASK_ATTR.status], ["house", TASK_ATTR.assignee],
    ]);
    expect(fields[0]).toMatchObject({ editor: "time", control: "2026-12-25" });
    expect(fields[3]).toMatchObject({ editor: "nodeRefList", control: '["aoki"]', display: "あおき" });
  });

  it("saves the order, or switches it for this page alone when the page may not write", () => {
    const state = taskState();
    expect(painted(state).acts("set")).toEqual([{ kind: "set", key: TASK_LIST_ORDER_ATTR, value: "due" }, { kind: "set", key: TASK_LIST_ORDER_ATTR, value: "priority" }]);
    const reader = painted(state, { readOnly: true, view: () => ({ order: "priority" }) });
    expect(reader.acts("set")).toEqual([]);
    expect(reader.acts("view")).toEqual(expect.arrayContaining([{ kind: "view", name: "order", value: "priority" }]));
    expect(reader.rows).toEqual(titles(PRIORITY_ORDER));
  });

  it("puts finished tasks behind a line at the foot", () => {
    const shown = painted(taskState(), { view: () => ({ over: "1" }) });
    expect(shown.rows).toEqual(titles([...DUE_ORDER, "cancelled"]));
    expect(shown.texts).toContain("完了・取りやめ 1 件を隠す");
    expect(shown.acts("view")).toEqual([{ kind: "view", name: "over", value: "" }]);
  });

  it("never leaves a row out without saying so", () => {
    const state = taskState();
    for (let index = 0; index < TASK_LIST_ROWS; index += 1) {
      const id = `more${index}`;
      state.nodes[id] = { ...state.nodes.contract!, id, parentId: "work", text: id, children: [] };
      state.nodes.work!.children.push(id);
    }
    const cut = painted(state);
    expect(cut.acts("select")).toHaveLength(TASK_LIST_ROWS);
    expect(cut.texts).toEqual(expect.arrayContaining([`未完了 ${TASK_LIST_ROWS + 6}`, "ほか 6 件を出す"]));
    const all = painted(state, { view: () => ({ all: "1" }) });
    expect(all.acts("select")).toHaveLength(TASK_LIST_ROWS + 6);
    expect(all.texts).toContain(`${TASK_LIST_ROWS} 件までにする`);
  });

  it("says what an empty list means, and how many scopes it did not enter", () => {
    const state = taskState();
    state.nodes.home!.nodeType = "folder";
    expect(painted(state).texts).toContain("途中の scope 1 個の中のタスクは入っていません");
    for (const node of Object.values(state.nodes)) if (node.extensions?.includes(TASK_EXTENSION_REF)) node.attributes![TASK_ATTR.status] = "done";
    expect(painted(state).texts).toEqual(expect.arrayContaining(["終わっていないタスクはありません", "未完了 0"]));
    for (const node of Object.values(state.nodes)) if (node.extensions?.includes(TASK_EXTENSION_REF)) delete node.extensions;
    expect(painted(state).texts).toContain("この下にタスクはありません");
  });

  it("draws nothing to press where nothing can be pressed", () => {
    const { texts, acts } = painted(taskState(), { picture: true });
    expect(texts).toContain("期限順");
    expect(texts).not.toContain("重要度順");
    expect(texts).toContain("完了・取りやめ 1 件");
    expect([...acts("set"), ...acts("view")]).toEqual([]);
  });

  it("marks the chosen row, and fades one that a filter leaves out", () => {
    const state = taskState();
    const { input } = painted(state);
    const painter = resolvePainter(input);
    const marked = { ...input, rows: markRows(input.rows!, (id) => id === "order", (id) => id === "talk") };
    const accent = (from: NodePaintInput) => painter.draw(from).filter((command) => command.style.fill === DEFAULT_THEME.accentSoft).length;
    expect(accent(marked)).toBe(accent(input) + 1);
    const opacity = (text: string) => painter.draw(marked).find((command) => command.text === text)?.style.opacity;
    expect([opacity(TITLES.talk), opacity(TITLES.house)]).toEqual([0.18, 1]);
    expect(painter.measure(marked)).toEqual(painter.measure(input));
  });

  it("draws in the dark theme with the same boxes", () => {
    const state = taskState();
    const [light, dark] = [painted(state), painted(state, { theme: DIRECT_THEMES.dark })];
    expect([dark.w, dark.h]).toEqual([light.w, light.h]);
    expect(dark.commands[0]!.style.fill).not.toBe(light.commands[0]!.style.fill);
  });
});

describe("what the common side hands a painter", () => {
  it("gives names, never ids, and nothing to a node whose painter asks for nothing", () => {
    const state = taskState();
    state.nodes.house!.attributes![TASK_ATTR.assignee] = '["aoki","gone"]';
    state.nodes.ito!.text = "ito";
    const all = contexts(state);
    expect(all.of(state.nodes.home!)).toBeUndefined();
    expect(all.of(state.nodes.house!)).toMatchObject({ refLabels: { aoki: "あおき" }, now: Date.parse(NOW) });
    const rows = all.of(state.nodes.root!)!.rows!.rows;
    expect(rows.map(({ nodeId }) => nodeId)).toEqual(DUE_ORDER);
    expect(rows[2]!.refLabels).toEqual({ ito: "（名前なし）" });
    expect(Object.keys(rows[0]!.attributes).sort()).toEqual(Object.values(TASK_ATTR).sort());
    expect(all.of(state.nodes.root!)).toBe(all.of(state.nodes.root!));
  });

  it("names the assignee and finds the writer of a field also for a Task that another type draws", () => {
    const state = taskState();
    const house = state.nodes.house!;
    house.extensions = [IMAGE_EXTENSION_REF, TASK_EXTENSION_REF];
    expect(resolvePainter({ extensions: house.extensions, isRoot: false, surface: "tree" }).writeField).toBeUndefined();
    expect(contexts(state).of(state.nodes.root!)!.rows!.rows[0]).toMatchObject({ nodeId: "house", refLabels: { aoki: "あおき" } });
    expect(fieldPainter(TASK_ATTR.status)!.writeField!(TASK_ATTR.status, "done", "open")).toBe("done");
  });

  it("changes its key with anything that the size can depend on, and not within a minute", () => {
    const state = taskState();
    const root = state.nodes.root!;
    const key = (more: Partial<PaintContextSource> = {}) => contexts(state, more).key(root);
    const before = key();
    expect(key({ now: Date.parse(NOW) + 1000 })).toBe(before);
    expect(key({ now: Date.parse(NOW) + 60_000 })).not.toBe(before);
    expect(key({ view: () => ({ over: "1" }) })).not.toBe(before);
    expect(key({ picture: true })).not.toBe(before);
    state.nodes.house!.text = "題を変えた";
    expect(key()).not.toBe(before);
    expect(contexts(state).key(state.nodes.home!)).toBe("");
  });
});
