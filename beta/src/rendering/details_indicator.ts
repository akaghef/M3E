import { circlePath, paintStyle, pathCommand, pointOnPath, labelWidth } from "./paint_factory";
import type { PaintCommand } from "./webgl_scene_tiles";
import { paintSvg } from "./paint_svg";

export const DETAILS_INDICATOR_DIAMETER = 16;
/** Below five screen pixels the mark is no longer readable. */
export function detailsIndicatorVisible(zoom: number): boolean {
  return zoom * DETAILS_INDICATOR_DIAMETER >= 5;
}

/**
 * Upper-left margin: clear of the label, side-centre edge port and neighbouring rows.
 * The mark tells of text to read, so it takes a text role. The accent is only for what the user operates on.
 */
export function detailsIndicatorPaint(
  box: { x: number; y: number; w: number; h: number },
  colors: { inkSoft: string; halo: string },
): PaintCommand[] {
  const x = box.x - 34;
  const y = box.y - 4;
  return [pathCommand(circlePath(x + 8, y + 8, 8), paintStyle({
    fill: colors.inkSoft, stroke: colors.halo, width: 1.5,
  }), { x: x - 1, y: y - 1, width: 18, height: 18 }, { editorBody: false, detailsIndicator: true })];
}

/** SVG scenes and Lane headings use exactly the same mark as direct paint. */
export function detailsIndicatorSvg(box: { x: number; y: number; w: number; h: number }, owner?: { kind: "node" | "link"; id: string }): string {
  const id = owner?.id.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  const hit = owner ? `<rect class="details-indicator-hit" data-${owner.kind}-id="${id}" x="${box.x - 34}" y="${box.y - 4}" width="16" height="16" fill="none" pointer-events="all" />` : "";
  return hit + `<g class="node-details-indicator" pointer-events="none" aria-hidden="true">${paintSvg(detailsIndicatorPaint(box, {
    inkSoft: "var(--ink-soft)", halo: "var(--halo)",
  }))}</g>`;
}

/** Compare the painted request, not a DOM flag that can outlive a scene replacement. */
export function syncDetailsIndicatorNodes(nodes: Array<{ id: string; hasDetails?: boolean; zoom?: number }>, zoom: number): Set<string> {
  const changed = new Set<string>();
  for (const node of nodes) {
    if (!node.hasDetails) continue;
    if (detailsIndicatorVisible(node.zoom ?? 1) !== detailsIndicatorVisible(zoom)) changed.add(node.id);
    node.zoom = zoom;
  }
  return changed;
}

/** Vertical bounds do not depend on text measurement. */
export function edgeLabelVerticalRange(edge: { labelY: number; labelCaption?: string }) {
  const extra = edge.labelCaption ? 15 : 0;
  return { y: edge.labelY - 14 - extra, h: 19 + extra };
}

/** Label rectangle and mark use the same text measurement as direct edge paint. */
export function edgeLabelBox(edge: { label?: string; labelX?: number; labelY?: number; labelCaption?: string }) {
  if (!edge.label || edge.labelX == null || edge.labelY == null) return null;
  const caption = edge.labelCaption;
  const w = Math.max(48, Math.ceil(Math.max(labelWidth(edge.label, 12, caption ? 700 : undefined), caption ? labelWidth(caption, 10, 600) : 0)) + 18);
  const { y, h } = edgeLabelVerticalRange({ labelY: edge.labelY, labelCaption: caption });
  return { x: edge.labelX - w / 2, y, w, h };
}
export function edgeDetailsIndicatorBox(edge: { d: string; label?: string; labelX?: number; labelY?: number; labelCaption?: string }) {
  const label = edgeLabelBox(edge);
  const middle = pointOnPath(edge.d, 0.5);
  if (!label && !middle) return null;
  const x = label ? label.x - 14 : middle!.x;
  const y = label ? label.y + label.h / 2 : middle!.y - 16;
  // Adapt the shared node mark's anchor; this does not change edge or node layout.
  return { x: x + 26, y: y - 4, w: 0, h: 0 };
}
export function edgeDetailsIndicatorSvg(edge: { id?: string; d: string; label?: string; labelX?: number; labelY?: number; indicator?: EdgeIndicatorPlacement | null }): string {
  const box = edge.indicator;
  return box ? detailsIndicatorSvg(box, edge.id ? { kind: "link", id: edge.id } : undefined).replace('class="node-details-indicator"', 'class="node-details-indicator edge-details-indicator"') : "";
}

export interface IndicatorRect { x: number; y: number; w: number; h: number }
export interface EdgeIndicatorPlacement extends IndicatorRect { fraction?: number }
export interface IndicatorEdge { id: string; d: string; label?: string; labelX?: number; labelY?: number; labelCaption?: string; hasDetails?: boolean; indicator?: EdgeIndicatorPlacement | null }
export function indicatorRect(box: IndicatorRect): IndicatorRect { return { x: box.x - 34, y: box.y - 4, w: 16, h: 16 }; }

/** Pure placement shared by all views. Grid lookup bounds collision work to nearby obstacles. */
export function placeEdgeDetailsIndicators(edges: readonly IndicatorEdge[], obstacles: readonly IndicatorRect[]): Map<string, EdgeIndicatorPlacement | null> {
  const grid = new Map<string, IndicatorRect[]>(), cell = 64;
  const keys = (r: IndicatorRect, visit: (key: string) => void) => {
    for (let x = Math.floor(r.x / cell); x <= Math.floor((r.x + r.w) / cell); x++)
      for (let y = Math.floor(r.y / cell); y <= Math.floor((r.y + r.h) / cell); y++) visit(`${x},${y}`);
  };
  const add = (r: IndicatorRect) => keys(r, key => { const bucket = grid.get(key) ?? []; bucket.push(r); grid.set(key, bucket); });
  obstacles.forEach(add);
  for (const edge of edges) { const label = edgeLabelBox(edge); if (label) add(label); }
  const free = (r: IndicatorRect) => {
    let clear = true;
    keys(r, key => { if (clear) clear = !(grid.get(key) ?? []).some(b => r.x < b.x + b.w && r.x + r.w > b.x && r.y < b.y + b.h && r.y + r.h > b.y); });
    return clear;
  };
  const result = new Map<string, EdgeIndicatorPlacement | null>();
  for (const edge of edges) {
    if (!edge.hasDetails) continue;
    const preferred = edgeDetailsIndicatorBox(edge);
    let placement: EdgeIndicatorPlacement | null = preferred && free(indicatorRect(preferred)) ? preferred : null;
    for (let step = 0; !placement && step <= 16; step++) {
      const fraction = .5 + (step % 2 ? -1 : 1) * Math.ceil(step / 2) * .05;
      const p = pointOnPath(edge.d, fraction);
      if (!p) break;
      const candidate = { x: p.x + 26, y: p.y - 4, w: 0, h: 0, fraction };
      if (free(indicatorRect(candidate))) placement = candidate;
    }
    result.set(edge.id, placement);
    if (placement) add(indicatorRect(placement));
  }
  return result;
}
