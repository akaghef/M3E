import { browserUrlPath } from "../shared/m3e_url";
import type { Theme } from "../shared/design_tokens";
import type { AppState } from "../shared/types";
import type { LayoutResult, LayoutNodePosition } from "../shared/layout_port";
import { projectOrreryMap, type OrreryMapProjection } from "../shared/orrery_map";
import { formatOrreryDisplayTime, formatOrreryRelationEvidence, formatOrreryRequestLine, orreryActorHasOpenRequest, orreryMessageText, selectOrreryRequestDisplay, validateOrrerySnapshot } from "../shared/orrery_observation";
import { OrreryFold, type OrreryDeltaFrame, type OrreryPosition } from "../shared/orrery_fold";
import type { OrrerySnapshot, OrreryTransportEvidence } from "../shared/orrery_seam_interface";
import { renderAgentCard } from "../shared/agent_card";
import { createOtForce } from "../shared/ot_force";
import type { ForceSimulation, ForceParameters } from "../shared/force_seam_interface";
import type { AgentPaintPayload } from "../rendering/paint_payloads";
import type { PaintCommand } from "../rendering/webgl_scene_tiles";
import { circlePath, fontCss, paintStyle, pathCommand, pointOnPath, roundRectPath, textCommand } from "../rendering/paint_factory";

interface NetworkHost {
  board: HTMLElement;
  canvas: SVGSVGElement;
  toolbar: HTMLElement | null;
  render(): void;
  fit(): void;
  cycleFit(reverse: boolean): void;
  point(x: number, y: number): { x: number; y: number };
  observe?(snapshot: OrrerySnapshot | null): void;
  /** Paint-scene hit. Only a runtime id is consumed; authoring hits fall through. */
  directHit?(event: Event): { nodeId?: string; linkId?: string } | null;
  edgePath?(linkId: string): string | null;
}
const escape = (value: string): string => value.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]!));

/** Runtime-only owner: never receives persistence, authoring commands, or undo access. */
export class OrreryNetwork {
  enabled = false;
  private snapshot: OrrerySnapshot | null = null;
  private projection: OrreryMapProjection | null = null;
  private simulation: ForceSimulation | null = null;
  private positions = new Map<string, { x: number; y: number; pinned: boolean }>();
  private signature = "";
  private selected: string | null = null;
  private drag: { pointer: number; x: number; y: number } | null = null;
  private frame = 0;
  private stream: EventSource | null = null;
  private fold: { state: OrreryFold; at: OrreryPosition } | null = null;
  private canvasObservation = false;
  private liveView?: (snapshot: OrrerySnapshot | null, connected: boolean) => void;
  private observationAvailable = false;
  private abort: AbortController | null = null;
  private generation = 0;
  private pending: OrrerySnapshot | null = null;
  private transport = "disabled";
  private parameters: Partial<ForceParameters> = {};
  private flowReady = false;
  private flows: Array<{ linkId: string; t0: number }> = [];
  private flowFrame = 0;
  private readonly toggle = document.createElement("button");
  private readonly panel = document.createElement("aside");
  private readonly status = document.createElement("span");
  private readonly detail = document.createElement("pre");
  private readonly tune = document.createElement("details");

  get selectedNodeId(): string | null { return this.enabled ? this.selected : null; }

