// What the task card and the task list share: sizes, colours, the words for each field, and the field boxes.
// Both read one task as `TaskSource`: a node's own input on the card, one finished row in the list.

import type { PaintCommand } from "./webgl_scene_tiles";
import type { StateName } from "../shared/design_tokens";
import { fontCss, labelWidth, paintStyle, pathCommand, roundRectPath, textCommand, type DirectTheme } from "./paint_factory";
import type { NodeDerivedValues } from "./node_draw_registry";
import { NAMELESS, type FieldRegion } from "./node_fields";
import {
  TASK_ASSIGNEE_EXTENSIONS, TASK_ATTR, TASK_FIELD_LABEL, TASK_PRIORITY_LABEL, TASK_SIGMA, TASK_STATUS_LABEL, TASK_STATUS_VALUES,
  localDateFromDue, parseAssignee, taskDueText, taskPriority, taskStatus, type TaskDueText, type TaskStatus,
} from "../shared/task_node";

/** Size of a task's title beside plain nodes of this size (Task_Node.md 5). Every other size is a multiple of it. */
export function taskUnit(nodeFont: number): number {
  return Math.max(13, nodeFont * 0.8);
}

/** Text of the fields, relative to the title. */
export const SMALL = 0.82;

export interface Box { x: number; y: number; w: number; h: number }

/**
 * What each status means in the seven state colours (.kiro/steering/color_semantics.md). 待ち is computed,
 * the others are the stored status. 停止 and 待ち both stand still without calling anyone: the word tells
 * them apart. 未着手 has no state to say yet, so it is plain, and a list of open Tasks stays quiet.
 */
const TASK_STATE: Record<Exclude<TaskStatus, "open"> | "waiting", StateName> = {
  in_progress: "normal", waiting: "stalled", blocked: "stalled", done: "done", dropped: "archived",
};

export interface TaskSource {
  attributes: Record<string, string | undefined>;
  refLabels?: Record<string, string>;
  derived?: NodeDerivedValues;
}

export interface TaskFacts {
  status: TaskStatus;
  /** `waiting` when an open task still has an unfinished task before it. */
  state: TaskStatus | "waiting";
  word: string;
  over: boolean;
  /** Unfinished tasks that this one waits for. */
  waiting: number;
  /** 完了 n / m of the tasks below. Empty when there are none. */
  progress: string;
  due: TaskDueText | undefined;
  /** 最高, 高, 中, 低, or the stored number. Empty when nothing is set. */
  priority: string;
  names: string;
  doneCondition: string;
}

export function taskFacts(source: TaskSource, now = Number.NaN): TaskFacts {
  const status = taskStatus(source.attributes);
  const count = source.derived?.[TASK_SIGMA.waiting]?.value;
  const waiting = typeof count === "number" && Number.isFinite(count) ? count : 0;
  const state = status === "open" && waiting >= 1 ? "waiting" : status;
  const below = source.derived?.[TASK_SIGMA.byStatus];
  const groups = below && typeof below.value === "object" ? below.value : {};
  const priority = taskPriority(source.attributes);
  return {
    status,
    state,
    word: state === "waiting" ? "待ち" : TASK_STATUS_LABEL[state],
    over: status === "done" || status === "dropped",
    waiting,
    progress: below?.n ? `完了 ${groups.done ?? 0} / ${below.n - (groups.dropped ?? 0)}` : "",
    due: taskDueText(source.attributes[TASK_ATTR.due], status, now),
    priority: priority === undefined ? "" : TASK_PRIORITY_LABEL[priority] ?? String(priority),
    names: parseAssignee(source.attributes[TASK_ATTR.assignee]).map((id) => {
      const name = source.refLabels?.[id]?.trim();
      return name && name !== id ? name : NAMELESS;
    }).join("、"),
    doneCondition: (source.attributes[TASK_ATTR.doneCondition] ?? "").replace(/\s+/g, " ").trim(),
  };
}

export type TaskField = keyof typeof TASK_ATTR;

