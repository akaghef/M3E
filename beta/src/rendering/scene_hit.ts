import { edgeLabelBox, edgeLabelVerticalRange, detailsIndicatorVisible } from "./details_indicator";
import type { DirectEdge, DirectNode, DirectPart } from "./direct_types";
import type { CollapseHit } from "./common_scene_paint";
import { samplePath } from "./paint_factory";

/** Something a painter put in a node's box: the field-form mark, a field, or a part. */
export type PaintedHit =
  | { kind: "toggle-fields"; nodeId: string }
  | { kind: "field"; nodeId: string; key: string; owner?: string }
  | { kind: "part"; part: DirectPart };

export type DirectHit =
  | { kind: "collapse"; nodeId: string }
  | { kind: "node"; nodeId: string }
  | { kind: "edge" | "graph-link"; edgeId: string };

export interface DirectFieldTarget {
  nodeId: string;
  key: string;
  /** The node whose box draws the field, when that is another node. */
  owner?: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface DirectToggleTarget {
  nodeId: string;
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface RowHit { nodeId: string; x: number; y: number; w: number; h: number }

function inRect(x: number, y: number, box: { x: number; y: number; w: number; h: number }): boolean {
  return x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h;
}

function inNode(x: number, y: number, node: DirectNode): boolean {
  if (node.hit.shape === "circle") {
    const cx = node.hit.x + node.hit.w / 2;
    const cy = node.hit.y + node.hit.h / 2;
    const radius = Math.max(node.hit.w, node.hit.h) / 2;
    return Math.hypot(x - cx, y - cy) <= radius;
  }
  return inRect(x, y, node.hit);
}

function distanceToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSquared));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** The mark, then a field, then the front-most part that holds the point. */
export function hitTestPainted(
  point: { x: number; y: number },
  toggles: readonly DirectToggleTarget[],
  fields: readonly DirectFieldTarget[],
  parts: readonly DirectPart[],
): PaintedHit | null {
  const last = <T extends { x: number; y: number; w: number; h: number }>(boxes: readonly T[]): T | undefined => {
    for (let index = boxes.length - 1; index >= 0; index -= 1) if (inRect(point.x, point.y, boxes[index]!)) return boxes[index]!;
    return undefined;
  };
  const toggle = last(toggles);
  if (toggle) return { kind: "toggle-fields", nodeId: toggle.nodeId };
  const field = last(fields);
  if (field) return { kind: "field", nodeId: field.nodeId, key: field.key, ...(field.owner ? { owner: field.owner } : {}) };
  const part = last(parts);
  return part ? { kind: "part", part } : null;
}

/** Collapse badges first, then table rows, then the front-most node, then the nearest edge. Geometry only; no DOM. */
export function hitTestDirect(
  nodes: readonly DirectNode[],
  edges: readonly DirectEdge[],
  collapseHits: readonly CollapseHit[],
  point: { x: number; y: number },
  tolerance = 8,
  rowHits: readonly RowHit[] = [],
): DirectHit | null {
  for (let index = collapseHits.length - 1; index >= 0; index -= 1) {
    const hit = collapseHits[index]!;
    if (inRect(point.x, point.y, hit)) return { kind: "collapse", nodeId: hit.nodeId };
  }
  for (let index = rowHits.length - 1; index >= 0; index -= 1) {
    const hit = rowHits[index]!;
    if (inRect(point.x, point.y, hit)) return { kind: "node", nodeId: hit.nodeId };
  }
  for (let index = nodes.length - 1; index >= 0; index -= 1) {
    if (inNode(point.x, point.y, nodes[index]!)) return { kind: "node", nodeId: nodes[index]!.id };
  }
  for (let index = nodes.length - 1; index >= 0; index--) {
    const node = nodes[index]!;
    if (node.hasDetails && detailsIndicatorVisible(node.zoom ?? 1) && inRect(point.x, point.y, { x: node.visual.x - 34, y: node.visual.y - 4, w: 16, h: 16 })) return { kind: "node", nodeId: node.id };
  }
  // Labels are part of the edge hit area. Nodes above have priority over both label and shaft.
  for (let index = edges.length - 1; index >= 0; index--) {
    const edge = edges[index]!;
    const range = edge.kind === "graph-link" && edge.label && edge.labelX != null && edge.labelY != null
      ? edgeLabelVerticalRange({ labelY: edge.labelY, labelCaption: edge.labelCaption }) : null;
    const label = range && point.y >= range.y && point.y <= range.y + range.h ? edgeLabelBox(edge) : null;
    const mark = edge.hasDetails && detailsIndicatorVisible(edge.zoom ?? 1) ? edge.indicator : null;
    if (mark && inRect(point.x, point.y, { x: mark.x - 34, y: mark.y - 4, w: 16, h: 16 })) return { kind: edge.kind, edgeId: edge.id };
    if (label && inRect(point.x, point.y, label)) return { kind: edge.kind, edgeId: edge.id };
  }
  // The nearest edge wins. At equal distance the later one, which is painted on top.
  let best: DirectEdge | null = null;
  let bestDistance = Infinity;
  for (const edge of edges) {
    const points = samplePath(edge.d);
    if (!points) continue;
    const reach = Math.max(tolerance, edge.width * 0.5);
    for (let index = 1; index < points.length; index += 1) {
      const a = points[index - 1]!;
      const b = points[index]!;
      const distance = distanceToSegment(point.x, point.y, a.x, a.y, b.x, b.y);
      if (distance <= reach && distance <= bestDistance) {
        best = edge;
        bestDistance = distance;
      }
    }
  }
  return best ? { kind: best.kind, edgeId: best.id } : null;
}