  constructor(private readonly host: NetworkHost) {
    this.toggle.id = "orrery-network-toggle";
    this.toggle.textContent = "Map + Network";
    this.toggle.title = "マップに通信を重ねて表示";
    this.toggle.type = "button";
    this.toggle.className = "wb-pill";
    this.toggle.setAttribute("aria-pressed", "false");
    this.toggle.addEventListener("click", () => this.setEnabled(!this.enabled));
    const mountToggle = (): void => {
      const slot = document.getElementById("orrery-network-control-slot");
      (slot ?? host.toolbar ?? host.board.parentElement)?.append(this.toggle);
    };
    window.addEventListener("m3e:orrery-control-slot-ready", mountToggle);
    mountToggle();
    this.panel.id = "orrery-network-panel";
    this.panel.hidden = true;
    this.panel.setAttribute("aria-label", "NETWORK runtime observation");
    this.status.id = "orrery-network-status";
    this.status.setAttribute("role", "status");
    this.detail.id = "orrery-network-detail";
    const close = document.createElement("button");
    close.textContent = "Clear runtime selection";
    close.addEventListener("click", () => { this.selected = null; this.updateDetail(); host.render(); });
    const unavailable = document.createElement("button");
    unavailable.textContent = "Send instruction — unavailable";
    unavailable.disabled = true;
    unavailable.title = "No owner command adapter is configured. No instruction has been sent.";
    const summary = document.createElement("summary");
    summary.textContent = "Tune runtime force";
    this.tune.append(summary);
    for (const [key, min, max, value] of [["repulsion", 200, 20000, 2600], ["length", 40, 400, 110]] as const) {
      const label = document.createElement("label");
      label.textContent = `${key} `;
      const input = document.createElement("input");
      input.type = "range"; input.min = String(min); input.max = String(max); input.value = String(value);
      input.setAttribute("aria-label", `NETWORK ${key}`);
      input.addEventListener("input", () => {
        this.parameters[key] = Number(input.value);
        this.simulation?.setParameters(this.parameters); this.wake();
      });
      label.append(input); this.tune.append(label);
    }
    const reheat = document.createElement("button");
    reheat.textContent = "Reheat";
    reheat.addEventListener("click", () => { this.simulation?.reheat(); this.wake(); });
    const pause = document.createElement("button");
    pause.textContent = "Pause";
    pause.addEventListener("click", () => { this.simulation?.pause(); this.stopFrame(); });
    this.tune.append(reheat, pause);
    const fit = document.createElement("button");
    fit.textContent = "Fit map + NETWORK";
    fit.addEventListener("click", () => host.fit());
    this.panel.append(this.status, this.tune, fit, close, unavailable, this.detail);
    document.body.append(this.panel);
    const style = document.createElement("style");
    style.textContent = `
      #orrery-network-toggle{min-height:32px;padding:0 10px;border-radius:7px;font-weight:650}
      #orrery-network-toggle[aria-pressed="true"]{background:var(--accent-soft);color:var(--accent-ink)}
      #orrery-network-panel{position:fixed;right:16px;bottom:36px;width:min(360px,45vw);max-height:55vh;overflow:auto;background:var(--panel);color:var(--ink);border:1px solid var(--rule);border-radius:10px;padding:12px;z-index:45;font:12px system-ui;box-shadow:var(--shadow-high)}
      #orrery-network-panel[hidden]{display:none} #orrery-network-panel pre{white-space:pre-wrap;overflow-wrap:anywhere;font:12px system-ui} #orrery-network-panel label{display:block} #orrery-network-panel button{margin:5px 4px 5px 0} #orrery-network-status{display:block;font-weight:650}
      [data-orrery-node-id]{cursor:grab;--agent-color:var(--state-unset);--agent-color-ink:var(--state-unset-ink)}
      [data-orrery-node-id].orrery-selected{filter:drop-shadow(0 0 4px var(--accent))}
      [data-orrery-node-id] .agent-card-outer{fill:var(--node);stroke:var(--agent-color);stroke-width:2}
      [data-orrery-node-id] .agent-card-attention{stroke:var(--state-awaiting);stroke-width:3}
      [data-orrery-node-id] .agent-card-surface{fill:var(--tint);stroke:var(--rule)}
      [data-orrery-node-id] text{fill:var(--ink);font-family:system-ui}
      [data-orrery-node-id] .agent-card-rule{stroke:var(--rule)}
      [data-orrery-node-id] .agent-card-pet-placeholder{fill:var(--tint);stroke:var(--rule)}
      [data-orrery-node-id] .agent-card-semantic-dot{fill:var(--agent-color)}
      .orrery-device-boundary{pointer-events:none}
      .orrery-device-boundary rect{fill:none;stroke:var(--state-normal);stroke-width:1.6}
      .orrery-device-boundary[data-orrery-semantic="unset"] rect{stroke:var(--state-unset)}
      .orrery-device-boundary text{fill:var(--ink);font:600 13px system-ui}
      .orrery-flow-mark{fill:var(--state-normal);stroke:var(--state-normal-ink);stroke-width:1;pointer-events:none}
    `;
    document.head.append(style);
    // Capture before legacy authoring listeners. The runtime owner never hands its IDs to them.
    for (const type of ["pointerdown", "pointermove", "pointerup", "pointercancel", "click", "dblclick", "contextmenu"] as const) {
      host.board.addEventListener(type, event => this.pointer(event), true);
    }
    for (const type of ["click", "input", "change", "beforeinput"] as const) {
      document.addEventListener(type, event => {
        if (!this.enabled || !this.selected || !(event.target instanceof Element)) return;
        const target = event.target;
        if (target.closest("#orrery-network-panel,#orrery-network-toggle,.export-wrap,#scatter-normal,#draw-select")) return;
        if (!target.closest('[data-edit-only], [data-pn-mode="active-node"], #v4-add-sticky-btn, #v4-add-decision-btn, #v4-create-draft-btn, #v4-apply-draft-btn, #linear-apply, #linear-text')) return;
        event.preventDefault(); event.stopImmediatePropagation();
        this.status.textContent = "NETWORK · read-only runtime selection — select an authoring node to edit";
      }, true);
    }
    for (const type of ["m3e:ai-append-topics", "m3e:ai-detail-active-node", "m3e:rapid-action-generate"]) {
      window.addEventListener(type, event => {
        if (!this.enabled || !this.selected) return;
        event.preventDefault(); event.stopImmediatePropagation();
        this.status.textContent = "NETWORK · read-only runtime selection — select an authoring node to edit";
      }, true);
    }
    document.addEventListener("keydown", event => {
      if (this.liveView || !this.enabled || !this.selected) return;
      if (event.target instanceof Element && event.target.closest("input,textarea,[contenteditable=true]")) {
        // Keep native input behavior (including range arrows), but never let it
        // reach the Viewer's document-level authoring shortcuts.
        event.stopImmediatePropagation();
        return;
      }
      // Preserve browser-owned shortcuts; runtime selection has no authoring command target.
      if ((event.metaKey || event.ctrlKey) && ["l", "r", "t", "n", "w", "f", "p", "s", "+", "-", "=", "0"].includes(event.key.toLowerCase())) return;
      if (["F5", "F11", "F12", "-", "=", "+", "0", "[", "]"].includes(event.key)) return;
      if (event.altKey && !event.ctrlKey && !event.metaKey && (event.code === "KeyV" || event.key.toLowerCase() === "v")) { event.preventDefault(); event.stopImmediatePropagation(); host.cycleFit(event.shiftKey); return; }
      if (event.key === "Escape") { this.selected = null; this.updateDetail(); host.render(); }
      event.preventDefault(); event.stopImmediatePropagation();
    }, true);
    // The ad hoc view, map overlay and Agent Pane share one EventSource.
    window.addEventListener("m3e:observe-network", event => {
      const { render, signal } = (event as CustomEvent).detail;
      this.liveView = render;
      signal.addEventListener("abort", () => {
        if (this.liveView === render) { this.liveView = undefined; this.syncObservation(); }
      }, { once: true });
      this.syncObservation();
      if (this.snapshot) render(this.snapshot, this.observationAvailable);
    });
    window.addEventListener("pagehide", () => this.disconnect());
    window.addEventListener("pageshow", event => { if (event.persisted) this.syncObservation(); });
    if (new URLSearchParams(location.search).get("network") === "1") this.setEnabled(true);
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.toggle.setAttribute("aria-pressed", String(enabled));
    this.panel.hidden = !enabled;
    this.stopFrame();
    if (this.drag) this.endDrag();
    this.projection = null; this.signature = ""; this.simulation = null; this.selected = null;
    this.syncObservation();
    this.updateDetail();
    // Construction can precede the Viewer's remaining state initialization.
    queueMicrotask(() => this.host.render());
  }

