import type { RenderEdge, RenderGroupBoundary, RenderNode, RenderSnapshot } from "./webgl_projection";
import type { PaintCommand, PaintScene } from "./webgl_scene_tiles";
import { arrowHeadPath, boundsOfPoints, fontCss, paintStyle, pathCommand, roundRectPath, samplePath, textCommand, placeCommands } from "./paint_factory";
import { resolvePainter, type NodePaintInput } from "./node_draw_registry";
import { commonNodePaint, type CollapseHit } from "./common_scene_paint";
import { requestImage } from "./image_bitmaps";
import type { DirectEdge, DirectNode, DirectSceneRequest } from "./direct_types";
import "./builtin_node_draw";
import "./agent_icon";

export type { CollapseHit } from "./common_scene_paint";
export type { DirectSceneRequest, DirectNode, DirectEdge, DirectGroup, DirectAnnotation, DirectGuide } from "./direct_types";

function paintInput(node: DirectNode): NodePaintInput {
  return {
    id: node.id,
    text: node.text,
    body: node.body,
    nodeType: node.nodeType,
    extensions: node.extensions,
    attributes: node.attributes,
    labelLines: node.labelLines,
    width: node.visual.w,
    height: node.visual.h,
    fontSize: node.fontSize,
    surface: node.surface,
    isRoot: node.isRoot,
    selected: node.selected,
    primary: node.primary,
    relationEndpoint: node.relationEndpoint,
    theme: node.theme,
  };
}

export function nodePaintCommands(node: DirectNode): PaintCommand[] {
  const painter = resolvePainter(node);
  const local = painter.draw(paintInput(node)).map((command) => ({ ...command, editorBody: command.editorBody !== false }));
  const placed = placeCommands(local, node.visual.x, node.visual.y, node.id);
  const common = commonNodePaint(node).commands;
  return [...placed, ...common];
}

function edgeCommands(edge: DirectEdge): PaintCommand[] {
  const points = samplePath(edge.d) || [];
  const width = edge.selected ? Math.max(edge.width, 4.5) : edge.width;
  const color = edge.selected ? "#6f39ff" : edge.color;
  const pad = Math.max(3, width * 2);
  const bounds = points.length ? boundsOfPoints(points, pad) : { x: 0, y: 0, width: 1, height: 1 };
  const commands: PaintCommand[] = [pathCommand(edge.d, paintStyle({
    fill: "none", stroke: color, width, dash: edge.dash || [], opacity: edge.opacity ?? 1, cap: "round", join: "round",
  }), bounds, { sourceNodeId: edge.sourceNodeId, targetNodeId: edge.targetNodeId, editorBody: false })];
  const direction = edge.direction || "none";
  const heads: Array<"start" | "end"> = [];
  if (direction === "forward" || direction === "both") heads.push("end");
  if (direction === "backward" || direction === "both") heads.push("start");
  for (const end of heads) {
    const head = arrowHeadPath(points, end);
    if (!head) continue;
    const headPoints = samplePath(head) || [];
    commands.push(pathCommand(head, paintStyle({ fill: color, stroke: "none" }), headPoints.length ? boundsOfPoints(headPoints, 1) : bounds, {
      sourceNodeId: edge.sourceNodeId, targetNodeId: edge.targetNodeId, editorBody: false,
    }));
  }
  if (edge.label && edge.labelX !== undefined && edge.labelY !== undefined) {
    const fontSize = 12;
    commands.push(textCommand(edge.label, edge.labelX, edge.labelY, fontSize, paintStyle({ fill: "#555555" }), {
      font: fontCss(fontSize, 700),
      sourceNodeId: edge.sourceNodeId,
      targetNodeId: edge.targetNodeId,
      editorBody: false,
    }));
  }
  return commands;
}

function collectImageKeys(commands: PaintCommand[]): void {
  for (const command of commands) {
    if (command.kind === "image" && command.imageKey) requestImage(command.imageKey);
  }
}

export function paintDirectNodes(request: DirectSceneRequest, ids: ReadonlySet<string>): PaintScene {
  const commands = request.nodes.filter((node) => ids.has(node.id)).flatMap(nodePaintCommands);
  collectImageKeys(commands);
  return { commands };
}

export interface BuiltDirectScene {
  snapshot: RenderSnapshot;
  collapseHits: CollapseHit[];
  sceneElementCount: 0;
  svgSceneBuilt: false;
}

