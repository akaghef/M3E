import { diagramPaint } from "./diagram_paint";
import { edgeLabelBox, detailsIndicatorPaint, detailsIndicatorVisible } from "./details_indicator";
import { AUTHORED_COLORS } from "../shared/design_tokens";
import { prepareNodePresentation, type NodePresentation } from "./node_presentation";
import type { RenderEdge, RenderGroupBoundary, RenderNode, RenderSnapshot } from "./webgl_projection";
import { markerPose, type PaintCommand, type PaintScene } from "./webgl_scene_tiles";
import { circlePath, pointOnPath, boundsOfPoints, fontCss, labelWidth, paintStyle, pathCommand, roundRectPath, samplePath, textCommand, placeCommands, type DirectTheme } from "./paint_factory";
import { painterFor, registerContentPainter, resolvePainter, type DirectSurface, type NodePaintInput } from "./node_draw_registry";
import { commonNodePaint, type CollapseHit } from "./common_scene_paint";
import { isBlobUrl } from "../shared/blob_ref";
import { requestImage } from "./image_bitmaps";
import type { RowHit } from "./scene_hit";
import type { DirectEdge, DirectNode, DirectPart, DirectSceneRequest } from "./direct_types";
import "./builtin_node_draw";
import "./agent_icon";
import "./image_node_paint";
import "./task_card";
import "./task_list";
import "./meeting_card_paint";
import "./money_card_paint";
import "./agent_card_paint";
import "./latex_paint";
import "./tabular_paint";

for (const key of ["meeting-card", "agent-card", "latex"]) {
  const painter = painterFor(key);
  if (painter) registerContentPainter(painter);
}

export type { CollapseHit } from "./common_scene_paint";
export type { DirectSceneRequest, DirectNode, DirectEdge, DirectGroup, DirectAnnotation, DirectGuide, DirectPart } from "./direct_types";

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
    collapsedGroup: node.surface === "scatter" && (node.collapsedCount ?? 0) > 0,
    collapsedCount: node.collapsedCount,
    layoutHeight: node.layoutHeight,
    zoom: node.zoom,
    table: node.table,
    agent: node.agent,
    preview: node.preview,
    derived: node.derived,
    theme: node.theme,
    ...(node.refLabels ? { refLabels: node.refLabels } : {}),
    ...(node.now !== undefined ? { now: node.now } : {}),
    ...(node.fieldsOpen ? { fieldsOpen: true } : {}),
    ...(node.readOnly ? { readOnly: true } : {}),
    ...(node.picture ? { picture: true } : {}),
    ...(node.rows ? { rows: node.rows } : {}),
    ...(node.view ? { view: node.view } : {}),
  };
}

/** The boxes of an open field form, a bracket that ties them to their card, and the mark that opens and closes it. */
function fieldFormPaint(request: DirectSceneRequest): PaintCommand[] {
  const { theme } = request;
  const commands: PaintCommand[] = [];
  const columns = new Map<string, NonNullable<DirectSceneRequest["fields"]>>();
  for (const field of request.fields ?? []) columns.set(field.nodeId, [...(columns.get(field.nodeId) ?? []), field]);
  const line = (path: string, bounds: { x: number; y: number; width: number; height: number }, width: number, opacity: number) =>
    commands.push(pathCommand(path, paintStyle({ stroke: theme.muted, width, opacity }), bounds, { editorBody: false }));
  for (const node of request.nodes) {
    const column = columns.get(node.id);
    if (!column) continue;
    const opacity = node.opacity ?? 1;
    const first = column[0]!;
    const { x, y, w, h } = node.visual;
    const thin = first.fontSize / 12;
    const last = column[column.length - 1]!;
    if (first.x >= x + w || first.x + first.w <= x) {
      const right = first.x >= x + w;
      const card = right ? x + w : x;
      const edge = right ? first.x : first.x + first.w;
      const spine = (card + edge) / 2;
      const middles = column.map((box) => box.y + box.h / 2);
      const top = Math.min(y + h / 2, ...middles), bottom = Math.max(y + h / 2, ...middles);
      line([`M ${card} ${y + h / 2} H ${spine}`, `M ${spine} ${top} V ${bottom}`, ...middles.map((middle) => `M ${spine} ${middle} H ${edge}`)].join(" "), {
        x: Math.min(card, edge), y: top, width: Math.abs(edge - card), height: Math.max(1, bottom - top),
      }, thin, opacity);
    } else {
      const below = first.y >= y + h;
      const card = below ? y + h : y;
      const edge = below ? first.y : last.y + last.h;
      const from = x + w / 2, to = first.x + first.w / 2;
      line(`M ${from} ${card} V ${(card + edge) / 2} H ${to} V ${edge}`, {
        x: Math.min(from, to), y: Math.min(card, edge), width: Math.max(1, Math.abs(to - from)), height: Math.max(1, Math.abs(edge - card)),
      }, thin, opacity);
    }
    for (const field of column) {
      const size = field.fontSize;
      const baseline = field.y + field.h / 2 + size * 0.36;
      const text = (value: string, at: number, fill: string) => commands.push(textCommand(value, field.x + at, baseline, size, paintStyle({ fill, opacity }), {
        font: fontCss(size, 450, false, theme.fontFamily), editorBody: false,
      }));
      commands.push(pathCommand(roundRectPath(field.x, field.y, field.w, field.h, size / 3), paintStyle({
        fill: theme.node, stroke: theme.muted, width: thin, dash: [4 * thin, 3 * thin], opacity,
      }), { x: field.x, y: field.y, width: field.w, height: field.h }, { editorBody: false }));
      text(field.label, size * 0.5, theme.muted);
      text(field.value, field.valueX, theme.ink);
    }
  }
  const opacityOf = new Map(request.nodes.map((node) => [node.id, node.opacity ?? 1]));
  for (const { nodeId, open, x, y, w, h } of request.toggles ?? []) {
    const [tail, tip] = open ? [0.65, 0.35] : [0.35, 0.65];
    line(`M ${x + w * tail} ${y + h * 0.2} L ${x + w * tip} ${y + h / 2} L ${x + w * tail} ${y + h * 0.8}`, { x, y, width: w, height: h }, w / 8, opacityOf.get(nodeId) ?? 1);
  }
  return commands;
}