  setCanvasObservation(enabled: boolean): void {
    if (this.canvasObservation === enabled) return;
    this.canvasObservation = enabled;
    this.host.observe?.(enabled && this.observationAvailable ? this.snapshot : null);
    this.syncObservation();
  }

  private syncObservation(): void {
    if (!this.enabled && !this.canvasObservation && !this.liveView) {
      this.disconnect();
      this.snapshot = null;
    } else if (!this.stream) {
      const generation = this.generation;
      this.transport = "connecting";
      // The SSE handshake carries the initial snapshot. Only the legacy overlay
      // and Agent Pane need the separate bootstrap request.
      if (!this.liveView) {
        this.abort = new AbortController();
        void fetch(browserUrlPath("/api/orrery/runtime"), { signal: this.abort.signal }).then(response => {
          if (!response.ok) throw new Error("runtime_unavailable");
          return response.json();
        }).then(snapshot => { if (generation === this.generation && !this.fold) this.accept(validateOrrerySnapshot(snapshot)); }).catch(() => {
          if (generation === this.generation) { this.transport = "unobservable"; this.updateDetail(); }
        });
      }
      // A reconnecting EventSource repeats its last id, so the server continues from that position.
      this.stream = new EventSource(browserUrlPath("/api/orrery/events?changes=1"));
      const invalid = () => {
        this.observationAvailable = false; this.liveView?.(this.snapshot, false);
        this.transport = "invalid observation — last valid state retained"; this.updateDetail();
      };
      this.stream.addEventListener("snapshot", event => {
        if (generation !== this.generation) return;
        try {
          const { data, lastEventId } = event as MessageEvent<string>;
          const snapshot = validateOrrerySnapshot(JSON.parse(data));
          const [epoch = "", seq] = lastEventId.split(":");
          this.fold = { state: OrreryFold.from(snapshot), at: { epoch, seq: Number(seq) } };
          this.accept(snapshot);
        } catch { invalid(); }
      });
      this.stream.addEventListener("delta", event => {
        if (generation !== this.generation) return;
        try {
          const frame = JSON.parse((event as MessageEvent<string>).data) as OrreryDeltaFrame;
          const at = this.fold?.at;
          if (at?.epoch === frame.epoch && frame.seq <= at.seq) return;
          // A gap cannot be filled in place. Start again from a snapshot.
          if (!this.fold || at!.epoch !== frame.epoch || frame.seq !== at!.seq + 1) {
            this.stream?.close(); this.stream = null; this.fold = null; this.syncObservation();
            return;
          }
          this.fold.state.apply(frame.ops, frame);
          this.fold.at = { epoch: frame.epoch, seq: frame.seq };
          this.accept(this.fold.state.snapshot());
        } catch { invalid(); }
      });
      this.stream.onerror = () => {
        if (generation !== this.generation) return;
        this.observationAvailable = false;
        this.host.observe?.(null);
        this.transport = "disconnected — last observation retained";
        this.liveView?.(this.snapshot, false);
        this.updateDetail();
      };
    }
  }

