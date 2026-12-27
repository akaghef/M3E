import { describe, expect, it } from "vitest";
import {
  TASK_LIST_EXTENSION_DEF, TASK_LIST_EXTENSION_REF, TASK_LIST_ORDER_ATTR, TASK_ORDERS, orderTasks, taskListOrder, taskRank, tasksBelow, type TaskOrder,
} from "../../src/shared/task_order";
import { TASK_ATTR, TASK_EXTENSION, TASK_EXTENSION_REF, dueFromLocalDate, taskDueText, taskPriority, type TaskStatus } from "../../src/shared/task_node";
import { carriesExtensionName, extensionDefShapeError, extensionsAfter } from "../../src/shared/record_model/extensions";
import { evaluateViewFilter, defaultFilterSelection } from "../../src/shared/view_filter";
import type { TreeNode } from "../../src/shared/types";
import taskMap from "../fixtures/task_map.js";

type State = { rootId: string; nodes: Record<string, TreeNode> };
const { DUE_ORDER, PRIORITY_ORDER, NOW } = taskMap;
const taskState = () => taskMap.taskState() as State;
const ids = (state: State, order: TaskOrder, origin = "root", options = {}) =>
  orderTasks(tasksBelow(state, origin, options).tasks, order).map(({ node }) => node.id);

// The rules of docs/03_Spec/Task_Node.md 3 and 4.1.
describe("order of tasks", () => {
  it("lists tasks from different depths by due date and by importance, and the finished one last", () => {
    const state = taskState();
    expect(ids(state, "due")).toEqual([...DUE_ORDER, "cancelled"]);
    expect(ids(state, "priority")).toEqual([...PRIORITY_ORDER, "cancelled"]);
  });

  it("changes neither the tree nor a value", () => {
    const state = taskState();
    const before = structuredClone(state);
    for (const order of TASK_ORDERS) ids(state, order);
    expect(state).toEqual(before);
  });

  it("falls back to the other value, then to the order in the tree", () => {
    const rank = (id: string, due?: string, priority?: string, status = "open") =>
      ({ id, rank: taskRank({ [TASK_ATTR.status]: status, ...(due ? { [TASK_ATTR.due]: dueFromLocalDate(due) } : {}), ...(priority ? { [TASK_ATTR.priority]: priority } : {}) }) });
    const items = [
      rank("none"), rank("none, second"), rank("late, low", "2027-01-02", "3"), rank("late, high", "2027-01-02", "0"), rank("late, unset", "2027-01-02"),
      rank("early, low", "2027-01-01", "3"), rank("high, no due", undefined, "0"), rank("dropped", "2026-01-01", "0", "dropped"), rank("done", "2026-01-01", "0", "done"),
    ];
    const order = (by: TaskOrder) => orderTasks(items, by).map(({ id }) => id);
    expect(order("due")).toEqual(["early, low", "late, high", "late, low", "late, unset", "high, no due", "none", "none, second", "dropped", "done"]);
    expect(order("priority")).toEqual(["late, high", "high, no due", "early, low", "late, low", "late, unset", "none", "none, second", "dropped", "done"]);
  });

  it("treats an unreadable value as one that was never set", () => {
    expect(taskRank({ [TASK_ATTR.status]: "finished", [TASK_ATTR.due]: "soon", [TASK_ATTR.priority]: "高" })).toEqual({ status: "open" });
    expect([" 1 ", "+2", "1.5", "", "1e3", "-1"].map((text) => taskPriority({ [TASK_ATTR.priority]: text }))).toEqual([1, 2, undefined, undefined, undefined, -1]);
    expect(taskListOrder({ [TASK_LIST_ORDER_ATTR]: "name" })).toBe("due");
    expect(taskListOrder({ [TASK_LIST_ORDER_ATTR]: "priority" })).toBe("priority");
  });
});

