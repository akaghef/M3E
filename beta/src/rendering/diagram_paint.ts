import type { DirectNode } from "./direct_types";
import { circlePath, imageCommand, paintStyle, pathCommand, roundRectPath, textCommand } from "./paint_factory";
import type { PaintCommand } from "./webgl_scene_tiles";

export function mermaidSource(body: string): string | undefined {
  return body.includes("mermaid") ? /(?:^|\n)\s*```mermaid\s*\n([\s\S]*?)\n\s*```/i.exec(body)?.[1]?.trim() : undefined;
}

export function overviewBand(zoom: number, was = false): boolean {
  return zoom < (was ? 0.33 : 0.25);
}

// The same hit boxes and edge endpoints survive a change of detail.
export function diagramPaint(node: DirectNode): PaintCommand[] | undefined {
  const {
    theme,
    visual: { w, h },
  } = node;
  if (
    node.overview &&
    !node.selected &&
    !node.primary &&
    !node.isRoot &&
    !node.navigationTarget &&
    !node.neighbour &&
    !node.agent &&
    !node.collapsedCount &&
    !node.relationEndpoint &&
    !node.table
  ) {
    const r = Math.max(5, Math.min(13, h / 2)),
      cx = node.surface === "scatter" ? r : w / 2;
    return [
      pathCommand(circlePath(cx, h / 2, r), paintStyle({ fill: theme.inkSoft }), {
        x: cx - r,
        y: h / 2 - r,
        width: r * 2,
        height: r * 2,
      }),
    ];
  }
  if (node.diagram && !node.overview) {
    const frame = pathCommand(
      roundRectPath(0, 0, w, h, 10),
      paintStyle({
        fill: theme.surface,
        stroke: node.selected ? theme.accent : theme.nodeLine,
        width: node.selected ? 3 : 1,
      }),
      { x: 0, y: 0, width: w, height: h },
    );
    return [
      frame,
      textCommand(Array.from(node.text).slice(0, 16).join(""), 10, 19, 13, paintStyle({ fill: theme.ink })),
      { ...imageCommand(node.diagram, 6, 25, w - 12, h - 31, "rect"), fit: "contain" },
    ];
  }
}