  private disconnect(): void {
    this.generation++; this.abort?.abort(); this.abort = null; this.pending = null;
    this.stream?.close(); this.stream = null; this.fold = null; this.stopFrame(); this.stopFlow();
    this.flowReady = false; this.flows = [];
    this.observationAvailable = false;
    this.host.observe?.(null);
    if (this.drag) this.endDrag();
  }

  private accept(next: OrrerySnapshot): void {
    const newestAt = Math.max(
      this.snapshot ? Date.parse(this.snapshot.generatedAt) : -Infinity,
      this.pending ? Date.parse(this.pending.generatedAt) : -Infinity,
    );
    if (Date.parse(next.generatedAt) < newestAt) return;
    if (this.drag) { this.pending = next; return; }
    const previous = new Set(this.snapshot?.evidence.map(evidence => evidence.id) ?? []);
    this.snapshot = next;
    this.observationAvailable = true;
    this.transport = next.sources.map(source => `${source.hostId}: ${source.state}`).join(" · ") || "no observation source";
    this.liveView?.(next, true);
    if (this.canvasObservation) this.host.observe?.(next);
    if (this.flowReady) this.queueFlows(next.evidence.filter(evidence => !previous.has(evidence.id)));
    this.flowReady = true;
    if (this.enabled) { this.host.render(); this.updateDetail(); this.pumpFlow(); }
  }

  readView(authoring: AppState): AppState {
    if (!this.enabled || !this.snapshot) { this.projection = null; return authoring; }
    try {
      this.projection = projectOrreryMap(authoring, this.snapshot);
      if (this.selected && !this.isRuntimeNode(this.selected) && !this.isRuntimeLink(this.selected)) this.selected = null;
      return this.projection.state;
    } catch {
      this.projection = null; this.transport = "projection unavailable — authoring retained";
      this.stopFrame(); this.updateDetail(); return authoring;
    }
  }
  isRuntimeNode(id: string): boolean { return Boolean(this.projection?.actorByNodeId[id]); }
  isRuntimeLink(id: string): boolean { return Boolean(this.projection?.relationByLinkId[id]); }
  get runtimeNodeIds(): readonly string[] { return this.projection?.runtimeNodeIds ?? []; }

