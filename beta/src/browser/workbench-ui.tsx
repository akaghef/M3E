import { ViewerActions } from "./viewer_actions";
import { browserUrlPath, buildHomePath, detectBrowserBasePath, parseViewerLocation } from "../shared/m3e_url";
import { AUTHORED_COLORS } from "../shared/design_tokens";
import type { NodePresentation } from "../rendering/node_presentation";
import { NodeDetailsCard, NodeOverlay } from "./node_details";
import { ViewerFilterBar, ViewerFilterCount } from "./viewer-filter-bar";
import { RENDER_UPDATE_KEYS, renderUpdateMetrics, renderUpdateRate } from "../rendering/render_update_metrics";
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { hasPrimaryModifier, keyboardPlatform } from "./viewer_keyboard";
import {
  Bell,
  ChevronDown,
  CircleHelp,
  CircleUserRound,
  Cloud,
  Command,
  Eraser,
  Frame,
  Highlighter,
  Home,
  ListTree,
  Lock,
  MousePointer2,
  Moon,
  PanelRight,
  PenLine,
  Presentation,
  SendHorizontal,
  Settings,
  Share2,
  Sparkles,
  Sun,
  Tag,
  TextCursorInput,
  UsersRound,
  Waypoints,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  layoutProgressiveNav,
  type PnLayoutInput,
  type PnNode as SharedPnNode,
  type PnRect,
  type PnSafeZone,
} from "../shared/pn_layout";
import "./workbench-ui.css";
import { NodeAttributionPanel } from "./node_attribution_panel";

type ToolId = "select" | "nodes" | "pen" | "highlighter" | "date" | "eraser" | "note";
const observingNetwork = new URLSearchParams(location.search).get("surface") === "agent-network";
function toggleNetwork() {
  window.dispatchEvent(new Event("m3e:toggle-agent-network"));
}

type ModalId = "settings" | "share" | "help" | "ai" | null;
type ProgressiveSurfaceMode = "tree" | "system" | "scatter" | "logic-chart" | "timeline" | "radial" | "lane";
type ProgressiveLayoutDirection = "left/right" | "left" | "right" | "up/down" | "up" | "down";
type ProgressiveDepthAlign = "aligned" | "packed";
type ProgressiveEdgeRoute = "elbow" | "bezier" | "straight";
type ProgressiveLinkRoute = "simple-bezier" | "orthogonal" | "straight";
type ProgressiveMode = "gui" | "active-node";
type RapidGenerateAction = "detail" | "examples" | "classify" | "related";
type ViewerTheme = "light" | "dark";
/** A hidden button in viewer.html that puts a node type on the selected nodes. */
type NodeTypeButtonId = "component-task" | "component-task-list" | "component-agent";
type ProgressiveNodeId =
  | "gui"
  | "active-root"
  | "lane-surface"
  | "lane-direction"
  | "lane-direction-right"
  | "lane-direction-down"
  | "lane-space"
  | "lane-space-tight"
  | "lane-space-normal"
  | "lane-space-loose"
  | "rapid-expand"
  | "rapid-detail"
  | "rapid-examples"
  | "rapid-classify"
  | "rapid-related"
  | "rapid-summary"
  | "rapid-summary-node"
  | "rapid-summary-subtree"
  | "rapid-keypoints"
  | "rapid-action-items"
  | "rapid-restructure"
  | "rapid-reclassify"
  | "rapid-reorder"
  | "rapid-merge-duplicates"
  | "rapid-split"
  | "rapid-question"
  | "rapid-question-node"
  | "rapid-question-subtree"
  | "rapid-unknowns"
  | "rapid-evidence"
  | "rapid-output"
  | "node-type"
  | NodeTypeButtonId
  | "node-export-json"
  | "node-export-mm"
  | "node-export-vault"
  | "board"
  | "view"
  | "scatter"
  | "annotation"
  | "panel"
  | "layout"
  | "layout-direction"
  | "layout-direction-left-right"
  | "layout-direction-right"
  | "layout-direction-left"
  | "layout-direction-up-down"
  | "layout-direction-down"
  | "layout-direction-up"
  | "layout-space"
  | "layout-space-tight"
  | "layout-space-normal"
  | "layout-space-loose"
  | "layout-depth-align"
  | "layout-depth-aligned"
  | "layout-depth-packed"
  | "layout-edge-route"
  | "layout-edge-elbow"
  | "layout-edge-bezier"
  | "layout-edge-straight"
  | "layout-link-route"
  | "layout-link-simple-bezier"
  | "layout-link-orthogonal"
  | "layout-link-straight"
  | "import"
  | "flash-input"
  | "export-json"
  | "export-mm"
  | "export-vault"
  | "tree"
  | "logic-chart-surface"
  | "logic-chart-direction"
  | "logic-chart-direction-left-right"
  | "logic-chart-direction-left"
  | "logic-chart-direction-right"
  | "logic-chart-direction-up-down"
  | "logic-chart-direction-up"
  | "logic-chart-direction-down"
  | "logic-chart-space"
  | "logic-chart-space-tight"
  | "logic-chart-space-normal"
  | "logic-chart-space-loose"
  | "timeline-surface"
  | "timeline-space"
  | "timeline-space-tight"
  | "timeline-space-normal"
  | "timeline-space-loose"
  | "system"
  | "radial-surface"
  | "agent-network"
  | "scatter-surface"
  | "graph-reading" | "reading-output"
  | "scatter-rank" | "scatter-force" | "scatter-circular" | "scatter-neighbours"
  | "scatter-animate"
  | "scatter-reflow"
  | "scatter-repel"
  | "scatter-repel-weak"
  | "scatter-repel-normal"
  | "scatter-repel-strong"
  | "scatter-length"
  | "scatter-length-short"
  | "scatter-length-normal"
  | "scatter-length-long"
  | "pen"
  | "highlighter"
  | "date"
  | "eraser"
  | "settings"
  | "help";

type ProgressiveNode = {
  id: ProgressiveNodeId;
  label: string;
  hint: string;
  parentId?: ProgressiveNodeId;
  action?: () => void;
  active?: () => boolean;
};

type UiSnapshot = {
  presentation?: NodePresentation;
  mode: string;
  keyboardMode: string;
  surface: string;
  scope: string;
  mapId: string;
  selected: string;
  selectedNodeId: string;
  /** Agent Network only: the selected conversation, which the Inspector then describes. */
  selectedLinkId: string;
  selectedNodeLabel: string;
  nodes: string;
  links: string;
  annotations: string;
  zoom: string;
  status: string;
  cloud: string;
  collab: string;
  displayName: string;
  meetingCardEnabled: boolean;
  meetingCardActive: boolean;
  cameraFollow: boolean;
  joinTokenRequired: boolean;
  savedAt: string;
};

const q = <T extends Element>(selector: string): T | null => document.querySelector<T>(selector);
const byId = <T extends HTMLElement>(id: string): T | null => document.getElementById(id) as T | null;

function clickLegacy(id: string): void {
  const control = byId<HTMLButtonElement>(id);
  // A disabled control swallows the click. Say why (its title) instead of doing nothing.
  if (control?.disabled && control.title) window.dispatchEvent(new CustomEvent("m3e:disabled-control", { detail: { message: control.title } }));
  else control?.click();
}

function setSurfaceLayout(
  mode: ProgressiveSurfaceMode,
  space: "tight" | "normal" | "loose",
  direction?: ProgressiveLayoutDirection,
): void {
  window.dispatchEvent(new CustomEvent("m3e:set-surface-layout", { detail: { mode, space, direction } }));
}

function setLayoutOptions(detail: {
  direction?: ProgressiveLayoutDirection;
  space?: "tight" | "normal" | "loose";
  depthAlign?: ProgressiveDepthAlign;
  edgeRoute?: ProgressiveEdgeRoute;
  linkRoute?: ProgressiveLinkRoute;
}): void {
  window.dispatchEvent(new CustomEvent("m3e:set-layout-options", { detail }));
}

function currentLayoutDirection(): ProgressiveLayoutDirection {
  return document.documentElement.dataset.surfaceLayoutDirection as ProgressiveLayoutDirection || "right";
}

function currentDepthAlign(): ProgressiveDepthAlign {
  return document.documentElement.dataset.surfaceDepthAlign as ProgressiveDepthAlign || "packed";
}

function currentEdgeRoute(): ProgressiveEdgeRoute {
  return document.documentElement.dataset.surfaceEdgeRoute as ProgressiveEdgeRoute || "elbow";
}

function currentLinkRoute(): ProgressiveLinkRoute {
  return document.documentElement.dataset.surfaceLinkRoute as ProgressiveLinkRoute || "simple-bezier";
}

const keyboardOs = keyboardPlatform(navigator.platform);
const primaryKeyLabel = keyboardOs === "mac" ? "Command" : "Ctrl";
const primaryKeyOptions = keyboardOs === "mac" ? { metaKey: true } : { ctrlKey: true };

function sendKey(key: string, options: KeyboardEventInit = {}): void {
  document.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, ...options }));
}

function isTextEntryTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tagName = target.tagName.toLowerCase();
  return (
    tagName === "input" ||
    tagName === "textarea" ||
    tagName === "select" ||
    target.isContentEditable ||
    Boolean(target.closest("input, textarea, select, [contenteditable='true']"))
  );
}

