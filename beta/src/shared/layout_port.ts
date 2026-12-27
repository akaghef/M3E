import { prepareRadialLayout, settleRadialLayout } from "./radial_layout";
import type { LaneLayoutMetadata } from "./lane_view";
import type { GraphLink, SurfaceNodeView } from "./types";
import { selectPorts, type EdgeDirection, type EdgePortPoint, type EdgePorts, type EdgeRect } from "./edge_port";
import { route, type EdgePath, type EdgeRouteStyle } from "./edge_route";
import {
  layoutDisperse, disperseOptions, type DisperseViewOptions,
  type DisperseEdge,
  type DisperseGroupBoundary,
  type DisperseSubtype,
  type EdgeAggregation,
  type SuperNodeFootprint,
} from "./disperse_layout";

export type LayoutMode = "Tree" | "Axial" | "Radial" | "Disperse" | "System" | "Lane";
export type LegacyLayoutMode =
  | "tree"
  | "right-tree"
  | "down-tree"
  | "system"
  | "scatter"
  | "force-directed"
  | "mindmap"
  | "balanced-tree"
  | "logic-chart"
  | "radial"
  | "timeline"
  | "lane";
export type LayoutModeInput = LayoutMode | LegacyLayoutMode;
export type StructuredLayoutMode = LayoutMode | "tree" | "logic-chart" | "timeline" | "radial" | "right-tree" | "down-tree" | "balanced-tree";
type LayoutAlgorithmMode = "tree" | "logic-chart" | "timeline";
export type LayoutDirection = "right" | "left" | "down" | "up" | "left/right" | "up/down";
type CardinalLayoutDirection = Exclude<LayoutDirection, "left/right" | "up/down">;
export type LayoutDepthAlign = "aligned" | "packed";
export type LayoutSpace = "tight" | "normal" | "loose";

/** Normalizes persisted pre-2026-08-23 layout vocabulary at a read boundary. */
export function normalizeLayoutVocabulary(raw: unknown): { direction: LayoutDirection; space: LayoutSpace; disperse?: DisperseViewOptions } {
  const legacy = raw && typeof raw === "object" ? raw as Record<string, unknown> : {};
  const rawDirection = legacy["direction"] ?? legacy["branchDirection"];
  const rawSpace = legacy["space"] ?? legacy["density"];
  const direction: LayoutDirection = rawDirection === "both"
    ? "left/right"
    : rawDirection === "left/right" || rawDirection === "left" || rawDirection === "right" || rawDirection === "up/down" || rawDirection === "up" || rawDirection === "down"
      ? rawDirection
      : "right";
  const space: LayoutSpace = rawSpace === "tight" || rawSpace === "compact"
    ? "tight"
    : rawSpace === "loose" || rawSpace === "spacious"
      ? "loose"
      : "normal";
  return { direction, space, ...(legacy.disperse ? { disperse: disperseOptions(legacy.disperse) } : {}) };
}
/** Legacy horizontal branch label retained for existing viewer snapshots. */
export type LayoutBranchSide = "left" | "right";
/** Outbound cardinal side used as the authoritative Tree port input. */
export type LayoutBranchPortSide = "left" | "right" | "up" | "down";
export type LayoutEdgeRoute = "elbow" | "bezier" | "straight";
export type LayoutLinkRoute = "simple-bezier" | "orthogonal" | "straight";

export type GraphLinkLike = Pick<
  GraphLink,
  "id" | "sourceNodeId" | "targetNodeId" | "relationType" | "label" | "direction" | "style" | "color" | "sourcePort" | "targetPort" | "attributes"
>;

export interface VisibleLayoutGraph {
  nodeIds: string[];
  childrenOf: (id: string) => string[];
  graphLinks: GraphLinkLike[];
}

export interface LayoutNodeMetric {
  w: number;
  h: number;
  labelLines?: string[];
  fontSize?: number;
  /**
   * Extra column beside the node, above its children. Breadth stacks with the
   * children; depth widens the column. Absent and zero leave every number unchanged.
   */
  lead?: { breadth: number; depth: number };
}

