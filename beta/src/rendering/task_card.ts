// Card for m3e:nodeType:task (docs/03_Spec/Task_Node.md 2, 5). Pure: PaintCommand[] from this node's input only.
// The common side supplies Σ values, reference names, and the clock, and draws the mark at the right end
// and the field boxes.

import { labelWidth, wrapText } from "./paint_factory";
import { registerNodePainter, type NodePaintInput } from "./node_draw_registry";
import { ellipsize, fieldToggleSpace } from "./node_fields";
import {
  SMALL, TaskPen, dueInk, middle, pillSize, taskFacts, taskInks, taskRegion, taskUnit, type Box, type TaskField,
} from "./task_paint";
import {
  TASK_ATTR, TASK_EXTENSION, dueFromLocalDate, isTaskStatus, parseAssignee, serializeAssignee,
} from "../shared/task_node";

/** Sizes in units of the title text. */
const PAD_X = 0.6;
const PAD_Y = 0.45;
const TITLE_LINE = 1.4;
const TITLE_WIDTH = 26;
const TITLE_LINES = 2;
const ROW_LINE = 1.3;
const GAP = 0.8;
const CONDITION_WIDTH = 14;

interface Word { text: string; ink: "text" | "faint" | "due" | "waiting"; weight?: number }

/** Everything about the card that does not depend on colours. Measure, field boxes, label box and draw all read it. */
function plan(input: NodePaintInput) {
  const u = taskUnit(input.fontSize);
  const small = u * SMALL;
  const facts = taskFacts(input, input.now);
  const open = input.surface === "tree" && input.fieldsOpen === true;
  const pill = pillSize(small);
  const left = u * PAD_X;
  const titleX = open ? left : left + pill.w + u * 0.5;
  const lines = wrapText(input.text.trim(), u * TITLE_WIDTH, u, TITLE_LINES);
  const titleW = Math.max(u * 4, ...lines.map((line) => labelWidth(line, u)));
  const progressW = facts.progress && !open ? u * GAP + labelWidth(facts.progress, small) : 0;
  const end = input.surface === "tree" ? fieldToggleSpace(input.fontSize) : left;
  const top = u * PAD_Y;
  const rowY = top + lines.length * u * TITLE_LINE;

  // The second row, left to right. Its order is the order of the columns in the list.
  const cells: Array<{ field?: TaskField; words: Word[]; x: number; w: number }> = [];
  let x = left;
  const cell = (field: TaskField | undefined, words: Word[]): void => {
    const w = words.reduce((sum, word) => sum + labelWidth(word.text, small, word.weight), 0) + (words.length - 1) * small * 0.4;
    cells.push({ field, words, x, w });
    x += w + u * GAP;
  };
  const { due } = facts;
  if (!open) {
    cell("due", due
      ? [{ text: due.date, ink: "due", weight: due.tone === "late" ? 600 : 450 }, ...(due.distance ? [{ text: due.distance, ink: "due" as const }] : [])]
      : [{ text: "期限なし", ink: "faint" }]);
    cell("priority", facts.priority ? [{ text: "重要度", ink: "faint" }, { text: facts.priority, ink: "text", weight: 600 }] : [{ text: "重要度なし", ink: "faint" }]);
    cell("assignee", [facts.names ? { text: ellipsize(facts.names, small, u * CONDITION_WIDTH), ink: "text" } : { text: "担当なし", ink: "faint" }]);
    if (facts.doneCondition) {
      cell("doneCondition", [{ text: "完了条件", ink: "faint" }, { text: ellipsize(facts.doneCondition, small, u * CONDITION_WIDTH), ink: "text" }]);
    }
    if (facts.waiting >= 1) cell(undefined, [{ text: `待ち ${facts.waiting}件`, ink: "waiting", weight: 600 }]);
  }
  const w = Math.max(titleX + titleW + progressW + end + u * 0.3, x - u * GAP + Math.max(left, end));
  const boxes: Partial<Record<TaskField, Box>> = open ? {} : { status: { x: left, y: top + (u * TITLE_LINE - pill.h) / 2, ...pill } };
  for (const { field, x: at, w: width } of cells) {
    if (field) boxes[field] = { x: at - u * 0.2, y: rowY, w: width + u * 0.4, h: u * ROW_LINE };
  }
  return {
    u, small, facts, open, lines, titleX, titleW, end, top, rowY, cells, boxes,
    w: Math.ceil(w), h: Math.ceil(rowY + (open ? 0 : u * ROW_LINE) + u * PAD_Y),
  };
}

registerNodePainter({
  key: TASK_EXTENSION,
  attributes: Object.values(TASK_ATTR),
  layout: "own",
  fieldContext: true,
  references: [TASK_ATTR.assignee],
  measure(input) {
    const { w, h } = plan(input);
    return { w, h };
  },
  labelBox(input) {
    const { u, titleX, titleW, top } = plan(input);
    // A title that is being written may need the width it does not have yet.
    return { x: titleX, y: top, w: Math.max(titleW, u * TITLE_WIDTH), fontSize: u, lineHeight: u * TITLE_LINE, align: "left" };
  },
  fields(input) {
    const { facts, boxes, small } = plan(input);
    return (Object.keys(TASK_ATTR) as TaskField[]).map((field) => taskRegion(field, input, facts, boxes[field], small));
  },
  writeField(key, control, current) {
    const text = control.trim();
    if (key === TASK_ATTR.status) return isTaskStatus(control) ? control : isTaskStatus(current) ? current : "open";
    if (key === TASK_ATTR.assignee) return serializeAssignee(parseAssignee(control)) ?? null;
    if (!text) return null;
    if (key === TASK_ATTR.due) return dueFromLocalDate(control) ?? current ?? null;
    if (key === TASK_ATTR.priority) return /^-?\d+$/.test(text) ? String(Number(text)) : current ?? null;
    return key === TASK_ATTR.doneCondition ? text : current ?? null;
  },
  draw(input) {
    const { u, small, facts, lines, titleX, top, rowY, cells, boxes, end } = plan(input);
    const inks = taskInks(input.theme);
    const pen = new TaskPen(input.theme);
    const thin = u / 16;
    const w = input.width, h = input.height;
    pen.rect({ x: thin / 2, y: thin / 2, w: w - thin, h: h - thin }, u * 0.45, input.attributes["m3e:bg"] || inks.card,
      input.selected ? inks.accent : input.attributes["m3e:border"] || inks.line, input.selected ? thin * 1.8 : thin);
    if (boxes.status) pen.pill(boxes.status, facts, inks, small);
    lines.forEach((line, index) => {
      pen.label(line, titleX, middle({ y: top + index * u * TITLE_LINE, h: u * TITLE_LINE }, u), u, facts.over ? inks.faint : input.attributes["m3e:color"] || inks.title);
    });
    if (facts.progress && boxes.status) {
      pen.text(facts.progress, w - end - labelWidth(facts.progress, small) - u * 0.2, middle({ y: top, h: u * TITLE_LINE }, small), small, inks.faint);
    }
    const ink = { text: facts.over ? inks.faint : inks.text, faint: inks.faint, due: dueInk(facts.due, inks), waiting: inks.pill.waiting[1] };
    for (const { words, x } of cells) {
      let at = x;
      for (const word of words) at += pen.text(word.text, at, middle({ y: rowY, h: u * ROW_LINE }, small), small, ink[word.ink], word.weight) + small * 0.4;
    }
    return pen.commands;
  },
});
