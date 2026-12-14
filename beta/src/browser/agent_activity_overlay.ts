import { renderAgentCard, type AgentCardData, type AgentLifecycleState } from "../shared/agent_node";
import { readAgentNode } from "../shared/agent_node_data";
import type { LayoutNodePosition, LayoutResult } from "../shared/layout_port";
import { isOrreryActorWorking } from "../shared/orrery_observation";
import type { OrreryActor, OrrerySnapshot } from "../shared/orrery_seam_interface";
import { isScopeRootNode, isWithinScope } from "../shared/scope_plane";
import type { AppState } from "../shared/types";
import { initialLifecycleAnimationMapping, petCatalog, resolvePetSprite } from "./agent_node_assets";
import { mapAgentLineage } from "../shared/agent_pane_lineage";
import type { AgentPaneEntry } from "./agent_pane";
import activityCss from "./agent_activity_overlay.css?inline";

const activityStyle = document.createElement("style");
activityStyle.textContent = activityCss;
document.head.append(activityStyle);

const SVG_NS = "http://www.w3.org/2000/svg";
const ASSIGNMENT_RELATION = "misc:assigned-to";
const ACTOR_ATTRIBUTE = "m3e:orreryActorId";
const CARD_WIDTH = 240;

interface Frame {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

interface Assignment {
  actorId?: string;
  authored: AgentCardData;
  branches: Set<string>;
  frames: Frame[];
}

interface Anchor {
  element: SVGGElement;
  frames: readonly Frame[];
  offsetX: number;
  offsetY: number;
  height: number;
}

const activityLabels: Record<AgentLifecycleState, string> = {
  starting: "起動中",
  thinking: "思考中",
  "tool-running": "ツール実行中",
  "awaiting-user": "ユーザー待ち",
  blocked: "進行停止",
  idle: "待機中",
  completed: "完了",
  failed: "失敗",
  disconnected: "切断",
  unobservable: "観測不能",
};

function activityState(actor?: OrreryActor): string {
  if (isOrreryActorWorking(actor)) return "作業中";
  if (actor?.observationState !== "observed") return activityLabels.unobservable;
  return actor.lifecycleState ? activityLabels[actor.lifecycleState] : "状態不明";
}

// Providers can put a generated identity in either display field.
const generatedIdentity = /(?:[0-9a-f]{8}-[0-9a-f]{4}-|[0-9a-f]{16,}|^(?:codex|observed|orrery|agmsg|term)[-_:])/i;
function runtimeName(actor: OrreryActor): string {
  return actor.name && actor.name !== actor.externalId && !generatedIdentity.test(actor.name)
    ? actor.name : actor.kind === "human" ? "参加者" : "AI agent";
}

const genericWorkTitles = new Set([
  ...Object.keys(activityLabels), ...Object.values(activityLabels),
  "作業中", "状態不明", "working", "running", "ready", "unknown",
  "稼働中（Herdr）".toLowerCase(), "状態不明（Herdr）".toLowerCase(),
]);

function observedWorkTitle(actor?: OrreryActor): string | undefined {
  if (actor?.observationState !== "observed") return;
  const title = actor.title?.trim();
  if (!title || generatedIdentity.test(title) || genericWorkTitles.has(title.toLowerCase())) return;
  const nonWorkTitles = [actor.name, actor.backend, actor.id, actor.externalId, actor.nativeSessionRef, actor.rawState];
  if (nonWorkTitles.some(value => value?.trim().toLowerCase() === title.toLowerCase())) return;
  return title;
}

function positionFrame(position: LayoutNodePosition): Frame {
  return {
    left: position.x, right: position.x + position.w,
    top: position.y - position.h / 2, bottom: position.y + position.h / 2,
  };
}

function assignmentFrame(state: AppState, rootId: string, layout: LayoutResult, visible: ReadonlySet<string>): Frame | null {
  const scope = isScopeRootNode(state.rootId, state.nodes[rootId]);
  const visited = new Set<string>();
  const pending = [rootId];
  let bounds: Frame | null = null;
  while (pending.length) {
    const id = pending.pop()!;
    const node = state.nodes[id];
    if (!node || visited.has(id)) continue;
    visited.add(id);
    if (scope && !isWithinScope(state.nodes, state.rootId, id, rootId)) continue;
    const position = layout.pos[id];
    if (position && visible.has(id)) {
      const frame = positionFrame(position);
      if (bounds) {
        bounds.left = Math.min(bounds.left, frame.left);
        bounds.top = Math.min(bounds.top, frame.top);
        bounds.right = Math.max(bounds.right, frame.right);
        bounds.bottom = Math.max(bounds.bottom, frame.bottom);
      } else bounds = frame;
    }
    for (const child of node.children) {
      if (state.nodes[child]?.parentId === id) pending.push(child);
    }
  }
  return bounds;
}

/** Presentation only. The overlay never joins the authoring scene or its hit testing. */
export class AgentActivityOverlay {
  private readonly svg = document.createElementNS(SVG_NS, "svg");
  private readonly frames = document.createElementNS(SVG_NS, "g");
  private readonly badges = document.createElementNS(SVG_NS, "g");
  private assignments: Assignment[] = [];
  private paneAnchors = new Set<Assignment>();
  private mapId = "";
  private layout: LayoutResult | null = null;
  private nodes: AppState["nodes"] = {};
  private visible: ReadonlySet<string> = new Set();
  private snapshot: OrrerySnapshot | null = null;
  private anchors: Anchor[] = [];
  private viewport = { x: 0, y: 0, zoom: 1 };
  private size = { width: 0, height: 0 };

