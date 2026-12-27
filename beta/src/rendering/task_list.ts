// The list for m3e:nodeType:taskList (docs/03_Spec/Task_Node.md 4): the tasks below this node in one order.
// `rows` picks and orders them. The common side turns them into finished rows, and draw reads only those.

import { labelWidth } from "./paint_factory";
import { registerNodePainter, type NodePaintInput, type PaintPart, type PaintRow, type RowSource } from "./node_draw_registry";
import { ellipsize, type RowFieldRegion } from "./node_fields";
import {
  SMALL, TaskPen, dueInk, middle, pillSize, taskFacts, taskRegion, taskUnit, type Box, type TaskFacts, type TaskField,
} from "./task_paint";
import { TASK_ATTR, TASK_FIELD_LABEL, isTaskOverdue } from "../shared/task_node";
import {
  TASK_LIST_EXTENSION, TASK_LIST_ORDER_ATTR, TASK_ORDERS, TASK_ORDER_LABEL, isTaskOrder, isTaskOver, orderTasks, taskListOrder, tasksBelow,
  type TaskOrder,
} from "../shared/task_order";

/** Rows beyond this wait behind 「ほか n 件」. */
export const TASK_LIST_ROWS = 40;
/** Names of the page-only switches (Task_Node.md 4.3). */
const VIEW = { order: "order", over: "over", all: "all" } as const;

/** Sizes in units of a row's title text. */
const PAD = 0.9;
const COLUMN_GAP = 1;
const HEADING = 2.7;
const COLUMN_HEAD = 1.6;
const ROW = 1.95;
const FOOT = 1.7;
const TITLE_MIN = 12;
const TITLE_MAX = 28;
const NAMES_MAX = 9;
const PLACE_MAX = 18;
const NONE = "—";
/** A task right under the list has nothing between them. */
const DIRECT = "直下";

function orderOf(input: Pick<NodePaintInput, "attributes" | "view">): TaskOrder {
  const shown = input.view?.[VIEW.order];
  return isTaskOrder(shown) ? shown : taskListOrder(input.attributes);
}

function gather(source: RowSource) {
  const node = source.state.nodes[source.nodeId];
  const order = orderOf({ attributes: node?.attributes ?? {}, view: source.view });
  const { tasks, closedScopes } = tasksBelow(source.state, source.nodeId, { unloaded: source.unloaded });
  const ordered = orderTasks(tasks, order);
  const open = ordered.filter((task) => !isTaskOver(task.rank.status));
  const wanted = source.view[VIEW.over] ? ordered : open;
  const rows = source.view[VIEW.all] ? wanted : wanted.slice(0, TASK_LIST_ROWS);
  return {
    rows: rows.map(({ node: { id }, path }) => ({ nodeId: id, path })),
    counts: {
      open: open.length,
      over: ordered.length - open.length,
      late: open.filter((task) => isTaskOverdue(task.node.attributes?.[TASK_ATTR.due], task.rank.status, source.now)).length,
      hidden: wanted.length - rows.length,
      scopes: closedScopes,
    },
  };
}

/** The names on the way, whole when they fit. Otherwise the first and the last stay longest. */
function placeText(place: readonly string[], size: number, room: number): string {
  const whole = place.join(" › ");
  if (!place.length || labelWidth(whole, size) <= room || place.length === 1) return ellipsize(whole, size, room);
  const middleGone = place.length > 2 ? ` › … › ` : ` › `;
  const first = ellipsize(place[0]!, size, room * 0.4);
  return `${first}${middleGone}${ellipsize(place[place.length - 1]!, size, room - labelWidth(`${first}${middleGone}`, size))}`;
}

interface Line { row: PaintRow; facts: TaskFacts; title: string; place: string; y: number }
/** A word that can be pressed. `active` belongs to the order switch, `less` to a foot line that takes rows away. */
interface Press { text: string; box: Box; act: PaintPart["act"]; active?: boolean; less?: boolean }