describe("tasks below a node", () => {
  it("reads any depth, and names the nodes on the way", () => {
    const { tasks, closedScopes } = tasksBelow(taskState(), "root");
    expect(closedScopes).toBe(0);
    expect(Object.fromEntries(tasks.map(({ node, path }) => [node.id, path]))).toMatchObject({ house: ["home", "moving"], contract: ["work"], order: [] });
    expect(ids(taskState(), "due", "research")).toEqual(["talk", "figure"]);
    expect(tasksBelow(taskState(), "missing")).toEqual({ tasks: [], closedScopes: 0 });
  });

  it("stays on its scope, counts what it did not enter, and enters as deep as it is told", () => {
    const state = taskState();
    state.nodes.home!.nodeType = "folder";
    state.nodes.moving!.nodeType = "folder";
    expect(tasksBelow(state, "root").closedScopes).toBe(1);
    expect(ids(state, "due")).not.toContain("house");
    const one = tasksBelow(state, "root", { scopeDepth: 1 });
    expect([one.closedScopes, one.tasks.some(({ node }) => node.id === "house")]).toEqual([1, false]);
    expect(tasksBelow(state, "root", { scopeDepth: 2 }).closedScopes).toBe(0);
    expect(ids(state, "due", "root", { scopeDepth: 2 })).toEqual([...DUE_ORDER, "cancelled"]);
    // From the scope itself, its own inside is the plane.
    expect(tasksBelow(state, "home").closedScopes).toBe(1);
    expect(ids(state, "due", "moving")).toEqual(["house", "address"]);
  });

  it("counts a scope that this page holds only as an entry", () => {
    const state = taskState();
    state.nodes.home!.nodeType = "folder";
    state.nodes.home!.children = [];
    expect(tasksBelow(state, "root").closedScopes).toBe(0);
    expect(tasksBelow(state, "root", { unloaded: (id) => id === "home" }).closedScopes).toBe(1);
  });

  it("does not follow an alias", () => {
    const state = taskState();
    state.nodes.window = { ...state.nodes.house!, id: "window", parentId: "work", nodeType: "alias", targetNodeId: "house" };
    state.nodes.work!.children.push("window");
    expect(ids(state, "due")).toEqual([...DUE_ORDER, "cancelled"]);
    expect(tasksBelow(state, "window")).toEqual({ tasks: [], closedScopes: 0 });
  });
});

describe("node types of a node", () => {
  it("defines the list with its order as the one field", () => {
    expect(extensionDefShapeError(TASK_LIST_EXTENSION_DEF)).toBeUndefined();
    expect(TASK_LIST_EXTENSION_DEF.fields).toEqual([{ name: "order", type: "enum", values: ["due", "priority"], required: true, default: "due" }]);
  });

  it("replaces one type with another in string order, and leaves the rest", () => {
    const icon = "m3e:nodeType:agent-icon@1";
    expect(extensionsAfter(undefined, { add: [TASK_EXTENSION_REF] })).toEqual([TASK_EXTENSION_REF]);
    expect(extensionsAfter([TASK_LIST_EXTENSION_REF], { add: [icon, TASK_EXTENSION_REF], remove: ["m3e:nodeType:taskList"] })).toEqual([icon, TASK_EXTENSION_REF]);
    expect(extensionsAfter([`${TASK_EXTENSION}@1`], { add: [`${TASK_EXTENSION}@2`] })).toEqual([`${TASK_EXTENSION}@2`]);
    expect(extensionsAfter([TASK_EXTENSION_REF], { remove: [TASK_EXTENSION] })).toBeUndefined();
    // task is the start of the word taskList, not the same type.
    expect(carriesExtensionName([TASK_LIST_EXTENSION_REF], TASK_EXTENSION)).toBe(false);
    expect(extensionsAfter([TASK_LIST_EXTENSION_REF], { remove: [TASK_EXTENSION] })).toEqual([TASK_LIST_EXTENSION_REF]);
  });
});

describe("words for a due date", () => {
  const now = Date.parse(NOW);
  const words = (date: string, status: TaskStatus = "open") => {
    const text = taskDueText(dueFromLocalDate(date), status, now)!;
    return [text.date, text.distance, text.tone];
  };
  it("says how far it is from today, by calendar days", () => {
    expect(words("2026-12-25")).toEqual(["12/25(金)", "2日超過", "late"]);
    expect(words("2026-12-27")).toEqual(["12/27(日)", "今日", "near"]);
    expect(words("2026-12-28")).toEqual(["12/28(月)", "あす", "near"]);
    expect(words("2027-01-08")).toEqual(["2027/1/8", "あと12日", "far"]);
    expect(words("2026-12-25", "done")).toEqual(["12/25(金)", "", "over"]);
    expect(taskDueText(new Date(now - 60_000).toISOString(), "open", now)).toMatchObject({ distance: "期限切れ", tone: "late" });
    expect(taskDueText("soon", "open", now)).toBeUndefined();
  });
});

describe("importance filter", () => {
  const shown = (importance: string) => {
    const nodes = ["0", "1", "2", "3", "7", "高"].map((priority) => ({ id: priority, attributes: { [TASK_ATTR.priority]: priority } }));
    return [...evaluateViewFilter({ nodes: [...nodes, { id: "score", attributes: { importance: "4" } }], links: [] }, { ...defaultFilterSelection(), importance }).nodes];
  };
  it("reads the rank of a task: 0 is the highest", () => {
    expect(shown("high-plus")).toEqual(["0", "1", "score"]);
    expect(shown("medium-plus")).toEqual(["0", "1", "2", "score"]);
    expect(shown("all")).toHaveLength(7);
  });
});
