import type { ForceGraph, ForceNode } from "./force_seam_interface";
import type { LayoutNodeMetric, LayoutResult, LayoutSpace, VisibleLayoutGraph } from "./layout_port";
import { createOtForce } from "./ot_force";

export interface RadialInput {
  graph: ForceGraph;
  depths: Record<string, number>;
  metrics: Record<string, LayoutNodeMetric>;
  length: number;
}

/** Seed each branch around its parent. Only the root stays pinned during relaxation. */
export function prepareRadialLayout(graph: VisibleLayoutGraph, metrics: RadialInput["metrics"], root: string, space: LayoutSpace = "normal"): RadialInput {
  const nodes: ForceNode[] = [];
  const depths: Record<string, number> = {};
  const length = space === "tight" ? 130 : space === "loose" ? 250 : 180;
  function visit(id: string, parentId: string | undefined, x: number, y: number, angle: number, depth: number): void {
    const metric = metrics[id];
    if (!metric || Object.prototype.hasOwnProperty.call(depths, id)) return;
    depths[id] = depth;
    nodes.push({ id, parentId, label: id, x, y, w: metric.w, h: metric.h, pinned: id === root });
    const children = graph.childrenOf(id).filter(child => metrics[child]);
    const arc = id === root ? 2 * Math.PI : Math.PI;
    children.forEach((child, index) => {
      const heading = angle + ((index + 0.5) / children.length - 0.5) * arc;
      const stride = Math.max(length, (metric.w + metrics[child].w) / 2 + 24);
      visit(child, id, x + stride * Math.cos(heading), y + stride * Math.sin(heading), heading, depth + 1);
    });
  }
  visit(root, undefined, 0, 0, 0, 0);
  const links = graph.graphLinks.filter(link => depths[link.sourceNodeId] !== undefined && depths[link.targetNodeId] !== undefined)
    .map(link => ({ id: link.id, source: link.sourceNodeId, target: link.targetNodeId }));
  return { graph: { nodes, links }, metrics, depths, length };
}

export function radialPositions(input: RadialInput, nodes: ForceNode[]): LayoutResult {
  const pos: LayoutResult["pos"] = {};
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  for (const n of nodes) {
    left = Math.min(left, n.x - n.w / 2);
    top = Math.min(top, n.y - n.h / 2);
    right = Math.max(right, n.x + n.w / 2);
    bottom = Math.max(bottom, n.y + n.h / 2);
  }
  const padding = 64;
  for (const n of nodes) {
    pos[n.id] = { ...input.metrics[n.id], depth: input.depths[n.id], x: n.x - n.w / 2 - left + padding, y: n.y - top + padding };
  }
  return { pos, order: nodes.map(n => n.id), totalWidth: Math.max(0, right - left) + padding * 2, totalHeight: Math.max(0, bottom - top) + padding * 2 };
}

export function settleRadialLayout(input: RadialInput): LayoutResult {
  const force = createOtForce(input.graph, "Radial");
  force.setParameters({ length: input.length });
  let frame = force.snapshot();
  while (frame.status === "running") frame = force.step();
  return radialPositions(input, frame.nodes);
}