function isActionKeyEvent(event: KeyboardEvent): boolean {
  const isSpace = event.key === " " || event.key === "Spacebar" || event.code === "Space";
  return isSpace && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey && !event.repeat;
}

function dispatchRapidPreviewAction(label: string): void {
  window.dispatchEvent(new CustomEvent("m3e:rapid-action-preview", { detail: { label } }));
}

function dispatchRapidGenerateAction(action: RapidGenerateAction, label: string, instruction: string): void {
  window.dispatchEvent(new CustomEvent("m3e:rapid-action-generate", { detail: { action, label, instruction } }));
}

function normalizeViewerTheme(value: unknown): ViewerTheme {
  return value === "dark" ? "dark" : "light";
}

function readViewerTheme(): ViewerTheme {
  return normalizeViewerTheme(document.documentElement.dataset.theme);
}

function requestViewerTheme(theme: ViewerTheme): void {
  window.dispatchEvent(new CustomEvent("m3e:set-theme", { detail: { theme } }));
}

function setLegacyInput(id: string, value: string, eventName = "input"): void {
  const input = byId<HTMLInputElement>(id);
  if (!input) return;
  input.value = value;
  input.dispatchEvent(new Event(eventName, { bubbles: true }));
}

function parseField(text: string, label: string): string {
  const match = text.match(new RegExp(`${label}:\\s*([^|]+)`));
  return match ? match[1]!.trim() : "n/a";
}

function readSnapshot(): UiSnapshot {
  const metaEl = byId("meta");
  const meta = metaEl?.textContent || "";
  const modeMeta = byId("mode-meta")?.textContent || "";
  const webglCanvas = q<HTMLCanvasElement>("#webgl-canvas");
  const zoom = webglCanvas && !webglCanvas.hidden ? webglCanvas.dataset.zoom
    : q<SVGSVGElement>("#canvas")?.style.transform.match(/scale\(([^)]+)\)/)?.[1];
  const displayName = byId<HTMLInputElement>("collab-display-name")?.value.trim() || "Akaghef";
  const selectedNodeId = metaEl?.dataset.selectedNodeId?.trim() || "";
  const selectedNodeLabel = metaEl?.dataset.selectedNodeLabel?.trim() || "";
  return {
    mode: modeMeta.match(/mode:\s*([^/]+)/)?.[1]?.trim() || "Rapid",
    keyboardMode: byId("board")?.dataset.keyboardMode || "navigate",
    surface: modeMeta.match(/\/\s*(.+)$/)?.[1]?.trim() || "Tree",
    scope: metaEl?.dataset.scopeId?.trim() || parseField(meta, "scope"),
    mapId: metaEl?.dataset.mapId?.trim() || meta.match(/map:\s*[^|]*\(([^)]+)\)/)?.[1]?.trim() || "local-map",
    presentation: byId<HTMLElement & { nodePresentation?: NodePresentation }>("board")?.nodePresentation,
    selected: parseField(meta, "selected"),
    selectedNodeId,
    selectedLinkId: metaEl?.dataset.selectedLinkId || "",
    selectedNodeLabel,
    nodes: parseField(meta, "nodes"),
    links: parseField(meta, "links"),
    annotations: parseField(meta, "annotations"),
    zoom: zoom ? `${Math.round(Number(zoom) * 100)}%` : "100%",
    status: byId("status")?.textContent || "Ready",
    cloud: byId("cloud-sync-badge")?.textContent || "Cloud: off",
    collab: byId("collab-sync-badge")?.textContent || "Collab: off",
    displayName,
    meetingCardEnabled: byId<HTMLButtonElement>("component-meeting-card")?.disabled === false,
    meetingCardActive: byId("component-meeting-card")?.getAttribute("aria-pressed") === "true",
    cameraFollow: byId("camera-follow-btn")?.getAttribute("aria-pressed") === "true",
    joinTokenRequired: !(byId<HTMLInputElement>("collab-join-token")?.hidden ?? true),
    savedAt: parseField(meta, "savedAt"),
  };
}

function useViewerSnapshot(): UiSnapshot {
  const [snapshot, setSnapshot] = useState<UiSnapshot>(() => readSnapshot());
  useEffect(() => {
    const update = () => setSnapshot(readSnapshot());
    const observer = new MutationObserver(update);
    ["meta", "mode-meta", "status", "cloud-sync-badge", "collab-sync-badge"].forEach((id) => {
      const el = byId(id);
      if (el) observer.observe(el, { childList: true, subtree: true, characterData: true, attributes: true });
    });
    const board = byId("board");
    if (board) observer.observe(board, { attributes: true, attributeFilter: ["data-keyboard-mode"] });
    const interval = window.setInterval(update, 500);
    update();
    return () => {
      observer.disconnect();
      window.clearInterval(interval);
    };
  }, []);
  return snapshot;
}

function useViewerTheme(): [ViewerTheme, (theme: ViewerTheme) => void] {
  const [theme, setTheme] = useState<ViewerTheme>(() => readViewerTheme());
  useEffect(() => {
    const updateTheme = (event?: Event) => {
      const detail = (event as CustomEvent<{ theme?: unknown }> | undefined)?.detail;
      setTheme(normalizeViewerTheme(detail?.theme ?? readViewerTheme()));
    };
    window.addEventListener("m3e:theme-changed", updateTheme as EventListener);
    updateTheme();
    return () => window.removeEventListener("m3e:theme-changed", updateTheme as EventListener);
  }, []);
  const commitTheme = (nextTheme: ViewerTheme) => {
    setTheme(nextTheme);
    requestViewerTheme(nextTheme);
  };
  return [theme, commitTheme];
}

function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "A";
  if (words.length === 1) return words[0]!.slice(0, 2).toUpperCase();
  return `${words[0]![0]}${words[1]![0]}`.toUpperCase();
}

function IconButton(props: {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  onFocus?: () => void;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <button
      className={`wb-icon-btn${props.active ? " is-active" : ""}`}
      type="button"
      aria-label={props.label}
      title={props.label}
      disabled={props.disabled}
      onClick={props.onClick}
      onFocus={props.onFocus}
      onMouseEnter={props.onMouseEnter}
      onMouseLeave={props.onMouseLeave}
    >
      {props.children}
    </button>
  );
}

function PillButton(props: {
  children: React.ReactNode;
  active?: boolean;
  disabled?: boolean;
  onClick?: () => void;
}): React.ReactElement {
  return (
    <button className={`wb-pill${props.active ? " is-active" : ""}`} type="button" disabled={props.disabled} onClick={props.onClick}>
      {props.children}
    </button>
  );
}

