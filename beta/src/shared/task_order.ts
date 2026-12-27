// Which tasks lie below a node, and in what order they are read (docs/03_Spec/Task_Node.md 3, 4).
// The viewer's list and the MCP listing both call these, so they give the same order for the same map.
// Ordering is a way of showing: it changes neither the tree nor a stored value.

import { carriesExtensionName } from "./record_model/extensions";
import type { ExtensionDefRecord } from "./record_model/types";
import { childrenOnScope, edgeScopeRootOf, isScopeRootNode } from "./scope_plane";
import { TASK_ATTR, carriesTask, taskPriority, taskStatus, type TaskStatus } from "./task_node";
import type { TreeNode } from "./types";

export const TASK_ORDERS = ["due", "priority"] as const;
export type TaskOrder = (typeof TASK_ORDERS)[number];
export const TASK_ORDER_LABEL: Record<TaskOrder, string> = { due: "期限順", priority: "重要度順" };

export function isTaskOrder(value: unknown): value is TaskOrder {
  return (TASK_ORDERS as readonly unknown[]).includes(value);
}

/** The node type that draws the tasks below its node as one ordered list. It holds the order and nothing else. */
export const TASK_LIST_EXTENSION = "m3e:nodeType:taskList";
export const TASK_LIST_EXTENSION_REF = `${TASK_LIST_EXTENSION}@1`;
export const TASK_LIST_ORDER_ATTR = `${TASK_LIST_EXTENSION}/order`;
export const TASK_LIST_EXTENSION_DEF: ExtensionDefRecord = {
  kind: "extensionDef",
  name: TASK_LIST_EXTENSION,
  version: 1,
  target: "node",
  label: "タスクの一覧",
  fields: [{ name: "order", type: "enum", values: [...TASK_ORDERS], required: true, default: "due" }],
  render: { attributes: [TASK_LIST_ORDER_ATTR], size: "attribute" },
  rev: 1,
};

export function carriesTaskList(node: { extensions?: readonly string[] } | undefined): boolean {
  return carriesExtensionName(node?.extensions, TASK_LIST_EXTENSION);
}

type Attributes = Readonly<Record<string, unknown>> | undefined;

export function taskListOrder(attributes: Attributes): TaskOrder {
  const order = attributes?.[TASK_LIST_ORDER_ATTR];
  return isTaskOrder(order) ? order : "due";
}

/** The values a task is ordered by. An unreadable value is absent, like one that was never set. */
export interface TaskRank {
  status: TaskStatus;
  due?: number;
  priority?: number;
}

export function taskRank(attributes: Attributes): TaskRank {
  const due = attributes?.[TASK_ATTR.due];
  const time = typeof due === "string" && due.trim() ? Date.parse(due) : Number.NaN;
  const priority = taskPriority(attributes);
  return {
    status: taskStatus(attributes),
    ...(Number.isFinite(time) ? { due: time } : {}),
    ...(priority !== undefined ? { priority } : {}),
  };
}

/** Done and dropped tasks are over. They follow every task that is not, in either order. */
export function isTaskOver(status: TaskStatus): boolean {
  return status === "done" || status === "dropped";
}

/** Small first, and a missing value after every value. */
function ascending(a: number | undefined, b: number | undefined): number {
  if (a === undefined || b === undefined) return a === b ? 0 : a === undefined ? 1 : -1;
  return a - b;
}

export function compareTaskRanks(order: TaskOrder, a: TaskRank, b: TaskRank): number {
  const over = Number(isTaskOver(a.status)) - Number(isTaskOver(b.status));
  if (over) return over;
  return order === "due"
    ? ascending(a.due, b.due) || ascending(a.priority, b.priority)
    : ascending(a.priority, b.priority) || ascending(a.due, b.due);
}

/** Sorted copy. Items must come in tree order: that is what remains when both values are equal. */
export function orderTasks<T extends { rank: TaskRank }>(items: readonly T[], order: TaskOrder): T[] {
  return [...items].sort((a, b) => compareTaskRanks(order, a.rank, b.rank));
}

export interface TaskBelow {
  node: TreeNode;
  rank: TaskRank;
  /** Nodes between the starting node and this one, from the starting node down. */
  path: string[];
}

export interface TasksBelow {
  /** In tree order. */
  tasks: TaskBelow[];
  /** Scopes met on the way whose inside was not read. */
  closedScopes: number;
}

export interface TasksBelowOptions {
  /** Also read the inside of this many levels of nested scopes. 0 stays on the starting node's plane. */
  scopeDepth?: number;
  /** True for a scope whose inside this reader does not hold. A page that opened one scope holds the others as entries. */
  unloaded?(scopeRootId: string): boolean;
}

/**
 * Tasks below a node on the scope it shows, at any depth: the range of a `descendants` Σ value
 * (Database_Spec 9.1 rule 4). Aliases are not followed. A scope that stays unread is counted.
 */
export function tasksBelow(
  state: { nodes: Record<string, TreeNode>; rootId: string },
  originId: string,
  options: TasksBelowOptions = {},
): TasksBelow {
  const { nodes, rootId } = state;
  const unloaded = options.unloaded ?? (() => false);
  const tasks: TaskBelow[] = [];
  let closedScopes = 0;
  const visit = (parent: TreeNode, plane: string, path: string[], depth: number): void => {
    for (const id of childrenOnScope(nodes, rootId, parent, plane)) {
      const child = nodes[id];
      if (!child || child.nodeType === "alias") continue;
      if (carriesTask(child)) tasks.push({ node: child, rank: taskRank(child.attributes), path });
      const below = [...path, id];
      visit(child, plane, below, depth);
      if (!isScopeRootNode(rootId, child)) continue;
      if (unloaded(id)) closedScopes += 1;
      else if (depth > 0) visit(child, id, below, depth - 1);
      else if (childrenOnScope(nodes, rootId, child, id).length) closedScopes += 1;
    }
  };
  const origin = nodes[originId];
  if (!origin || origin.nodeType === "alias") return { tasks, closedScopes };
  const ownScope = isScopeRootNode(rootId, origin);
  visit(origin, ownScope ? originId : edgeScopeRootOf(nodes, rootId, originId), [], options.scopeDepth ?? 0);
  if (ownScope && unloaded(originId)) closedScopes += 1;
  return { tasks, closedScopes };
}
