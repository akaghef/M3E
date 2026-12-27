// The task extension `m3e:nodeType:task` (Database_Spec 10.5) and its Σ values (10.8).
// Field values live in attributes `m3e:nodeType:task/<field>`. Waiting, progress, and
// overdue are Σ or a comparison with the clock: they are never stored.
// `assignee` is a JSON array of node ids because viewer attributes are strings.

import { AGENT_ICON_EXTENSION_NAME } from "./record_model/agent_icon";
import { carriesExtensionName } from "./record_model/extensions";
import type { ExtensionDefRecord } from "./record_model/types";
import type { SigmaDef, SigmaTypeDef } from "./derived_values";

export const TASK_EXTENSION = "m3e:nodeType:task";
export const TASK_EXTENSION_REF = `${TASK_EXTENSION}@1`;
/** Nodes that stand for a person or an AI agent. The assignee choices are the nodes that carry one of these. */
export const TASK_ASSIGNEE_EXTENSIONS = [AGENT_ICON_EXTENSION_NAME, "m3e:nodeType:agent"] as const;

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
  priority: "重要度",
  doneCondition: "完了条件",
} as const;

/** Screen words for the first ranks of `priority`. A lower number is more important. */
export const TASK_PRIORITY_LABEL: Readonly<Record<string, string>> = { "0": "最高", "1": "高", "2": "中", "3": "低" };

const ACTIVE = ["open", "in_progress", "blocked"] as const;

/** Unfinished tasks before this one. */
export const TASK_WAITING_SIGMA: SigmaDef = {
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
    { name: "assignee", type: "list<nodeRef>" },
    { name: "due", type: "time" },
    { name: "priority", type: "int" },
    { name: "doneCondition", type: "string" },
  ],
  render: { attributes: Object.values(TASK_ATTR), size: "text" },
  rev: 1,
  derived: [TASK_WAITING_SIGMA, byStatus],
};

export function carriesTask(node: { extensions?: readonly string[] } | undefined): boolean {
  return carriesExtensionName(node?.extensions, TASK_EXTENSION);
}

type Attributes = Readonly<Record<string, unknown>> | undefined;

export function isTaskStatus(value: unknown): value is TaskStatus {
  return (TASK_STATUS_VALUES as readonly unknown[]).includes(value);
}

/** The stored status, or the default when it is missing or not one of the five. */
export function taskStatus(attributes: Attributes): TaskStatus {
  const status = attributes?.[TASK_ATTR.status];
  return isTaskStatus(status) ? status : "open";
}

/** The stored integer, or undefined when nothing readable is set. */
export function taskPriority(attributes: Attributes): number | undefined {
  const raw = attributes?.[TASK_ATTR.priority];
  if (typeof raw === "number") return Number.isInteger(raw) ? raw : undefined;
  return typeof raw === "string" && /^[+-]?\d+$/.test(raw.trim()) ? Number(raw.trim()) : undefined;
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

/** A due as the screen writes it: the date, and how far it is from today. */
export interface TaskDueText {
  date: string;
  /** 今日, あす, あと n日, n日超過. Empty for a task that is over. */
  distance: string;
  /** `late` is overdue; `near` is today or tomorrow. */
  tone: "late" | "near" | "far" | "over";
}

const WEEKDAY = ["日", "月", "火", "水", "木", "金", "土"];

/** Undefined when no readable due is set. The year is written only when it is not this year. */
export function taskDueText(due: string | undefined, status: TaskStatus, now: number): TaskDueText | undefined {
  const ms = due ? Date.parse(due) : Number.NaN;
  if (!Number.isFinite(ms)) return undefined;
  const day = new Date(ms);
  const today = new Date(Number.isFinite(now) ? now : ms);
  const date = day.getFullYear() === today.getFullYear()
    ? `${day.getMonth() + 1}/${day.getDate()}(${WEEKDAY[day.getDay()]})`
    : `${day.getFullYear()}/${day.getMonth() + 1}/${day.getDate()}`;
  if (status === "done" || status === "dropped") return { date, distance: "", tone: "over" };
  // Calendar days, not 24-hour spans: counted in UTC so that a clock change does not shift them.
  const dayNumber = (value: Date) => Date.UTC(value.getFullYear(), value.getMonth(), value.getDate()) / 86_400_000;
  const days = dayNumber(day) - dayNumber(today);
  if (isTaskOverdue(due, status, now)) return { date, distance: days < 0 ? `${-days}日超過` : "期限切れ", tone: "late" };
  if (days <= 1) return { date, distance: days <= 0 ? "今日" : "あす", tone: "near" };
  return { date, distance: `あと${days}日`, tone: "far" };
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
