import type { GraphLink, TreeNode } from "../shared/types";
import type { LayoutNodePosition, LayoutResult } from "../shared/layout_port";
import { ownsBox, resolvePainter, type NodeDerivedValue } from "../rendering/node_draw_registry";
import { branchColor } from "../shared/design_tokens";
import type { DirectTheme } from "../rendering/paint_factory";
import type { DirectAnnotation, DirectEdge, DirectNode, DirectSceneRequest } from "../rendering/direct_types";
import { componentKind, tabularProps } from "../rendering/component_kind";
import { latexOf } from "../rendering/latex_paint";
import { tableModelFromChildren } from "../rendering/tabular_paint";
import type { AgentPaintPayload, FolderPreviewPayload } from "../rendering/paint_payloads";
import type { PaintContext } from "../rendering/paint_context";
import type { TableViewChild } from "./table_view";
import { resolveNodeDetailsPreview } from "../shared/node_details_preview";

export interface DirectCollectHooks {
  stateNodes: Record<string, TreeNode>;
  links: Record<string, GraphLink>;
  layout: LayoutResult;
  scatter: boolean;
  displayRootId: string;
  theme: DirectTheme;
  selectedIds: ReadonlySet<string>;
  primaryId: string;
  dropTargetId: string | null;
  collapsedIds: ReadonlySet<string>;
  selectedLinkId: string | null;
  nodeHitHeight: number;
  label(node: TreeNode): string;
  children(id: string): string[];
  inScope(id: string): boolean;
  runtime(id: string): boolean;
  parentChild(a: TreeNode, b: TreeNode): boolean;
  scatterRenderId(id: string): string | null;
  normalizeLink(link: GraphLink): GraphLink;
  portal(node: TreeNode): boolean;
  alias(node: TreeNode): DirectNode["alias"];
  lock(id: string): DirectNode["lock"];
  badge(node: TreeNode): string;
  collapsedCount(node: TreeNode): number | undefined;
  styleAttributes(node: TreeNode): Record<string, string | undefined>;
  /** What the painter reads besides the node. Called only when the resolved painter sets fieldContext. */
  fieldContext?(node: TreeNode): PaintContext | undefined;
  scriptNode(id: string): { visible: boolean; color: string | null };
  scriptEdge(source: string, target: string, linkId?: string | null): boolean;
  dimmed(id: string, kind?: "node" | "link"): boolean;
  parentPath(parent: LayoutNodePosition, child: LayoutNodePosition): { d: string; labelX: number; labelY: number; sourceSide?: string; targetSide?: string };
  linkEnds(source: LayoutNodePosition, target: LayoutNodePosition, link: GraphLink): {
    source: { x: number; y: number; side?: string };
    target: { x: number; y: number; side?: string };
  };
  linkPath(source: { x: number; y: number }, target: { x: number; y: number }, wave: number): string;
  linkLabel(source: { x: number; y: number }, target: { x: number; y: number }, wave: number): { x: number; y: number };
  scatterLine(source: LayoutNodePosition, target: LayoutNodePosition): { x1: number; y1: number; x2: number; y2: number; mx: number; my: number };
  onGraph?(key: string, link: GraphLink, source: string, target: string): void;
  onParent?(parent: string, child: string): void;
  annotations: DirectAnnotation[];
  zoom: number;
  /** Σ values of a node whose types or own list define them; undefined otherwise. */
  derived(node: TreeNode): Record<string, NodeDerivedValue> | undefined;
  agentPaint(node: TreeNode): AgentPaintPayload | null;
  preview(id: string, visual: { x: number; y: number; w: number; h: number }, placeH: number): FolderPreviewPayload | null;
  tableChildren(id: string): TableViewChild[];
}

function treeVisual(pos: LayoutNodePosition, nodeHitHeight: number): { x: number; y: number; w: number; h: number } {
  const h = Math.max(nodeHitHeight, pos.h);
  return { x: pos.x, y: pos.y - h / 2, w: pos.w, h };
}