/** Positions and cut texts. Measure, hit boxes and draw all read this, so they cannot disagree. */
function plan(input: NodePaintInput) {
  const u = taskUnit(input.fontSize);
  const small = u * SMALL;
  const headSize = u * 0.76;
  const order = orderOf(input);
  const rows = input.rows?.rows ?? [];
  const counts = input.rows?.counts ?? {};
  const facts = rows.map((row) => taskFacts(row, input.now));
  const widest = (texts: readonly string[], size: number, weight = 450, least = 0): number =>
    Math.max(least, ...texts.map((text) => labelWidth(text, size, weight)));
  const headWidth = (field: TaskField) => labelWidth(TASK_FIELD_LABEL[field], headSize, 700);

  const pill = pillSize(small);
  const dateW = widest(facts.map(({ due }) => due?.date ?? ""), small, 600);
  const awayW = widest(facts.map(({ due }) => due?.distance ?? ""), small, 600);
  const titles = rows.map((row) => row.text.replace(/\s+/g, " ").trim());
  const places = rows.map((row) => row.place.map((name) => name.replace(/\s+/g, " ").trim()));
  const progressW = (fact: TaskFacts) => fact.progress ? u * 0.7 + labelWidth(fact.progress, small) : 0;
  const widths = {
    due: Math.max(headWidth("due"), dateW + (awayW ? u * 0.5 + awayW : 0)),
    priority: widest(facts.map((fact) => fact.priority), small, 600, headWidth("priority")),
    status: pill.w,
    title: Math.min(u * TITLE_MAX, widest(titles, u, 450, u * TITLE_MIN) + Math.max(0, ...facts.map(progressW))),
    assignee: Math.min(u * NAMES_MAX, widest(facts.map((fact) => fact.names), small, 450, headWidth("assignee"))),
    place: Math.min(u * PLACE_MAX, widest(places.map((place) => place.join(" › ") || DIRECT), small, 450, u * 3)),
  };

  // The heading: title, counts, then the order at the right end. Where nothing can be pressed the order is a word.
  const segmentH = u * 1.75;
  const segments = TASK_ORDERS.map((name) => labelWidth(TASK_ORDER_LABEL[name], small, 600) + u * 1.2);
  const switchW = input.picture ? labelWidth(TASK_ORDER_LABEL[order], small, 600) : segments.reduce((sum, w) => sum + w, 0);
  const countTexts = [`未完了 ${counts.open ?? 0}`, ...(counts.late ? [`期限切れ ${counts.late}`] : [])];
  const countsW = countTexts.reduce((sum, text) => sum + labelWidth(text, small, 600) + u * 0.9, 0);
  const pad = u * PAD;
  const columnsW = Object.values(widths).reduce((sum, w) => sum + w, 0) + 5 * u * COLUMN_GAP + pad * 2;
  const titleFont = input.fontSize >= u ? input.fontSize : u;
  const ownTitle = input.text.replace(/\s+/g, " ").trim();
  const headingW = pad * 2 + Math.min(labelWidth(ownTitle, titleFont, 600), u * TITLE_MAX) + u * 0.9 + countsW + u + switchW;
  const w = Math.ceil(Math.max(columnsW, headingW));
  widths.title += w - columnsW;

  let x = pad;
  const column = (width: number): { x: number; w: number } => {
    const at = { x, w: width };
    x += width + u * COLUMN_GAP;
    return at;
  };
  const columns = {
    due: column(widths.due), priority: column(widths.priority), status: column(widths.status),
    title: column(widths.title), assignee: column(widths.assignee), place: column(widths.place),
  };

  const presses: Press[] = [];
  let segmentX = w - pad - switchW;
  if (!input.picture) TASK_ORDERS.forEach((name, index) => {
    presses.push({
      text: TASK_ORDER_LABEL[name], active: name === order,
      box: { x: segmentX, y: (u * HEADING - segmentH) / 2, w: segments[index]!, h: segmentH },
      // A page that may not write still switches the order for itself.
      act: input.readOnly ? { kind: "view", name: VIEW.order, value: name } : { kind: "set", key: TASK_LIST_ORDER_ATTR, value: name },
    });
    segmentX += segments[index]!;
  });

  const rowsY = u * (HEADING + COLUMN_HEAD);
  const lines: Line[] = rows.map((row, index) => ({
    row, facts: facts[index]!, y: rowsY + index * u * ROW,
    title: ellipsize(titles[index]!, u, widths.title - progressW(facts[index]!)),
    place: places[index]!.length ? placeText(places[index]!, small, widths.place) : DIRECT,
  }));

  let y = rowsY + rows.length * u * ROW;
  const notes: Array<{ text: string; y: number }> = [];
  if (!rows.length) {
    notes.push({ text: counts.over ? "終わっていないタスクはありません" : "この下にタスクはありません", y });
    y += u * ROW;
  }
  const foot = (what: string, verb: string, name: string, less: boolean): void => {
    if (input.picture) notes.push({ text: what, y });
    else {
      const text = `${what}${verb}`;
      presses.push({
        text, less, box: { x: pad, y, w: labelWidth(text, small, 600) + u * 1.3, h: u * FOOT },
        act: { kind: "view", name, value: less ? "" : "1" },
      });
    }
    y += u * FOOT;
  };
  y += u * 0.15;
  if (counts.hidden) foot(`ほか ${counts.hidden} 件`, "を出す", VIEW.all, false);
  else if (rows.length > TASK_LIST_ROWS && !input.picture) foot(`${TASK_LIST_ROWS} 件`, "までにする", VIEW.all, true);
  if (counts.over) {
    const shown = Boolean(input.view?.[VIEW.over]);
    foot(`完了・取りやめ ${counts.over} 件`, shown ? "を隠す" : "を出す", VIEW.over, shown);
  }
  if (counts.scopes) {
    notes.push({ text: `途中の scope ${counts.scopes} 個の中のタスクは入っていません`, y });
    y += u * FOOT;
  }
  return {
    u, small, headSize, order, columns, lines, notes, presses, countTexts, dateW, pill, rowsY, titleFont, ownTitle,
    titleRoom: w - pad * 2 - u * 0.9 - countsW - u - switchW, w, h: Math.ceil(y + u * 0.35),
  };
}

