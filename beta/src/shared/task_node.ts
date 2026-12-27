// The task extension `m3e:nodeType:task` (Database_Spec 10.5) and its Σ values (10.8).
// Field values live in attributes `m3e:nodeType:task/<field>`. Waiting, progress, and
// overdue are Σ or a comparison with the clock: they are never stored.
// `assignee` is a JSON array of node ids because viewer attributes are strings.

import type { ExtensionDefRecord } from "./record_model/types";
import type { SigmaDef, SigmaTypeDef } from "./derived_values";

export const TASK_EXTENSION = "m3e:nodeType:task";
export const TASK_EXTENSION_REF = `${TASK_EXTENSION}@1`;
export const TASK_AGENT_EXTENSION = "m3e:nodeType:agent";

const key = (field: string) => `${TASK_EXTENSION}/${field}`;
export const TASK_ATTR = {
  status: key("status"),
  assignee: key("assignee"),
  due: key("due"),
  priority: key("priority"),
  doneCondition: key("doneCondition"),
} as const;

export const TASK_SIGMA = {
  waiting: "m3e:derived:taskWaiting",
  byStatus: "m3e:derived:taskByStatus",
} as const;

export const TASK_STATUS_VALUES = ["open", "in_progress", "blocked", "done", "dropped"] as const;
export type TaskStatus = (typeof TASK_STATUS_VALUES)[number];

/** Screen words for the stored status. The derived waiting word is not one of these. */
export const TASK_STATUS_LABEL: Record<TaskStatus, string> = {
  open: "未着手",
  in_progress: "進行中",
  blocked: "停止",
  done: "完了",
  dropped: "取りやめ",
};

export const TASK_FIELD_LABEL = {
  status: "状態",
  assignee: "担当",
  due: "期限",
  priority: "優先度",
  doneCondition: "完了条件",
} as const;

const ACTIVE = ["open", "in_progress", "blocked"] as const;

const waiting: SigmaDef = {
  name: TASK_SIGMA.waiting,
  over: { relation: "m3e:blocks", direction: "in" },
  fn: "count",
  where: { $extension: TASK_EXTENSION, [TASK_ATTR.status]: [...ACTIVE] },
};

const byStatus: SigmaDef = {
  name: TASK_SIGMA.byStatus,
  over: "descendants",
  fn: "count",
  by: TASK_ATTR.status,
  nested: "all",
  where: { $extension: TASK_EXTENSION },
};

/** The extensionDef of 10.5 with `derived` (10.8). Readers use this constant, as they do for money. */
export const TASK_EXTENSION_DEF: SigmaTypeDef & ExtensionDefRecord = {
  kind: "extensionDef",
  name: TASK_EXTENSION,
  version: 1,
  target: "node",
  label: "タスク",
  fields: [
    { name: "status", type: "enum", values: [...TASK_STATUS_VALUES], required: true, default: "open" },
    { name: "assignee", type: "list<nodeRef>", ref: TASK_AGENT_EXTENSION },
    { name: "due", type: "time" },
    { name: "priority", type: "int" },
    { name: "doneCondition", type: "string" },
  ],
  render: { attributes: Object.values(TASK_ATTR), size: "fixed" },
  rev: 1,
  derived: [waiting, byStatus],
};

export function carriesTask(node: { extensions?: readonly string[] } | undefined): boolean {
  return Boolean(node?.extensions?.some((entry) => entry === TASK_EXTENSION_REF || entry.startsWith(`${TASK_EXTENSION}@`)));
}

/** Attach or detach the extension. Detach keeps the field attributes (10.4). One name, string order. */
export function extensionsWithTask(extensions: readonly string[] | undefined, attach: boolean): string[] | undefined {
  const rest = (extensions ?? []).filter((entry) => entry !== TASK_EXTENSION && !entry.startsWith(`${TASK_EXTENSION}@`));
  if (!attach) return rest.length ? rest : undefined;
  rest.push(TASK_EXTENSION_REF);
  rest.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return rest;
}

export function isTaskStatus(value: string): value is TaskStatus {
  return (TASK_STATUS_VALUES as readonly string[]).includes(value);
}

/** End of the chosen local day, as a UTC ISO string. An invalid calendar day returns undefined. */
export function dueFromLocalDate(date: string): string | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.trim());
  if (!match) return undefined;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const local = new Date(year, month - 1, day, 23, 59, 59, 999);
  if (local.getFullYear() !== year || local.getMonth() !== month - 1 || local.getDate() !== day) return undefined;
  return local.toISOString();
}

/** The local calendar day of a stored due, or "" when it is missing or unreadable. */
export function localDateFromDue(iso: string | undefined): string {
  if (!iso) return "";
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "";
  const local = new Date(ms);
  const month = String(local.getMonth() + 1).padStart(2, "0");
  const day = String(local.getDate()).padStart(2, "0");
  return `${local.getFullYear()}-${month}-${day}`;
}

/** Due is before now, and the task is not done or dropped. Equal to the stored instant is not overdue. */
export function isTaskOverdue(due: string | undefined, status: string | undefined, now: number): boolean {
  if (!due || status === "done" || status === "dropped") return false;
  const ms = Date.parse(due);
  if (!Number.isFinite(ms) || !Number.isFinite(now)) return false;
  return ms < now;
}

/** A JSON array of node ids. A bare string is not an id. */
export function parseAssignee(raw: string | undefined): string[] {
  if (!raw || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === "string" && item.length > 0);
  } catch {
    return [];
  }
}

export function serializeAssignee(ids: readonly string[]): string | undefined {
  const clean = ids.filter((id) => id.length > 0);
  return clean.length ? JSON.stringify(clean) : undefined;
}