export function paintInputFor(node: DirectNode): NodePaintInput {
  return paintInput(node);
}

export function nodePaintCommands(node: DirectNode): PaintCommand[] {
  const painter = resolvePainter(node);
  const local = (diagramPaint(node) ?? painter.draw(paintInput(node))).map((command) => ({ ...command, editorBody: command.editorBody !== false }));
  const placed = placeCommands(local, node.visual.x, node.visual.y, node.id);
  const common = commonNodePaint(node).commands;
  const table = tableExtras(node).commands;
  return scaleOpacity([...placed, ...table, ...common], node.opacity ?? 1);
}

function scaleOpacity(commands: PaintCommand[], opacity: number): PaintCommand[] {
  if (opacity === 1) return commands;
  return commands.map((command) => ({ ...command, style: { ...command.style, opacity: command.style.opacity * opacity } }));
}

const ARROW_END = "M 0 1 L 10 6 L 0 11 z";
const ARROW_START = "M 10 1 L 0 6 L 10 11 z";

export function edgePaintOwner(edge: DirectEdge): string {
  return "\0edge:" + edge.id;
}

export function edgeCommands(edge: DirectEdge, surface: DirectSurface, theme: DirectTheme): PaintCommand[] {
  const points = samplePath(edge.d) || [];
  const width = edge.emphasized ? edge.width + 3 : edge.selected ? Math.max(edge.width, 4.5) : edge.width;
  const color = edge.emphasized ? theme.accent : edge.selected ? theme.accent : edge.color;
  const pad = Math.max(3, width * 2);
  const bounds = points.length ? boundsOfPoints(points, pad) : { x: 0, y: 0, width: 1, height: 1 };
  const scatterLink = surface === "scatter" && edge.kind === "graph-link" ? edge.id : undefined;
  const commands: PaintCommand[] = [pathCommand(edge.d, paintStyle({
    fill: "none", stroke: color, width, dash: edge.dash || [], opacity: edge.opacity ?? 1, cap: "round", join: "round",
  }), bounds, {
    sourceNodeId: edge.sourceNodeId, targetNodeId: edge.targetNodeId, editorBody: false, scatterLinkId: scatterLink,
  })];
  const direction = edge.direction || "none";
  const heads: Array<"start" | "end"> = [];
  if (direction === "forward" || direction === "both") heads.push("end");
  if (direction === "backward" || direction === "both") heads.push("start");
  for (const end of heads) {
    if (edge.kind !== "graph-link") continue;
    const marker = scatterMarker(points, end, color, edge.markerWidth ?? width, scatterLink);
    if (marker) commands.push(marker);
  }
  if (edge.progress != null) {
    const at = pointOnPath(edge.d, edge.progress);
    if (at) commands.push(pathCommand(circlePath(at.x, at.y, 7),
      paintStyle({ fill: theme.accent, stroke: theme.node, width: 2 }),
      { x: at.x - 9, y: at.y - 9, width: 18, height: 18 }));
  }
  if (edge.label && edge.labelX !== undefined && edge.labelY !== undefined) {
    const graphLink = edge.kind === "graph-link";
    const fontSize = graphLink ? 12 : 11;
    const weight = graphLink ? 700 : 600;
    const fill = graphLink ? theme.lineLabel : theme.lineLabel;
    const textWidth = labelWidth(edge.label, fontSize, edge.labelCaption ? weight : undefined);
    const textX = edge.labelX - textWidth / 2;
    if (graphLink && (surface === "tree" || edge.labelBackground)) {
      const caption = edge.labelCaption;
      const captionWidth = caption ? labelWidth(caption, 10, 600) : 0;
      const extra = caption ? 15 : 0;
      const { x: pillX, y: pillY, w: pillW } = edgeLabelBox(edge)!;
      commands.push(pathCommand(roundRectPath(pillX, pillY, pillW, 19 + extra, 9.5), paintStyle({
        fill: theme.panel, stroke: theme.rule, width: 1.2,
      }), { x: pillX, y: pillY, width: pillW, height: 19 + extra }, {
        sourceNodeId: edge.sourceNodeId, targetNodeId: edge.targetNodeId, editorBody: false,
      }));
      if (caption) commands.push(textCommand(caption, edge.labelX - captionWidth / 2, edge.labelY - extra, 10,
        paintStyle({ fill: theme.inkSoft }), { font: fontCss(10, 600), sourceNodeId: edge.sourceNodeId,
          targetNodeId: edge.targetNodeId, editorBody: false, scatterLinkId: scatterLink }));
    }
    commands.push(textCommand(edge.label, textX, edge.labelY, fontSize, paintStyle({ fill: edge.labelCaption ? theme.ink : fill }), {
      font: fontCss(fontSize, weight),
      sourceNodeId: edge.sourceNodeId,
      targetNodeId: edge.targetNodeId,
      editorBody: false,
      scatterLinkId: scatterLink,
    }));
  }
  if (edge.hasDetails && detailsIndicatorVisible(edge.zoom ?? 1)) {
    const box = edge.indicator;
    if (box) for (const command of detailsIndicatorPaint(box, theme)) {
      // Keep the chosen label offset or path fraction during Disperse position frames.
      if (scatterLink) command.scatterLinkId = scatterLink;
      command.indicatorFraction = edge.indicator?.fraction;
      commands.push(command);
    }
  }
  if (scatterLink || edge.hasDetails) for (const command of commands) command.ownerId = edgePaintOwner(edge);
  return commands;
}

