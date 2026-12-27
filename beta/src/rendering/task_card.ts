// Card for m3e:nodeType:task. Pure: PaintCommand[] from this node's input only.
// The common side supplies Σ values, reference names, and the clock.
// The right-end mark and the dashed field boxes are drawn by the common side.

import type { PaintCommand } from "./webgl_scene_tiles";
import { fontCss, labelWidth, paintStyle, pathCommand, roundRectPath, textCommand } from "./paint_factory";
import { registerNodePainter, type NodePaintInput, type NodePainter } from "./node_draw_registry";
import type { FieldRegion } from "./node_fields";
import { ellipsize, NAMELESS } from "./node_fields";
import {
  TASK_ATTR,
  TASK_EXTENSION,
  TASK_AGENT_EXTENSION,
  TASK_FIELD_LABEL,
  TASK_SIGMA,
  TASK_STATUS_LABEL,
  TASK_STATUS_VALUES,
  dueFromLocalDate,
  isTaskOverdue,
  isTaskStatus,
  localDateFromDue,
  parseAssignee,
  serializeAssignee,
  type TaskStatus,
} from "../shared/task_node";

export const TASK_CARD_SIZE = { w: 330, h: 50 };
/** Pill colors by state: [fill, ink]. 待ち is computed, the others are the stored status. */
const PILL: Record<TaskStatus | "waiting", readonly [string, string]> = {
  open: ["#eeeeee", "#4a4a4a"],
  in_progress: ["#e0edff", "#1d4f91"],
  blocked: ["#fde4e4", "#a02626"],
  done: ["#e0f3e4", "#24693a"],
  dropped: ["#f3f3f3", "#8a8a8a"],
  waiting: ["#fff0d0", "#855400"],
};
const PAD = 6;
const TOGGLE_RESERVE = 18;
const RIGHT = TASK_CARD_SIZE.w - TOGGLE_RESERVE;

function refName(id: string, labels: Record<string, string> | undefined): string {
  const name = labels?.[id]?.trim() ?? "";
  if (!name || name === id) return NAMELESS;
  return name;
}

function statusOf(input: NodePaintInput): TaskStatus {
  const raw = input.attributes[TASK_ATTR.status];
  return raw && isTaskStatus(raw) ? raw : "open";
}