  /** Compose a read-only layout; authoring coordinates remain pinned and never written back. */
  extendLayout(base: LayoutResult): LayoutResult {
    if (!this.enabled || !this.projection?.runtimeNodeIds.length) {
      this.stopFrame(); this.simulation = null; this.signature = ""; return base;
    }
    const ids = this.projection.runtimeNodeIds;
    const signature = JSON.stringify([ids, Object.entries(this.projection.state.links ?? {}).map(([id, link]) => [id, link.sourceNodeId, link.targetNodeId]), base.order.map(id => [id, base.pos[id]?.x, base.pos[id]?.y])]);
    if (signature !== this.signature) {
      this.signature = signature;
      const nodes = base.order.filter(id => base.pos[id]).map(id => {
        const p = base.pos[id];
        return { id, label: id, x: p.x + p.w / 2, y: p.y, w: Math.max(1, p.w), h: Math.max(1, p.h), pinned: true };
      });
      const byHost = new Map<string, string[]>();
      for (const id of ids) {
        const hostId = this.projection!.actorByNodeId[id].provenance.hostId;
        byHost.set(hostId, [...(byHost.get(hostId) ?? []), id]);
      }
      const originX = Math.max(280, base.totalWidth + 200);
      [...byHost.keys()].sort().forEach((hostId, column) => {
        byHost.get(hostId)!.sort().forEach((id, row) => {
          const saved = this.positions.get(id);
          nodes.push({ id, label: this.projection!.actorByNodeId[id].name, x: saved?.x ?? originX + column * 420, y: saved?.y ?? 160 + row * 220, w: 320, h: 160, pinned: saved?.pinned ?? true });
        });
      });
      const links = Object.entries(this.projection.state.links ?? {}).filter(([, link]) => nodes.some(n => n.id === link.sourceNodeId) && nodes.some(n => n.id === link.targetNodeId)).map(([id, link]) => ({ id, source: link.sourceNodeId, target: link.targetNodeId }));
      this.simulation = createOtForce({ nodes, links });
      this.simulation.setParameters(this.parameters); this.wake();
    }
    const result: LayoutResult = { ...base, pos: { ...base.pos }, order: [...base.order, ...ids] };
    for (const node of this.simulation!.snapshot().nodes) {
      if (!this.isRuntimeNode(node.id)) continue;
      result.pos[node.id] = { x: node.x - node.w / 2, y: node.y, w: node.w, h: node.h, depth: 1 };
      result.totalWidth = Math.max(result.totalWidth, node.x + node.w / 2 + 80);
      result.totalHeight = Math.max(result.totalHeight, node.y + node.h / 2 + 80);
    }
    // The initial host grid is axis aligned. Give long links a separate arc
    // so they remain visible and selectable past the intervening cards.
    for (const id of this.projection.runtimeLinkIds) {
      const link = this.projection.state.links?.[id];
      if (!link) continue;
      const a = result.pos[link.sourceNodeId], b = result.pos[link.targetNodeId];
      if (!a || !b) continue;
      if (a.y === b.y && Math.abs(a.x - b.x) > a.w + b.w) {
        link.sourcePort = link.targetPort = a.x < b.x ? "top" : "bottom";
      } else if (a.x === b.x && Math.abs(a.y - b.y) > a.h + b.h) {
        link.sourcePort = link.targetPort = a.y < b.y ? "right" : "left";
      }
    }
    return result;
  }

  drawCard(id: string, position: LayoutNodePosition): string | null {
    const actor = this.projection?.actorByNodeId[id];
    if (!actor) return null;
    const message = orreryMessageText(actor.message ?? "");
    const output = renderAgentCard({ card: {
      id, agentKind: actor.kind, icon: "", realm: actor.provenance.hostId, name: actor.name,
      title: actor.title ?? "", message, model: actor.model ?? actor.backend,
      lifecycleState: actor.observationState === "unobservable" ? "unobservable" : actor.lifecycleState,
      lastActiveAt: actor.lastActiveAt, attention: Boolean(this.snapshot && orreryActorHasOpenRequest(this.snapshot, actor.id)), actorCount: 1,
    }, width: position.w, lod: "near", displayAt: this.snapshot!.generatedAt });
    const originX = position.x;
    const originY = position.y - position.h / 2;
    // Boundary and flow stay siblings of the card. A child rect would enlarge the
    // card's hit box, so a drag aimed at the card would miss it.
    const chrome = this.deviceBoundary(id, actor.provenance.hostId, position) + this.flowMarkup(id, originX, originY);
    return `${chrome}<g data-node-id="${escape(id)}" data-orrery-node-id="${escape(id)}" data-orrery-host="${escape(actor.provenance.hostId)}" class="orrery-runtime-card${this.selected === id ? " orrery-selected" : ""}" transform="translate(${originX},${originY})"><title>${escape(`${actor.name}\n${actor.title ?? ""}\n${message}\n${actor.provenance.hostId}`)}</title>${output.svg}</g>`;
  }

  /** Runtime card fields for the direct painter. Null for authoring nodes. */
  agentPaint(nodeId: string): AgentPaintPayload | null {
    const actor = this.projection?.actorByNodeId[nodeId];
    if (!actor || !this.snapshot) return null;
    return {
      network: true,
      zoom: 1,
      displayAt: this.snapshot.generatedAt,
      frameTime: performance.now(),
      card: {
        id: nodeId,
        agentKind: actor.kind,
        icon: "",
        realm: actor.provenance.hostId,
        name: actor.name,
        title: actor.title ?? "",
        message: orreryMessageText(actor.message ?? ""),
        model: actor.model ?? actor.backend,
        lifecycleState: actor.observationState === "unobservable" ? "unobservable" : actor.lifecycleState,
        lastActiveAt: actor.lastActiveAt,
        attention: orreryActorHasOpenRequest(this.snapshot, actor.id),
        actorCount: 1,
      },
    };
  }