/** Disperse moves arrowheads by marker id. A world-space triangle would reject the position frame. */
function scatterMarker(points: { x: number; y: number }[], end: "start" | "end", color: string, width: number, scatterLinkId?: string): PaintCommand | null {
  if (points.length < 2) return null;
  const tip = end === "end" ? points[points.length - 1]! : points[0]!;
  const prev = end === "end" ? points[points.length - 2]! : points[1]!;
  const direction = Math.atan2(tip.y - prev.y, tip.x - prev.x);
  const spec: NonNullable<PaintCommand["marker"]> = {
    end,
    orient: end === "end" ? "auto" : "auto-start-reverse",
    scale: width * (8 / 12),
    pad: Math.max(3, width * 2),
    localBounds: { x: 0, y: 1, width: 10, height: 10 },
    refX: end === "end" ? 10 : 2,
    refY: 6,
  };
  const pose = markerPose(spec, tip.x, tip.y, direction);
  return {
    kind: "path",
    path: end === "end" ? ARROW_END : ARROW_START,
    style: paintStyle({ fill: color, stroke: "none" }),
    bounds: pose.bounds,
    matrix: pose.matrix,
    ...(scatterLinkId ? { scatterLinkId } : {}),
    marker: spec,
    editorBody: false,
  };
}

/** Icons and sprites are loaded with the scene. The image blob of a node waits until a tile shows it. */
function collectImageKeys(commands: PaintCommand[]): void {
  for (const command of commands) {
    if (command.kind === "image" && command.imageKey && !isBlobUrl(command.imageKey)) requestImage(command.imageKey);
  }
}

export function paintDirectNodes(request: DirectSceneRequest, ids: ReadonlySet<string>): PaintScene {
  const commands = request.nodes.filter((node) => ids.has(node.id)).flatMap(nodePaintCommands);
  collectImageKeys(commands);
  return { commands };
}

export interface BuiltDirectScene {
  presentation?: NodePresentation;
  snapshot: RenderSnapshot;
  collapseHits: CollapseHit[];
  rowHits: RowHit[];
  /** Pressable parts that node types put in their boxes. */
  parts: DirectPart[];
  sceneElementCount: 0;
  svgSceneBuilt: false;
}

function tableExtras(node: DirectNode): { commands: PaintCommand[]; hits: RowHit[] } {
  if (!node.table) return { commands: [], hits: [] };
  const painter = painterFor("tabular");
  if (!painter) return { commands: [], hits: [] };
  const input = paintInput(node);
  const commands = placeCommands(painter.draw(input), node.visual.x, node.visual.y, node.id);
  const hits = (painter.hits?.(input) || []).map((hit) => ({
    nodeId: hit.nodeId,
    x: hit.x + node.visual.x,
    y: hit.y + node.visual.y,
    w: hit.w,
    h: hit.h,
  }));
  return { commands, hits };
}