  constructor(board: HTMLElement, private readonly updateAgentPane: (entries: readonly AgentPaneEntry[]) => void) {
    this.svg.id = "agent-activity-overlay";
    this.svg.setAttribute("role", "img");
    this.svg.setAttribute("aria-label", "AI agent の活動と担当範囲");
    this.frames.classList.add("agent-node");
    this.badges.classList.add("agent-node");
    this.svg.append(this.frames, this.badges);
    board.append(this.svg);
    new ResizeObserver(([entry]) => {
      this.size = entry.contentRect;
      this.place();
    }).observe(board);
  }

  updateMap(mapId: string, state: AppState, layout: LayoutResult, visible: ReadonlySet<string>,
    agentNodeIds: ReadonlySet<string>, scopeRootId = state.rootId): boolean {
    this.mapId = mapId;
    this.nodes = state.nodes;
    this.layout = layout;
    this.visible = visible;
    const bindings = new Map<string, Assignment>();
    const scopeFrames = new Map<string, Frame | null>();
    for (const id of agentNodeIds) {
      const source = state.nodes[id];
      const authored = readAgentNode(source);
      if (authored) bindings.set(id, {
        actorId: source.attributes?.[ACTOR_ATTRIBUTE], authored, branches: new Set(), frames: [],
      });
    }
    for (const relation of Object.values(state.links ?? {})) {
      if (relation.relationType !== ASSIGNMENT_RELATION || !state.nodes[relation.targetNodeId]) continue;
      const assignment = bindings.get(relation.sourceNodeId);
      if (!assignment) continue;
      const target = relation.targetNodeId;
      assignment.branches.add(state.nodes[target].text);
      if (!scopeFrames.has(target)) scopeFrames.set(target, assignmentFrame(state, target, layout, visible));
      const frame = scopeFrames.get(target);
      if (frame && !assignment.frames.includes(frame)) assignment.frames.push(frame);
    }
    const atRoot = scopeRootId === state.rootId;
    this.assignments = [];
    this.paneAnchors.clear();
    for (const entry of bindings.values()) {
      const participates = Boolean(entry.actorId || entry.branches.size);
      const paneAnchor = atRoot ? participates : entry.frames.length > 0 || visible.has(entry.authored.id);
      if (paneAnchor) this.paneAnchors.add(entry);
      if (participates || paneAnchor) this.assignments.push(entry);
    }
    this.render();
    return this.assignments.some(entry => entry.actorId || entry.branches.size);
  }