function TopBar({
  snapshot,
  theme,
  toggleTheme,
  openModal,
}: {
  snapshot: UiSnapshot;
  theme: ViewerTheme;
  toggleTheme: () => void;
  openModal: (id: ModalId) => void;
}): React.ReactElement {
  const joined = snapshot.collab.includes("joined");
  useEffect(() => {
    window.dispatchEvent(new Event("m3e:orrery-control-slot-ready"));
  }, []);
  return (
    <div className="wb-topbar" data-testid="workbench-topbar">
      <div className="wb-brand">
        <button className="wb-home" type="button" aria-label="Home" onClick={() => (window.location.href = buildHomePath(detectBrowserBasePath(), parseViewerLocation(window.location)?.workspaceId))}>
          <Home size={17} />
        </button>
        <div className="wb-logo">M3E</div>
        <span className="wb-operation-mode" aria-label="Node operation mode" aria-live="polite">
          {snapshot.keyboardMode === "grab" ? "Grab" : snapshot.keyboardMode === "edit" ? "Edit" : "Navigate"}
        </span>
        <button className="wb-board-title" type="button" aria-label="View" popoverTarget="wb-view-menu">
          <small>{observingNetwork ? "Agent Network" : snapshot.surface}</small>
          <ChevronDown size={14} />
        </button>
        <div id="wb-view-menu" popover="auto" onClick={event => event.currentTarget.hidePopover()}>
          <strong>View</strong>
          {(["tree", "logic-chart", "radial", "timeline", "system", "scatter"] as const).map(mode =>
            <button key={mode} type="button" onClick={() => clickLegacy("view-" + mode)}
              aria-pressed={document.documentElement.dataset.surfaceViewMode === mode}>
              {byId("view-" + mode)?.textContent}
            </button>)}
          <button type="button" aria-pressed={document.documentElement.dataset.surfaceViewMode === "lane"}
            onClick={() => setSurfaceLayout("lane", currentLayoutSpace(), laneDirectionForNavigation())}>Lane</button>
          <button type="button" onClick={() => window.dispatchEvent(new Event("m3e:reading"))}>関係と履歴</button>
          {document.documentElement.dataset.surfaceViewMode === "scatter" && !observingNetwork &&
            <button type="button" onClick={() => window.dispatchEvent(new Event("m3e:rank-flow"))}>Rank-flow</button>}
          {observingNetwork && <ViewerActions />}
          <button type="button" onClick={toggleNetwork}><Waypoints size={16} /> {observingNetwork ? "マップに戻る" : "Agent Network"}</button>
        </div>
      </div>
      <div className="wb-top-actions">
        <span id="orrery-network-control-slot" hidden={observingNetwork} />
        <span id="local-sync-control-slot" hidden={observingNetwork} />
        <div className="wb-status-chip" title={snapshot.status}>
          <Cloud size={14} />
          <span>{snapshot.cloud.replace("Cloud: ", "")}</span>
        </div>
        <IconButton
          label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          active={theme === "dark"}
          onClick={toggleTheme}
        >
          {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
        </IconButton>
        <IconButton label="Activity">
          <Bell size={18} />
        </IconButton>
        <IconButton label="Settings" onClick={() => openModal("settings")}>
          <Settings size={18} />
        </IconButton>
        <IconButton
          label="Camera follow"
          active={snapshot.cameraFollow}
          onClick={() => clickLegacy("camera-follow-btn")}
        >
          <Frame size={18} />
        </IconButton>
        <button className="wb-user" type="button" onClick={() => openModal("settings")} title={snapshot.collab}>
          <span className={`wb-avatar${joined ? " is-online" : ""}`}>{initials(snapshot.displayName)}</span>
          <ChevronDown size={13} />
        </button>
        <button className="wb-present" type="button" onClick={() => clickLegacy("view-tree")}>
          <Presentation size={15} />
          Present
        </button>
        <button className="wb-share" type="button" onClick={() => openModal("share")}>
          <Lock size={14} />
          Share
        </button>
      </div>
    </div>
  );
}

function LeftRail({
  tool,
  setTool,
  openModal,
  setProgressiveOpen,
  setProgressiveMode,
}: {
  tool: ToolId;
  setTool: (tool: ToolId) => void;
  openModal: (id: ModalId) => void;
  setProgressiveOpen: (open: boolean | ((current: boolean) => boolean)) => void;
  setProgressiveMode: (mode: ProgressiveMode) => void;
}): React.ReactElement {
  const activate = (next: ToolId, legacyId?: string) => {
    setTool(next);
    if (legacyId) clickLegacy(legacyId);
  };
  return (
    <div className="wb-left-rail" data-testid="workbench-left-rail">
      <IconButton label="AI sidekick" onClick={() => openModal("ai")}>
        <Sparkles size={19} />
      </IconButton>
      <div className="wb-rail-group">
        <IconButton label="Select" active={tool === "select"} onClick={() => activate("select", "draw-select")}>
          <MousePointer2 size={20} />
        </IconButton>
        <IconButton label="Nodes" active={tool === "nodes"} onClick={() => activate("nodes", "view-tree")}>
          <Waypoints size={20} />
        </IconButton>
        <IconButton
          label="Scopes"
          onClick={() => {
            clickLegacy("scope-nav-btn");
          }}
        >
          <ListTree size={20} />
        </IconButton>
        <IconButton label="Linear note" active={tool === "note"} onClick={() => activate("note")}>
          <TextCursorInput size={20} />
        </IconButton>
      </div>
      <div className="wb-rail-group">
        <IconButton label="Pen" active={tool === "pen"} onClick={() => activate("pen", "draw-pen")}>
          <PenLine size={20} />
        </IconButton>
        <IconButton label="Highlighter" active={tool === "highlighter"} onClick={() => activate("highlighter", "draw-highlighter")}>
          <Highlighter size={20} />
        </IconButton>
        <IconButton label="Date label" active={tool === "date"} onClick={() => activate("date", "draw-date")}>
          <Tag size={20} />
        </IconButton>
        <IconButton label="Eraser" active={tool === "eraser"} onClick={() => activate("eraser", "draw-eraser")}>
          <Eraser size={20} />
        </IconButton>
      </div>
      <IconButton
        label="Surface PN root"
        onClick={() => {
          setProgressiveMode("gui");
          setProgressiveOpen((current) => !current);
        }}
      >
        <Command size={19} />
      </IconButton>
    </div>
  );
}

type AiTopicResponse = {
  ok?: boolean;
  error?: string;
  proposal?: {
    result?: {
      topics?: unknown[];
      rawText?: unknown;
    };
  };
};

function cleanSelectedLabel(selected: string): string {
  const cleaned = selected.replace(/\s*\(\d+\)$/, "").trim();
  return cleaned && cleaned !== "n/a" ? cleaned : "Selected node";
}

function AiSidekickPanel({ snapshot, close }: { snapshot: UiSnapshot; close: () => void }): React.ReactElement {
  const quickActions = ["より簡潔に", "詳細を追加", "翻訳先", "再生成"];
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("Ready");
  const [topics, setTopics] = useState<string[]>([]);
  const [topicTargetNodeId, setTopicTargetNodeId] = useState("");
  const selectedLabel = snapshot.selectedNodeLabel || cleanSelectedLabel(snapshot.selected);
  const selectedNodeId = snapshot.selectedNodeId;

  const runPrompt = async (seed?: string) => {
    const instruction = (seed || prompt).trim();
    if (!selectedNodeId) {
      setMessage("Select a node first.");
      setTopics([]);
      setTopicTargetNodeId("");
      return;
    }
    setBusy(true);
    setMessage("Thinking...");
    setTopics([]);
    setTopicTargetNodeId("");
    try {
      const payload = {
        mapId: snapshot.mapId,
        scopeId: snapshot.scope,
        mode: "proposal",
        input: {
          nodeText: selectedLabel,
          nodeDetails: instruction,
          maxTopics: 5,
        },
        clientContext: {
          selectionNodeId: selectedNodeId,
          requestId: `wb-ai-${Date.now()}`,
        },
      };
      const response = await fetch(browserUrlPath("/api/ai/subagent/topic-suggest"), {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify(payload),
      });
      const body = await response.json().catch(() => ({})) as AiTopicResponse;
      if (!response.ok) {
        throw new Error(String(body.error || `HTTP ${response.status}`));
      }
      const nextTopics = Array.isArray(body.proposal?.result?.topics)
        ? body.proposal.result.topics.map((item) => String(item || "").trim()).filter(Boolean).slice(0, 5)
        : [];
      setTopics(nextTopics);
      setTopicTargetNodeId(selectedNodeId);
      setMessage(nextTopics.length > 0 ? `${nextTopics.length} suggestions` : "No suggestions");
    } catch (err) {
      setMessage((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const applyTopics = () => {
    if (topics.length === 0 || !topicTargetNodeId) return;
    window.dispatchEvent(new CustomEvent("m3e:ai-append-topics", { detail: { topics, targetNodeId: topicTargetNodeId } }));
    setMessage(`Applied ${topics.length}`);
  };

  return (
    <div className="wb-ai-dock" data-testid="ai-sidekick-panel">
      <div className="wb-ai-head">
        <span><Sparkles size={15} /> AI</span>
        <strong>{selectedLabel}</strong>
        <button type="button" onClick={close} aria-label="Close AI sidekick">x</button>
      </div>
      <div className="wb-ai-actions">
        {quickActions.map((label) => (
          <button
            key={label}
            type="button"
            disabled={busy}
            onClick={() => {
              setPrompt(label);
              void runPrompt(label);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {topics.length > 0 && (
        <div className="wb-ai-suggestions">
          {topics.map((topic) => <span key={topic}>{topic}</span>)}
        </div>
      )}
      <div className="wb-ai-composer">
        <textarea
          value={prompt}
          onChange={(event) => setPrompt(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (hasPrimaryModifier(event, keyboardOs) && !event.altKey && !event.shiftKey && !event.nativeEvent.isComposing && event.key === "Enter") {
              event.preventDefault();
              void runPrompt();
            }
          }}
          placeholder="Ask about this selected node..."
          rows={2}
        />
        <button type="button" disabled={busy} onClick={() => void runPrompt()} aria-label="Send AI prompt">
          <SendHorizontal size={18} />
        </button>
      </div>
      <div className="wb-ai-foot">
        <span>{message}</span>
        <button type="button" disabled={topics.length === 0 || !topicTargetNodeId} onClick={applyTopics}>Apply</button>
      </div>
    </div>
  );
}

const RENDER_UPDATE_LABELS = {
  render: ["シーン更新", "render() — 全体・差分のレイアウトと描画データの更新"],
  projection: ["WebGL再構築", "activateWebGLProjection() — 描画データの再構築と反映"],
  applyZoom: ["表示位置更新", "applyZoom() — カメラと関連表示の更新"],
  setCamera: ["カメラ設定", "setCamera() — WebGLへのカメラ更新要求"],
  draw: ["WebGL描画", "draw() — 描画処理の実行回数。GPU draw call数・FPSとは異なります"],
};

const RenderUpdatesPanel = React.memo(function RenderUpdatesPanel(): React.ReactElement {
  const [sample, setSample] = useState(() => {
    const current = renderUpdateMetrics.snapshot();
    return { previous: current, current };
  });
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      const current = renderUpdateMetrics.snapshot();
      setSample(previous => ({ previous: previous.current, current }));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);
  const webgl = q<HTMLCanvasElement>("#webgl-canvas");
  const renderer = webgl && !webgl.hidden ? "WebGL" : "SVG";
  return (
    <section className="wb-panel-section wb-render-updates" data-testid="render-updates">
      <div className="wb-render-updates-head">
        <div className="wb-section-title">更新情報 · {renderer}</div>
        <button type="button" onClick={() => {
          renderUpdateMetrics.reset();
          const current = renderUpdateMetrics.snapshot();
          setSample({ previous: current, current });
        }} aria-label="描画計測をリセット">リセット</button>
      </div>
      <table aria-label="描画更新の計測">
        <thead><tr><th scope="col">処理</th><th scope="col">回/秒</th><th scope="col">累計</th><th scope="col">最大ms</th></tr></thead>
        <tbody>{RENDER_UPDATE_KEYS.map(key => {
          const metric = sample.current.metrics[key];
          const unavailable = renderer !== "WebGL" && (key === "projection" || key === "setCamera" || key === "draw");
          return <tr key={key} data-metric={key} title={RENDER_UPDATE_LABELS[key][1]}>
            <th scope="row">{RENDER_UPDATE_LABELS[key][0]}</th>
            <td data-value="rate">{unavailable ? "—" : renderUpdateRate(key, sample.previous, sample.current).toFixed(1)}</td>
            <td data-value="count">{metric.count}</td>
            <td data-value="max">{metric.count ? metric.maxMs.toFixed(1) : "—"}</td>
          </tr>;
        })}</tbody>
      </table>
      <p>1秒ごとに表示。累計・最大は読込／リセット以降。msは関数の経過時間（GPU完了時間ではありません）。</p>
    </section>
  );
});

function RightPanel({
  snapshot,
  tool,
  openModal,
  collapsed,
  setCollapsed,
}: {
  snapshot: UiSnapshot;
  tool: ToolId;
  openModal: (id: ModalId) => void;
  collapsed: boolean;
  setCollapsed: (collapsed: boolean) => void;
}): React.ReactElement {
  const info = snapshot.presentation?.detailsFor(snapshot.selectedLinkId || snapshot.selectedNodeId);
  if (collapsed) {
    return (
      <button
        className="wb-panel-tab"
        type="button"
        aria-label="Show inspector"
        title="Show inspector"
        onClick={() => setCollapsed(false)}
      >
        <PanelRight size={17} />
        <span>Inspector</span>
      </button>
    );
  }

  return (
    <aside className="wb-right-panel" data-testid="workbench-right-panel">
      <div className="wb-panel-head">
        <div>
          <strong>Inspector</strong>
          <span>{snapshot.mode} / {snapshot.surface}</span>
        </div>
        <div className="wb-panel-head-actions">
          <IconButton label="Hide inspector" onClick={() => setCollapsed(true)}>
            <PanelRight size={17} />
          </IconButton>
          <IconButton label="Settings" onClick={() => openModal("settings")}>
            <Settings size={17} />
          </IconButton>
        </div>
      </div>
      <section className="wb-panel-section">
        <div className="wb-section-title">Selected node</div>
        <div className="wb-selected-card">
          {info ? <NodeDetailsCard info={info} hidden={[snapshot.mapId, snapshot.scope, snapshot.selectedNodeId]} /> : <>
            <strong>{snapshot.selected.replace(/\s*\(\d+\)$/, "")}</strong>
            <span>{byId("scope-meta")?.textContent || "Scope"}</span>
          </>}
        </div>
        {snapshot.meetingCardEnabled && <button type="button" aria-pressed={snapshot.meetingCardActive}
          onClick={() => clickLegacy("component-meeting-card")}>会議カード</button>}
        {!observingNetwork && <NodeAttributionPanel key={JSON.stringify([snapshot.mapId, snapshot.selectedNodeId])} mapId={snapshot.mapId} nodeId={snapshot.selectedNodeId} savedAt={snapshot.savedAt} />}
        <div className="wb-stats">
          <span>{snapshot.nodes} nodes</span>
          <span>{snapshot.links} links</span>
          <span>{snapshot.annotations} marks</span>
        </div>
      </section>
      <RenderUpdatesPanel />
      <section className="wb-panel-section">
        <div className="wb-section-title">Annotation</div>
        <div className="wb-tool-summary">
          <span className="wb-dot" />
          <span>{tool === "select" ? "Select mode" : `${tool} active`}</span>
        </div>
        <div className="wb-colors">
          {AUTHORED_COLORS.pens.map((color) => (
            <button
              key={color}
              type="button"
              aria-label={`Stroke ${color}`}
              style={{ backgroundColor: color }}
              onClick={() => q<HTMLButtonElement>(`[data-pen-color="${color}"]`)?.click()}
            />
          ))}
        </div>
        <input
          className="wb-range"
          type="range"
          min="1"
          max="8"
          step="0.5"
          defaultValue="2"
          onInput={(event) => setLegacyInput("pen-width", event.currentTarget.value)}
        />
      </section>
      <section className="wb-panel-section">
        <div className="wb-section-title">Collaboration</div>
        <div className="wb-user-row">
          <span className="wb-avatar sm">{initials(snapshot.displayName)}</span>
          <div>
            <strong>{snapshot.displayName}</strong>
            <span>{snapshot.collab}</span>
          </div>
        </div>
      </section>
    </aside>
  );
}

function BottomControls({ snapshot, openModal }: { snapshot: UiSnapshot; openModal: (id: ModalId) => void }): React.ReactElement {
  return (
    <div className="wb-bottom-controls" data-testid="workbench-bottom-controls">
      <IconButton label="Frames">
        <Frame size={18} />
      </IconButton>
      <IconButton label="Zoom out" onClick={() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "-", bubbles: true }))}>
        <ZoomOut size={18} />
      </IconButton>
      <button className="wb-zoom" type="button" onClick={() => sendKey("0", primaryKeyOptions)}>
        {snapshot.zoom}
      </button>
      <IconButton label="Zoom in" onClick={() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "=", bubbles: true }))}>
        <ZoomIn size={18} />
      </IconButton>
      <IconButton label="Help and shortcuts" onClick={() => openModal("help")}>
        <CircleHelp size={18} />
      </IconButton>
    </div>
  );
}

function setScatterRange(id: string, value: string): void {
  // Circular placement has no force, so its force inputs stay disabled.
  if (byId<HTMLInputElement>(id)?.disabled) return;
  setLegacyInput(id, value, "input");
  setLegacyInput(id, value, "change");
}

const DISPERSE_STEPS: Record<"repel" | "length", Array<[ProgressiveNodeId, string, string]>> = {
  repel: [["scatter-repel-weak", "弱い", "80000"], ["scatter-repel-normal", "標準", "200000"], ["scatter-repel-strong", "強い", "400000"]],
  length: [["scatter-length-short", "短い", "120"], ["scatter-length-normal", "標準", "180"], ["scatter-length-long", "長い", "260"]],
};

function makeProgressiveNodes(openModal: (id: ModalId) => void, lane: boolean): ProgressiveNode[] {
  const nodes: ProgressiveNode[] = [
    { id: "gui", label: "[GUI]", hint: "overlay root" },
    { id: "board", label: "Board", hint: "file and board output", parentId: "gui" },
    { id: "view", label: "View", hint: "surface navigation", parentId: "gui" },
    { id: "scatter", label: "Disperse", hint: "Disperse layout controls", parentId: "gui" },
    { id: "annotation", label: "Annotation", hint: "drawing tools", parentId: "gui" },
    { id: "panel", label: "Panel", hint: "settings and help", parentId: "gui" },
    { id: "flash-input", label: "Flash", hint: "素材から生成して保存", parentId: "board", action: () => clickLegacy("mode-flash") },
    { id: "import", label: "Import file", hint: "board input", parentId: "board", action: () => clickLegacy("import-file-btn") },
    { id: "reading-output", label: "図と表の書き出し", hint: "HTML, SVG, PNG, JSON", parentId: "board", action: () => window.dispatchEvent(new Event("m3e:reading")) },
    { id: "graph-reading", label: "関係と履歴", hint: "依存・比較・引き継ぎ", parentId: "view", action: () => window.dispatchEvent(new Event("m3e:reading")) },
    { id: "export-json", label: "Export JSON", hint: "download map JSON", parentId: "board", action: () => clickLegacy("download-btn") },
    { id: "export-mm", label: "Export .mm", hint: "FreeMind output", parentId: "board", action: () => clickLegacy("download-mm-btn") },
    { id: "export-vault", label: "Export to Vault", hint: "write linear notes", parentId: "board", action: () => clickLegacy("export-vault-btn") },
    { id: "agent-network", label: "Agent Network", hint: "通信をライブで見る", parentId: "view", action: toggleNetwork },
    { id: "tree", label: "Tree surface", hint: "classic right tree", parentId: "view", action: () => clickLegacy("view-tree") },
    { id: "logic-chart-surface", label: "Logic Chart", hint: "logic templates", parentId: "view", action: () => setSurfaceLayout("logic-chart", "tight", "right") },
    { id: "logic-chart-direction", label: "Direction", hint: "layout growth axis", parentId: "logic-chart-surface" },
    { id: "logic-chart-direction-left-right", label: "Left / Right", hint: "grow on two horizontal sides", parentId: "logic-chart-direction", action: () => setSurfaceLayout("logic-chart", "normal", "left/right") },
    { id: "logic-chart-direction-left", label: "Left", hint: "grow left", parentId: "logic-chart-direction", action: () => setSurfaceLayout("logic-chart", "normal", "left") },
    { id: "logic-chart-direction-right", label: "Right", hint: "grow right", parentId: "logic-chart-direction", action: () => setSurfaceLayout("logic-chart", "normal", "right") },
    { id: "logic-chart-direction-up-down", label: "Up / Down", hint: "grow on two vertical sides", parentId: "logic-chart-direction", action: () => setSurfaceLayout("logic-chart", "normal", "up/down") },
    { id: "logic-chart-direction-up", label: "Up", hint: "grow up", parentId: "logic-chart-direction", action: () => setSurfaceLayout("logic-chart", "normal", "up") },
    { id: "logic-chart-direction-down", label: "Down", hint: "grow down", parentId: "logic-chart-direction", action: () => setSurfaceLayout("logic-chart", "normal", "down") },
    { id: "logic-chart-space", label: "Space", hint: "layout spacing", parentId: "logic-chart-surface" },
    { id: "logic-chart-space-tight", label: "Tight", hint: "tight layout spacing", parentId: "logic-chart-space", action: () => setSurfaceLayout("logic-chart", "tight", "right") },
    { id: "logic-chart-space-normal", label: "Normal", hint: "normal layout spacing", parentId: "logic-chart-space", action: () => setSurfaceLayout("logic-chart", "normal", "right") },
    { id: "logic-chart-space-loose", label: "Loose", hint: "loose layout spacing", parentId: "logic-chart-space", action: () => setSurfaceLayout("logic-chart", "loose", "right") },
    { id: "timeline-surface", label: "Axial", hint: "axis-based layout", parentId: "view", action: () => clickLegacy("view-timeline") },
    { id: "timeline-space", label: "Space", hint: "layout spacing", parentId: "timeline-surface" },
    { id: "timeline-space-tight", label: "Tight", hint: "tight layout spacing", parentId: "timeline-space", action: () => setSurfaceLayout("timeline", "tight") },
    { id: "timeline-space-normal", label: "Normal", hint: "normal layout spacing", parentId: "timeline-space", action: () => setSurfaceLayout("timeline", "normal") },
    { id: "timeline-space-loose", label: "Loose", hint: "loose layout spacing", parentId: "timeline-space", action: () => setSurfaceLayout("timeline", "loose") },
    { id: "lane-surface", label: "Lane", hint: "root children in sibling order", parentId: "view" },
    { id: "lane-direction", label: "Direction", hint: "lane order axis", parentId: "lane-surface" },
    { id: "lane-direction-right", label: "Right", hint: "lanes from left to right", parentId: "lane-direction", action: () => setSurfaceLayout("lane", currentLayoutSpace(), "right") },
    { id: "lane-direction-down", label: "Down", hint: "lanes from top to bottom", parentId: "lane-direction", action: () => setSurfaceLayout("lane", currentLayoutSpace(), "down") },
    { id: "lane-space", label: "Space", hint: "within and between lanes", parentId: "lane-surface" },
    { id: "lane-space-tight", label: "Tight", hint: "tight spacing", parentId: "lane-space", action: () => setSurfaceLayout("lane", "tight", laneDirectionForNavigation()) },
    { id: "lane-space-normal", label: "Normal", hint: "normal spacing", parentId: "lane-space", action: () => setSurfaceLayout("lane", "normal", laneDirectionForNavigation()) },
    { id: "lane-space-loose", label: "Loose", hint: "loose spacing", parentId: "lane-space", action: () => setSurfaceLayout("lane", "loose", laneDirectionForNavigation()) },
    { id: "system", label: "System surface", hint: "diagram canvas", parentId: "view", action: () => clickLegacy("view-system") },
    { id: "radial-surface", label: "Radial", hint: "force layout with parent edges", parentId: "view", action: () => clickLegacy("view-radial") },
    { id: "scatter-surface", label: "Disperse surface", hint: "spatial graph canvas", parentId: "view", action: () => clickLegacy("view-scatter") },
    { id: "layout", label: "Layout", hint: "surface layout options", parentId: "view" },
    { id: "layout-direction", label: "Direction", hint: "layout growth axis", parentId: "layout" },
    { id: "layout-direction-left-right", label: "Left / Right", hint: "grow on two horizontal sides", parentId: "layout-direction", action: () => setLayoutOptions({ direction: "left/right" }), active: () => currentLayoutDirection() === "left/right" },
    { id: "layout-direction-right", label: "Right", hint: "grow right", parentId: "layout-direction", action: () => setLayoutOptions({ direction: "right" }), active: () => currentLayoutDirection() === "right" },
    { id: "layout-direction-left", label: "Left", hint: "grow left", parentId: "layout-direction", action: () => setLayoutOptions({ direction: "left" }), active: () => currentLayoutDirection() === "left" },
    { id: "layout-direction-up-down", label: "Up / Down", hint: "grow on two vertical sides", parentId: "layout-direction", action: () => setLayoutOptions({ direction: "up/down" }), active: () => currentLayoutDirection() === "up/down" },
    { id: "layout-direction-down", label: "Down", hint: "grow down", parentId: "layout-direction", action: () => setLayoutOptions({ direction: "down" }), active: () => currentLayoutDirection() === "down" },
    { id: "layout-direction-up", label: "Up", hint: "grow up", parentId: "layout-direction", action: () => setLayoutOptions({ direction: "up" }), active: () => currentLayoutDirection() === "up" },
    { id: "layout-space", label: "Space", hint: "layout spacing", parentId: "layout" },
    { id: "layout-space-tight", label: "Tight", hint: "tight layout spacing", parentId: "layout-space", action: () => setLayoutOptions({ space: "tight" }) },
    { id: "layout-space-normal", label: "Normal", hint: "normal layout spacing", parentId: "layout-space", action: () => setLayoutOptions({ space: "normal" }) },
    { id: "layout-space-loose", label: "Loose", hint: "loose layout spacing", parentId: "layout-space", action: () => setLayoutOptions({ space: "loose" }) },
    { id: "layout-depth-align", label: "Depth Align", hint: "rank alignment", parentId: "layout" },
    { id: "layout-depth-aligned", label: "Aligned", hint: "align depth ranks", parentId: "layout-depth-align", action: () => setLayoutOptions({ depthAlign: "aligned" }), active: () => currentDepthAlign() === "aligned" },
    { id: "layout-depth-packed", label: "Packed", hint: "pack subtrees", parentId: "layout-depth-align", action: () => setLayoutOptions({ depthAlign: "packed" }), active: () => currentDepthAlign() === "packed" },
    { id: "layout-edge-route", label: "Edge Route", hint: "parent-child lines", parentId: "layout" },
    { id: "layout-edge-elbow", label: "Elbow", hint: "orthogonal tree edge", parentId: "layout-edge-route", action: () => setLayoutOptions({ edgeRoute: "elbow" }), active: () => currentEdgeRoute() === "elbow" },
    { id: "layout-edge-bezier", label: "Bezier", hint: "curved tree edge", parentId: "layout-edge-route", action: () => setLayoutOptions({ edgeRoute: "bezier" }), active: () => currentEdgeRoute() === "bezier" },
    { id: "layout-edge-straight", label: "Straight", hint: "direct tree edge", parentId: "layout-edge-route", action: () => setLayoutOptions({ edgeRoute: "straight" }), active: () => currentEdgeRoute() === "straight" },
    { id: "layout-link-route", label: "Link Route", hint: "GraphLink lines", parentId: "layout" },
    { id: "layout-link-simple-bezier", label: "Simple Bezier", hint: "curved GraphLink", parentId: "layout-link-route", action: () => setLayoutOptions({ linkRoute: "simple-bezier" }), active: () => currentLinkRoute() === "simple-bezier" },
    { id: "layout-link-orthogonal", label: "Orthogonal", hint: "right-angle GraphLink", parentId: "layout-link-route", action: () => setLayoutOptions({ linkRoute: "orthogonal" }), active: () => currentLinkRoute() === "orthogonal" },
    { id: "layout-link-straight", label: "Straight", hint: "direct GraphLink", parentId: "layout-link-route", action: () => setLayoutOptions({ linkRoute: "straight" }), active: () => currentLinkRoute() === "straight" },
    { id: "scatter-rank", label: "Rank-flow", hint: "依存関係の段に沿って配置・解除", parentId: "scatter", action: () => window.dispatchEvent(new Event("m3e:rank-flow")) },
    { id: "scatter-force", label: "Force", hint: "force layout", parentId: "scatter", action: () => clickLegacy("scatter-force") },
    { id: "scatter-circular", label: "Circular", hint: "円形配置", parentId: "scatter", action: () => clickLegacy("scatter-circular") },
    { id: "scatter-neighbours", label: "近傍の強調", hint: "つながる node と edge を強調", parentId: "scatter", action: () => clickLegacy("scatter-neighbours") },
    { id: "scatter-animate", label: "Animate", hint: "run force layout", parentId: "scatter", action: () => clickLegacy("scatter-animate") },
    { id: "scatter-reflow", label: "Reflow", hint: "settle force layout", parentId: "scatter", action: () => clickLegacy("scatter-reflow") },
    // The Repel and Length sliders had no other home than the permanent panel (Decision Pool 2026-12-28-001).
    { id: "scatter-repel", label: "反発", hint: "node 同士が離れる強さ", parentId: "scatter" },
    ...DISPERSE_STEPS.repel.map(([id, label, value]) => ({
      id, label, hint: `Repel ${value}`, parentId: "scatter-repel" as const,
      action: () => setScatterRange("scatter-repulsion", value), active: () => byId<HTMLInputElement>("scatter-repulsion")?.value === value,
    })),
    { id: "scatter-length", label: "辺の長さ", hint: "つながる node の間の長さ", parentId: "scatter" },
    ...DISPERSE_STEPS.length.map(([id, label, value]) => ({
      id, label, hint: `Length ${value}`, parentId: "scatter-length" as const,
      action: () => setScatterRange("scatter-edge-length", value), active: () => byId<HTMLInputElement>("scatter-edge-length")?.value === value,
    })),
    { id: "pen", label: "Pen", hint: "freehand draw", parentId: "annotation", action: () => clickLegacy("draw-pen") },
    { id: "highlighter", label: "Highlighter", hint: "wide translucent stroke", parentId: "annotation", action: () => clickLegacy("draw-highlighter") },
    { id: "date", label: "Date label", hint: "stamp date", parentId: "annotation", action: () => clickLegacy("draw-date") },
    { id: "eraser", label: "Eraser", hint: "remove annotations", parentId: "annotation", action: () => clickLegacy("draw-eraser") },
    { id: "settings", label: "Settings", hint: "open panel settings", parentId: "panel", action: () => openModal("settings") },
    { id: "help", label: "Shortcuts", hint: "keyboard reference", parentId: "panel", action: () => openModal("help") },
  ];
  return lane ? nodes.filter(node => !["layout-depth-align", "layout-depth-aligned", "layout-depth-packed",
    "layout-edge-route", "layout-edge-elbow", "layout-edge-bezier", "layout-edge-straight",
    "layout-direction-left-right", "layout-direction-left", "layout-direction-up-down", "layout-direction-up"].includes(node.id)) : nodes;
}

function laneDirectionForNavigation(): "right" | "down" {
  return currentLayoutDirection() === "down" ? "down" : "right";
}

function currentLayoutSpace(): "tight" | "normal" | "loose" {
  const space = document.documentElement.dataset.surfaceSpace;
  return space === "tight" || space === "loose" ? space : "normal";
}

function makeActiveNodeProgressiveNodes(rootLabel: string): ProgressiveNode[] {
  const rapidAction = (label: string) => () => dispatchRapidPreviewAction(label);
  const rapidGenerate = (action: RapidGenerateAction, label: string, instruction: string) => (
    () => dispatchRapidGenerateAction(action, label, instruction)
  );
  const exportSubtree = (format: "json" | "mm" | "vault") => () => {
    window.dispatchEvent(new CustomEvent("m3e:export-subtree", { detail: { format } }));
  };
  const nodeType = (id: NodeTypeButtonId, label: string, hint: string): ProgressiveNode => ({
    id, label, hint, parentId: "node-type", action: () => clickLegacy(id), active: () => byId(id)?.getAttribute("aria-pressed") === "true",
  });
  return [
    { id: "active-root", label: rootLabel, hint: "active node" },
    { id: "rapid-expand", label: "N2 展開", hint: "node/subtree を広げる", parentId: "active-root" },
    { id: "rapid-detail", label: "N3 詳細化", hint: "生成", parentId: "rapid-expand", action: rapidGenerate("detail", "N3 詳細化", "詳細を追加") },
    { id: "rapid-examples", label: "N4 例を追加", hint: "生成", parentId: "rapid-expand", action: rapidGenerate("examples", "N4 例を追加", "具体例を追加") },
    { id: "rapid-classify", label: "N5 子分類を追加", hint: "生成", parentId: "rapid-expand", action: rapidGenerate("classify", "N5 子分類を追加", "子分類を追加") },
    { id: "rapid-related", label: "N6 関連topic追加", hint: "生成", parentId: "rapid-expand", action: rapidGenerate("related", "N6 関連topic追加", "関連topicを追加") },
    { id: "rapid-summary", label: "N7 要約", hint: "要点へ圧縮", parentId: "active-root" },
    { id: "rapid-summary-node", label: "N8 このnodeを要約", hint: "GUI-only", parentId: "rapid-summary", action: rapidAction("N8 このnodeを要約") },
    { id: "rapid-summary-subtree", label: "N9 subtreeを要約", hint: "GUI-only", parentId: "rapid-summary", action: rapidAction("N9 subtreeを要約") },
    { id: "rapid-keypoints", label: "N10 重要点抽出", hint: "GUI-only", parentId: "rapid-summary", action: rapidAction("N10 重要点抽出") },
    { id: "rapid-action-items", label: "N11 action item抽出", hint: "GUI-only", parentId: "rapid-summary", action: rapidAction("N11 action item抽出") },
    { id: "rapid-restructure", label: "N12 再構成", hint: "構造を整える", parentId: "active-root" },
    { id: "rapid-reclassify", label: "N13 分類し直す", hint: "GUI-only", parentId: "rapid-restructure", action: rapidAction("N13 分類し直す") },
    { id: "rapid-reorder", label: "N14 順序を整える", hint: "GUI-only", parentId: "rapid-restructure", action: rapidAction("N14 順序を整える") },
    { id: "rapid-merge-duplicates", label: "N15 重複を統合", hint: "GUI-only", parentId: "rapid-restructure", action: rapidAction("N15 重複を統合") },
    { id: "rapid-split", label: "N16 分割する", hint: "GUI-only", parentId: "rapid-restructure", action: rapidAction("N16 分割する") },
    { id: "rapid-question", label: "N17 問う", hint: "不足を問う", parentId: "active-root" },
    { id: "rapid-question-node", label: "N18 このnodeに質問", hint: "GUI-only", parentId: "rapid-question", action: rapidAction("N18 このnodeに質問") },
    { id: "rapid-question-subtree", label: "N19 subtreeに質問", hint: "GUI-only", parentId: "rapid-question", action: rapidAction("N19 subtreeに質問") },
    { id: "rapid-unknowns", label: "N20 不明点を列挙", hint: "GUI-only", parentId: "rapid-question", action: rapidAction("N20 不明点を列挙") },
    { id: "rapid-evidence", label: "N21 根拠を確認", hint: "GUI-only", parentId: "rapid-question", action: rapidAction("N21 根拠を確認") },
    { id: "rapid-output", label: "出力", hint: "選択ノードと全子孫", parentId: "active-root" },
    { id: "node-export-json", label: "Export JSON", hint: "部分木をダウンロード", parentId: "rapid-output", action: exportSubtree("json") },
    { id: "node-export-mm", label: "Export .mm", hint: "FreeMind output", parentId: "rapid-output", action: exportSubtree("mm") },
    { id: "node-export-vault", label: "Export to Vault", hint: "部分木を Markdown へ出力", parentId: "rapid-output", action: exportSubtree("vault") },
    { id: "node-type", label: "Node type", hint: "付ける・外す", parentId: "active-root" },
    nodeType("component-task", "タスク", "期限と重要度を持つ"),
    nodeType("component-task-list", "タスクの一覧", "下のタスクを並べる"),
    nodeType("component-agent", "人・AI agent", "担当に選べる"),
  ];
}

function activeNodeAnchorElement(): Element | null {
  return (
    document.querySelector(".label-node.primary-selected") ||
    document.querySelector(".node-visual-box.primary-selected") ||
    document.querySelector(".scatter-node-circle.primary-selected") ||
    document.querySelector(".node-hit.primary-selected")
  );
}

function fallbackProgressiveAnchorElement(): Element | null {
  return document.querySelector('[aria-label="Surface PN root"]');
}

const PROGRESSIVE_NODE_WIDTH = 172;
const PROGRESSIVE_NODE_HEIGHT = 47;
const PROGRESSIVE_ROOT_WIDTH = 44;
const PROGRESSIVE_ROOT_HEIGHT = 44;

function pnRectFromDom(rect: DOMRect): PnRect {
  return { x: rect.left, y: rect.top, w: rect.width, h: rect.height };
}

function defaultProgressiveAnchorRect(): PnRect {
  return { x: 16, y: 307, w: PROGRESSIVE_ROOT_WIDTH, h: PROGRESSIVE_ROOT_HEIGHT };
}

function collectProgressiveSafeZones(anchor: Element | null): PnSafeZone[] {
  const anchorNodeId = anchor?.getAttribute("data-node-id");
  const zones: PnSafeZone[] = [];
  document
    .querySelectorAll<Element>(".node-visual-box[data-node-id], .label-root[data-node-id], .label-node[data-node-id], .scatter-node-circle[data-node-id]")
    .forEach((element, index) => {
      const rect = element.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nodeId = element.getAttribute("data-node-id") || `node-${index}`;
      const selected = element.classList.contains("primary-selected") || element.classList.contains("selected");
      if (anchorNodeId && nodeId === anchorNodeId) return;
      zones.push({
        id: `canvas-${nodeId}-${index}`,
        rect: pnRectFromDom(rect),
        weight: selected ? 10 : 1,
        reason: selected ? "selected-node" : "canvas-content",
      });
    });
  const rail = document.querySelector(".wb-left-rail")?.getBoundingClientRect();
  if (rail) zones.push({ id: "left-rail", rect: pnRectFromDom(rail), weight: 1, reason: "rail" });
  const topbar = document.querySelector(".wb-topbar")?.getBoundingClientRect();
  if (topbar) zones.push({ id: "topbar", rect: pnRectFromDom(topbar), weight: 1, reason: "topbar" });
  return zones;
}

function ProgressiveNavigation({
  close,
  openModal,
  open,
  mode,
  activeRootLabel,
}: {
  close: () => void;
  openModal: (id: ModalId) => void;
  open: boolean;
  mode: ProgressiveMode;
  activeRootLabel: string;
}): React.ReactElement {
  const rootId: ProgressiveNodeId = mode === "active-node" ? "active-root" : "gui";
  const lane = document.documentElement.dataset.surfaceViewMode === "lane";
  const nodes = useMemo(
    () => (mode === "active-node" ? makeActiveNodeProgressiveNodes(activeRootLabel) : makeProgressiveNodes(openModal, lane)),
    [activeRootLabel, mode, openModal, lane],
  );
  const nodeById = useMemo(() => new Map(nodes.map((node) => [node.id, node])), [nodes]);
  const childrenByParent = useMemo(() => {
    const grouped = new Map<ProgressiveNodeId, ProgressiveNode[]>();
    nodes.forEach((node) => {
      if (!node.parentId) return;
      const siblings = grouped.get(node.parentId) || [];
      siblings.push(node);
      grouped.set(node.parentId, siblings);
    });
    return grouped;
  }, [nodes]);
  const [activeId, setActiveId] = useState<ProgressiveNodeId>(rootId);
  const path = useMemo(() => {
    const ids: ProgressiveNodeId[] = [];
    let cur = nodeById.get(activeId);
    while (cur) {
      ids.unshift(cur.id);
      cur = cur.parentId ? nodeById.get(cur.parentId) : undefined;
    }
    return ids;
  }, [activeId, nodeById]);
  const columns = useMemo(() => path.map((id) => childrenByParent.get(id) || []), [childrenByParent, path]);
  const navRef = useRef<HTMLDivElement | null>(null);
  const measureFrame = useRef<number | null>(null);
  const visibleProgressiveNodes = useMemo(() => columns.flat(), [columns]);
  const [anchorRect, setAnchorRect] = useState<PnRect>(defaultProgressiveAnchorRect);
  const [safeZones, setSafeZones] = useState<PnSafeZone[]>([]);
  const [viewport, setViewport] = useState({ width: 1200, height: 800, zoom: 1 });

  const measureRootAnchor = useCallback(() => {
    const rootAnchor = mode === "active-node"
      ? activeNodeAnchorElement() || fallbackProgressiveAnchorElement()
      : fallbackProgressiveAnchorElement();
    // WebGL has no visible per-node DOM element. Ask the viewer for the
    // selected node's painted bounds before falling back to SVG geometry.
    const query: { rect?: PnRect } = {};
    if (mode === "active-node") {
      window.dispatchEvent(new CustomEvent("m3e:query-node-pn-anchor", { detail: query }));
    }
    const nextAnchorRect = query.rect || (rootAnchor ? pnRectFromDom(rootAnchor.getBoundingClientRect()) : defaultProgressiveAnchorRect());
    setAnchorRect((current) => (
      Math.abs(current.x - nextAnchorRect.x) > 0.5
        || Math.abs(current.y - nextAnchorRect.y) > 0.5
        || Math.abs(current.w - nextAnchorRect.w) > 0.5
        || Math.abs(current.h - nextAnchorRect.h) > 0.5
        ? nextAnchorRect
        : current
    ));
    setViewport((current) => {
      const next = { width: window.innerWidth, height: window.innerHeight, zoom: window.devicePixelRatio || 1 };
      return current.width !== next.width || current.height !== next.height || current.zoom !== next.zoom ? next : current;
    });
    setSafeZones(collectProgressiveSafeZones(rootAnchor));
  }, [mode]);

  const scheduleMeasure = useCallback(() => {
    if (measureFrame.current !== null) return;
    measureFrame.current = window.requestAnimationFrame(() => {
      measureFrame.current = null;
      measureRootAnchor();
    });
  }, [measureRootAnchor]);

  const nodeMetrics = useMemo<PnLayoutInput["nodeMetrics"]>(() => {
    const metrics: PnLayoutInput["nodeMetrics"] = {
      [rootId]: { w: anchorRect.w || PROGRESSIVE_ROOT_WIDTH, h: anchorRect.h || PROGRESSIVE_ROOT_HEIGHT },
    };
    nodes.forEach((node) => {
      metrics[node.id] = node.id === rootId
        ? metrics[rootId]!
        : { w: PROGRESSIVE_NODE_WIDTH, h: PROGRESSIVE_NODE_HEIGHT };
    });
    return metrics;
  }, [anchorRect.h, anchorRect.w, nodes, rootId]);

  const sharedNodes = useMemo<SharedPnNode[]>(() => nodes.map((node) => ({
    id: node.id,
    parentId: node.parentId || null,
    label: node.label,
    hint: node.hint,
    action: node.action ? "command" : "noop",
  })), [nodes]);

  const progressiveLayout = useMemo(() => {
    const counterWindow = window as Window & { __m3ePnLayoutCount?: number };
    counterWindow.__m3ePnLayoutCount = (counterWindow.__m3ePnLayoutCount || 0) + 1;
    return layoutProgressiveNav({
      nodes: sharedNodes,
      rootId,
      activeId,
      anchorRect,
      viewport,
      safeZones,
      nodeMetrics,
      options: {
        routeStyle: "orthogonal",
        siblingPolicy: "active-path-plus-siblings",
      },
    });
  }, [activeId, anchorRect, nodeMetrics, rootId, safeZones, sharedNodes, viewport]);
  const navWidth = progressiveLayout.overlayRect.w;
  const navHeight = progressiveLayout.overlayRect.h;
  const edges = progressiveLayout.edges;

  useLayoutEffect(() => {
    // This establishes the opening geometry before the overlay becomes
    // observable.  Viewport fast-path events must not inherit a pending
    // measurement frame and trigger a layout recompute after they fire.
    measureRootAnchor();
    window.addEventListener("resize", scheduleMeasure);
    window.addEventListener("m3e:layout-options-changed", scheduleMeasure);
    return () => {
      if (measureFrame.current !== null) {
        window.cancelAnimationFrame(measureFrame.current);
        measureFrame.current = null;
      }
      window.removeEventListener("resize", scheduleMeasure);
      window.removeEventListener("m3e:layout-options-changed", scheduleMeasure);
    };
  }, [activeId, measureRootAnchor, mode, open, rootId, scheduleMeasure]);

  useEffect(() => {
    setActiveId(rootId);
  }, [rootId, open]);

  const activate = (node: ProgressiveNode) => {
    setActiveId(node.id);
    if (node.action && !(childrenByParent.get(node.id)?.length)) {
      node.action();
      close();
    }
  };

  return (
    <div
      className={`wb-progressive-nav${open ? " is-open" : ""}${mode === "active-node" ? " is-active-node" : ""} is-overflow-${progressiveLayout.overflow.mode}`}
      data-testid="progressive-navigation"
      data-pn-mode={mode}
      data-active-pn-node={activeId}
      data-pn-placement={progressiveLayout.placement.mode}
      data-pn-overflow={progressiveLayout.overflow.mode}
      data-pn-canvas-overlap={progressiveLayout.placement.canvasNodeOverlapScore}
      ref={navRef}
      style={{
        width: `${navWidth}px`,
        height: `${navHeight}px`,
        left: `${progressiveLayout.overlayRect.x}px`,
        top: `${progressiveLayout.overlayRect.y}px`,
      }}
      onMouseLeave={() => setActiveId(rootId)}
    >
      <svg className="wb-progressive-edges" viewBox={`0 0 ${navWidth} ${navHeight}`} aria-hidden="true">
        {edges.map((edge) => (
          <path
            className={edge.active ? "is-active-edge" : undefined}
            data-pn-edge={edge.id}
            data-source-side={edge.sourceSide}
            data-target-side={edge.targetSide}
            key={edge.id}
            d={edge.d}
          />
        ))}
      </svg>
      <div className="wb-progressive-columns" style={{ width: `${navWidth}px`, height: `${navHeight}px` }}>
        {columns.map((column, index) => (
          <div
            className="wb-progressive-column"
            key={`${path[index]}-${index}`}
          >
            {column.map((node) => {
              const selected = path.includes(node.id) || activeId === node.id || Boolean(node.active?.());
              const hasChildren = Boolean(childrenByParent.get(node.id)?.length);
              const nodePos = progressiveLayout.nodeRectsById[node.id];
              return (
                <button
                  className={`wb-progressive-node${selected ? " is-selected" : ""}${node.action && !hasChildren ? " is-action" : ""}`}
                  key={node.id}
                  data-pn-node={node.id}
                  type="button"
                  style={nodePos ? { left: `${nodePos.x}px`, top: `${nodePos.y}px` } : undefined}
                  onMouseEnter={() => setActiveId(node.id)}
                  onFocus={() => setActiveId(node.id)}
                  onClick={() => activate(node)}
                >
                  <span>
                    <strong>{node.label}</strong>
                    <small>{node.hint}</small>
                  </span>
                  {hasChildren ? <ChevronDown size={14} /> : <span className="wb-progressive-dot" />}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

function ShareModal({ snapshot, close }: { snapshot: UiSnapshot; close: () => void }): React.ReactElement {
  const [name, setName] = useState(snapshot.displayName);
  const [token, setToken] = useState("");
  return (
    <div className="wb-modal-backdrop" onMouseDown={close}>
      <section className="wb-modal wb-share-modal" onMouseDown={(event) => event.stopPropagation()}>
        <header>
          <h2>Share</h2>
          <button type="button" onClick={close}>x</button>
        </header>
        <div className="wb-tabs"><span className="is-active">Invite</span><span>Embed</span><span>Public</span></div>
        <label className="wb-field">
          <span>Display name</span>
          <input value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        {snapshot.joinTokenRequired && (
          <label className="wb-field">
            <span>Join token</span>
            <input type="password" value={token} onChange={(event) => setToken(event.target.value)} />
          </label>
        )}
        <div className="wb-share-link">This board is private to the current workspace.</div>
        <div className="wb-modal-actions">
          <button type="button" onClick={() => { setLegacyInput("collab-display-name", name); setLegacyInput("collab-join-token", token); clickLegacy("collab-join-btn"); }}>
            <UsersRound size={16} /> Join collaboration
          </button>
          <button type="button" onClick={() => clickLegacy("collab-leave-btn")}>Leave</button>
        </div>
      </section>
    </div>
  );
}

function SettingsModal({
  snapshot,
  theme,
  toggleTheme,
  close,
}: {
  snapshot: UiSnapshot;
  theme: ViewerTheme;
  toggleTheme: () => void;
  close: () => void;
}): React.ReactElement {
  const [wrapCharacters, setWrapCharacters] = useState(() => Number(document.documentElement.dataset.nodeWrapCharacters || 24));
  const [grid, setGrid] = useState(true);
  const [objectSize, setObjectSize] = useState(true);
  const [comments, setComments] = useState(true);
  useEffect(() => {
    document.body.classList.toggle("wb-grid-off", !grid);
    document.body.classList.toggle("wb-object-size-off", !objectSize);
    document.body.classList.toggle("wb-comments-off", !comments);
  }, [grid, objectSize, comments]);
  return (
    <div className="wb-modal-backdrop" onMouseDown={close}>
      <section className="wb-modal wb-settings-modal" onMouseDown={(event) => event.stopPropagation()}>
        <header>
          <h2>Settings</h2>
          <button type="button" onClick={close}>x</button>
        </header>
        <div className="wb-settings-grid">
          <div className="wb-settings-nav">
            <button className="is-active" type="button">Appearance</button>
            <button type="button">Navigation</button>
            <button type="button">Annotation</button>
            <button type="button">Collaboration</button>
            <button type="button">Shortcuts</button>
          </div>
          <div className="wb-settings-body">
            <label className="wb-toggle"><span>Dark mode</span><input type="checkbox" checked={theme === "dark"} onChange={() => toggleTheme()} /></label>
            <label className="wb-toggle"><span>Grid</span><input type="checkbox" checked={grid} onChange={(e) => setGrid(e.target.checked)} /></label>
            <label className="wb-toggle"><span>Board comments</span><input type="checkbox" checked={comments} onChange={(e) => setComments(e.target.checked)} /></label>
            <label className="wb-toggle"><span>Object sizes</span><input type="checkbox" checked={objectSize} onChange={(e) => setObjectSize(e.target.checked)} /></label>
            <label className="wb-field"><span>Initial node width (full-width characters)</span><input aria-label="Initial node width (full-width characters)" type="number" min="8" max="80" value={wrapCharacters} onChange={(e) => {
              const characters = Number(e.target.value);
              setWrapCharacters(characters);
              window.dispatchEvent(new CustomEvent("m3e:set-node-wrap-characters", { detail: { characters } }));
            }} /></label>
            <label className="wb-field"><span>Linear font scale</span><input type="range" min="0.8" max="1.5" step="0.05" defaultValue="1" /></label>
            <div className="wb-disabled-list">
              <button disabled type="button"><CircleUserRound size={16} /> Profile settings</button>
              <button disabled type="button"><Share2 size={16} /> Advanced permissions</button>
              <button disabled type="button"><Sparkles size={16} /> Tool marketplace</button>
            </div>
            <div className="wb-status-line">{snapshot.status}</div>
          </div>
        </div>
      </section>
    </div>
  );
}

function HelpModal({ close }: { close: () => void }): React.ReactElement {
  return (
    <div className="wb-modal-backdrop" onMouseDown={close}>
      <section className="wb-modal wb-help-modal" onMouseDown={(event) => event.stopPropagation()}>
        <header><h2>Shortcuts</h2><button type="button" onClick={close}>x</button></header>
        <div className="wb-shortcuts">
          <span><kbd>Tab</kbd>Add child</span>
          <span><kbd>Enter</kbd>Navigate: edit / Edit: keep text and add sibling</span>
          <span><kbd>Escape</kbd>Edit: keep text and return to Navigate</span>
          <span><kbd>M + arrows</kbd>Hold M to Grab a subtree; release to finish; Escape to cancel</span>
          <span><kbd>{primaryKeyLabel}+M → P</kbd>Mark move source, then choose its new parent</span>
          <span><kbd>Shift+Enter</kbd>Navigate: edit all text / Edit: newline</span>
          <span><kbd>{primaryKeyLabel}+Enter</kbd>Keep text, next node and edit</span>
          <span><kbd>{primaryKeyLabel}+C / X / V</kbd>Navigate: nodes / Edit: text</span>
          <span><kbd>B</kbd>Open or close the fields of a task beside its card</span>
          <span><kbd>[</kbd><kbd>]</kbd>Scope</span>
          <span><kbd>1</kbd><kbd>2</kbd><kbd>3</kbd>Mode</span>
          <span><kbd>-</kbd><kbd>=</kbd>Zoom</span>
          <span><kbd>{primaryKeyLabel}+Alt+C</kbd>Copy node path</span>
          <span><kbd>{primaryKeyLabel}+Alt+I</kbd>Copy scope ID</span>
          <span><kbd>Alt+E</kbd>Entity list</span>
          <span><kbd>Alt+D</kbd>Markdown preview</span>
          <span><kbd>{primaryKeyLabel}+O</kbd>Open hyperlink node</span>
        </div>
      </section>
    </div>
  );
}

function WorkbenchApp(): React.ReactElement {
  const snapshot = useViewerSnapshot();
  const [theme, setViewerTheme] = useViewerTheme();
  const [tool, setTool] = useState<ToolId>("select");
  const [modal, setModal] = useState<ModalId>(null);
  // Inspector starts hidden; the side tab opens it.
  const [inspectorCollapsed, setInspectorCollapsed] = useState(true);
  const [progressiveOpen, setProgressiveOpen] = useState(false);
  const [progressiveMode, setProgressiveMode] = useState<ProgressiveMode>("gui");
  const activeRootLabel = cleanSelectedLabel(snapshot.selected);
  const toggleTheme = () => setViewerTheme(theme === "dark" ? "light" : "dark");
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isActionKeyEvent(event) || isTextEntryTarget(event.target) || event.isComposing) {
        return;
      }
      event.preventDefault();
      const opening = progressiveMode !== "active-node" || !progressiveOpen;
      if (opening) {
        window.dispatchEvent(new CustomEvent("m3e:prepare-progressive-navigation"));
      }
      setProgressiveMode("active-node");
      setProgressiveOpen((current) => progressiveMode === "active-node" ? !current : true);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [progressiveMode, progressiveOpen]);
  const modalContent = useMemo(() => {
    if (modal === "settings") return <SettingsModal snapshot={snapshot} theme={theme} toggleTheme={toggleTheme} close={() => setModal(null)} />;
    if (modal === "share") return <ShareModal snapshot={snapshot} close={() => setModal(null)} />;
    if (modal === "help") return <HelpModal close={() => setModal(null)} />;
    if (modal === "ai") return <AiSidekickPanel snapshot={snapshot} close={() => setModal(null)} />;
    return null;
  }, [modal, snapshot, theme, toggleTheme]);
  return (
    <div className="wb-shell">
      <TopBar snapshot={snapshot} theme={theme} toggleTheme={toggleTheme} openModal={setModal} />
      <ViewerFilterBar />
      <LeftRail
        tool={tool}
        setTool={setTool}
        openModal={setModal}
        setProgressiveOpen={setProgressiveOpen}
        setProgressiveMode={setProgressiveMode}
      />
      <ProgressiveNavigation
        close={() => setProgressiveOpen(false)}
        open={progressiveOpen}
        openModal={setModal}
        mode={progressiveMode}
        activeRootLabel={activeRootLabel}
      />
      <RightPanel
        snapshot={snapshot}
        tool={tool}
        openModal={setModal}
        collapsed={inspectorCollapsed}
        setCollapsed={setInspectorCollapsed}
      />
      <BottomControls snapshot={snapshot} openModal={setModal} />
      <div className={observingNetwork ? "wb-toast wb-network-status" : "wb-toast"}>{snapshot.status}</div>
      <ViewerFilterCount />
      {snapshot.presentation && <NodeOverlay key={snapshot.scope} presentation={snapshot.presentation} hidden={[snapshot.mapId, snapshot.scope]} />}
      {modalContent}
    </div>
  );
}

const root = byId("workbench-root");
if (root) {
  createRoot(root).render(<WorkbenchApp />);
}