function placedParts(node: DirectNode): DirectPart[] {
  if (node.surface !== "tree") return [];
  return (resolvePainter(node).parts?.(paintInput(node)) ?? []).map((part) => ({
    ...part, x: part.x + node.visual.x, y: part.y + node.visual.y, owner: node.id,
  }));
}

export function buildDirectScene(request: DirectSceneRequest): BuiltDirectScene {
  const presentation = prepareNodePresentation(request);
  const commands: PaintCommand[] = [];
  const collapseHits: CollapseHit[] = [];
  const rowHits: RowHit[] = [];
  const parts: DirectPart[] = [];
  if (request.extraCommands?.length) commands.push(...request.extraCommands);
  for (const group of request.groups) {
    const path = roundRectPath(group.x, group.y, group.w, group.h, 12);
    commands.push(pathCommand(path, paintStyle({
      fill: request.theme.group,
      stroke: group.selected ? request.theme.accent : request.theme.groupLine,
      width: group.selected ? 3 : 1.5,
      dash: [6, 4],
    }), { x: group.x, y: group.y, width: group.w, height: group.h }, { groupId: group.id, editorBody: false }));
  }
  for (const edge of request.edges) commands.push(...edgeCommands(edge, request.surface, request.theme));
  if (request.guide) {
    const { x1, y1, x2, y2 } = request.guide;
    const d = `M ${x1} ${y1} L ${x2} ${y2}`;
    const points = samplePath(d) || [{ x: x1, y: y1 }, { x: x2, y: y2 }];
    commands.push(pathCommand(d, paintStyle({
      fill: "none", stroke: request.guide.emphasized ? request.theme.accent : request.theme.guide,
      width: request.guide.emphasized ? 6 : request.surface === "scatter" ? 3 : 1.4,
    }), boundsOfPoints(points, 4), { editorBody: false }));
  }
  for (const node of request.nodes) {
    const common = commonNodePaint(node);
    if (common.collapse) collapseHits.push(common.collapse);
    commands.push(...nodePaintCommands(node));
    rowHits.push(...tableExtras(node).hits);
    parts.push(...placedParts(node));
  }
  commands.push(...fieldFormPaint(request));
  for (const annotation of request.annotations) {
    if (annotation.kind === "pen" && annotation.d) {
      const points = samplePath(annotation.d) || [];
      commands.push(pathCommand(annotation.d, paintStyle({
        fill: "none",
        stroke: annotation.stroke || AUTHORED_COLORS.pen,
        width: annotation.strokeWidth || 2,
        opacity: annotation.opacity ?? 1,
      }), points.length ? boundsOfPoints(points, 4) : { x: 0, y: 0, width: 1, height: 1 }, { editorBody: false }));
    } else if (annotation.kind === "text" && annotation.text) {
      commands.push(textCommand(annotation.text, annotation.x || 0, annotation.y || 0, annotation.fontSize || 16, paintStyle({
        fill: request.theme.ink,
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
    textColor: node.attributes["m3e:color"] || node.theme.ink,
    shape: node.hit.shape,
    fill: node.attributes["m3e:bg"] || node.theme.node,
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
    fill: request.theme.group,
    stroke: group.selected ? request.theme.accent : request.theme.groupLine,
    strokeWidth: group.selected ? 3 : 1.5,
    dash: [6, 4],
  }));
  const snapshot: RenderSnapshot = {
    revision: `${request.surface}:${request.nodes.length}:${request.edges.length}`,
    nodes,
    edges: [
      ...request.edges.filter((edge) => edge.kind === "edge").map(toEdge).filter((edge) => edge.points.length >= 2),
      ...(request.guide ? [{
        id: `guide:${request.guide.parentNodeId || ""}:${request.guide.childNodeId || ""}`,
        sourceNodeId: request.guide.parentNodeId || "",
        targetNodeId: request.guide.childNodeId || "",
        points: [{ x: request.guide.x1, y: request.guide.y1 }, { x: request.guide.x2, y: request.guide.y2 }],
        color: request.theme.guide,
        width: request.surface === "scatter" ? 3 : 1.4,
        kind: "edge" as const,
        direction: "none" as const,
      }] : []),
    ],
    graphLinks: request.edges.filter((edge) => edge.kind === "graph-link").map(toEdge).filter((edge) => edge.points.length >= 2),
    groups,
    bounds: { minX, minY, maxX, maxY },
    paintScene: { commands },
  };
  return { snapshot, presentation, collapseHits, rowHits, parts, sceneElementCount: 0, svgSceneBuilt: false };
}