  setSnapshot(snapshot: OrrerySnapshot | null): void {
    if (this.snapshot === snapshot) return;
    this.snapshot = snapshot;
    this.render();
  }

  setViewport(x: number, y: number, zoom: number): void {
    this.viewport = { x, y, zoom };
    this.place();
  }

  clear(): void {
    this.mapId = "";
    this.layout = null;
    this.nodes = {};
    this.visible = new Set();
    this.assignments = [];
    this.paneAnchors.clear();
    this.render();
  }

  private render(): void {
    this.frames.replaceChildren();
    this.badges.replaceChildren();
    this.anchors = [];
    this.updateAgentPane(this.renderAssignments());
    this.place();
  }

  private renderAssignments(): AgentPaneEntry[] {
    if (!this.layout) return [];
    const entries: AgentPaneEntry[] = [];
    const actors = new Map((this.snapshot?.actors ?? []).map(actor => [actor.id, actor]));
    const attention = new Set(this.snapshot?.attention.filter(request => request.state === "open").map(request => request.actorId));
    const assignmentOffsets = new Map<Frame, number>();
    const selected = new Map<string, number>();
    const anchors = [...this.paneAnchors].flatMap(entry => entry.actorId ? [entry.actorId] : []);
    const lineage = this.snapshot ? mapAgentLineage(this.snapshot, anchors) : new Map<string, string | null>();
    const listedActors = new Set<string>();
    for (const assignment of this.assignments) {
      const { actorId, authored, branches, frames } = assignment;
      const actor = actorId ? actors.get(actorId) : undefined;
      const name = authored.name || authored.title || "AI agent";
      const working = isOrreryActorWorking(actor);
      const lifecycleState = actor?.observationState === "observed" ? actor.lifecycleState : "unobservable";
      const activity = activityState(actor);
      const focus = actor?.kind === "ai" && actor.observationState === "observed" ? actor.focus : undefined;
      const suffix = `｜担当 ${name}`;
      const paneTitle = (title: string) => title.endsWith(suffix) ? title.slice(0, -suffix.length) : title;
      const focusedNode = focus?.mapId === this.mapId ? this.nodes[focus.nodeId] : undefined;
      if (this.paneAnchors.has(assignment) || (actorId && lineage.has(actorId))) {
        if (actorId) listedActors.add(actorId);
        entries.push({
          key: authored.id, actorId, parent: actorId ? lineage.get(actorId) : null,
          name, state: activity, workTitle: observedWorkTitle(actor), assignments: [...branches].map(paneTitle),
          focus: focusedNode ? paneTitle(focusedNode.text) : undefined,
          lastActiveAt: actor?.lastActiveAt, backend: actor?.backend,
        });
      }
      const color = working ? "normal" : authored.semanticColor ?? "unset";
      const style = `agent-semantic-${color}`;
      const anchor = frames[0];
      let anchorLane = 0;
      for (const frame of frames) {
        this.drawFrame(frame, 14, `${style} activity-assignment-frame`);
        const lane = assignmentOffsets.get(frame) ?? 0;
        assignmentOffsets.set(frame, lane + 1);
        if (frame === anchor) anchorLane = lane;
        this.label(`担当 · ${name}`, style, frame, -8, -7 - lane * 14);
      }
      if (anchor) {
        const sprite = petCatalog.some(pet => pet.id === authored.icon)
          ? resolvePetSprite(authored.icon, working ? "tool-running" : lifecycleState, initialLifecycleAnimationMapping, true) : undefined;
        const rendered = renderAgentCard({
          card: { ...authored, id: `activity-${authored.id}`, icon: sprite ? authored.icon : "", name, title: activity, lifecycleState,
            semanticColor: color, attention: Boolean(actorId && attention.has(actorId)), actorCount: 1, lastActiveAt: actor?.lastActiveAt ?? "" },
          width: CARD_WIDTH, lod: "middle", displayAt: this.snapshot?.generatedAt ?? Date.now(), sprite,
        });
        const badge = this.badge(style, frames, -8, -32 - rendered.bounds.h - anchorLane * (rendered.bounds.h + 8), rendered.bounds.h);
        badge.classList.add("activity-agent-card");
        badge.innerHTML = rendered.svg;
      }
      if (focus?.mapId !== this.mapId || !this.visible.has(focus.nodeId)) continue;
      const position = this.layout.pos[focus.nodeId];
      if (!position) continue;
      const frame = positionFrame(position);
      const offset = selected.get(focus.nodeId) ?? 0;
      selected.set(focus.nodeId, offset + 1);
      this.drawFrame(frame, 4 + 3 * offset, `${style} activity-focus-frame`);
      this.label(`主選択 · ${name}`, style, frame, 2, 15 * offset - 10, "activity-focus-label");
    }
    for (const [id, parent] of lineage) {
      if (listedActors.has(id)) continue;
      const actor = actors.get(id);
      if (!actor) continue;
      const focus = actor.focus?.mapId === this.mapId ? this.nodes[actor.focus.nodeId] : undefined;
      entries.push({
        key: id, actorId: id, parent, runtimeOnly: true, name: runtimeName(actor), state: activityState(actor),
        title: actor.title && !generatedIdentity.test(actor.title) && actor.title !== actor.name ? actor.title : undefined,
        assignments: [], focus: focus?.text, lastActiveAt: actor.lastActiveAt, backend: actor.backend,
      });
    }
    return entries.sort((left, right) => left.name.localeCompare(right.name, "ja"));
  }