function waitingCount(input: NodePaintInput): number {
  const value = input.derived?.[TASK_SIGMA.waiting]?.value;
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function progressText(input: NodePaintInput): string {
  const derived = input.derived?.[TASK_SIGMA.byStatus];
  const total = derived?.n ?? 0;
  if (total <= 0) return "";
  const groups = derived?.value;
  const done = groups && typeof groups === "object" ? groups.done ?? 0 : 0;
  const dropped = groups && typeof groups === "object" ? groups.dropped ?? 0 : 0;
  return `完了 ${done} / ${total - dropped}`;
}

function assigneeNames(input: NodePaintInput): string {
  return parseAssignee(input.attributes[TASK_ATTR.assignee]).map((id) => refName(id, input.refLabels)).join("、");
}

function taskRegions(input: NodePaintInput): FieldRegion[] {
  const status = statusOf(input);
  const due = localDateFromDue(input.attributes[TASK_ATTR.due]);
  const priority = input.attributes[TASK_ATTR.priority]?.trim() ?? "";
  const done = input.attributes[TASK_ATTR.doneCondition] ?? "";
  const names = assigneeNames(input);
  return [
    {
      key: TASK_ATTR.status, label: TASK_FIELD_LABEL.status,
      x: 6, y: 4, w: 56, h: 18, editor: "enum",
      options: [...TASK_STATUS_VALUES], optionLabels: { ...TASK_STATUS_LABEL },
      control: status, display: TASK_STATUS_LABEL[status], optional: false,
    },
    {
      key: TASK_ATTR.assignee, label: TASK_FIELD_LABEL.assignee,
      x: 6, y: 26, w: 92, h: 18, editor: "nodeRefList",
      control: input.attributes[TASK_ATTR.assignee]?.trim() ? input.attributes[TASK_ATTR.assignee]! : "[]",
      display: names, optional: true, refExtension: TASK_AGENT_EXTENSION,
    },
    {
      key: TASK_ATTR.due, label: TASK_FIELD_LABEL.due,
      x: 100, y: 26, w: 72, h: 18, editor: "time",
      control: due, display: due, optional: true,
    },
    {
      key: TASK_ATTR.priority, label: TASK_FIELD_LABEL.priority,
      x: 174, y: 26, w: 28, h: 18, editor: "int",
      control: priority, display: priority, optional: true, unpainted: !priority,
    },
    {
      key: TASK_ATTR.doneCondition, label: TASK_FIELD_LABEL.doneCondition,
      x: 204, y: 26, w: 48, h: 18, editor: "string",
      control: done, display: done, optional: true, unpainted: !done.trim(),
    },
  ];
}

function writeTaskField(key: string, control: string, current: string | undefined): string | null {
  if (key === TASK_ATTR.status) {
    return isTaskStatus(control) ? control : (current && isTaskStatus(current) ? current : "open");
  }
  if (key === TASK_ATTR.due) {
    if (!control.trim()) return null;
    return dueFromLocalDate(control) ?? current ?? null;
  }
  if (key === TASK_ATTR.assignee) {
    return serializeAssignee(parseAssignee(control)) ?? null;
  }
  if (key === TASK_ATTR.priority) {
    const trimmed = control.trim();
    if (!trimmed) return null;
    return /^-?\d+$/.test(trimmed) ? trimmed : current ?? null;
  }
  if (key === TASK_ATTR.doneCondition) {
    const trimmed = control.trim();
    return trimmed ? trimmed : null;
  }
  return current ?? null;
}

function textAt(text: string, x: number, y: number, fontSize: number, fill: string, maxWidth: number, input: NodePaintInput): PaintCommand {
  return textCommand(ellipsize(text, fontSize, maxWidth), x, y, fontSize, paintStyle({ fill }), {
    font: fontCss(fontSize, 450, false, input.theme.fontFamily),
    editorBody: true,
  });
}

const painter: NodePainter = {
  key: TASK_EXTENSION,
  attributes: Object.values(TASK_ATTR),
  layout: "own",
  fieldContext: true,
  references: [TASK_ATTR.assignee],
  measure(): { w: number; h: number } {
    return TASK_CARD_SIZE;
  },
  fields: taskRegions,
  writeField: writeTaskField,
  draw(input: NodePaintInput): PaintCommand[] {
    const titleForm = input.surface === "tree" && input.fieldsOpen === true;
    const commands: PaintCommand[] = [
      pathCommand(roundRectPath(0, 0, TASK_CARD_SIZE.w, TASK_CARD_SIZE.h, 8), paintStyle({
        fill: input.selected ? input.theme.accentSoft : "#ffffff",
        stroke: input.theme.accent,
        width: input.selected ? 2 : 1,
      }), { x: 0, y: 0, width: TASK_CARD_SIZE.w, height: TASK_CARD_SIZE.h }, { editorBody: true }),
    ];
    const title = input.text || "";
    if (titleForm) {
      if (title) commands.push(textAt(title, PAD, 30, 16, input.theme.label, RIGHT - PAD, input));
      return commands;
    }
    const regions = taskRegions(input);
    const status = statusOf(input);
    const waiting = waitingCount(input);
    const pill = regions[0]!;
    const pillState = status === "open" && waiting >= 1 ? "waiting" : status;
    const pillWord = pillState === "waiting" ? "待ち" : TASK_STATUS_LABEL[pillState];
    const [pillFill, pillInk] = PILL[pillState];
    commands.push(pathCommand(roundRectPath(pill.x, pill.y, pill.w, pill.h, 8), paintStyle({
      fill: pillFill,
      stroke: pillFill,
      width: 1,
    }), { x: pill.x, y: pill.y, width: pill.w, height: pill.h }, { editorBody: true }));
    commands.push(textAt(pillWord, pill.x + 6, pill.y + 13, 11, pillInk, pill.w - 10, input));
    const progress = progressText(input);
    const progressWidth = progress ? Math.ceil(labelWidth(progress, 11)) + 4 : 0;
    const titleX = pill.x + pill.w + 6;
    const titleMax = Math.max(8, RIGHT - titleX - progressWidth);
    if (title) commands.push(textAt(title, titleX, 17, 13, input.selected ? "#6f39ff" : input.theme.label, titleMax, input));
    if (progress) commands.push(textAt(progress, RIGHT - progressWidth, 17, 11, input.theme.muted, progressWidth, input));
    const names = assigneeNames(input);
    const assignee = regions[1]!;
    commands.push(textAt(names || "担当なし", assignee.x, 40, 11, names ? input.theme.ink : input.theme.muted, assignee.w, input));
    const dueRegion = regions[2]!;
    const dueRaw = input.attributes[TASK_ATTR.due];
    const dueText = dueRegion.display || "期限なし";
    const overdue = isTaskOverdue(dueRaw, status, input.now ?? Number.NaN);
    commands.push(textAt(dueText, dueRegion.x, 40, 11, overdue ? input.theme.danger : input.theme.ink, dueRegion.w, input));
    const priority = regions[3]!;
    if (priority.display) commands.push(textAt(priority.display, priority.x, 40, 11, input.theme.ink, priority.w, input));
    const done = regions[4]!;
    if (done.display) commands.push(textAt(done.display, done.x, 40, 11, input.theme.ink, done.w, input));
    if (waiting >= 1) {
      const label = `待ち ${waiting}件`;
      const width = Math.ceil(labelWidth(label, 11)) + 2;
      commands.push(textAt(label, RIGHT - width, 40, 11, input.theme.ink, width, input));
    }
    return commands;
  },
};

registerNodePainter(painter);