/** The field at `box`, as the shared field editor wants it. Without a box nothing is drawn for it now. */
export function taskRegion(field: TaskField, source: TaskSource, facts: TaskFacts, box: Box | undefined, fontSize: number): FieldRegion {
  const at = { key: TASK_ATTR[field], label: TASK_FIELD_LABEL[field], fontSize, ...(box ?? { x: 0, y: 0, w: 0, h: 0, unpainted: true }) };
  const raw = source.attributes[TASK_ATTR[field]] ?? "";
  if (field === "status") {
    return { ...at, editor: "enum", options: [...TASK_STATUS_VALUES], optionLabels: { ...TASK_STATUS_LABEL }, control: facts.status, display: TASK_STATUS_LABEL[facts.status] };
  }
  if (field === "assignee") {
    return {
      ...at, editor: "nodeRefList", control: raw.trim() || "[]", display: facts.names, optional: true, refExtensions: TASK_ASSIGNEE_EXTENSIONS,
      noChoice: "担当に選べる node がまだありません。人や AI agent の node を選び、Space の Node type から「人・AI agent」を付けてください。",
    };
  }
  if (field === "due") {
    return { ...at, editor: "time", control: localDateFromDue(raw), display: facts.due ? `${facts.due.date} ${facts.due.distance}`.trim() : "", optional: true };
  }
  if (field === "priority") {
    const value = taskPriority(source.attributes);
    const control = value === undefined ? "" : String(value);
    const ranks = Object.keys(TASK_PRIORITY_LABEL);
    return {
      ...at, editor: "enum", control, display: facts.priority, optional: true,
      options: ["", ...ranks, ...(control && !ranks.includes(control) ? [control] : [])],
      optionLabels: { ...TASK_PRIORITY_LABEL, "": "なし" },
    };
  }
  return { ...at, editor: "string", control: raw, display: facts.doneCondition, optional: true };
}

/** Collects the commands of one box. Only what `label` puts there hides while the label is being edited. */
export class TaskPen {
  readonly commands: PaintCommand[] = [];
  opacity = 1;

  constructor(private readonly theme: DirectTheme) {}

  text(value: string, x: number, baseline: number, size: number, fill: string, weight = 450, extra: Partial<PaintCommand> = {}): number {
    if (!value) return 0;
    this.commands.push(textCommand(value, x, baseline, size, paintStyle({ fill, opacity: this.opacity }), {
      font: fontCss(size, weight, false, this.theme.fontFamily), editorBody: false, ...extra,
    }));
    return labelWidth(value, size, weight);
  }

  /** The node's own label, which the label editor is laid over. */
  label(value: string, x: number, baseline: number, size: number, fill: string, weight = 450): number {
    return this.text(value, x, baseline, size, fill, weight, { editorBody: true });
  }

  rect(box: Box, radius: number, fill: string, stroke = "none", width = 0): void {
    this.path(roundRectPath(box.x, box.y, box.w, box.h, radius), box, fill, stroke, width);
  }

  path(path: string, box: Box, fill: string, stroke = "none", width = 0): void {
    this.commands.push(pathCommand(path, paintStyle({ fill, stroke, width, opacity: this.opacity }), {
      x: box.x, y: box.y, width: box.w, height: box.h,
    }, { editorBody: false }));
  }

  pill(box: Box, facts: TaskFacts, size: number): void {
    const { states, tint, inkSoft } = this.theme;
    const { ink, soft } = facts.state === "open" ? { ink: inkSoft, soft: tint } : states[TASK_STATE[facts.state]];
    this.rect(box, box.h * 0.3, soft);
    this.text(facts.word, box.x + (box.w - labelWidth(facts.word, size, 600)) / 2, middle(box, size), size, ink, 600);
  }
}

/** The baseline that puts text of this size in the middle of a box. */
export function middle(box: { y: number; h: number }, size: number): number {
  return box.y + box.h / 2 + size * 0.36;
}

/** Every pill is as wide as the longest word, so that what follows it lines up. */
export function pillSize(size: number): { w: number; h: number } {
  const words = [...Object.values(TASK_STATUS_LABEL), "待ち"];
  return { w: Math.max(...words.map((word) => labelWidth(word, size, 600))) + size * 1.1, h: size * 1.65 };
}

/** Past the day is a fault, the day itself and the one before it ask for attention. */
export function dueInk(due: TaskDueText | undefined, theme: DirectTheme): string {
  if (!due || due.tone === "over") return theme.muted;
  return due.tone === "late" ? theme.states.error.ink : due.tone === "near" ? theme.states.stalled.ink : theme.inkSoft;
}