  private drawFrame(frame: Frame, padding: number, classes: string): void {
    const rect = document.createElementNS(SVG_NS, "rect");
    rect.setAttribute("class", classes);
    rect.setAttribute("x", String(frame.left - padding));
    rect.setAttribute("y", String(frame.top - padding));
    rect.setAttribute("width", String(frame.right - frame.left + 2 * padding));
    rect.setAttribute("height", String(frame.bottom - frame.top + 2 * padding));
    rect.setAttribute("rx", "6");
    this.frames.append(rect);
  }

  private badge(classes: string, frames: readonly Frame[], offsetX: number, offsetY: number, height = 0): SVGGElement {
    const group = document.createElementNS(SVG_NS, "g");
    group.setAttribute("class", classes);
    this.anchors.push({ element: group, frames, offsetX, offsetY, height });
    this.badges.append(group);
    return group;
  }

  private label(name: string, classes: string, frame: Frame, offsetX: number, offsetY: number, kind = "activity-assignment-label"): void {
    const label = document.createElementNS(SVG_NS, "text");
    label.setAttribute("class", `activity-label ${kind}`);
    label.textContent = name;
    this.badge(classes, [frame], offsetX, offsetY).append(label);
  }

  private place(): void {
    const { x, y, zoom } = this.viewport;
    this.frames.setAttribute("transform", `translate(${x} ${y}) scale(${zoom})`);
    const { width, height } = this.size;
    const overlapsViewport = (frame: Frame) => x + frame.right * zoom >= 0 && x + frame.left * zoom <= width
      && y + frame.bottom * zoom >= 0 && y + frame.top * zoom <= height;
    const leftMargin = Math.min(72, width / 8);
    const topMargin = Math.min(74, height / 8);
    for (const anchor of this.anchors) {
      const frame = anchor.frames.find(overlapsViewport);
      if (!frame) {
        anchor.element.setAttribute("visibility", "hidden");
        continue;
      }
      anchor.element.removeAttribute("visibility");
      const left = Math.max(leftMargin, Math.min(width - CARD_WIDTH - 12, x + frame.left * zoom + anchor.offsetX));
      const top = Math.max(topMargin, Math.min(height - anchor.height - 12, y + frame.top * zoom + anchor.offsetY));
      anchor.element.setAttribute("transform", `translate(${left} ${top})`);
    }
  }
}
