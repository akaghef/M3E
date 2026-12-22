import type { PaintCommand } from "./webgl_scene_tiles";
import { fontCss, labelWidth, paintStyle, pathCommand, roundRectPath, textCommand } from "./paint_factory";
import type { NodePaintInput } from "./node_draw_registry";
import type { FolderPreviewChild } from "./paint_payloads";

function center(box: FolderPreviewChild): { x: number; y: number } {
  return { x: box.x + box.w / 2, y: box.y + box.h / 2 };
}

function sidePoint(box: FolderPreviewChild, toward: { x: number; y: number }): { x: number; y: number } {
  const from = center(box);
  const dx = toward.x - from.x;
  const dy = toward.y - from.y;
  if (Math.abs(dx) >= Math.abs(dy)) return { x: dx >= 0 ? box.x + box.w : box.x, y: from.y };
  return { x: from.x, y: dy >= 0 ? box.y + box.h : box.y };
}

/** Same cubic as the System preview router, evaluated from the two side points. */
function smooth(sx: number, sy: number, tx: number, ty: number): string {
  const dx = tx - sx;
  const dy = ty - sy;
  if (Math.abs(dx) >= Math.abs(dy)) {
    const dirX = dx >= 0 ? 1 : -1;
    const handle = Math.max(44, Math.min(260, Math.abs(dx) * 0.46 + Math.abs(dy) * 0.16));
    return `M ${sx} ${sy} C ${sx + dirX * handle} ${sy}, ${tx - dirX * handle} ${ty}, ${tx} ${ty}`;
  }
  const dirY = dy >= 0 ? 1 : -1;
  const handle = Math.max(44, Math.min(220, Math.abs(dy) * 0.46 + Math.abs(dx) * 0.16));
  return `M ${sx} ${sy} C ${sx} ${sy + dirY * handle}, ${tx} ${ty - dirY * handle}, ${tx} ${ty}`;
}

/** Folder children drawn inside the folder painter. The painter does not walk the map. */
export function folderPreviewCommands(input: NodePaintInput): PaintCommand[] {
  const preview = input.preview;
  if (!preview?.children.length) return [];
  const byId = new Map(preview.children.map((child) => [child.id, child]));
  const commands: PaintCommand[] = [];
  for (const link of preview.links) {
    const source = byId.get(link.source);
    const target = byId.get(link.target);
    if (!source || !target) continue;
    const from = sidePoint(source, center(target));
    const to = sidePoint(target, center(source));
    commands.push(pathCommand(smooth(from.x, from.y, to.x, to.y), paintStyle({
      fill: "none", stroke: "rgba(122,53,255,0.58)", width: 2, cap: "round",
    }), {
      x: Math.min(from.x, to.x) - 8,
      y: Math.min(from.y, to.y) - 8,
      width: Math.abs(to.x - from.x) + 16,
      height: Math.abs(to.y - from.y) + 16,
    }));
    if (link.label) {
      const x = (from.x + to.x) / 2;
      const y = (from.y + to.y) / 2 - 6;
      commands.push(textCommand(link.label, x - labelWidth(link.label, 10) / 2, y, 10, paintStyle({ fill: "#6f39ff" }), {
        font: fontCss(10, 700),
      }));
    }
  }
  for (const child of preview.children) {
    commands.push(pathCommand(roundRectPath(child.x, child.y, child.w, child.h, 8), paintStyle({
      fill: "rgba(255,255,255,0.92)",
      stroke: child.scope ? "rgba(154,107,31,0.9)" : "rgba(102,102,102,0.72)",
      width: 2,
      dash: child.scope ? [6, 4] : [],
    }), { x: child.x, y: child.y, width: child.w, height: child.h }));
    commands.push(textCommand(child.label, child.x + 10, child.y + child.h / 2 + 6, 18, paintStyle({ fill: "#2f2f2f" }), {
      font: fontCss(18, 600),
    }));
  }
  return commands;
}