type Plan = ReturnType<typeof plan>;

/** Where a field of a row is drawn, a little larger than its text. */
function cellBox({ u, columns }: Plan, field: "due" | "priority" | "status" | "assignee", y: number): Box {
  return { x: columns[field].x - u * 0.3, y: y + u * 0.15, w: columns[field].w + u * 0.6, h: u * (ROW - 0.3) };
}

registerNodePainter({
  key: TASK_LIST_EXTENSION,
  attributes: [TASK_LIST_ORDER_ATTR],
  layout: "own",
  fieldContext: true,
  rows: gather,
  measure(input) {
    const { w, h } = plan(input);
    return { w, h };
  },
  labelBox(input) {
    const { u, titleFont, titleRoom } = plan(input);
    const lineHeight = titleFont * 1.3;
    return { x: u * PAD, y: (u * HEADING - lineHeight) / 2, w: titleRoom, fontSize: titleFont, lineHeight, align: "left", weight: 600 };
  },
  writeField(key, control, current) {
    return key === TASK_LIST_ORDER_ATTR && isTaskOrder(control) ? control : current ?? null;
  },
  rowFields(input) {
    const planned = plan(input);
    return planned.lines.flatMap(({ row, facts, y }): RowFieldRegion[] => (["due", "priority", "status", "assignee"] as const)
      .map((field) => ({ ...taskRegion(field, row, facts, cellBox(planned, field, y), planned.small), nodeId: row.nodeId })));
  },
  parts(input) {
    const { u, small, columns, lines, presses, w } = plan(input);
    return [
      ...lines.map(({ row, y }): PaintPart => ({
        x: 0, y, w, h: u * ROW,
        act: { kind: "select", nodeId: row.nodeId, label: { x: columns.title.x, y, w: columns.title.w, fontSize: u, lineHeight: u * ROW } },
      })),
      ...lines.map(({ row, place, y }): PaintPart => ({
        x: columns.place.x - u * 0.3, y, w: labelWidth(place, small) + u * 1.4, h: u * ROW, act: { kind: "reveal", nodeId: row.nodeId },
      })),
      ...presses.map(({ box, act }): PaintPart => ({ ...box, act })),
    ];
  },
  draw(input) {
    const planned = plan(input);
    const { u, small, headSize, order, columns, lines, notes, presses, countTexts, dateW, rowsY, titleFont, ownTitle, titleRoom, w } = planned;
    const { theme } = input;
    const pen = new TaskPen(theme);
    const thin = u / 16;
    const pad = u * PAD;
    const h = input.height;
    pen.rect({ x: thin / 2, y: thin / 2, w: input.width - thin, h: h - thin }, u * 0.45, input.attributes["m3e:bg"] || theme.node,
      input.selected ? theme.accent : input.attributes["m3e:border"] || theme.rule, input.selected ? thin * 1.8 : thin);

    const heading = { y: 0, h: u * HEADING };
    const title = ellipsize(ownTitle, titleFont, titleRoom);
    let x = pad + pen.label(title, pad, middle(heading, titleFont), titleFont, input.attributes["m3e:color"] || theme.ink, 600) + u * 0.9;
    countTexts.forEach((text, index) => { x += pen.text(text, x, middle(heading, small), small, index ? theme.states.error.ink : theme.inkSoft, 600) + u * 0.9; });

    const head = { x: 0, y: u * HEADING, w, h: u * COLUMN_HEAD };
    pen.rect({ ...head, x: thin, w: w - thin * 2 }, 0, theme.tint);
    const headText = (text: string, at: number, sorted: boolean) =>
      pen.text(text, at, middle(head, headSize), headSize, sorted ? theme.ink : theme.muted, sorted ? 700 : 450);
    headText(TASK_FIELD_LABEL.due, columns.due.x, order === "due");
    headText(TASK_FIELD_LABEL.priority, columns.priority.x, order === "priority");
    headText(TASK_FIELD_LABEL.status, columns.status.x, false);
    headText("題", columns.title.x, false);
    headText(TASK_FIELD_LABEL.assignee, columns.assignee.x, false);
    headText("場所", columns.place.x, false);

    lines.forEach(({ row, facts, title: rowTitle, place, y }, index) => {
      const box = { x: thin, y, w: w - thin * 2, h: u * ROW };
      pen.opacity = 1;
      if (row.selected) {
        pen.rect(box, 0, theme.accentSoft);
        pen.rect({ ...box, w: u * 0.22 }, 0, theme.accent);
      }
      if (index) pen.path(`M ${pad} ${y} H ${w - pad}`, { x: pad, y, w: w - pad * 2, h: 1 }, "none", theme.rule, thin);
      pen.opacity = row.dimmed ? 0.18 : 1;
      const small_ = middle(box, small);
      const { due } = facts;
      if (due) {
        const weight = due.tone === "late" ? 600 : 450;
        pen.text(due.date, columns.due.x + dateW - labelWidth(due.date, small, weight), small_, small, dueInk(due, theme), weight);
        pen.text(due.distance, columns.due.x + dateW + u * 0.5, small_, small, dueInk(due, theme), weight);
      } else pen.text(NONE, columns.due.x, small_, small, theme.muted);
      const strong = facts.priority === "最高" || facts.priority === "高";
      pen.text(facts.priority || NONE, columns.priority.x, small_, small, facts.over || !facts.priority ? theme.muted : theme.inkSoft, strong && !facts.over ? 700 : 450);
      pen.pill({ x: columns.status.x, y: y + (u * ROW - planned.pill.h) / 2, ...planned.pill }, facts, small);
      const used = pen.text(rowTitle, columns.title.x, middle(box, u), u, facts.over ? theme.muted : theme.ink);
      if (facts.progress) pen.text(facts.progress, columns.title.x + used + u * 0.7, small_, small, theme.muted);
      pen.text(facts.names ? ellipsize(facts.names, small, columns.assignee.w) : NONE, columns.assignee.x, small_, small, facts.names && !facts.over ? theme.inkSoft : theme.muted);
      pen.text(place, columns.place.x, small_, small, theme.muted);
    });
    pen.opacity = 1;

    const first = presses.find((press) => press.active !== undefined)?.box;
    if (first) pen.rect({ ...first, w: w - pad - first.x }, u * 0.4, theme.tint, theme.rule, thin);
    else pen.text(TASK_ORDER_LABEL[order], w - pad - labelWidth(TASK_ORDER_LABEL[order], small, 600), middle(heading, small), small, theme.inkSoft, 600);
    for (const { text, box, active, less } of presses) {
      if (active) pen.rect(box, u * 0.4, theme.accentSoft, theme.accent, thin);
      if (active !== undefined) {
        pen.text(text, box.x + (box.w - labelWidth(text, small, 600)) / 2, middle(box, small), small, active ? theme.accentInk : theme.inkSoft, 600);
        continue;
      }
      const end = box.x + pen.text(text, box.x, middle(box, small), small, theme.inkSoft, 600) + u * 0.4;
      const [from, to] = less ? [0.12, -0.12] : [-0.12, 0.12];
      const cy = box.y + box.h / 2;
      pen.path(`M ${end} ${cy + from * u} L ${end + u * 0.25} ${cy + to * u} L ${end + u * 0.5} ${cy + from * u}`,
        { x: end, y: cy - u * 0.2, w: u * 0.5, h: u * 0.4 }, "none", theme.inkSoft, thin * 1.6);
    }
    for (const { text, y } of notes) pen.text(text, pad, middle({ y, h: u * (y === rowsY ? ROW : FOOT) }, small), small, theme.muted);
    return pen.commands;
  },
});
