import type { ForceSnapshot } from "../shared/force_seam_interface";
import type { LayoutResult, LayoutNodePosition } from "../shared/layout_port";
import type { RenderSnapshot } from "../rendering/webgl_projection";
import { markerPose, type PaintCommand } from "../rendering/webgl_scene_tiles";

function connectionAnchor(node: LayoutNodePosition): { cx: number; cy: number; r: number } {
  if (node.connection) return node.connection;
  const r = Math.max(18, node.w / 2);
  return { cx: node.x + r, cy: node.y, r };
}

/** Circle boundary. A painter connection replaces the shared disc of radius max(18, w/2). */
export function disperseGuideEndpoints(source: LayoutNodePosition, target: LayoutNodePosition) {
  const a = connectionAnchor(source), b = connectionAnchor(target);
  const dx = b.cx - a.cx, dy = b.cy - a.cy, len = Math.max(1, Math.hypot(dx, dy));
  return { x1: a.cx + dx / len * a.r, y1: a.cy + dy / len * a.r,
    x2: b.cx - dx / len * b.r, y2: b.cy - dy / len * b.r, mx: (a.cx + b.cx) / 2, my: (a.cy + b.cy) / 2 };
}

function translate(c: PaintCommand, dx: number, dy: number): PaintCommand {
  if (!dx && !dy) return c;
  const [a,b,e,f,x,y] = c.matrix;
  return { ...c, matrix: [a,b,e,f,x+dx,y+dy], bounds: { ...c.bounds, x:c.bounds.x+dx, y:c.bounds.y+dy } };
}