/** The selection frame is drawn around this. Plain text has no edge of its own, so it gets room on the right. */
function treeHit(pos: LayoutNodePosition, isRoot: boolean, own: boolean, nodeHitHeight: number): DirectNode["hit"] {
  const visual = treeVisual(pos, nodeHitHeight);
  if (isRoot) return { ...visual, shape: "rect" };
  return { shape: "rect", x: pos.x - 8, y: visual.y, w: pos.w + (own ? 16 : 36), h: visual.h };
}

function scatterCircle(pos: LayoutNodePosition): { x: number; y: number; w: number; h: number } {
  const r = Math.max(18, pos.w / 2);
  return { x: pos.x, y: pos.y - r, w: r * 2, h: r * 2 };
}

function underTabular(hooks: DirectCollectHooks, id: string): boolean {
  const seen = new Set<string>();
  let current = hooks.stateNodes[id]?.parentId || "";
  while (current && !seen.has(current)) {
    seen.add(current);
    const parent = hooks.stateNodes[current];
    if (!parent) return false;
    if (componentKind(parent.attributes, parent.nodeType || "text") === "tabular") return true;
    current = parent.parentId || "";
  }
  return false;
}

export function collectDirectScene(hooks: DirectCollectHooks): DirectSceneRequest {
  const surface = hooks.scatter ? "scatter" : "tree";
  const pos = hooks.layout.pos;
  const nodes: DirectNode[] = [];
  for (const id of hooks.layout.order) {
    const node = hooks.stateNodes[id];
    const place = pos[id];
    if (!node || !place || (!hooks.scatter && underTabular(hooks, id))) continue;
    if (hooks.scatter && id === hooks.displayRootId) continue;
    const script = hooks.scriptNode(id);
    const isRoot = !hooks.scatter && id === hooks.displayRootId;
    const attributes: Record<string, string | undefined> = { ...node.attributes, ...hooks.styleAttributes(node) };
    if (script.color) attributes["m3e:bg"] = script.color;
    const alias = hooks.alias(node);
    if (alias !== "none") attributes["m3e:alias-state"] = alias;
    const badge = hooks.badge(node);
    if (badge === "scope") attributes["m3e:badge"] = "scope";
    const agent = hooks.agentPaint(node) ?? undefined;
    const rawText = node.text || "";
    const formula = latexOf(rawText);
    const treeFormula = Boolean(formula) && !hooks.scatter;
    const text = treeFormula ? rawText : hooks.label(node);
    const painter = resolvePainter({
      extensions: node.extensions, nodeType: node.nodeType || "text", isRoot, surface,
      id, text, body: node.details || "", attributes, agent,
      fontSize: place.fontSize, width: place.w, height: place.h,
    });
    const own = ownsBox(painter, surface);
    const visual = hooks.scatter
      ? (own ? { x: place.x, y: place.y - place.h / 2, w: place.w, h: place.h } : scatterCircle(place))
      : treeVisual(place, hooks.nodeHitHeight);
    const hit = hooks.scatter
      ? { ...visual, shape: own ? "rect" as const : "circle" as const }
      : treeHit(place, isRoot, own, hooks.nodeHitHeight);
    const kind = componentKind(attributes, node.nodeType || "text");
    const spec = kind === "tabular" ? tabularProps(attributes) : null;
    const table = spec && !hooks.scatter
      ? tableModelFromChildren(hooks.tableChildren(id), spec.density, spec.maxHeight, -20, place.h / 2 + 20 + visual.h / 2)
      : undefined;
    nodes.push({
      id,
      text,
      rawText,
      body: node.details || "",
      hasDetails: Boolean(resolveNodeDetailsPreview(node, hooks.stateNodes)),
      nodeType: node.nodeType || "text",
      extensions: node.extensions ? [...node.extensions] : [],
      attributes,
      labelLines: treeFormula && formula ? [formula.latex] : formula ? [rawText] : (place.labelLines?.length ? place.labelLines : [text]),
      fontSize: place.fontSize || (isRoot ? 42 : hooks.scatter ? 16 : 44),
      visual, hit, surface, isRoot,
      selected: hooks.selectedIds.has(id),
      primary: hooks.primaryId === id,
      relationEndpoint: false,
      alias,
      lock: hooks.lock(id),
      dropTarget: hooks.dropTargetId === id,
      collapsedCount: hooks.collapsedCount(node),
      opacity: hooks.dimmed(id) || !script.visible ? 0.18 : 1,
      layoutHeight: place.h,
      zoom: hooks.zoom,
      table,
      agent,
      preview: hooks.preview(id, visual, place.h) ?? undefined,
      theme: hooks.theme,
      ...((painter.fieldContext && hooks.fieldContext?.(node)) || { derived: hooks.derived(node) }),
    });
  }
  const visible = new Set(nodes.map((node) => node.id));
  const edges: DirectEdge[] = [];
  if (!hooks.scatter) {
    const parentLabels = new Map<string, string>();
    for (const raw of Object.values(hooks.links)) {
      const link = hooks.normalizeLink(raw);
      const label = (link.label || link.relationType || "").trim();
      const source = hooks.stateNodes[link.sourceNodeId];
      const target = hooks.stateNodes[link.targetNodeId];
      if (!label || !source || !target || !hooks.parentChild(source, target)) continue;
      const parentId = target.parentId === source.id ? source.id : source.parentId === target.id ? target.id : "";
      const childId = parentId === source.id ? target.id : parentId === target.id ? source.id : "";
      if (!parentId || !childId) continue;
      const key = `${parentId}->${childId}`;
      const existing = parentLabels.get(key);
      parentLabels.set(key, existing && !existing.split(" / ").includes(label) ? `${existing} / ${label}` : existing || label);
    }
    for (const node of nodes) {
      const place = pos[node.id];
      if (!place) continue;
      const style = hooks.styleAttributes(hooks.stateNodes[node.id]!);
      hooks.children(node.id).forEach((childId, index) => {
        const child = pos[childId];
        if (!child || !visible.has(childId)) return;
        const edgeShown = hooks.scriptEdge(node.id, childId, null);
        if (edgeShown) hooks.onParent?.(node.id, childId);
        const routed = hooks.parentPath(place, child);
        const depth = place.depth || 0;
        const color = style["m3e:edge-color"] || branchColor(hooks.theme, depth + index);
        const dash = style["m3e:edge-style"] === "dashed" ? [10, 6] : style["m3e:edge-style"] === "dotted" ? [3, 3] : [];
        const id = `edge:${node.id}:${childId}`;
        edges.push({
          id, kind: "edge", d: routed.d, sourceNodeId: node.id, targetNodeId: childId, color,
          width: Number(style["m3e:edge-width"]) || 4, dash,
          opacity: hooks.dimmed(node.id) || hooks.dimmed(childId) || !edgeShown ? 0.18 : 1,
          label: (hooks.stateNodes[childId]?.attributes?.["m3e:edge-label"] || "").trim() || parentLabels.get(`${node.id}->${childId}`),
          labelX: routed.labelX, labelY: routed.labelY,
          sourceSide: routed.sourceSide, targetSide: routed.targetSide,
          selected: hooks.selectedLinkId === id,
        });
      });
    }
  }
  const seenLinks = new Set<string>();
  const pairOffsets = new Map<string, number>();
  for (const raw of Object.values(hooks.links)) {
    const link = hooks.normalizeLink(raw);
    const source = hooks.stateNodes[link.sourceNodeId];
    const target = hooks.stateNodes[link.targetNodeId];
    let sourceId = link.sourceNodeId;
    let targetId = link.targetNodeId;
    if (hooks.scatter && (!pos[sourceId] || !pos[targetId])) {
      sourceId = hooks.scatterRenderId(sourceId) || sourceId;
      targetId = hooks.scatterRenderId(targetId) || targetId;
    }
    const sourcePos = pos[sourceId];
    const targetPos = pos[targetId];
    if (!source || !target || !sourcePos || !targetPos) continue;
    if (!visible.has(sourceId) || !visible.has(targetId)) continue;
    if (hooks.parentChild(source, target) || hooks.parentChild(hooks.stateNodes[sourceId] || source, hooks.stateNodes[targetId] || target)) continue;
    if ((!hooks.runtime(source.id) && !hooks.inScope(source.id)) || (!hooks.runtime(target.id) && !hooks.inScope(target.id))) continue;
    if (sourceId === targetId) continue;
    const linkShown = hooks.scriptEdge(sourceId, targetId, link.id);
    // A filtered link stays selectable, but contributes no visible relationship.
    const visibleLink = linkShown && !hooks.dimmed(link.id, "link") && !hooks.dimmed(sourceId) && !hooks.dimmed(targetId);
    const surfaceKey = link.id;
    if (linkShown) hooks.onGraph?.(surfaceKey, link, sourceId, targetId);
    if (seenLinks.has(surfaceKey)) continue;
    seenLinks.add(surfaceKey);
    if (hooks.scatter) {
      const line = hooks.scatterLine(sourcePos, targetPos);
      const label = (link.label || link.relationType || "").trim();
      edges.push({
        id: link.id, kind: "graph-link", relationType: link.relationType, visible: visibleLink,
        d: `M ${line.x1} ${line.y1} L ${line.x2} ${line.y2}`,
        sourceNodeId: sourceId, targetNodeId: targetId,
        color: link.color || hooks.theme.line,
        width: 4,
        label: label || undefined,
        labelX: line.mx, labelY: line.my - 10,
        direction: link.direction || "forward",
        dash: link.style === "dashed" ? [8, 6] : [],
        opacity: (link.style === "soft" ? 0.7 : 0.95) * (visibleLink ? 1 : 0.18),
        selected: hooks.selectedLinkId === link.id,
      });
      continue;
    }
    const pairKey = [sourceId, targetId].sort().join("<->");
    const pairOffset = pairOffsets.get(pairKey) ?? 0;
    pairOffsets.set(pairKey, pairOffset + 1);
    const wave = pairOffset === 0 ? 0 : Math.ceil(pairOffset / 2) * 26 * (pairOffset % 2 === 0 ? -1 : 1);
    const ends = hooks.linkEnds(sourcePos, targetPos, link);
    const sourceNode = hooks.stateNodes[sourceId] || source;
    const targetNode = hooks.stateNodes[targetId] || target;
    const dx = targetPos.x + targetPos.w / 2 - (sourcePos.x + sourcePos.w / 2);
    const dy = targetPos.y - sourcePos.y;
    const horizontal = Math.abs(dx) >= Math.abs(dy);
    if (horizontal && ends.source.side !== "top" && ends.source.side !== "bottom" && ends.target.side !== "top" && ends.target.side !== "bottom") {
      const rightward = dx >= 0;
      if (hooks.portal(sourceNode)) ends.source.x += (rightward ? 1 : -1) * 14;
      if (hooks.portal(targetNode)) ends.target.x += (rightward ? -1 : 1) * 14;
    }
    const d = hooks.linkPath(ends.source, ends.target, wave);
    const labelPoint = hooks.linkLabel(ends.source, ends.target, wave);
    const depth = sourcePos.depth || 0;
    const color = link.color || branchColor(hooks.theme, depth * 31 + (targetPos.depth || 0) * 17 + sourcePos.y + targetPos.y);
    const label = (link.label || link.relationType || "").trim();
    edges.push({
      id: link.id, kind: "graph-link", relationType: link.relationType, visible: visibleLink, d,
      sourceNodeId: sourceId, targetNodeId: targetId, color, width: 3,
      label: label || undefined,
      labelX: labelPoint.x, labelY: labelPoint.y - 12 - Math.abs(wave) * 0.35 - 10,
      direction: link.direction || "forward",
      dash: link.style === "dashed" ? [8, 6] : [],
      opacity: (link.style === "soft" ? 0.7 : 1) * (visibleLink ? 1 : 0.18),
      selected: hooks.selectedLinkId === link.id,
    });
  }
  const groups = hooks.scatter ? (hooks.layout.groups || []).filter((group) => group.w > 0 && group.h > 0).map((group) => ({
    id: group.id, memberIds: [...group.memberIds], x: group.x, y: group.y, w: group.w, h: group.h,
  })) : [];
  return {
    surface, nodes, edges, groups, annotations: hooks.annotations, guide: null, theme: hooks.theme,
    width: hooks.layout.totalWidth, height: hooks.layout.totalHeight,
  };
}