/** One reserved column. `y` is the breadth center, the same convention as a node. */
export interface LayoutLeadSlot {
  nodeId: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface LayoutNodePosition extends LayoutNodeMetric {
  x: number;
  y: number;
  depth: number;
  branchSide?: LayoutBranchSide;
  branchPortSide?: LayoutBranchPortSide;
  scatterCollapsedGroup?: boolean;
  /** World-space circle an edge meets. Absent for the shared disc of radius max(18, w/2). */
  connection?: { cx: number; cy: number; r: number };
}

export type DisperseEdgeStyle = Exclude<EdgeRouteStyle, "orthogonal">;

function centerOfLayoutPosition(position: LayoutNodePosition): EdgePortPoint {
  return { x: position.x + position.w / 2, y: position.y, side: "right" };
}

/**
 * Public Disperse edge seam. A directionless layout has no edge-port
 * semantics, so every route joins node centres and rejects orthogonal paths.
 */
export function routeDisperseEdge(
  source: LayoutNodePosition,
  target: LayoutNodePosition,
  style: DisperseEdgeStyle,
): EdgePath {
  const ports: EdgePorts = {
    source: centerOfLayoutPosition(source),
    target: centerOfLayoutPosition(target),
    edgeDirection: { view: "Disperse", direction: "free" },
  };
  return route(ports, style);
}

/**
 * Canonical layout seam for edge rendering: consumers provide layout positions,
 * while this port selects endpoints and builds the route.
 */
export function routeLayoutEdge(
  source: LayoutNodePosition,
  target: LayoutNodePosition,
  mode: LayoutMode,
  direction: LayoutDirection | undefined,
  style: EdgeRouteStyle,
): EdgePath {
  if (mode === "Disperse") {
    if (style === "orthogonal") throw new Error("Disperse edges cannot use orthogonal routing.");
    return routeDisperseEdge(source, target, style);
  }
  const edgeDirection = edgeDirectionForLayout(mode, direction, target.branchPortSide);
  return route(selectPorts(rectForLayoutPosition(source), rectForLayoutPosition(target), edgeDirection), style);
}

export type { EdgePath, EdgeRouteStyle };

function rectForLayoutPosition(position: LayoutNodePosition): EdgeRect {
  return { x: position.x, y: position.y - position.h / 2, w: position.w, h: position.h };
}

function edgeDirectionForLayout(
  mode: LayoutMode,
  direction: LayoutDirection | undefined,
  branchPortSide: LayoutBranchPortSide | undefined,
): EdgeDirection {
  const canonicalDirection = direction || "right";
  if (mode === "Tree") {
    if (canonicalDirection === "left/right" || canonicalDirection === "up/down") {
      if (!branchPortSide) throw new Error(`LayoutResult.branchPortSide is required for Tree ${canonicalDirection}.`);
      return { view: "Tree", direction: canonicalDirection, branchSide: branchPortSide };
    }
    return { view: "Tree", direction: canonicalDirection };
  }
  if (mode === "Radial") return { view: "Radial", direction: "free" };
  if (mode === "Axial") {
    return { view: "Axial", direction: canonicalDirection === "left" ? "left" : canonicalDirection === "up" ? "up" : canonicalDirection === "down" || canonicalDirection === "up/down" ? "down" : "right" };
  }
  return { view: "System", direction: "free" };
}

export interface LayoutOptions {
  laneResult?: LayoutResult;
  /** Viewer-owned derived cache. Omit for a stateless reference layout. */
  treeCache?: TreeSpanCache;
  displayRootId?: string;
  structuredMode?: StructuredLayoutMode;
  space?: LayoutSpace;
  depthAlign?: LayoutDepthAlign;
  direction?: LayoutDirection;
  spacing?: { nodeGap?: number; levelGap?: number; padding?: number };
  edge?: { route?: LayoutEdgeRoute };
  link?: { route?: LayoutLinkRoute };
  scatter?: { seed?: number; strength?: number; repulsion?: number; edgeLength?: number };
  disperse?: Partial<DisperseViewOptions> & {
    subtype?: DisperseSubtype;
    collapsedNodeIds?: string[];
    superNodeFootprint?: SuperNodeFootprint;
    edgeAggregation?: EdgeAggregation;
  };
  surfaceNodeViews?: Record<string, SurfaceNodeView>;
  flowCells?: Record<string, { col: number; row: number; isReference: boolean }>;
  scatterCollapsedGroups?: Record<string, boolean>;
}

export interface LayoutResult {
  lane?: LaneLayoutMetadata;
  pos: Record<string, LayoutNodePosition>;
  order: string[];
  totalHeight: number;
  totalWidth: number;
  /** Disperse group boundaries; omitted by layouts without group geometry. */
  groups?: DisperseGroupBoundary[];
  /** Disperse-reduced edges; omitted by layouts that retain source graph edges. */
  edges?: DisperseEdge[];
  /** Field columns. Omitted when no node reserved one, so a lead-free result keeps its shape. */
  leads?: LayoutLeadSlot[];
}

interface StructuredLayoutConfig {
  mode: LayoutAlgorithmMode;
  space: LayoutSpace;
  spread: "both" | "right" | "left";
  columnGap: number;
  siblingGap: number;
  sideGap: number;
}

interface MeasuredTreeContext {
  spans?: Record<string, number>;
  displayRootId: string;
  metrics: Record<string, LayoutNodeMetric>;
  depthOf: Record<string, number>;
  depthMaxExtent: Record<number, number>;
  maxDepth: number;
  config: StructuredLayoutConfig;
  depthAlign: LayoutDepthAlign;
  axis: LayoutAxis;
}

interface LayoutAxis {
  depthExtent: (metric: LayoutNodeMetric) => number;
  breadthExtent: (metric: LayoutNodeMetric) => number;
}

const LAYOUT = {
  rootHeight: 104,
  columnGap: 255,
  leafHeight: 38,
  siblingGap: 1,
  leftPad: 80,
  topPad: 10,
  nodeHitHeight: 38,
  minCanvasWidth: 1400,
  minCanvasHeight: 760,
  canvasRightPad: 220,
  canvasBottomPad: 60,
  nodeRightPad: 260,
  depthOffsetFactor: 1.0,
};

// Preserve the pre-configurable Tree appearance when callers omit spacing.
// Explicit spacing and space must still pass through to the Tree algorithm.
const DEFAULT_TREE_SPACING = { nodeGap: 1, levelGap: 255, sidePadding: 72 };

const FLOW_SURFACE_ROW_GAP = 84;
const DEFAULT_SCATTER_EDGE_LENGTH = 180;

function structuredLayoutConfig(
  mode: LayoutAlgorithmMode,
  space: LayoutSpace = "normal",
  direction: LayoutDirection = "right",
  options: LayoutOptions = {},
): StructuredLayoutConfig {
  const tight = space === "tight";
  const loose = space === "loose";
  const levelGap = options.spacing?.levelGap;
  const nodeGap = options.spacing?.nodeGap;
  return {
    mode,
    space,
    spread: direction === "left/right" || direction === "up/down" ? "both" : direction === "left" ? "left" : "right",
    columnGap: levelGap ?? (tight ? 180 : loose ? 330 : DEFAULT_TREE_SPACING.levelGap),
    siblingGap: nodeGap ?? (tight ? 7 : loose ? 24 : DEFAULT_TREE_SPACING.nodeGap),
    sideGap: options.spacing?.padding ?? (tight ? 46 : loose ? 110 : DEFAULT_TREE_SPACING.sidePadding),
  };
}

function buildMeasuredTreeContext(
  displayRootId: string,
  mode: LayoutAlgorithmMode,
  graph: VisibleLayoutGraph,
  boxSizes: Record<string, LayoutNodeMetric>,
  options: LayoutOptions = {},
): MeasuredTreeContext {
  const config = structuredLayoutConfig(mode, options.space, options.direction, options);
  const vertical = options.direction === "up" || options.direction === "down" || options.direction === "up/down";
  const axis: LayoutAxis = vertical
    ? { depthExtent: (metric) => metric.h, breadthExtent: (metric) => metric.w }
    : { depthExtent: (metric) => metric.w, breadthExtent: (metric) => metric.h };
  const metrics: Record<string, LayoutNodeMetric> = {};
  const depthOf: Record<string, number> = {};
  const depthMaxExtent: Record<number, number> = {};
  let maxDepth = 0;

  function visit(nodeId: string, depth: number): void {
    const metric = boxSizes[nodeId];
    if (!metric) return;
    maxDepth = Math.max(maxDepth, depth);
    depthOf[nodeId] = depth;
    metrics[nodeId] = metric;
    depthMaxExtent[depth] = Math.max(depthMaxExtent[depth] ?? 0, axis.depthExtent(metric) + (metric.lead?.depth ?? 0));
    graph.childrenOf(nodeId).forEach((childId) => visit(childId, depth + 1));
  }

  visit(displayRootId, 0);
  const spans = options.treeCache?.prepare(displayRootId, graph.childrenOf, metrics, axis.breadthExtent, config.siblingGap);
  return { displayRootId, metrics, depthOf, depthMaxExtent, maxDepth, config, depthAlign: options.depthAlign || "packed", axis, spans };
}

/** Recompute changed branch extents only; unchanged child results stop propagation.
 * Traversal/order and level alignment still use the canonical layout algorithm.
 */
export class TreeSpanCache {
  private entries = new Map<string, { key: string; span: number }>();
  computed = 0;
  clear(): void { this.entries.clear(); }
  span(id: string): number | undefined { return this.entries.get(id)?.span; }
  prepare(root: string, childrenOf: (id: string) => string[], metrics: Record<string, LayoutNodeMetric>,
    breadth: (metric: LayoutNodeMetric) => number, gap: number): Record<string, number> {
    this.computed = 0;
    const spans: Record<string, number> = {};
    const visit = (id: string): number => {
      const metric = metrics[id];
      if (!metric) return LAYOUT.leafHeight;
      const children = childrenOf(id);
      const childSpans = children.map(visit);
      const extent = breadth(metric);
      const lead = metric.lead?.breadth ?? 0;
      const key = JSON.stringify([extent, gap, lead, children, childSpans]);
      let entry = this.entries.get(id);
      if (entry?.key !== key) {
        const span = breadthSpan(metric, childSpans, gap, extent);
        entry = { key, span };
        this.entries.set(id, entry);
        this.computed++;
      }
      spans[id] = entry.span;
      return entry.span;
    };
    visit(root);
    this.entries.forEach((_entry, id) => { if (!(id in spans)) this.entries.delete(id); });
    return spans;
  }
}

function normalizeLayoutMode(mode: LayoutModeInput): LayoutMode {
  if (mode === "radial" || mode === "Radial") return "Radial";
  if (mode === "Tree" || mode === "Axial" || mode === "Disperse" || mode === "System" || mode === "Lane") return mode;
  if (mode === "mindmap" || mode === "balanced-tree") return "Tree";
  if (mode === "timeline") return "Axial";
  if (mode === "scatter" || mode === "force-directed") return "Disperse";
  if (mode === "system") return "System";
  if (mode === "lane") return "Lane";
  return "Tree";
}

function normalizeStructuredLayoutMode(
  mode: LayoutModeInput,
  structuredMode?: StructuredLayoutMode,
): LayoutAlgorithmMode {
  const source = structuredMode ?? mode;
  if (source === "mindmap" || source === "balanced-tree") return "tree";
  if (source === "Axial" || source === "timeline") return "timeline";
  if (source === "logic-chart") return "logic-chart";
  return "tree";
}

/** A zero lead reproduces the previous leaf and child formulas, including the gaps. */
function breadthSpan(metric: LayoutNodeMetric, childSpans: readonly number[], gap: number, breadth: number): number {
  const lead = metric.lead?.breadth ?? 0;
  if (childSpans.length === 0) return Math.max(LAYOUT.leafHeight, breadth + gap, lead);
  const childSum = childSpans.reduce((sum, value) => sum + value, 0) + gap * (childSpans.length - 1);
  const stacked = lead > 0 ? lead + gap + childSum : childSum;
  return Math.max(stacked, breadth + 24);
}

function subtreeSpanForLayout(
  nodeId: string,
  childrenOf: (id: string) => string[],
  metrics: Record<string, LayoutNodeMetric>,
  cache: Record<string, number>,
  breadthExtent: (metric: LayoutNodeMetric) => number,
  siblingGap = LAYOUT.siblingGap,
): number {
  if (cache[nodeId] !== undefined) return cache[nodeId]!;
  const metric = metrics[nodeId];
  if (!metric) return LAYOUT.leafHeight;
  const children = childrenOf(nodeId);
  const childSpans = children.map((childId) => subtreeSpanForLayout(childId, childrenOf, metrics, cache, breadthExtent, siblingGap));
  const span = breadthSpan(metric, childSpans, siblingGap, breadthExtent(metric));
  cache[nodeId] = span;
  return span;
}

export function layoutPositionBounds(p: LayoutNodePosition): {x:number;y:number;width:number;height:number} {
  const halfH = Math.max(LAYOUT.nodeHitHeight, p.h) / 2;
  return {x:p.x,y:p.y-halfH,width:p.w+LAYOUT.nodeRightPad,height:halfH*2+LAYOUT.canvasBottomPad};
}
export function layoutBoundsFromMaximum(maxX: number, maxY: number): Pick<LayoutResult,"totalHeight"|"totalWidth"> {
  return {totalHeight:Math.max(maxY,LAYOUT.minCanvasHeight),totalWidth:Math.max(maxX,LAYOUT.minCanvasWidth)+LAYOUT.canvasRightPad};
}
function finalizeLayoutBounds(pos: Record<string, LayoutNodePosition>, order: string[]): Pick<LayoutResult, "totalHeight" | "totalWidth"> {
  let maxRight = LAYOUT.minCanvasWidth;
  let maxBottom = LAYOUT.minCanvasHeight;
  order.forEach((nodeId) => {
    const p = pos[nodeId];
    if (!p) return;
    const box=layoutPositionBounds(p);
    maxRight = Math.max(maxRight, box.x+box.width);
    maxBottom = Math.max(maxBottom, box.y+box.height);
  });
  return layoutBoundsFromMaximum(maxRight,maxBottom);
}

function includeLeadBounds(
  bounds: { totalWidth: number; totalHeight: number },
  leads: readonly LayoutLeadSlot[],
): { totalWidth: number; totalHeight: number } {
  let totalWidth = bounds.totalWidth;
  let totalHeight = bounds.totalHeight;
  for (const lead of leads) {
    totalWidth = Math.max(totalWidth, lead.x + lead.w);
    totalHeight = Math.max(totalHeight, lead.y + lead.h / 2);
  }
  return { totalWidth, totalHeight };
}

function finishTreeResult(
  pos: Record<string, LayoutNodePosition>,
  order: string[],
  leads: LayoutLeadSlot[],
): LayoutResult {
  const bounds = finalizeLayoutBounds(pos, order);
  if (leads.length === 0) return { pos, order, totalHeight: bounds.totalHeight, totalWidth: bounds.totalWidth };
  const expanded = includeLeadBounds(bounds, leads);
  return { pos, order, leads, totalHeight: expanded.totalHeight, totalWidth: expanded.totalWidth };
}

function recordLead(
  leads: LayoutLeadSlot[],
  axis: LayoutAxis,
  nodeId: string,
  nodeX: number,
  topY: number,
  centerY: number,
  metric: LayoutNodeMetric,
  childCount: number,
  toward: 1 | -1,
): void {
  const lead = metric.lead;
  if (!lead || !(lead.breadth > 0)) return;
  const vertical = axis.depthExtent({ w: 0, h: 1 }) === 1;
  const depthSize = Math.max(1, lead.depth - 8);
  const nodeDepth = axis.depthExtent(metric);
  const depthStart = toward > 0 ? nodeX + nodeDepth + 8 : nodeX - 8 - depthSize;
  const y = childCount === 0 ? centerY : topY + lead.breadth / 2;
  leads.push(vertical
    ? { nodeId, x: depthStart, y, w: lead.breadth, h: depthSize }
    : { nodeId, x: depthStart, y, w: depthSize, h: lead.breadth });
}

function orientLeadSlot(
  lead: LayoutLeadSlot,
  direction: CardinalLayoutDirection,
  frame: { minX: number; maxX: number; minBreadth: number; maxBreadth: number; maxDepth: number },
): LayoutLeadSlot {
  if (direction === "left") return { ...lead, x: frame.minX + frame.maxX - (lead.x + lead.w) };
  if (direction === "down") {
    return { ...lead, x: lead.y - lead.w / 2, y: lead.x + lead.h / 2 };
  }
  return {
    ...lead,
    x: frame.minBreadth + (frame.maxBreadth - (lead.y + lead.w / 2)),
    y: frame.maxDepth - lead.x - lead.h / 2,
  };
}

function orientLayoutResult(result: LayoutResult, direction: CardinalLayoutDirection | undefined): LayoutResult {
  if (!direction || direction === "right") return result;
  const order = result.order.filter((nodeId) => result.pos[nodeId]);
  if (order.length === 0) return result;
  const positions = order.map((nodeId) => result.pos[nodeId]!);
  const minX = Math.min(...positions.map((p) => p.x));
  const maxX = Math.max(...positions.map((p) => p.x + p.w));
  // Vertical results originate in logical depth/breadth coordinates.  In that
  // coordinate system depth uses h and breadth uses w, so conversion must use
  // those extents rather than merely rotate the old horizontal rectangle.
  const minBreadth = Math.min(...positions.map((p) => p.y - p.w / 2));
  const maxBreadth = Math.max(...positions.map((p) => p.y + p.w / 2));
  const maxDepth = Math.max(...positions.map((p) => p.x + p.h));
  const oriented: Record<string, LayoutNodePosition> = {};
  order.forEach((nodeId) => {
    const p = result.pos[nodeId]!;
    if (direction === "left") {
      oriented[nodeId] = {
        ...p,
        x: minX + maxX - (p.x + p.w),
        branchSide: p.branchSide === "right" ? "left" : p.branchSide === "left" ? "right" : undefined,
        branchPortSide: p.branchPortSide === "right" ? "left" : p.branchPortSide === "left" ? "right" : p.branchPortSide,
      };
      return;
    }
    if (direction === "down") {
      oriented[nodeId] = {
        ...p,
        x: p.y - p.w / 2,
        y: p.x + p.h / 2,
        branchPortSide: p.branchPortSide === "left" ? "up" : p.branchPortSide === "right" ? "down" : p.branchPortSide,
      };
      return;
    }
    oriented[nodeId] = {
      ...p,
      x: minBreadth + (maxBreadth - (p.y + p.w / 2)),
      y: maxDepth - p.x - p.h / 2,
      branchPortSide: p.branchPortSide === "left" ? "up" : p.branchPortSide === "right" ? "down" : p.branchPortSide,
    };
  });
  const bounds = finalizeLayoutBounds(oriented, order);
  const frame = { minX, maxX, minBreadth, maxBreadth, maxDepth };
  const orientedLeads = result.leads?.map((lead) => orientLeadSlot(lead, direction, frame));
  if (!orientedLeads?.length) {
    const next: LayoutResult = { ...result, pos: oriented, totalHeight: bounds.totalHeight, totalWidth: bounds.totalWidth };
    delete next.leads;
    return next;
  }
  const expanded = includeLeadBounds(bounds, orientedLeads);
  return { ...result, pos: oriented, leads: orientedLeads, totalHeight: expanded.totalHeight, totalWidth: expanded.totalWidth };
}

function timelineDirectionConfig(direction: LayoutDirection | undefined): {
  bifurcated: boolean;
  orientation: CardinalLayoutDirection;
} {
  switch (direction) {
    case "left/right":
      return { bifurcated: true, orientation: "right" };
    case "up/down":
      return { bifurcated: true, orientation: "down" };
    case "left":
    case "up":
    case "down":
      return { bifurcated: false, orientation: direction };
    case "right":
    default:
      return { bifurcated: false, orientation: "right" };
  }
}

function buildRightTreeLayout(graph: VisibleLayoutGraph, ctx: MeasuredTreeContext): LayoutResult {
  const { displayRootId, metrics, depthOf, depthMaxExtent, maxDepth, config, depthAlign, axis } = ctx;
  const xByDepth: Record<number, number> = {};
  let cursorX = LAYOUT.leftPad + (config.sideGap - DEFAULT_TREE_SPACING.sidePadding);
  for (let d = 0; d <= maxDepth; d += 1) {
    xByDepth[d] = cursorX;
    cursorX += (depthMaxExtent[d] ?? 120) + config.columnGap;
  }

  const subtreeHeightCache: Record<string, number> = ctx.spans || {};
  const pos: Record<string, LayoutNodePosition> = {};
  const order: string[] = [];
  const leads: LayoutLeadSlot[] = [];
  const depthOffsetFactor = depthAlign === "aligned" ? 0 : LAYOUT.depthOffsetFactor;

  function place(nodeId: string, topY: number, parentX: number | null, parentDepthExtent: number | null): number {
    if (!metrics[nodeId]) return LAYOUT.leafHeight;
    const depth = depthOf[nodeId] ?? 0;
    const h = subtreeSpanForLayout(
      nodeId,
      graph.childrenOf,
      metrics,
      subtreeHeightCache,
      axis.breadthExtent,
      config.siblingGap,
    );
    const centerY = topY + h / 2;
    const baseX = xByDepth[depth]!;
    const nodeX = config.mode === "logic-chart"
      ? baseX
      : parentX === null || parentDepthExtent === null
        ? baseX
        : baseX + ((parentX + parentDepthExtent + config.columnGap) - baseX) * depthOffsetFactor;
    const metric = metrics[nodeId]!;
    pos[nodeId] = {
      x: nodeX,
      y: centerY,
      depth,
      w: metric.w,
      h: metric.h,
      fontSize: metric.fontSize,
      labelLines: metric.labelLines,
      branchSide: depth === 0 ? undefined : config.spread === "left" ? "left" : "right",
      branchPortSide: depth === 0 ? undefined : config.spread === "left" ? "left" : "right",
    };
    order.push(nodeId);
    const children = graph.childrenOf(nodeId);
    const childrenSpan = children.reduce((sum, childId, index) => (
      sum
      + subtreeSpanForLayout(childId, graph.childrenOf, metrics, subtreeHeightCache, axis.breadthExtent, config.siblingGap)
      + (index > 0 ? config.siblingGap : 0)
    ), 0);
    const leadBreadth = metric.lead?.breadth ?? 0;
    let placeCursorY = topY + (h - childrenSpan) / 2;
    if (leadBreadth > 0 && children.length > 0) placeCursorY = topY + leadBreadth + config.siblingGap;
    recordLead(leads, axis, nodeId, nodeX, topY, centerY, metric, children.length, 1);
    children.forEach((childId, i, arr) => {
      const childH = place(childId, placeCursorY, nodeX, axis.depthExtent(metric) + (metric.lead?.depth ?? 0));
      placeCursorY += childH;
      if (i < arr.length - 1) placeCursorY += config.siblingGap;
    });
    return h;
  }

  place(displayRootId, LAYOUT.topPad, null, null);
  if (config.mode === "logic-chart" && config.spread === "left" && order.length > 0) {
    const contentLeft = Math.min(...order.map((nodeId) => pos[nodeId]!.x));
    const contentRight = Math.max(...order.map((nodeId) => pos[nodeId]!.x + pos[nodeId]!.w));
    order.forEach((nodeId) => {
      const p = pos[nodeId]!;
      p.x = contentLeft + contentRight - (p.x + p.w);
    });
    leads.forEach((lead) => {
      lead.x = contentLeft + contentRight - (lead.x + lead.w);
    });
  }
  return finishTreeResult(pos, order, leads);
}

function splitBifurcatedTreeSides(graph: VisibleLayoutGraph, rootId: string, spread: StructuredLayoutConfig["spread"]): { left: string[]; right: string[] } {
  const children = graph.childrenOf(rootId);
  const left: string[] = [];
  const right: string[] = [];
  if (spread === "right") return { left, right: children };
  if (spread === "left") return { left: children, right };
  children.forEach((childId, index) => (index % 2 === 0 ? right : left).push(childId));
  return { left, right };
}

function buildBifurcatedTreeLayout(graph: VisibleLayoutGraph, ctx: MeasuredTreeContext): LayoutResult {
  const { displayRootId, metrics, depthOf, depthMaxExtent, maxDepth, config, depthAlign, axis } = ctx;
  const rootMetric = metrics[displayRootId] || { w: 280, h: LAYOUT.rootHeight };
  const branchWidth = (fromDepth = 1): number => {
    let width = 0;
    for (let d = fromDepth; d <= maxDepth; d += 1) {
      width += (depthMaxExtent[d] ?? 120) + config.columnGap;
    }
    return width;
  };
  const leftBranchWidth = branchWidth();
  const rootX = config.spread === "right"
    ? LAYOUT.leftPad
    : config.spread === "left"
      ? LAYOUT.leftPad + leftBranchWidth
      : LAYOUT.leftPad + leftBranchWidth + config.sideGap;
  const rightXByDepth: Record<number, number> = {};
  const leftXByDepth: Record<number, number> = {};
  // The lead of the root stands on its right, above the children there.
  const rootLeadDepth = rootMetric.lead?.depth ?? 0;
  rightXByDepth[1] = rootX + axis.depthExtent(rootMetric) + rootLeadDepth + config.columnGap;
  leftXByDepth[1] = rootX - config.columnGap - (depthMaxExtent[1] ?? 120);
  for (let d = 2; d <= maxDepth; d += 1) {
    rightXByDepth[d] = rightXByDepth[d - 1]! + (depthMaxExtent[d - 1] ?? 120) + config.columnGap;
    leftXByDepth[d] = leftXByDepth[d - 1]! - config.columnGap - (depthMaxExtent[d] ?? 120);
  }
  const spanCache: Record<string, number> = ctx.spans || {};
  const leads: LayoutLeadSlot[] = [];
  const { left, right } = splitBifurcatedTreeSides(graph, displayRootId, config.spread);
  const sideGap = config.sideGap;
  const sideSpan = (ids: string[]) => ids.reduce((sum, id, index) => (
    sum + subtreeSpanForLayout(id, graph.childrenOf, metrics, spanCache, axis.breadthExtent, config.siblingGap) + (index > 0 ? sideGap : 0)
  ), 0);
  const rootLeadBreadth = rootMetric.lead?.breadth ?? 0;
  const rootLeadSpan = rootLeadBreadth > 0 && right.length > 0 ? rootLeadBreadth + config.siblingGap : rootLeadBreadth;
  const rightSpan = rootLeadSpan + sideSpan(right);
  const totalSpan = Math.max(axis.breadthExtent(rootMetric) + 60, sideSpan(left), rightSpan, LAYOUT.rootHeight + 80);
  const rootY = LAYOUT.topPad + totalSpan / 2;
  const pos: Record<string, LayoutNodePosition> = {
    [displayRootId]: { x: rootX, y: rootY, depth: 0, w: rootMetric.w, h: rootMetric.h, fontSize: rootMetric.fontSize, labelLines: rootMetric.labelLines },
  };
  const order: string[] = [displayRootId];

  function placeSide(nodeId: string, topY: number, direction: -1 | 1, parentX?: number, parentDepthExtent?: number, parentLeadDepth = 0): number {
    if (!metrics[nodeId]) return LAYOUT.leafHeight;
    const depth = Math.max(1, depthOf[nodeId] ?? 1);
    const span = subtreeSpanForLayout(nodeId, graph.childrenOf, metrics, spanCache, axis.breadthExtent, config.siblingGap);
    const metric = metrics[nodeId]!;
    const centerY = topY + span / 2;
    const depthWidth = depthMaxExtent[depth] ?? axis.depthExtent(metric);
    const alignedX = direction > 0
      ? rightXByDepth[depth] ?? (rootX + axis.depthExtent(rootMetric) + config.columnGap)
      : (leftXByDepth[depth] ?? (rootX - config.columnGap - depthWidth)) + Math.max(0, depthWidth - axis.depthExtent(metric));
    const x = config.mode === "tree" && depthAlign === "packed" && parentX !== undefined && parentDepthExtent !== undefined
      ? direction > 0
        ? parentX + parentDepthExtent + parentLeadDepth + config.columnGap
        : parentX - parentLeadDepth - config.columnGap - axis.depthExtent(metric)
      : alignedX;
    pos[nodeId] = {
      x,
      y: centerY,
      depth,
      w: metric.w,
      h: metric.h,
      fontSize: metric.fontSize,
      labelLines: metric.labelLines,
      branchSide: direction > 0 ? "right" : "left",
      branchPortSide: direction > 0 ? "right" : "left",
    };
    order.push(nodeId);
    const children = graph.childrenOf(nodeId);
    const childrenSpan = children.reduce((sum, childId, index) => (
      sum
      + subtreeSpanForLayout(childId, graph.childrenOf, metrics, spanCache, axis.breadthExtent, config.siblingGap)
      + (index > 0 ? config.siblingGap : 0)
    ), 0);
    const leadBreadth = metric.lead?.breadth ?? 0;
    let cursorY = topY + (span - childrenSpan) / 2;
    if (leadBreadth > 0 && children.length > 0) cursorY = topY + leadBreadth + config.siblingGap;
    recordLead(leads, axis, nodeId, x, topY, centerY, metric, children.length, direction);
    children.forEach((childId, i, arr) => {
      const childSpan = placeSide(childId, cursorY, direction, x, axis.depthExtent(metric), metric.lead?.depth ?? 0);
      cursorY += childSpan;
      if (i < arr.length - 1) cursorY += config.siblingGap;
    });
    return span;
  }

  const placeGroup = (ids: string[], direction: -1 | 1, topY: number, leadDepth: number): void => {
    let cursorY = topY;
    ids.forEach((childId, index) => {
      const span = placeSide(childId, cursorY, direction, rootX, axis.depthExtent(rootMetric), leadDepth);
      cursorY += span + (index < ids.length - 1 ? sideGap : 0);
    });
  };
  placeGroup(left, -1, rootY - sideSpan(left) / 2, 0);
  const rightTop = rootY - rightSpan / 2;
  recordLead(leads, axis, displayRootId, rootX, rightTop, rootY, rootMetric, right.length, 1);
  placeGroup(right, 1, rightTop + rootLeadSpan, rootLeadDepth);

  return finishTreeResult(pos, order, leads);
}

function buildTimelineLayout(
  graph: VisibleLayoutGraph,
  ctx: MeasuredTreeContext,
  bifurcated: boolean,
): LayoutResult {
  const { displayRootId, metrics, depthOf, config, axis } = ctx;
  const rootMetric = metrics[displayRootId] || { w: 280, h: LAYOUT.rootHeight };
  const rootX = LAYOUT.leftPad;
  const axisY = LAYOUT.topPad + 300;
  const pos: Record<string, LayoutNodePosition> = {
    [displayRootId]: { x: rootX, y: axisY, depth: 0, w: rootMetric.w, h: rootMetric.h, fontSize: rootMetric.fontSize, labelLines: rootMetric.labelLines },
  };
  const order: string[] = [displayRootId];
  const rootChildren = graph.childrenOf(displayRootId);
  const stepX = Math.max(config.space === "tight" ? 190 : 260, config.columnGap + 120);

  /**
   * The first child stands 92 from its parent and each next one 72 further. A box that needs more room gets
   * it, and a child starts only where the whole branch before it ends. Returns the end of this branch,
   * as its distance from the axis.
   */
  function placeDescendants(
    nodeId: string,
    baseX: number,
    baseY: number,
    sign: -1 | 1,
    depthDirection: -1 | 1,
  ): number {
    const base = (baseY - axisY) * sign;
    let end = base + axis.breadthExtent(metrics[nodeId]!) / 2;
    let row = base + 20;
    graph.childrenOf(nodeId).forEach((childId) => {
      const metric = metrics[childId];
      if (!metric) return;
      const x = depthDirection > 0 ? baseX + 54 : baseX - 54 - metric.w;
      row = Math.max(row + 72, end + 8 + axis.breadthExtent(metric) / 2);
      const y = axisY + sign * row;
      pos[childId] = { x, y, depth: depthOf[childId] ?? 1, w: metric.w, h: metric.h, fontSize: metric.fontSize, labelLines: metric.labelLines };
      order.push(childId);
      end = placeDescendants(childId, x, y, sign, depthDirection);
    });
    return end;
  }

  rootChildren.forEach((childId, index) => {
    const metric = metrics[childId];
    if (!metric) return;
    const depthDirection: -1 | 1 = bifurcated && index % 2 === 1 ? -1 : 1;
    const x = depthDirection > 0
      ? rootX + rootMetric.w + config.columnGap + Math.floor(index / 2) * stepX
      : rootX - config.columnGap - metric.w - Math.floor(index / 2) * stepX;
    const sign: -1 | 1 = index % 2 === 0 ? -1 : 1;
    const y = axisY + sign * 132;
    pos[childId] = { x, y, depth: depthOf[childId] ?? 1, w: metric.w, h: metric.h, fontSize: metric.fontSize, labelLines: metric.labelLines };
    order.push(childId);
    placeDescendants(childId, x, y, sign, depthDirection);
  });

  const bounds = finalizeLayoutBounds(pos, order);
  return { pos, order, totalHeight: bounds.totalHeight, totalWidth: bounds.totalWidth };
}

function treeDirectionConfig(direction: LayoutDirection = "right"): {
  spread: StructuredLayoutConfig["spread"];
  bifurcated: boolean;
  orientation?: CardinalLayoutDirection;
} {
  switch (direction) {
    case "left/right": return { spread: "both", bifurcated: true };
    case "left": return { spread: "right", bifurcated: false, orientation: "left" };
    case "right": return { spread: "right", bifurcated: false };
    case "up/down": return { spread: "both", bifurcated: true, orientation: "down" };
    case "up": return { spread: "right", bifurcated: false, orientation: "up" };
    case "down": return { spread: "right", bifurcated: false, orientation: "down" };
  }
}

function scatterSeedCenter(): { x: number; y: number } {
  return { x: LAYOUT.leftPad + 620, y: LAYOUT.topPad + 390 };
}

function scatterFontSizeFor(radius: number): number {
  return Math.max(12, Math.min(36, Math.round(radius * 0.42)));
}

function scatterSeedPositionsFromGraph(
  rootId: string,
  ids: string[],
  depthOf: Record<string, number>,
  childrenOf: (id: string) => string[] = () => [],
  edgeLength = DEFAULT_SCATTER_EDGE_LENGTH,
): Record<string, { x: number; y: number }> {
  const center = scatterSeedCenter();
  const idSet = new Set(ids);
  const visibleChildrenForSeed = (nodeId: string): string[] =>
    childrenOf(nodeId).filter((childId) => idSet.has(childId));
  const childLeafCount = new Map<string, number>();
  const leafCount = (nodeId: string): number => {
    const cached = childLeafCount.get(nodeId);
    if (cached != null) return cached;
    const children = visibleChildrenForSeed(nodeId);
    const count = children.length ? children.reduce((sum, childId) => sum + leafCount(childId), 0) : 1;
    childLeafCount.set(nodeId, count);
    return count;
  };

  const yByNode: Record<string, number> = {};
  const assignBreadth = (nodeId: string, top: number): number => {
    const children = visibleChildrenForSeed(nodeId);
    if (!children.length) {
      yByNode[nodeId] = top;
      return top + edgeLength * 0.76;
    }
    let cursor = top;
    children.forEach((childId) => {
      cursor = assignBreadth(childId, cursor);
    });
    yByNode[nodeId] = (yByNode[children[0]!]! + yByNode[children[children.length - 1]!]!) / 2;
    return cursor;
  };
  const totalBreadth = leafCount(rootId) * edgeLength * 0.76;
  assignBreadth(rootId, center.y - totalBreadth / 2);

  const rankPeers: Record<number, string[]> = {};
  ids.forEach((nodeId) => {
    const depth = depthOf[nodeId] ?? 0;
    if (!rankPeers[depth]) rankPeers[depth] = [];
    rankPeers[depth]!.push(nodeId);
  });

  const seeded: Record<string, { x: number; y: number }> = {};
  ids.forEach((nodeId) => {
    const depth = depthOf[nodeId] ?? 0;
    const peers = rankPeers[depth] || [];
    const peerIndex = Math.max(0, peers.indexOf(nodeId));
    const siblingNudge = ((peerIndex % 3) - 1) * 12;
    seeded[nodeId] = {
      x: center.x + (depth - 1) * edgeLength * 1.26,
      y: (yByNode[nodeId] ?? center.y) + siblingNudge,
    };
  });
  if (ids.includes(rootId)) {
    seeded[rootId] = {
      x: center.x - edgeLength * 1.18,
      y: yByNode[rootId] ?? center.y,
    };
  }
  return seeded;
}

export function layout(
  visibleGraph: VisibleLayoutGraph,
  boxSizes: Record<string, LayoutNodeMetric>,
  mode: LayoutModeInput,
  options: LayoutOptions = {},
): LayoutResult {
  const canonicalMode = normalizeLayoutMode(mode);
  if (canonicalMode === "Lane") {
    if (!options.laneResult) throw new Error("Lane layout result is required; use the shared Lane strategy.");
    return options.laneResult;
  }
  const legacyBalancedTree = mode === "mindmap" || mode === "balanced-tree" || options.structuredMode === "balanced-tree";
  const normalizedOptions = legacyBalancedTree && options.direction === undefined
    ? { ...options, direction: "left/right" as const }
    : options;
  const displayRootId = normalizedOptions.displayRootId || visibleGraph.nodeIds[0] || "";
  const displayRootExists = Boolean(displayRootId && boxSizes[displayRootId]);

  if (canonicalMode === "Radial") {
    return settleRadialLayout(prepareRadialLayout(visibleGraph, boxSizes, displayRootId, normalizedOptions.space));
  }

  if (canonicalMode === "Disperse" && visibleGraph.nodeIds.length > 0) {
    const result = layoutDisperse({
      nodeIds: visibleGraph.nodeIds,
      childrenOf: visibleGraph.childrenOf,
      graphLinks: visibleGraph.graphLinks,
    }, boxSizes, {
      displayRootId,
      ...disperseOptions(normalizedOptions.disperse),
      subtype: normalizedOptions.disperse?.subtype || "force",
      space: normalizedOptions.space,
      collapsedNodeIds: normalizedOptions.disperse?.collapsedNodeIds,
      superNodeFootprint: normalizedOptions.disperse?.superNodeFootprint,
      edgeAggregation: normalizedOptions.disperse?.edgeAggregation,
      savedPositions: Object.fromEntries(Object.entries(normalizedOptions.surfaceNodeViews || {}).flatMap(([id, node]) =>
        Number.isFinite(node.x) && Number.isFinite(node.y) ? [[id, { x: Number(node.x), y: Number(node.y) }]] : [],
      )),
    });
    const pos = Object.fromEntries(Object.entries(result.pos).map(([id, position]) => {
      const sourceNodeId = position.sourceNodeId || id;
      const metric = boxSizes[sourceNodeId];
      return [id, {
        ...position,
        labelLines: metric?.labelLines,
        fontSize: metric?.fontSize,
        scatterCollapsedGroup: Boolean(normalizedOptions.scatterCollapsedGroups?.[sourceNodeId]),
      }];
    }));
    return { ...result, pos };
  }

  if (canonicalMode === "System" && displayRootExists) {
    const surfaceNodes = visibleGraph.childrenOf(displayRootId);
    const flowCells = normalizedOptions.flowCells || {};
    const primarySurfaceNodes = surfaceNodes.filter((nodeId) => !flowCells[nodeId]?.isReference);
    const referenceSurfaceNodes = surfaceNodes.filter((nodeId) => flowCells[nodeId]?.isReference);
    const pos: Record<string, LayoutNodePosition> = {};
    const order: string[] = [];
    const colMaxWidth: Record<number, number> = {};
    const rowMaxHeight: Record<number, number> = {};
    const surfaceCells: Record<string, { col: number; row: number }> = {};
    const occupiedRowsByCol: Record<number, Set<number>> = {};
    let maxCol = 0;
    let maxRow = 0;

    surfaceNodes.forEach((nodeId, index) => {
      const metric = boxSizes[nodeId];
      if (!metric || flowCells[nodeId]?.isReference) return;
      const col = flowCells[nodeId]?.col ?? index;
      const occupiedRows = occupiedRowsByCol[col] || new Set<number>();
      let row = flowCells[nodeId]?.row ?? 0;
      while (occupiedRows.has(row)) row += 1;
      occupiedRows.add(row);
      occupiedRowsByCol[col] = occupiedRows;
      surfaceCells[nodeId] = { col, row };
      maxCol = Math.max(maxCol, col);
      maxRow = Math.max(maxRow, row);
      colMaxWidth[col] = Math.max(colMaxWidth[col] ?? 0, metric.w);
      rowMaxHeight[row] = Math.max(rowMaxHeight[row] ?? 0, Math.max(LAYOUT.leafHeight + 18, metric.h + 18));
    });

    const xByCol: Record<number, number> = {};
    let cursorX = LAYOUT.leftPad;
    for (let col = 0; col <= maxCol; col += 1) {
      xByCol[col] = cursorX;
      cursorX += (colMaxWidth[col] ?? 180) + LAYOUT.columnGap;
    }

    const yByRow: Record<number, number> = {};
    let cursorY = LAYOUT.topPad + 132;
    for (let row = 0; row <= maxRow; row += 1) {
      const rowHeight = rowMaxHeight[row] ?? (LAYOUT.leafHeight + 18);
      yByRow[row] = cursorY + rowHeight / 2;
      cursorY += rowHeight + FLOW_SURFACE_ROW_GAP;
    }

    primarySurfaceNodes.forEach((nodeId, index) => {
      const resolvedCell = surfaceCells[nodeId] || { col: flowCells[nodeId]?.col ?? index, row: flowCells[nodeId]?.row ?? 0 };
      const { col, row } = resolvedCell;
      const metric = boxSizes[nodeId]!;
      pos[nodeId] = { x: xByCol[col]!, y: yByRow[row]!, depth: col, w: metric.w, h: metric.h };
      order.push(nodeId);
    });

    if (referenceSurfaceNodes.length > 0) {
      const referenceTop = cursorY + 26;
      let referenceCursorX = LAYOUT.leftPad;
      referenceSurfaceNodes.forEach((nodeId) => {
        const metric = boxSizes[nodeId]!;
        pos[nodeId] = { x: referenceCursorX, y: referenceTop + metric.h / 2, depth: maxCol + 1, w: metric.w, h: metric.h };
        order.push(nodeId);
        referenceCursorX += metric.w + LAYOUT.columnGap;
      });
      cursorY = referenceTop + Math.max(...referenceSurfaceNodes.map((nodeId) => boxSizes[nodeId]!.h)) + FLOW_SURFACE_ROW_GAP;
      cursorX = Math.max(cursorX, referenceCursorX);
    }

    return {
      pos,
      order,
      totalHeight: Math.max(cursorY + LAYOUT.canvasBottomPad, LAYOUT.minCanvasHeight),
      totalWidth: Math.max(cursorX + LAYOUT.canvasRightPad, LAYOUT.minCanvasWidth),
    };
  }

  const structuredMode = normalizeStructuredLayoutMode(mode, normalizedOptions.structuredMode);
  const measuredContext = buildMeasuredTreeContext(displayRootId, structuredMode, visibleGraph, boxSizes, normalizedOptions);
  const treeDirection = treeDirectionConfig(normalizedOptions.direction);
  const directionalContext: MeasuredTreeContext = {
    ...measuredContext,
    config: { ...measuredContext.config, spread: treeDirection.spread },
  };
  if (structuredMode === "logic-chart" && treeDirection.bifurcated) {
    return orientLayoutResult(buildBifurcatedTreeLayout(visibleGraph, directionalContext), treeDirection.orientation);
  }
  if (structuredMode === "timeline") {
    const timelineDirection = timelineDirectionConfig(normalizedOptions.direction);
    return orientLayoutResult(
      buildTimelineLayout(visibleGraph, measuredContext, timelineDirection.bifurcated),
      timelineDirection.orientation,
    );
  }
  const treeResult = treeDirection.bifurcated
    ? buildBifurcatedTreeLayout(visibleGraph, directionalContext)
    : buildRightTreeLayout(visibleGraph, directionalContext);
  return orientLayoutResult(treeResult, treeDirection.orientation);
}