  /** Device boundaries and flow marks in world space. Not placed by a node painter. */
  paintChrome(theme: Theme): PaintCommand[] {
    if (!this.enabled || !this.projection) return [];
    const commands: PaintCommand[] = [];
    for (const frame of this.deviceFrames()) {
      const stroke = theme.states[frame.semantic === "unset" ? "unset" : "normal"].line;
      commands.push(pathCommand(roundRectPath(frame.x, frame.y, frame.w, frame.h, 16), paintStyle({
        fill: "none", stroke, width: 1.6,
      }), { x: frame.x, y: frame.y, width: frame.w, height: frame.h }, { editorBody: false }));
      commands.push(textCommand(frame.hostId, frame.x + 12, frame.y + 16, 13, paintStyle({ fill: theme.ink }), {
        font: fontCss(13, 600), editorBody: false,
      }));
    }
    const now = performance.now();
    const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    for (const flow of this.flows) {
      if (now - flow.t0 >= 8000) continue;
      const t = reduce ? 1 : Math.min(1, (now - flow.t0) / 1100);
      const point = this.edgePoint(flow.linkId, t);
      if (!point) continue;
      commands.push(pathCommand(circlePath(point.x, point.y, 6), paintStyle({
        fill: theme.states.normal.line, stroke: theme.states.normal.ink, width: 1,
      }), { x: point.x - 8, y: point.y - 8, width: 16, height: 16 }, { editorBody: false }));
    }
    return commands;
  }

  /** Device frames and flow dots the canvas paints. Tests read this instead of SVG chrome. */
  chromeRead(): {
    hosts: string[];
    devices: Array<{ hostId: string; x: number; y: number; width: number; height: number }>;
    flows: number;
  } {
    const projection = this.projection;
    const hosts = (projection?.runtimeNodeIds ?? [])
      .map((id) => projection?.actorByNodeId[id]?.provenance.hostId || "")
      .filter((host) => host.length > 0);
    const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    const now = performance.now();
    let flows = 0;
    for (const flow of this.flows) {
      if (now - flow.t0 >= 8000) continue;
      const t = reduce ? 1 : Math.min(1, (now - flow.t0) / 1100);
      if (this.edgePoint(flow.linkId, t)) flows += 1;
    }
    return {
      hosts,
      devices: this.deviceFrames().map((frame) => ({ hostId: frame.hostId, x: frame.x, y: frame.y, width: frame.w, height: frame.h })),
      flows,
    };
  }

  private deviceFrames(): Array<{ hostId: string; semantic: string; x: number; y: number; w: number; h: number }> {
    const projection = this.projection;
    const nodes = this.simulation?.snapshot().nodes;
    if (!projection || !nodes) return [];
    const byHost = new Map<string, string[]>();
    for (const id of projection.runtimeNodeIds) {
      const hostId = projection.actorByNodeId[id]?.provenance.hostId;
      if (!hostId) continue;
      byHost.set(hostId, [...(byHost.get(hostId) ?? []), id]);
    }
    const frames = [];
    for (const [hostId, peers] of byHost) {
      const sorted = [...peers].sort();
      let left = Infinity;
      let top = Infinity;
      let right = -Infinity;
      let bottom = -Infinity;
      for (const peerId of sorted) {
        const node = nodes.find((item) => item.id === peerId);
        if (!node) continue;
        const peerLeft = node.x - node.w / 2;
        const peerTop = node.y - node.h / 2;
        left = Math.min(left, peerLeft);
        top = Math.min(top, peerTop);
        right = Math.max(right, peerLeft + node.w);
        bottom = Math.max(bottom, peerTop + node.h);
      }
      if (!Number.isFinite(left)) continue;
      const pad = 28;
      const header = 22;
      frames.push({
        hostId,
        semantic: hostId === "unknown" ? "unset" : "normal",
        x: left - pad,
        y: top - pad - header,
        w: right - left + pad * 2,
        h: bottom - top + pad * 2 + header,
      });
    }
    return frames;
  }