/** Scatter GraphLinks and guides use the same circle endpoints as the SVG scene. */
export function dispersePositionFrame(previous: RenderSnapshot, layout: LayoutResult, force: ForceSnapshot) {
  if (!previous.paintScene || force.nodes.length !== previous.nodes.length) return null;
  const deltas = new Map(force.nodes.map(n => {
    const p = layout.pos[n.id];
    return [n.id, p ? { x: n.x - n.w / 2 - p.x, y: n.y - p.y } : null];
  }));
  if ([...deltas.values()].some(p => !p)) return null;
  const pos = { ...layout.pos };
  for (const n of force.nodes) {
    const placed = pos[n.id]!;
    const x = n.x - n.w / 2, y = n.y;
    const connection = placed.connection
      ? { cx: placed.connection.cx + (x - placed.x), cy: placed.connection.cy + (y - placed.y), r: placed.connection.r }
      : undefined;
    pos[n.id] = connection ? { ...placed, x, y, connection } : { ...placed, x, y };
  }
  const groupById = new Map(force.groups.map(g => [g.id, g]));
  const routes = new Map<string, ReturnType<typeof disperseGuideEndpoints>>();
  const oldRoutes = new Map<string, ReturnType<typeof disperseGuideEndpoints>>();
  const shafts = new Set<string>();
  for (const link of previous.graphLinks) {
    const { sourceNodeId: a, targetNodeId: b } = link;
    if (a === b || !pos[a] || !pos[b] || link.points.length !== 2) return null;
    const old = disperseGuideEndpoints(layout.pos[a], layout.pos[b]);
    const next = disperseGuideEndpoints(pos[a], pos[b]);
    // SVG omits marker slots for a path of zero length.
    if (Math.hypot(old.x2-old.x1, old.y2-old.y1) === 0 || Math.hypot(next.x2-next.x1, next.y2-next.y1) === 0) return null;
    oldRoutes.set(link.id, old);
    routes.set(link.id, next);
  }
  const previousGroups = new Map(layout.groups?.map(group => [group.id, group]));
  let supported = true;
  const commands = previous.paintScene.commands.map((c): PaintCommand => {
    if (c.scatterLinkId) {
      const route = routes.get(c.scatterLinkId), old = oldRoutes.get(c.scatterLinkId);
      if (!route || !old) { supported = false; return c; }
      if (c.kind === "path" && !c.marker && c.sourceNodeId) shafts.add(c.scatterLinkId);
      if (old.x1 === route.x1 && old.y1 === route.y1 && old.x2 === route.x2 && old.y2 === route.y2) return c;
      if (c.marker) {
        const start = c.marker.end === "start";
        return { ...c, ...markerPose(c.marker, start ? route.x1 : route.x2, start ? route.y1 : route.y2,
          Math.atan2(route.y2 - route.y1, route.x2 - route.x1)) };
      }
      if (c.detailsIndicator && c.indicatorFraction != null) {
        const t = c.indicatorFraction;
        return translate(c, (route.x1-old.x1)*(1-t)+(route.x2-old.x2)*t, (route.y1-old.y1)*(1-t)+(route.y2-old.y2)*t);
      }
      if (c.kind === "text" || (c.kind === "path" && !c.marker && !c.sourceNodeId)) return translate(c, route.mx - old.mx, route.my - old.my);
    }
    if (c.groupId) {
      const g = groupById.get(c.groupId); if (!g) { supported = false; return c; }
      const previousGroup = previousGroups.get(c.groupId);
      if (previousGroup && previousGroup.x === g.x && previousGroup.y === g.y && previousGroup.w === g.w && previousGroup.h === g.h) return c;
      const { x, y, w, h } = g, r = Math.min(12, w / 2, h / 2);
      return { ...c, path: `M${x+r} ${y}H${x+w-r}A${r} ${r} 0 0 1 ${x+w} ${y+r}V${y+h-r}A${r} ${r} 0 0 1 ${x+w-r} ${y+h}H${x+r}A${r} ${r} 0 0 1 ${x} ${y+h-r}V${y+r}A${r} ${r} 0 0 1 ${x+r} ${y}Z`,
        matrix: [1,0,0,1,0,0], bounds: { x, y, width: w, height: h } };
    }
    const delta = c.nodeId && deltas.get(c.nodeId);
    if (delta) return translate(c, delta.x, delta.y);
    if (c.sourceNodeId || c.targetNodeId) {
      const match = /^M\s*([\d.e+-]+)[ ,]+([\d.e+-]+)\s*L\s*([\d.e+-]+)[ ,]+([\d.e+-]+)$/i.exec(c.path || "");
      if (!match) { supported = false; return c; }
      const source = pos[c.sourceNodeId || ""], target = pos[c.targetNodeId || ""];
      if (!source || !target) { supported = false; return c; }
      const line = disperseGuideEndpoints(source, target);
      const { x1: x, y1: y, x2: X, y2: Y } = line, pad = Math.max(3, c.style.width * 2);
      return { ...c, path: `M${x} ${y}L${X} ${Y}`, bounds: { x: Math.min(x,X)-pad, y: Math.min(y,Y)-pad, width: Math.abs(X-x)+pad*2, height: Math.abs(Y-y)+pad*2 } };
    }
    return c;
  });
  if (!supported || shafts.size !== routes.size) return null;
  const nodes = previous.nodes.map(n => { const d = deltas.get(n.id)!; return { ...n, x: n.x + d.x, y: n.y + d.y }; });
  const groups = previous.groups.map(g => { const next = groupById.get(g.id); return next ? { ...g, x: next.x, y: next.y, width: next.w, height: next.h } : g; });
  const edges = previous.edges.map(e => {
    const line = disperseGuideEndpoints(pos[e.sourceNodeId], pos[e.targetNodeId]);
    return { ...e, points: [{ x: line.x1, y: line.y1 }, { x: line.x2, y: line.y2 }] };
  });
  const graphLinks = previous.graphLinks.map(link => {
    const r = routes.get(link.id)!;
    return { ...link, points: [{ x:r.x1, y:r.y1 }, { x:r.x2, y:r.y2 }] };
  });
  const updates = new Map<number, PaintCommand>();
  const previousSlots = previous.paintScene.slots;
  commands.forEach((command, index) => {
    if (command !== previous.paintScene!.commands[index]) updates.set(previousSlots?.[index] ?? index, command);
  });
  const slots = previousSlots ?? commands.map((_, index) => index);
  const bounds = force.nodes.reduce((b,n) => ({ minX: Math.min(b.minX,n.x-n.w/2-32), minY: Math.min(b.minY,n.y-n.h/2-32), maxX: Math.max(b.maxX,n.x+n.w/2+32), maxY: Math.max(b.maxY,n.y+n.h/2+32) }), { minX:0,minY:0,maxX:800,maxY:600 });
  force.groups.forEach(g => { bounds.minX=Math.min(bounds.minX,g.x-32); bounds.minY=Math.min(bounds.minY,g.y-32); bounds.maxX=Math.max(bounds.maxX,g.x+g.w+32); bounds.maxY=Math.max(bounds.maxY,g.y+g.h+32); });
  return { updates, scene: { ...previous, graphLinks, revision:`disperse:${force.steps}`, nodes, groups, edges, bounds, paintScene:{ commands, slots } },
    layout: { ...layout, pos, groups:force.groups.map(g=>({...g,memberIds:g.members})), totalWidth:bounds.maxX, totalHeight:bounds.maxY } };
}
