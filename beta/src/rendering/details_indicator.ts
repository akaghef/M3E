import { circlePath, paintStyle, pathCommand } from "./paint_factory";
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
  }), { x: x - 1, y: y - 1, width: 18, height: 18 }, { editorBody: false })];
}

/** SVG scenes and Lane headings use exactly the same mark as direct paint. */
export function detailsIndicatorSvg(box: { x: number; y: number; w: number; h: number }): string {
  return `<g class="node-details-indicator" pointer-events="none" aria-hidden="true">${paintSvg(detailsIndicatorPaint(box, {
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