  private pointer(event: Event): void {
    if (!this.enabled) return;
    const target = event.target instanceof Element ? event.target : null;
    const domId = target?.closest("[data-orrery-node-id]")?.getAttribute("data-orrery-node-id") ?? null;
    const domLink = target?.closest("[data-link-id]")?.getAttribute("data-link-id") ?? null;
    const painted = !domId && !domLink ? this.host.directHit?.(event) ?? null : null;
    // Null, not "", so a relation click keeps the link. "" ?? link stays "".
    const id = domId || (painted?.nodeId && this.isRuntimeNode(painted.nodeId) ? painted.nodeId : null);
    const link = domLink || (painted?.linkId && this.isRuntimeLink(painted.linkId) ? painted.linkId : null);
    if (!id && !(link && this.isRuntimeLink(link)) && !this.drag) {
      if (event.type === "pointerdown" && this.selected) { this.selected = null; this.updateDetail(); }
      return;
    }
    event.preventDefault(); event.stopImmediatePropagation();
    if (event.type === "pointerdown") {
      const pointer = event as PointerEvent;
      this.selected = id ?? link ?? null; this.updateDetail();
      if (id && pointer.button === 0 && this.simulation) {
        const p = this.host.point(pointer.clientX, pointer.clientY);
        this.simulation.beginDrag(id); this.drag = { pointer: pointer.pointerId, ...p };
        this.host.board.setPointerCapture(pointer.pointerId);
      }
      this.host.render();
    } else if (event.type === "pointermove" && this.drag) {
      const pointer = event as PointerEvent;
      if (pointer.pointerId !== this.drag.pointer) return;
      const p = this.host.point(pointer.clientX, pointer.clientY);
      this.simulation?.moveDrag(p.x - this.drag.x, p.y - this.drag.y);
      this.drag.x = p.x; this.drag.y = p.y;
      this.remember(); this.host.render();
    } else if ((event.type === "pointerup" || event.type === "pointercancel") && this.drag) {
      this.endDrag(); this.wake();
    }
  }
  private endDrag(): void {
    if (!this.drag) return;
    if (this.host.board.hasPointerCapture(this.drag.pointer)) this.host.board.releasePointerCapture(this.drag.pointer);
    this.simulation?.endDrag();
    if (this.selected && this.isRuntimeNode(this.selected)) this.simulation?.setPinned(this.selected, true);
    this.drag = null; this.remember();
    if (this.pending && this.enabled) { const pending = this.pending; this.pending = null; this.accept(pending); }
  }
  private remember(): void {
    for (const node of this.simulation?.snapshot().nodes ?? []) if (this.isRuntimeNode(node.id)) this.positions.set(node.id, { x: node.x, y: node.y, pinned: Boolean(node.pinned) });
  }
  private stopFrame(): void { if (this.frame) cancelAnimationFrame(this.frame); this.frame = 0; }
  private wake(): void {
    if (this.frame || !this.enabled) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      if (!this.enabled || !this.simulation || this.drag) return;
      const state = this.simulation.step(); this.panel.dataset.forceStatus = state.status; this.remember(); this.host.render();
      if (state.status === "running") this.wake();
    });
  }
  private deviceBoundary(id: string, hostId: string, position: LayoutNodePosition): string {
    const projection = this.projection;
    const nodes = this.simulation?.snapshot().nodes;
    if (!projection || !nodes) return "";
    const peers = projection.runtimeNodeIds.filter(nodeId => projection.actorByNodeId[nodeId].provenance.hostId === hostId).sort();
    if (peers[0] !== id) return "";
    const selfLeft = position.x;
    const selfTop = position.y - position.h / 2;
    let left = selfLeft, top = selfTop, right = selfLeft + position.w, bottom = selfTop + position.h;
    for (const peerId of peers) {
      if (peerId === id) continue;
      const node = nodes.find(item => item.id === peerId);
      if (!node) continue;
      const peerLeft = node.x - node.w / 2;
      const peerTop = node.y - node.h / 2;
      left = Math.min(left, peerLeft); top = Math.min(top, peerTop);
      right = Math.max(right, peerLeft + node.w); bottom = Math.max(bottom, peerTop + node.h);
    }
    const pad = 28;
    const header = 22;
    const x = left - pad;
    const y = top - pad - header;
    const semantic = hostId === "unknown" ? "unset" : "normal";
    return `<g class="orrery-device-boundary" data-orrery-device="${escape(hostId)}" data-orrery-semantic="${semantic}"><rect x="${x}" y="${y}" width="${right - left + pad * 2}" height="${bottom - top + pad * 2 + header}" rx="16"></rect><text class="orrery-device-label" x="${x + 12}" y="${y + 16}">${escape(hostId)}</text></g>`;
  }
  private queueFlows(fresh: readonly OrreryTransportEvidence[]): void {
    if (!fresh.length || !this.projection) return;
    const now = performance.now();
    for (const evidence of fresh) {
      const relation = this.snapshot?.relations.find(item => item.sourceActorId === evidence.sourceActorId && item.targetActorId === evidence.targetActorId && item.evidenceIds.includes(evidence.id));
      if (!relation) continue;
      this.flows.push({ linkId: `orrery-relation:${encodeURIComponent(relation.id)}`, t0: now });
    }
  }
  private flowMarkup(id: string, originX: number, originY: number): string {
    const first = this.projection?.runtimeNodeIds.slice().sort()[0];
    if (!this.flows.length || id !== first) return "";
    const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    const now = performance.now();
    const marks = this.flows.filter(flow => now - flow.t0 < 8000).map(flow => {
      const t = reduce ? 1 : Math.min(1, (now - flow.t0) / 1100);
      const point = this.edgePoint(flow.linkId, t) ?? { x: originX, y: originY };
      return `<circle class="orrery-flow-mark" data-orrery-flow="1" r="6" cx="${point.x}" cy="${point.y}"></circle>`;
    });
    return marks.join("");
  }
  private edgePoint(linkId: string, t: number): { x: number; y: number } | null {
    const edge = this.host.canvas.querySelector<SVGGraphicsElement>(`.graph-link[data-link-id="${CSS.escape(linkId)}"]`);
    if (!edge) {
      const d = this.host.edgePath?.(linkId);
      return d ? pointOnPath(d, t) : null;
    }
    if (edge instanceof SVGLineElement) {
      const x1 = edge.x1.baseVal.value, y1 = edge.y1.baseVal.value, x2 = edge.x2.baseVal.value, y2 = edge.y2.baseVal.value;
      return { x: x1 + (x2 - x1) * t, y: y1 + (y2 - y1) * t };
    }
    const geometry = edge as SVGGeometryElement;
    if (typeof geometry.getTotalLength !== "function") return null;
    const length = geometry.getTotalLength();
    if (!length) return null;
    const point = geometry.getPointAtLength(length * t);
    return { x: point.x, y: point.y };
  }
  private stopFlow(): void { if (this.flowFrame) cancelAnimationFrame(this.flowFrame); this.flowFrame = 0; }
  private pumpFlow(): void {
    if (this.flowFrame || !this.flows.length || !this.enabled) return;
    this.flowFrame = requestAnimationFrame(() => {
      this.flowFrame = 0;
      const now = performance.now();
      this.flows = this.flows.filter(flow => now - flow.t0 < 8000);
      if (!this.flows.length || !this.enabled) return;
      this.host.render();
      this.pumpFlow();
    });
  }
  private updateDetail(): void {
    this.status.textContent = `NETWORK · ${this.transport}`;
    const actor = this.projection?.actorByNodeId[this.selected ?? ""];
    const relation = this.projection?.relationByLinkId[this.selected ?? ""];
    if (actor) {
      const attention = this.snapshot?.attention.filter(a => a.actorId === actor.id && a.state === "open") ?? [];
      const requests = this.snapshot ? selectOrreryRequestDisplay(this.snapshot) : { shown: [], denied: [] };
      const requestLines = [
        ...requests.shown.filter(item => item.screenActorId === actor.id).map(formatOrreryRequestLine),
        ...requests.denied.filter(item => item.screenActorId === actor.id).map(item => `Actor identity denied (${item.reason}).`),
      ];
      const observed = formatOrreryDisplayTime(actor.provenance.observedAt);
      this.detail.textContent = [`${actor.name} (${actor.kind === "human" ? "human" : "AI agent"})`, actor.title, orreryMessageText(actor.message ?? ""), `State: ${actor.lifecycleState ?? "unknown"} · raw: ${actor.rawState}`, `Observation: ${actor.observationState}`, `Device: ${actor.provenance.hostId}`, observed ? `Observed: ${observed}` : "", ...attention.map(a => `Attention: ${a.text}`), ...requestLines, "Runtime observation — read only. Drag pins this runtime card for this page session."].filter(Boolean).join("\n\n");
    } else if (relation && this.snapshot) {
      const evidence = formatOrreryRelationEvidence(this.snapshot, relation);
      this.detail.textContent = [`Relation: ${relation.type}`, evidence, evidence === "No transport evidence is available." ? "" : "Delivery evidence is not verified completion."].filter(Boolean).join("\n\n");
    } else this.detail.textContent = "Select a runtime card or relation for observation and evidence. Authoring content remains independently editable.";
  }
}
