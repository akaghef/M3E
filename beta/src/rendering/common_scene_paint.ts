import type { PaintCommand } from "./webgl_scene_tiles";
import { fontCss, paintStyle, pathCommand, roundRectPath, textCommand } from "./paint_factory";
import type { DirectNode } from "./direct_types";
import { detailsIndicatorPaint, detailsIndicatorVisible } from "./details_indicator";

const ROOT_INDICATOR_PAD = 28;
const NODE_INDICATOR_PAD = 18;

export interface CollapseHit {
  nodeId: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

function owned(command: PaintCommand, nodeId: string): PaintCommand {
  return { ...command, nodeId, editorBody: command.editorBody ?? false };
}

/** Selection, collapse count, alias and lock marks, and the drop target. Node types do not draw these. */
export function commonNodePaint(node: DirectNode): { commands: PaintCommand[]; collapse: CollapseHit | null } {
  const commands: PaintCommand[] = [];
  const box = node.visual;
  const theme = node.theme;
  if (node.hasDetails && detailsIndicatorVisible(node.zoom ?? 1)) {
    commands.push(...detailsIndicatorPaint(box, theme).map((command) => owned(command, node.id)));
  }
  if (node.neighbour || node.navigationTarget) {
    const preview = node.navigationTarget;
    // The Disperse label begins 7 px beyond the circle. Include the outer half-stroke.
    const pad = node.hit.shape === "circle" ? 4 : 6;
    const lineWidth = preview ? 4 : 3;
    const x = box.x - pad, y = box.y - pad;
    const width = box.w + pad * 2, height = box.h + pad * 2;
    const path = roundRectPath(x, y, width, height, node.hit.shape === "circle" ? width / 2 : 12);
    commands.push(owned(pathCommand(path, paintStyle({
      stroke: preview ? theme.target : theme.accent,
      width: lineWidth, dash: preview ? [12, 8] : [],
    }), { x: x - lineWidth / 2, y: y - lineWidth / 2, width: width + lineWidth, height: height + lineWidth }), node.id));
  }
  if (node.dropTarget) {
    const path = roundRectPath(box.x - 6, box.y - 6, box.w + 12, box.h + 12, 12);
    commands.push(owned(pathCommand(path, paintStyle({ fill: "none", stroke: theme.target, width: 4, dash: [10, 6] }), {
      x: box.x - 6, y: box.y - 6, width: box.w + 12, height: box.h + 12,
    }), node.id));
  }
  let collapse: CollapseHit | null = null;
  if (node.collapsedCount && node.collapsedCount > 0 && node.surface !== "scatter") {
    const label = String(Math.max(1, node.collapsedCount));
    const w = Math.max(26, label.length * 14 + 14);
    const h = 24;
    const indicatorX = box.x + box.w + (node.isRoot ? ROOT_INDICATOR_PAD : NODE_INDICATOR_PAD);
    const x = indicatorX - w / 2;
    const y = box.y + box.h / 2 - h / 2;
    collapse = { nodeId: node.id, x, y, w, h };
    commands.push(owned(pathCommand(roundRectPath(x, y, w, h, 12), paintStyle({
      fill: theme.accentSoft, stroke: theme.accent, width: 2,
    }), { x, y, width: w, height: h }), node.id));
    commands.push(owned(textCommand(label, x + w / 2 - labelWidthOf(label), y + 17, 16, paintStyle({ fill: theme.accentInk }), {
      font: fontCss(16, 700, false, theme.fontFamily),
    }), node.id));
  }
  if (node.alias !== "none") {
    const word = node.alias;
    const color = word === "write" ? theme.states.done.ink : word === "broken" ? theme.danger : theme.states.normal.ink;
    const scatter = node.surface === "scatter";
    commands.push(owned(textCommand(
      word,
      box.x + box.w + (scatter ? 8 : 18),
      scatter ? box.y + 4 : box.y + box.h / 2 + 6,
      scatter ? 12 : 18,
      paintStyle({ fill: color }),
      { font: fontCss(scatter ? 12 : 18, 700, false, theme.fontFamily) },
    ), node.id));
  }
  if (node.lock !== "none") {
    const color = node.lock === "self" ? theme.accent : theme.danger;
    commands.push(owned(textCommand("lock", box.x + box.w - 28, box.y + 12, 11, paintStyle({ fill: color }), {
      font: fontCss(11, 700, false, theme.fontFamily),
    }), node.id));
  }
  return { commands, collapse };
}

function labelWidthOf(label: string): number {
  return label.length * 4;
}