export function buildDirectScene(request: DirectSceneRequest): BuiltDirectScene {
  const commands: PaintCommand[] = [];
  const collapseHits: CollapseHit[] = [];
  for (const group of request.groups) {
    const path = roundRectPath(group.x, group.y, group.w, group.h, 12);
    commands.push(pathCommand(path, paintStyle({
      fill: request.theme.groupFill,
      stroke: group.selected ? request.theme.accent : request.theme.groupStroke,
      width: group.selected ? 3 : 1.5,
      dash: [6, 4],
    }), { x: group.x, y: group.y, width: group.w, height: group.h }, { groupId: group.id, editorBody: false }));
  }
  for (const edge of request.edges) commands.push(...edgeCommands(edge));
  if (request.guide) {
    const { x1, y1, x2, y2 } = request.guide;
    const d = `M ${x1} ${y1} L ${x2} ${y2}`;
    const points = samplePath(d) || [{ x: x1, y: y1 }, { x: x2, y: y2 }];
    commands.push(pathCommand(d, paintStyle({
      fill: "none", stroke: request.theme.guideStroke, width: request.surface === "scatter" ? 3 : 1.4,
    }), boundsOfPoints(points, 4), { editorBody: false }));
  }
  for (const node of request.nodes) {
    const common = commonNodePaint(node);
    if (common.collapse) collapseHits.push(common.collapse);
    commands.push(...nodePaintCommands(node));
  }
  for (const annotation of request.annotations) {
    if (annotation.kind === "pen" && annotation.d) {
      const points = samplePath(annotation.d) || [];
      commands.push(pathCommand(annotation.d, paintStyle({
        fill: "none",
        stroke: annotation.stroke || "#111111",
        width: annotation.strokeWidth || 2,
        opacity: annotation.opacity ?? 1,
      }), points.length ? boundsOfPoints(points, 4) : { x: 0, y: 0, width: 1, height: 1 }, { editorBody: false }));
    } else if (annotation.kind === "text" && annotation.text) {
      commands.push(textCommand(annotation.text, annotation.x || 0, annotation.y || 0, annotation.fontSize || 16, paintStyle({
        fill: annotation.fill || request.theme.ink,
      }), { editorBody: false }));
    }
  }
  collectImageKeys(commands);
  let minX = 0, minY = 0, maxX = request.width, maxY = request.height;
  for (const command of commands) {
    minX = Math.min(minX, command.bounds.x);
    minY = Math.min(minY, command.bounds.y);
    maxX = Math.max(maxX, command.bounds.x + command.bounds.width);
    maxY = Math.max(maxY, command.bounds.y + command.bounds.height);
  }
  const nodes: RenderNode[] = request.nodes.map((node) => ({
    id: node.id,
    x: node.hit.x,
    y: node.hit.y,
    width: Math.max(1, node.hit.w),
    height: Math.max(1, node.hit.h),
    label: node.text,
    labelLines: node.labelLines,
    fontSize: node.fontSize,
    textColor: node.attributes["m3e:color"] || node.theme.label,
    shape: node.hit.shape,
    fill: node.attributes["m3e:bg"] || "#ffffff",
    stroke: node.attributes["m3e:border"] || node.theme.accent,
  }));
  const toEdge = (edge: DirectEdge): RenderEdge => ({
    id: edge.id,
    sourceNodeId: edge.sourceNodeId,
    targetNodeId: edge.targetNodeId,
    points: samplePath(edge.d) || [],
    color: edge.color,
    width: edge.width,
    kind: edge.kind,
    direction: edge.direction || "none",
    dash: edge.dash,
    opacity: edge.opacity,
  });
  const groups: RenderGroupBoundary[] = request.groups.map((group) => ({
    id: group.id,
    memberIds: [...group.memberIds],
    x: group.x,
    y: group.y,
    width: group.w,
    height: group.h,
    fill: request.theme.groupFill,
    stroke: group.selected ? request.theme.accent : request.theme.groupStroke,
    strokeWidth: group.selected ? 3 : 1.5,
    dash: [6, 4],
  }));
  const snapshot: RenderSnapshot = {
    revision: `${request.surface}:${request.nodes.length}:${request.edges.length}`,
    nodes,
    edges: request.edges.filter((edge) => edge.kind === "edge").map(toEdge).filter((edge) => edge.points.length >= 2),
    graphLinks: request.edges.filter((edge) => edge.kind === "graph-link").map(toEdge).filter((edge) => edge.points.length >= 2),
    groups,
    bounds: { minX, minY, maxX, maxY },
    paintScene: { commands },
  };
  return { snapshot, collapseHits, sceneElementCount: 0, svgSceneBuilt: false };
}
