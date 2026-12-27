import type { DirectEdge, DirectNode } from "./direct_types";
import type { CollapseHit } from "./common_scene_paint";
import { samplePath } from "./paint_factory";

export type DirectHit =
  | { kind: "collapse"; nodeId: string }
  | { kind: "toggle-fields"; nodeId: string }
  | { kind: "field"; nodeId: string; key: string }
  | { kind: "node"; nodeId: string }
  | { kind: "edge" | "graph-link"; edgeId: string };

export interface DirectFieldTarget {
  nodeId: string;
  key: string;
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

/** Collapse, the field-form mark, a field, table rows, the front-most node, then edges. Geometry only; no DOM. */
export function hitTestDirect(
  nodes: readonly DirectNode[],
  edges: readonly DirectEdge[],
  collapseHits: readonly CollapseHit[],
  point: { x: number; y: number },
  tolerance = 8,
  rowHits: readonly RowHit[] = [],
  fields: readonly DirectFieldTarget[] = [],
  toggles: readonly DirectToggleTarget[] = [],
): DirectHit | null {
  for (let index = collapseHits.length - 1; index >= 0; index -= 1) {
    const hit = collapseHits[index]!;
    if (inRect(point.x, point.y, hit)) return { kind: "collapse", nodeId: hit.nodeId };
  }
  for (let index = toggles.length - 1; index >= 0; index -= 1) {
    const hit = toggles[index]!;
    if (inRect(point.x, point.y, hit)) return { kind: "toggle-fields", nodeId: hit.nodeId };
  }
  for (let index = fields.length - 1; index >= 0; index -= 1) {
    const hit = fields[index]!;
    if (inRect(point.x, point.y, hit)) return { kind: "field", nodeId: hit.nodeId, key: hit.key };
  }
  for (let index = rowHits.length - 1; index >= 0; index -= 1) {
    const hit = rowHits[index]!;
    if (inRect(point.x, point.y, hit)) return { kind: "node", nodeId: hit.nodeId };
  }
  for (let index = nodes.length - 1; index >= 0; index -= 1) {
    if (inNode(point.x, point.y, nodes[index]!)) return { kind: "node", nodeId: nodes[index]!.id };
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
