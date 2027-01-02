import { clearNetworkLabel } from "./network_label";
import { newGraphMap } from "../shared/graph_input";
import { readMap, sameTitleQuery } from "../shared/graph_reading";
import { overviewBand, mermaidSource } from "../rendering/diagram_paint";
import { prepareDiagram } from "./reading_mermaid";
import { Parser as BudouXParser, jaModel } from "budoux";
import { computeDagRank, rankTargets } from "../shared/dag_rank";
import { browserUrlPath, detectBrowserBasePath, parseViewerLocation, buildViewerPath, buildHomePath, withCanonicalQuery } from "../shared/m3e_url";
import { NetworkProjection } from "./orrery_projection";
import type { OrrerySnapshot } from "../shared/orrery_seam_interface";
import { AliasIndex } from "./viewer_delta_alias";
const aliasIndex = new AliasIndex();
import { cameraViewport } from "../rendering/svg_viewport";
import { TreeReorder, rotateRange, type ReorderPlan } from "./viewer_delta_reorder";
import { NodePresence } from "./viewer_delta_presence";
import { focusBoard, structuralRoots, groupParent, canMoveSelection } from "./viewer_delta_selection";
import { DeltaBroadcast } from "./viewer_delta_broadcast";
import { assignInsertionOrder, captureNodeInsertion, captureNodeFields, cloneState, captureStatePatch, applyStatePatch, inverseStatePatch, ChildOrderHistory, type StatePatch } from "./viewer_delta_state";
import { createMapNormalizer } from "./viewer_delta_model";
import { captureHiddenNodePaint, refreshCapturedNodeFragment } from "./webgl_scene_tiles";
import { StableScenePatch, SceneBounds } from "./viewer_delta_scene";
import { addLocalSyncToolbar } from "./local_sync_toolbar";
import { connectImageInput, type NamedImage } from "./image_input";
import { writeImage, type ImageMeta } from "../shared/image_node";
import { connectFlashGeneration } from "./flash_generation";
import { toggleDropdown, closeOnOutsideClick } from "./viewer-filter-menu";
import { displayScripts } from "./viewer-filter-scripts";
import { ScriptPaint } from "./viewer-filter-script-paint";
import { viewerFilter } from "./viewer-filter-controller";
import { filterSceneInput, ViewerFilterScene } from "./viewer-filter-scene";
import { BUILTIN_SIGMA_TYPES, MONEY_CARD_SIZE, isMoneyNode, moneyCardContent, moneyKindOf } from "../shared/money_card";
import { SigmaContext, evaluateDerived, type SigmaTypeDef } from "../shared/derived_values";
import { ConcretenessView, hasConcretenessData, concretenessSubtree, reconnectConcretenessCopies } from "../shared/concreteness_axis";
import {
  captureClipboard,
  closedRelationEdges,
  copiedNodeValues,
  copiedRelationEdgeValues,
  pasteClipboard as planClipboardPaste,
  type ClipboardSnapshotNode,
  type PastedSnapshotNode,
} from "../shared/clipboard_subtree";
import { EdgeGraphLinkSelectionAdapter } from "./edge_graphlink_selection_adapter";
import { dispersePositionFrame, disperseGuideEndpoints } from "./disperse_frame";
import type { ForceSnapshot } from "../shared/force_seam_interface";
import { circularCentres, disperseGroupBoundaries, disperseOptions, type DisperseViewOptions } from "../shared/disperse_layout";
import { DisperseForceController } from "./disperse_force_controller";
import { initializeViewerTheme } from "./viewer_theme";
import { laneLinkGeometry } from "../shared/lane_layout";
import { laneGrabMove, laneNavigationTarget, type LaneGrid } from "../shared/lane_navigation";
import { LaneViewController } from "./lane_view_controller";
import { prepareRadialLayout, radialPositions } from "../shared/radial_layout";
import { surfaceLayoutForKind } from "../shared/surface_layout";
import { laneFrames, laneLinkParts, laneNodeInput } from "./lane_scene";
import { renderUpdateMetrics } from "../rendering/render_update_metrics";
import { sanitizeGraphLinkAttributes } from "../shared/graph_link_attributes";
import { readAgentNode, agentNodeMetric, agentNodeLod } from "../shared/agent_node_data";
import { initialLifecycleAnimationMapping, petCatalog, resolvePetSprite } from "./agent_node_assets";
import agentNodeCss from "../shared/agent_node.css?inline";
const agentNodeStyle = document.createElement("style");
agentNodeStyle.textContent = agentNodeCss;
document.head.append(agentNodeStyle);
const agentNodePresence = new NodePresence(readAgentNode);
import { OrreryNetwork } from "./orrery_network";
import { AgentActivityOverlay } from "./agent_activity_overlay";
import { AgentPane } from "./agent_pane";
import {
  layout as layoutPortLayout,
  TreeSpanCache,
  type LayoutSpace,
  type LayoutMode,
  type LayoutNodeMetric, type LayoutNodePosition,
  type LayoutOptions,
  type LayoutResult,
  type StructuredLayoutMode,
  type VisibleLayoutGraph,
} from "../shared/layout_port";
import {
  migrateSurfaceViewFromMapRead,
  isLegacyBalancedTreeSurface,
  sanitizeSurfaceLayoutDirection,
  sanitizeSurfaceSpace,
} from "../shared/surface_view_migration";
import {
  canonicalSurfaceViewName,
  normalizeNodeDrawStyle,
  type AliasDrawState,
  type NodeDrawInput,
  type NodeDrawStyle,
  type NodeDrawSurface,
  type ScopeLockDrawState,
  sanitizeStatus,
} from "../shared/node_draw_port";
import { renderNode as renderNodeSvg, nodeSelectionFrameRect, nodeStatusOutline } from "../shared/node_draw_svg";
import { DerivedNodeCache, RetainedSvgScene, ScopeDerivedCache } from "./incremental_scene";
import { FrameInvalidation } from "./frame_invalidation";
import { markupBounds, type MarkupBox } from "./markup_bounds";
import { replaceNodePaint, captureSvgPaintScene, capturedNodeElements, sceneWorldBounds } from "./webgl_scene_tiles";
import { autoSizeInlineEditor, InlineNodeEditorPreview } from "./inline_node_editor";
import { hasPrimaryModifier, isAltLetter, keyboardPlatform, nodeLabelEditAction, type ViewerKeyboardMode } from "./viewer_keyboard";
import { reorderInsertionIndex } from "../shared/reorder_insertion";
import { treeGrabMove } from "../shared/tree_grab";
import { routeParentChildEdge, type ParentChildSurfaceMode } from "../shared/parent_child_edge_adapter";
import type { EdgeRouteStyle } from "../shared/edge_route";
import { applyMarkdownLinkNodeInput, editInputForMarkdownLinkNode, isMarkdownLinkSubtype, localPathLinkToOpen, safeExternalLinkToOpen } from "../shared/markdown_link_node";
import { resolveMarkdownFilePreviewTarget, type MarkdownFilePreviewTarget } from "../shared/markdown_file_preview";
import { parseMmText, treeToMm } from "../shared/mm_exporter";
import { nearestEdgePortSideForGraphLinkEdit } from "./edge_adapters/graphlink_endpoint_edit";
import { buildTableViewModel, directTableViewChildren, renderTableViewHtml } from "./table_view";
import { postSaveCommand, SaveStateTracker, unionTouches, type SaveTouches } from "./save_command";
import { sameValue } from "../shared/map_changes";
import { childrenOnScope, edgeScopeRootOf, isWithinScope, parentScopeRootOf } from "../shared/scope_plane";
import { scopeView } from "./scope_view_client";
import {
  type RenderEdge,
  type RenderGroupBoundary,
  type RenderNode,
  type RenderSnapshot,
  WebGLRenderingProjection,
  screenToWorld,
  worldToScreen,
} from "./webgl_projection";
import { collectDirectScene } from "./direct_surface";
import { edgeDetailsTitle, resolveEdgeDetailsPreview, reifiedNodeId, reifyEdge, relationEdgeScope, ReifyEdgeError } from "../shared/edge_details";
import { resolveNodeDetailsPreview } from "../shared/node_details_preview";
import { detailsIndicatorVisible, syncDetailsIndicatorNodes, placeEdgeDetailsIndicators, indicatorRect, edgeDetailsIndicatorSvg, edgeLabelBox } from "../rendering/details_indicator";
import { connectionOf, emptyPaintInput, extensionAttributeKeys, fieldPainter, ownDrawing, ownLabelBox, ownNodeMeasure, resolvePainter, type LabelBox, type NodePaintInput } from "../rendering/node_draw_registry";
import { paintSvg } from "../rendering/paint_svg";
import { SvgPictures } from "../rendering/svg_pictures";
import type { PaintCommand } from "../rendering/webgl_scene_tiles";
import { advanceGesture, arrowVectors, directionalTarget, firstDrawnTarget } from "../shared/selection_navigation";
import { DirectSelection } from "../rendering/direct_selection";
import { buildDirectScene, paintDirectNodes, edgeCommands, edgePaintOwner, nodePaintCommands, paintInputFor } from "../rendering/direct_scene";

import { CanvasSceneTiles } from "../rendering/canvas_scene_tiles";
import { hitTestDirect, hitTestPainted, type PaintedHit, type RowHit } from "../rendering/scene_hit";
import { onLatexReady } from "../rendering/latex_paint";
import type { AgentPaintPayload, FolderPreviewPayload } from "../rendering/paint_payloads";
import { AUTHORED_COLORS, branchColor } from "../shared/design_tokens";
import { DIRECT_THEMES, samplePath, setLabelMeasurer, type DirectTheme } from "../rendering/paint_factory";
import { onImageChange } from "../rendering/image_bitmaps";
import { fieldLeadMetric, layoutFieldHits, NAMELESS, type DecoratedField, type DecoratedToggle } from "../rendering/node_fields";
import { markRows, PaintContexts } from "../rendering/paint_context";
import { createFieldEditor, type FieldEditor, type FieldEditTarget, type FieldPlace } from "./field_editor";
import { TASK_ATTR, TASK_EXTENSION, TASK_EXTENSION_REF } from "../shared/task_node";
import { AGENT_ICON_EXTENSION_NAME, AGENT_ICON_REF } from "../shared/record_model/agent_icon";
import { TASK_LIST_EXTENSION, TASK_LIST_EXTENSION_REF, TASK_LIST_ORDER_ATTR } from "../shared/task_order";
import { carriesExtensionName, extensionsAfter } from "../shared/record_model/extensions";
import type { CollapseHit } from "../rendering/common_scene_paint";
import type { DirectAnnotation, DirectPart, DirectSceneRequest } from "../rendering/direct_types";

type PublicLayoutOptions = Pick<LayoutOptions, "spacing" | "direction" | "depthAlign" | "edge" | "link">;

const fileInput = document.getElementById("file-input") as HTMLInputElement;
const loadDefaultBtn = document.getElementById("load-default");
const runAircraftVisualCheckBtn = document.getElementById("run-aircraft-visual-check");
const stopVisualCheckBtn = document.getElementById("stop-visual-check");
const modeFlashBtn = document.getElementById("mode-flash");
const modeRapidBtn = document.getElementById("mode-rapid");
const modeDeepBtn = document.getElementById("mode-deep");
const viewTreeBtn = document.getElementById("view-tree");
const viewLogicChartBtn = document.getElementById("view-logic-chart");
const viewRadialBtn = document.getElementById("view-radial");
const viewTimelineBtn = document.getElementById("view-timeline");
const viewSystemBtn = document.getElementById("view-system");
const viewScatterBtn = document.getElementById("view-scatter");
const scopeNavBtn = document.getElementById("scope-nav-btn") as HTMLButtonElement | null;
const localFsToggleBtn = document.getElementById("local-fs-toggle") as HTMLButtonElement | null;
const componentTabularToggleBtn = document.getElementById("component-tabular-toggle") as HTMLButtonElement | null;
const cameraFollowBtn = document.getElementById("camera-follow-btn") as HTMLButtonElement | null;
const scatterToolbarEl = document.getElementById("scatter-toolbar") as HTMLElement | null;
const scatterNormalBtn = document.getElementById("scatter-normal") as HTMLButtonElement | null;
const scatterAddNodeBtn = document.getElementById("scatter-add-node") as HTMLButtonElement | null;
const scatterAddEdgeBtn = document.getElementById("scatter-add-edge") as HTMLButtonElement | null;
const scatterColorizeBtn = document.getElementById("scatter-colorize") as HTMLButtonElement | null;
const scatterDeleteBtn = document.getElementById("scatter-delete") as HTMLButtonElement | null;
const scatterAnimateBtn = document.getElementById("scatter-animate") as HTMLButtonElement | null;
const scatterReflowBtn = document.getElementById("scatter-reflow") as HTMLButtonElement | null;
const scatterRepulsionInput = document.getElementById("scatter-repulsion") as HTMLInputElement | null;
const scatterEdgeLengthInput = document.getElementById("scatter-edge-length") as HTMLInputElement | null;
const penToolBtn = document.getElementById("pen-tool") as HTMLButtonElement | null;
const drawToolbarEl = document.getElementById("draw-toolbar") as HTMLElement | null;
const drawSelectBtn = document.getElementById("draw-select") as HTMLButtonElement | null;
const drawPenBtn = document.getElementById("draw-pen") as HTMLButtonElement | null;
const drawHighlighterBtn = document.getElementById("draw-highlighter") as HTMLButtonElement | null;
const drawDateBtn = document.getElementById("draw-date") as HTMLButtonElement | null;
const drawEraserBtn = document.getElementById("draw-eraser") as HTMLButtonElement | null;
const penWidthInput = document.getElementById("pen-width") as HTMLInputElement | null;
const penColorBtns = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-pen-color]"));
const importBtn = document.getElementById("import-btn");
const importMenu = document.getElementById("import-menu");
const importFileBtn = document.getElementById("import-file-btn") as HTMLButtonElement | null;
const importVaultBtn = document.getElementById("import-vault-btn") as HTMLButtonElement | null;
const downloadBtn = document.getElementById("download-btn");
const downloadMmBtn = document.getElementById("download-mm-btn");
const exportVaultBtn = document.getElementById("export-vault-btn") as HTMLButtonElement | null;
const hamburgerBtn = document.getElementById("hamburger-btn");
const hamburgerMenu = document.getElementById("hamburger-menu");
const exportBtn = document.getElementById("export-btn");
const exportMenu = document.getElementById("export-menu");
const integrateBtn = document.getElementById("integrate-btn");
const integrateMenu = document.getElementById("integrate-menu");
const setVaultPathBtn = document.getElementById("set-vault-path-btn") as HTMLButtonElement | null;
const integrateVaultLiveBtn = document.getElementById("integrate-vault-live-btn") as HTMLButtonElement | null;
const integrateStopBtn = document.getElementById("integrate-stop-btn") as HTMLButtonElement | null;
const vaultSyncBadgeEl = document.getElementById("vault-sync-badge") as HTMLElement | null;
const viewerHomeLinkEl = document.getElementById("viewer-home-link") as HTMLAnchorElement | null;
const metaPanelEl = document.querySelector(".meta-panel") as HTMLElement | null;
const toolbarEl = document.querySelector(".toolbar") as HTMLElement | null;
const modeMetaEl = document.getElementById("mode-meta") as HTMLElement;
const scopeMetaEl = document.getElementById("scope-meta") as HTMLElement;
const scopeSummaryEl = document.getElementById("scope-summary") as HTMLElement;
const metaEl = document.getElementById("meta") as HTMLElement;
const statusEl = document.getElementById("status") as HTMLElement;
const modeBadgeEl = document.getElementById("mode-badge") as HTMLElement | null;
const visualCheckEl = document.getElementById("visual-check");
const board = document.getElementById("board") as HTMLElement;
const KEYBOARD_PLATFORM = keyboardPlatform(navigator.platform);
const primaryModifier = (event: Pick<KeyboardEvent, "ctrlKey" | "metaKey">): boolean => hasPrimaryModifier(event, KEYBOARD_PLATFORM);
// A world-positioned Linear panel can exceed the viewport. Native focus must
// not scroll the app itself; all map movement belongs to the camera.
document.querySelector<HTMLElement>(".app")?.style.setProperty("overflow", "clip");
const canvas = document.getElementById("canvas") as unknown as SVGSVGElement;
const webglCanvas = document.getElementById("webgl-canvas") as HTMLCanvasElement | null;
const paintCanvas = document.getElementById("paint-canvas") as HTMLCanvasElement | null;
let canvasTiles: CanvasSceneTiles | null = null;
const linearPanelEl = document.querySelector(".linear-panel") as HTMLElement | null;
const linearMenuEl = document.getElementById("linear-menu") as HTMLElement | null;
const linearMenuToggleBtn = document.getElementById("linear-menu-toggle") as HTMLButtonElement | null;
const linearAdjustControlsEl = document.getElementById("linear-adjust-controls") as HTMLElement | null;
const linearFontDecBtn = document.getElementById("linear-font-dec") as HTMLButtonElement | null;
const linearFontIncBtn = document.getElementById("linear-font-inc") as HTMLButtonElement | null;
const linearFontResetBtn = document.getElementById("linear-font-reset") as HTMLButtonElement | null;
const linearResizeHandleEl = document.getElementById("linear-resize-handle") as HTMLElement | null;
const linearTextEl = document.getElementById("linear-text") as HTMLTextAreaElement;
const linearMetaEl = document.getElementById("linear-meta") as HTMLElement | null;
const linearApplyBtn = document.getElementById("linear-apply") as HTMLButtonElement | null;
const linearResetBtn = document.getElementById("linear-reset") as HTMLButtonElement | null;
const cheatsheetEl = document.getElementById("shortcut-cheatsheet") as HTMLElement | null;
const homeScreenEl = document.getElementById("home-screen") as HTMLElement | null;
const homeScopeTreeEl = document.getElementById("home-scope-tree") as HTMLElement | null;
const scopeNavCloseBtn = document.getElementById("scope-nav-close") as HTMLButtonElement | null;
const localFsPanelEl = document.getElementById("local-fs-panel") as HTMLElement | null;
const localFsCloseBtn = document.getElementById("local-fs-close") as HTMLButtonElement | null;
const localFsRootInputEl = document.getElementById("local-fs-root-input") as HTMLInputElement | null;
const localFsConnectBtn = document.getElementById("local-fs-connect") as HTMLButtonElement | null;
const localFsRefreshBtn = document.getElementById("local-fs-refresh") as HTMLButtonElement | null;
const localFsStatusEl = document.getElementById("local-fs-status") as HTMLElement | null;
const localFsTreeEl = document.getElementById("local-fs-tree") as HTMLElement | null;
const localFsPreviewTitleEl = document.getElementById("local-fs-preview-title") as HTMLElement | null;
const localFsPreviewEl = document.getElementById("local-fs-preview") as HTMLElement | null;
const appEl = document.querySelector(".app") as HTMLElement | null;
const cloudSyncBadgeEl = document.getElementById("cloud-sync-badge") as HTMLElement;
const cloudPullBtn = document.getElementById("cloud-pull") as HTMLButtonElement;
const cloudPushBtn = document.getElementById("cloud-push") as HTMLButtonElement;
const cloudUseLocalBtn = document.getElementById("cloud-use-local") as HTMLButtonElement;
const cloudUseCloudBtn = document.getElementById("cloud-use-cloud") as HTMLButtonElement;
const collabSyncBadgeEl = document.getElementById("collab-sync-badge") as HTMLElement | null;
const collabDisplayNameInputEl = document.getElementById("collab-display-name") as HTMLInputElement | null;
const collabJoinTokenInputEl = document.getElementById("collab-join-token") as HTMLInputElement | null;
const collabMetaEl = document.getElementById("collab-meta") as HTMLElement | null;
const collabJoinBtn = document.getElementById("collab-join-btn") as HTMLButtonElement | null;
const collabLeaveBtn = document.getElementById("collab-leave-btn") as HTMLButtonElement | null;
const entityListPanelEl = document.getElementById("entity-list-panel") as HTMLElement | null;
const entityListTreeEl = document.getElementById("entity-list-tree") as HTMLElement | null;
const entityListSearchEl = document.getElementById("entity-list-search") as HTMLInputElement | null;
const entityListCloseBtn = document.getElementById("entity-list-close") as HTMLButtonElement | null;
const entityScopeListEl = document.getElementById("entity-scope-list") as HTMLElement | null;
const conflictPanelEl = document.getElementById("conflict-panel") as HTMLElement | null;
const conflictLocalTreeEl = document.getElementById("conflict-local-tree") as HTMLElement | null;
const conflictRemoteTreeEl = document.getElementById("conflict-remote-tree") as HTMLElement | null;
const conflictDiffSummaryEl = document.getElementById("conflict-diff-summary") as HTMLElement | null;
const conflictCloseBtn = document.getElementById("conflict-close") as HTMLButtonElement | null;
const conflictUseLocalBtn = document.getElementById("conflict-use-local") as HTMLButtonElement | null;
const conflictUseRemoteBtn = document.getElementById("conflict-use-remote") as HTMLButtonElement | null;
const markdownPreviewPanelEl = document.getElementById("markdown-preview-panel") as HTMLElement | null;
const markdownPreviewBodyEl = document.getElementById("markdown-preview-body") as HTMLElement | null;
const markdownPreviewCloseBtn = document.getElementById("markdown-preview-close") as HTMLButtonElement | null;
const markdownPreviewSwitchBtn = document.getElementById("markdown-preview-switch") as HTMLButtonElement | null;
const v4PanelBtn = document.getElementById("v4-panel-btn") as HTMLButtonElement | null;
const v4PanelEl = document.getElementById("v4-panel") as HTMLElement | null;
const v4PanelCloseBtn = document.getElementById("v4-panel-close") as HTMLButtonElement | null;
const v4RefreshBtn = document.getElementById("v4-refresh-btn") as HTMLButtonElement | null;
const v4FlashStatusEl = document.getElementById("v4-flash-status") as HTMLElement | null;
const v4DraftListEl = document.getElementById("v4-draft-list") as HTMLElement | null;
const v4VaultStatusEl = document.getElementById("v4-vault-status") as HTMLElement | null;
const v4VaultPathEl = document.getElementById("v4-vault-path") as HTMLElement | null;
const v4ConflictStatusEl = document.getElementById("v4-conflict-status") as HTMLElement | null;
const v4GithubStatusEl = document.getElementById("v4-github-status") as HTMLElement | null;
const v4SelectedSourceEl = document.getElementById("v4-selected-source") as HTMLElement | null;
const v4AddStickyBtn = document.getElementById("v4-add-sticky-btn") as HTMLButtonElement | null;
const v4AddDecisionBtn = document.getElementById("v4-add-decision-btn") as HTMLButtonElement | null;
const v4SourceTextEl = document.getElementById("v4-source-text") as HTMLTextAreaElement | null;
const v4CreateDraftBtn = document.getElementById("v4-create-draft-btn") as HTMLButtonElement | null;
const v4ApplyDraftBtn = document.getElementById("v4-apply-draft-btn") as HTMLButtonElement | null;

const NODE_COMPONENT_ATTR = "m3e:component";
const LEGACY_VIEW_TYPE_ATTR = "m3e:view-type";

type RegisteredNodeComponentKind = "tabular";
type TabularDensity = "compact" | "regular";
type TabularMaxHeight = "small" | "medium" | "large";

interface TabularComponentProps {
  density: TabularDensity;
  columns: "auto";
  maxHeight: TabularMaxHeight;
}

interface TabularNodeComponent {
  version: 1;
  kind: "tabular";
  props: TabularComponentProps;
  source: "canonical" | "legacy";
}

type NodeComponent = TabularNodeComponent | { version: 1; kind: "meeting-card" } | { version: 1; kind: "money" };
const meetingCardSpec = { version: 1, kind: "meeting-card" } as const;
const meetingCardSize = { w: 356, h: 200 };
const moneyCardSpec = { version: 1, kind: "money" } as const;

/** Σ context for a state: the workspace extensionDefs, then the built-in ones (Database_Spec 9.1, 10.8). */
const sigmaContexts = new WeakMap<object, { defs: unknown; ctx: SigmaContext }>();
function sigmaContextFor(state: AppState): SigmaContext {
  const cached = sigmaContexts.get(state);
  if (cached && cached.defs === state.extensionDefs) return cached.ctx;
  const workspace = (state.extensionDefs ?? []) as unknown as SigmaTypeDef[];
  const known = new Set(workspace.map((def) => `${def.name}@${def.version}`));
  const ctx = new SigmaContext([...workspace, ...BUILTIN_SIGMA_TYPES.filter((def) => !known.has(`${def.name}@${def.version}`))]);
  sigmaContexts.set(state, { defs: state.extensionDefs, ctx });
  return ctx;
}

/** Fixed card size of a node whose type draws a card (meeting-card, money); undefined otherwise. */
function nodeCardSize(node: TreeNode | undefined): { w: number; h: number } | undefined {
  if (!node) return undefined;
  if (node.nodeType === "text" && !node.extensions?.length && mermaidSource(node.details || "")) return { w: 276, h: 184 };
  const kind = parseNodeComponent(node)?.kind;
  if (kind === "meeting-card") return meetingCardSize;
  if (kind === "money") return MONEY_CARD_SIZE[moneyKindOf(node.attributes || {})];
  return undefined;
}
const meetingCardButton = document.getElementById("component-meeting-card") as HTMLButtonElement | null;
/** Node types that Node PN puts on the selected nodes. Each draws the whole node, so one replaces the other. */
const nodeTypeButtons = [
  { button: document.getElementById("component-task") as HTMLButtonElement | null, name: TASK_EXTENSION, ref: TASK_EXTENSION_REF, first: { [TASK_ATTR.status]: "open" } },
  { button: document.getElementById("component-task-list") as HTMLButtonElement | null, name: TASK_LIST_EXTENSION, ref: TASK_LIST_EXTENSION_REF, first: { [TASK_LIST_ORDER_ATTR]: "due" } },
  { button: document.getElementById("component-agent") as HTMLButtonElement | null, name: AGENT_ICON_EXTENSION_NAME, ref: AGENT_ICON_REF, first: {} },
];

const DEFAULT_TABULAR_PROPS: TabularComponentProps = {
  density: "regular",
  columns: "auto",
  maxHeight: "medium",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function sanitizeTabularProps(raw: unknown): TabularComponentProps {
  const props = isRecord(raw) ? raw : {};
  const density = props["density"] === "compact" ? "compact" : "regular";
  const maxHeight = props["maxHeight"] === "small" || props["maxHeight"] === "large"
    ? props["maxHeight"]
    : "medium";
  return {
    density,
    columns: "auto",
    maxHeight,
  };
}

function parseNodeComponent(node: TreeNode): NodeComponent | null {
  const attrs = node.attributes || {};
  const raw = attrs[NODE_COMPONENT_ATTR];
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (!isRecord(parsed) || parsed["version"] !== 1) {
        return null;
      }
      if (parsed["kind"] === "meeting-card" && !isAliasNode(node)) return meetingCardSpec;
      if (parsed["kind"] !== "tabular") {
        return null;
      }
      return {
        version: 1,
        kind: "tabular",
        props: sanitizeTabularProps(parsed["props"]),
        source: "canonical",
      };
    } catch {
      return null;
    }
  }

  if (node.nodeType === "meeting-card") return meetingCardSpec;
  if (isMoneyNode(node) && !isAliasNode(node)) return moneyCardSpec;
  if ((attrs[LEGACY_VIEW_TYPE_ATTR] || "").trim() === "table") {
    return {
      version: 1,
      kind: "tabular",
      props: { ...DEFAULT_TABULAR_PROPS },
      source: "legacy",
    };
  }

  return null;
}

function serializedTabularComponentSpec(): string {
  return JSON.stringify({
    version: 1,
    kind: "tabular" satisfies RegisteredNodeComponentKind,
    props: DEFAULT_TABULAR_PROPS,
  });
}

type RoutingSwitcherLane = "node" | "scope";

interface RoutingScopeTarget {
  id: string;
  label: string;
  parentId: string | null;
  depth: number;
}

let routingSwitcherEl: HTMLElement | null = null;
let routingSwitcherOpen = false;
let routingSwitcherLane: RoutingSwitcherLane = "scope";
let routingScopeTargets: RoutingScopeTarget[] = [];
let routingScopeIndex = 0;
let routingScopeTargetId: string | null = null;
let routingPanKeyDown = false;
let routingScopeHoldDown = false;
let routingWheelCarryX = 0;
let routingWheelCarryY = 0;

type MarkdownPreviewMode = "manual" | "hover" | "pinned";
const MARKDOWN_HOVER_OPEN_DELAY_MS = 400;
const MARKDOWN_HOVER_CLOSE_DELAY_MS = 300;
const MARKDOWN_PREVIEW_CACHE_TTL_MS = 10_000;
let markdownPreviewMode: MarkdownPreviewMode | null = null;
type DetailsPreviewTarget = { kind: "node"; nodeId: string } | { kind: "edges"; linkIds: readonly string[] };
let markdownPreviewTarget: DetailsPreviewTarget | null = null;
function previewsNode(id: string): boolean { return markdownPreviewTarget?.kind === "node" && markdownPreviewTarget.nodeId === id; }
function samePreviewTarget(a: DetailsPreviewTarget | null, b: DetailsPreviewTarget | null): boolean {
  return a?.kind === "node" ? b?.kind === "node" && a.nodeId === b.nodeId
    : a?.kind === "edges" ? b?.kind === "edges" && a.linkIds.join("\0") === b.linkIds.join("\0") : !b;
}
let markdownHoverOpenTimer: ReturnType<typeof setTimeout> | null = null;
let markdownHoverCloseTimer: ReturnType<typeof setTimeout> | null = null;
let markdownPreviewRequestId = 0;
let markdownPreviewAbortController: AbortController | null = null;
const markdownPreviewCache = new Map<string, { cachedAt: number; payload: LocalFsReadResponse }>();

function cancelMarkdownHoverOpen(): void {
  if (markdownHoverOpenTimer !== null) {
    clearTimeout(markdownHoverOpenTimer);
    markdownHoverOpenTimer = null;
  }
}

function cancelMarkdownHoverClose(): void {
  if (markdownHoverCloseTimer !== null) {
    clearTimeout(markdownHoverCloseTimer);
    markdownHoverCloseTimer = null;
  }
}

function syncMarkdownPreviewMode(mode: MarkdownPreviewMode | null, target: string | DetailsPreviewTarget | null): void {
  markdownPreviewMode = mode;
  markdownPreviewTarget = typeof target === "string" ? { kind: "node", nodeId: target } : target;
  const nodeId = markdownPreviewTarget?.kind === "node" ? markdownPreviewTarget.nodeId : null;
  if (!markdownPreviewPanelEl) return;
  if (mode) markdownPreviewPanelEl.dataset["previewMode"] = mode;
  else delete markdownPreviewPanelEl.dataset["previewMode"];
  if (nodeId) markdownPreviewPanelEl.dataset["previewNodeId"] = nodeId;
  else delete markdownPreviewPanelEl.dataset["previewNodeId"];
}

function hideMarkdownPreview(): void {
  cancelMarkdownHoverOpen();
  cancelMarkdownHoverClose();
  markdownPreviewRequestId += 1;
  markdownPreviewAbortController?.abort();
  markdownPreviewAbortController = null;
  syncMarkdownPreviewMode(null, null);
  if (markdownPreviewPanelEl) markdownPreviewPanelEl.hidden = true;
}

function showMarkdownPreview(src: string, title: string, mode: MarkdownPreviewMode, target: string | DetailsPreviewTarget, source: "details" | "file" | "manual" = "manual", renderBody = true): void {
  if (!markdownPreviewPanelEl || !markdownPreviewBodyEl) return;
  syncMarkdownPreviewMode(mode, target);
  const nodeId = typeof target === "string" ? target : target.kind === "node" ? target.nodeId : "";
  markdownPreviewPanelEl.hidden = false;
  placeMarkdownPreview();
  markdownPreviewPanelEl.dataset.previewSource = source;
  if (markdownPreviewSwitchBtn) {
    markdownPreviewSwitchBtn.hidden = source === "manual" || !nodeId || !detailsPreviewForNode(nodeId) || !markdownPreviewTargetForNode(nodeId);
    markdownPreviewSwitchBtn.textContent = source === "file" ? "details に戻る" : "文書を開く";
  }
  markdownPreviewBodyEl.scrollTop = 0;
  const titleEl = markdownPreviewPanelEl.querySelector(".markdown-preview-title") as HTMLElement | null;
  if (titleEl) titleEl.textContent = title;
  if (!renderBody) return;
  const mdRender = (globalThis as any).renderMarkdownInto as
    | ((target: HTMLElement, src: string, options?: { preserveBreaks?: boolean }) => Promise<void>)
    | undefined;
  if (typeof mdRender === "function") {
    void mdRender(markdownPreviewBodyEl, src, { preserveBreaks: source === "details" });
  } else {
    markdownPreviewBodyEl.textContent = src;
  }
}


function placeMarkdownPreview(): void {
  const panel = markdownPreviewPanelEl;
  if (!panel || panel.hidden) return;
  const rects = (selector: string) => Array.from(document.querySelectorAll(selector), el => el.getBoundingClientRect()).filter(r => r.width > 0 && r.height > 0);
  const top = Math.max(60, ...rects(".wb-topbar, .viewer-filter-bar, .viewer-filter-menu").map(r => r.bottom + 8));
  const right = Math.max(14, ...rects(".wb-right-panel, .wb-panel-tab").map(r => innerWidth - r.left + 8));
  panel.style.top = `${top}px`;
  panel.style.right = `${right}px`;
  panel.style.maxHeight = `${Math.max(0, innerHeight - top - 64)}px`;
}
const markdownPlacementFrame = new FrameInvalidation(placeMarkdownPreview);
window.addEventListener("resize", () => markdownPlacementFrame.invalidate());
const markdownPlacementRoot = document.getElementById("workbench-root");
if (markdownPlacementRoot) {
  new MutationObserver(() => { if (!markdownPreviewPanelEl?.hidden) markdownPlacementFrame.invalidate(); })
    .observe(markdownPlacementRoot, { subtree: true, childList: true, attributes: true });
  new ResizeObserver(() => markdownPlacementFrame.invalidate()).observe(markdownPlacementRoot);
}

function toggleMarkdownPreviewForSelectedNode(): void {
  if (!markdownPreviewPanelEl) return;
  if (!markdownPreviewPanelEl.hidden) {
    hideMarkdownPreview();
    return;
  }
  if (!map || !viewState.selectedNodeId) {
    setStatus("No node selected for markdown preview.");
    return;
  }
  const node = getNode(viewState.selectedNodeId);
  const body = [node.details || "", node.note || ""].filter(Boolean).join("\n\n");
  if (!body.trim()) {
    setStatus("Selected node has no details or note.");
    return;
  }
  showMarkdownPreview(body, `Markdown: ${node.text || "(untitled)"}`, "manual", node.id);
}

if (markdownPreviewCloseBtn) {
  markdownPreviewCloseBtn.addEventListener("click", () => hideMarkdownPreview());
}

markdownPreviewPanelEl?.addEventListener("pointerenter", () => {
  cancelMarkdownHoverOpen();
  cancelMarkdownHoverClose();
});

markdownPreviewPanelEl?.addEventListener("click", (event) => {
  if (event.target === markdownPreviewCloseBtn) return;
  pinDetailsHoverPreview();
});

markdownPreviewSwitchBtn?.addEventListener("click", () => {
  if (markdownPreviewTarget?.kind !== "node" || (markdownPreviewMode !== "hover" && markdownPreviewMode !== "pinned")) return;
  const nodeId = markdownPreviewTarget.nodeId;
  if (markdownPreviewPanelEl?.dataset.previewSource === "file") showNodeDetailsPreview(nodeId, markdownPreviewMode);
  else void showMarkdownFilePreviewForNode(nodeId, markdownPreviewMode);
});

markdownPreviewPanelEl?.addEventListener("pointerleave", () => {
  if (markdownPreviewMode === "hover") {
    scheduleMarkdownHoverClose();
  }
});

board.addEventListener("pointerdown", () => cancelMarkdownHoverOpen(), { capture: true });
board.addEventListener("pointermove", () => {
  if (!markdownHoverBlocked()) return;
  cancelMarkdownHoverOpen();
  if (markdownPreviewMode === "hover") hideMarkdownPreview();
}, { capture: true });

function normalizeDocId(raw: string | null, fallback: string): string {
  const trimmed = (raw || "").trim();
  if (!trimmed) {
    return fallback;
  }
  return trimmed.replace(/[\\/]/g, "_");
}

function basenameFromPath(rawPath: string): string {
  const trimmed = rawPath.replace(/[\\/]+$/g, "");
  const parts = trimmed.split(/[\\/]/).filter(Boolean);
  return parts[parts.length - 1] || trimmed || "root";
}

const BASE_PATH = detectBrowserBasePath();
const viewerLocation = parseViewerLocation(window.location, BASE_PATH);
const STANDALONE_FIXTURE_VIEWER = !BASE_PATH && !viewerLocation && window.location.pathname === "/viewer.html";
const fixtureSearchParams = STANDALONE_FIXTURE_VIEWER ? new URLSearchParams(window.location.search) : null;
const queryParams = viewerLocation?.query ?? (fixtureSearchParams ?? new URLSearchParams());
const REQUESTED_RENDERER = (queryParams.get("renderer") || "webgl").trim().toLowerCase();
const WEBGL_RENDERER_REQUESTED = REQUESTED_RENDERER === "webgl";
const WEBGL_DEBUG_REQUESTED = queryParams.get("webglDebug") === "1";
const REQUESTED_SURFACE = (queryParams.get("surface") || "").trim().toLowerCase();
const LOCAL_FS_VIEW_ROOT = queryParams.get("localFsRoot") || "";
const LOCAL_FS_VIEW_MODE = Boolean(LOCAL_FS_VIEW_ROOT.trim());
const LINK_ACCESS_MODE = (queryParams.get("access") || "edit").toLowerCase();
const liveNetwork = REQUESTED_SURFACE === "agent-network" ? new NetworkProjection(async (actorId, peerId) => {
  const query = new URLSearchParams({ actor: actorId, ...(peerId ? { peer: peerId } : {}) });
  const response = await fetch(browserUrlPath(`/api/orrery/messages?${query}`));
  // Sources without a log have no whole messages to read; their excerpts stay.
  if (response.status === 404) return [];
  if (!response.ok) throw new Error("messages_unavailable");
  return (await response.json()).messages;
}, () => scheduleRender()) : null;
const READ_ONLY_LINK = !!liveNetwork || LOCAL_FS_VIEW_MODE || LINK_ACCESS_MODE === "view";
const DEFAULT_WORKSPACE_ID = "ws_REMH1Z5TFA7S93R3HA0XK58JNR";
const DEFAULT_WORKSPACE_LABEL = "Akaghef-personal";
const DEFAULT_MAP_ID = "map_BG9BZP6NRDTEH1JYNDFGS6S3T5";
const DEFAULT_MAP_LABEL = "開発";
const DEFAULT_MAP_SLUG = "beta-dev";
const SECONDARY_MAP_ID = "map_10226A7F0MEKDVNMEXC7HH4GNV";
const MAP_META: Record<string, { label: string; slug: string }> = {
  [DEFAULT_MAP_ID]: { label: DEFAULT_MAP_LABEL, slug: DEFAULT_MAP_SLUG },
  [SECONDARY_MAP_ID]: { label: "研究", slug: "beta-research" },
};
const WORKSPACE_ID = normalizeDocId(viewerLocation?.workspaceId ?? fixtureSearchParams?.get("ws") ?? null, DEFAULT_WORKSPACE_ID);
const WORKSPACE_LABEL = DEFAULT_WORKSPACE_LABEL;
const REQUESTED_MAP_ID = viewerLocation?.mapId ?? fixtureSearchParams?.get("map") ?? null;
const REQUESTED_SCOPE_ID = viewerLocation?.scopeId ?? fixtureSearchParams?.get("scope") ?? null;
const HAS_EXPLICIT_MAP_ID = REQUESTED_MAP_ID !== null;
const LOCAL_MAP_ID = liveNetwork ? "agent-network" : normalizeDocId(REQUESTED_MAP_ID, DEFAULT_MAP_ID);
const CLOUD_MAP_ID = normalizeDocId(queryParams.get("cloud"), LOCAL_MAP_ID);
const MAP_LABEL = LOCAL_FS_VIEW_MODE ? `Local: ${basenameFromPath(LOCAL_FS_VIEW_ROOT)}` : (MAP_META[LOCAL_MAP_ID]?.label ?? LOCAL_MAP_ID);
const MAP_SLUG = LOCAL_FS_VIEW_MODE ? "local-fs" : (MAP_META[LOCAL_MAP_ID]?.slug ?? LOCAL_MAP_ID);
const COLLAB_PREFS_KEY = `m3e:collab:${WORKSPACE_ID}`;
const AUTOSAVE_DELAY_MS = 700;
const MAX_UNDO_STEPS = 200;
function createTabId(): string {
  const maybeRandomUuid = globalThis.crypto?.randomUUID;
  if (typeof maybeRandomUuid === "function") {
    return maybeRandomUuid.call(globalThis.crypto);
  }
  const randomPart = Math.random().toString(36).slice(2, 10);
  return `tab_${Date.now().toString(36)}_${randomPart}`;
}

const TAB_ID = createTabId();
const LINEAR_TEXT_FONT_SCALE_MIN = 0.6;
const LINEAR_TEXT_FONT_SCALE_MAX = 1.4;
const LINEAR_TEXT_FONT_SCALE_STEP = 0.1;
const LINEAR_PANEL_WIDTH_MIN = 220;
const LINEAR_PANEL_WIDTH_MAX = 10000;
const FLOW_SURFACE_PREVIEW_MAX_DETAIL = 1;
const FLOW_SURFACE_PREVIEW_FONT = 24;
const FLOW_SURFACE_PREVIEW_TITLE_HEIGHT = 38;
const FLOW_SURFACE_PREVIEW_COL_GAP = 28;
const FLOW_SURFACE_PREVIEW_ROW_GAP = 30;
const FLOW_SURFACE_PREVIEW_PAD_X = 26;
const FLOW_SURFACE_PREVIEW_PAD_Y = 18;
const FLOW_SURFACE_PREVIEW_NODE_PAD_X = 14;
const FLOW_SURFACE_PREVIEW_NODE_HEIGHT = 34;
const FLOW_SURFACE_ROW_GAP = 84;

function isReadOnlyLink(): boolean {
  return READ_ONLY_LINK;
}

function blockReadOnlyAction(label = "Read-only link. Use the editor link to change this map."): boolean {
  if (!isReadOnlyLink()) {
    return false;
  }
  setStatus(label, true);
  return true;
}

function isReadOnlyAllowedKey(event: KeyboardEvent): boolean {
  if (event.key === "Escape") return true;
  if (event.key.startsWith("Arrow")) return true;
  if (["[", "]", "-", "=", "+", "0", "?", " "].includes(event.key)) return true;
  if (!event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) {
    return (currentSurfaceIsScatterMode() && event.key.toLowerCase() === "r") || ["i", "j", "k", "b"].includes(event.key.toLowerCase());
  }
  if (event.altKey && !event.ctrlKey && !event.metaKey) {
    return ["h", "v", "d"].includes(event.key.toLowerCase());
  }
  if (primaryModifier(event) && !event.altKey) {
    return ["c", "s", "o"].includes(event.key.toLowerCase());
  }
  return false;
}

interface BcStateMessage {
  type: "STATE_UPDATE";
  fromTabId: string;
  state: AppState;
  savedAt: string;
}

interface ClipboardSyncRecord {
  type: "M3E_CLIPBOARD_UPDATE";
  fromTabId: string;
  encoded: string;
  writtenAt: number;
}

let bc: BroadcastChannel | null = null;
let deltaBroadcast: DeltaBroadcast<AppState> | null = null;
let clipboardBc: BroadcastChannel | null = null;
let lastServerSavedAt: string | null = null;
let lastServerBaseState: AppState | null = null;
let saveStateTracker: SaveStateTracker<AppState> | null = null;
let saveInFlight: Promise<boolean> | null = null;
let preparedSaveState: AppState | null = null;
let preparedSaveView = "";

function saveViewKey(): string {
  return JSON.stringify([currentScopeRootId(), viewState.surfaceViewMode, viewState.surfaceLayoutDirection, viewState.surfaceSpace]);
}

function trackSavedState(persisted?: Pick<AppState, "scopes" | "surfaces">): void {
  if (!map) return;
  const base = cloneStateForSave(map.state)!;
  // The viewer supplies missing scope/surface entries on read. A first view
  // selection must create those entries against the actual server before-image.
  if (persisted) {
    for (const field of ["scopes", "surfaces"] as const) {
      const normalized = base[field];
      const stored = persisted[field];
      if (!stored) delete base[field];
      else if (normalized) {
        for (const id of Object.keys(normalized)) if (!stored[id]) delete normalized[id];
      }
    }
    for (const [id, scope] of Object.entries(base.scopes ?? {})) {
      const primary = persisted.scopes?.[id]?.primarySurfaceId;
      if (primary === undefined) delete scope.primarySurfaceId;
      else scope.primarySurfaceId = primary;
    }
  }
  lastServerBaseState = base;
  saveStateTracker = new SaveStateTracker(base, map.state, { indexedEdges: true });
  preparedSaveState = null;
}

function markSaveChanges(touches?: SaveTouches): void {
  if (map) { agentNodePresence.change(map.state, touches?.nodes, !touches); aliasIndex.change(map.state,touches?.nodes,!touches); }
  deltaBroadcast?.mark(touches);
  if (!map || !lastServerBaseState) return;
  if (!saveStateTracker || saveStateTracker.state !== map.state || saveStateTracker.base !== lastServerBaseState) {
    saveStateTracker = new SaveStateTracker(lastServerBaseState, map.state);
    saveStateTracker.mark(); // Undo/import/whole-state replacement.
  }
  saveStateTracker.mark(touches);
}

function markSaveCollectionReplacement(field: "scopes" | "surfaces" | "linearNotesByScope", before: object | undefined, after: object | undefined): void {
  const left = (before ?? {}) as Record<string, unknown>;
  const right = (after ?? {}) as Record<string, unknown>;
  const ids = [...new Set([...Object.keys(left), ...Object.keys(right)])]
    .filter(id => !sameValue(left[id], right[id]));
  // Even an empty replacement can change collection presence.
  if (ids.length || Boolean(before) !== Boolean(after)) markSaveChanges({ [field]: ids });
}

interface UndoSnapshot {
  delta?: StatePatch;
  concretenessLevel?: number;
  scopeRootId?: string;
  state: AppState;
  collapsedIds?: string[];
  selectedNodeId: string;
  selectedNodeIds: string[];
  selectionAnchorId: string | null;
}

interface LinearLineMap {
  nodeId: string;
  lineIndex: number;
  startOffset: number;
  endOffset: number;
}

interface LinearNodeDraft {
  label: string;
  children: LinearNodeDraft[];
}


let map: SavedMap | null = null;
const agentPane = new AgentPane(board, toolbarEl);
const agentActivity = new AgentActivityOverlay(board, entries => agentPane.setAgents(entries));
board.addEventListener("m3e:agent-pane-layout-changed", () => applyZoom());
const orreryNetwork = new OrreryNetwork({ board, canvas, toolbar: toolbarEl, render: () => render(), fit: () => { fitDocument(); }, cycleFit: (reverse) => cycleFit(reverse), point: clientToCanvasPoint,
  observe: snapshot => agentActivity.setSnapshot(snapshot),
  directHit: (event) => event instanceof PointerEvent ? directPointerHit(event, event.target instanceof Element ? event.target : null) : null,
  edgePath: (linkId) => directRequest?.edges.find((edge) => edge.id === linkId)?.d ?? null,
});
let fatalLoadError = false;
let visibleOrder: string[] = [];
let statusTimer: ReturnType<typeof setTimeout> | null = null;
let autosaveTimer: ReturnType<typeof setTimeout> | null = null;
let localSaveFailure: string | null = null;
let localSaveRevision = 0;
let localSavedRevision = -1;
const FIT_MODES = ["graph", "subtree", "graph-linear", "node"] as const;
type FitMode = typeof FIT_MODES[number];
let fitCycleMode: FitMode | null = null;
let fitCycleScope = "";
const FIT_LABELS: Record<FitMode, string> = {
  graph: "graph全体", subtree: "選択ノード＋子孫", "graph-linear": "graph＋linear panel", node: "選択ノード",
};
let inlineEditor: { nodeId: string; input: HTMLTextAreaElement; mode: "node-text" | "alias-label" | "target-text"; preview?: InlineNodeEditorPreview; lowest?: number } | null = null;
const nodeDrawInputs = new Map<string, NodeDrawInput>();
const nodeAuxMarkup = new Map<string, string>();
const scopeLayoutCaches = new ScopeDerivedCache(() => ({
  metrics: new DerivedNodeCache<LayoutNodeMetric>(),
  spans: new TreeSpanCache(),
  previews: new DerivedNodeCache<FlowPreviewLayout | null>(),
  result: new DerivedNodeCache<LayoutResult>(),
}));
let activeLayoutCache = scopeLayoutCaches.get("");
let layoutMetricCache = activeLayoutCache.metrics;
/** A formula or a font that arrives after the first layout changes widths. Drop the metric cache and paint again. */
function invalidateMeasuredLayout(): void {
  layoutMetricCache.begin(true);
  scheduleRender();
}
/** Width of one sample per label weight: what the last render measured with. */
let paintedFontMetrics = "";
function labelFontMetrics(): string {
  return [450, 500, 600, 700].map((weight) => drawnTextWidth("Mgil0円あ図", 100, weight)).join(",");
}
function installLabelMeasurer(): void {
  setLabelMeasurer(drawnTextWidth);
  paintedFontMetrics = labelFontMetrics();
}
/** A finished font load matters only when it changed the widths the last render used. */
function onFontsLoaded(): void {
  if (paintedFontMetrics && paintedFontMetrics !== labelFontMetrics()) invalidateMeasuredLayout();
}
onLatexReady(() => invalidateMeasuredLayout());
document.fonts?.ready?.then(onFontsLoaded).catch(() => { /* a rejected font set still keeps the fallback metrics */ });
document.fonts?.addEventListener?.("loadingdone", onFontsLoaded);
const nodeSvgCache = new DerivedNodeCache<ReturnType<typeof renderNodeSvg>>();
const edgeSvgCache = new DerivedNodeCache<string>();
let treeSpanCache = activeLayoutCache.spans;
const svgPictures = new SvgPictures(canvas, () => viewState.zoom * (window.devicePixelRatio || 1));
const retainedSvgScene = new RetainedSvgScene<MarkupBox>(() => svgPictures.refresh());
const currentSvgViewport = () => cameraViewport(viewState, _boardViewportRect.width, _boardViewportRect.height, cameraMotion?.to);
const filterScene = new ViewerFilterScene();
const scriptPaint = new ScriptPaint();
let hadScriptPaint = false;
window.addEventListener("storage", displayScripts.sync);
function applyViewFilter(): void {
  const { result, selection } = viewerFilter.getSnapshot();
  if (result.active || filterScene.active || scriptPaint.active || hadScriptPaint) retainedSvgScene.materialize();
  filterScene.apply(canvas, result, selection, map?.state.nodes || {}, scriptPaint);
  hadScriptPaint = scriptPaint.active;
  retainedSvgScene.refreshViewport(currentSvgViewport());
  syncAgentActivity();
}

function syncAgentActivity(): void {
  if (!map || !lastLayout || !agentNodePresence.has(map.state)) {
    agentActivity.clear();
    orreryNetwork.setCanvasObservation(false);
    return;
  }
  const { result } = viewerFilter.getSnapshot();
  const visible = new Set([...nodeDrawInputs.keys()].filter(id => !result.active || result.nodes.has(id)));
  orreryNetwork.setCanvasObservation(agentActivity.updateMap(
    LOCAL_MAP_ID, map.state, lastLayout, visible, agentNodePresence.ids(map.state), currentScopeRootId(),
  ));
}
let appliedRules = displayScripts.getSnapshot().active;
displayScripts.subscribe(() => {
  const {active} = displayScripts.getSnapshot();
  if (active === appliedRules) return;
  appliedRules = active;
  scriptPaint.reset(map?.state, active);
  if (!lastLayout) return;
  if (canvas.dataset.directPaint === "1") { scheduleRender(); return; }
  applyViewFilter();
  if (webglSurfaceSupported()) scheduleWebGLProjectionActivation();
});
let paintedFilter = viewerFilter.getSnapshot();
viewerFilter.subscribe(() => {
  const previous = paintedFilter;
  paintedFilter = viewerFilter.getSnapshot();
  if (paintedFilter.selection === previous.selection || !lastLayout || !map) return;
  // enterMap publishes synchronously inside the first render. Re-entering
  // collection there registers every relation twice in the selection index.
  if (paintedFilter.mapId !== previous.mapId) return;
  // The SVG path mutates opacity before the click returns and does not bump
  // the render revision. A deferred render would leave the paint scene bright
  // and would change that revision, so Tree and Disperse repaint in place.
  if (canvas.dataset.directPaint === "1") {
    const state = orreryNetwork.readView(map.state);
    lineSelection.begin(lastLayout, `${LOCAL_MAP_ID}:${normalizedCurrentScopeId()}:${viewState.concretenessLevel}`);
    renderDirectSurface(state, lastLayout, laneView.displayRootId());
    return;
  }
  applyViewFilter();
  if (webglSurfaceSupported()) scheduleWebGLProjectionActivation();
});
let patchDocumentScene: ((touches: SaveTouches, reorder?: ReorderPlan, childrenUnchanged?: boolean) => boolean) | null = null;
let retainedTree: TreeReorder | null = null;
const retainedSceneBounds = new SceneBounds();
let incrementalProjection = false;
let localEditBatchDepth = 0;
const localEditBatch: Array<SaveTouches | undefined> = [];
let renderRevision = 0;
let snapshotNodeCache = new WeakMap<SVGGraphicsElement, { key: string; value: RenderNode }>();
let snapshotEdgeCache = new WeakMap<SVGGeometryElement, { key: string; value: RenderEdge }>();
type LineLabelEditorOptions = { value: string; anchor: () => { x: number; y: number } | null; commit: (value: string) => void };
let inlineEdgeLabelEditor: { nodeId: string; input: HTMLTextAreaElement; options?: LineLabelEditorOptions } | null = null;
let contentWidth = 1600;
let contentHeight = 900;
let contentMinX = 0;
let contentMinY = 0;
let webglPaintedSelection = new Set<string>();
let webglPaintedPrimary = "";
let webglPaintedLink: string | null = null;
let renderedMetaPrefix = "";
let renderedMetaSuffix = "";
let webglProjection: WebGLRenderingProjection | null = null;
let webglRendererActive = false;
let webglFallbackReason: string | null = null;
let webglHoveredNodeId: string | null = null;
let webglHoverFrame: number | null = null;
let webglLastSnapshot: RenderSnapshot | null = null;
let directSnapshot: RenderSnapshot | null = null;
let directRequest: DirectSceneRequest | null = null;
let directSelection: DirectSelection | null = null;
let navigationTarget: string | null = null;
let directCollapseHits: CollapseHit[] = [];
/** Viewer-local open set for the decomposed field column. Not stored on the map. */
const fieldTreeOpen = new Set<string>();
let directFields: DecoratedField[] = [];
let directToggles: DecoratedToggle[] = [];
let directParts: DirectPart[] = [];
let fieldEditorInstance: FieldEditor | null = null;
let directRowHits: RowHit[] = [];
/** What painters read besides their node. Made anew for every drawing. */
let paintContexts: PaintContexts | null = null;
/** Switches of painted nodes that only this page knows. Not stored on the map. */
const nodePaintViews = new Map<string, Record<string, string>>();
/**
 * Set while the pointer is down on something a painter put in a node's box. `still` never becomes a drag.
 * `edited` is the field that was being edited then: the press ends that edit.
 */
let paintedPress: { hit: PaintedHit; still: boolean; edited: FieldEditTarget | null } | null = null;
/** The last two presses, each judged before it did anything. One beside the board was on nothing. */
let presses: Array<{ at: number; x: number; y: number; painted: PaintedHit | null; nodeId: string | null }> = [];
/**
 * The row selected last, and with it the list that is being worked in. Any other way to select a node clears it.
 * Without a `nodeId` the last row is gone, and the list itself is selected in its place.
 */
let rowCursor: { listId: string; nodeId?: string; index: number } | null = null;
let paintedAgentBand = "";
let agentFrameHandle = 0;
let webglActivationFrame: number | null = null;
/** Bumped every time Tree or Disperse replaces its paint scene. WebGL presents that generation. */
let directSceneGeneration = 0;
let presentedSceneGeneration = -1;
let webglNeedsPresent = false;
let webglDragBaseSnapshot: RenderSnapshot | null = null;
let webglGraphLinkControls: HTMLElement | null = null;
let webglGraphLinkDragState: {
  pointerId: number;
  linkId: string;
  endpoint: LinkEndpointKind;
  handle: HTMLButtonElement;
  startX: number;
  startY: number;
  dragged: boolean;
} | null = null;

type CameraTarget = { cameraX: number; cameraY: number; zoom: number };
type CameraMoveOptions = { animate?: boolean; durationMs?: number };
type AnnotationTool = "select" | "pen" | "highlighter" | "date" | "eraser";
type PenStrokeDraft = {
  pointerId: number;
  scopeId: string;
  points: PenPoint[];
  d: string;
  stroke: string;
  strokeWidth: number;
  opacity: number;
};
type AnnotationRenderResult = { svg: string; maxX: number; maxY: number };

const CAMERA_MOTION_DURATION_MS = 300;
const PEN_STROKE_WIDTH = 2;
const HIGHLIGHTER_STROKE_WIDTH = 12;
const HIGHLIGHTER_OPACITY = 0.36;
const TEXT_ANNOTATION_FONT_SIZE = 34;
const PEN_POINT_MIN_DISTANCE = 2;
const ERASER_HIT_RADIUS = 26;
let cameraMotion: {
  raf: number | null;
  from: CameraTarget;
  to: CameraTarget;
  startedAt: number | null;
  primed: boolean;
  durationMs: number;
} | null = null;
let annotationTool: AnnotationTool = "select";
let penDraft: PenStrokeDraft | null = null;
let eraserPointerId: number | null = null;
let activePenStrokeColor: string = AUTHORED_COLORS.pen;
let activePenStrokeWidth = PEN_STROKE_WIDTH;

function buildHomeHref(): string {
  return buildHomePath(BASE_PATH, viewerLocation?.workspaceId);
}

if (viewerHomeLinkEl) {
  viewerHomeLinkEl.href = buildHomeHref();
}
let lastLayout: LayoutResult | null = null;
let visualCheckRunId = 0;
let undoStack: UndoSnapshot[] = [];
let redoStack: UndoSnapshot[] = [];
let grabSession: {
  map: SavedMap;
  sourceId: string;
  before: UndoSnapshot;
  collapsedIds: Set<string>;
  pendingSave: boolean;
  moved: boolean;
  orderHistory: ChildOrderHistory;
} | null = null;
let linearDirty = false;
let linearDisplayedScopeId = "";
let linearLineMap: LinearLineMap[] = [];
let suppressLinearSelectionSync = false;
let flowSurfaceDetailLevel = 0;
const linearNotesByScope: Record<string, string> = {};
let linearPanelCanvasWidth = 340;
let linearResizeState: { pointerId: number; startClientX: number; startCanvasWidth: number } | null = null;
let cloudSyncEnabled = false;
let cloudSyncExists = false;
let cloudSavedAt: string | null = null;
let cloudMapVersion: number | null = null;
let cloudConflictPending = false;
let linearTransformStatus: LinearTransformStatus | null = null;
let linearTextFontScale = 1;
let linearAdjustMenuOpen = false;
let linearMenuVisible = false;
let homeScreenVisible = false;
let entityListVisible = false;
let presenceMap: Map<string, { userId: string; color: string; nodeId: string }[]> = new Map();
let presenceEs: EventSource | null = null;
let changedNodeIds: Set<string> = new Set();
let conflictPanelVisible = false;
let conflictRemoteState: AppState | null = null;
let conflictUseLocalAction: (() => void) | null = null;
let conflictUseRemoteAction: (() => void) | null = null;
type VaultIntegrationMode = "off" | "obsidian-live";
interface VaultUiPrefs {
  vaultPath: string;
  integrationMode: VaultIntegrationMode;
  sourceOfTruth: "sqlite" | "vault-md";
}
interface VaultWatchStatusResponse {
  ok: true;
  mapId: string;
  vaultPath: string;
  integrationMode: VaultIntegrationMode;
  sourceOfTruth: "sqlite" | "vault-md";
  running: boolean;
  lastInboundAt: string | null;
  lastOutboundAt: string | null;
  lastError: string | null;
}
interface VaultWatchSseEvent {
  type: "watch-started" | "watch-stopped" | "vault-to-m3e" | "m3e-to-vault" | "watch-error";
  mapId: string;
  vaultPath: string;
  timestamp: string;
  detail?: string;
}
interface LocalFsEntry {
  name: string;
  relativePath: string;
  kind: "directory" | "file";
  extension: string;
  sizeBytes: number;
  modifiedAt: string;
  hasChildren?: boolean;
}
interface LocalFsPrefs {
  rootPath: string;
}
interface LocalFsListResponse {
  ok: true;
  rootPath: string;
  relativePath: string;
  absolutePath: string;
  entries: LocalFsEntry[];
  totalEntries: number;
  truncated: boolean;
}
interface LocalFsReadResponse {
  ok: true;
  rootPath: string;
  relativePath: string;
  absolutePath: string;
  name: string;
  extension: string;
  sizeBytes: number;
  modifiedAt: string;
  truncated: boolean;
  content: string;
}
const VAULT_UI_PREFS_KEY = `m3e:vault-ui:${LOCAL_MAP_ID}`;
const LOCAL_FS_PREFS_KEY = `m3e:local-fs:${LOCAL_MAP_ID}`;
let vaultUiPrefs: VaultUiPrefs = {
  vaultPath: "",
  integrationMode: "off",
  sourceOfTruth: "vault-md",
};
let localFsPrefs: LocalFsPrefs = {
  rootPath: "",
};
let vaultWatchEs: EventSource | null = null;
let vaultWatchRunning = false;
let vaultLastInboundAt: string | null = null;
let vaultLastOutboundAt: string | null = null;
let vaultLastError: string | null = null;
let liveStreamVisibilityHandlerInstalled = false;
let localFsVisible = false;
let localFsSelectedPath: string | null = null;
let localFsLoadingPath: string | null = null;
let localFsChildrenByPath: Map<string, LocalFsEntry[]> = new Map();
let localFsExpandedPaths: Set<string> = new Set();
let v4PanelVisible = false;
let v4LatestDrafts: FlashDraftListItem[] = [];

// ── Scope Lock State ──
interface ClientScopeLock {
  scopeId: string;
  entityId: string;
  displayName: string;
  priority: number;
  lockId?: string;
}
interface CollabConfigResponse {
  ok: true;
  enabled: boolean;
  requiresJoinToken: boolean;
  workspaceId: string;
  workspaceLabel: string;
  mapId: string;
  mapLabel: string;
}
interface CollabPushResponse {
  ok: boolean;
  version: number;
  applied: string[];
  rejected: string[];
  conflicts: Array<{ nodeId: string; winner: string; loser: string }>;
  error?: string;
}
interface CollabPrefs {
  displayName: string;
  joinToken: string;
}
let scopeLockMap: Map<string, ClientScopeLock> = new Map(); // scopeId -> lock
let collabEntityId: string | null = null;
let collabToken: string | null = null;
let collabEventSource: EventSource | null = null;
let collabConfig: CollabConfigResponse | null = null;
let collabHeartbeatTimer: ReturnType<typeof setInterval> | null = null;
let activeContextMenu: HTMLElement | null = null;
type ScatterToolMode = "normal" | "add-node" | "add-edge" | "colorize" | "delete";
let scatterToolMode: ScatterToolMode = "normal";
/** Edge mode entered from the right-click menu ends after one edge. */
let scatterLinkOnce = false;
const SCATTER_REPULSION_DEFAULT = 200000;
const SCATTER_EDGE_LENGTH_DEFAULT = 180;
const SCATTER_NODE_RADIUS = 36;
const SCATTER_MIN_RADIUS = 18;
const SCATTER_DEPTH_SCALE = 2 / 3;
const SCATTER_MIN_SCALE = 0.52;
const STRUCTURED_CLIPBOARD_PREFIX = "M3E_CLIPBOARD_V1\n";
const STRUCTURED_CLIPBOARD_STORAGE_KEY = "m3e:subtree-clipboard:v1";
const STRUCTURED_CLIPBOARD_MAX_AGE_MS = 10 * 60 * 1000;
let scatterAnimationEnabled = true;
const disperseForce = new DisperseForceController();
let disperseForceUndoPending = false;
let disperseForceDirty = false;
let rankFlow = false;
let rankCycles = new Set<string>();
window.addEventListener("m3e:rank-flow", () => {
  if (!map || !currentSurfaceIsScatterMode() || isReadOnlyLink()) return;
  stopScatterAnimation(!rankFlow);
  rankFlow = !rankFlow;
  scatterAnimationEnabled = true;
  disperseForce.invalidate();

  disperseFitAfterSettle = true;
  render();
  if (rankFlow) {
    disperseForce.reheat();
    startScatterAnimation();
    setStatus(`Rank-flow · 閉路に含まれる線 ${rankCycles.size} 本`);
  }
});
let disperseForceSurface: MapSurface | null = null;
let disperseForceKey = "";
let disperseFitAfterSettle = false;
let dispersePauseOnRestore = false;
const disperseFrameTimes: number[] = [];
let disperseFastFrames = 0;
let disperseFastGate = "not started";
let scatterAnimationFrame: number | null = null;
let scatterRepulsion = SCATTER_REPULSION_DEFAULT;
let scatterEdgeLength = SCATTER_EDGE_LENGTH_DEFAULT;

let selectedGraphLinkId: string | null = null;
let linkPortDragState: {
  pointerId: number;
  linkId: string;
  endpoint: LinkEndpointKind;
  startX: number;
  startY: number;
  dragged: boolean;
} | null = null;
const DRAG_CENTER_BAND_HALF = 20;
const DRAG_EDGE_BAND = 14;
const DRAG_REORDER_TAIL = 28;
const DRAG_REORDER_PARENT_LANE_PAD = 96;
let viewState: ViewState = {
  selectedNodeId: "",
  selectedNodeIds: new Set<string>(),
  selectionAnchorId: null,
  currentScopeId: "",
  scopeHistory: [],
  currentScopeRootId: "",
  concretenessLevel: 0,
  thinkingMode: "rapid",
  surfaceViewMode: "tree",
  surfaceSpace: "normal",
  surfaceLayoutDirection: "right",
  surfaceDepthAlign: "packed",
  surfaceEdgeRoute: "bezier",
  surfaceLinkRoute: "simple-bezier",
  zoom: 1,
  cameraX: VIEWER_TUNING.pan.initialCameraX,
  cameraY: VIEWER_TUNING.pan.initialCameraY,
  cameraMove: {
    preset: "follow-selection",
    toggle: true,
    lockedNodeId: null,
    userFitZoom: null,
    userInteractedAt: 0,
  },
  panState: null,
  pinchState: null,
  clipboardState: null,
  linkSourceNodeId: "",
  selectedLinkId: "",
  reparentSourceIds: new Set<string>(),
  dragState: null,
  collapsedIds: new Set<string>(),
  reviewMode: false,
};
applyLinearTextFontScale(false);
syncLinearAdjustMenuUi();

function thinkingModeLabel(mode: ThinkingMode): string {
  switch (mode) {
    case "flash":
      return "Flash";
    case "deep":
      return "Deep";
    case "rapid":
    default:
      return "Rapid";
  }
}

function surfaceViewModeLabel(mode: SurfaceViewMode): string {
  if (mode === "radial") return "Radial";
  if (mode === "lane") return "Lane";
  if (mode === "system") return "System";
  if (mode === "scatter") return "Disperse";
  if (mode === "logic-chart") return "Logic Chart";
  if (mode === "timeline") return "Axial";
  return "Tree";
}

/** URL view selection is ephemeral: it never writes the map's primary surface. */
function requestedSurfaceViewMode(): SurfaceViewMode | null {
  if (REQUESTED_SURFACE === "scatter") return "scatter";
  if (REQUESTED_SURFACE === "radial") return "radial";
  if (REQUESTED_SURFACE === "tree") return "tree";
  return null;
}

function surfaceSpaceLabel(space: SurfaceSpace): string {
  if (space === "tight") return "Tight";
  if (space === "loose") return "Loose";
  return "Normal";
}

function surfaceLayoutDirectionLabel(direction: SurfaceLayoutDirection): string {
  return direction;
}

function surfaceKindForViewMode(mode: SurfaceViewMode): SurfaceKind {
  return mode;
}

function inferSurfaceViewModeForScope(scopeId: string): SurfaceViewMode {
  if (!map || !map.state.nodes[scopeId]) {
    return "tree";
  }
  const scope = map.state.scopes?.[inferredScopeId(scopeId)];
  const surface = scope?.primarySurfaceId ? map.state.surfaces?.[scope.primarySurfaceId] : null;
  if (surface?.kind) {
    return surface.kind;
  }
  const rawLayout = rawAttr(map.state.nodes[scopeId], "m3e:layout");
  if (rawLayout === "flow-lr") return "system";
  // Legacy persisted mode: migrate on read to the Tree two-sided preset.
  if (rawLayout === "mindmap" || rawLayout === "balanced-tree") return "tree";
  if (rawLayout === "logic-chart") return "logic-chart";
  if (rawLayout === "radial") return "radial";
  if (rawLayout === "timeline") return "timeline";
  if (rawLayout === "scatter") return "scatter";
  return "tree";
}

function sanitizeSurfaceDepthAlign(value: unknown): SurfaceDepthAlign {
  return value === "aligned" ? "aligned" : "packed";
}

function sanitizeSurfaceEdgeRoute(value: unknown): SurfaceEdgeRoute {
  if (value === "elbow" || value === "bezier" || value === "straight") {
    return value;
  }
  return "bezier";
}

function sanitizeSurfaceLinkRoute(value: unknown): SurfaceLinkRoute {
  if (value === "simple-bezier" || value === "orthogonal" || value === "straight") {
    return value;
  }
  return "simple-bezier";
}

function inferSurfaceSpaceForScope(scopeId: string, mode: SurfaceViewMode): SurfaceSpace {
  if (!map || !map.state.nodes[scopeId]) {
    return "normal";
  }
  const scope = map.state.scopes?.[inferredScopeId(scopeId)];
  const explicit = scope?.primarySurfaceId ? map.state.surfaces?.[scope.primarySurfaceId]?.surfaceView?.space : undefined;
  if (explicit) {
    return sanitizeSurfaceSpace(explicit);
  }
  return mode === "logic-chart" ? "tight" : "normal";
}

function inferSurfaceLayoutDirectionForScope(scopeId: string): SurfaceLayoutDirection {
  if (!map || !map.state.nodes[scopeId]) {
    return "right";
  }
  const scope = map.state.scopes?.[inferredScopeId(scopeId)];
  const explicit = scope?.primarySurfaceId ? map.state.surfaces?.[scope.primarySurfaceId]?.surfaceView?.direction : undefined;
  if (explicit) {
    return sanitizeSurfaceLayoutDirection(explicit);
  }
  const rawLayout = rawAttr(map.state.nodes[scopeId], "m3e:layout");
  if (isLegacyBalancedTreeSurface(rawLayout)) return "left/right";
  return "right";
}

function syncThinkingModeUi(): void {
  document.documentElement.dataset.surfaceViewMode = viewState.surfaceViewMode;
  document.documentElement.dataset.surfaceSpace = viewState.surfaceSpace;
  const mode = viewState.thinkingMode;
  const surfaceMode = structuredSurfaceMode();
  document.body.classList.toggle("scatter-surface-active", viewState.surfaceViewMode === "scatter");
  document.documentElement.dataset.surfaceLayoutDirection = viewState.surfaceLayoutDirection;
  document.documentElement.dataset.surfaceDepthAlign = viewState.surfaceDepthAlign;
  document.documentElement.dataset.surfaceEdgeRoute = viewState.surfaceEdgeRoute;
  document.documentElement.dataset.surfaceLinkRoute = viewState.surfaceLinkRoute;
  const layoutSuffix = surfaceMode && surfaceMode !== "radial"
    ? ` / ${surfaceSpaceLabel(viewState.surfaceSpace)} / ${surfaceLayoutDirectionLabel(viewState.surfaceLayoutDirection)}`
    : "";
  modeMetaEl.textContent = `mode: ${thinkingModeLabel(mode)} / ${surfaceViewModeLabel(viewState.surfaceViewMode)}${layoutSuffix} / level ${viewState.concretenessLevel}`;
  modeFlashBtn?.classList.toggle("is-active", mode === "flash");
  modeRapidBtn?.classList.toggle("is-active", mode === "rapid");
  modeDeepBtn?.classList.toggle("is-active", mode === "deep");
  viewTreeBtn?.classList.toggle("is-active", viewState.surfaceViewMode === "tree");
  viewLogicChartBtn?.classList.toggle("is-active", viewState.surfaceViewMode === "logic-chart");
  viewRadialBtn?.classList.toggle("is-active", viewState.surfaceViewMode === "radial");
  viewTimelineBtn?.classList.toggle("is-active", viewState.surfaceViewMode === "timeline");
  viewSystemBtn?.classList.toggle("is-active", viewState.surfaceViewMode === "system");
  viewScatterBtn?.classList.toggle("is-active", viewState.surfaceViewMode === "scatter");
  syncScatterToolbarUi();
}

function syncNodeComponentUi(): void {
  const selected = map && viewState.selectedNodeId ? map.state.nodes[viewState.selectedNodeId] : null;
  const component = selected ? parseNodeComponent(selected) : null;
  const isTabular = component?.kind === "tabular";
  if (meetingCardButton) {
    const active = selected?.nodeType === "meeting-card";
    meetingCardButton.classList.toggle("is-active", active);
    meetingCardButton.setAttribute("aria-pressed", String(active));
    meetingCardButton.disabled = !selected || isReadOnlyLink() || isFolderNode(selected) || isAliasNode(selected)
      || Boolean(selected.nodeType && selected.nodeType !== "text" && !active) || isTabular;
  }
  const typed = nodesForType();
  for (const { button, name } of nodeTypeButtons) {
    if (!button) continue;
    const active = typed.length > 0 && typed.every((node) => carriesExtensionName(node.extensions, name));
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
  }
  if (componentTabularToggleBtn) {
    componentTabularToggleBtn.classList.toggle("is-active", isTabular);
    componentTabularToggleBtn.setAttribute("aria-pressed", isTabular ? "true" : "false");
    componentTabularToggleBtn.disabled = !selected || isAliasNode(selected) || selected.nodeType === "meeting-card" || isMoneyNode(selected);
  }
}

/** The selected nodes that can carry a node type. An alias draws its target. */
function nodesForType(): TreeNode[] {
  if (!map) return [];
  return [...viewState.selectedNodeIds].flatMap((id) => map!.state.nodes[id] ?? []).filter((node) => !isAliasNode(node));
}

/** Puts a node type on every selected node, or takes it off when all of them carry it. The values stay (Database_Spec 10.4). */
function toggleNodeType({ name, ref, first }: (typeof nodeTypeButtons)[number]): void {
  if (blockReadOnlyAction()) return;
  const nodes = nodesForType();
  if (!nodes.length) {
    setStatus("alias には付けられません。指している node に付けてください。", true);
    return;
  }
  const attach = !nodes.every((node) => carriesExtensionName(node.extensions, name));
  const touched = { nodes: nodes.map((node) => node.id) };
  pushUndoSnapshot(touched, ["extensions", "attributes"]);
  for (const node of nodes) {
    const next = extensionsAfter(node.extensions, attach ? { add: [ref], remove: nodeTypeButtons.map((type) => type.name) } : { remove: [name] });
    if (next) node.extensions = next;
    else delete node.extensions;
    if (!attach) continue;
    const attributes = ensureNodeAttributes(node);
    for (const [key, value] of Object.entries(first)) attributes[key] ||= value;
  }
  touchDocument(false, touched);
  focusBoard(board);
}

function syncAccessModeUi(): void {
  document.body.classList.toggle("readonly-link", isReadOnlyLink());
  const banner = document.getElementById("readonly-banner") as HTMLElement | null;
  if (banner) {
    banner.hidden = !isReadOnlyLink();
  }
  document.querySelectorAll<HTMLElement>("[data-edit-only]").forEach((el) => {
    el.hidden = isReadOnlyLink();
  });
  if (linearTextEl) {
    linearTextEl.readOnly = isReadOnlyLink();
  }
  if (cloudPushBtn) cloudPushBtn.disabled = isReadOnlyLink() || cloudPushBtn.disabled;
  if (cloudUseLocalBtn) cloudUseLocalBtn.disabled = isReadOnlyLink() || cloudUseLocalBtn.disabled;
  if (collabJoinBtn) collabJoinBtn.disabled = isReadOnlyLink() || collabJoinBtn.disabled;
  syncNodeComponentUi();
}

function setThinkingMode(mode: ThinkingMode): void {
  if (viewState.thinkingMode === mode) {
    syncThinkingModeUi();
    return;
  }
  viewState.thinkingMode = mode;
  syncThinkingModeUi();
  setStatus(`Mode: ${thinkingModeLabel(mode)}`);
}

function setSurfaceViewMode(mode: SurfaceViewMode): void {
  if (viewState.surfaceViewMode === mode) {
    syncThinkingModeUi();
    return;
  }
  if (viewState.surfaceViewMode === "tree" && mode !== "tree") fieldEditorInstance?.commit();
  if (viewState.surfaceViewMode === "radial" && radialJob?.worker) {
    radialJob.worker.terminate();
    radialJob = null;
  }
  if (viewState.surfaceViewMode === "scatter" && mode !== "scatter") {
    stopScatterAnimation(true);
    if (rankFlow) { rankFlow = false; disperseForce.invalidate(); }
  }
  try { laneView.selectSurface(mode); } catch { setStatus("Lane の root node を指定し直してください。"); return; }
  viewState.surfaceViewMode = mode;
  viewState.surfaceSpace = inferSurfaceSpaceForScope(currentScopeRootId(), mode);
  viewState.surfaceLayoutDirection = inferSurfaceLayoutDirectionForScope(currentScopeRootId());
  syncMapModelStateFromRuntime();
  if (mode === "scatter") {
    disperseForce.invalidate();
  }
  _linearPanelLayoutDirty = true;
  syncThinkingModeUi();
  render();
  fitDocument();
  if (mode === "scatter" && scatterAnimationEnabled) {
    startScatterAnimation();
  }
  scheduleAutosave();
  setStatus(`View: ${surfaceViewModeLabel(mode)}`);
}

function setSurfaceSpace(space: SurfaceSpace): void {
  viewState.surfaceSpace = space;
  syncMapModelStateFromRuntime();
  _linearPanelLayoutDirty = true;
  syncThinkingModeUi();
  render();
  fitDocument();
  scheduleAutosave();
  setStatus(`Space: ${surfaceSpaceLabel(space)}`);
}

function setSurfaceLayoutDirection(direction: SurfaceLayoutDirection): void {
  viewState.surfaceLayoutDirection = direction;
  syncMapModelStateFromRuntime();
  _linearPanelLayoutDirty = true;
  syncThinkingModeUi();
  render();
  fitDocument();
  scheduleAutosave();
  setStatus(`Direction: ${surfaceLayoutDirectionLabel(direction)}`);
}

function setPublicLayoutOptions(options: Partial<PublicLayoutOptions>): void {
  if (options.direction) {
    viewState.surfaceLayoutDirection = sanitizeSurfaceLayoutDirection(options.direction);
  }
  if (options.depthAlign) {
    viewState.surfaceDepthAlign = sanitizeSurfaceDepthAlign(options.depthAlign);
  }
  if (options.edge?.route) {
    viewState.surfaceEdgeRoute = sanitizeSurfaceEdgeRoute(options.edge.route);
  }
  if (options.link?.route) {
    viewState.surfaceLinkRoute = sanitizeSurfaceLinkRoute(options.link.route);
  }
  if (viewState.surfaceViewMode === "lane") { syncMapModelStateFromRuntime(); scheduleAutosave(); }
  _linearPanelLayoutDirty = true;
  syncThinkingModeUi();
  render();
  fitDocument();
  window.dispatchEvent(new CustomEvent("m3e:layout-options-changed", {
    detail: {
      direction: viewState.surfaceLayoutDirection,
      depthAlign: viewState.surfaceDepthAlign,
      edgeRoute: viewState.surfaceEdgeRoute,
      linkRoute: viewState.surfaceLinkRoute,
    },
  }));
  setStatus("Layout options updated.");
}

function disperseSurface(): MapSurface | undefined {
  const primary = currentMapSurface();
  return primary?.kind === "scatter" ? primary : map?.state.surfaces?.[inferredSurfaceId(currentScopeRootId(), "scatter")];
}

let networkLayout: DisperseViewOptions = { placement: "circular", neighbourEmphasis: true };
function currentDisperseOptions(): DisperseViewOptions {
  if (liveNetwork) return networkLayout;
  return disperseOptions(disperseSurface()?.surfaceView?.disperse);
}

function circularPlacement(): boolean {
  return !rankFlow && currentSurfaceIsScatterMode() && currentDisperseOptions().placement === "circular";
}

function setDisperseOptions(patch: Partial<DisperseViewOptions>): void {
  if (patch.placement && rankFlow) {
    rankFlow = false;
    stopScatterAnimation(false);
    disperseForce.invalidate();
    render();
  }
  if (liveNetwork) {
    if (patch.placement) stopScatterAnimation(false);
    networkLayout = { ...networkLayout, ...patch };
    render();
    if (patch.placement) fitDocument({ animate: false });
    return;
  }
  if (!map || !currentSurfaceIsScatterMode() || isReadOnlyLink()) return;
  const before = currentDisperseOptions();
  const disperse = { ...before, ...patch };
  const placing = before.placement !== disperse.placement;
  if (!placing && before.neighbourEmphasis === disperse.neighbourEmphasis) return;
  if (placing) stopScatterAnimation(false);
  // A URL override may have no saved Disperse surface. Leave the primary
  // surface alone and touch only the option-owning surface.
  const root = currentScopeRootId();
  const id = inferredSurfaceId(root, "scatter");
  const surfaces = map.state.surfaces ??= {};
  const surface = disperseSurface() ?? (surfaces[id] = {
    id, scopeId: inferredScopeId(root), kind: "scatter", layout: surfaceLayoutForKind("scatter"), nodeViews: {},
  });
  trackSurface(surface);
  surface.surfaceView = { direction: viewState.surfaceLayoutDirection, space: viewState.surfaceSpace, disperse };
  markSaveChanges({ surfaces: [surface.id] });
  preparedSaveState = map.state;
  preparedSaveView = saveViewKey();
  scheduleAutosave(true);
  render();
  if (placing) fitDocument({ animate: false });
  focusBoard(board);
}

function syncScatterToolbarUi(): void {
  if (scatterToolbarEl) {
    scatterToolbarEl.hidden = viewState.surfaceViewMode !== "scatter";
  }
  const entries: Array<[HTMLButtonElement | null, ScatterToolMode]> = [
    [scatterNormalBtn, "normal"],
    [scatterAddNodeBtn, "add-node"],
    [scatterAddEdgeBtn, "add-edge"],
    [scatterColorizeBtn, "colorize"],
    [scatterDeleteBtn, "delete"],
  ];
  entries.forEach(([btn, mode]) => {
    btn?.classList.toggle("is-active", scatterToolMode === mode);
    btn?.setAttribute("aria-pressed", scatterToolMode === mode ? "true" : "false");
  });
  const { placement, neighbourEmphasis } = currentDisperseOptions();
  for (const [id, pressed] of [["scatter-force", placement === "force"], ["scatter-circular", placement === "circular"], ["scatter-neighbours", neighbourEmphasis]] as const) {
    const button = document.getElementById(id) as HTMLButtonElement | null;
    if (!button) continue;
    button.disabled = isReadOnlyLink() && !liveNetwork;
    button.classList.toggle("is-active", pressed);
    button.setAttribute("aria-pressed", String(pressed));
  }
  for (const control of [scatterAnimateBtn, scatterReflowBtn, scatterRepulsionInput, scatterEdgeLengthInput]) {
    if (control) control.disabled = placement === "circular";
  }
  scatterAnimateBtn?.classList.toggle("is-active", scatterAnimationEnabled && placement === "force");
  scatterAnimateBtn?.setAttribute("aria-pressed", scatterAnimationEnabled && placement === "force" ? "true" : "false");
  if (scatterRepulsionInput && document.activeElement !== scatterRepulsionInput) {
    scatterRepulsionInput.value = String(Math.round(scatterRepulsion));
  }
  if (scatterEdgeLengthInput && document.activeElement !== scatterEdgeLengthInput) {
    scatterEdgeLengthInput.value = String(Math.round(scatterEdgeLength));
  }
}

function setScatterToolMode(mode: ScatterToolMode): void {
  scatterToolMode = mode;
  scatterLinkOnce = false;
  if (mode !== "add-edge") {
    viewState.linkSourceNodeId = "";
  }
  syncScatterToolbarUi();
  scheduleRender();
  setStatus(`Disperse: ${mode.replace("-", " ")}`);
}

function toggleScatterAnimation(): void {
  if (circularPlacement()) return;
  setScatterAnimationEnabled(!scatterAnimationEnabled);
}

function setScatterAnimationEnabled(enabled: boolean): void {
  scatterAnimationEnabled = enabled;
  syncScatterToolbarUi();
  if (!enabled) {
    stopScatterAnimation(true);
    setStatus("Disperse animation stopped.");
    return;
  }
  if (!currentSurfaceIsScatterMode()) {
    setStatus("Switch to Disperse to animate layout.", true);
    return;
  }
  disperseForce.reheat();
  render();
  startScatterAnimation();
  setStatus("Disperse animation running.");
}

function syncMetaPanelToggleUi(): void {
  // no-op: toolbar button removed, meta panel toggled via "I" key
}

function toggleMetaPanelVisibility(): void {
  if (!metaPanelEl) {
    return;
  }
  metaPanelEl.hidden = !metaPanelEl.hidden;
  syncMetaPanelToggleUi();
}

function nowIso(): string {
  return new Date().toISOString();
}

function isImeComposingEvent(event: KeyboardEvent): boolean {
  if (event.isComposing) {
    return true;
  }
  const legacy = event as KeyboardEvent & { keyCode?: number };
  if (legacy.keyCode === 229) {
    return true;
  }
  return event.key === "Process";
}

function isTextEntryElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tagName = target.tagName.toLowerCase();
  return (
    tagName === "input" ||
    tagName === "textarea" ||
    tagName === "select" ||
    target.isContentEditable ||
    Boolean(target.closest("input, textarea, select, [contenteditable]"))
  );
}

function isNodePointerTarget(target: EventTarget | null): boolean {
  return target instanceof Element && Boolean(target.closest("[data-node-id]"));
}

function isShortcutLetter(event: KeyboardEvent, lowerKey: string, code: string): boolean {
  return event.key.toLowerCase() === lowerKey || event.code === code;
}

function isCopyNodePathShortcut(event: KeyboardEvent): boolean {
  if (!isShortcutLetter(event, "c", "KeyC")) {
    return false;
  }
  if (primaryModifier(event) && event.altKey && !event.shiftKey) {
    return true;
  }
  return primaryModifier(event) && event.shiftKey && !event.altKey;
}

function isCopyScopeIdShortcut(event: KeyboardEvent): boolean {
  if (!isShortcutLetter(event, "i", "KeyI")) {
    return false;
  }
  if (primaryModifier(event) && event.altKey && !event.shiftKey) {
    return true;
  }
  return primaryModifier(event) && event.shiftKey && !event.altKey;
}

function updateCloudSyncUi(): void {
  if (!cloudSyncBadgeEl) {
    return;
  }

  cloudSyncBadgeEl.classList.remove("on", "conflict");
  if (!cloudSyncEnabled) {
    cloudSyncBadgeEl.textContent = "Cloud: off";
    if (cloudPullBtn) cloudPullBtn.disabled = true;
    if (cloudPushBtn) cloudPushBtn.disabled = true;
    if (cloudUseLocalBtn) cloudUseLocalBtn.hidden = true;
    if (cloudUseCloudBtn) cloudUseCloudBtn.hidden = true;
    return;
  }

  cloudSyncBadgeEl.classList.add(cloudConflictPending ? "conflict" : "on");
  const savedAtLabel = cloudSavedAt ? cloudSavedAt : "none";
  cloudSyncBadgeEl.textContent = cloudConflictPending
    ? `Cloud: conflict (${savedAtLabel})`
    : `Cloud: on (${savedAtLabel})`;

  if (cloudPullBtn) cloudPullBtn.disabled = false;
  if (cloudPushBtn) cloudPushBtn.disabled = isReadOnlyLink();
  if (cloudUseLocalBtn) cloudUseLocalBtn.hidden = !cloudConflictPending;
  if (cloudUseCloudBtn) cloudUseCloudBtn.hidden = !cloudConflictPending;
  if (cloudUseLocalBtn) cloudUseLocalBtn.disabled = isReadOnlyLink();
}

function loadVaultUiPrefs(): void {
  try {
    const raw = window.localStorage.getItem(VAULT_UI_PREFS_KEY);
    if (!raw) {
      return;
    }
    const parsed = JSON.parse(raw) as Partial<VaultUiPrefs>;
    const storedMode = String(parsed.integrationMode || "");
    vaultUiPrefs = {
      vaultPath: String(parsed.vaultPath || ""),
      integrationMode: storedMode === "obsidian-live" || storedMode === "vault-live" ? "obsidian-live" : "off",
      sourceOfTruth: "vault-md",
    };
  } catch {
    vaultUiPrefs = {
      vaultPath: "",
      integrationMode: "off",
      sourceOfTruth: "vault-md",
    };
  }
}

function saveVaultUiPrefs(): void {
  window.localStorage.setItem(VAULT_UI_PREFS_KEY, JSON.stringify(vaultUiPrefs));
}

function closeToolbarMenus(): void {
  if (hamburgerMenu && !hamburgerMenu.hidden) hamburgerMenu.hidden = true;
  if (importMenu && !importMenu.hidden) importMenu.hidden = true;
  if (exportMenu && !exportMenu.hidden) exportMenu.hidden = true;
  if (integrateMenu && !integrateMenu.hidden) integrateMenu.hidden = true;
}

function syncVaultUi(): void {
  const pathLabel = vaultUiPrefs.vaultPath
    ? `Live: ${vaultWatchRunning ? "on (.md SoT)" : "ready (.md SoT)"}`
    : "Live: off";
  if (vaultSyncBadgeEl) {
    vaultSyncBadgeEl.textContent = pathLabel;
    vaultSyncBadgeEl.classList.toggle("on", vaultWatchRunning);
    vaultSyncBadgeEl.classList.toggle("conflict", Boolean(vaultLastError));
    if (vaultLastError) {
      vaultSyncBadgeEl.textContent = "Live: error";
    }
  }
  integrateVaultLiveBtn?.classList.toggle("is-active", vaultUiPrefs.integrationMode === "obsidian-live");
  integrateStopBtn!.disabled = !vaultWatchRunning;
  syncV4Panel(false);
}

function loadLocalFsPrefs(): void {
  try {
    const raw = window.localStorage.getItem(LOCAL_FS_PREFS_KEY);
    if (!raw) {
      return;
    }
    const parsed = JSON.parse(raw) as Partial<LocalFsPrefs>;
    localFsPrefs = {
      rootPath: String(parsed.rootPath || ""),
    };
  } catch {
    localFsPrefs = { rootPath: "" };
  }
  if (localFsRootInputEl) {
    localFsRootInputEl.value = localFsPrefs.rootPath;
  }
}

function saveLocalFsPrefs(): void {
  window.localStorage.setItem(LOCAL_FS_PREFS_KEY, JSON.stringify(localFsPrefs));
}

function setLocalFsStatus(message: string, isError = false): void {
  if (!localFsStatusEl) return;
  localFsStatusEl.textContent = message;
  localFsStatusEl.classList.toggle("is-error", isError);
}

function localFsRootLabel(rootPath: string): string {
  return basenameFromPath(rootPath);
}

function setLocalFsPreview(title: string, content: string): void {
  if (localFsPreviewTitleEl) localFsPreviewTitleEl.textContent = title;
  if (localFsPreviewEl) localFsPreviewEl.textContent = content;
}

function resetLocalFsTree(): void {
  localFsChildrenByPath = new Map();
  localFsExpandedPaths = new Set();
  localFsSelectedPath = null;
  localFsLoadingPath = null;
  setLocalFsPreview("Preview", "");
}

async function fetchLocalFsJson<T>(action: "list" | "read", params: Record<string, string>, init?: RequestInit): Promise<T> {
  const url = new URL(browserUrlPath(`/api/local-fs/${action}`), window.location.origin);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  const response = await fetch(url.toString(), init);
  const payload = await response.json().catch(() => null) as T | { error?: { message?: string } } | null;
  if (!response.ok) {
    const errorPayload = payload && typeof payload === "object" && "error" in payload ? payload : null;
    const message = errorPayload?.error?.message
      ? errorPayload.error.message
      : `HTTP ${response.status}`;
    throw new Error(message);
  }
  return payload as T;
}

async function loadLocalFsDirectory(relativePath = "", expand = true): Promise<void> {
  const rootPath = localFsPrefs.rootPath.trim();
  if (!rootPath) {
    setLocalFsStatus("Root path is empty.", true);
    return;
  }
  localFsLoadingPath = relativePath;
  renderLocalFsTree();
  try {
    const payload = await fetchLocalFsJson<LocalFsListResponse>("list", {
      rootPath,
      relativePath,
      maxEntries: "1000",
    });
    localFsPrefs.rootPath = payload.rootPath;
    saveLocalFsPrefs();
    if (localFsRootInputEl) localFsRootInputEl.value = payload.rootPath;
    localFsChildrenByPath.set(payload.relativePath, payload.entries);
    if (expand) {
      localFsExpandedPaths.add(payload.relativePath);
    }
    setLocalFsStatus(`${payload.absolutePath} (${payload.entries.length}/${payload.totalEntries})`);
  } catch (err) {
    setLocalFsStatus((err as Error).message, true);
  } finally {
    localFsLoadingPath = null;
    renderLocalFsTree();
  }
}

async function readLocalFsFile(relativePath: string, title: string): Promise<void> {
  const rootPath = localFsPrefs.rootPath.trim();
  if (!rootPath) return;
  localFsSelectedPath = relativePath;
  renderLocalFsTree();
  try {
    const payload = await fetchLocalFsJson<LocalFsReadResponse>("read", {
      rootPath,
      relativePath,
      maxBytes: String(256 * 1024),
    });
    setLocalFsPreview(
      `${payload.relativePath}${payload.truncated ? " (truncated)" : ""}`,
      payload.content,
    );
    setLocalFsStatus(`${payload.absolutePath} (${payload.sizeBytes} bytes)`);
  } catch (err) {
    setLocalFsPreview(title, "");
    setLocalFsStatus((err as Error).message, true);
  }
}

function markdownPreviewAllowedRoots(): string[] {
  if (LOCAL_FS_VIEW_MODE) {
    return [LOCAL_FS_VIEW_ROOT, vaultUiPrefs.vaultPath, localFsPrefs.rootPath];
  }
  return [vaultUiPrefs.vaultPath, localFsPrefs.rootPath];
}

function detailsPreviewForNode(nodeId: string): { title: string; body: string } | null {
  return map ? resolveNodeDetailsPreview(map.state.nodes[nodeId], map.state.nodes) : null;
}

function showNodeDetailsPreview(nodeId: string, mode: "hover" | "pinned"): void {
  const details = detailsPreviewForNode(nodeId);
  if (!details) return;
  cancelMarkdownHoverOpen();
  cancelMarkdownHoverClose();
  markdownPreviewRequestId += 1;
  markdownPreviewAbortController?.abort();
  markdownPreviewAbortController = null;
  showMarkdownPreview(details.body, details.title, mode, nodeId, "details");
}

function markdownHoverBlocked(): boolean {
  return Boolean(viewState.dragState || viewState.panState || viewState.pinchState || inlineEditor || inlineEdgeLabelEditor);
}

function markdownPreviewTargetForNode(nodeId: string): MarkdownFilePreviewTarget | null {
  const node = map?.state.nodes[nodeId];
  if (!node || isAliasNode(node)) return null;
  return resolveMarkdownFilePreviewTarget(node, {
    allowedRootPaths: markdownPreviewAllowedRoots(),
  });
}

function markdownPreviewCacheKey(target: MarkdownFilePreviewTarget): string {
  return `${target.rootPath}\u0000${target.relativePath}`;
}

async function showMarkdownFilePreviewForNode(nodeId: string, mode: "hover" | "pinned"): Promise<void> {
  const target = markdownPreviewTargetForNode(nodeId);
  if (!target) return;

  cancelMarkdownHoverOpen();
  cancelMarkdownHoverClose();
  markdownPreviewRequestId += 1;
  const requestId = markdownPreviewRequestId;
  markdownPreviewAbortController?.abort();
  markdownPreviewAbortController = null;

  const title = `Markdown: ${target.relativePath}`;
  const key = markdownPreviewCacheKey(target);
  const cached = markdownPreviewCache.get(key);
  if (cached && Date.now() - cached.cachedAt <= MARKDOWN_PREVIEW_CACHE_TTL_MS) {
    showMarkdownPreview(cached.payload.content, title, mode, nodeId, "file");
    return;
  }

  showMarkdownPreview("Loading…", title, mode, nodeId, "file");
  const controller = new AbortController();
  markdownPreviewAbortController = controller;
  try {
    const payload = await fetchLocalFsJson<LocalFsReadResponse>("read", {
      rootPath: target.rootPath,
      relativePath: target.relativePath,
      maxBytes: String(256 * 1024),
    }, { signal: controller.signal });
    if (requestId !== markdownPreviewRequestId || !previewsNode(nodeId)) return;
    markdownPreviewCache.set(key, { cachedAt: Date.now(), payload });
    const renderedTitle = `${title}${payload.truncated ? " (truncated)" : ""}`;
    showMarkdownPreview(payload.content, renderedTitle, markdownPreviewMode ?? mode, nodeId, "file");
  } catch (err) {
    if (controller.signal.aborted || requestId !== markdownPreviewRequestId) return;
    showMarkdownPreview(`Preview unavailable.\n\n${(err as Error).message}`, title, markdownPreviewMode ?? mode, nodeId, "file");
  } finally {
    if (markdownPreviewAbortController === controller) {
      markdownPreviewAbortController = null;
    }
  }
}

function scheduleMarkdownHoverOpen(nodeId: string): void {
  cancelMarkdownHoverOpen();
  if (markdownHoverBlocked()) return;
  if (markdownPreviewMode === "manual" || markdownPreviewMode === "pinned") return;
  if (!detailsPreviewForNode(nodeId) && !markdownPreviewTargetForNode(nodeId)) {
    if (markdownPreviewMode === "hover") scheduleMarkdownHoverClose();
    return;
  }
  cancelMarkdownHoverClose();
  if (markdownPreviewMode === "hover" && previewsNode(nodeId)) return;
  markdownHoverOpenTimer = setTimeout(() => {
    markdownHoverOpenTimer = null;
    if (markdownHoverBlocked()) return;
    if (detailsPreviewForNode(nodeId)) showNodeDetailsPreview(nodeId, "hover");
    else void showMarkdownFilePreviewForNode(nodeId, "hover");
  }, MARKDOWN_HOVER_OPEN_DELAY_MS);
}

function scheduleMarkdownHoverClose(): void {
  cancelMarkdownHoverOpen();
  cancelMarkdownHoverClose();
  if (markdownPreviewMode !== "hover") return;
  markdownHoverCloseTimer = setTimeout(() => {
    markdownHoverCloseTimer = null;
    if (markdownPreviewMode === "hover") hideMarkdownPreview();
  }, MARKDOWN_HOVER_CLOSE_DELAY_MS);
}

function pinDetailsHoverPreview(): void {
  if (markdownPreviewMode !== "hover" || !markdownPreviewTarget) return;
  cancelMarkdownHoverClose();
  syncMarkdownPreviewMode("pinned", markdownPreviewTarget);
}
function pinMarkdownHoverPreviewForNode(nodeId: string): void {
  if (markdownPreviewMode !== "hover" || !previewsNode(nodeId)) return;
  cancelMarkdownHoverClose();
  syncMarkdownPreviewMode("pinned", nodeId);
}

function eventNodeId(target: EventTarget | null): string | null {
  return target instanceof Element
    ? target.closest("[data-node-id]")?.getAttribute("data-node-id") || null
    : null;
}

let directHoverTarget: DetailsPreviewTarget | null = null;

/** DOM id when the SVG scene still has one; otherwise the paint hit. A row stands for its own node. */
function paintNodeId(event: { clientX: number; clientY: number; target: EventTarget | null }): string | null {
  const target = event.target instanceof Element ? event.target : null;
  const node = eventNodeId(target) ?? paintedHitNodeId(paintedHitAt(event)) ?? directPointerHit(event, target)?.nodeId;
  if (node) return node;
  const hit = canvas.dataset.directPaint !== "1" && isWebGLRendererActive() ? webglProjection?.hitTest(event.clientX, event.clientY) : null;
  return hit?.kind === "node" ? hit.nodeId : null;
}

function edgePreviewNodes(link: GraphLink) {
  const nodes = map!.state.nodes;
  const external = scopeView.reifiedTargets();
  const reference = link.attributes?.["m3e:relationEdge:reified/node"];
  return reference && external[reference] ? { [link.sourceNodeId]: nodes[link.sourceNodeId]!, [link.targetNodeId]: nodes[link.targetNodeId]!, [reference]: external[reference]! } : nodes;
}
function detailsForEdge(id: string) {
  const link = map?.state.links?.[id];
  return link ? resolveEdgeDetailsPreview(link, edgePreviewNodes(link)) : null;
}
function previewTargetAt(event: { clientX: number; clientY: number; target: EventTarget | null }): DetailsPreviewTarget | null {
  const element = event.target instanceof Element ? event.target : null;
  const direct = directPointerHit(event, element);
  const projected = !direct && canvas.dataset.directPaint !== "1" && isWebGLRendererActive() ? webglProjection?.hitTest(event.clientX, event.clientY) : null;
  const nodeId = eventNodeId(element) ?? paintedHitNodeId(paintedHitAt(event)) ?? direct?.nodeId ?? (projected?.kind === "node" ? projected.nodeId : null);
  if (nodeId) return { kind: "node", nodeId };
  const id = element?.closest("[data-link-id]")?.getAttribute("data-link-id") ?? direct?.linkId ?? (projected?.kind === "graph-link" ? projected.edgeId : null);
  if (!id || !map?.state.links?.[id]) return null;
  const ids = lineSelection.graphLinkIds(id);
  return { kind: "edges", linkIds: ids.length ? ids : [id] };
}
function scheduleEdgeDetailsOpen(target: Extract<DetailsPreviewTarget, { kind: "edges" }>): void {
  cancelMarkdownHoverOpen();
  if (markdownHoverBlocked() || markdownPreviewMode === "manual" || markdownPreviewMode === "pinned") return;
  if (!target.linkIds.some(id => detailsForEdge(id))) { scheduleMarkdownHoverClose(); return; }
  cancelMarkdownHoverClose();
  if (markdownPreviewMode === "hover" && samePreviewTarget(markdownPreviewTarget, target)) return;
  markdownHoverOpenTimer = setTimeout(() => {
    markdownHoverOpenTimer = null;
    if (markdownHoverBlocked()) return;
    const sections = target.linkIds.flatMap(id => { const details = detailsForEdge(id); return details ? [details] : []; });
    if (!sections.length) return;
    markdownPreviewRequestId++;
    markdownPreviewAbortController?.abort();
    markdownPreviewAbortController = null;
    showMarkdownPreview(sections[0]!.body, sections.length > 1 ? `エッジ ${sections.length} 本` : sections[0]!.title, "hover", target, "details", sections.length === 1);
    // Each merged edge has its own literal heading and Markdown body. Names are never interpreted as markup.
    if (sections.length > 1 && markdownPreviewBodyEl) {
      markdownPreviewBodyEl.replaceChildren();
      for (const section of sections) {
        const heading = document.createElement("h3"); heading.textContent = section.title;
        const body = document.createElement("div");
        markdownPreviewBodyEl.append(heading, body);
        const renderer = (globalThis as any).renderMarkdownInto;
        if (renderer) void renderer(body, section.body, { preserveBreaks: true }); else body.textContent = section.body;
      }
    }
  }, MARKDOWN_HOVER_OPEN_DELAY_MS);
}
function syncPaintHover(event: PointerEvent): void {
  if (event.pointerType && event.pointerType !== "mouse") return;
  if (markdownHoverBlocked()) { directHoverTarget = null; cancelMarkdownHoverOpen(); return; }
  const element = event.target instanceof Element ? event.target : null;
  if (element?.closest("button, input, textarea, select, a, [contenteditable=true], .linear-panel, #markdown-preview-panel")) return;
  board.classList.toggle("over-painted-press", Boolean(paintedHitAt(event)));
  const target = previewTargetAt(event);
  if (samePreviewTarget(target, directHoverTarget)) return;
  directHoverTarget = target;
  board.dispatchEvent(new CustomEvent("m3e:node-hover", {
    detail: target?.kind === "node" ? { nodeId: target.nodeId, x: event.clientX, y: event.clientY } : null,
  }));
  cancelMarkdownHoverOpen();
  if (!target) { scheduleMarkdownHoverClose(); return; }
  if (target.kind === "node") scheduleMarkdownHoverOpen(target.nodeId);
  else scheduleEdgeDetailsOpen(target);
}

function renderLocalFsRow(entry: LocalFsEntry, depth: number, container: HTMLElement): void {
  const isDirectory = entry.kind === "directory";
  const isExpanded = localFsExpandedPaths.has(entry.relativePath);
  const isSelected = localFsSelectedPath === entry.relativePath;

  const row = document.createElement("div");
  row.className = `local-fs-row${isSelected ? " is-selected" : ""}`;
  row.style.setProperty("--local-fs-indent", `${10 + depth * 18}px`);
  row.dataset.path = entry.relativePath;

  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "local-fs-toggle" + (!isDirectory || !entry.hasChildren ? " is-empty" : "");
  toggle.textContent = isExpanded ? "v" : ">";
  toggle.disabled = !isDirectory || !entry.hasChildren;
  toggle.addEventListener("click", (event) => {
    event.stopPropagation();
    if (!isDirectory) return;
    void toggleLocalFsDirectory(entry.relativePath);
  });

  const kind = document.createElement("span");
  kind.className = "local-fs-kind";
  kind.textContent = isDirectory ? "dir" : (entry.extension || "file").replace(/^\./, "");

  const name = document.createElement("span");
  name.className = "local-fs-name";
  name.textContent = entry.name;
  name.title = entry.relativePath;

  row.appendChild(toggle);
  row.appendChild(kind);
  row.appendChild(name);
  row.addEventListener("click", () => {
    if (isDirectory) {
      void toggleLocalFsDirectory(entry.relativePath);
      return;
    }
    void readLocalFsFile(entry.relativePath, entry.name);
  });
  container.appendChild(row);

  if (isDirectory && isExpanded) {
    const childContainer = document.createElement("div");
    childContainer.className = "local-fs-children";
    container.appendChild(childContainer);
    const children = localFsChildrenByPath.get(entry.relativePath);
    if (children) {
      renderLocalFsEntries(entry.relativePath, depth + 1, childContainer);
    } else if (localFsLoadingPath === entry.relativePath) {
      const loading = document.createElement("div");
      loading.className = "local-fs-row";
      loading.style.setProperty("--local-fs-indent", `${10 + (depth + 1) * 18}px`);
      loading.textContent = "Loading...";
      childContainer.appendChild(loading);
    }
  }
}

function renderLocalFsEntries(parentPath: string, depth: number, container: HTMLElement): void {
  const entries = localFsChildrenByPath.get(parentPath) ?? [];
  if (entries.length === 0) {
    const empty = document.createElement("div");
    empty.className = "local-fs-row";
    empty.style.setProperty("--local-fs-indent", `${10 + depth * 18}px`);
    empty.textContent = "Empty";
    container.appendChild(empty);
    return;
  }
  for (const entry of entries) {
    renderLocalFsRow(entry, depth, container);
  }
}

function renderLocalFsTree(): void {
  if (!localFsTreeEl) return;
  localFsTreeEl.innerHTML = "";
  const rootPath = localFsPrefs.rootPath.trim();
  if (!rootPath) {
    setLocalFsPreview("Preview", "");
    return;
  }

  const rootRow = document.createElement("div");
  rootRow.className = "local-fs-row" + (localFsSelectedPath === "" ? " is-selected" : "");
  rootRow.style.setProperty("--local-fs-indent", "10px");

  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "local-fs-toggle";
  toggle.textContent = localFsExpandedPaths.has("") ? "v" : ">";
  toggle.addEventListener("click", (event) => {
    event.stopPropagation();
    void toggleLocalFsDirectory("");
  });

  const kind = document.createElement("span");
  kind.className = "local-fs-kind";
  kind.textContent = "root";

  const name = document.createElement("span");
  name.className = "local-fs-name";
  name.textContent = localFsRootLabel(rootPath);
  name.title = rootPath;

  rootRow.appendChild(toggle);
  rootRow.appendChild(kind);
  rootRow.appendChild(name);
  rootRow.addEventListener("click", () => {
    void toggleLocalFsDirectory("");
  });
  localFsTreeEl.appendChild(rootRow);

  if (localFsExpandedPaths.has("")) {
    const children = document.createElement("div");
    children.className = "local-fs-children";
    localFsTreeEl.appendChild(children);
    if (localFsChildrenByPath.has("")) {
      renderLocalFsEntries("", 1, children);
    } else if (localFsLoadingPath === "") {
      const loading = document.createElement("div");
      loading.className = "local-fs-row";
      loading.style.setProperty("--local-fs-indent", "28px");
      loading.textContent = "Loading...";
      children.appendChild(loading);
    }
  }
}

async function toggleLocalFsDirectory(relativePath: string): Promise<void> {
  if (localFsExpandedPaths.has(relativePath)) {
    localFsExpandedPaths.delete(relativePath);
    renderLocalFsTree();
    return;
  }
  localFsExpandedPaths.add(relativePath);
  if (!localFsChildrenByPath.has(relativePath)) {
    await loadLocalFsDirectory(relativePath, true);
    return;
  }
  renderLocalFsTree();
}

async function connectLocalFsRoot(): Promise<void> {
  const rootPath = (localFsRootInputEl?.value || "").trim();
  localFsPrefs.rootPath = rootPath;
  saveLocalFsPrefs();
  resetLocalFsTree();
  await loadLocalFsDirectory("", true);
}

function showLocalFsPanel(): void {
  if (!localFsPanelEl) return;
  localFsVisible = true;
  localFsPanelEl.hidden = false;
  localFsToggleBtn?.setAttribute("aria-expanded", "true");
  localFsToggleBtn?.classList.add("is-active");
  if (localFsPrefs.rootPath && !localFsChildrenByPath.has("")) {
    void loadLocalFsDirectory("", true);
  } else {
    renderLocalFsTree();
  }
  localFsRootInputEl?.focus();
}

function hideLocalFsPanel(): void {
  if (!localFsPanelEl) return;
  localFsVisible = false;
  localFsPanelEl.hidden = true;
  localFsToggleBtn?.setAttribute("aria-expanded", "false");
  localFsToggleBtn?.classList.remove("is-active");
  focusBoard(board);
}

function toggleLocalFsPanel(): void {
  if (localFsVisible) {
    hideLocalFsPanel();
    return;
  }
  showLocalFsPanel();
}

function localFsNodeId(relativePath: string): string {
  const raw = relativePath || "__root__";
  return `localfs:${encodeURIComponent(raw)}`;
}

function createLocalFsNode(entry: LocalFsEntry | null, parentId: string | null, rootPath: string): TreeNode {
  const relativePath = entry?.relativePath ?? "";
  const node = createNodeRecord(localFsNodeId(relativePath), parentId, entry?.name || localFsRootLabel(rootPath));
  const kind = entry?.kind ?? "directory";
  node.nodeType = kind === "directory" ? "folder" : "text";
  node.collapsed = false;
  node.details = kind === "directory"
    ? `local-fs directory\nroot: ${rootPath}\nrelative: ${relativePath || "."}`
    : `local-fs file\nroot: ${rootPath}\nrelative: ${relativePath}`;
  node.attributes = {
    ...node.attributes,
    "m3e:source-kind": "local-fs",
    "local-fs:root-path": rootPath,
    "local-fs:relative-path": relativePath,
    "local-fs:kind": kind,
  };
  return node;
}

async function createLocalFsMap(rootPath: string): Promise<SavedMap> {
  const normalizedRoot = rootPath.trim();
  const rootNode = createLocalFsNode(null, null, normalizedRoot);
  const state: AppState = {
    rootId: rootNode.id,
    nodes: {
      [rootNode.id]: rootNode,
    },
  };

  const maxDepth = 4;
  const maxNodes = 700;
  let nodeCount = 1;
  let truncated = false;

  async function addChildren(parentNode: TreeNode, relativePath: string, depth: number): Promise<void> {
    if (depth >= maxDepth || nodeCount >= maxNodes) {
      if (depth >= maxDepth) parentNode.collapsed = true;
      truncated = truncated || nodeCount >= maxNodes;
      return;
    }
    const payload = await fetchLocalFsJson<LocalFsListResponse>("list", {
      rootPath: normalizedRoot,
      relativePath,
      maxEntries: "200",
    });
    if (relativePath === "") {
      localFsPrefs.rootPath = payload.rootPath;
      if (localFsRootInputEl) localFsRootInputEl.value = payload.rootPath;
      saveLocalFsPrefs();
      localFsChildrenByPath.set("", payload.entries);
      localFsExpandedPaths.add("");
    }

    for (const entry of payload.entries) {
      if (nodeCount >= maxNodes) {
        truncated = true;
        break;
      }
      const childNode = createLocalFsNode(entry, parentNode.id, payload.rootPath);
      state.nodes[childNode.id] = childNode;
      parentNode.children.push(childNode.id);
      nodeCount += 1;
      if (entry.kind === "directory" && entry.hasChildren) {
        await addChildren(childNode, entry.relativePath, depth + 1);
      }
    }
    if (payload.truncated) {
      truncated = true;
    }
  }

  await addChildren(rootNode, "", 0);

  const rootScopeId = `scope:${rootNode.id}`;
  const rootSurfaceId = `surface:${rootNode.id}:tree`;
  state.scopes = {
    [rootScopeId]: {
      id: rootScopeId,
      label: localFsRootLabel(normalizedRoot),
      rootNodeIds: [rootNode.id],
      relationIds: [],
      primarySurfaceId: rootSurfaceId,
    },
  };
  state.surfaces = {
    [rootSurfaceId]: {
      id: rootSurfaceId,
      scopeId: rootScopeId,
      kind: "tree",
      layout: "tree",
      nodeViews: {},
    },
  };

  if (truncated) {
    rootNode.note = `Local filesystem view truncated at ${nodeCount} nodes.`;
  }

  return {
    version: 1,
    savedAt: nowIso(),
    state,
  };
}

async function loadLocalFsMap(rootPath: string): Promise<void> {
  resetLocalFsTree();
  localFsPrefs.rootPath = rootPath.trim();
  saveLocalFsPrefs();
  setStatus("Loading local filesystem tree...");
  const payload = await createLocalFsMap(rootPath);
  loadPayload(payload);
  setLocalFsStatus(`${localFsPrefs.rootPath} (${Object.keys(payload.state.nodes).length} nodes)`);
  setStatus(`Local filesystem tree loaded (${Object.keys(payload.state.nodes).length} nodes, read-only).`);
  fitDocument();
}

const flashGeneration = connectFlashGeneration({
  destination: () => {
    if (!map || isReadOnlyLink()) return null;
    const node = selectedNodeForV4() ?? map.state.nodes[viewState.currentScopeId] ?? map.state.nodes[map.state.rootId];
    return node ? { uri: `m3e://maps/${LOCAL_MAP_ID}/nodes/${node.id}`, name: node.text || "名称なし", map: LOCAL_MAP_ID } : null;
  },
  prepare: () => saveDocToLocalDb(false),
  completed: async (mapId) => {
    if (LOCAL_MAP_ID !== mapId) return;
    if (localSaveRevision !== localSavedRevision) {
      setStatus("Flashの保存が完了しました。編集中の変更を保存してから再読込してください。");
      return;
    }
    await loadDocFromLocalDb(false); render();
  },
});

interface FlashDraftListItem {
  id: string;
  mapId: string;
  sourceType: string;
  sourceRef: string;
  title: string;
  nodeCount: number;
  status: string;
  createdAt: string;
}

async function fetchV4FlashDrafts(): Promise<FlashDraftListItem[]> {
  const response = await fetch(browserUrlPath(`/api/flash/drafts?mapId=${encodeURIComponent(LOCAL_MAP_ID)}`), { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  const payload = await response.json() as { drafts?: FlashDraftListItem[] };
  return Array.isArray(payload.drafts) ? payload.drafts : [];
}

async function createV4MapifyDraft(): Promise<void> {
  if (blockReadOnlyAction("Read-only link. Mapify draft creation is disabled.")) {
    return;
  }
  const content = v4SourceTextEl?.value.trim() || "";
  if (!content) {
    setStatus("Paste source text before creating a Mapify draft.", true);
    return;
  }
  const targetNodeId = selectedNodeForV4()?.id || null;
  const sourceType = /^#{1,6}\s+/m.test(content) || /^\s*[-*]\s+/m.test(content) ? "markdown" : "text";
  const response = await fetch(browserUrlPath("/api/flash/ingest"), {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({
      mapId: LOCAL_MAP_ID,
      sourceType,
      content,
      options: {
        targetNodeId,
        maxDepth: 4,
      },
    }),
  });
  if (!response.ok && response.status !== 202) {
    const payload = await response.json().catch(() => ({ error: `HTTP ${response.status}` }));
    throw new Error(String((payload as { error?: string }).error || `HTTP ${response.status}`));
  }
  const payload = await response.json().catch(() => ({ nodeCount: "?" })) as { draftId?: string; nodeCount?: number };
  setStatus(`Mapify draft created (${payload.nodeCount ?? "?"} nodes).`);
  syncV4Panel(true);
}

async function applyLatestV4MapifyDraft(): Promise<void> {
  if (blockReadOnlyAction("Read-only link. Mapify draft apply is disabled.")) {
    return;
  }
  const draft = v4LatestDrafts.find((item) => item.status === "pending");
  if (!draft) {
    setStatus("No pending Mapify draft to apply.", true);
    return;
  }
  const targetParentId = selectedNodeForV4()?.id || undefined;
  const response = await fetch(browserUrlPath(`/api/flash/draft/${encodeURIComponent(draft.id)}/approve`), {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({
      mode: "all",
      targetParentId,
    }),
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({ error: `HTTP ${response.status}` }));
    throw new Error(String((payload as { error?: string }).error || `HTTP ${response.status}`));
  }
  const payload = await response.json().catch(() => ({ committedNodeIds: [] })) as { committedNodeIds?: string[] };
  await loadDocFromLocalDb(false);
  render();
  setStatus(`Applied Mapify draft (${payload.committedNodeIds?.length ?? 0} nodes).`);
  syncV4Panel(true);
}

function selectedNodeForV4(): TreeNode | null {
  if (!map || !viewState.selectedNodeId) {
    return null;
  }
  return map.state.nodes[viewState.selectedNodeId] || null;
}

function syncV4Panel(updateDrafts = false): void {
  if (!v4PanelEl || !v4PanelVisible) {
    return;
  }

  flashGeneration.refresh();
  if (v4VaultStatusEl) {
    if (vaultLastError) {
      v4VaultStatusEl.textContent = `Vault: error (${vaultLastError})`;
    } else if (vaultWatchRunning) {
      v4VaultStatusEl.textContent = `Vault: live, source=${vaultUiPrefs.sourceOfTruth}, inbound=${vaultLastInboundAt || "none"}, outbound=${vaultLastOutboundAt || "none"}`;
    } else if (vaultUiPrefs.vaultPath) {
      v4VaultStatusEl.textContent = "Vault: path set, live off";
    } else {
      v4VaultStatusEl.textContent = "Vault: not bound";
    }
  }
  if (v4VaultPathEl) {
    v4VaultPathEl.textContent = vaultUiPrefs.vaultPath || "No vault path set.";
  }
  if (v4ConflictStatusEl) {
    v4ConflictStatusEl.textContent = conflictPanelVisible
      ? "Conflict workbench is open. Current UI is local/remote; V4 target is local/remote/resolution."
      : "No conflict panel open.";
  }
  if (v4GithubStatusEl) {
    const selected = selectedNodeForV4();
    const lock = selected?.attributes?.["secret:lock"] || selected?.attributes?.["m3e:secretLock"] || "none";
    v4GithubStatusEl.textContent = `Publish plan: design-only. Staged proposal model active. Selected secret lock: ${lock}.`;
  }
  if (v4SelectedSourceEl) {
    const selected = selectedNodeForV4();
    const sourceType = selected?.attributes?.["m3e:sourceType"] || selected?.attributes?.["vault:kind"] || selected?.attributes?.["v4:service"] || "none";
    const sourceRef = selected?.attributes?.["m3e:sourceUrl"] || selected?.attributes?.["vault:path"] || "";
    v4SelectedSourceEl.textContent = selected
      ? `Selected: ${selected.text || "名称なし"} | source=${sourceType}${sourceRef ? ` | ${sourceRef}` : ""}`
      : "No selected node.";
  }

  if (updateDrafts) {
    if (v4FlashStatusEl) {
      v4FlashStatusEl.textContent = "Drafts: loading...";
    }
    void fetchV4FlashDrafts()
      .then((drafts) => {
        v4LatestDrafts = drafts;
        if (v4FlashStatusEl) {
          const pending = drafts.filter((draft) => draft.status === "pending").length;
          v4FlashStatusEl.textContent = `Drafts: ${drafts.length} total, ${pending} pending`;
        }
        if (v4DraftListEl) {
          v4DraftListEl.innerHTML = "";
          const visibleDrafts = drafts.slice(0, 6);
          if (visibleDrafts.length === 0) {
            const empty = document.createElement("div");
            empty.className = "v4-status-line";
            empty.textContent = "No Flash drafts in memory.";
            v4DraftListEl.appendChild(empty);
          }
          visibleDrafts.forEach((draft) => {
            const item = document.createElement("div");
            item.className = "v4-list-item";
            item.textContent = draft.title || "名称なしのDraft";
            const meta = document.createElement("small");
            meta.textContent = `${draft.status} | ${draft.nodeCount} nodes | ${draft.sourceType}`;
            item.appendChild(meta);
            v4DraftListEl.appendChild(item);
          });
        }
      })
      .catch((err) => {
        if (v4FlashStatusEl) {
          v4FlashStatusEl.textContent = `Drafts: error (${(err as Error).message})`;
        }
      });
  }
}

function showV4Panel(flashOnly = false): void {
  if (!v4PanelEl) {
    return;
  }
  const title = v4PanelEl.querySelector(".v4-panel-title");
  if (title) title.textContent = flashOnly ? "Flash" : "V4 Workbench";
  v4PanelEl.querySelectorAll<HTMLElement>(".v4-panel-body > section").forEach((section, index) => {
    section.style.display = flashOnly && index > 0 ? "none" : "";
  });
  v4PanelVisible = true;
  v4PanelEl.hidden = false;
  syncV4Panel(true);
}

function hideV4Panel(): void {
  if (!v4PanelEl) {
    return;
  }
  v4PanelVisible = false;
  v4PanelEl.hidden = true;
  focusBoard(board);
}

function addV4DiscussionNode(kind: "sticky" | "decision"): void {
  if (blockReadOnlyAction("Read-only link. V4 discussion edits are disabled.")) {
    return;
  }
  if (!map || !viewState.selectedNodeId) {
    setStatus("Select a parent node for the V4 discussion item.", true);
    return;
  }
  const parent = selectedNodeForV4();
  if (!parent || isAliasNode(parent)) {
    setStatus("Select a non-alias parent node for the V4 discussion item.", true);
    return;
  }
  pushUndoSnapshot();
  const id = newId();
  const text = kind === "decision" ? "Decision: " : "Sticky: ";
  map.state.nodes[id] = createNodeRecord(id, parent.id, `${text}${nowIso()}`);
  map.state.nodes[id]!.attributes = {
    ...map.state.nodes[id]!.attributes,
    "m3e:surface": "discussion",
    "discussion:kind": kind,
    "discussion:status": kind === "decision" ? "decided" : "open",
    "discussion:sourceNodeId": parent.id,
  };
  parent.children.push(id);
  parent.collapsed = false;
  viewState.collapsedIds.delete(parent.id);
  setSingleSelection(id, false);
  touchDocument();
  syncV4Panel(false);
  setStatus(`V4 ${kind} node added.`);
  focusBoard(board);
}

function parseSseFrames(text: string): Array<{ event: string; data: unknown }> {
  return text
    .split("\n\n")
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((chunk) => {
      const lines = chunk.split("\n");
      const event = lines.find((line) => line.startsWith("event: "))?.slice(7) ?? "";
      const dataText = lines.find((line) => line.startsWith("data: "))?.slice(6) ?? "null";
      let data: unknown = null;
      try {
        data = JSON.parse(dataText);
      } catch {
        data = dataText;
      }
      return { event, data };
    })
    .filter((entry) => Boolean(entry.event));
}

async function promptVaultPath(defaultValue = ""): Promise<string | null> {
  const next = window.prompt("Vault path for Obsidian Live Mode", defaultValue || vaultUiPrefs.vaultPath || "");
  if (next === null) {
    return null;
  }
  const trimmed = next.trim();
  if (!trimmed) {
    setStatus("Vault path is required.", true);
    return null;
  }
  vaultUiPrefs.vaultPath = trimmed;
  saveVaultUiPrefs();
  syncVaultUi();
  return trimmed;
}

function applyVaultWatchStatus(status: VaultWatchStatusResponse | null): void {
  vaultWatchRunning = Boolean(status?.running);
  vaultLastInboundAt = status?.lastInboundAt ?? null;
  vaultLastOutboundAt = status?.lastOutboundAt ?? null;
  vaultLastError = status?.lastError ?? null;
  if (status?.vaultPath) {
    vaultUiPrefs.vaultPath = status.vaultPath;
  }
  if (status?.integrationMode) {
    vaultUiPrefs.integrationMode = status.integrationMode;
  }
  if (status?.sourceOfTruth) {
    vaultUiPrefs.sourceOfTruth = status.sourceOfTruth;
  }
  syncVaultUi();
}

async function fetchVaultWatchStatus(): Promise<void> {
  try {
    const response = await fetch(browserUrlPath(`/api/vault/status?mapId=${encodeURIComponent(LOCAL_MAP_ID)}`), { cache: "no-store" });
    if (response.status === 404) {
      applyVaultWatchStatus(null);
      return;
    }
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const payload = await response.json() as VaultWatchStatusResponse;
    applyVaultWatchStatus(payload);
  } catch (err) {
    vaultLastError = (err as Error).message;
    syncVaultUi();
  }
}

function initVaultWatchStream(): void {
  if (vaultWatchEs) {
    return;
  }
  if (document.visibilityState === "hidden") {
    return;
  }
  vaultWatchEs = new EventSource(browserUrlPath(`/api/vault/watch?mapId=${encodeURIComponent(LOCAL_MAP_ID)}`));
  vaultWatchEs.addEventListener("vault-watch", (event: MessageEvent) => {
    try {
      const payload = JSON.parse(event.data) as VaultWatchSseEvent;
      if (payload.mapId !== LOCAL_MAP_ID) {
        return;
      }
      if (payload.type === "watch-started") {
        vaultWatchRunning = true;
        vaultLastError = null;
      } else if (payload.type === "watch-stopped") {
        vaultWatchRunning = false;
      } else if (payload.type === "vault-to-m3e") {
        vaultLastInboundAt = payload.timestamp;
      } else if (payload.type === "m3e-to-vault") {
        vaultLastOutboundAt = payload.timestamp;
      } else if (payload.type === "watch-error") {
        vaultLastError = payload.detail || "Vault watch error";
      }
      syncVaultUi();
      if (payload.detail) {
        setStatus(payload.detail, payload.type === "watch-error");
      }
    } catch {
      // ignore malformed event
    }
  });
}

function stopVaultWatchStream(): void {
  if (!vaultWatchEs) {
    return;
  }
  vaultWatchEs.close();
  vaultWatchEs = null;
}

async function runVaultImport(vaultPath: string): Promise<boolean> {
  const response = await fetch(browserUrlPath("/api/vault/import"), {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({
      vaultPath,
      mapId: LOCAL_MAP_ID,
    }),
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({ error: `HTTP ${response.status}` }));
    throw new Error(String((payload as { error?: string }).error || `HTTP ${response.status}`));
  }
  const frames = parseSseFrames(await response.text());
  const errorFrame = frames.find((frame) => frame.event === "vault-import-error");
  if (errorFrame) {
    throw new Error(String((errorFrame.data as { error?: string })?.error || "Vault import failed."));
  }
  const complete = frames.find((frame) => frame.event === "vault-import-complete");
  if (!complete) {
    throw new Error("Vault import did not complete.");
  }
  await loadDocFromLocalDb(false);
  render();
  setStatus("Imported from Vault markdown.");
  return true;
}

async function runVaultExport(vaultPath: string, nodeId?: string): Promise<boolean> {
  const response = await fetch(browserUrlPath("/api/vault/export"), {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({
      mapId: LOCAL_MAP_ID,
      vaultPath,
      ...(nodeId ? { nodeId, concretenessLevel: viewState.concretenessLevel, options: { skipAiTransform: true } } : {}),
    }),
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({ error: `HTTP ${response.status}` }));
    throw new Error(String((payload as { error?: string }).error || `HTTP ${response.status}`));
  }
  const frames = parseSseFrames(await response.text());
  const errorFrame = frames.find((frame) => frame.event === "vault-export-error");
  if (errorFrame) {
    throw new Error(String((errorFrame.data as { error?: string })?.error || "Vault export failed."));
  }
  const complete = frames.find((frame) => frame.event === "vault-export-complete");
  if (!complete) {
    throw new Error("Vault export did not complete.");
  }
  setStatus("Exported to Vault markdown.");
  return true;
}

async function startVaultLiveIntegration(vaultPath: string): Promise<void> {
  if (scopeView.blocks("Obsidian Live Mode")) return;
  await runVaultImport(vaultPath);
  const response = await fetch(browserUrlPath("/api/vault/watch/start"), {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({
      mapId: LOCAL_MAP_ID,
      vaultPath,
      debounceMs: 1000,
    }),
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({ error: `HTTP ${response.status}` }));
    throw new Error(String((payload as { error?: string }).error || `HTTP ${response.status}`));
  }
  const payload = await response.json() as VaultWatchStatusResponse;
  applyVaultWatchStatus(payload);
  vaultUiPrefs.integrationMode = "obsidian-live";
  vaultUiPrefs.sourceOfTruth = "vault-md";
  saveVaultUiPrefs();
  syncVaultUi();
  setStatus("Obsidian Live Mode started. Vault markdown is the source of truth.");
}

async function stopVaultLiveIntegration(showStatus = true): Promise<void> {
  const response = await fetch(browserUrlPath("/api/vault/watch"), {
    method: "DELETE",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({
      mapId: LOCAL_MAP_ID,
    }),
  });
  if (response.ok) {
    await response.json().catch(() => null);
  }
  vaultUiPrefs.integrationMode = "off";
  saveVaultUiPrefs();
  applyVaultWatchStatus(null);
  if (showStatus) {
    setStatus("Obsidian Live Mode stopped.");
  }
}

function createNodeRecord(id: string, parentId: string | null, text = ""): TreeNode {
  return {
    id,
    parentId,
    children: [],
    nodeType: "text",
    text,
    collapsed: false,
    details: "",
    note: "",
    attributes: {},
    link: "",
  };
}

function createEmptyDoc(): SavedMap {
  const rootId = newId();
  const rootScopeId = `scope:${rootId}`;
  const rootSurfaceId = `surface:${rootId}:tree`;
  return {
    version: 1,
    savedAt: nowIso(),
    state: {
      rootId,
      nodes: {
        [rootId]: createNodeRecord(rootId, null, "Research Root"),
      },
      annotations: {},
      scopes: {
        [rootScopeId]: {
          id: rootScopeId,
          label: "Root",
          rootNodeIds: [rootId],
          relationIds: [],
          primarySurfaceId: rootSurfaceId,
        },
      },
      surfaces: {
        [rootSurfaceId]: {
          id: rootSurfaceId,
          scopeId: rootScopeId,
          kind: "tree",
          layout: "tree",
          nodeViews: {},
        },
      },
    },
  };
}

function sanitizeLinearNotesByScope(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== "object") {
    return {};
  }
  const sanitized: Record<string, string> = {};
  Object.entries(raw as Record<string, unknown>).forEach(([scopeId, memo]) => {
    if (!scopeId) {
      return;
    }
    sanitized[scopeId] = String(memo ?? "");
  });
  return sanitized;
}

function hydrateLinearNotesFromDocState(): void {
  Object.keys(linearNotesByScope).forEach((scopeId) => {
    delete linearNotesByScope[scopeId];
  });
  if (!map) {
    deactivateWebGLProjection();
    return;
  }
  Object.assign(linearNotesByScope, sanitizeLinearNotesByScope(map.state.linearNotesByScope));
}

function syncLinearNotesToDocState(): void {
  if (!map) {
    return;
  }
  const previous = map.state.linearNotesByScope;
  map.state.linearNotesByScope = { ...linearNotesByScope };
  markSaveCollectionReplacement("linearNotesByScope", previous, map.state.linearNotesByScope);
}

function hasLinearNotes(notes: Record<string, string> | undefined): boolean {
  return Boolean(notes && Object.keys(notes).length > 0);
}

function normalizeLinearTextFontScale(raw: unknown): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) {
    return 1;
  }
  return Math.max(LINEAR_TEXT_FONT_SCALE_MIN, Math.min(LINEAR_TEXT_FONT_SCALE_MAX, n));
}

function applyLinearTextFontScale(syncToState = true): void {
  const clamped = normalizeLinearTextFontScale(linearTextFontScale);
  linearTextFontScale = clamped;
  const px = Math.round(VIEWER_TUNING.typography.nodeFont * clamped);
  document.documentElement.style.setProperty("--linear-text-font-size", `${px}px`);
  if (syncToState && map) {
    map.state.linearTextFontScale = clamped;
    markSaveChanges({ $map: ["linearTextFontScale"] });
  }
}

function hydrateLinearTextFontScaleFromDocState(): void {
  linearTextFontScale = normalizeLinearTextFontScale(map?.state.linearTextFontScale);
  applyLinearTextFontScale(false);
}

function syncLinearAdjustMenuUi(): void {
  if (linearPanelEl) {
    linearPanelEl.classList.toggle("menu-visible", linearMenuVisible || linearAdjustMenuOpen);
  }
  if (linearAdjustControlsEl) {
    linearAdjustControlsEl.hidden = !linearAdjustMenuOpen;
  }
  if (linearMenuToggleBtn) {
    linearMenuToggleBtn.setAttribute("aria-expanded", linearAdjustMenuOpen ? "true" : "false");
  }
}

function isMarkdownFilename(fileName: string): boolean {
  const lower = fileName.toLowerCase();
  return lower.endsWith(".md") || lower.endsWith(".markdown");
}

function markdownToLinearText(markdown: string): string {
  const lines = String(markdown || "").replaceAll("\r", "").split("\n");
  const converted: string[] = [];
  lines.forEach((rawLine) => {
    const line = rawLine.replace(/\t/g, "  ").trimEnd();
    const trimmed = line.trim();
    if (!trimmed) {
      return;
    }
    const heading = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      const depth = Math.max(0, heading[1]!.length - 1);
      converted.push(`${"  ".repeat(depth)}${heading[2]!.trim()}`);
      return;
    }
    const list = line.match(/^(\s*)(?:[-*+]|\d+\.)\s+(.+)$/);
    if (list) {
      const leadingSpaces = list[1]?.length ?? 0;
      const depth = Math.floor(leadingSpaces / 2);
      converted.push(`${"  ".repeat(depth)}${list[2]!.trim()}`);
      return;
    }
    const quote = line.match(/^(\s*)>\s*(.+)$/);
    if (quote) {
      const leadingSpaces = quote[1]?.length ?? 0;
      const depth = Math.floor(leadingSpaces / 2);
      converted.push(`${"  ".repeat(depth)}${quote[2]!.trim()}`);
      return;
    }
    converted.push(trimmed);
  });
  return converted.join("\n");
}

function setLinearTextFontScale(nextScale: number, showStatus = true): void {
  const normalized = normalizeLinearTextFontScale(nextScale);
  if (Math.abs(normalized - linearTextFontScale) < 0.0001) {
    return;
  }
  linearTextFontScale = normalized;
  applyLinearTextFontScale(true);
  scheduleAutosave();
  if (showStatus) {
    const px = Math.round(VIEWER_TUNING.typography.nodeFont * linearTextFontScale);
    setStatus(`Linear font: ${px}px (${Math.round(linearTextFontScale * 100)}%).`);
  }
}

const { trackSurface, syncTouchedNodeViews, editTouches, restoreIndex, normalizeTouched, inferredScopeId, inferredSurfaceId, sanitizeSurfaceKind, sanitizeSurfaceLayout,
  defaultSurfaceKindForScopeNode, sanitizeSurfaceNodeViews, sanitizeMapModelState } = createMapNormalizer({
  rawAttr, isFolderNode, uiLabel, surfaceLayoutForKind,
});

function syncMapModelStateFromRuntime(touches?: SaveTouches): void {
  if (viewState.concretenessLevel !== 0) return;
  if (!map) {
    return;
  }
  if (touches && Object.keys(touches).every(field => field === "nodes" || field === "edges")) {
    const normalized = normalizeTouched(map.state, touches.nodes || []);
    if (normalized) {
      const surfaceId = inferredSurfaceId(currentScopeRootId(), surfaceKindForViewMode(viewState.surfaceViewMode));
      if (syncTouchedNodeViews(map.state, surfaceId, touches.nodes || [])) normalized.surfaces = [...(normalized.surfaces || []), surfaceId];
      markSaveChanges(normalized); return;
    }
  }
  const previousScopes = map.state.scopes;
  const previousSurfaces = map.state.surfaces;
  sanitizeMapModelState(map.state);
  const scopeId = currentScopeRootId();
  const modelScopeId = inferredScopeId(scopeId);
  const scope = map.state.scopes?.[modelScopeId];
  if (!scope) {
    markSaveChanges();
    return;
  }
  if (!map.state.surfaces) {
    map.state.surfaces = {};
  }
  const surfaceKind = surfaceKindForViewMode(viewState.surfaceViewMode);
  const surfaceId = inferredSurfaceId(scopeId, surfaceKind);
  scope.primarySurfaceId = surfaceId;
  if (!map.state.surfaces[surfaceId]) {
    map.state.surfaces[surfaceId] = {
      id: surfaceId,
      scopeId: modelScopeId,
      kind: surfaceKind,
      layout: surfaceLayoutForKind(surfaceKind),
      surfaceView: { direction: viewState.surfaceLayoutDirection, space: viewState.surfaceSpace },
      nodeViews: {},
    };
  }
  const surface = map.state.surfaces[surfaceId]!;
  trackSurface(surface);
  surface.scopeId = modelScopeId;
  surface.kind = surfaceKind;
  surface.layout = surfaceLayoutForKind(surfaceKind);
  surface.surfaceView = { ...surface.surfaceView, direction: viewState.surfaceLayoutDirection, space: viewState.surfaceSpace };
  if (!surface.nodeViews) {
    surface.nodeViews = {};
  }
  Object.values(map.state.nodes).forEach((node) => {
    const nodeView = surface.nodeViews![node.id] || {};
    const flowCol = rawAttr(node, "m3e:flow-col");
    const flowRow = rawAttr(node, "m3e:flow-row");
    const shape = rawAttr(node, "m3e:shape") || rawAttr(node, "pj04:shape");
    if (flowCol) nodeView.flowCol = Number(flowCol);
    if (flowRow) nodeView.flowRow = Number(flowRow);
    if (shape === "rect" || shape === "diamond" || shape === "rounded") {
      nodeView.shape = shape;
    }
    // Same rule as sanitizeSurfaceNodeViews: an empty node view carries nothing and is not stored.
    if (Object.keys(nodeView).length > 0) {
      surface.nodeViews![node.id] = nodeView;
    } else {
      delete surface.nodeViews![node.id];
    }
  });
  markSaveCollectionReplacement("scopes", previousScopes, map.state.scopes);
  markSaveCollectionReplacement("surfaces", previousSurfaces, map.state.surfaces);
}

function ensureDocShape(payload: unknown): SavedMap {
  const p = payload as Record<string, unknown>;
  const candidate = (p && p["state"])
    ? p as { version: 1; savedAt: string; state: AppState }
    : { version: 1 as const, savedAt: nowIso(), state: p as unknown as AppState };
  if (!candidate || !candidate.state || !candidate.state.nodes || !candidate.state.rootId) {
    throw new Error("Invalid JSON format");
  }
  Object.values(candidate.state.nodes).forEach((node) => {
    node.children = Array.isArray(node.children) ? node.children : [];
    node.nodeType = node.nodeType || "text";
    node.scopeId = node.scopeId || undefined;
    node.text = node.text || "";
    node.collapsed = node.collapsed === true;
    node.details = node.details || "";
    node.note = node.note || "";
    node.attributes = (node.attributes && typeof node.attributes === "object") ? node.attributes : {};
    node.link = node.link || "";
    node.targetNodeId = node.targetNodeId || undefined;
    node.aliasLabel = node.aliasLabel || undefined;
    node.access = node.nodeType === "alias" ? (node.access || "read") : undefined;
    node.targetSnapshotLabel = node.targetSnapshotLabel || undefined;
    node.isBroken = node.nodeType === "alias" ? Boolean(node.isBroken) : undefined;
  });
  const rawLinks = candidate.state.links && typeof candidate.state.links === "object"
    ? candidate.state.links
    : {};
  candidate.state.links = {};
  Object.entries(rawLinks).forEach(([linkId, link]) => {
    if (!link || typeof link !== "object") {
      return;
    }
    const record = link as GraphLink;
    candidate.state.links![linkId] = {
      id: record.id || linkId,
      sourceNodeId: String(record.sourceNodeId || ""),
      targetNodeId: String(record.targetNodeId || ""),
      relationType: record.relationType ?? undefined,
      label: record.label ?? undefined,
      direction: record.direction || "none",
      style: record.style || "default",
      color: sanitizeColor(record.color) || undefined,
      sourcePort: sanitizeLinkPort(record.sourcePort),
      targetPort: sanitizeLinkPort(record.targetPort),
      attributes: sanitizeGraphLinkAttributes(record.attributes),
      extensions: Array.isArray(record.extensions) ? record.extensions.slice() : undefined,
    };
  });
  candidate.state.annotations = sanitizeAnnotations(candidate.state.annotations);
  candidate.state.linearNotesByScope = sanitizeLinearNotesByScope(candidate.state.linearNotesByScope);
  candidate.state.linearTextFontScale = normalizeLinearTextFontScale(candidate.state.linearTextFontScale);
  if (candidate.state.linearPanelWidth != null) {
    candidate.state.linearPanelWidth = Math.max(LINEAR_PANEL_WIDTH_MIN, Math.min(LINEAR_PANEL_WIDTH_MAX, Number(candidate.state.linearPanelWidth) || 340));
  }
  sanitizeMapModelState(candidate.state);
  return candidate as SavedMap;
}

function newId(): string {
  return `n_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function escapeXml(text: string): string {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function ensureAnnotations(state: AppState): Record<string, MapAnnotation> {
  if (!state.annotations || typeof state.annotations !== "object") {
    state.annotations = {};
  }
  return state.annotations;
}

function safeAnnotationColor(raw: unknown, fallback: string): string {
  const value = String(raw || "").trim();
  return /^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(value)
    ? value
    : fallback;
}

function sanitizePenPoints(raw: unknown): PenPoint[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw
    .map((point) => {
      const candidate = point as Partial<PenPoint>;
      const x = Number(candidate.x);
      const y = Number(candidate.y);
      return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
    })
    .filter((point): point is PenPoint => Boolean(point));
}

function pathDFromPoints(points: PenPoint[]): string {
  if (points.length === 0) {
    return "";
  }
  const fmt = (value: number) => Number(value.toFixed(1));
  if (points.length === 1) {
    const p = points[0]!;
    return `M ${fmt(p.x)} ${fmt(p.y)}`;
  }
  if (points.length === 2) {
    const first = points[0]!;
    const last = points[1]!;
    return `M ${fmt(first.x)} ${fmt(first.y)} L ${fmt(last.x)} ${fmt(last.y)}`;
  }
  const first = points[0]!;
  let d = `M ${fmt(first.x)} ${fmt(first.y)}`;
  for (let i = 1; i < points.length - 1; i += 1) {
    const current = points[i]!;
    const next = points[i + 1]!;
    const midX = (current.x + next.x) / 2;
    const midY = (current.y + next.y) / 2;
    d += ` Q ${fmt(current.x)} ${fmt(current.y)} ${fmt(midX)} ${fmt(midY)}`;
  }
  const last = points[points.length - 1]!;
  d += ` L ${fmt(last.x)} ${fmt(last.y)}`;
  return d;
}

function defaultDateAnnotationText(date = new Date()): string {
  return `${date.getMonth() + 1}/${date.getDate()}`;
}

function normalizePenAnnotation(id: string, raw: Partial<PenAnnotation>): PenAnnotation | null {
  const points = sanitizePenPoints(raw.points);
  const d = String(raw.d || pathDFromPoints(points)).trim();
  if (!d || points.length < 2) {
    return null;
  }
  const strokeWidth = Number(raw.strokeWidth);
  const opacity = raw.opacity == null ? undefined : Math.max(0.05, Math.min(1, Number(raw.opacity) || 1));
  return {
    id: String(raw.id || id),
    kind: "pen",
    scopeId: raw.scopeId ? String(raw.scopeId) : undefined,
    d,
    points,
    stroke: safeAnnotationColor(raw.stroke, AUTHORED_COLORS.pen),
    strokeWidth: Number.isFinite(strokeWidth) && strokeWidth > 0 ? strokeWidth : PEN_STROKE_WIDTH,
    opacity,
    createdAt: raw.createdAt ? String(raw.createdAt) : undefined,
  };
}

function normalizeTextAnnotation(id: string, raw: Partial<TextAnnotation>): TextAnnotation | null {
  const text = String(raw.text || "").trim();
  const x = Number(raw.x);
  const y = Number(raw.y);
  if (!text || !Number.isFinite(x) || !Number.isFinite(y)) {
    return null;
  }
  const fontSize = Number(raw.fontSize);
  const fontWeight = Number(raw.fontWeight);
  const variant = raw.variant === "date" ? "date" : "label";
  return {
    id: String(raw.id || id),
    kind: "text",
    scopeId: raw.scopeId ? String(raw.scopeId) : undefined,
    x,
    y,
    text,
    fill: safeAnnotationColor(raw.fill, AUTHORED_COLORS.pen),
    fontSize: Number.isFinite(fontSize) && fontSize > 0 ? fontSize : TEXT_ANNOTATION_FONT_SIZE,
    fontWeight: Number.isFinite(fontWeight) && fontWeight > 0 ? fontWeight : undefined,
    variant,
    createdAt: raw.createdAt ? String(raw.createdAt) : undefined,
  };
}

function sanitizeAnnotations(raw: unknown): Record<string, MapAnnotation> {
  const sanitized: Record<string, MapAnnotation> = {};
  if (!raw || typeof raw !== "object") {
    return sanitized;
  }
  Object.entries(raw as Record<string, unknown>).forEach(([id, annotation]) => {
    if (!annotation || typeof annotation !== "object") {
      return;
    }
    const candidate = annotation as Partial<MapAnnotation>;
    const normalized = candidate.kind === "pen"
      ? normalizePenAnnotation(id, candidate as Partial<PenAnnotation>)
      : candidate.kind === "text"
        ? normalizeTextAnnotation(id, candidate as Partial<TextAnnotation>)
        : null;
    if (normalized) {
      sanitized[normalized.id] = normalized;
    }
  });
  return sanitized;
}

function isStrokeAnnotationTool(tool: AnnotationTool): boolean {
  return tool === "pen" || tool === "highlighter";
}

function activeStrokeColor(): string {
  return annotationTool === "highlighter" ? AUTHORED_COLORS.highlighter : activePenStrokeColor;
}

function activeStrokeWidth(): number {
  return annotationTool === "highlighter" ? HIGHLIGHTER_STROKE_WIDTH : activePenStrokeWidth;
}

function activeStrokeOpacity(): number {
  return annotationTool === "highlighter" ? HIGHLIGHTER_OPACITY : 0.95;
}

function setAnnotationTool(tool: AnnotationTool): void {
  annotationTool = tool;
  if (!isStrokeAnnotationTool(tool)) {
    penDraft = null;
  }
  if (tool !== "eraser") {
    eraserPointerId = null;
  }
  board.classList.toggle("pen-mode", isStrokeAnnotationTool(annotationTool));
  board.classList.toggle("text-mode", annotationTool === "date");
  board.classList.toggle("eraser-mode", annotationTool === "eraser");
  if (penToolBtn) {
    penToolBtn.classList.toggle("is-active", annotationTool !== "select");
    penToolBtn.setAttribute("aria-pressed", annotationTool !== "select" ? "true" : "false");
  }
  const toolButtons: Array<[HTMLButtonElement | null, AnnotationTool]> = [
    [drawSelectBtn, "select"],
    [drawPenBtn, "pen"],
    [drawHighlighterBtn, "highlighter"],
    [drawDateBtn, "date"],
    [drawEraserBtn, "eraser"],
  ];
  toolButtons.forEach(([button, buttonTool]) => {
    if (!button) return;
    const active = annotationTool === buttonTool;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", active ? "true" : "false");
  });
  drawToolbarEl?.classList.toggle("is-drawing", annotationTool !== "select");
  scheduleRender();
}

function togglePenTool(): void {
  setAnnotationTool(annotationTool === "pen" ? "select" : "pen");
  setStatus(annotationTool === "pen" ? "Pen tool: draw on the map surface." : "Pen tool off.");
}

function cancelPenStroke(showStatus = false): void {
  if (!penDraft) {
    return;
  }
  penDraft = null;
  scheduleRender();
  if (showStatus) {
    setStatus("Pen stroke cancelled.");
  }
}

function appendPenPoint(draft: PenStrokeDraft, point: PenPoint): boolean {
  const prev = draft.points[draft.points.length - 1];
  if (prev) {
    const minDistance = Math.max(PEN_POINT_MIN_DISTANCE, PEN_POINT_MIN_DISTANCE / Math.max(0.2, viewState.zoom));
    if (Math.hypot(point.x - prev.x, point.y - prev.y) < minDistance) {
      return false;
    }
  }
  draft.points.push(point);
  draft.d = pathDFromPoints(draft.points);
  return true;
}

function startPenStroke(event: PointerEvent): void {
  if (!map || event.button !== 0) {
    return;
  }
  event.preventDefault();
  event.stopPropagation();
  cancelCameraMotion();
  const firstPoint = clientToCanvasPoint(event.clientX, event.clientY);
  penDraft = {
    pointerId: event.pointerId,
    scopeId: normalizedCurrentScopeId(),
    points: [firstPoint],
    d: pathDFromPoints([firstPoint]),
    stroke: activeStrokeColor(),
    strokeWidth: activeStrokeWidth(),
    opacity: activeStrokeOpacity(),
  };
  board.setPointerCapture(event.pointerId);
  scheduleRender();
}

function updatePenDraftElement(): void {
  if (!penDraft) {
    return;
  }
  const draftPath = canvas.querySelector<SVGPathElement>(".annotation-pen-draft");
  if (!draftPath) {
    scheduleRender();
    return;
  }
  draftPath.setAttribute("d", penDraft.d);
  draftPath.setAttribute("stroke", penDraft.stroke);
  draftPath.setAttribute("stroke-width", String(penDraft.strokeWidth));
  draftPath.setAttribute("opacity", String(penDraft.opacity));
}

function updatePenStroke(event: PointerEvent): boolean {
  if (!penDraft || event.pointerId !== penDraft.pointerId) {
    return false;
  }
  event.preventDefault();
  const changed = appendPenPoint(penDraft, clientToCanvasPoint(event.clientX, event.clientY));
  if (changed) {
    updatePenDraftElement();
  }
  return true;
}

function finishPenStroke(event: PointerEvent): boolean {
  if (!penDraft || event.pointerId !== penDraft.pointerId) {
    return false;
  }
  event.preventDefault();
  const draft = penDraft;
  appendPenPoint(draft, clientToCanvasPoint(event.clientX, event.clientY));
  penDraft = null;
  try {
    board.releasePointerCapture(event.pointerId);
  } catch {
    // Pointer capture may already be gone after pointercancel.
  }
  if (!map || draft.points.length < 2 || !draft.d) {
    scheduleRender();
    return true;
  }
  pushUndoSnapshot();
  const id = `anno_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  ensureAnnotations(map.state)[id] = {
    id,
    kind: "pen",
    scopeId: draft.scopeId,
    d: draft.d,
    points: draft.points,
    stroke: draft.stroke,
    strokeWidth: draft.strokeWidth,
    opacity: draft.opacity,
    createdAt: nowIso(),
  };
  touchDocument();
  setStatus("Pen stroke added.");
  return true;
}

function distancePointToSegment(point: PenPoint, a: PenPoint, b: PenPoint): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 0.0001) {
    return Math.hypot(point.x - a.x, point.y - a.y);
  }
  const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / lenSq));
  const projectionX = a.x + t * dx;
  const projectionY = a.y + t * dy;
  return Math.hypot(point.x - projectionX, point.y - projectionY);
}

function textAnnotationBounds(annotation: TextAnnotation): { left: number; right: number; top: number; bottom: number } {
  const width = Math.max(40, annotation.text.length * annotation.fontSize * 0.62);
  const height = annotation.fontSize * 1.28;
  return {
    left: annotation.x - 9,
    right: annotation.x + width + 9,
    top: annotation.y - height + 4,
    bottom: annotation.y + 10,
  };
}

function annotationHitDistance(annotation: MapAnnotation, point: PenPoint): number {
  if (annotation.kind === "text") {
    const bounds = textAnnotationBounds(annotation);
    if (point.x >= bounds.left && point.x <= bounds.right && point.y >= bounds.top && point.y <= bounds.bottom) {
      return 0;
    }
    const dx = point.x < bounds.left ? bounds.left - point.x : point.x > bounds.right ? point.x - bounds.right : 0;
    const dy = point.y < bounds.top ? bounds.top - point.y : point.y > bounds.bottom ? point.y - bounds.bottom : 0;
    return Math.hypot(dx, dy);
  }

  if (annotation.points.length < 2) {
    return Number.POSITIVE_INFINITY;
  }
  let minDistance = Number.POSITIVE_INFINITY;
  for (let i = 1; i < annotation.points.length; i += 1) {
    minDistance = Math.min(minDistance, distancePointToSegment(point, annotation.points[i - 1]!, annotation.points[i]!));
  }
  return minDistance;
}

function eraseAnnotationAtPoint(point: PenPoint): boolean {
  if (!map) {
    return false;
  }
  const scopeId = normalizedCurrentScopeId();
  const entries = Object.entries(ensureAnnotations(map.state)).reverse();
  let bestId: string | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  entries.forEach(([id, annotation]) => {
    if (annotation.scopeId && annotation.scopeId !== scopeId) {
      return;
    }
    const distance = annotationHitDistance(annotation, point);
    if (distance < bestDistance) {
      bestDistance = distance;
      bestId = id;
    }
  });
  const threshold = ERASER_HIT_RADIUS / Math.max(0.35, viewState.zoom);
  if (!bestId || bestDistance > threshold) {
    return false;
  }
  pushUndoSnapshot();
  delete map.state.annotations![bestId];
  touchDocument();
  setStatus("Annotation erased.");
  return true;
}

function startEraserStroke(event: PointerEvent): void {
  if (!map || event.button !== 0) {
    return;
  }
  event.preventDefault();
  event.stopPropagation();
  eraserPointerId = event.pointerId;
  board.setPointerCapture(event.pointerId);
  eraseAnnotationAtPoint(clientToCanvasPoint(event.clientX, event.clientY));
}

function updateEraserStroke(event: PointerEvent): boolean {
  if (eraserPointerId !== event.pointerId) {
    return false;
  }
  event.preventDefault();
  eraseAnnotationAtPoint(clientToCanvasPoint(event.clientX, event.clientY));
  return true;
}

function finishEraserStroke(event: PointerEvent): boolean {
  if (eraserPointerId !== event.pointerId) {
    return false;
  }
  event.preventDefault();
  eraserPointerId = null;
  try {
    board.releasePointerCapture(event.pointerId);
  } catch {
    // Pointer capture may already be gone after pointercancel.
  }
  return true;
}

function addDateAnnotationAt(event: PointerEvent): void {
  if (!map || event.button !== 0) {
    return;
  }
  event.preventDefault();
  event.stopPropagation();
  const point = clientToCanvasPoint(event.clientX, event.clientY);
  const initial = defaultDateAnnotationText();
  const text = window.prompt("Date label", initial)?.trim();
  if (!text) {
    return;
  }
  pushUndoSnapshot();
  const id = `anno_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  ensureAnnotations(map.state)[id] = {
    id,
    kind: "text",
    scopeId: normalizedCurrentScopeId(),
    x: point.x,
    y: point.y,
    text,
    fill: AUTHORED_COLORS.pen,
    fontSize: TEXT_ANNOTATION_FONT_SIZE,
    fontWeight: 720,
    variant: "date",
    createdAt: nowIso(),
  };
  touchDocument();
  setStatus(`Date label added: ${text}`);
}

function renderAnnotationsForCurrentScope(state: AppState): AnnotationRenderResult {
  const scopeId = normalizedCurrentScopeId();
  let svg = "";
  let maxX = 0;
  let maxY = 0;
  const renderPen = (annotation: PenAnnotation, className: string): void => {
    const stroke = escapeXml(annotation.stroke || AUTHORED_COLORS.pen);
    const opacity = annotation.opacity == null ? "" : ` opacity="${Math.max(0.05, Math.min(1, annotation.opacity))}"`;
    svg += `<path class="${className}" data-annotation-id="${escapeXml(annotation.id)}" d="${escapeXml(annotation.d)}" stroke="${stroke}" stroke-width="${annotation.strokeWidth || PEN_STROKE_WIDTH}"${opacity} />`;
    annotation.points.forEach((point) => {
      maxX = Math.max(maxX, point.x + 48);
      maxY = Math.max(maxY, point.y + 48);
    });
  };
  const renderText = (annotation: TextAnnotation): void => {
    const fill = escapeXml(annotation.fill || AUTHORED_COLORS.pen);
    const fontSize = annotation.fontSize || TEXT_ANNOTATION_FONT_SIZE;
    const fontWeight = annotation.fontWeight || 650;
    const variantClass = annotation.variant === "date" ? " annotation-text-date" : "";
    const bounds = textAnnotationBounds(annotation);
    const bgWidth = bounds.right - bounds.left;
    const bgHeight = bounds.bottom - bounds.top;
    svg += `<rect class="annotation-text-bg${variantClass}" data-annotation-id="${escapeXml(annotation.id)}" x="${bounds.left}" y="${bounds.top}" width="${bgWidth}" height="${bgHeight}" rx="8" />`;
    svg += `<text class="annotation-text${variantClass}" data-annotation-id="${escapeXml(annotation.id)}" x="${annotation.x}" y="${annotation.y}" fill="${fill}" font-size="${fontSize}" font-weight="${fontWeight}">${escapeXml(annotation.text)}</text>`;
    maxX = Math.max(maxX, bounds.right + 48);
    maxY = Math.max(maxY, bounds.bottom + 48);
  };

  Object.values(state.annotations || {}).forEach((annotation) => {
    if (annotation.scopeId && annotation.scopeId !== scopeId) {
      return;
    }
    if (annotation.kind === "pen") {
      renderPen(annotation, "annotation-pen");
    } else if (annotation.kind === "text") {
      renderText(annotation);
    }
  });
  if (penDraft && penDraft.scopeId === scopeId && penDraft.d) {
    renderPen({
      id: "draft",
      kind: "pen",
      scopeId,
      d: penDraft.d,
      points: penDraft.points,
      stroke: penDraft.stroke,
      strokeWidth: penDraft.strokeWidth,
      opacity: penDraft.opacity,
    }, "annotation-pen annotation-pen-draft");
  }
  return { svg, maxX, maxY };
}

// ── m3e: visual style attributes ──────────────────────────────────────

/** Allowed CSS named colors (subset) and hex pattern for XSS-safe color values. */
const SAFE_COLOR_RE = /^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const NAMED_COLORS = new Set([
  "transparent", "currentcolor",
  "black", "white", "red", "green", "blue", "yellow", "orange", "purple",
  "pink", "gray", "grey", "brown", "cyan", "magenta", "lime", "navy",
  "teal", "maroon", "olive", "aqua", "fuchsia", "silver", "gold",
  "coral", "salmon", "tomato", "crimson", "indigo", "violet",
  "turquoise", "tan", "sienna", "peru", "orchid", "plum", "khaki",
]);

function sanitizeColor(raw: string | undefined): string | null {
  if (!raw) return null;
  const v = raw.trim().toLowerCase();
  if (NAMED_COLORS.has(v)) return v;
  if (SAFE_COLOR_RE.test(raw.trim())) return raw.trim();
  return null;
}

function sanitizeBorderStyle(raw: string | undefined): string | null {
  if (!raw) return null;
  const v = raw.trim().toLowerCase();
  if (v === "solid" || v === "dashed" || v === "dotted" || v === "none") return v;
  return null;
}

function sanitizeNumeric(raw: string | undefined, min: number, max: number): number | null {
  if (!raw) return null;
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  return Math.max(min, Math.min(max, n));
}

function sanitizeShape(raw: string | undefined): string | null {
  if (!raw) return null;
  const v = raw.trim().toLowerCase();
  if (v === "rect" || v === "rounded" || v === "pill" || v === "diamond") return v;
  return null;
}

function sanitizeBand(raw: string | undefined): string | null {
  if (!raw) return null;
  const v = raw.trim().toLowerCase();
  if (v === "flash" || v === "rapid" || v === "deep") return v;
  return null;
}

/** Sanitize icon: allow single emoji/short string, strip anything dangerous. */
function sanitizeIcon(raw: string | undefined): string | null {
  if (!raw) return null;
  const v = raw.trim();
  // Allow up to 4 characters (covers multi-codepoint emoji)
  if (v.length === 0 || [...v].length > 4) return null;
  return v;
}

interface NodeStyleAttrs {
  bg: string | null;
  color: string | null;
  border: string | null;
  borderStyle: string | null;
  borderWidth: number | null;
  shape: string | null;
  icon: string | null;
  edgeColor: string | null;
  edgeStyle: string | null;
  edgeWidth: number | null;
  edgeLabel: string | null;
  band: string | null;
  confidence: number | null;
  status: string | null;
}

/**
 * Parse `attributes["m3e:style"]` — a V1-compatible JSON string storing
 * decoration fields under a single attribute key (keeps `attributes` as
 * `Record<string,string>`, no schema change). Returns `{}` on any error.
 */
function readNodeStyleJson(attrs: Record<string, string>): {
  fill?: string;
  border?: string;
  text?: string;
  urgency?: number;
  importance?: number;
  status?: string;
} {
  const raw = attrs["m3e:style"];
  if (!raw || typeof raw !== "string") return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return {};
    return parsed as Record<string, never>;
  } catch {
    return {};
  }
}

function clamp01(x: number): number {
  return Math.max(0, Math.min(1, x));
}

/**
 * Derive a fill color via bilinear interpolation across a 2D
 * (urgency × importance) grid. Matches the matrix in
 * `docs/ideas/UrgentImportanceView.mlx` (Method 2, blue variant):
 *   C00 (U=0,I=0) = white   C01 (U=0,I=1) = yellow
 *   C10 (U=1,I=0) = blue    C11 (U=1,I=1) = red
 * Inputs accept 0..3 (integer urgency/importance levels) and are normalized to 0..1.
 */
function deriveFillFromUrgencyImportance(urgency: number, importance: number): string | null {
  if (!Number.isFinite(urgency) && !Number.isFinite(importance)) return null;
  const u = clamp01((Number.isFinite(urgency) ? urgency : 0) / 3);
  const i = clamp01((Number.isFinite(importance) ? importance : 0) / 3);
  // C00=white(255,255,255), C01=yellow(255,255,0), C10=blue(0,0,255), C11=red(255,0,0)
  const w00 = (1 - u) * (1 - i);
  const w01 = (1 - u) * i;
  const w10 = u * (1 - i);
  const w11 = u * i;
  const r = Math.round(w00 * 255 + w01 * 255 + w10 * 0   + w11 * 255);
  const g = Math.round(w00 * 255 + w01 * 255 + w10 * 0   + w11 * 0);
  const b = Math.round(w00 * 255 + w01 * 0   + w10 * 255 + w11 * 0);
  const hex = (n: number) => n.toString(16).padStart(2, "0");
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}

function readNodeStyleAttrs(attrs: Record<string, string>, certainty?: number): NodeStyleAttrs {
  const nodeDrawStyle = normalizeNodeDrawStyle({
    styleJson: attrs["m3e:style"],
    legacy: attrs,
    certainty,
  });
  return {
    bg: nodeDrawStyle.fill ?? null,
    color: nodeDrawStyle.text ?? null,
    border: nodeDrawStyle.border ?? null,
    borderStyle: nodeDrawStyle.borderStyle ?? null,
    borderWidth: nodeDrawStyle.borderWidth ?? null,
    shape: nodeDrawStyle.shape ?? null,
    icon: nodeDrawStyle.icon ?? null,
    edgeColor: sanitizeColor(attrs["m3e:edge-color"]),
    edgeStyle: sanitizeBorderStyle(attrs["m3e:edge-style"]),
    edgeWidth: sanitizeNumeric(attrs["m3e:edge-width"], 1, 10),
    edgeLabel: (attrs["m3e:edge-label"] || "").trim() || null,
    band: nodeDrawStyle.band ?? null,
    confidence: nodeDrawStyle.confidence ?? null,
    status: nodeDrawStyle.status ?? null,
  };
}

function buildNodeVisualStyle(s: NodeStyleAttrs): string {
  const parts: string[] = [];
  if (s.bg) parts.push(`fill:${s.bg}`);
  if (s.border) parts.push(`stroke:${s.border}`);
  if (s.borderWidth != null) parts.push(`stroke-width:${s.borderWidth}px`);
  if (s.borderStyle === "dashed") parts.push("stroke-dasharray:8 5");
  if (s.borderStyle === "dotted") parts.push("stroke-dasharray:3 3");
  if (s.borderStyle === "none") parts.push("stroke:none");
  // Band overrides
  if (s.band === "flash") {
    parts.push("opacity:0.6");
    if (!s.borderStyle) parts.push("stroke-dasharray:6 4");
  } else if (s.band === "deep") {
    if (s.borderWidth == null) parts.push("stroke-width:4px");
    if (!s.border) parts.push("stroke:var(--ink)");
  }
  // Status-based default decoration (only if no explicit bg/border)
  const status = sanitizeStatus(s.status);
  if (status && !s.bg && !s.border) parts.push(nodeStatusOutline(status));
  return parts.length ? parts.join(";") : "";
}

function buildLabelStyle(s: NodeStyleAttrs): string {
  const parts: string[] = [];
  if (s.color) parts.push(`fill:${s.color}`);
  return parts.length ? parts.join(";") : "";
}

function buildEdgeStyle(s: NodeStyleAttrs): string {
  const parts: string[] = [];
  if (s.edgeColor) parts.push(`stroke:${s.edgeColor}`);
  if (s.edgeWidth != null) parts.push(`stroke-width:${s.edgeWidth}px`);
  if (s.edgeStyle === "dashed") parts.push("stroke-dasharray:10 6");
  if (s.edgeStyle === "dotted") parts.push("stroke-dasharray:3 3");
  return parts.length ? parts.join(";") : "";
}

function shapeRx(shape: string | null, isRoot: boolean): number {
  if (!shape) return isRoot ? 60 : 12;
  if (shape === "rect") return isRoot ? 8 : 2;
  if (shape === "rounded") return isRoot ? 24 : 12;
  if (shape === "pill") return 999;
  if (shape === "diamond") return 0;
  return isRoot ? 60 : 12;
}

function effectiveNodeStyleAttrs(node: TreeNode): NodeStyleAttrs {
  const base = readNodeStyleAttrs(node.attributes || {}, node.certainty);
  const view = surfaceNodeView(node.id);
  if (view?.shape) {
    base.shape = view.shape;
  }
  // A node that holds a link takes the colours of a connection,
  // unless the user has set explicit colors on the node.
  if (isHyperlinkNode(node)) {
    const theme = directTheme();
    if (!base.bg) base.bg = theme.lineSoft;
    if (!base.border) base.border = theme.line;
    if (!base.color) base.color = theme.ink;
  }
  return base;
}

function isHyperlinkNode(node: TreeNode | null | undefined): boolean {
  if (!node || isAliasNode(node)) return false;
  if (isMarkdownLinkSubtype(node.attributes || undefined)) return true;
  return Boolean(String(node.link || "").trim());
}

function rawAttr(node: TreeNode | null | undefined, key: string): string {
  return (node?.attributes?.[key] || "").trim();
}

function isFlowSurfaceNode(node: TreeNode | null | undefined): boolean {
  if (!node) return false;
  return rawAttr(node, "m3e:layout") === "flow-lr";
}

function isScopePortalNode(node: TreeNode | null | undefined): boolean {
  if (!isFolderNode(node)) return false;
  return rawAttr(node, "m3e:display-role") === "subsystem"
    || rawAttr(node, "pj04:scope-backed") === "true"
    || rawAttr(node, "m3e:scope-portal") === "true";
}

function isReferenceNode(node: TreeNode | null | undefined): boolean {
  if (!node) return false;
  return rawAttr(node, "m3e:display-role") === "reference";
}

function currentMapSurface(): MapSurface | null {
  if (!map) return null;
  const scope = map.state.scopes?.[inferredScopeId(currentScopeRootId())];
  if (!scope?.primarySurfaceId) return null;
  return map.state.surfaces?.[scope.primarySurfaceId] || null;
}

function surfaceNodeView(nodeId: string): SurfaceNodeView | null {
  const surface = currentMapSurface();
  return surface?.nodeViews?.[nodeId] || null;
}

function ensureSurfaceNodeView(nodeId: string): SurfaceNodeView | null {
  const surface = currentMapSurface();
  if (!surface) return null;
  if (!surface.nodeViews) {
    surface.nodeViews = {};
  }
  if (!surface.nodeViews[nodeId]) {
    surface.nodeViews[nodeId] = {};
  }
  return surface.nodeViews[nodeId]!;
}

function flowColOf(node: TreeNode | null | undefined, fallback: number): number {
  if (node) {
    const surfaceValue = surfaceNodeView(node.id)?.flowCol;
    if (Number.isFinite(surfaceValue)) {
      return Number(surfaceValue);
    }
  }
  const raw = rawAttr(node, "m3e:flow-col");
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function flowRowOf(node: TreeNode | null | undefined, fallback = 0): number {
  if (node) {
    const surfaceValue = surfaceNodeView(node.id)?.flowRow;
    if (Number.isFinite(surfaceValue)) {
      return Number(surfaceValue);
    }
  }
  const raw = rawAttr(node, "m3e:flow-row");
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function diagramLabel(node: TreeNode, nodeStyles: NodeStyleAttrs): string {
  const base = uiLabel(node);
  const withIcon = nodeStyles.icon ? `${nodeStyles.icon} ${base}` : base;
  if (isScopePortalNode(node)) {
    return `[${withIcon}]`;
  }
  return withIcon;
}

function rectPath(x: number, y: number, w: number, h: number, rx: number): string {
  if (rx <= 0) {
    return `M ${x} ${y} H ${x + w} V ${y + h} H ${x} Z`;
  }
  const r = Math.min(rx, w / 2, h / 2);
  return [
    `M ${x + r} ${y}`,
    `H ${x + w - r}`,
    `Q ${x + w} ${y} ${x + w} ${y + r}`,
    `V ${y + h - r}`,
    `Q ${x + w} ${y + h} ${x + w - r} ${y + h}`,
    `H ${x + r}`,
    `Q ${x} ${y + h} ${x} ${y + h - r}`,
    `V ${y + r}`,
    `Q ${x} ${y} ${x + r} ${y}`,
    "Z",
  ].join(" ");
}

function diamondPath(cx: number, cy: number, w: number, h: number): string {
  const halfW = w / 2;
  const halfH = h / 2;
  return `M ${cx} ${cy - halfH} L ${cx + halfW} ${cy} L ${cx} ${cy + halfH} L ${cx - halfW} ${cy} Z`;
}

const TEXT_MEASURE_FONT_FAMILY = "\"Segoe UI\", \"Yu Gothic UI\", sans-serif";
let textMeasureContext: CanvasRenderingContext2D | null | undefined;

function getTextMeasureContext(): CanvasRenderingContext2D | null {
  if (textMeasureContext !== undefined) {
    return textMeasureContext;
  }
  const measureCanvas = document.createElement("canvas");
  textMeasureContext = measureCanvas.getContext("2d");
  return textMeasureContext;
}

/** Width of drawn label text, without the layout floor `textWidth` applies. */
function drawnTextWidth(str: string, fontSize: number, fontWeight: number): number {
  const measureContext = getTextMeasureContext();
  if (!measureContext) return str.length * fontSize * 0.62;
  measureContext.font = `${fontWeight} ${fontSize}px ${TEXT_MEASURE_FONT_FAMILY}`;
  return measureContext.measureText(str).width;
}

/** Bounding box of one retained fragment from its markup; `undefined`/`null` when it has to be measured in the DOM. */
function fragmentBox(key: string): MarkupBox | null | undefined {
  return retainedSvgScene.derived(key, (markup) => markupBounds(markup, drawnTextWidth));
}

function textWidth(str: string, fontSize: number): number {
  const normalized = String(str || "");
  const measureContext = getTextMeasureContext();
  if (measureContext) {
    measureContext.font = `450 ${fontSize}px ${TEXT_MEASURE_FONT_FAMILY}`;
    return Math.max(80, Math.ceil(measureContext.measureText(normalized).width));
  }
  return Math.max(80, normalized.length * fontSize * 0.62);
}

function splitLabelLines(text: string): string[] {
  const lines = String(text || "").replaceAll("\r", "").split("\n");
  return lines.length > 0 ? lines : [""];
}

function lineHeightForFont(fontSize: number): number {
  return Math.ceil(fontSize * 1.2);
}

function multilineTextStartY(centerY: number, lineCount: number, fontSize: number, lineHeight: number): number {
  const glyphHeight = Math.ceil(fontSize);
  const blockHeight = (lineCount - 1) * lineHeight + glyphHeight;
  const ascent = Math.ceil(fontSize * 0.8);
  return centerY - blockHeight / 2 + ascent;
}

function multilineTspans(lines: string[], x: number, lineHeight: number): string {
  return lines
    .map((line, index) => `<tspan x="${x}" dy="${index === 0 ? 0 : lineHeight}">${escapeXml(line || " ")}</tspan>`)
    .join("");
}

const NODE_LABEL_WIDTH_ATTR = "m3e:label-width";
const WRAP_CHARACTERS_PREF = "m3e:node-wrap-characters";
let defaultWrapCharacters = VIEWER_TUNING.typography.defaultWrapCharacters;
try {
  const saved = Number(localStorage.getItem(WRAP_CHARACTERS_PREF));
  if (Number.isFinite(saved) && saved >= 8 && saved <= 80) defaultWrapCharacters = Math.round(saved);
} catch { /* Local storage may be unavailable. */ }
document.documentElement.dataset.nodeWrapCharacters = String(defaultWrapCharacters);
window.addEventListener("m3e:set-node-wrap-characters", (event: Event) => {
  const value = Number((event as CustomEvent).detail?.characters);
  if (!Number.isFinite(value) || value < 8 || value > 80) return;
  const anchor = nodeViewportAnchor(viewState.selectedNodeId);
  defaultWrapCharacters = Math.round(value);
  document.documentElement.dataset.nodeWrapCharacters = String(defaultWrapCharacters);
  try { localStorage.setItem(WRAP_CHARACTERS_PREF, String(defaultWrapCharacters)); } catch { /* optional preference */ }
  render();
  preserveNodeViewportAnchor(viewState.selectedNodeId, anchor);
});

function explicitNodeLabelWidth(node: TreeNode): number | null {
  const width = Number(node.attributes?.[NODE_LABEL_WIDTH_ATTR]);
  return Number.isFinite(width) && width >= 120 && width <= 4000 ? width : null;
}

function measureTextNode(node: TreeNode, fontSize: number, isRoot = false): LayoutNodeMetric {
  const explicit = explicitNodeLabelWidth(node);
  const maxWidth = explicit ?? defaultWrapCharacters * fontSize + 20;
  return measureWrappedNodeLabel(uiLabel(node), fontSize, maxWidth, {
    minWidth: explicit ?? (isRoot ? 280 : 80),
    minHeight: isRoot ? VIEWER_TUNING.layout.rootHeight : VIEWER_TUNING.layout.leafHeight,
    padX: 20, padY: 8,
  });
}

function measureNodeLabel(text: string, fontSize: number): { w: number; h: number } {
  const lines = splitLabelLines(text);
  const maxLineWidth = lines.reduce((max, line) => Math.max(max, textWidth(line, fontSize)), 80);
  const lineHeight = lineHeightForFont(fontSize);
  const verticalPadding = 0;
  return {
    w: maxLineWidth + 20,
    h: Math.max(VIEWER_TUNING.layout.leafHeight, lines.length * lineHeight + verticalPadding),
  };
}

const japaneseParser = new BudouXParser(jaModel);
function wrapLineToWidth(line: string, fontSize: number, maxWidth: number): string[] {
  if (!line) return [""];
  if (textWidth(line, fontSize) <= maxWidth) return [line];
  const parts: string[] = [];
  let current = "";
  const chunks = /[ぁ-ヿ一-龯]/u.test(line) ? japaneseParser.parse(line) : [line];
  for (const chunk of chunks) {
    if (current && textWidth(current + chunk, fontSize) > maxWidth && textWidth(chunk, fontSize) <= maxWidth) {
      parts.push(current);
      current = "";
    }
    for (const char of chunk) {
      const next = current + char;
      if (current && textWidth(next, fontSize) > maxWidth) {
        parts.push(current);
        current = char;
      } else {
        current = next;
      }
    }
  }
  if (current) parts.push(current);
  return parts.length > 0 ? parts : [line];
}

function wrapLabelLines(text: string, fontSize: number, maxTextWidth: number): string[] {
  return splitLabelLines(text)
    .flatMap((line) => wrapLineToWidth(line, fontSize, maxTextWidth))
    .filter((line, index, lines) => line.length > 0 || lines.length === 1 || index < lines.length);
}

function measureWrappedNodeLabel(
  text: string,
  fontSize: number,
  maxBoxWidth: number,
  options: { minWidth?: number; minHeight?: number; padX?: number; padY?: number } = {},
): { w: number; h: number; labelLines: string[]; fontSize: number } {
  const padX = options.padX ?? 20;
  const padY = options.padY ?? 8;
  const minWidth = options.minWidth ?? 80;
  const minHeight = options.minHeight ?? VIEWER_TUNING.layout.leafHeight;
  const labelLines = wrapLabelLines(text, fontSize, Math.max(40, maxBoxWidth - padX));
  const maxLineWidth = labelLines.reduce((max, line) => Math.max(max, textWidth(line, fontSize)), 0);
  const lineHeight = lineHeightForFont(fontSize);
  return {
    w: Math.max(minWidth, Math.min(maxBoxWidth, maxLineWidth + padX)),
    h: Math.max(minHeight, labelLines.length * lineHeight + padY),
    labelLines,
    fontSize,
  };
}

const LATEX_DISPLAY_RE = /^\$\$([\s\S]+)\$\$$/;
const LATEX_INLINE_RE = /^\$([^$]+)\$$/;

function isLatexNode(node: TreeNode): boolean {
  const t = (node.text || "").trim();
  return LATEX_DISPLAY_RE.test(t) || LATEX_INLINE_RE.test(t);
}

function latexSource(text: string): { latex: string; displayMode: boolean } {
  const t = (text || "").trim();
  const dm = LATEX_DISPLAY_RE.exec(t);
  if (dm) return { latex: dm[1]!, displayMode: true };
  const im = LATEX_INLINE_RE.exec(t);
  return { latex: im ? im[1]! : t, displayMode: false };
}

const latexMetricsCache = new Map<string, { w: number; h: number }>();
const latexHtmlCache = new Map<string, string>();

function measureLatex(text: string): { w: number; h: number } {
  if (latexMetricsCache.has(text)) return latexMetricsCache.get(text)!;
  const { latex, displayMode } = latexSource(text);
  const probe = document.createElement("div");
  probe.style.cssText = [
    "position:absolute",
    "visibility:hidden",
    "top:-9999px",
    "left:-9999px",
    "display:inline-flex",
    "align-items:center",
    "padding:0 4px",
    "box-sizing:border-box",
    `font-size:${VIEWER_TUNING.typography.nodeFont}px`,
    "line-height:1",
    "white-space:nowrap",
  ].join(";");
  document.body.appendChild(probe);
  try {
    katex.render(latex, probe, { displayMode, throwOnError: false });
    const displayBlock = probe.querySelector(".katex-display") as HTMLElement | null;
    if (displayBlock) {
      displayBlock.style.margin = "0";
    }
    const rect = probe.getBoundingClientRect();
    const result = {
      w: Math.max(80, Math.ceil(rect.width) + 8),
      h: Math.max(VIEWER_TUNING.layout.leafHeight, Math.ceil(rect.height) + 12),
    };
    latexMetricsCache.set(text, result);
    return result;
  } catch {
    const fallback = { w: textWidth(text, VIEWER_TUNING.typography.nodeFont) + 20, h: 56 };
    latexMetricsCache.set(text, fallback);
    return fallback;
  } finally {
    probe.remove();
  }
}

function getNode(nodeId: string): TreeNode {
  const node = map!.state.nodes[nodeId];
  if (!node) {
    throw new Error(`Node not found: ${nodeId}`);
  }
  return node;
}

function isFolderNode(node: TreeNode | null | undefined): boolean {
  return Boolean(node && node.nodeType === "folder");
}

/**
 * Puts the edge into `node` on the open scope (DA56, DA65): under a nested scope's entry the
 * node stays outside that scope, beside the entry; anywhere else the mark is dropped.
 */
function placeEdgeOnOpenScope(node: TreeNode, openScopeId = currentScopeRootId()): void {
  if (!map) return;
  const parent = node.parentId ? map.state.nodes[node.parentId] : undefined;
  if (parent && isFolderNode(parent) && parent.id !== map.state.rootId && parent.id !== openScopeId) {
    node.edgeOutsideScope = true;
  } else {
    delete node.edgeOutsideScope;
  }
}

/** Moves the selected child of a scope between the inside and the outside of that scope (DA65). */
function moveSelectedAcrossParentScope(): boolean {
  if (!map) return false;
  const node = getNode(viewState.selectedNodeId);
  const parent = node?.parentId ? map.state.nodes[node.parentId] : undefined;
  if (!node || !parent || !isFolderNode(parent) || parent.id === map.state.rootId) {
    setStatus("Only a child of a scope can move between the inside and the outside of that scope.", true);
    return false;
  }
  pushUndoSnapshot();
  const goingOut = node.edgeOutsideScope !== true;
  if (goingOut) node.edgeOutsideScope = true;
  else delete node.edgeOutsideScope;
  touchDocument();
  setStatus(goingOut ? `Moved outside scope ${uiLabel(parent)}: ${uiLabel(node)}` : `Moved into scope ${uiLabel(parent)}: ${uiLabel(node)}`);
  focusBoard(board);
  return true;
}

function currentScopeRootId(): string {
  if (!map) {
    return "";
  }
  return viewState.currentScopeRootId || map.state.rootId;
}

function currentScopeRootNode(): TreeNode | null {
  if (!map) {
    return null;
  }
  return map.state.nodes[currentScopeRootId()] || null;
}

function scopeRootForNode(nodeId: string): string {
  if (!map || !map.state.nodes[nodeId]) {
    return "";
  }
  // A scope root names itself; any other node, the scope its incoming edge lies on (DA59).
  const node = map.state.nodes[nodeId]!;
  if (isFolderNode(node) || node.id === map.state.rootId) {
    return node.id;
  }
  return edgeScopeRootOf(map.state.nodes, map.state.rootId, nodeId) || map.state.rootId;
}

function scopePathIds(scopeRootId: string): string[] {
  if (!map || !scopeRootId) {
    return [];
  }
  const path: string[] = [];
  let cursor: string | null = scopeRootId;
  while (cursor) {
    path.push(cursor);
    const node: TreeNode | undefined = map.state.nodes[cursor];
    if (!node) {
      break;
    }
    if (cursor === map.state.rootId) {
      break;
    }
    // The scope this scope's root shows in as an entry (DA59).
    cursor = parentScopeRootOf(map.state.nodes, map.state.rootId, cursor) || null;
  }
  return path.reverse();
}

function updateScopeMeta(): void {
  if (!map) {
    scopeMetaEl.textContent = "scope: n/a";
    return;
  }
  const parts = scopePathIds(currentScopeRootId()).map((nodeId) => {
    if (nodeId === map!.state.rootId) {
      return "root";
    }
    return uiLabel(map!.state.nodes[nodeId]);
  });
  scopeMetaEl.textContent = `scope: ${parts.join(" / ")}`;
}

const scopeSummaryChildren = new Map<string, string>();
const scopeSummaryOrder = new Map<string, number>();
function updateScopeSummary(changed?: readonly string[]): void {
  if (!map) {
    scopeSummaryEl.textContent = "outside: n/a";
    return;
  }
  const scopeRootId = currentScopeRootId();
  const scopeRoot = map.state.nodes[scopeRootId];
  if (!scopeRoot) {
    scopeSummaryEl.textContent = "outside: n/a";
    return;
  }

  const parentScopeId = scopeRootId === map.state.rootId
    ? null
    : scopeRoot.parentId
      ? scopeRootForNode(scopeRoot.parentId)
      : map.state.rootId;
  const parentLabel = parentScopeId
    ? (parentScopeId === map.state.rootId ? "root" : uiLabel(map.state.nodes[parentScopeId]))
    : "none";

  if (!changed) { scopeSummaryChildren.clear(); scopeSummaryOrder.clear(); scopeRoot.children.forEach((id, i) => scopeSummaryOrder.set(id, i)); }
  for (const id of changed || scopeRoot.children || []) {
    const node = map.state.nodes[id];
    if (node && node.parentId === scopeRootId && isFolderNode(node)) scopeSummaryChildren.set(id, `${uiLabel(node)}(${countHiddenDescendants(id)})`);
    else scopeSummaryChildren.delete(id);
  }
  const childSummary = [...scopeSummaryChildren].sort(([a], [b]) => (scopeSummaryOrder.get(a) || 0) - (scopeSummaryOrder.get(b) || 0)).map(([, label]) => label).join(", ") || "none";
  scopeSummaryEl.textContent = `outside: parent ${parentLabel} | child scopes ${childSummary}`;
}

/**
 * Where a node is on the screen. A scope change draws another scene in other coordinates;
 * the node both scenes share (the entry, which is the root of the scope it opens) is kept
 * at the same place and size on the screen, so the scene does not jump when it is swapped.
 * The camera then moves from there to the fit of the new scope in one motion.
 */
interface ScopeAnchor { id: string; x: number; y: number; w: number }
function captureScopeAnchor(nodeId: string): ScopeAnchor | null {
  if (!viewState.cameraMove.toggle || viewState.cameraMove.preset === "off") return null;
  const p = lastLayout?.pos[nodeId];
  if (!p || !(p.w > 0) || !Number.isFinite(p.x + p.y + p.w)) return null;
  return { id: nodeId, x: viewState.cameraX + p.x * viewState.zoom, y: viewState.cameraY + p.y * viewState.zoom, w: p.w * viewState.zoom };
}
function alignToScopeAnchor(anchor: ScopeAnchor | null): void {
  const p = anchor ? lastLayout?.pos[anchor.id] : null;
  if (!anchor || !p || !(p.w > 0) || !Number.isFinite(p.x + p.y + p.w)) return;
  cancelCameraMotion();
  const zoom = clampZoom(anchor.w / p.w);
  applyCameraTarget({ zoom, cameraX: anchor.x - p.x * zoom, cameraY: anchor.y - p.y * zoom });
}

function enterScope(scopeNodeId: string): boolean {
  if (!map) {
    return false;
  }
  const node = getNode(scopeNodeId);
  if (!isFolderNode(node)) {
    setStatus("Only folder nodes can open a scope.", true);
    return false;
  }
  if (scopeView.moveTo(node.id)) return true;
  viewState.currentScopeRootId = node.id;
  viewState.currentScopeId = node.id;
  viewState.surfaceViewMode = inferSurfaceViewModeForScope(node.id);
  viewState.surfaceSpace = inferSurfaceSpaceForScope(node.id, viewState.surfaceViewMode);
  viewState.surfaceLayoutDirection = inferSurfaceLayoutDirectionForScope(node.id);
  setSingleSelection(preferredSelectionForScope(node.id), false);
  const anchor = captureScopeAnchor(node.id);
  render();
  alignToScopeAnchor(anchor);
  triggerCameraMove("scope");
  setStatus(`Entered scope: ${uiLabel(node)}`);
  focusBoard(board);
  return true;
}

function exitScope(): boolean {
  if (!map) {
    return false;
  }
  const scopeRoot = currentScopeRootNode();
  if (!scopeRoot || scopeRoot.id === map.state.rootId) {
    setStatus("Already at root scope.");
    return false;
  }
  // Out to the scope this scope's root shows in as an entry (DA59).
  const nextScopeId = parentScopeRootOf(map.state.nodes, map.state.rootId, scopeRoot.id) || map.state.rootId;
  if (scopeView.moveTo(nextScopeId)) return true;
  const exitedScopeId = scopeRoot.id;
  viewState.currentScopeRootId = nextScopeId;
  viewState.currentScopeId = nextScopeId;
  viewState.surfaceViewMode = inferSurfaceViewModeForScope(nextScopeId);
  viewState.surfaceSpace = inferSurfaceSpaceForScope(nextScopeId, viewState.surfaceViewMode);
  viewState.surfaceLayoutDirection = inferSurfaceLayoutDirectionForScope(nextScopeId);
  const selectionAfterExit =
    map.state.nodes[exitedScopeId] && isNodeInScope(exitedScopeId)
      ? exitedScopeId
      : preferredSelectionForScope(nextScopeId);
  setSingleSelection(selectionAfterExit, false);
  const anchor = captureScopeAnchor(exitedScopeId);
  render();
  alignToScopeAnchor(anchor);
  triggerCameraMove("scope");
  setStatus("Returned to parent scope.");
  focusBoard(board);
  return true;
}

function makeSelectedFolder(): boolean {
  if (!map) {
    return false;
  }
  const node = getNode(viewState.selectedNodeId);
  if (isAliasNode(node)) {
    setStatus("Alias nodes cannot become scopes.", true);
    return false;
  }
  focusBoard(board);
  pushUndoSnapshot(editTouches(map.state, [node.id, ...node.children.filter(id => map!.state.nodes[id]?.edgeOutsideScope)]));
  if (isFolderNode(node)) {
    node.nodeType = undefined;
    // Unscopen: inside and outside lie on one scope again (DA58).
    const changedNodeIds = [node.id];
    for (const childId of node.children) {
      const child = map.state.nodes[childId];
      if (child && Object.prototype.hasOwnProperty.call(child, "edgeOutsideScope")) {
        delete child.edgeOutsideScope;
        changedNodeIds.push(childId);
      }
    }
    touchDocument(false, { nodes: changedNodeIds });
    setStatus(`Removed scope: ${uiLabel(node)}`);
  } else {
    node.nodeType = "folder";
    touchDocument(false, { nodes: [node.id] });
    setStatus(`Marked as scope: ${uiLabel(node)}`);
  }
  return true;
}

function addAliasInCurrentScope(): boolean {
  if (!map) {
    return false;
  }
  const target = getNode(viewState.selectedNodeId);
  if (isAliasNode(target)) {
    setStatus("Alias cannot target another alias.", true);
    return false;
  }
  const scopeRoot = currentScopeRootNode();
  if (!scopeRoot) {
    return false;
  }
  pushUndoSnapshot();
  const aliasId = newId();
  map.state.nodes[aliasId] = {
    id: aliasId,
    parentId: scopeRoot.id,
    children: [],
    collapsed: false,
    nodeType: "alias",
    scopeId: scopeRoot.id,
    text: uiLabel(target),
    details: "",
    note: "",
    attributes: {},
    link: "",
    targetNodeId: target.id,
    aliasLabel: undefined,
    access: "read",
    targetSnapshotLabel: undefined,
    isBroken: false,
  };
  scopeRoot.children.push(aliasId);
  setSingleSelection(aliasId, false);
  touchDocument();
  setStatus(`Alias added in current scope for ${uiLabel(target)}.`);
  focusBoard(board);
  return true;
}

function addAliasAsChild(): boolean {
  if (!map) {
    return false;
  }
  const target = getNode(viewState.selectedNodeId);
  if (!target) {
    return false;
  }
  if (isAliasNode(target)) {
    setStatus("Alias cannot target another alias.", true);
    return false;
  }
  pushUndoSnapshot();
  const aliasId = newId();
  map.state.nodes[aliasId] = {
    id: aliasId,
    parentId: target.id,
    children: [],
    collapsed: false,
    nodeType: "alias",
    scopeId: target.scopeId,
    text: uiLabel(target),
    details: "",
    note: "",
    attributes: {},
    link: "",
    targetNodeId: target.id,
    aliasLabel: undefined,
    access: "read",
    targetSnapshotLabel: undefined,
    isBroken: false,
  };
  target.children.push(aliasId);
  viewState.selectedNodeId = aliasId;
  touchDocument();
  setStatus(`Alias created as child of ${uiLabel(target)}.`);
  focusBoard(board);
  return true;
}

function jumpToAliasTarget(): boolean {
  if (!map) {
    return false;
  }
  const node = getNode(viewState.selectedNodeId);
  if (!isAliasNode(node)) {
    setStatus("Selected node is not an alias.", true);
    return false;
  }
  const target = resolveAliasTarget(node);
  if (scopeView.isExternalTarget(node.targetNodeId) && scopeView.blocks("Jumping to an alias target outside the loaded scope")) return false;
  if (!target || isBrokenAlias(node)) {
    setStatus("Broken alias cannot jump to target.", true);
    return false;
  }
  const targetScopeId = scopeRootForNode(target.id);
  const currentScopeId = normalizedCurrentScopeId();
  if (targetScopeId !== currentScopeId) {
    stopScatterAnimation(true); disperseForce.invalidate(); disperseForceKey = "";
    viewState.scopeHistory.push(currentScopeId);
    viewState.currentScopeId = targetScopeId;
    viewState.currentScopeRootId = targetScopeId;
    viewState.surfaceViewMode = inferSurfaceViewModeForScope(targetScopeId);
    viewState.surfaceSpace = inferSurfaceSpaceForScope(targetScopeId, viewState.surfaceViewMode);
    viewState.surfaceLayoutDirection = inferSurfaceLayoutDirectionForScope(targetScopeId);
  }
  setSingleSelection(target.id, false);
  normalizeSelectionState();
  render();
  triggerCameraMove("scope");
  updateScopeInUrl(targetScopeId);
  setStatus(`Jumped to target: ${uiLabel(target)}`);
  focusBoard(board);
  return true;
}

function isAliasNode(node: TreeNode | null | undefined): boolean {
  return Boolean(node && node.nodeType === "alias");
}

function isBrokenAlias(node: TreeNode | null | undefined): boolean {
  return isAliasNode(node) && Boolean(node!.isBroken);
}

function aliasAccess(node: TreeNode | null | undefined): AliasAccess {
  return isAliasNode(node) ? (node!.access || "read") : "read";
}

function resolveAliasTarget(node: TreeNode | null | undefined): TreeNode | null {
  if (!isAliasNode(node) || !node!.targetNodeId || !map) {
    return null;
  }
  return map.state.nodes[node!.targetNodeId] || null;
}

function uiLabel(node: TreeNode | null | undefined): string {
  if (!node) {
    return "n/a";
  }
  if (node.aliasLabel && node.aliasLabel.trim()) {
    return node.aliasLabel;
  }
  if (isBrokenAlias(node)) {
    const snapshot = node.targetSnapshotLabel || node.text || "Untitled";
    return `${snapshot} (deleted)`;
  }
  if (isAliasNode(node)) {
    const target = resolveAliasTarget(node);
    if (target) {
      return target.text ?? "Untitled";
    }
  }
  return node.text ?? "Untitled";
}

function syncAliasDisplayForTarget(targetNodeId: string): string[] {
  if (!map) return [];
  const target=map.state.nodes[targetNodeId], changed:string[]=[];
  for(const id of aliasIndex.forTarget(map.state,targetNodeId)) {
    const node=map.state.nodes[id];
    if(target && node.text!==target.text){node.text=target.text;changed.push(id);}
  }
  return changed;
}

function markAliasesBrokenInViewer(targetNodeId: string, targetLabel: string): void {
  if (!map) {
    return;
  }
  Object.values(map.state.nodes).forEach((node) => {
    if (!isAliasNode(node) || node.targetNodeId !== targetNodeId) {
      return;
    }
    node.isBroken = true;
    node.targetSnapshotLabel = targetLabel;
    node.text = `${targetLabel} (deleted)`;
  });
}

function aliasBadge(node: TreeNode): string {
  if (!isAliasNode(node)) {
    return "";
  }
  if (isBrokenAlias(node)) {
    return "broken";
  }
  return aliasAccess(node) === "write" ? "write" : "read";
}

function normalizeGraphLink(link: GraphLink): GraphLink {
  const validPort = (port: unknown): LinkPort => (
    port === "left" || port === "right" || port === "top" || port === "bottom" || port === "auto"
      ? port
      : "auto"
  );
  return {
    ...link,
    relationType: link.relationType ?? undefined,
    label: link.label ?? undefined,
    direction: link.direction ?? "none",
    style: link.style ?? "default",
    color: sanitizeColor(link.color) ?? undefined,
    // Keep the canonical `auto` value in the model. Rendering converts it to
    // an inferred edge port, but WebGL and SVG must observe the same saved
    // LinkPort value.
    sourcePort: validPort(link.sourcePort),
    targetPort: validPort(link.targetPort),
  };
}

function sanitizeLinkPort(value: unknown): EdgeAnchorSide | undefined {
  return value === "left" || value === "right" || value === "top" || value === "bottom"
    ? value
    : undefined;
}

function nodeBadge(node: TreeNode): string {
  if (isFolderNode(node) && node.id !== currentScopeRootId()) {
    return "scope";
  }
  return aliasBadge(node);
}

let concretenessView: ConcretenessView | null = null;
const concretenessFrames = new Map<number, { scope: string; selected: string; collapsed: string[]; mode: SurfaceViewMode }>();

function canonicalMapState(): AppState {
  if (!map) throw new Error("No map loaded.");
  if (concretenessView?.state === map.state) return concretenessView.commit();
  return map.state;
}

function prepareConcretenessView(): void {
  if (!map || concretenessView?.state === map.state) return;
  if (viewState.concretenessLevel !== 0 || hasConcretenessData(map.state)) {
    concretenessView = new ConcretenessView(map.state, viewState.concretenessLevel);
    map.state = concretenessView.state;
  } else concretenessView = null;
}

function restoreConcretenessSnapshot(snapshot: UndoSnapshot): void {
  viewState.concretenessLevel = snapshot.concretenessLevel || 0;
  concretenessView = null;
  if (snapshot.delta) {
    applyStatePatch(map!.state, snapshot.delta);
    restoreIndex(map!.state, snapshot.delta.touches);aliasIndex.change(map!.state,snapshot.delta.touches.nodes);
  } else { map!.state = snapshot.state; prepareConcretenessView(); }
  viewState.currentScopeId = viewState.currentScopeRootId = map!.state.nodes[snapshot.scopeRootId || ""] ? snapshot.scopeRootId! : map!.state.rootId;
  viewState.scopeHistory = scopePathIds(viewState.currentScopeRootId).slice(0, -1);
}

function moveConcretenessLevel(delta: -1 | 1): void {
  if (!map) return;
  finishGrab(true);
  const source = canonicalMapState();
  const level = viewState.concretenessLevel + delta;
  const next = new ConcretenessView(source, level);
  // Do not scroll indefinitely through identical empty or fully expanded views.
  const topology = (state: AppState): string => JSON.stringify(Object.values(state.nodes).map(n => [n.id, n.parentId, n.children, n.nodeType]));
  if (topology(next.state) === topology(map.state) && ((delta < 0 && level < -1) || (delta > 0 && level > 0))) {
    setStatus(delta < 0 ? "No further scopes to collapse. Create a scope at this level to continue." : "All scopes are expanded.");
    return;
  }
  concretenessFrames.set(viewState.concretenessLevel, { scope: currentScopeRootId(), selected: viewState.selectedNodeId,
    collapsed: [...viewState.collapsedIds], mode: viewState.surfaceViewMode });
  const previousSelection = viewState.selectedNodeId;
  const frame = concretenessFrames.get(level);
  stopScatterAnimation(false); disperseForce.invalidate();
  concretenessView = next; map.state = next.state; viewState.concretenessLevel = level;
  viewState.surfaceViewMode = level === 0 ? frame?.mode || "tree" : "tree";
  viewState.currentScopeId = viewState.currentScopeRootId = frame && next.state.nodes[frame.scope] ? frame.scope : next.state.rootId;
  viewState.scopeHistory = scopePathIds(viewState.currentScopeRootId).slice(0, -1);
  let selected = frame?.selected || previousSelection;
  while (!next.state.nodes[selected] && source.nodes[selected]?.parentId) selected = source.nodes[selected]!.parentId!;
  if (!next.state.nodes[selected]) selected = next.state.rootId;
  viewState.collapsedIds = new Set(frame?.collapsed || Object.values(next.state.nodes).filter(n => n.collapsed).map(n => n.id));
  viewState.selectedNodeId = selected; viewState.selectedNodeIds = new Set([selected]); viewState.selectionAnchorId = null;
  viewState.reparentSourceIds.clear(); viewState.linkSourceNodeId = ""; viewState.selectedLinkId = "";
  resetFitCycle();
  render(); fitDocument({ animate: false });
  updateScopeInUrl(viewState.currentScopeRootId);
  setStatus(`Concreteness level ${level} · j: inward · k: outward`);
  focusBoard(board);
}

function pushUndoSnapshot(touches?: SaveTouches, fields?: readonly string[], delta?: StatePatch): void {
  if (!map) {
    return;
  }
  if (viewState.concretenessLevel !== 0 || concretenessView) { touches = undefined; delta = undefined; }
  undoStack.push({
    state: touches ? canonicalMapState() : cloneState(canonicalMapState()),
    delta: delta ?? (touches ? fields ? captureNodeFields(canonicalMapState(),touches.nodes||[],fields) : captureStatePatch(canonicalMapState(), touches) : undefined),
    concretenessLevel: viewState.concretenessLevel, scopeRootId: currentScopeRootId(),
    collapsedIds: Array.from(viewState.collapsedIds),
    selectedNodeId: viewState.selectedNodeId,
    selectedNodeIds: Array.from(viewState.selectedNodeIds),
    selectionAnchorId: viewState.selectionAnchorId,
  });
  if (undoStack.length > MAX_UNDO_STEPS) {
    undoStack.shift();
  }
  redoStack = [];
}

function drawStatePatch(patch: StatePatch): boolean {
  if (patch.children?.length) {
    if (patch.children.length !== 1 || patch.records.length || patch.fields?.some(field=>field.collection!=="nodes"||field.key!=="edgeOrder")) return false;
    const range=patch.children[0], plan=retainedTree?.planRange(range.id,range.index,range.values);
    return Boolean(plan && patchDocumentScene?.({nodes:plan.changed},plan));
  }
  return !Object.keys(patch.touches).some(field=>!["nodes","scopes","surfaces","edges"].includes(field)) && Boolean(patchDocumentScene?.({nodes:patch.touches.nodes},undefined,!patch.records.length && Boolean(patch.fields?.length) && patch.fields!.every(field=>field.collection==="nodes" && ["text","link","aliasLabel","attributes"].includes(field.key))));
}
function undoLastChange(): void { restoreHistory(undoStack,redoStack,"Undo"); }
function redoLastChange(): void { restoreHistory(redoStack,undoStack,"Redo"); }

function restoreHistory(source: UndoSnapshot[], target: UndoSnapshot[], label: string): void {
  if (!map || source.length === 0) {
    setStatus(`Nothing to ${label.toLowerCase()}.`);
    return;
  }

  target.push({
    state: source[source.length - 1]?.delta ? canonicalMapState() : cloneState(canonicalMapState()),
    delta: source[source.length - 1]?.delta ? inverseStatePatch(canonicalMapState(), source[source.length - 1]!.delta!) : undefined,
    concretenessLevel: viewState.concretenessLevel, scopeRootId: currentScopeRootId(),
    collapsedIds: Array.from(viewState.collapsedIds),
    selectedNodeId: viewState.selectedNodeId,
    selectedNodeIds: Array.from(viewState.selectedNodeIds),
    selectionAnchorId: viewState.selectionAnchorId,
  });
  if (target.length > MAX_UNDO_STEPS) {
    target.shift();
  }

  const snapshot = source.pop()!;
  stopScatterAnimation(false); disperseForce.invalidate(); dispersePauseOnRestore = true;
  restoreConcretenessSnapshot(snapshot);
  if (snapshot.collapsedIds) viewState.collapsedIds = new Set(snapshot.collapsedIds);
  const undoState = map.state;
  viewState.selectedNodeId = undoState.nodes[snapshot.selectedNodeId] ? snapshot.selectedNodeId : undoState.rootId;
  viewState.selectedNodeIds = new Set(snapshot.selectedNodeIds.filter((nodeId) => Boolean(undoState.nodes[nodeId])));
  viewState.selectionAnchorId = snapshot.selectionAnchorId && undoState.nodes[snapshot.selectionAnchorId]
    ? snapshot.selectionAnchorId
    : null;
  viewState.reparentSourceIds.clear();
  normalizeSelectionState();
  map.savedAt = nowIso();
  markSaveChanges(snapshot.delta?.touches);
  if (!snapshot.delta || !drawStatePatch(snapshot.delta)) render();
  else scheduleSelectionRefresh();
  scheduleAutosave(Boolean(snapshot.delta));
  if (snapshot.delta) { deltaBroadcast?.childOrder(snapshot.delta.children||[],snapshot.delta.fields); preparedSaveState = map.state; preparedSaveView = saveViewKey(); broadcastState(); }
  setStatus(`${label} applied.`);
  focusBoard(board);
}

function selectedNetworkLinkStatus(): string | undefined {
  return selectedGraphLinkId ? liveNetwork?.describe(selectedGraphLinkId) : undefined;
}

function setStatus(message: string, isError = false, holdMs = 2500): void {
  if (statusTimer !== null) clearTimeout(statusTimer);
  if (localSaveFailure && !isError) {
    message = localSaveFailure;
    isError = true;
  }
  statusEl.textContent = message;
  statusEl.style.color = isError ? "var(--danger)" : "var(--ink-soft)";
  if (message && message !== localSaveFailure && holdMs !== Infinity) {
    statusTimer = setTimeout(() => {
      statusEl.textContent = localSaveFailure || (selectedNetworkLinkStatus() ?? lineSelection.status());
      if (localSaveFailure) statusEl.style.color = "var(--danger)";
    }, holdMs);
  }
}

function updateLinearSaveStatus(): void {
  if (!linearMetaEl || !map) return;
  const scopeLabel = map.state.nodes[currentLinearMemoScopeId()]?.text || "scope";
  const saveState = localSaveFailure || (localSaveRevision === localSavedRevision ? "saved" : "saving");
  linearMetaEl.textContent = `scope memo: ${scopeLabel} | ${linearDirty ? "dirty" : "synced"}${localSaveRevision > 0 || localSavedRevision >= 0 || localSaveFailure ? ` | ${saveState}` : ""}`;
}

function showLocalSaveFailure(reason: string): void {
  localSaveFailure = `Local save failed (${reason}).`;
  setStatus(localSaveFailure, true);
  updateLinearSaveStatus();
}

function markLocalSaveSucceeded(revision: number): void {
  const hadFailure = localSaveFailure !== null;
  localSaveFailure = null;
  localSavedRevision = Math.max(localSavedRevision, revision);
  updateLinearSaveStatus();
  if (hadFailure) setStatus("Saved locally.");
}

initializeViewerTheme({ redraw: scheduleRender, setStatus });
scopeView.init({
  setStatus,
  currentScopeId: () => currentScopeRootId(),
  resetScope: (id, history) => { viewState.currentScopeId = viewState.currentScopeRootId = id; viewState.scopeHistory = history; setSingleSelection(id, false); },
  flush: () => saveDocToLocalDb(false),
  mapId: () => LOCAL_MAP_ID,
  show: (payload, fromScopeId) => {
    // Entering: the entry becomes the root of the new scene. Leaving: the old root becomes an entry.
    const targetId = (payload as { scopeView?: { scopeRootId?: string } } | null)?.scopeView?.scopeRootId ?? "";
    const anchor = captureScopeAnchor(targetId) ?? captureScopeAnchor(fromScopeId);
    // Coming back out of a scope: its entry stays selected, as in the whole-map viewer.
    loadPayload(payload, fromScopeId);
    alignToScopeAnchor(anchor);
    triggerCameraMove("scope"); focusBoard(board);
  },
});

function showFatalLoadError(title: string, detail: string): void {
  fatalLoadError = true;
  document.body.classList.add("is-fatal-load-error");
  document.title = "M3E - Error";
  statusEl.textContent = title;
  statusEl.style.color = "var(--danger)";
  if (statusTimer !== null) {
    clearTimeout(statusTimer);
    statusTimer = null;
  }
  const existing = document.getElementById("fatal-load-error");
  if (existing) existing.remove();
  const panel = document.createElement("section");
  panel.id = "fatal-load-error";
  panel.className = "fatal-load-error";
  panel.setAttribute("role", "alert");
  const eyebrow = document.createElement("div");
  eyebrow.className = "fatal-load-error__eyebrow";
  eyebrow.textContent = "M3E load error";
  const heading = document.createElement("h1");
  heading.textContent = title;
  const body = document.createElement("p");
  body.textContent = detail;
  const meta = document.createElement("code");
  meta.textContent = `workspace=${WORKSPACE_ID} map=${LOCAL_MAP_ID}`;
  const home = document.createElement("a");
  home.href = buildHomePath(BASE_PATH, viewerLocation?.workspaceId);
  home.textContent = "Open Home";
  panel.append(eyebrow, heading, body, meta, home);
  document.body.append(panel);
}

function clampZoom(nextZoom: number): number {
  // Nested Disperse envelopes can exceed the old 15% floor. Keep its whole
  // geometry reachable without changing the other surfaces' zoom policy.
  const minimum = currentSurfaceIsScatterMode()
    ? Math.min(VIEWER_TUNING.zoom.min, Math.min(board.clientWidth / Math.max(1, contentWidth), board.clientHeight / Math.max(1, contentHeight)) * .5)
    : VIEWER_TUNING.zoom.min;
  return Math.min(VIEWER_TUNING.zoom.max, Math.max(minimum, nextZoom));
}

function setVisualCheckStatus(lines: string | string[]): void {
  if (!visualCheckEl) {
    return;
  }
  visualCheckEl.textContent = Array.isArray(lines) ? lines.join("\n") : String(lines || "");
}

let _appliedCanvasWidth = "";
let _appliedCanvasHeight = "";
let _appliedCanvasTransform = "";
let _linearPanelLayoutDirty = true;
let _linearPanelAnchorCanvasX = VIEWER_TUNING.layout.leftPad;
let _linearPanelAnchorCanvasY = VIEWER_TUNING.layout.topPad;
let _linearPanelCanvasHeight = 380;
let _lastZoomStatusAt = 0;
let _viewportDependentSyncTimer: number | null = null;
let _viewportDependentSyncPending = false;
let _boardViewportRect = { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };

interface ViewportApplyOptions {
  syncDependents?: boolean;
}

function refreshBoardViewportRect(): void {
  const rect = board.getBoundingClientRect();
  _boardViewportRect = {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
  };
}

refreshBoardViewportRect();
window.addEventListener("resize", refreshBoardViewportRect);
window.addEventListener("resize", () => {
  webglProjection?.resize();
  if (paintCanvas && !paintCanvas.hidden) canvasTiles?.resize();
});

function refreshLinearPanelCanvasLayout(): boolean {
  if (!map || !lastLayout || visibleOrder.length === 0) {
    _linearPanelLayoutDirty = true;
    return false;
  }

  if (!_linearPanelLayoutDirty) {
    return true;
  }

  const layout = lastLayout;
  let deepestRightEdge = VIEWER_TUNING.layout.leftPad;
  let treeMinY = Number.POSITIVE_INFINITY;
  let treeMaxY = Number.NEGATIVE_INFINITY;
  visibleOrder.forEach((nodeId) => {
    const p = layout.pos[nodeId];
    if (!p) {
      return;
    }
    treeMinY = Math.min(treeMinY, p.y - p.h / 2);
    treeMaxY = Math.max(treeMaxY, p.y + p.h / 2);
    // Wide shallow nodes must also leave room for the linear representation.
    deepestRightEdge = Math.max(deepestRightEdge, p.x + p.w);
  });
  // An open field column is part of the tree's extent even though its boxes are not nodes.
  layout.leads?.forEach((lead) => {
    treeMinY = Math.min(treeMinY, lead.y - lead.h / 2);
    treeMaxY = Math.max(treeMaxY, lead.y + lead.h / 2);
    deepestRightEdge = Math.max(deepestRightEdge, lead.x + lead.w);
  });
  if (!Number.isFinite(treeMinY) || !Number.isFinite(treeMaxY)) {
    treeMinY = VIEWER_TUNING.layout.topPad;
    treeMaxY = treeMinY + 380;
  }
  const depthOffset = Math.max(56, VIEWER_TUNING.layout.columnGap * 0.45);
  _linearPanelAnchorCanvasX = deepestRightEdge + depthOffset;
  _linearPanelAnchorCanvasY = Math.max(VIEWER_TUNING.layout.topPad, treeMinY - 12);
  _linearPanelCanvasHeight = Math.max(220, treeMaxY - treeMinY + 24);
  _linearPanelLayoutDirty = false;
  return true;
}

function webglSurfaceSupported(): boolean {
  return WEBGL_RENDERER_REQUESTED && !webglFallbackReason && (viewState.surfaceViewMode === "tree" || currentSurfaceIsScatterMode());
}

function isWebGLRendererActive(): boolean {
  return webglRendererActive && webglSurfaceSupported();
}

function cssColorOf(element: Element, property: "fill" | "stroke", fallback: string): string {
  const value = getComputedStyle(element).getPropertyValue(property).trim();
  return value && value !== "none" && value !== "transparent" ? value : fallback;
}

/** Points along a path made only of absolute M/L/H/V/C/Q commands; null for anything else. */
function sampledPathData(d: string): Array<{ x: number; y: number }> | null {
  const tokens = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g);
  if (!tokens || tokens[0] !== "M") return null;
  const points: Array<{ x: number; y: number }> = [];
  let i = 0, command = "", x = 0, y = 0;
  const next = (): number => Number(tokens[i++]);
  const curve = (px: number[], py: number[]): void => {
    let polygon = 0;
    for (let k = 1; k < px.length; k++) polygon += Math.hypot(px[k]! - px[k - 1]!, py[k]! - py[k - 1]!);
    const steps = Math.max(1, Math.min(31, Math.ceil(polygon / 24)));
    for (let step = 1; step <= steps; step++) {
      const t = step / steps, u = 1 - t;
      if (px.length === 4) {
        points.push({ x: u * u * u * px[0]! + 3 * u * u * t * px[1]! + 3 * u * t * t * px[2]! + t * t * t * px[3]!,
          y: u * u * u * py[0]! + 3 * u * u * t * py[1]! + 3 * u * t * t * py[2]! + t * t * t * py[3]! });
      } else {
        points.push({ x: u * u * px[0]! + 2 * u * t * px[1]! + t * t * px[2]!, y: u * u * py[0]! + 2 * u * t * py[1]! + t * t * py[2]! });
      }
    }
  };
  while (i < tokens.length) {
    if (/[a-zA-Z]/.test(tokens[i]!)) command = tokens[i++]!;
    if (command === "M" || command === "L") {
      if (command === "M" && points.length > 0) return null;
      x = next(); y = next(); points.push({ x, y });
      if (command === "M") command = "L";
    } else if (command === "H") { x = next(); points.push({ x, y }); }
    else if (command === "V") { y = next(); points.push({ x, y }); }
    else if (command === "C") {
      const x1 = next(), y1 = next(), x2 = next(), y2 = next(), x3 = next(), y3 = next();
      curve([x, x1, x2, x3], [y, y1, y2, y3]); x = x3; y = y3;
    } else if (command === "Q") {
      const x1 = next(), y1 = next(), x2 = next(), y2 = next();
      curve([x, x1, x2], [y, y1, y2]); x = x2; y = y2;
    } else return null;
    if (!Number.isFinite(x + y)) return null;
  }
  return points.length >= 2 ? points : null;
}

function sampledSvgPoints(element: SVGGeometryElement): Array<{ x: number; y: number }> {
  if (element instanceof SVGLineElement) {
    return [
      { x: element.x1.baseVal.value, y: element.y1.baseVal.value },
      { x: element.x2.baseVal.value, y: element.y2.baseVal.value },
    ];
  }
  // Edge paths are generated here from absolute M/L/H/V/C/Q commands. Sampling them from
  // the numbers avoids asking the browser for each point, which made a scope of a few
  // hundred edges cost hundreds of milliseconds per draw.
  const parsed = element instanceof SVGPathElement ? sampledPathData(element.getAttribute("d") || "") : null;
  if (parsed) return parsed;
  try {
    const length = element.getTotalLength();
    if (!Number.isFinite(length) || length <= 0) return [];
    const count = Math.max(2, Math.min(32, Math.ceil(length / 24)));
    return Array.from({ length: count }, (_unused, index) => {
      const point = element.getPointAtLength((length * index) / (count - 1));
      return { x: point.x, y: point.y };
    });
  } catch {
    return [];
  }
}

function svgShapeBox(shape: SVGGraphicsElement): { x: number; y: number; width: number; height: number } | null {
  const numberAttr = (name: string): number => Number.parseFloat(shape.getAttribute(name) || "NaN");
  if (shape instanceof SVGRectElement) {
    const x = numberAttr("x"); const y = numberAttr("y"); const width = numberAttr("width"); const height = numberAttr("height");
    return Number.isFinite(x + y + width + height) ? { x, y, width, height } : null;
  }
  if (shape instanceof SVGCircleElement) {
    const cx = numberAttr("cx"); const cy = numberAttr("cy"); const r = numberAttr("r");
    return Number.isFinite(cx + cy + r) ? { x: cx - r, y: cy - r, width: r * 2, height: r * 2 } : null;
  }
  try {
    const box = shape.getBBox();
    return Number.isFinite(box.x + box.y + box.width + box.height) ? box : null;
  } catch {
    return null;
  }
}

/** Converts the existing canonical SVG scene into a read-only GPU projection. */
function buildWebGLRenderSnapshot(layout: LayoutResult): RenderSnapshot {
  if (canvas.dataset.directPaint === "1" && directSnapshot) return directSnapshot;
  if (!incrementalProjection) {
    snapshotNodeCache = new WeakMap();
    snapshotEdgeCache = new WeakMap();
  }
  const paintScene = captureSvgPaintScene(canvas, undefined, incrementalProjection);
  const labelsById = new Map<string, string[]>();
  const labelElementsById = new Map<string, SVGTextElement>();
  canvas.querySelectorAll<SVGTextElement>("text.label-root[data-node-id], text.label-node[data-node-id]").forEach((label) => {
    const id = label.getAttribute("data-node-id");
    if (!id) return;
    const lines = Array.from(label.querySelectorAll("tspan")).map((line) => line.textContent || "").filter(Boolean);
    labelsById.set(id, lines.length > 0 ? lines : [(label.textContent || "").trim()]);
    labelElementsById.set(id, label);
  });
  const nodes: RenderNode[] = [];
  const shapeById = new Map<string, SVGGraphicsElement>();
  canvas.querySelectorAll<SVGGraphicsElement>("[data-node-id].node-hit, circle.scatter-node-circle[data-node-id]").forEach((element) => {
    const id = element.getAttribute("data-node-id");
    if (!id || shapeById.has(id)) return;
    shapeById.set(id, element);
  });
  const visualById = new Map<string, SVGGraphicsElement>();
  canvas.querySelectorAll<SVGGraphicsElement>("[data-node-id].node-shape, [data-node-id].folder-box, [data-node-id].root-box").forEach((element) => {
    const id = element.getAttribute("data-node-id");
    if (id && !visualById.has(id)) visualById.set(id, element);
  });
  const theme = directTheme();
  shapeById.forEach((shape, id) => {
    const labelElement = labelElementsById.get(id);
    const cacheKey = shape.outerHTML + (labelElement?.outerHTML || "") + filterScene.nodeOpacity(id) + (scriptPaint.node(id).color || "");
    const previous = snapshotNodeCache.get(shape);
    if (previous?.key === cacheKey) { nodes.push(previous.value); return; }
    const box = svgShapeBox(shape);
    if (!box) return;
    const visibleNode = map?.state.nodes[id];
    if (!visibleNode || !Number.isFinite(box.x + box.y + box.width + box.height)) return;
    const visual = visualById.get(id) || shape;
    const lines = labelsById.get(id) || [uiLabel(visibleNode) || "(empty)"];
    const labelFontSize = labelElement ? Number.parseFloat(getComputedStyle(labelElement).fontSize) : Number.NaN;
    const style = readNodeStyleAttrs(visibleNode.attributes || {}, visibleNode.certainty);
    const value: RenderNode = {
      id,
      opacity: filterScene.nodeOpacity(id),
      x: box.x,
      y: box.y,
      width: Math.max(1, box.width),
      height: Math.max(1, box.height),
      label: lines.join(" "),
      labelLines: lines,
      fontSize: Number.isFinite(labelFontSize) ? labelFontSize : (id === map?.state.rootId ? 30 : 18),
      textColor: style.color || (labelElement ? cssColorOf(labelElement, "fill", theme.ink) : theme.ink),
      shape: shape instanceof SVGCircleElement ? "circle" : "rect",
      // The existing SVG shape is a rendering detail (and can inherit CSS
      // effects). Prefer its canonical node style, then its resolved color.
      fill: scriptPaint.node(id).color || style.bg || cssColorOf(visual, "fill", theme.node),
      stroke: style.border || cssColorOf(visual, "stroke", theme.nodeLine),
    };
    nodes.push(value);
    snapshotNodeCache.set(shape, { key: cacheKey, value });
  });
  const parseEdges = (selector: string, kind: "edge" | "graph-link"): RenderEdge[] => Array.from(canvas.querySelectorAll<SVGGeometryElement>(selector))
    .map((element, index) => {
      const sourceNodeId = element.getAttribute("data-source-node-id") || element.getAttribute("data-parent-node-id") || "";
      const targetNodeId = element.getAttribute("data-target-node-id") || element.getAttribute("data-child-node-id") || "";
      const id = element.getAttribute("data-edge-id") || element.getAttribute("data-link-id") || `${kind}-${index}`;
      const key = `${id}:${element.outerHTML}`;
      const previous = snapshotEdgeCache.get(element);
      if (previous?.key === key) return previous.value;
      const value: RenderEdge = {
        id,
        sourceNodeId,
        targetNodeId,
        points: sampledSvgPoints(element),
        color: cssColorOf(element, "stroke", theme.line),
        width: Math.max(1, Number.parseFloat(getComputedStyle(element).strokeWidth) || 2),
        kind,
        direction: element.getAttribute("marker-end") ? "forward" as const : "none" as const,
      };
      snapshotEdgeCache.set(element, { key, value });
      return value;
    })
    .filter((edge) => edge.points.length >= 2);
  const groups: RenderGroupBoundary[] = currentSurfaceIsScatterMode()
    ? (layout.groups || [])
      .filter((group) => Number.isFinite(group.x + group.y + group.w + group.h) && group.w > 0 && group.h > 0)
      .map((group) => ({
        id: group.id,
        memberIds: [...group.memberIds],
        x: group.x,
        y: group.y,
        width: group.w,
        height: group.h,
      }))
    : [];
  return {
    revision: `${map?.savedAt || "unsaved"}:${viewState.surfaceViewMode}:${currentScopeRootId()}`,
    paintScene,
    nodes,
    edges: parseEdges("path.edge[data-source-node-id][data-target-node-id], line.scatter-guide[data-parent-node-id][data-child-node-id]", "edge"),
    graphLinks: parseEdges("path.graph-link[data-source-node-id][data-target-node-id], line.graph-link[data-source-node-id][data-target-node-id]", "graph-link"),
    groups,
    bounds: { minX: contentMinX, minY: contentMinY, maxX: contentMinX + contentWidth, maxY: contentMinY + contentHeight },
  };
}

function syncWebGLInteraction(): void {
  if (!webglProjection || !isWebGLRendererActive()) return;
  const drag = viewState.dragState?.mode === "structure" && viewState.dragState.dragged ? viewState.dragState : null;
  const proposal = drag?.proposal;
  const line = proposal?.kind === "reorder" ? getReorderLineBounds(proposal.parentId, proposal.index, drag!.sourceNodeId) : null;
  webglProjection.setInteractionState({
    selectedNodeIds: Array.from(viewState.selectedNodeIds),
    primarySelectedNodeId: viewState.selectedNodeId || null,
    selectedGraphLinkId,
    hoveredNodeId: webglHoveredNodeId,
    editingNodeId: inlineEditor?.nodeId || null,
    gestureActive: Boolean(viewState.panState || viewState.pinchState || viewState.dragState),
    dragSourceNodeIds: drag?.sourceRootIds || [],
    dropTargetNodeId: dropReceiverId(),
    reorderLine: line && proposal?.kind === "reorder" ? { ...line, y: proposal.lineY } : null,
    theme: directTheme(),
  });
  syncWebGLGraphLinkControls();
}

function webglClientToWorld(clientX: number, clientY: number): { x: number; y: number } | null {
  if (!webglCanvas) {
    return null;
  }
  const rect = webglCanvas.getBoundingClientRect();
  return screenToWorld(
    { x: clientX - rect.left, y: clientY - rect.top },
    { x: viewState.cameraX, y: viewState.cameraY, zoom: viewState.zoom },
  );
}

function removeWebGLGraphLinkControls(): void {
  webglGraphLinkControls?.remove();
  webglGraphLinkControls = null;
}

function positionWebGLGraphLinkControl(element: HTMLElement, point: { x: number; y: number }): void {
  const screen = worldToScreen(point, {
    x: viewState.cameraX,
    y: viewState.cameraY,
    zoom: viewState.zoom,
  });
  element.style.left = `${screen.x}px`;
  element.style.top = `${screen.y}px`;
}

function createWebGLGraphLinkEndpointControls(
  controls: HTMLElement,
  linkId: string,
  endpoint: LinkEndpointKind,
  node: RenderNode,
  endpointPoint: { x: number; y: number },
): void {
  const rect = { x: node.x, y: node.y, w: node.width, h: node.height };
  const portPoints: Record<EdgeAnchorSide, { x: number; y: number }> = {
    left: { x: rect.x, y: rect.y + rect.h / 2 },
    right: { x: rect.x + rect.w, y: rect.y + rect.h / 2 },
    top: { x: rect.x + rect.w / 2, y: rect.y },
    bottom: { x: rect.x + rect.w / 2, y: rect.y + rect.h },
  };
  const activeSide = inferBoundarySide(rect, endpointPoint);
  (Object.keys(portPoints) as EdgeAnchorSide[]).forEach((side) => {
    const dot = document.createElement("button");
    dot.type = "button";
    dot.className = `link-port-dot webgl-link-port-dot${side === activeSide ? " is-active" : ""}`;
    dot.dataset.linkId = linkId;
    dot.dataset.linkPortChoice = endpoint;
    dot.dataset.linkPortSide = side;
    dot.setAttribute("aria-label", `${endpoint} port ${side}`);
    positionWebGLGraphLinkControl(dot, portPoints[side]);
    dot.addEventListener("pointerdown", (event: PointerEvent) => {
      if (event.button !== 0 || !map) return;
      event.preventDefault();
      event.stopPropagation();
      if (setGraphLinkEndpointPort(linkId, endpoint, side)) {
        touchDocument();
        setStatus(`Link ${endpoint} port: ${side}.`);
      }
      focusBoard(board);
    });
    controls.appendChild(dot);
  });

  const handle = document.createElement("button");
  handle.type = "button";
  handle.className = `link-port-handle webgl-link-port-handle link-port-handle-${endpoint}`;
  handle.dataset.linkId = linkId;
  handle.dataset.linkPortHandle = endpoint;
  handle.setAttribute("aria-label", `Move GraphLink ${endpoint} endpoint`);
  positionWebGLGraphLinkControl(handle, endpointPoint);
  handle.addEventListener("pointerdown", (event: PointerEvent) => {
    startWebGLGraphLinkDrag(event, linkId, endpoint, handle);
  });
  handle.addEventListener("pointermove", (event: PointerEvent) => {
    if (!webglGraphLinkDragState || webglGraphLinkDragState.handle !== handle || event.pointerId !== webglGraphLinkDragState.pointerId) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    updateWebGLGraphLinkDragPreview(event);
  });
  handle.addEventListener("pointerup", (event: PointerEvent) => {
    if (!webglGraphLinkDragState || webglGraphLinkDragState.handle !== handle || event.pointerId !== webglGraphLinkDragState.pointerId) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    finishWebGLGraphLinkDrag(event);
  });
  handle.addEventListener("pointercancel", (event: PointerEvent) => {
    if (!webglGraphLinkDragState || webglGraphLinkDragState.handle !== handle || event.pointerId !== webglGraphLinkDragState.pointerId) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    finishWebGLGraphLinkDrag(event);
  });
  controls.appendChild(handle);
}

function syncWebGLGraphLinkControls(): void {
  if (!webglProjection || !isWebGLRendererActive() || !webglLastSnapshot || !selectedGraphLinkId || !lineSelection.portControls(selectedGraphLinkId)) {
    removeWebGLGraphLinkControls();
    return;
  }
  const link = webglLastSnapshot.graphLinks.find((edge) => edge.id === selectedGraphLinkId);
  const sourceNode = link ? webglLastSnapshot.nodes.find((node) => node.id === link.sourceNodeId) : null;
  const targetNode = link ? webglLastSnapshot.nodes.find((node) => node.id === link.targetNodeId) : null;
  if (!link || link.points.length < 2 || !sourceNode || !targetNode) {
    removeWebGLGraphLinkControls();
    return;
  }

  removeWebGLGraphLinkControls();
  const controls = document.createElement("div");
  controls.className = "link-port-controls webgl-link-port-controls";
  controls.dataset.linkId = link.id;
  createWebGLGraphLinkEndpointControls(controls, link.id, "source", sourceNode, link.points[0]!);
  createWebGLGraphLinkEndpointControls(controls, link.id, "target", targetNode, link.points[link.points.length - 1]!);
  board.appendChild(controls);
  webglGraphLinkControls = controls;
}

function startWebGLGraphLinkDrag(
  event: PointerEvent,
  linkId: string,
  endpoint: LinkEndpointKind,
  handle: HTMLButtonElement,
): void {
  if (!isWebGLRendererActive() || event.button !== 0) return;
  event.preventDefault();
  event.stopPropagation();
  selectedGraphLinkId = linkId;
  viewState.selectedLinkId = linkId;
  webglGraphLinkDragState = {
    pointerId: event.pointerId,
    linkId,
    endpoint,
    handle,
    startX: event.clientX,
    startY: event.clientY,
    dragged: false,
  };
  try {
    handle.setPointerCapture(event.pointerId);
  } catch {
    // The browser may reject capture for a synthetic or already-ended pointer.
  }
  focusBoard(board);
}

function updateWebGLGraphLinkDragPreview(event: PointerEvent): void {
  const drag = webglGraphLinkDragState;
  if (!drag || event.pointerId !== drag.pointerId) return;
  const distance = Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY);
  if (!drag.dragged && distance < VIEWER_TUNING.drag.reparentThreshold) return;
  drag.dragged = true;
  const point = webglClientToWorld(event.clientX, event.clientY);
  if (point) {
    positionWebGLGraphLinkControl(drag.handle, point);
  }
}

function finishWebGLGraphLinkDrag(event: PointerEvent): void {
  const drag = webglGraphLinkDragState;
  if (!drag || event.pointerId !== drag.pointerId) return;
  updateWebGLGraphLinkDragPreview(event);
  webglGraphLinkDragState = null;
  try {
    drag.handle.releasePointerCapture(event.pointerId);
  } catch {
    // The pointer may already have been released by the browser.
  }

  const shouldCommit = event.type !== "pointercancel" && drag.dragged;
  if (!shouldCommit) {
    syncWebGLGraphLinkControls();
    focusBoard(board);
    return;
  }

  const point = webglClientToWorld(event.clientX, event.clientY);
  const hit = point ? webglProjection?.hitTest(event.clientX, event.clientY) : null;
  const targetNode = hit?.kind === "node"
    ? webglLastSnapshot?.nodes.find((node) => node.id === hit.nodeId)
    : null;
  if (!point || !targetNode) {
    setStatus("No valid GraphLink endpoint.", true);
    syncWebGLGraphLinkControls();
    focusBoard(board);
    return;
  }

  const side = nearestEdgePortSideForGraphLinkEdit(
    { x: targetNode.x, y: targetNode.y, w: targetNode.width, h: targetNode.height },
    point,
  );
  if (!setGraphLinkEndpointPort(drag.linkId, drag.endpoint, side, true, targetNode.id)) {
    syncWebGLGraphLinkControls();
    focusBoard(board);
    return;
  }
  // The command has now been accepted. Re-render only after the WebGL-only
  // drag preview has ended, matching the existing SVG commit boundary.
  touchDocument();
  setStatus(`Link ${drag.endpoint} endpoint updated.`);
  focusBoard(board);
}

function updateWebGLNodeDragPreview(event: PointerEvent): void {
  const drag = viewState.dragState;
  if (!webglProjection || !webglDragBaseSnapshot || !drag || drag.pointerId !== event.pointerId || drag.mode !== "scatter") {
    return;
  }
  const distance = Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY);
  if (!drag.dragged && distance < VIEWER_TUNING.drag.reparentThreshold) {
    return;
  }
  if (!drag.dragged) {
    commitDispersePositions(); pushUndoSnapshot(); disperseForce.beginDrag(drag.sourceNodeId, drag.sourceRootIds);
  }
  drag.dragged = true;
  const startWorld = drag.startWorld, currentWorld = webglClientToWorld(event.clientX, event.clientY);
  if (!startWorld || !currentWorld) return;
  disperseForce.moveDrag(currentWorld.x - startWorld.x, currentWorld.y - startWorld.y);
  disperseForceDirty = true;
  const snapshot = disperseForce.snapshot();
  if (!snapshot || !presentDispersePositionFrame(snapshot)) render(true);
  startScatterAnimation();

}

function ensureCanvasTiles(): CanvasSceneTiles | null {
  if (!paintCanvas) return null;
  if (!canvasTiles) canvasTiles = new CanvasSceneTiles(paintCanvas);
  return canvasTiles;
}

function hideCanvasPaint(): void {
  if (paintCanvas) paintCanvas.hidden = true;
}

function showCanvasPaint(): void {
  const scene = directSnapshot?.paintScene;
  const tiles = ensureCanvasTiles();
  if (!paintCanvas || !scene || !tiles) return;
  paintCanvas.hidden = false;
  tiles.resize();
  tiles.setScene(scene);
  tiles.setChrome(canvasChrome());
  tiles.setCamera({ x: viewState.cameraX, y: viewState.cameraY, zoom: viewState.zoom });
}

function canvasChrome() {
  const drag = viewState.dragState;
  const nodes = directSnapshot?.nodes || [];
  return {
    nodes: nodes.map((node) => ({ id: node.id, x: node.x, y: node.y, width: node.width, height: node.height, opacity: node.opacity })),
    selectedIds: [...viewState.selectedNodeIds],
    primaryId: viewState.selectedNodeId || "",
    draggedIds: drag?.dragged ? [drag.sourceNodeId] : [],
    dropTargetId: dropReceiverId() ?? "",
    selectionInPaint: Boolean(directSnapshot?.selectionInPaint),
    reorderLine: directReorderLine(),
    theme: directTheme(),
  };
}

function directReorderLine(): { x1: number; x2: number; y: number } | null {
  const drag = viewState.dragState;
  const proposal = drag?.mode === "structure" && drag.dragged ? drag.proposal : null;
  if (proposal?.kind !== "reorder") return null;
  const bounds = getReorderLineBounds(proposal.parentId, proposal.index, drag!.sourceNodeId);
  return bounds ? { x1: bounds.x1, x2: bounds.x2, y: proposal.lineY } : null;
}

function refreshCanvasCamera(): void {
  if (!paintCanvas || paintCanvas.hidden || canvas.dataset.directPaint !== "1") return;
  canvasTiles?.setCamera({ x: viewState.cameraX, y: viewState.cameraY, zoom: viewState.zoom });
}

function directClientToWorld(clientX: number, clientY: number): { x: number; y: number } | null {
  const rect = board.getBoundingClientRect();
  return {
    x: (clientX - rect.left - board.clientLeft - viewState.cameraX) / viewState.zoom,
    y: (clientY - rect.top - board.clientTop - viewState.cameraY) / viewState.zoom,
  };
}

/** What a painter put under the pointer that can be pressed: the field-form mark, a field, or a part. Tree only. */
function paintedHitAt(event: { clientX: number; clientY: number }): PaintedHit | null {
  if (viewState.surfaceViewMode !== "tree" || !directRequest) return null;
  const world = directClientToWorld(event.clientX, event.clientY);
  return world && hitTestPainted(world, directToggles, directFields.filter((field) => !field.unpainted), directParts);
}

/** The node a painted hit is about: that of the row, or the one whose box was hit. */
function paintedHitNodeId(hit: PaintedHit | null): string | null {
  if (!hit) return null;
  if (hit.kind !== "part") return hit.nodeId;
  return "nodeId" in hit.part.act ? hit.part.act.nodeId : hit.part.owner;
}

function directPointerHit(event: { clientX: number; clientY: number }, target: Element | null): { nodeId?: string; linkId?: string; collapseId?: string } | null {
  // Geometry only. Authoring keeps its own left-button check. NETWORK selects a runtime card on the middle button.
  if (canvas.dataset.directPaint !== "1" || !directRequest) return null;
  if (target?.getAttribute("data-node-id") || target?.getAttribute("data-link-id") || target?.getAttribute("data-collapse-node-id")
    || target?.getAttribute("data-link-port-handle") || target?.getAttribute("data-link-port-choice")) return null;
  const world = directClientToWorld(event.clientX, event.clientY);
  if (!world) return null;
  const hit = hitTestDirect(directRequest.nodes, directRequest.edges, directCollapseHits, world, 8 / Math.max(0.1, viewState.zoom), directRowHits);
  if (!hit) return null;
  if (hit.kind === "collapse") return { collapseId: hit.nodeId };
  if ("edgeId" in hit) return { linkId: hit.edgeId };
  return { nodeId: hit.nodeId };
}

function activateWebGLProjection(): void {
  if (!webglCanvas || !webglSurfaceSupported()) return;
  const metricStartedAt = performance.now();
  const restoreViewport = retainedSvgScene.suspendViewport();
  try {
    // Measure/capture the appearance in the same task that presents WebGL.
    // Do not show an intermediate SVG frame between renderer updates.
    canvas.removeAttribute("hidden");
    applyCanvasViewportTransform();
    // A hidden canvas reports a 0×0 box; expose it before allocating the
    // drawing buffer so DPR sizing is based on the real viewport.
    webglCanvas.hidden = false;
    if (!webglProjection) {
      webglProjection = new WebGLRenderingProjection(webglCanvas, {
        onUnavailable: (reason) => {
          cancelStructureNodeDrag();
          webglFallbackReason = reason;
          webglRendererActive = false;
          webglCanvas.hidden = true;
          canvas.removeAttribute("hidden");
          applyCanvasViewportTransform();
          showCanvasPaint();
          syncInlineEditorPosition();
          setStatus(`WebGL unavailable: ${reason} Canvas fallback is active.`, true);
        },
        onRestored: () => {
          // Context loss temporarily displays the canonical SVG. The projection
          // retains its derived snapshot/camera/interaction state, so resume it
          // without rebuilding the map or changing canonical UI selection.
          webglFallbackReason = null;
          const renderableSurface = viewState.surfaceViewMode === "tree" || currentSurfaceIsScatterMode();
          if (!WEBGL_RENDERER_REQUESTED || !renderableSurface) return;
          webglRendererActive = true;
          webglCanvas.hidden = false;
          hideCanvasPaint();
          canvas.setAttribute("hidden", "");
          syncLinearPanelPosition();
          webglProjection?.resize();
          webglProjection?.setCamera({ x: viewState.cameraX, y: viewState.cameraY, zoom: viewState.zoom });
          syncWebGLInteraction();
          syncInlineEditorPosition();
          setStatus("WebGL context restored.");
        },
      });
      if (!webglProjection.mount()) return;
    }
    webglProjection.resize();
    if (!lastLayout) return;
    try {
      webglLastSnapshot = canvas.dataset.directPaint === "1" && directSnapshot
        ? directSnapshot
        : buildWebGLRenderSnapshot(lastLayout);
      webglProjection.setCamera({ x: viewState.cameraX, y: viewState.cameraY, zoom: viewState.zoom });
      webglProjection.setSnapshot(webglLastSnapshot);
      webglPaintedSelection = new Set(viewState.selectedNodeIds);
      webglPaintedPrimary = viewState.selectedNodeId;
      webglPaintedLink = selectedGraphLinkId;
    } catch (error) {
      webglFallbackReason = error instanceof Error ? error.message : String(error);
      deactivateWebGLProjection();
      if (canvas.dataset.directPaint === "1") showCanvasPaint();
      applyZoom();
      setStatus(`WebGL appearance unavailable: ${webglFallbackReason}`, true);
      return;
    }
    if (WEBGL_DEBUG_REQUESTED) {
      webglCanvas.dataset.camera = JSON.stringify({ x: viewState.cameraX, y: viewState.cameraY, zoom: viewState.zoom });
      webglCanvas.dataset.snapshot = JSON.stringify({ nodes: webglLastSnapshot.nodes.length, edges: webglLastSnapshot.edges.length, graphLinks: webglLastSnapshot.graphLinks.length, groups: webglLastSnapshot.groups.length });
    }
    webglRendererActive = true;
    canvas.setAttribute("hidden", "");
    hideCanvasPaint();
    webglCanvas.dataset.renderer = "retained-vector-tiles";
    webglCanvas.dataset.zoom = String(viewState.zoom);
    syncLinearPanelPosition();
    syncWebGLInteraction();
    syncInlineEditorPosition();
    // A nested render may have replaced the scene after the copy above.
    if (canvas.dataset.directPaint === "1" && directSnapshot && webglLastSnapshot !== directSnapshot) {
      webglLastSnapshot = directSnapshot;
      webglProjection.setSnapshot(webglLastSnapshot);
    }
    const presentedGeneration = directSceneGeneration;
    webglProjection.present();
    if (canvas.dataset.directPaint === "1" && (directSceneGeneration !== presentedGeneration || directSnapshot !== webglLastSnapshot)) {
      webglNeedsPresent = true;
    } else {
      presentedSceneGeneration = presentedGeneration;
      webglNeedsPresent = false;
    }
    (globalThis as any).__m3eWebGLProjection = {
      getDebugState: () => webglProjection?.getDebugState(),
      getSnapshot: () => webglLastSnapshot,
      forceFallback: () => {
        webglProjection?.destroy();
        webglProjection = null;
        webglFallbackReason = "Forced fallback";
        render();
      },
    };
  } finally {
    restoreViewport();
    renderUpdateMetrics.record("projection", performance.now() - metricStartedAt);
  }
}

/** Publish the scene already on screen. The first activation stays on the animation frame so fit can settle. */
function publishActiveWebGLScene(): boolean {
  if (!webglRendererActive || !webglProjection || !directSnapshot || !webglSurfaceSupported()) return false;
  try {
    webglLastSnapshot = directSnapshot;
    webglProjection.setCamera({ x: viewState.cameraX, y: viewState.cameraY, zoom: viewState.zoom });
    webglProjection.setSnapshot(webglLastSnapshot);
    syncWebGLInteraction(); // An edit selects without a selection refresh, and a refresh gives way to a queued render.
    webglProjection.present();
    presentedSceneGeneration = directSceneGeneration;
    webglNeedsPresent = false;
    return true;
  } catch (error) {
    webglFallbackReason = error instanceof Error ? error.message : String(error);
    deactivateWebGLProjection();
    if (canvas.dataset.directPaint === "1") showCanvasPaint();
    return false;
  }
}

function scheduleWebGLProjectionActivation(): void {
  // Coalesce onto the pending presentation. A scene that arrives while that
  // frame is waiting must still be presented; dropping it leaves source text
  // on the GPU after MathJax has already rebuilt the read scene.
  webglNeedsPresent = true;
  if (webglActivationFrame !== null) return;
  // Keep SVG visible until same-turn camera fitting has settled. This prevents
  // the first WebGL frame from locking in the pre-fit 100% camera.
  webglActivationFrame = requestAnimationFrame(() => {
    webglActivationFrame = null;
    if (!webglSurfaceSupported()) return;
    webglNeedsPresent = false;
    activateWebGLProjection();
    if (webglSurfaceSupported() && lastLayout && (webglNeedsPresent || presentedSceneGeneration !== directSceneGeneration)) {
      scheduleWebGLProjectionActivation();
    }
  });
}

function deactivateWebGLProjection(): void {
  if (webglActivationFrame !== null) {
    cancelAnimationFrame(webglActivationFrame);
    webglActivationFrame = null;
  }
  retainedSvgScene.refreshViewport(currentSvgViewport());
  webglRendererActive = false;
  webglGraphLinkDragState = null;
  removeWebGLGraphLinkControls();
  if (webglCanvas) webglCanvas.hidden = true;
  canvas.removeAttribute("hidden");
  syncInlineEditorPosition();
}

function applyCanvasViewportTransform(): void {
  const widthValue = `${contentWidth}px`;
  if (_appliedCanvasWidth !== widthValue) {
    canvas.style.width = widthValue;
    _appliedCanvasWidth = widthValue;
  }
  const heightValue = `${contentHeight}px`;
  if (_appliedCanvasHeight !== heightValue) {
    canvas.style.height = heightValue;
    _appliedCanvasHeight = heightValue;
  }
  // SVG viewBox offsets its local viewport; compensate so world coordinates
  // still map to camera + world*zoom, identically to WebGL and HTML overlays.
  const transformValue = `translate(${viewState.cameraX + contentMinX * viewState.zoom}px, ${viewState.cameraY + contentMinY * viewState.zoom}px) scale(${viewState.zoom})`;
  if (_appliedCanvasTransform !== transformValue) {
    canvas.style.transform = transformValue;
    _appliedCanvasTransform = transformValue;
  }
  retainedSvgScene.refreshViewport(currentSvgViewport());
}

function syncViewportDependents(): void {
  refreshBoardViewportRect();
  retainedSvgScene.refreshViewport(currentSvgViewport());
  syncInlineEditorPosition();
  fieldEditorInstance?.reposition();
  syncInlineEdgeLabelEditorPosition();
  syncLinearPanelPosition();
  syncTemplateCompletionPlacement();
  syncNodeResizeHandle();
  window.dispatchEvent(new CustomEvent("m3e:viewport-changed"));
}

function applyLinearPanelViewportTransform(): void {
  if (!linearPanelEl || linearPanelEl.hidden || _linearPanelLayoutDirty) {
    return;
  }
  if (LOCAL_FS_VIEW_MODE || viewState.surfaceViewMode !== "tree" || !map || !lastLayout || visibleOrder.length === 0) {
    return;
  }

  const panelLeft = viewState.cameraX + _linearPanelAnchorCanvasX * viewState.zoom;
  const panelTop = viewState.cameraY + _linearPanelAnchorCanvasY * viewState.zoom;
  linearPanelEl.style.left = `${Math.round(panelLeft)}px`;
  linearPanelEl.style.top = `${Math.round(panelTop)}px`;
  linearPanelEl.style.transform = `scale(${viewState.zoom})`;
}

function applyZoom(options: ViewportApplyOptions = {}): void {
  const metricStartedAt = performance.now();
  try {
    agentActivity.setViewport(viewState.cameraX, viewState.cameraY, viewState.zoom);
    syncDetailsIndicatorZoom();
    syncAgentLodBand();
    syncNodeResizeHandle();
    if (isWebGLRendererActive()) {
      webglProjection?.setCamera({ x: viewState.cameraX, y: viewState.cameraY, zoom: viewState.zoom });
      if (webglCanvas && webglCanvas.dataset.zoom !== String(viewState.zoom)) webglCanvas.dataset.zoom = String(viewState.zoom);
      applyLinearPanelViewportTransform();
      syncInlineEditorPosition();
      fieldEditorInstance?.reposition();
      syncWebGLGraphLinkControls();
      if (WEBGL_DEBUG_REQUESTED && webglCanvas) {
        webglCanvas.dataset.camera = JSON.stringify({ x: viewState.cameraX, y: viewState.cameraY, zoom: viewState.zoom });
      }
      if (options.syncDependents !== false) {
        // Keep retained SVG geometry aligned for measurement and fallback without
        // rebuilding the scene merely to finish a camera move.
        applyCanvasViewportTransform();
        refreshBoardViewportRect();
        window.dispatchEvent(new CustomEvent("m3e:viewport-changed"));
      }
      return;
    }
    // Continuous pan/zoom only writes affine transforms; layout-dependent sync trails the gesture.
    applyCanvasViewportTransform();
    refreshCanvasCamera();
    if (options.syncDependents === false) {
      applyLinearPanelViewportTransform();
      return;
    }
    syncViewportDependents();
  } finally {
    // A camera write during this call must move the handle with the frame.
    // The frame is read live; the handle is only rewritten here.
    syncNodeResizeHandle();
    renderUpdateMetrics.record("applyZoom", performance.now() - metricStartedAt);
  }
}

function markViewportDependentSyncPending(): void {
  _viewportDependentSyncPending = true;
}

function scheduleViewportDependentSync(): void {
  markViewportDependentSyncPending();
  if (_viewportDependentSyncTimer !== null) {
    window.clearTimeout(_viewportDependentSyncTimer);
  }
  _viewportDependentSyncTimer = window.setTimeout(() => {
    _viewportDependentSyncTimer = null;
    flushViewportDependentSync();
  }, 120);
}

function flushViewportDependentSync(): void {
  if (_viewportDependentSyncTimer !== null) {
    window.clearTimeout(_viewportDependentSyncTimer);
    _viewportDependentSyncTimer = null;
  }
  if (!_viewportDependentSyncPending) {
    return;
  }
  _viewportDependentSyncPending = false;
  applyCanvasViewportTransform();
  syncViewportDependents();
}

function currentCameraTarget(): CameraTarget {
  return {
    cameraX: viewState.cameraX,
    cameraY: viewState.cameraY,
    zoom: viewState.zoom,
  };
}

function cancelCameraMotion(): void {
  delete board.dataset.cameraMoving;
  if (!cameraMotion) {
    return;
  }
  if (cameraMotion.raf !== null) {
    cancelAnimationFrame(cameraMotion.raf);
  }
  cameraMotion = null;
  webglProjection?.setCameraTarget(null);
}

function applyCameraTarget(target: CameraTarget): void {
  viewState.cameraX = target.cameraX;
  viewState.cameraY = target.cameraY;
  viewState.zoom = clampZoom(target.zoom);
  applyZoom();
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function lerp(from: number, to: number, t: number): number {
  return from + (to - from) * t;
}

function shouldSnapCamera(from: CameraTarget, to: CameraTarget, durationMs: number): boolean {
  if (durationMs <= 0) {
    return true;
  }
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
    return true;
  }
  return Math.abs(from.cameraX - to.cameraX) < 0.5 &&
    Math.abs(from.cameraY - to.cameraY) < 0.5 &&
    Math.abs(from.zoom - to.zoom) < 0.001;
}

function moveCameraTo(target: CameraTarget, options: CameraMoveOptions = {}): void {
  const clampedTarget = { ...target, zoom: clampZoom(target.zoom) };
  const durationMs = options.durationMs ?? CAMERA_MOTION_DURATION_MS;
  const animate = options.animate !== false;
  const from = currentCameraTarget();
  cancelCameraMotion();

  if (!animate || shouldSnapCamera(from, clampedTarget, durationMs)) {
    applyCameraTarget(clampedTarget);
    return;
  }

  cameraMotion = {
    raf: null,
    from,
    to: clampedTarget,
    startedAt: null,
    primed: false,
    durationMs,
  };
  retainedSvgScene.refreshViewport(currentSvgViewport());
  board.dataset.cameraMoving = "true";
  webglProjection?.setCameraTarget({ x: clampedTarget.cameraX, y: clampedTarget.cameraY, zoom: clampedTarget.zoom });

  const step = (now: number): void => {
    if (!cameraMotion) {
      return;
    }
    const motion = cameraMotion;
    // Start after the pending scene presentation, not while it is being built.
    // The first frame after a scope change also lays out and paints the new scene, and can
    // take a large part of the motion. The clock starts on the frame after it, so that
    // time is not counted as progress (it showed as a jump at the start of the zoom).
    if (!motion.primed) {
      motion.primed = true;
      motion.raf = requestAnimationFrame(step);
      return;
    }
    if (motion.startedAt === null) motion.startedAt = now;
    const rawT = Math.min(1, Math.max(0, (now - motion.startedAt) / motion.durationMs));
    const t = easeInOutCubic(rawT);
    viewState.cameraX = lerp(motion.from.cameraX, motion.to.cameraX, t);
    viewState.cameraY = lerp(motion.from.cameraY, motion.to.cameraY, t);
    viewState.zoom = lerp(motion.from.zoom, motion.to.zoom, t);
    applyZoom({ syncDependents: false });
    if (rawT >= 1) {
      webglProjection?.setCameraTarget(null);
      cameraMotion = null;
      applyCameraTarget(motion.to);
      delete board.dataset.cameraMoving;
      return;
    }
    motion.raf = requestAnimationFrame(step);
  };

  cameraMotion.raf = requestAnimationFrame(step);
}

function syncLinearPanelPosition(): void {
  if (!linearPanelEl) {
    return;
  }

  if (LOCAL_FS_VIEW_MODE || viewState.surfaceViewMode !== "tree") {
    linearPanelEl.hidden = true;
    return;
  }
  linearPanelEl.hidden = false;

  if (!map || !lastLayout || visibleOrder.length === 0) {
    linearPanelEl.style.removeProperty("left");
    linearPanelEl.style.removeProperty("top");
    linearPanelEl.style.removeProperty("width");
    linearPanelEl.style.removeProperty("height");
    linearPanelEl.style.removeProperty("transform");
    _linearPanelLayoutDirty = true;
    return;
  }

  if (!refreshLinearPanelCanvasLayout()) {
    return;
  }

  const panelCanvasWidth = linearPanelCanvasWidth;
  const panelCanvasHeight = _linearPanelCanvasHeight;
  const zoomScale = viewState.zoom;
  const panelWidth = panelCanvasWidth * zoomScale;
  const panelHeight = panelCanvasHeight * zoomScale;

  const panelLeft = viewState.cameraX + _linearPanelAnchorCanvasX * viewState.zoom;
  const panelTop = viewState.cameraY + _linearPanelAnchorCanvasY * viewState.zoom;

  linearPanelEl.style.left = `${Math.round(panelLeft)}px`;
  linearPanelEl.style.top = `${Math.round(panelTop)}px`;
  linearPanelEl.style.width = `${panelCanvasWidth}px`;
  linearPanelEl.style.height = `${panelCanvasHeight}px`;
  linearPanelEl.style.transform = `scale(${zoomScale})`;
}

function captureManualLinearPanelWidth(): void {
  if (!linearPanelEl || viewState.zoom <= 0) {
    return;
  }
  const renderedWidth = linearPanelEl.getBoundingClientRect().width;
  if (!Number.isFinite(renderedWidth) || renderedWidth <= 0) {
    return;
  }
  const canvasWidth = renderedWidth / viewState.zoom;
  linearPanelCanvasWidth = Math.max(LINEAR_PANEL_WIDTH_MIN, Math.min(LINEAR_PANEL_WIDTH_MAX, canvasWidth));
  if (map) {
    map.state.linearPanelWidth = linearPanelCanvasWidth;
    markSaveChanges({ $map: ["linearPanelWidth"] });
  }
}

function syncInlineEditorPosition(): void {
  if (!inlineEditor || !map) {
    return;
  }

  const nodeId = inlineEditor.nodeId;
  if (inlineEditor.preview) {
    inlineEditor.preview.setCamera({ x:viewState.cameraX,y:viewState.cameraY,zoom:viewState.zoom });
    if (!isWebGLRendererActive()) setEditedSvgNodeVisibility(nodeId,false);
    return;
  }
  // Placement belongs to the canonical label layout, not WebGL's hit box.
  // Both renderers use this same HTML editor and the same world camera.
  if (!lastLayout) {
    return;
  }
  const nodePos = lastLayout.pos[nodeId];
  if (!nodePos) {
    return;
  }

  const node = getNode(nodeId);
  const agentTitle = canvas.querySelector<SVGTextElement>(`[data-agent-node-id="${CSS.escape(nodeId)}"] [data-field="title"]`);
  if (readAgentNode(node) && agentTitle) {
    const rect = agentTitle.getBoundingClientRect();
    const boardRect = board.getBoundingClientRect();
    const style = getComputedStyle(agentTitle);
    const fontSize = parseFloat(style.fontSize) * viewState.zoom;
    Object.assign(inlineEditor.input.style, {
      left: `${rect.left - boardRect.left}px`, top: `${rect.top - boardRect.top}px`,
      width: `${Math.max(rect.width, 180 * viewState.zoom)}px`, minWidth: "0",
      minHeight: `${fontSize * 1.4}px`, fontSize: `${fontSize}px`, lineHeight: "1.4",
      fontWeight: style.fontWeight, color: style.fill, padding: "0", transform: "none", textAlign: "left",
    });
    setEditedSvgLabelVisibility(nodeId, false);
    return;
  }
  if (readAgentNode(node) && canvas.dataset.directPaint === "1") {
    const title = directSnapshot?.paintScene?.commands.find((command) =>
      command.nodeId === nodeId && command.kind === "text" && command.fontSize === 17);
    if (title) {
      const zoom = viewState.zoom;
      Object.assign(inlineEditor.input.style, {
        left: `${viewState.cameraX + title.bounds.x * zoom}px`,
        top: `${viewState.cameraY + title.bounds.y * zoom}px`,
        width: `${Math.max(title.bounds.width * zoom, 180 * zoom)}px`,
        minWidth: "0",
        minHeight: `${(title.fontSize || 17) * 1.4 * zoom}px`,
        fontSize: `${(title.fontSize || 17) * zoom}px`,
        lineHeight: "1.4",
        fontWeight: "650",
        color: title.style.fill,
        padding: "0",
        transform: "none",
        textAlign: "left",
      });
      setEditedSvgLabelVisibility(nodeId, false);
      return;
    }
  }
  const ownLabel = labelBoxOf(node, nodePos);
  if (ownLabel) {
    const { cameraX, cameraY, zoom } = viewState;
    inlineEditor.lowest = ownLabel.lineHeight;
    Object.assign(inlineEditor.input.style, {
      left: `${cameraX + (nodePos.x + ownLabel.x) * zoom}px`, top: `${cameraY + (nodePos.y - nodePos.h / 2 + ownLabel.y) * zoom}px`,
      width: `${ownLabel.w}px`, minWidth: "0", minHeight: `${ownLabel.lineHeight}px`,
      fontFamily: TEXT_MEASURE_FONT_FAMILY, fontSize: `${ownLabel.fontSize}px`, lineHeight: `${ownLabel.lineHeight}px`, fontWeight: String(ownLabel.weight ?? 450),
      transform: `scale(${zoom})`, transformOrigin: "top left", textAlign: ownLabel.align ?? "center",
    });
    if (!isWebGLRendererActive()) setEditedSvgLabelVisibility(nodeId, false);
    return;
  }
  const isRootLabel = nodeId === map.state.rootId;
  const nodeStyles = readNodeStyleAttrs(node.attributes || {}, node.certainty);
  const label = isRootLabel ? uiLabel(node) : diagramLabel(node, nodeStyles);
  const labelLines = nodePos.labelLines || splitLabelLines(label || "(empty)");
  const fontSize = nodePos.fontSize ?? (isRootLabel ? VIEWER_TUNING.typography.rootFont : VIEWER_TUNING.typography.nodeFont);
  const lineHeight = lineHeightForFont(fontSize);
  const labelX = isRootLabel
    ? nodePos.x + nodePos.w / 2
    : (isScopePortalNode(node) ? nodePos.x + 12 : nodePos.x);
  const textStartY = multilineTextStartY(nodePos.y, labelLines.length, fontSize, lineHeight);
  const textHeight = Math.max(lineHeight, labelLines.length * lineHeight);
  const left = viewState.cameraX + labelX * viewState.zoom;
  const top = viewState.cameraY + (textStartY - fontSize * 0.82) * viewState.zoom;
  const width = Math.max(40, (explicitNodeLabelWidth(node) ?? (viewState.surfaceViewMode === "tree" ? defaultWrapCharacters * fontSize + 20 : nodePos.w)) - 20);
  const height = Math.max(lineHeight, textHeight);

  inlineEditor.input.style.left = `${left}px`;
  inlineEditor.input.style.top = `${top}px`;
  inlineEditor.input.style.width = `${width}px`;
  inlineEditor.input.style.minWidth = "0";
  inlineEditor.input.style.minHeight = `${height}px`;
  inlineEditor.input.style.fontFamily = TEXT_MEASURE_FONT_FAMILY;
  inlineEditor.input.style.fontSize = `${fontSize}px`;
  inlineEditor.input.style.lineHeight = `${lineHeight}px`;
  inlineEditor.input.style.lineHeight = `${lineHeight}px`;
  inlineEditor.input.style.fontWeight = isRootLabel ? "500" : "450";
  inlineEditor.input.style.transform = isRootLabel
    ? `translateX(-50%) scale(${viewState.zoom})`
    : `scale(${viewState.zoom})`;
  inlineEditor.input.style.transformOrigin = isRootLabel ? "top center" : "top left";
  inlineEditor.input.style.textAlign = isRootLabel ? "center" : "left";
  if (!isWebGLRendererActive()) setEditedSvgLabelVisibility(nodeId, false);
}

function setEditedSvgNodeVisibility(nodeId: string, visible: boolean): void {
  canvas.querySelectorAll<SVGGraphicsElement>(`[data-node-id="${CSS.escape(nodeId)}"]`).forEach((element) => {
    if (element.matches(".node-hit,.node-visual-box,.label-root,.label-node,foreignObject")) element.style.visibility = visible ? "" : "hidden";
  });
}

function setEditedSvgLabelVisibility(nodeId: string, visible: boolean): void {
  canvas
    .querySelectorAll<SVGElement>(`text.label-root[data-node-id="${CSS.escape(nodeId)}"], text.label-node[data-node-id="${CSS.escape(nodeId)}"], [data-agent-node-id="${CSS.escape(nodeId)}"] [data-field="title"], [data-painted-node="${CSS.escape(nodeId)}"] .editor-body`)
    .forEach((label) => {
      label.style.visibility = visible ? "" : "hidden";
    });
}

function incomingTreeEdgeLabelLayout(nodeId: string): { x: number; y: number; width: number } | null {
  if (!map || !lastLayout) {
    return null;
  }
  const node = map.state.nodes[nodeId];
  if (!node?.parentId) {
    return null;
  }
  const parentPos = lastLayout.pos[node.parentId];
  const childPos = lastLayout.pos[nodeId];
  if (!parentPos || !childPos) {
    return null;
  }
  const startX = parentPos.x + parentPos.w + VIEWER_TUNING.layout.edgeStartPad;
  const startY = parentPos.y;
  const endX = childPos.x - VIEWER_TUNING.layout.edgeEndPad;
  const endY = childPos.y;
  const curve = Math.max(48, (endX - startX) * 0.45);
  const c1x = startX + curve;
  const c2x = endX - curve;
  return {
    x: (c1x + c2x) / 2,
    y: (startY + endY) / 2 - 8,
    width: Math.max(72, Math.abs(c2x - c1x) * 0.65),
  };
}

function syncInlineEdgeLabelEditorPosition(): void {
  if (!inlineEdgeLabelEditor) {
    return;
  }
  const options = inlineEdgeLabelEditor.options, anchor = options?.anchor(), rect = board.getBoundingClientRect();
  if (options && !anchor) { stopInlineEdgeLabelEdit(false, { focusBoard: false }); return; }
  const edgeLabel = anchor ? { x: (anchor.x - rect.left - board.clientLeft - viewState.cameraX) / viewState.zoom,
    y: (anchor.y - rect.top - board.clientTop - viewState.cameraY) / viewState.zoom, width: 180 } : incomingTreeEdgeLabelLayout(inlineEdgeLabelEditor.nodeId);
  if (!edgeLabel) {
    return;
  }
  const left = viewState.cameraX + edgeLabel.x * viewState.zoom;
  const top = viewState.cameraY + (edgeLabel.y - 10) * viewState.zoom;
  inlineEdgeLabelEditor.input.style.left = `${left}px`;
  inlineEdgeLabelEditor.input.style.top = `${top}px`;
  inlineEdgeLabelEditor.input.style.width = `${edgeLabel.width}px`;
  inlineEdgeLabelEditor.input.style.minWidth = `${edgeLabel.width}px`;
  inlineEdgeLabelEditor.input.style.fontSize = "11px";
  inlineEdgeLabelEditor.input.style.lineHeight = "14px";
  inlineEdgeLabelEditor.input.style.transform = `translateX(-50%) scale(${viewState.zoom})`;
  inlineEdgeLabelEditor.input.style.transformOrigin = "top center";
  setEditedEdgeLabelVisibility(inlineEdgeLabelEditor.nodeId, false);
}

function setEditedEdgeLabelVisibility(nodeId: string, visible: boolean): void {
  canvas
    .querySelectorAll<SVGTextElement>(`text.edge-label[data-node-id="${CSS.escape(nodeId)}"]`)
    .forEach((label) => {
      label.style.visibility = visible ? "" : "hidden";
    });
}

let nodeResizeHandle: HTMLButtonElement | null = null;
let nodeResize: { id: string; pointerId: number; x: number; width: number; changed: boolean } | null = null;
/** Where the label of this node stands, when its painter puts it in a box of its own. */
function labelBoxOf(node: TreeNode, place: { fontSize?: number }): LabelBox | null {
  return ownLabelBox(directMeasureInput(node, place.fontSize ?? VIEWER_TUNING.typography.nodeFont, currentSurfaceIsScatterMode() ? "scatter" : "tree"));
}

function syncNodeResizeHandle(): void {
  if (!nodeResizeHandle) {
    nodeResizeHandle = document.createElement("button");
    nodeResizeHandle.className = "node-resize-handle";
    nodeResizeHandle.setAttribute("aria-label", "Resize node width");
    nodeResizeHandle.title = "Drag to resize node width";
    board.appendChild(nodeResizeHandle);
    nodeResizeHandle.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (event.button !== 0 || !map || !lastLayout) return;
      stopInlineEdit(true, { focusBoard: false });
      cancelCameraMotion();
      const id = viewState.selectedNodeId;
      const p = lastLayout.pos[id];
      if (!p) return;
      nodeResize = { id, pointerId: event.pointerId, x: event.clientX, width: p.w,
        changed: false };
      nodeResizeHandle!.setPointerCapture(event.pointerId);
    });
    nodeResizeHandle.addEventListener("pointermove", (event) => {
      const drag = nodeResize;
      if (!drag || event.pointerId !== drag.pointerId || !map) return;
      const width = Math.round(Math.max(120, Math.min(4000, drag.width + (event.clientX - drag.x) / viewState.zoom)));
      if (!drag.changed && Math.abs(width - drag.width) < 2) return;
      if (!drag.changed) { pushUndoSnapshot(); drag.changed = true; }
      const before = nodeViewportAnchor(drag.id);
      const node = map.state.nodes[drag.id]!;
      node.attributes = { ...node.attributes, [NODE_LABEL_WIDTH_ATTR]: String(width) };
      render();
      preserveNodeViewportAnchor(drag.id, before);
    });
    const finish = (event: PointerEvent) => {
      const drag = nodeResize;
      if (!drag || event.pointerId !== drag.pointerId) return;
      nodeResize = null;
      if (nodeResizeHandle!.hasPointerCapture(event.pointerId)) nodeResizeHandle!.releasePointerCapture(event.pointerId);
      if (drag.changed) {
        touchDocument();
        nudgeNodeIntoView(drag.id, { animate: false });
      }
      focusBoard(board);
    };
    nodeResizeHandle.addEventListener("pointerup", finish);
    nodeResizeHandle.addEventListener("pointercancel", finish);
    nodeResizeHandle.addEventListener("click", (event) => { event.preventDefault(); event.stopPropagation(); });
  }
  const id = viewState.selectedNodeId;
  const node = map?.state.nodes[id];
  // Use the same retained geometry and selection state as the painted frame,
  // rather than an independently reconstructed hit/viewport rectangle.
  const input = nodeDrawInputs.get(id);
  const selected = nodeSelectionView(id);
  const place = lastLayout?.pos[id];
  const directFrame = !input && place && canvas.dataset.directPaint === "1"
    ? nodeSelectionFrameRect({
      node: { isRoot: id === map?.state.rootId && viewState.surfaceViewMode === "tree" },
      position: place,
      surface: { structuredMode: viewState.surfaceViewMode === "tree" ? "Tree" : "Disperse", rootless: viewState.surfaceViewMode !== "tree" },
    } as Parameters<typeof nodeSelectionFrameRect>[0])
    : null;
  const p = input ? (input.content.kind === "agent" ? renderNodeSvg(input).bounds : nodeSelectionFrameRect(input)) : directFrame;
  nodeResizeHandle.dataset.nodeId = id;
  nodeResizeHandle.hidden = !node || !p || !selected.selected || !selected.primarySelected || isLatexNode(node) || currentSurfaceIsScatterMode() || currentSurfaceIsFlowMode() || isReadOnlyLink() || Boolean(inlineEditor) || annotationTool !== "select"
    || Boolean(place && labelBoxOf(node, place));
  const rect = p && {
    right: viewState.cameraX + (p.x + p.w) * viewState.zoom,
    bottom: viewState.cameraY + (p.y + p.h) * viewState.zoom,
  };
  if (rect) {
    nodeResizeHandle.style.left = `${rect.right - 7}px`;
    nodeResizeHandle.style.top = `${rect.bottom - 7}px`;
  }
}

function nodeViewportAnchor(nodeId: string): { x: number; y: number } | null {
  if (!map || !lastLayout) {
    return null;
  }
  const nodePos = lastLayout.pos[nodeId];
  if (!nodePos) {
    return null;
  }
  const anchorX = nodePos.x;
  return {
    x: viewState.cameraX + anchorX * viewState.zoom,
    y: viewState.cameraY + (nodePos.y - nodePos.h / 2) * viewState.zoom,
  };
}

function preserveNodeViewportAnchor(nodeId: string, before: { x: number; y: number } | null): void {
  if (!before) {
    return;
  }
  const after = nodeViewportAnchor(nodeId);
  if (!after) {
    return;
  }
  moveCameraTo({
    cameraX: viewState.cameraX + before.x - after.x,
    cameraY: viewState.cameraY + before.y - after.y,
    zoom: viewState.zoom,
  }, { animate: false });
}

function nodeViewportRect(nodeId: string): { left: number; right: number; top: number; bottom: number } | null {
  if (!map || !lastLayout) {
    return null;
  }
  const nodePos = lastLayout.pos[nodeId];
  if (!nodePos) {
    return null;
  }
  const nodeHeight = Math.max(VIEWER_TUNING.layout.nodeHitHeight, nodePos.h);
  const left = viewState.cameraX + nodePos.x * viewState.zoom;
  const right = viewState.cameraX + (nodePos.x + nodePos.w) * viewState.zoom;
  const top = viewState.cameraY + (nodePos.y - nodeHeight / 2) * viewState.zoom;
  const bottom = viewState.cameraY + (nodePos.y + nodeHeight / 2) * viewState.zoom;
  return { left, right, top, bottom };
}

function activeSafeViewport(): { left: number; right: number; top: number; bottom: number } {
  const boardRect = board.getBoundingClientRect();
  const safe = { left: 24, right: boardRect.width - 24, top: 24, bottom: boardRect.height - 64 };
  // Workbench chrome is fixed in screen coordinates, outside the Surface camera.
  for (const [selector, side] of [[".wb-left-rail", "left"], [".wb-right-panel", "right"], [".wb-topbar", "top"]] as const) {
    const el = document.querySelector<HTMLElement>(selector);
    if (!el || el.hidden || !el.getClientRects().length) continue;
    const r = el.getBoundingClientRect();
    if (side === "left") safe.left = Math.max(safe.left, r.right - boardRect.left + 20);
    if (side === "right") safe.right = Math.min(safe.right, r.left - boardRect.left - 20);
    if (side === "top") safe.top = Math.max(safe.top, r.bottom - boardRect.top + 20);
  }
  if (currentSurfaceIsScatterMode()) {
    const filters = document.querySelector(".viewer-filter-bar")?.getBoundingClientRect();
    if (filters) safe.top = Math.max(safe.top, filters.bottom - boardRect.top + 12);
  }
  safe.right = Math.max(safe.left + 80, safe.right);
  safe.bottom = Math.max(safe.top + 80, safe.bottom);
  return safe;
}

function nudgeNodeIntoView(nodeId: string, options: CameraMoveOptions = {}): boolean {
  const rect = nodeViewportRect(nodeId);
  return rect ? nudgeRectIntoView(rect, options) : false;
}

function nudgeRectIntoView(rect: { left: number; right: number; top: number; bottom: number }, options: CameraMoveOptions = {}): boolean {
  const safe = activeSafeViewport();
  let dx = 0;
  let dy = 0;
  if (rect.right - rect.left > safe.right - safe.left || rect.left < safe.left) {
    dx = safe.left - rect.left;
  } else if (rect.right > safe.right) {
    dx = safe.right - rect.right;
  }
  if (rect.bottom - rect.top > safe.bottom - safe.top || rect.top < safe.top) {
    dy = safe.top - rect.top;
  } else if (rect.bottom > safe.bottom) {
    dy = safe.bottom - rect.bottom;
  }
  if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) {
    return false;
  }
  moveCameraTo({
    cameraX: viewState.cameraX + dx,
    cameraY: viewState.cameraY + dy,
    zoom: viewState.zoom,
  }, options);
  return true;
}

function nudgeActiveNodeIntoView(options: CameraMoveOptions = {}): boolean {
  if (!viewState.selectedNodeId) {
    return false;
  }
  return nudgeNodeIntoView(viewState.selectedNodeId, options);
}

function reserveActiveNodeRightSpace(requiredWidth = 520): boolean {
  const row = currentRowBox();
  const rect = row ? { right: viewState.cameraX + (row.x + row.w) * viewState.zoom } : nodeViewportRect(viewState.selectedNodeId);
  if (!rect) {
    return false;
  }
  const safe = activeSafeViewport();
  const desiredRight = Math.max(safe.left + 120, safe.right - requiredWidth);
  if (rect.right <= desiredRight) {
    return false;
  }
  moveCameraTo({
    cameraX: viewState.cameraX + desiredRight - rect.right,
    cameraY: viewState.cameraY,
    zoom: viewState.zoom,
  }, { animate: false });
  return true;
}

window.addEventListener("m3e:prepare-progressive-navigation", () => {
  cancelCameraMotion();
  reserveActiveNodeRightSpace();
});

window.addEventListener("m3e:query-node-pn-anchor", (event) => {
  if (canvas.dataset.directPaint === "1" && directSnapshot) {
    const node = directSnapshot.nodes.find((entry) => entry.id === viewState.selectedNodeId);
    const box = currentRowBox() ?? (node && { x: node.x, y: node.y, w: node.width, h: node.height });
    if (!box) return;
    const rect = board.getBoundingClientRect();
    (event as CustomEvent).detail.rect = {
      x: rect.left + board.clientLeft + viewState.cameraX + box.x * viewState.zoom,
      y: rect.top + board.clientTop + viewState.cameraY + box.y * viewState.zoom,
      w: box.w * viewState.zoom,
      h: box.h * viewState.zoom,
    };
    return;
  }
  if (!webglRendererActive) {
    // Selection classes are painted on the next frame. Resolve the current
    // selection by identity so opening immediately after a click is stable.
    const selector = `[data-node-id="${CSS.escape(viewState.selectedNodeId)}"]`;
    const element = canvas.querySelector(`.label-node${selector}`)
      || canvas.querySelector(`.node-visual-box${selector}`)
      || canvas.querySelector(`.scatter-node-circle${selector}`)
      || canvas.querySelector(`.node-hit${selector}`);
    if (element) {
      const rect = element.getBoundingClientRect();
      (event as CustomEvent).detail.rect = { x: rect.left, y: rect.top, w: rect.width, h: rect.height };
    }
    return;
  }
  if (!webglCanvas) return;
  const node = webglLastSnapshot?.nodes.find((entry) => entry.id === viewState.selectedNodeId);
  if (!node) return;
  const rect = webglCanvas.getBoundingClientRect();
  (event as CustomEvent).detail.rect = {
    x: rect.left + viewState.cameraX + node.x * viewState.zoom,
    y: rect.top + viewState.cameraY + node.y * viewState.zoom,
    w: node.width * viewState.zoom,
    h: node.height * viewState.zoom,
  };
});

function setZoom(
  nextZoom: number,
  anchorClientX: number | null = null,
  anchorClientY: number | null = null,
  statusMode: "immediate" | "throttled" | "silent" = "immediate",
  options: ViewportApplyOptions = {},
): void {
  resetFitCycle();
  cancelCameraMotion();
  const previousZoom = viewState.zoom;
  viewState.zoom = clampZoom(nextZoom);

  refreshBoardViewportRect();
  const boardRect = _boardViewportRect;
  const safe = activeSafeViewport();
  const pointerX = anchorClientX ?? boardRect.left + (safe.left + safe.right) / 2;
  const pointerY = anchorClientY ?? boardRect.top + (safe.top + safe.bottom) / 2;
  const localViewportX = pointerX - boardRect.left;
  const localViewportY = pointerY - boardRect.top;
  const contentX = (localViewportX - viewState.cameraX) / previousZoom;
  const contentY = (localViewportY - viewState.cameraY) / previousZoom;

  viewState.cameraX = localViewportX - contentX * viewState.zoom;
  viewState.cameraY = localViewportY - contentY * viewState.zoom;
  applyZoom(options);
  if (statusMode === "silent") {
    return;
  }
  if (statusMode === "throttled") {
    const now = performance.now();
    if (now - _lastZoomStatusAt < 120) {
      return;
    }
    _lastZoomStatusAt = now;
  }
  setStatus(`Zoom ${Math.round(viewState.zoom * 100)}%`);
}

let _zoomSetScheduled = false;
let _zoomSetShouldSyncDependents = false;
let _pendingZoom: number | null = null;
let _pendingZoomAnchorX: number | null = null;
let _pendingZoomAnchorY: number | null = null;

function scheduleSetZoom(nextZoom: number, anchorClientX: number | null = null, anchorClientY: number | null = null, options: ViewportApplyOptions = {}): void {
  cancelCameraMotion();
  _pendingZoom = clampZoom(nextZoom);
  _pendingZoomAnchorX = anchorClientX;
  _pendingZoomAnchorY = anchorClientY;
  _zoomSetShouldSyncDependents = _zoomSetShouldSyncDependents || options.syncDependents !== false;
  if (_zoomSetScheduled) {
    return;
  }
  _zoomSetScheduled = true;
  requestAnimationFrame(() => {
    _zoomSetScheduled = false;
    const zoom = _pendingZoom;
    const anchorX = _pendingZoomAnchorX;
    const anchorY = _pendingZoomAnchorY;
    _pendingZoom = null;
    _pendingZoomAnchorX = null;
    _pendingZoomAnchorY = null;
    const syncDependents = _zoomSetShouldSyncDependents;
    _zoomSetShouldSyncDependents = false;
    if (zoom === null) {
      return;
    }
    setZoom(zoom, anchorX, anchorY, "throttled", { syncDependents });
  });
}

let visibleChildrenOverride: ((node: TreeNode) => string[]) | null = null;

function withVisibleChildrenOverride<T>(override: (node: TreeNode) => string[], fn: () => T): T {
  const previous = visibleChildrenOverride;
  visibleChildrenOverride = override;
  try {
    return fn();
  } finally {
    visibleChildrenOverride = previous;
  }
}

function visibleChildren(node: TreeNode): string[] {
  if (visibleChildrenOverride) {
    return visibleChildrenOverride(node);
  }
  if (!node || isAliasNode(node) || viewState.collapsedIds.has(node.id)) {
    return [];
  }
  // Each edge lies on one scope (DA59): show the children whose edge lies on the open scope.
  // Under a nested scope's entry these are the children that stay outside that scope.
  if (!map) {
    return [];
  }
  return childrenOnScope(map.state.nodes, map.state.rootId, node, currentScopeRootId()).filter((childId) => isNodeInScope(childId));
}

function currentSurfaceNode(): TreeNode | null {
  return currentScopeRootNode();
}

function currentSurfaceIsFlowMode(): boolean {
  return viewState.surfaceViewMode === "system";
}

/** Lanes and their drawn grandchildren, when the current surface is Lane. */
function currentLaneGrid(): LaneGrid | null {
  const lane = lastLayout?.lane;
  if (viewState.surfaceViewMode !== "lane" || !lane || !map) return null;
  const laneIds = lane.boundaries.map((b) => b.id);
  return { rootId: lane.rootId, laneIds, lanes: laneIds.map((id) => (map!.state.nodes[id]?.children ?? []).filter((c) => Boolean(lastLayout!.pos[c]) && lastLayout!.order.includes(c))) };
}

/** Arrow keys in Lane follow the drawn rows/columns, not tree depth. */
function laneArrow(key: string, extend: boolean): void {
  const grid = currentLaneGrid();
  if (!grid || !lastLayout?.lane) return;
  const target = laneNavigationTarget(grid, lastLayout.pos, viewState.selectedNodeId, lastLayout.lane.direction, key);
  if (!target) return;
  if (!extend) { selectNode(target); return; }
  viewState.selectionAnchorId ||= viewState.selectedNodeId;
  viewState.selectedNodeId = target;
  viewState.selectedNodeIds.add(target);
  scheduleSelectionRefresh();
  setStatus(`Selected ${viewState.selectedNodeIds.size} node(s).`);
}

function currentSurfaceIsScatterMode(): boolean {
  return viewState.surfaceViewMode === "scatter";
}

interface FlowPreviewLayout {
  childIds: string[];
  totalWidth: number;
  totalHeight: number;
  positions: Record<string, { x: number; y: number; w: number; h: number }>;
}

function currentFlowSurfaceDetailLevel(): number {
  return currentSurfaceIsFlowMode() ? flowSurfaceDetailLevel : 0;
}

function buildFlowPreviewLayout(node: TreeNode | null | undefined): FlowPreviewLayout | null {
  if (!map || !node || !isFolderNode(node) || currentFlowSurfaceDetailLevel() <= 0) return null;
  const key = JSON.stringify((node.children || []).map(id => {
    const child = map!.state.nodes[id];
    return child ? [id, uiLabel(child), child.text, child.nodeType, child.attributes] : [id];
  }));
  return activeLayoutCache.previews.get(node.id, key, () => computeFlowPreviewLayout(node));
}

function computeFlowPreviewLayout(node: TreeNode | null | undefined): FlowPreviewLayout | null {
  if (!map || !node || !isFolderNode(node) || currentFlowSurfaceDetailLevel() <= 0) {
    return null;
  }
  const childIds = (node.children || []).filter((childId) => Boolean(map!.state.nodes[childId]));
  if (childIds.length === 0) {
    return null;
  }

  const colMaxWidth: Record<number, number> = {};
  const rowMaxHeight: Record<number, number> = {};
  const childMetrics: Record<string, { w: number; h: number; col: number; row: number }> = {};
  const occupiedRowsByCol: Record<number, Set<number>> = {};
  let maxCol = 0;
  let maxRow = 0;

  childIds.forEach((childId, index) => {
    const child = map!.state.nodes[childId]!;
    const childStyles = readNodeStyleAttrs(child.attributes || {}, child.certainty);
    const childLabel = diagramLabel(child, childStyles);
    const measured = isLatexNode(child)
      ? measureLatex(child.text)
      : measureNodeLabel(childLabel, FLOW_SURFACE_PREVIEW_FONT);
    const w = Math.max(110, measured.w + FLOW_SURFACE_PREVIEW_NODE_PAD_X * 2);
    const h = Math.max(FLOW_SURFACE_PREVIEW_NODE_HEIGHT, measured.h + 10);
    const col = flowColOf(child, index);
    const occupiedRows = occupiedRowsByCol[col] || new Set<number>();
    let row = flowRowOf(child, 0);
    while (occupiedRows.has(row)) {
      row += 1;
    }
    occupiedRows.add(row);
    occupiedRowsByCol[col] = occupiedRows;
    childMetrics[childId] = { w, h, col, row };
    colMaxWidth[col] = Math.max(colMaxWidth[col] ?? 0, w);
    rowMaxHeight[row] = Math.max(rowMaxHeight[row] ?? 0, h);
    maxCol = Math.max(maxCol, col);
    maxRow = Math.max(maxRow, row);
  });

  const xByCol: Record<number, number> = {};
  let cursorX = FLOW_SURFACE_PREVIEW_PAD_X;
  for (let col = 0; col <= maxCol; col += 1) {
    xByCol[col] = cursorX;
    cursorX += (colMaxWidth[col] ?? 120) + FLOW_SURFACE_PREVIEW_COL_GAP;
  }

  const yByRow: Record<number, number> = {};
  let cursorY = FLOW_SURFACE_PREVIEW_PAD_Y + FLOW_SURFACE_PREVIEW_TITLE_HEIGHT;
  for (let row = 0; row <= maxRow; row += 1) {
    yByRow[row] = cursorY;
    cursorY += (rowMaxHeight[row] ?? FLOW_SURFACE_PREVIEW_NODE_HEIGHT) + FLOW_SURFACE_PREVIEW_ROW_GAP;
  }

  const positions: Record<string, { x: number; y: number; w: number; h: number }> = {};
  childIds.forEach((childId) => {
    const metric = childMetrics[childId]!;
    positions[childId] = {
      x: xByCol[metric.col]!,
      y: yByRow[metric.row]!,
      w: metric.w,
      h: metric.h,
    };
  });

  return {
    childIds,
    positions,
    totalWidth: Math.max(220, cursorX - FLOW_SURFACE_PREVIEW_COL_GAP + FLOW_SURFACE_PREVIEW_PAD_X),
    totalHeight: Math.max(120, cursorY - FLOW_SURFACE_PREVIEW_ROW_GAP + FLOW_SURFACE_PREVIEW_PAD_Y),
  };
}

function preferredSelectionForScope(scopeId: string): string {
  if (!map || !map.state.nodes[scopeId]) {
    return scopeId;
  }
  const scopeNode = map.state.nodes[scopeId]!;
  if (isFlowSurfaceNode(scopeNode)) {
    const firstVisibleChild = visibleChildren(scopeNode)[0];
    if (firstVisibleChild && map.state.nodes[firstVisibleChild]) {
      return firstVisibleChild;
    }
  }
  return scopeId;
}

function representativeNodeIdInCurrentScope(nodeId: string): string | null {
  if (!map) return null;
  const scopeId = currentScopeRootId();
  if (!scopeId || !map.state.nodes[nodeId]) return null;
  if (nodeId === scopeId) return nodeId;
  let cursor: string | null = nodeId;
  let prev: string | null = null;
  while (cursor) {
    if (cursor === scopeId) {
      return prev;
    }
    prev = cursor;
    cursor = map.state.nodes[cursor]?.parentId ?? null;
  }
  return null;
}

type EdgeAnchorSide = "left" | "right" | "top" | "bottom";

type EdgeConnectionPoint = { x: number; y: number; side: EdgeAnchorSide };

type EdgeConnectionPair = { source: EdgeConnectionPoint; target: EdgeConnectionPoint };

type LinkEndpointKind = "source" | "target";

function positionRect(pos: NodePosition): { x: number; y: number; w: number; h: number } {
  const hitHeight = Math.max(VIEWER_TUNING.layout.nodeHitHeight, pos.h);
  const treatAsRoot = pos.depth === 0;
  return {
    x: treatAsRoot ? pos.x : pos.x - 8,
    y: pos.y - hitHeight / 2,
    w: treatAsRoot ? pos.w : pos.w + 36,
    h: hitHeight,
  };
}

function isParentChildPair(source: TreeNode, target: TreeNode): boolean {
  return source.parentId === target.id || target.parentId === source.id;
}

type LinkConnectionBoundsMode = "hit" | "box" | "tree";

function renderedBoxRect(pos: NodePosition): { x: number; y: number; w: number; h: number } {
  const h = Math.max(VIEWER_TUNING.layout.nodeHitHeight, pos.h);
  if (pos.depth === 0) {
    return {
      x: pos.x,
      y: pos.y - h / 2,
      w: pos.w,
      h,
    };
  }
  return {
    x: pos.x - 14,
    y: pos.y - h / 2 + 6,
    w: pos.w + 28,
    h: Math.max(1, h - 12),
  };
}

function treeBoxRect(pos: NodePosition): { x: number; y: number; w: number; h: number } {
  const h = Math.max(VIEWER_TUNING.layout.nodeHitHeight, pos.h);
  return {
    x: pos.x,
    y: pos.y - h / 2,
    w: pos.w,
    h,
  };
}

function linkConnectionRect(pos: NodePosition, boundsMode: LinkConnectionBoundsMode = "hit"): { x: number; y: number; w: number; h: number } {
  if (boundsMode === "tree") return treeBoxRect(pos);
  if (boundsMode === "box") return renderedBoxRect(pos);
  return positionRect(pos);
}

function rectCenter(rect: { x: number; y: number; w: number; h: number }): { x: number; y: number } {
  return { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 };
}

function inferBoundarySide(
  rect: { x: number; y: number; w: number; h: number },
  point: { x: number; y: number },
): EdgeAnchorSide {
  const distances: Array<{ side: EdgeAnchorSide; d: number }> = [
    { side: "left", d: Math.abs(point.x - rect.x) },
    { side: "right", d: Math.abs(point.x - (rect.x + rect.w)) },
    { side: "top", d: Math.abs(point.y - rect.y) },
    { side: "bottom", d: Math.abs(point.y - (rect.y + rect.h)) },
  ];
  distances.sort((a, b) => a.d - b.d);
  return distances[0]!.side;
}

function fallbackBoundaryPointBetweenRects(  fromRect: { x: number; y: number; w: number; h: number },
  toRect: { x: number; y: number; w: number; h: number },
): EdgeConnectionPoint {
  const fromCx = fromRect.x + fromRect.w / 2;
  const fromCy = fromRect.y + fromRect.h / 2;
  const toCx = toRect.x + toRect.w / 2;
  const toCy = toRect.y + toRect.h / 2;
  const dx = toCx - fromCx;
  const dy = toCy - fromCy;
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0
      ? { x: fromRect.x + fromRect.w, y: fromCy, side: "right" }
      : { x: fromRect.x, y: fromCy, side: "left" };
  }
  return dy >= 0
    ? { x: fromCx, y: fromRect.y + fromRect.h, side: "bottom" }
    : { x: fromCx, y: fromRect.y, side: "top" };
}

function offsetConnectionPoint(point: EdgeConnectionPoint, pad: number): EdgeConnectionPoint {
  if (!pad) return point;
  if (point.side === "left") return { ...point, x: point.x - pad };
  if (point.side === "right") return { ...point, x: point.x + pad };
  if (point.side === "top") return { ...point, y: point.y - pad };
  return { ...point, y: point.y + pad };
}

function legacyEdgeEndBetweenRects(
  fromRect: { x: number; y: number; w: number; h: number },
  toRect: { x: number; y: number; w: number; h: number },
  pad = 0,
): EdgeConnectionPoint {
  try {
    const g = joint?.g;
    if (g?.Rect && g?.Point) {
      const to = rectCenter(toRect);
      const intersection = new g.Rect(fromRect.x, fromRect.y, fromRect.w, fromRect.h)
        .intersectionWithLineFromCenterToPoint(new g.Point(to.x, to.y));
      if (intersection && Number.isFinite(intersection.x) && Number.isFinite(intersection.y)) {
        return offsetConnectionPoint({
          x: intersection.x,
          y: intersection.y,
          side: inferBoundarySide(fromRect, intersection),
        }, pad);
      }
    }
  } catch {
    // Fall back to deterministic side anchors if JointJS geometry is unavailable.
  }
  return offsetConnectionPoint(fallbackBoundaryPointBetweenRects(fromRect, toRect), pad);
}

function legacyEdgeEndsBetween(fromPos: NodePosition, toPos: NodePosition, pad = 0): EdgeConnectionPair {
  const sourceRect = positionRect(fromPos);
  const targetRect = positionRect(toPos);
  return {
    source: legacyEdgeEndBetweenRects(sourceRect, targetRect, pad),
    target: legacyEdgeEndBetweenRects(targetRect, sourceRect, pad),
  };
}

function edgePortForSide(
  rect: { x: number; y: number; w: number; h: number },
  side: EdgeAnchorSide,
  pad = 0,
): EdgeConnectionPoint {
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  if (side === "left") return { x: rect.x - pad, y: cy, side };
  if (side === "right") return { x: rect.x + rect.w + pad, y: cy, side };
  if (side === "top") return { x: cx, y: rect.y - pad, side };
  return { x: cx, y: rect.y + rect.h + pad, side };
}

function edgePortNormal(side: EdgeAnchorSide): { x: number; y: number } {
  if (side === "left") return { x: -1, y: 0 };
  if (side === "right") return { x: 1, y: 0 };
  if (side === "top") return { x: 0, y: -1 };
  return { x: 0, y: 1 };
}

function edgePorts(
  rect: { x: number; y: number; w: number; h: number },
  pad = 0,
): EdgeConnectionPoint[] {
  return [
    edgePortForSide(rect, "left", pad),
    edgePortForSide(rect, "right", pad),
    edgePortForSide(rect, "top", pad),
    edgePortForSide(rect, "bottom", pad),
  ];
}

function outwardPortPenalty(port: EdgeConnectionPoint, vector: { x: number; y: number }): number {
  const normal = edgePortNormal(port.side);
  const dot = normal.x * vector.x + normal.y * vector.y;
  if (dot >= 0) return 0;
  return Math.min(2400, Math.abs(dot) * 8);
}

function edgeSideBiasPenalty(
  source: EdgeConnectionPoint,
  target: EdgeConnectionPoint,
  dx: number,
  dy: number,
): number {
  const horizontal = Math.abs(dx) >= Math.abs(dy);
  if (horizontal) {
    let penalty = 0;
    if (source.side === "top" || source.side === "bottom") penalty += 260;
    if (target.side === "top" || target.side === "bottom") penalty += 260;
    return penalty;
  }
  let penalty = 0;
  if (source.side === "left" || source.side === "right") penalty += 260;
  if (target.side === "left" || target.side === "right") penalty += 260;
  return penalty;
}

function edgePortPairBetweenRects(
  fromRect: { x: number; y: number; w: number; h: number },
  toRect: { x: number; y: number; w: number; h: number },
  pad = 0,
  opts: { sourceSide?: EdgeAnchorSide; targetSide?: EdgeAnchorSide } = {},
): EdgeConnectionPair {
  const fromCenter = { x: fromRect.x + fromRect.w / 2, y: fromRect.y + fromRect.h / 2 };
  const toCenter = { x: toRect.x + toRect.w / 2, y: toRect.y + toRect.h / 2 };
  const centerDx = toCenter.x - fromCenter.x;
  const centerDy = toCenter.y - fromCenter.y;
  let best: (EdgeConnectionPair & { score: number }) | null = null;
  const sourcePorts = opts.sourceSide ? [edgePortForSide(fromRect, opts.sourceSide, pad)] : edgePorts(fromRect, pad);
  const targetPorts = opts.targetSide ? [edgePortForSide(toRect, opts.targetSide, pad)] : edgePorts(toRect, pad);
  for (const source of sourcePorts) {
    for (const target of targetPorts) {
      const dx = target.x - source.x;
      const dy = target.y - source.y;
      const score = dx * dx
        + dy * dy
        + outwardPortPenalty(source, { x: centerDx, y: centerDy })
        + outwardPortPenalty(target, { x: -centerDx, y: -centerDy })
        + edgeSideBiasPenalty(source, target, centerDx, centerDy);
      if (!best || score < best.score) {
        best = { source, target, score };
      }
    }
  }
  return best || {
    source: edgePortForSide(fromRect, "right", pad),
    target: edgePortForSide(toRect, "left", pad),
  };
}

function edgeEndsForGraphLink(sourcePos: NodePosition, targetPos: NodePosition, link: GraphLink, pad = 0, boundsMode: LinkConnectionBoundsMode = "hit"): EdgeConnectionPair {
  return edgePortPairBetweenRects(linkConnectionRect(sourcePos, boundsMode), linkConnectionRect(targetPos, boundsMode), pad, {
    sourceSide: sanitizeLinkPort(link.sourcePort),
    targetSide: sanitizeLinkPort(link.targetPort),
  });
}

function renderGraphLinkPortControls(
  link: GraphLink,
  sourcePos: NodePosition,
  targetPos: NodePosition,
  sourceEnd: EdgeConnectionPoint,
  targetEnd: EdgeConnectionPoint,
  boundsMode: LinkConnectionBoundsMode = "hit",
): string {
  const sourceRect = linkConnectionRect(sourcePos, boundsMode);
  const targetRect = linkConnectionRect(targetPos, boundsMode);
  const renderEndpoint = (endpoint: LinkEndpointKind, p: EdgeConnectionPoint): string => {
    const activeClass = endpoint === "source" ? " link-port-handle-source" : " link-port-handle-target";
    return `<circle class="link-port-handle${activeClass}" data-link-port-handle="${endpoint}" data-link-id="${escapeXml(link.id)}" cx="${p.x}" cy="${p.y}" r="7" />`;
  };
  const renderPortDots = (endpoint: LinkEndpointKind, rect: { x: number; y: number; w: number; h: number }, activeSide: EdgeAnchorSide): string =>
    edgePorts(rect, 0)
      .map((port) => {
        const active = port.side === activeSide ? " is-active" : "";
        return `<circle class="link-port-dot${active}" data-link-port-choice="${endpoint}" data-link-port-side="${port.side}" data-link-id="${escapeXml(link.id)}" cx="${port.x}" cy="${port.y}" r="4.5" />`;
      })
      .join("");
  const toolbarX = (sourceEnd.x + targetEnd.x) / 2;
  const toolbarY = (sourceEnd.y + targetEnd.y) / 2 - 30;
  return `<g class="link-port-controls" data-link-id="${escapeXml(link.id)}">
    <rect class="link-mini-toolbar" x="${toolbarX - 31}" y="${toolbarY - 12}" width="62" height="24" rx="6" />
    <circle class="link-mini-toolbar-icon" cx="${toolbarX - 13}" cy="${toolbarY}" r="3" />
    <path class="link-mini-toolbar-icon-line" d="M ${toolbarX - 10} ${toolbarY} C ${toolbarX - 3} ${toolbarY - 10}, ${toolbarX + 3} ${toolbarY + 10}, ${toolbarX + 10} ${toolbarY}" />
    <circle class="link-mini-toolbar-icon" cx="${toolbarX + 13}" cy="${toolbarY}" r="3" />
    ${renderPortDots("source", sourceRect, sourceEnd.side)}
    ${renderPortDots("target", targetRect, targetEnd.side)}
    ${renderEndpoint("source", sourceEnd)}
    ${renderEndpoint("target", targetEnd)}
  </g>`;
}

function roundedOrthogonalPath(
  sx: number,
  sy: number,
  tx: number,
  ty: number,
  opts: { radius?: number; midX?: number } = {},
): string {
  const absDx = Math.abs(tx - sx);
  const absDy = Math.abs(ty - sy);
  if (absDy < 0.5 || absDx < 0.5) {
    return `M ${sx} ${sy} L ${tx} ${ty}`;
  }
  const dirX = tx >= sx ? 1 : -1;
  const dirY = ty >= sy ? 1 : -1;
  const midX = opts.midX ?? sx + (tx - sx) / 2;
  const maxR = Math.min(
    Math.abs(midX - sx) - 0.5,
    Math.abs(tx - midX) - 0.5,
    absDy / 2 - 0.5,
  );
  const r = Math.max(0, Math.min(opts.radius ?? 8, maxR));
  if (r <= 0.5) {
    return `M ${sx} ${sy} H ${midX} V ${ty} H ${tx}`;
  }
  const sweep1 = dirX * dirY > 0 ? 1 : 0;
  const sweep2 = dirX * dirY > 0 ? 0 : 1;
  return `M ${sx} ${sy} H ${midX - dirX * r} A ${r} ${r} 0 0 ${sweep1} ${midX} ${sy + dirY * r} V ${ty - dirY * r} A ${r} ${r} 0 0 ${sweep2} ${midX + dirX * r} ${ty} H ${tx}`;
}

type EdgeAvoidBox = { left: number; right: number; top: number; bottom: number };

function collectEdgeAvoidBoxes(
  positions: Record<string, NodePosition>,
  predicate: (id: string) => boolean,
  bracketExt: number = 0,
): EdgeAvoidBox[] {
  // Layout convention (NodePosition): x = LEFT edge, y = CENTER Y, w / h = full size.
  // bracketExt adds horizontal margin on both sides to account for portal-bracket glyphs.
  const rects: EdgeAvoidBox[] = [];
  for (const id of Object.keys(positions)) {
    if (!predicate(id)) continue;
    const p = positions[id];
    if (!p) continue;
    rects.push({
      left: p.x - bracketExt,
      right: p.x + p.w + bracketExt,
      top: p.y - p.h / 2,
      bottom: p.y + p.h / 2,
    });
  }
  return rects;
}

function midXHitsBox(boxes: EdgeAvoidBox[], x: number, pad: number = 8): EdgeAvoidBox | null {
  for (const b of boxes) {
    if (x >= b.left - pad && x <= b.right + pad) return b;
  }
  return null;
}

function chooseClearMidX(
  sx: number,
  tx: number,
  boxes: EdgeAvoidBox[],
  preferred: number,
  pad: number = 10,
): number {
  if (!midXHitsBox(boxes, preferred, pad)) return preferred;
  const sorted = [...boxes].sort((a, b) => a.left - b.left);
  const candidates: number[] = [];
  const lo = Math.min(sx, tx) - 20;
  const hi = Math.max(sx, tx) + 20;
  // Gaps between consecutive boxes
  for (let i = 0; i < sorted.length - 1; i++) {
    const gapL = sorted[i].right + pad;
    const gapR = sorted[i + 1].left - pad;
    if (gapR > gapL + 4) {
      const mid = (gapL + gapR) / 2;
      if (mid >= lo && mid <= hi) candidates.push(mid);
    }
  }
  if (!candidates.length) return preferred;
  candidates.sort((a, b) => Math.abs(a - preferred) - Math.abs(b - preferred));
  return candidates[0];
}

function uArchTopApex(boxes: EdgeAvoidBox[], sourceTop: number, targetTop: number, lift: number): number {
  let minTop = Math.min(sourceTop, targetTop);
  for (const b of boxes) minTop = Math.min(minTop, b.top);
  return minTop - lift;
}

function uArchBottomApex(boxes: EdgeAvoidBox[], sourceBottom: number, targetBottom: number, drop: number): number {
  let maxBot = Math.max(sourceBottom, targetBottom);
  for (const b of boxes) maxBot = Math.max(maxBot, b.bottom);
  return maxBot + drop;
}

function uArchOrthogonalPath(
  sx: number,
  sy: number,
  tx: number,
  ty: number,
  apexY: number,
  r: number = 8,
): string {
  const dirX = tx >= sx ? 1 : -1;
  const horizontalSpan = Math.abs(tx - sx);
  const goUp = apexY < sy;
  const verticalReach = goUp ? sy - apexY : apexY - sy;
  const verticalReachT = goUp ? ty - apexY : apexY - ty;
  if (horizontalSpan <= r * 2 + 1 || verticalReach <= r + 0.5 || verticalReachT <= r + 0.5) {
    return `M ${sx} ${sy} V ${apexY} H ${tx} V ${ty}`;
  }
  if (goUp) {
    const sweep = dirX > 0 ? 1 : 0;
    return `M ${sx} ${sy} V ${apexY + r} A ${r} ${r} 0 0 ${sweep} ${sx + dirX * r} ${apexY} H ${tx - dirX * r} A ${r} ${r} 0 0 ${sweep} ${tx} ${apexY + r} V ${ty}`;
  } else {
    const sweep = dirX > 0 ? 0 : 1;
    return `M ${sx} ${sy} V ${apexY - r} A ${r} ${r} 0 0 ${sweep} ${sx + dirX * r} ${apexY} H ${tx - dirX * r} A ${r} ${r} 0 0 ${sweep} ${tx} ${apexY - r} V ${ty}`;
  }
}

function smoothGraphLinkPath(sx: number, sy: number, tx: number, ty: number, waveOffset = 0): string {
  const dx = tx - sx;
  const dy = ty - sy;
  const absDx = Math.abs(dx);
  const absDy = Math.abs(dy);
  if (absDx < 0.5 && absDy < 0.5) {
    return `M ${sx} ${sy}`;
  }
  if (absDx >= absDy) {
    const dirX = dx >= 0 ? 1 : -1;
    const handle = Math.max(44, Math.min(260, absDx * 0.46 + absDy * 0.16));
    return `M ${sx} ${sy} C ${sx + dirX * handle} ${sy + waveOffset}, ${tx - dirX * handle} ${ty - waveOffset}, ${tx} ${ty}`;
  }
  const dirY = dy >= 0 ? 1 : -1;
  const handle = Math.max(44, Math.min(220, absDy * 0.46 + absDx * 0.16));
  return `M ${sx} ${sy} C ${sx + waveOffset} ${sy + dirY * handle}, ${tx - waveOffset} ${ty - dirY * handle}, ${tx} ${ty}`;
}

function graphLinkControlPoints(
  source: EdgeConnectionPoint,
  target: EdgeConnectionPoint,
  waveOffset = 0,
): { c1x: number; c1y: number; c2x: number; c2y: number } {
  const normalSource = edgePortNormal(source.side);
  const normalTarget = edgePortNormal(target.side);
  const distance = Math.hypot(target.x - source.x, target.y - source.y);
  const handle = Math.max(38, Math.min(180, distance * 0.42));
  const waveX = waveOffset * 0.18;
  const waveY = waveOffset * 0.18;
  return {
    c1x: source.x + normalSource.x * handle + (normalSource.y ? waveX : 0),
    c1y: source.y + normalSource.y * handle + (normalSource.x ? waveY : 0),
    c2x: target.x + normalTarget.x * handle - (normalTarget.y ? waveX : 0),
    c2y: target.y + normalTarget.y * handle - (normalTarget.x ? waveY : 0),
  };
}

function graphLinkPathWithPorts(source: EdgeConnectionPoint, target: EdgeConnectionPoint, waveOffset = 0): string {
  if (Math.abs(target.x - source.x) < 0.5 && Math.abs(target.y - source.y) < 0.5) {
    return `M ${source.x} ${source.y}`;
  }
  const c = graphLinkControlPoints(source, target, waveOffset);
  return `M ${source.x} ${source.y} C ${c.c1x} ${c.c1y}, ${c.c2x} ${c.c2y}, ${target.x} ${target.y}`;
}

function graphLinkLabelPointWithPorts(source: EdgeConnectionPoint, target: EdgeConnectionPoint, waveOffset = 0): { x: number; y: number } {
  const c = graphLinkControlPoints(source, target, waveOffset);
  return cubicPointAtHalf(source.x, source.y, c.c1x, c.c1y, c.c2x, c.c2y, target.x, target.y);
}

function smoothArchLinkPath(sx: number, sy: number, tx: number, ty: number, apexY: number): string {
  const handleY = apexY;
  const dx = tx - sx;
  const sideOffset = Math.max(24, Math.min(140, Math.abs(dx) * 0.18));
  const dirX = dx >= 0 ? 1 : -1;
  return `M ${sx} ${sy} C ${sx + dirX * sideOffset} ${handleY}, ${tx - dirX * sideOffset} ${handleY}, ${tx} ${ty}`;
}

function cubicPointAtHalf(sx: number, sy: number, c1x: number, c1y: number, c2x: number, c2y: number, tx: number, ty: number): { x: number; y: number } {
  return {
    x: (sx + 3 * c1x + 3 * c2x + tx) / 8,
    y: (sy + 3 * c1y + 3 * c2y + ty) / 8,
  };
}

function smoothGraphLinkLabelPoint(sx: number, sy: number, tx: number, ty: number, waveOffset = 0): { x: number; y: number } {
  const dx = tx - sx;
  const dy = ty - sy;
  const absDx = Math.abs(dx);
  const absDy = Math.abs(dy);
  if (absDx >= absDy) {
    const dirX = dx >= 0 ? 1 : -1;
    const handle = Math.max(44, Math.min(260, absDx * 0.46 + absDy * 0.16));
    return cubicPointAtHalf(sx, sy, sx + dirX * handle, sy + waveOffset, tx - dirX * handle, ty - waveOffset, tx, ty);
  }
  const dirY = dy >= 0 ? 1 : -1;
  const handle = Math.max(44, Math.min(220, absDy * 0.46 + absDx * 0.16));
  return cubicPointAtHalf(sx, sy, sx + waveOffset, sy + dirY * handle, tx - waveOffset, ty - dirY * handle, tx, ty);
}

function currentLinearMemoScopeId(): string {
  return normalizedCurrentScopeId();
}

function normalizedCurrentScopeId(): string {
  if (!map) {
    return "";
  }
  if (map.state.nodes[viewState.currentScopeId]) {
    return viewState.currentScopeId;
  }
  return map.state.rootId;
}

function isNodeInScope(nodeId: string): boolean {
  if (!map) {
    return false;
  }
  const scopeId = normalizedCurrentScopeId();
  if (!scopeId) {
    return false;
  }
  // On the open scope or on a scope nested in it (DA59).
  return isWithinScope(map.state.nodes, map.state.rootId, nodeId, scopeId);
}

function scopedChildrenRaw(nodeId: string): string[] {
  if (!map) {
    return [];
  }
  const node = map.state.nodes[nodeId];
  if (!node) {
    return [];
  }
  return (node.children || []).filter((childId) => isNodeInScope(childId));
}

function scopeChildren(nodeId: string): string[] {
  if (!map) {
    return [];
  }
  const node = map.state.nodes[nodeId];
  if (!node) {
    return [];
  }
  return scopedChildrenRaw(nodeId);
}

function buildLinearFromScope(): { text: string; map: LinearLineMap[] } {
  if (!map) {
    return { text: "", map: [] };
  }

  const scopeRootId = normalizedCurrentScopeId();
  const lines: string[] = [];
  const lineMap: LinearLineMap[] = [];

  function walk(nodeId: string, depth: number): void {
    const node = map!.state.nodes[nodeId];
    if (!node) {
      return;
    }

    const label = String(node.text || "").trim() || "(empty)";
    const indent = "  ".repeat(depth);
    lines.push(`${indent}- ${label}`);
    lines.push(`${indent}  note: `);
    lines.push("");

    scopeChildren(nodeId).forEach((childId) => walk(childId, depth + 1));
  }

  walk(scopeRootId, 0);
  return {
    text: lines.join("\n"),
    map: lineMap,
  };
}

function buildTreeScopeTransformSource(): string {
  if (!map) {
    return "";
  }

  const scopeRootId = normalizedCurrentScopeId();
  const chunks: string[] = [];

  function walk(nodeId: string, depth: number): void {
    const node = map!.state.nodes[nodeId];
    if (!node) {
      return;
    }

    const indent = "  ".repeat(depth);
    chunks.push(`${indent}- id: ${node.id}`);
    chunks.push(`${indent}  text: ${JSON.stringify(node.text || "")}`);
    chunks.push(`${indent}  type: ${node.nodeType || "text"}`);
    if (node.details) {
      chunks.push(`${indent}  details: ${JSON.stringify(node.details)}`);
    }
    if (node.note) {
      chunks.push(`${indent}  note: ${JSON.stringify(node.note)}`);
    }
    if (node.scopeId) {
      chunks.push(`${indent}  scopeId: ${JSON.stringify(node.scopeId)}`);
    }
    const attributes = Object.entries(node.attributes || {});
    if (attributes.length > 0) {
      chunks.push(`${indent}  attributes:`);
      attributes.forEach(([key, value]) => {
        chunks.push(`${indent}    ${JSON.stringify(key)}: ${JSON.stringify(value)}`);
      });
    }
    scopeChildren(nodeId).forEach((childId) => walk(childId, depth + 1));
  }

  walk(scopeRootId, 0);
  return chunks.join("\n");
}

async function fetchLinearTransformStatus(): Promise<LinearTransformStatus | null> {
  try {
    const response = await fetch(browserUrlPath("/api/ai/status"), { cache: "no-store" });
    if (!response.ok) {
      return null;
    }
    const payload = await response.json() as AiStatusResponse;
    linearTransformStatus = {
      ok: true,
      enabled: payload.enabled,
      configured: payload.configured,
      provider: payload.provider,
      transport: payload.transport,
      model: payload.model,
      endpoint: payload.endpoint,
      promptConfigured: Boolean(payload.features["linear-transform"]?.promptConfigured),
      message: payload.message,
    };
    return linearTransformStatus;
  } catch {
    return null;
  }
}

async function requestLinearSubagentTransform(
  direction: LinearTransformDirection,
  instruction?: string,
): Promise<LinearTransformResponse> {
  const scopeRootId = normalizedCurrentScopeId();
  const scopeLabel = map?.state.nodes[scopeRootId]?.text || scopeRootId;
  const payload: AiSubagentRequest = {
    mapId: LOCAL_MAP_ID,
    scopeId: scopeRootId,
    mode: "direct-result",
    input: {
      direction,
      sourceText: direction === "tree-to-linear" ? buildTreeScopeTransformSource() : linearTextEl.value,
      scopeLabel,
      instruction: instruction || null,
    },
  };

  const response = await fetch(browserUrlPath("/api/ai/subagent/linear-transform"), {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(payload),
  });
  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.error || "Linear transform request failed.");
  }
  return {
    ok: true,
    direction,
    provider: String(result.provider || linearTransformStatus?.provider || "deepseek"),
    model: String(result.model || linearTransformStatus?.model || ""),
    outputText: String(result.proposal?.result?.outputText || ""),
    rawText: String(result.proposal?.result?.rawText || ""),
    usage: result.usage || undefined,
  };
}

type RapidGenerateAction = "detail" | "examples" | "classify" | "related";

const RAPID_GENERATE_INSTRUCTIONS: Record<RapidGenerateAction, string> = {
  detail: "詳細を追加。選択nodeを具体化する子topicを返す。",
  examples: "例を追加。選択nodeの理解に役立つ具体例の子topicを返す。",
  classify: "子分類を追加。選択nodeを分解する分類カテゴリの子topicを返す。",
  related: "関連topicを追加。選択nodeと隣接する概念や次に調べるtopicを返す。",
};

const RAPID_MAPIFY_OP_BY_ACTION: Record<RapidGenerateAction, string> = {
  detail: "RF1.expandSelectedNode",
  examples: "RF2.addExamples",
  classify: "RF3.addSubtypes",
  related: "RF6.addRelatedTopics",
};

interface RapidMapifyOracleApplyResponse {
  ok: true;
  savedAt?: string;
  opId: string;
  action: RapidGenerateAction;
  source: "mapify_teacher_fixture" | "m3e_local_mf_h_fallback" | "codex_app_server";
  fragment: string;
  added: Array<{ id: string; parentId: string; label: string }>;
  merged: Array<{ id: string; parentId: string; label: string }>;
  diagnostics?: string[];
  oracle?: {
    teacherLabels?: string[];
    teacherProximity?: number | null;
  };
}

async function requestRapidMapifyOracleForSelectedNode(action: RapidGenerateAction): Promise<RapidMapifyOracleApplyResponse> {
  if (!map || !viewState.selectedNodeId) {
    throw new Error("No node is selected.");
  }
  const response = await fetch(browserUrlPath(`/api/maps/${encodeURIComponent(LOCAL_MAP_ID)}/cas/pn-generate`), {
    method: "POST",
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "X-M3E-Tab-Id": TAB_ID,
    },
    body: JSON.stringify({
      workspaceId: WORKSPACE_ID,
      agentId: "cas-pn-generate",
      selectedNodeId: viewState.selectedNodeId,
      scopeId: normalizedCurrentScopeId(),
      opId: RAPID_MAPIFY_OP_BY_ACTION[action],
      action,
      baseSavedAt: lastServerSavedAt,
    }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(String(result.error || "CAS PN generation request failed."));
  }
  return result as RapidMapifyOracleApplyResponse;
}

async function requestTopicSuggestionsForSelectedNode(maxTopics = 5, instructionOverride = ""): Promise<string[]> {
  if (!map || !viewState.selectedNodeId) {
    throw new Error("No node is selected.");
  }
  const selected = getNode(viewState.selectedNodeId);
  const payload: AiSubagentRequest = {
    mapId: LOCAL_MAP_ID,
    scopeId: normalizedCurrentScopeId(),
    mode: "proposal",
    input: {
      nodeText: selected.text,
      nodeDetails: instructionOverride || selected.details || "",
      maxTopics,
    },
  };

  const response = await fetch(browserUrlPath("/api/ai/subagent/topic-suggest"), {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(payload),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(String(result.error || "Topic suggestion request failed."));
  }

  const rawTopics = result.proposal?.result?.topics;
  if (!Array.isArray(rawTopics)) {
    return [];
  }
  return rawTopics
    .map((value) => String(value || "").trim())
    .filter((value) => value.length > 0)
    .slice(0, maxTopics);
}

/** Build a structured query prompt about the selected node for pasting into Claude */
function buildNodeQueryPrompt(): string | null {
  if (!map || !viewState.selectedNodeId) return null;
  const state = map.state;
  const node = getNode(viewState.selectedNodeId);
  if (!node) return null;

  // Build ancestor path
  const ancestors: string[] = [];
  let curId: string | null = node.parentId;
  while (curId && curId !== state.rootId) {
    const ancestor = state.nodes[curId];
    if (!ancestor) break;
    ancestors.unshift(ancestor.text);
    curId = ancestor.parentId;
  }
  const nodePath = [...ancestors, node.text].join(" > ");

  // Collect attributes
  const attrLines = Object.entries(node.attributes || {})
    .filter(([k]) => !k.startsWith("m3e:"))
    .map(([k, v]) => `  ${k}: ${v}`)
    .join("\n");

  // Collect graph links
  const links = Object.values(state.links || {})
    .filter((l) => l.sourceNodeId === node.id || l.targetNodeId === node.id)
    .map((l) => {
      const other = l.sourceNodeId === node.id
        ? state.nodes[l.targetNodeId]
        : state.nodes[l.sourceNodeId];
      const dir = l.sourceNodeId === node.id ? "\u2192" : "\u2190";
      const rel = l.relationType || l.label || "";
      return `  ${dir} ${rel ? rel + ": " : ""}${other?.text || "(unknown)"}`;
    })
    .join("\n");

  // Collect children (first 10)
  const children = (node.children || [])
    .slice(0, 10)
    .map((cid: string) => state.nodes[cid]?.text || "(empty)")
    .join(", ");
  const childSuffix = (node.children || []).length > 10 ? ` (+${(node.children || []).length - 10} more)` : "";

  let prompt = `# M3E Node Query\n\n`;
  prompt += `**Node:** ${node.text}\n`;
  prompt += `**Path:** ${nodePath}\n`;
  if (node.details) prompt += `**Details:** ${node.details}\n`;
  if (node.note) prompt += `**Note:** ${node.note}\n`;
  if (attrLines) prompt += `**Attributes:**\n${attrLines}\n`;
  if (links) prompt += `**Links:**\n${links}\n`;
  if (children) prompt += `**Children:** ${children}${childSuffix}\n`;
  prompt += `\n---\nPlease explain this node, identify missing information, and suggest how it relates to its parent concepts.\n`;

  return prompt;
}

async function copyNodeQueryToClipboard(): Promise<void> {
  const prompt = buildNodeQueryPrompt();
  if (!prompt) {
    setStatus("No node selected.", true);
    return;
  }
  if (await copyTextToSystemClipboard(prompt)) {
    setStatus("Node query copied to clipboard \u2014 paste into Claude.");
    return;
  }
  setStatus("Failed to copy to system clipboard.", true);
}

/** Compute and display scope-level statistics as a dashboard overlay */
function showScopeDashboard(): void {
  if (!map) { setStatus("No map loaded.", true); return; }
  const state = map.state;
  const scopeId = normalizedCurrentScopeId();
  const scopeNode = state.nodes[scopeId];
  if (!scopeNode) { setStatus("No scope node.", true); return; }

  // Collect all nodes in current scope via BFS
  const ids: string[] = [];
  const stack = [scopeId];
  while (stack.length > 0) {
    const id = stack.pop()!;
    const n = state.nodes[id];
    if (!n) continue;
    ids.push(id);
    for (const cid of n.children || []) stack.push(cid);
  }

  // Aggregate stats
  const total = ids.length;
  let aliasCount = 0;
  let folderCount = 0;
  let withDetails = 0;
  let withLinks = 0;
  const statusCounts: Record<string, number> = {};
  const linkSet = new Set<string>();

  for (const id of ids) {
    const n = state.nodes[id]!;
    if (n.nodeType === "alias") aliasCount++;
    if (n.nodeType === "folder") folderCount++;
    if (n.details && n.details.trim().length > 0) withDetails++;
    const st = n.attributes?.["m3e:status"];
    if (st) statusCounts[st] = (statusCounts[st] || 0) + 1;
  }

  // Count links touching this scope
  for (const link of Object.values(state.links || {})) {
    const idSet = new Set(ids);
    if (idSet.has(link.sourceNodeId) || idSet.has(link.targetNodeId)) {
      linkSet.add(link.id);
    }
  }

  // Build dashboard text
  const lines: string[] = [];
  lines.push(`\u2500\u2500 Scope Dashboard: ${scopeNode.text} \u2500\u2500`);
  lines.push(`Nodes: ${total}  |  Folders: ${folderCount}  |  Aliases: ${aliasCount}`);
  lines.push(`With details: ${withDetails}/${total} (${total > 0 ? Math.round(withDetails/total*100) : 0}%)`);
  lines.push(`Links: ${linkSet.size}`);
  if (Object.keys(statusCounts).length > 0) {
    const statusLine = Object.entries(statusCounts)
      .sort((a, b) => b[1] - a[1])
      .map(([s, c]) => `${s}:${c}`)
      .join("  ");
    lines.push(`Status: ${statusLine}`);
  } else {
    lines.push(`Status: (none tagged)`);
  }

  // Depth stats
  let maxDepth = 0;
  const depthStack: Array<{ id: string; d: number }> = [{ id: scopeId, d: 0 }];
  while (depthStack.length > 0) {
    const { id, d } = depthStack.pop()!;
    if (d > maxDepth) maxDepth = d;
    const n = state.nodes[id];
    if (n) for (const cid of n.children || []) depthStack.push({ id: cid, d: d + 1 });
  }
  lines.push(`Max depth: ${maxDepth}`);

  setVisualCheckStatus(lines);
  setTimeout(() => setVisualCheckStatus(""), 8000);
}

function appendTopicSuggestionsToNode(topics: string[], targetNodeId = viewState.selectedNodeId): number {
  if (!map || !targetNodeId || topics.length === 0) {
    return 0;
  }
  const parent = getNode(targetNodeId);
  if (!parent) {
    throw new Error(`Target node not found: ${targetNodeId}`);
  }
  if (isAliasNode(parent)) {
    throw new Error("Alias nodes cannot own children.");
  }

  const existingLabels = new Set(
    (parent.children || [])
      .map((childId) => map!.state.nodes[childId]?.text?.trim().toLowerCase())
      .filter((value): value is string => Boolean(value)),
  );

  const normalized = topics
    .map((topic) => topic.trim())
    .filter((topic) => topic.length > 0)
    .filter((topic) => !existingLabels.has(topic.toLowerCase()));
  if (normalized.length === 0) {
    return 0;
  }

  pushUndoSnapshot();
  normalized.forEach((topic) => {
    const id = newId();
    map!.state.nodes[id] = createNodeRecord(id, parent.id, topic);
    parent.children.push(id);
  });
  viewState.collapsedIds.delete(parent.id);
  parent.collapsed = false;
  touchDocument();
  return normalized.length;
}

function appendTopicSuggestionsToSelectedNode(topics: string[]): number {
  return appendTopicSuggestionsToNode(topics, viewState.selectedNodeId);
}

async function generateRelatedTopicsForSelectedNode(): Promise<void> {
  if (!map || !viewState.selectedNodeId) {
    setStatus("Select a node first.", true);
    return;
  }
  try {
    const topics = await requestTopicSuggestionsForSelectedNode(5);
    const added = appendTopicSuggestionsToSelectedNode(topics);
    if (added === 0) {
      setStatus("No new related topics were suggested.");
      return;
    }
    setStatus(`AI suggested ${added} related topic(s).`);
    render();
    if (viewerKeyboardMode() !== "edit") focusBoard(board);
  } catch (err) {
    setStatus(`AI topic suggestion failed (${(err as Error).message}).`, true);
  }
}

async function generateRapidActionForSelectedNode(
  action: RapidGenerateAction,
  label: string,
  instruction: string,
): Promise<void> {
  if (!map || !viewState.selectedNodeId) {
    setStatus("Select a node first.", true);
    return;
  }
  void instruction;
  try {
    const result = await requestRapidMapifyOracleForSelectedNode(action);
    if (result.savedAt) {
      await applyExternalUpdate(result.savedAt);
    }
    const added = result.added.length;
    const merged = result.merged.length;
    const sourceLabel = "CAS";
    if (added === 0 && merged === 0) {
      setStatus(`${sourceLabel} generated no new nodes: ${label || action}`);
      return;
    }
    const mergedSuffix = merged > 0 ? `, merged ${merged}` : "";
    setStatus(`${sourceLabel} generated ${added} node(s)${mergedSuffix}: ${label || action}`);
    render();
    if (viewerKeyboardMode() !== "edit") focusBoard(board);
  } catch (err) {
    setStatus(`CAS generation failed: ${(err as Error).message}`, true);
  }
}

window.addEventListener("m3e:ai-append-topics", (event: Event) => {
  const detail = (event as CustomEvent<{ topics?: unknown[]; targetNodeId?: unknown }>).detail;
  const topics = Array.isArray(detail?.topics)
    ? detail.topics.map((topic) => String(topic || "").trim()).filter(Boolean)
    : [];
  const targetNodeId = typeof detail?.targetNodeId === "string" && detail.targetNodeId.trim().length > 0
    ? detail.targetNodeId.trim()
    : viewState.selectedNodeId;
  try {
    const added = appendTopicSuggestionsToNode(topics, targetNodeId);
    if (added === 0) {
      setStatus("No new AI topics to apply.");
      return;
    }
    setStatus(`AI applied ${added} topic node(s).`);
    render();
    focusBoard(board);
  } catch (err) {
    setStatus(`AI apply failed: ${(err as Error).message}`, true);
  }
});

window.addEventListener("m3e:ai-detail-active-node", () => {
  void generateRelatedTopicsForSelectedNode();
});

window.addEventListener("m3e:rapid-action-preview", (event: Event) => {
  const label = String((event as CustomEvent<{ label?: unknown }>).detail?.label || "").trim();
  setStatus(`Rapid: ${label || "action"}`);
  focusBoard(board);
});

window.addEventListener("m3e:rapid-action-generate", (event: Event) => {
  const detail = (event as CustomEvent<{
    action?: unknown;
    label?: unknown;
    instruction?: unknown;
  }>).detail || {};
  const action = String(detail.action || "detail").trim() as RapidGenerateAction;
  const label = String(detail.label || action).trim();
  const instruction = String(detail.instruction || "").trim();
  if (!Object.prototype.hasOwnProperty.call(RAPID_GENERATE_INSTRUCTIONS, action)) {
    setStatus(`Rapid generation failed: unknown action ${action}`, true);
    return;
  }
  void generateRapidActionForSelectedNode(action, label, instruction);
});

function linearOffsetToLineIndex(text: string, offset: number): number {
  const safeOffset = Math.max(0, Math.min(offset, text.length));
  if (safeOffset === 0) {
    return 0;
  }
  let lineIndex = 0;
  for (let i = 0; i < safeOffset; i += 1) {
    if (text.charCodeAt(i) === 10) {
      lineIndex += 1;
    }
  }
  return lineIndex;
}

function syncLinearCaretToSelectedNode(): void {
  if (!linearTextEl || linearLineMap.length === 0) {
    return;
  }
  const entry = linearLineMap.find((item) => item.nodeId === viewState.selectedNodeId);
  if (!entry) {
    return;
  }
  suppressLinearSelectionSync = true;
  if (document.activeElement === linearTextEl) {
    linearTextEl.setSelectionRange(entry.startOffset, entry.endOffset);
  }
  suppressLinearSelectionSync = false;
}

function renderLinearPanel(action?: "load" | "reset"): void {
  if (linearPanelEl) {
    linearPanelEl.hidden = LOCAL_FS_VIEW_MODE || viewState.surfaceViewMode !== "tree";
  }
  if (LOCAL_FS_VIEW_MODE || viewState.surfaceViewMode !== "tree") {
    return;
  }
  // Scene rendering and external updates may adjust visibility, but must never
  // traverse the tree or rewrite the editor without an explicit panel action.
  if (!action) return;
  if (!linearTextEl) {
    return;
  }
  if (!map) {
    linearTextEl.value = "";
    if (linearMetaEl) {
      linearMetaEl.textContent = "No scope loaded";
    }
    if (linearApplyBtn) linearApplyBtn.disabled = true;
    if (linearResetBtn) linearResetBtn.disabled = true;
    return;
  }

  const scopeRootId = currentLinearMemoScopeId();
  const templateText = buildLinearFromScope().text;
  if (action === "reset" || !(scopeRootId in linearNotesByScope)) {
    linearNotesByScope[scopeRootId] = templateText;
    syncLinearNotesToDocState();
  }
  const scopeMemo = linearNotesByScope[scopeRootId] || "";
  linearDirty = scopeMemo !== templateText;

  if (action === "reset" || linearDisplayedScopeId !== scopeRootId || document.activeElement !== linearTextEl) {
    linearTextEl.value = scopeMemo;
  }
  linearDisplayedScopeId = scopeRootId;
  linearLineMap = [];

  updateLinearSaveStatus();
  if (linearApplyBtn) linearApplyBtn.disabled = !linearDirty;
  if (linearResetBtn) linearResetBtn.disabled = false;
}

function parseLinearText(text: string): LinearNodeDraft {
  const sourceLines = String(text || "").replaceAll("\r", "").split("\n");
  const lines = sourceLines
    .map((raw, index) => ({ raw, index: index + 1 }))
    .filter((line) => line.raw.trim().length > 0);

  if (lines.length === 0) {
    throw new Error("Linear text is empty.");
  }

  const stack: LinearNodeDraft[] = [];
  let root: LinearNodeDraft | null = null;
  let previousDepth = 0;

  lines.forEach((line, idx) => {
    if (/\t/.test(line.raw)) {
      throw new Error(`Invalid indentation at line ${line.index}: tab is not allowed.`);
    }
    const leadingSpaces = line.raw.match(/^ */)?.[0].length ?? 0;
    if (leadingSpaces % 2 !== 0) {
      throw new Error(`Invalid indentation at line ${line.index}: use multiples of 2 spaces.`);
    }
    const depth = Math.floor(leadingSpaces / 2);
    const label = line.raw.trim();
    if (!label) {
      throw new Error(`Empty label at line ${line.index}.`);
    }
    if (idx === 0 && depth !== 0) {
      throw new Error(`Invalid root depth at line ${line.index}: root must start at depth 0.`);
    }
    if (idx > 0 && depth > previousDepth + 1) {
      throw new Error(`Invalid depth transition at line ${line.index}: skipped hierarchy level.`);
    }

    const node: LinearNodeDraft = {
      label,
      children: [],
    };

    if (depth === 0) {
      if (root) {
        throw new Error(`Invalid root at line ${line.index}: multiple root lines are not allowed.`);
      }
      root = node;
    } else {
      const parent = stack[depth - 1];
      if (!parent) {
        throw new Error(`Invalid parent reference at line ${line.index}.`);
      }
      parent.children.push(node);
    }

    stack[depth] = node;
    stack.length = depth + 1;
    previousDepth = depth;
  });

  if (!root) {
    throw new Error("Linear root node is missing.");
  }
  return root;
}

function deleteSubtree(nodeId: string): void {
  if (!map) {
    return;
  }
  const stack: string[] = [nodeId];
  while (stack.length > 0) {
    const currentId = stack.pop()!;
    const current = map.state.nodes[currentId];
    if (!current) {
      continue;
    }
    stack.push(...(current.children || []));
    delete map.state.nodes[currentId];
  }
}

function reconcileLinearSubtree(nodeId: string, draft: LinearNodeDraft): void {
  if (!map) {
    return;
  }

  const node = getNode(nodeId);
  node.text = draft.label;
  const existingChildren = [...(node.children || [])];
  const nextChildren: string[] = [];

  draft.children.forEach((childDraft, index) => {
    const existingId = existingChildren[index];
    if (existingId && map!.state.nodes[existingId]) {
      reconcileLinearSubtree(existingId, childDraft);
      nextChildren.push(existingId);
      return;
    }

    const newChildId = newId();
    map!.state.nodes[newChildId] = createNodeRecord(newChildId, nodeId, childDraft.label);
    reconcileLinearSubtree(newChildId, childDraft);
    nextChildren.push(newChildId);
  });

  existingChildren.slice(draft.children.length).forEach((redundantId) => {
    deleteSubtree(redundantId);
  });

  node.children = nextChildren;
}

function applyLinearTextToScope(): void {
  if (!map) {
    return;
  }
  if (linearDisplayedScopeId !== currentLinearMemoScopeId()) {
    renderLinearPanel("load");
    return;
  }
  if (scopeView.blocksWithEntries("Applying linear text to a scope with nested scopes")) return;
  try {
    const parsed = parseLinearText(linearTextEl.value);
    const scopeRootId = normalizedCurrentScopeId();

    pushUndoSnapshot();
    reconcileLinearSubtree(scopeRootId, parsed);

    if (!map.state.nodes[viewState.selectedNodeId] || !isNodeInScope(viewState.selectedNodeId)) {
      viewState.selectedNodeId = scopeRootId;
    }

    linearDirty = false;
    touchDocument();
    setStatus("Linear text applied to current scope.");
    focusBoard(board);
  } catch (err) {
    setStatus(`Linear apply failed: ${(err as Error).message}`, true);
  }
}

function countHiddenDescendants(nodeId: string): number {
  if (!map) {
    return 0;
  }
  const node = map.state.nodes[nodeId];
  if (!node) {
    return 0;
  }
  let count = scopeView.unloadedBelow(nodeId);
  const stack = [...(node.children || [])];
  while (stack.length > 0) {
    const currentId = stack.pop()!;
    const current = map.state.nodes[currentId];
    if (!current) {
      continue;
    }
    count += 1 + scopeView.unloadedBelow(currentId);
    stack.push(...(current.children || []));
  }
  return count;
}

type ScatterNodeSet = {
  ids: string[];
  depthOf: Record<string, number>;
};

type ScatterSimEdge = {
  sourceId: string;
  targetId: string;
  weight: number;
};

function collectScatterNodes(state: AppState, rootId: string): ScatterNodeSet {
  const ids: string[] = [];
  const depthOf: Record<string, number> = {};
  const visit = (nodeId: string, depth: number): void => {
    const node = state.nodes[nodeId];
    if (!node) {
      return;
    }
    ids.push(nodeId);
    depthOf[nodeId] = depth;
    if (viewState.collapsedIds.has(nodeId)) {
      return;
    }
    (node.children || []).forEach((childId) => visit(childId, depth + 1));
  };
  (state.nodes[rootId]?.children || []).forEach((childId) => visit(childId, 0));
  return { ids, depthOf };
}

function scatterNodeIsCollapsedGroup(state: AppState, nodeId: string): boolean {
  const node = state.nodes[nodeId];
  return Boolean(node && viewState.collapsedIds.has(nodeId) && (node.children || []).length > 0);
}

function scatterCountScale(vertexCount: number): number {
  if (vertexCount <= 16) {
    return 1;
  }
  return Math.min(1, Math.max(0.65, Math.pow(16 / vertexCount, 0.6)));
}

function scatterDepthScale(depth: number): number {
  return Math.max(SCATTER_MIN_SCALE, Math.pow(SCATTER_DEPTH_SCALE, Math.max(0, depth)));
}

function scatterRadiusFor(nodeId: string, depth: number, vertexCount: number): number {
  const hiddenBoost = map && scatterNodeIsCollapsedGroup(map.state, nodeId)
    ? Math.min(18, Math.sqrt(countHiddenDescendants(nodeId)) * 5)
    : 0;
  return Math.max(SCATTER_MIN_RADIUS, SCATTER_NODE_RADIUS * scatterCountScale(vertexCount) * scatterDepthScale(depth) + hiddenBoost);
}

function scatterFontSizeFor(radius: number): number {
  return Math.max(13, Math.min(18, radius * 0.56));
}

function scatterSeedCenter(): { x: number; y: number } {
  return {
    x: VIEWER_TUNING.layout.leftPad + 620,
    y: VIEWER_TUNING.layout.topPad + 390,
  };
}

function scatterSeedPositions(
  state: AppState,
  rootId: string,
  ids: string[],
  depthOf: Record<string, number>,
): Record<string, { x: number; y: number }> {
  const center = scatterSeedCenter();
  const byDepth: Record<number, string[]> = {};
  const idSet = new Set(ids);
  const peerIndices = new Map<string, number>();
  ids.forEach((nodeId) => {
    const depth = depthOf[nodeId] ?? 0;
    if (!byDepth[depth]) byDepth[depth] = [];
    peerIndices.set(nodeId, byDepth[depth]!.length);
    byDepth[depth]!.push(nodeId);
  });

  const childLeafCount = new Map<string, number>();
  const visibleChildrenForSeed = (nodeId: string): string[] =>
    (state.nodes[nodeId]?.children || []).filter((childId) => idSet.has(childId));
  const leafCount = (nodeId: string): number => {
    const cached = childLeafCount.get(nodeId);
    if (cached != null) return cached;
    const children = visibleChildrenForSeed(nodeId);
    const count = children.length ? children.reduce((sum, childId) => sum + leafCount(childId), 0) : 1;
    childLeafCount.set(nodeId, count);
    return count;
  };
  const angles: Record<string, number> = {};
  const assignAngles = (nodeId: string, start: number, end: number): void => {
    angles[nodeId] = (start + end) / 2;
    const children = visibleChildrenForSeed(nodeId);
    if (!children.length) return;
    const total = Math.max(1, children.reduce((sum, childId) => sum + leafCount(childId), 0));
    let cursor = start;
    children.forEach((childId) => {
      const span = ((end - start) * leafCount(childId)) / total;
      assignAngles(childId, cursor, cursor + span);
      cursor += span;
    });
  };
  assignAngles(rootId, -Math.PI * 0.96, Math.PI * 0.96);

  const seeded: Record<string, { x: number; y: number }> = {
    [rootId]: center,
  };
  ids.forEach((nodeId) => {
    if (nodeId === rootId) return;
    const depth = depthOf[nodeId] ?? 1;
    const depthPeers = byDepth[depth] || [];
    const peerIndex = peerIndices.get(nodeId) ?? 0;
    const angle = angles[nodeId] ?? (peerIndex / Math.max(1, depthPeers.length)) * Math.PI * 2;
    const ring = scatterEdgeLength * (1.08 + Math.max(0, depth - 1) * 0.82);
    const stagger = ((peerIndex % 3) - 1) * 22;
    seeded[nodeId] = {
      x: center.x + Math.cos(angle) * ring,
      y: center.y + Math.sin(angle) * ring * 0.74 + stagger,
    };
  });
  return seeded;
}

function scatterRenderNodeIdFor(state: AppState, nodeId: string, pos: Record<string, NodePosition>): string | null {
  if (pos[nodeId]) {
    return nodeId;
  }
  let current = state.nodes[nodeId]?.parentId ?? null;
  while (current) {
    if (pos[current] && scatterNodeIsCollapsedGroup(state, current)) {
      return current;
    }
    current = state.nodes[current]?.parentId ?? null;
  }
  return null;
}

function scatterDisplayLabel(node: TreeNode): string {
  const label = scatterLabel(node);
  if (scatterNodeIsCollapsedGroup(map!.state, node.id)) {
    return `${label} ×${countHiddenDescendants(node.id)}`;
  }
  return label;
}

function scatterCircleGeometry(p: NodePosition): { cx: number; cy: number; r: number } {
  const r = Math.max(SCATTER_MIN_RADIUS, p.w / 2);
  return {
    cx: p.x + r,
    cy: p.y,
    r,
  };
}

function scatterLineEndpoints(
  source: NodePosition,
  target: NodePosition,
): { x1: number; y1: number; x2: number; y2: number; mx: number; my: number } {
  return disperseGuideEndpoints(source, target);
}

function scatterLabel(node: TreeNode): string {
  return (uiLabel(node) || "無題のノード").trim();
}

function commitDispersePositions(): void {
  if (rankFlow || !map || !disperseForceDirty || isReadOnlyLink()) return;
  const snapshot = disperseForce.snapshot();
  if (!snapshot) return;
  if (disperseForceUndoPending) { pushUndoSnapshot(); disperseForceUndoPending = false; }
  for (const node of disperseForce.positions()) {
    const views = disperseForceSurface?.nodeViews;
    if (views) { const view = views[node.id] ||= {}; view.x = node.x - node.w / 2; view.y = node.y; }
  }
  disperseForceDirty = false;
  map.savedAt = nowIso(); scheduleAutosave(); broadcastState();
}

function runScatterReflow(_iterations = 160, opts: { withUndo?: boolean; withTouch?: boolean } = {}): void {
  if (!map || !currentSurfaceIsScatterMode() || isReadOnlyLink()) return;
  if (circularPlacement()) { render(); return; }
  if (opts.withUndo !== false) disperseForceUndoPending = true;
  scatterAnimationEnabled = true; disperseFitAfterSettle = true;
  render(); disperseForce.reheat(); startScatterAnimation(); syncScatterToolbarUi();
}

function startScatterAnimation(): void {
  if (scatterAnimationFrame !== null || circularPlacement() || !scatterAnimationEnabled || !currentSurfaceIsScatterMode() || document.hidden || isReadOnlyLink()) return;
  if (disperseForce.snapshot()?.status !== "running") return;
  scatterAnimationFrame = requestAnimationFrame(tickScatterAnimation);
}

function presentDispersePositionFrame(snapshot: ForceSnapshot): boolean {
  if (!isWebGLRendererActive() || !webglProjection || !webglLastSnapshot || !lastLayout || inlineEditor || orreryNetwork.enabled) {
    disperseFastGate = `active=${isWebGLRendererActive()} snapshot=${Boolean(webglLastSnapshot)} editor=${Boolean(inlineEditor)} network=${orreryNetwork.enabled}`;
    return false;
  }
  // A position tick only translates the commands already presented. Replaying
  // them after MathJax rebuilds the scene puts the source text back.
  if (webglNeedsPresent || presentedSceneGeneration !== directSceneGeneration) {
    disperseFastGate = "scene";
    return false;
  }
  const next = dispersePositionFrame(webglLastSnapshot, lastLayout, snapshot);
  if (!next) { disperseFastGate = `topology=${webglLastSnapshot.nodes.length}/${snapshot.nodes.length} links=${webglLastSnapshot.graphLinks.length}`; return false; }
  disperseFastFrames++; disperseFastGate = "positions";
  if (canvas.dataset.directPaint === "1" && directRequest && lastLayout) {
    for (const node of directRequest.nodes) {
      const before = lastLayout.pos[node.id];
      const after = next.layout.pos[node.id];
      if (!before || !after) continue;
      const dx = after.x - before.x, dy = after.y - before.y;
      node.visual = { ...node.visual, x: node.visual.x + dx, y: node.visual.y + dy };
      node.hit = { ...node.hit, x: node.hit.x + dx, y: node.hit.y + dy };
    }
    for (const hit of directCollapseHits) {
      const before = lastLayout.pos[hit.nodeId];
      const after = next.layout.pos[hit.nodeId];
      if (!before || !after) continue;
      hit.x += after.x - before.x; hit.y += after.y - before.y;
    }
    for (const edge of directRequest.edges) {
      const a = next.layout.pos[edge.sourceNodeId], b = next.layout.pos[edge.targetNodeId];
      if (!a || !b) continue;
      const line = scatterLineEndpoints(a, b);
      if (edge.indicator) {
        const old = scatterLineEndpoints(lastLayout.pos[edge.sourceNodeId], lastLayout.pos[edge.targetNodeId]);
        const t = edge.indicator.fraction ?? .5;
        edge.indicator = { ...edge.indicator, x: edge.indicator.x + (line.x1-old.x1)*(1-t)+(line.x2-old.x2)*t, y: edge.indicator.y + (line.y1-old.y1)*(1-t)+(line.y2-old.y2)*t };
      }
      edge.d = `M ${line.x1} ${line.y1} L ${line.x2} ${line.y2}`;
      edge.labelX = line.mx; edge.labelY = line.my - 10;
    }
    directSnapshot = next.scene;
  }
  lastLayout = next.layout; webglLastSnapshot = next.scene;
  syncAgentActivity();
  contentMinX = next.scene.bounds.minX; contentMinY = next.scene.bounds.minY;
  contentWidth = next.scene.bounds.maxX - contentMinX; contentHeight = next.scene.bounds.maxY - contentMinY;
  webglProjection.setSnapshot(next.scene, next.updates);
  return true;
}

function tickScatterAnimation(): void {
  scatterAnimationFrame = null;
  if (circularPlacement() || !scatterAnimationEnabled || !currentSurfaceIsScatterMode() || !map || document.hidden || isReadOnlyLink()) return;
  const frameStarted = performance.now();
  const next = disperseForce.step();
  if (!next) return;
  disperseForceDirty = true;
  if (next.status !== "running" || !presentDispersePositionFrame(next)) render(true);
  disperseFrameTimes.push(performance.now() - frameStarted);
  if (disperseFrameTimes.length > 240) disperseFrameTimes.shift();
  if (next.status === "running") startScatterAnimation();
  else {
    commitDispersePositions();
    if (disperseFitAfterSettle) {
      disperseFitAfterSettle = false;
      const scope = currentScopeRootId();
      // Fit the final painted snapshot after the retained renderer has accepted it.
      requestAnimationFrame(() => { if (map && currentSurfaceIsScatterMode() && currentScopeRootId() === scope) fitDocument({ animate: false }); });
    }
    setStatus(next.status === "settled" ? "配置が安定しました。" : next.status === "blocked" ? "配置の重なりが残っています。" : "配置計算の上限で停止しました。");
  }
}

function stopScatterAnimation(saveCurrentPositions: boolean): void {
  if (scatterAnimationFrame !== null) cancelAnimationFrame(scatterAnimationFrame);
  scatterAnimationFrame = null; disperseForce.pause();
  if (saveCurrentPositions) commitDispersePositions();
  else { disperseForceDirty = false; disperseForceUndoPending = false; }
}

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    releaseDisperseDrag();
    if (scatterAnimationFrame !== null) cancelAnimationFrame(scatterAnimationFrame);
    scatterAnimationFrame = null;
  } else startScatterAnimation();
});
window.addEventListener("pagehide", () => stopScatterAnimation(true));

type StructuredSurfaceMode = StructuredLayoutMode;

interface StructuredLayoutConfig {
  mode: StructuredSurfaceMode;
  space: LayoutSpace;
  columnGap: number;
  siblingGap: number;
  sideGap: number;
  rootMaxWidth: number;
  nodeMaxWidth: number;
  leafMaxWidth: number;
  rootMinWidth: number;
  fontSize: number;
  rootFontSize: number;
}

function structuredSurfaceMode(): StructuredSurfaceMode | null {
  if (
    viewState.surfaceViewMode === "tree"
    || viewState.surfaceViewMode === "logic-chart"
    || viewState.surfaceViewMode === "radial"
    || viewState.surfaceViewMode === "timeline"
  ) {
    return viewState.surfaceViewMode;
  }
  return null;
}

function structuredLayoutConfig(
  mode: StructuredSurfaceMode,
  space: LayoutSpace = viewState.surfaceSpace,
): StructuredLayoutConfig {
  const tight = space === "tight";
  const loose = space === "loose";
  return {
    mode,
    space,
    columnGap: tight ? 48 : loose ? 142 : 86,
    siblingGap: tight ? 7 : loose ? 24 : 14,
    sideGap: tight ? 46 : loose ? 110 : 72,
    rootMaxWidth: tight ? 214 : loose ? 320 : 260,
    nodeMaxWidth: tight ? 156 : loose ? 260 : 206,
    leafMaxWidth: tight ? 194 : loose ? 320 : 248,
    rootMinWidth: tight ? 176 : loose ? 280 : 220,
    fontSize: tight ? 12 : loose ? VIEWER_TUNING.typography.nodeFont : 13,
    rootFontSize: tight ? 13 : loose ? VIEWER_TUNING.typography.rootFont : 14,
  };
}

function measureLayoutNode(state: AppState, nodeId: string, displayRootId: string, config: StructuredLayoutConfig): LayoutNodeMetric {
  const node = state.nodes[nodeId];
  if (!node) {
    return { w: 120, h: VIEWER_TUNING.layout.leafHeight };
  }
  const measureFont = config.mode === "tree"
    ? (nodeId === displayRootId ? VIEWER_TUNING.typography.rootFont : VIEWER_TUNING.typography.nodeFont)
    : (nodeId === displayRootId ? config.rootFontSize : config.fontSize);
  const direct = viewState.surfaceViewMode === "tree" || viewState.surfaceViewMode === "scatter";
  const own = ownNodeMeasure(directMeasureInput(node, measureFont, "tree"), { direct });
  if (own) return { w: own.w, h: own.h, fontSize: measureFont };
  const agent = readAgentNode(node);
  const cardSize = nodeCardSize(node);
  if (cardSize) return cardSize;
  if (agent) return agentNodeMetric(agent);
  const isRoot = nodeId === displayRootId;
  if (!isLatexNode(node) && (config.mode === "tree" || explicitNodeLabelWidth(node) !== null)) {
    const font = config.mode === "tree"
      ? (isRoot ? VIEWER_TUNING.typography.rootFont : VIEWER_TUNING.typography.nodeFont)
      : (isRoot ? config.rootFontSize : config.fontSize);
    return measureTextNode(node, font, isRoot);
  }
  if (isRoot) {
    return measureWrappedNodeLabel(uiLabel(node), config.rootFontSize, config.rootMaxWidth, {
      minWidth: config.mode === "radial" ? 96 : config.rootMinWidth,
      minHeight: config.mode === "radial" ? 40 : VIEWER_TUNING.layout.rootHeight,
      padX: 34,
      padY: 16,
    });
  }
  if (isLatexNode(node)) {
    const m = measureLatex(node.text);
    return { w: m.w, h: m.h };
  }
  const children = visibleChildren(node);
  const maxWidth = children.length === 0 ? config.leafMaxWidth : config.nodeMaxWidth;
  return measureWrappedNodeLabel(uiLabel(node), config.fontSize, maxWidth, {
    minWidth: 78,
    minHeight: compactNodeMinHeight(config),
    padX: 18,
    padY: 7,
  });
}

function compactNodeMinHeight(config: StructuredLayoutConfig): number {
  return config.space === "tight" ? 22 : VIEWER_TUNING.layout.leafHeight;
}

window.m3eLayout = (
  graph: VisibleLayoutGraph,
  boxSizes: Record<string, LayoutNodeMetric>,
  mode: SurfaceKind,
  options: LayoutOptions = {},
): LayoutResult => layoutPortLayout(graph, boxSizes, mode, options);

const laneView = new LaneViewController({
  state: () => map?.state ?? null, scopeRoot: currentScopeRootId, view: () => viewState,
  measure: (id, root) => cachedLayoutNode(map!.state, id, root, structuredLayoutConfig("tree")),
  cache: (key, compute) => activeLayoutCache.result.get("layout", key, compute),
  render, fit: fitDocument, status: setStatus, apply: setSurfaceViewMode,
  undo: pushUndoSnapshot, save: scheduleAutosave, writable: () => !isReadOnlyLink(),
});

const lineSelection = new EdgeGraphLinkSelectionAdapter({
  state: () => map?.state ?? null, view: () => viewState, canvas, board, scope: currentScopeRootId, inScope: isNodeInScope,
  label: id => map?.state.nodes[id] ? uiLabel(map.state.nodes[id]) : null,
  single: setSingleSelection, link: id => { selectedGraphLinkId = id; viewState.selectedLinkId = id ?? ""; },
  clearNodeActions: () => { viewState.reparentSourceIds.clear(); clearCutClipboard(); },
  writable: () => !isReadOnlyLink(), undo: pushUndoSnapshot, touch: touchDocument,
  port: cycleSelectedGraphLinkPort, editor: options => startIncomingEdgeLabelEdit("", options),
  parentLabel: applyIncomingEdgeLabelEdit, deleteLink: deleteSelectedGraphLink,
  render: scheduleRender, status: message => {
    const networkStatus = selectedNetworkLinkStatus();
    if (networkStatus !== undefined) setStatus(networkStatus, false, Infinity);
    else setStatus(message);
  }, editing: () => viewerKeyboardMode() === "edit",
  owns: () => !grabSession && !viewState.panState && !viewState.pinchState && !linkPortDragState && !webglGraphLinkDragState && !viewState.dragState && !routingSwitcherOpen && !templateCompletionState && !entityListVisible && !conflictPanelVisible && !homeScreenVisible && !activeColorPalette && !linearAdjustMenuOpen,
});

function cachedLayoutNode(state: AppState, id: string, root: string, config: StructuredLayoutConfig): LayoutNodeMetric {
  const node = state.nodes[id]!;
  const leadOn = fieldsAreOpen(id);
  const key = JSON.stringify([uiLabel(node), node.text, isLatexNode(node), id === root,
    visibleChildren(node).length === 0, explicitNodeLabelWidth(node), defaultWrapCharacters,
    readAgentNode(node), parseNodeComponent(node)?.kind, node.extensions, node.attributes, config,
    viewState.surfaceViewMode, leadOn && viewState.surfaceLayoutDirection, currentPaintContexts().key(node)]);
  return layoutMetricCache.get(id, key, () => {
    const metric = measureLayoutNode(state, id, root, config);
    if (!leadOn) return metric;
    const painter = resolvePainter({
      extensions: node.extensions,
      nodeType: node.nodeType || "text",
      isRoot: id === root && config.mode === "tree",
      surface: "tree",
    });
    if (!painter.fields) return metric;
    const fontSize = metric.fontSize || config.fontSize;
    const beside = !/up|down/.test(viewState.surfaceLayoutDirection);
    const lead = fieldLeadMetric(painter.fields(directMeasureInput(node, fontSize, "tree")).length, fontSize, beside);
    return lead ? { ...metric, lead } : metric;
  });
}

// The first paint uses the radial seed. Relax off the UI thread and replace
// only the matching result, even when views or scopes change during a solve.
interface RadialJob {
  key: string;
  layout: LayoutResult;
  worker: Worker | null;
  fitCamera?: string;
}
let radialJob: RadialJob | null = null;
function radialCameraKey(): string {
  return [viewState.cameraX, viewState.cameraY, viewState.zoom].join(",");
}
function radialViewerLayout(key: string, graph: VisibleLayoutGraph, metrics: Record<string, LayoutNodeMetric>, root: string): LayoutResult {
  if (radialJob?.key === key) return radialJob.layout;
  radialJob?.worker?.terminate();
  const input = prepareRadialLayout(graph, metrics, root, viewState.surfaceSpace);
  const worker = new Worker(new URL("../workers/radial_layout.ts", import.meta.url), { type: "module" });
  const job: RadialJob = { key, layout: radialPositions(input, input.graph.nodes), worker };
  radialJob = job;
  worker.onmessage = (event: MessageEvent<LayoutResult>) => {
    worker.terminate();
    job.worker = null;
    if (job !== radialJob) return;
    job.layout = event.data;
    if (viewState.surfaceViewMode !== "radial" || currentScopeRootId() !== root) return;
    const refit = job.fitCamera === radialCameraKey();
    render();
    if (refit) fitDocument();
  };
  worker.onerror = () => {
    worker.terminate();
    job.worker = null;
    if (radialJob === job && viewState.surfaceViewMode === "radial") setStatus("Radial の力学配置を計算できませんでした。", true);
  };
  worker.postMessage(input);
  return job.layout;
}

function buildLayout(state: AppState): LayoutResult {
  if (viewState.surfaceViewMode === "lane") return laneView.layout();
  const displayRootId = currentScopeRootId();
  const displayRootNode = state.nodes[displayRootId];
  const mode = surfaceKindForViewMode(viewState.surfaceViewMode);
  const structuredMode = structuredSurfaceMode() || "tree";
  const graphLinks = Object.values(state.links || {}).map((rawLink) => normalizeGraphLink(rawLink));
  const childrenOf = (nodeId: string): string[] => {
    const node = state.nodes[nodeId];
    return node ? visibleChildren(node) : [];
  };
  const visibleNodeIds = new Set<string>();
  const collectVisible = (nodeId: string): void => {
    if (visibleNodeIds.has(nodeId) || !state.nodes[nodeId]) return;
    visibleNodeIds.add(nodeId);
    childrenOf(nodeId).forEach(collectVisible);
  };
  collectVisible(displayRootId);
  const boxSizes: Record<string, LayoutNodeMetric> = {};
  Array.from(visibleNodeIds).forEach((nodeId) => {
    if (mode === "system" && nodeId !== displayRootId) return;
    boxSizes[nodeId] = cachedLayoutNode(state, nodeId, displayRootId, structuredLayoutConfig(structuredMode));
  });
  layoutMetricCache.retain(visibleNodeIds);

  const publicOptions: PublicLayoutOptions = {
    direction: viewState.surfaceLayoutDirection,
    depthAlign: viewState.surfaceDepthAlign,
    edge: { route: viewState.surfaceEdgeRoute },
    link: { route: viewState.surfaceLinkRoute },
  };
  const options: LayoutOptions = {
    treeCache: treeSpanCache,
    ...publicOptions,
    displayRootId,
    structuredMode,
    space: viewState.surfaceSpace,
  };

  if (mode === "scatter" && displayRootNode) {
    const surface = disperseSurface() ?? currentMapSurface();
    const all: string[] = [], collected = new Set<string>(), depthOf: Record<string, number> = {};
    const visit = (id: string, depth: number): void => {
      const node = state.nodes[id]; if (!node || collected.has(id)) return;
      collected.add(id); all.push(id); depthOf[id] = depth;
      if (id !== displayRootId && isScopePortalNode(node)) return;
      for (const child of childrenOnScope(state.nodes, state.rootId, node, displayRootId)) visit(child, depth + 1);
    };
    visit(displayRootId, 0);
    const ids = all.filter(id => id !== displayRootId), idSet = new Set(ids);
    const metrics = new Map(ids.map(id => {
      const radius = scatterRadiusFor(id, depthOf[id], ids.length), fontSize = scatterFontSizeFor(radius);
      const agent = readAgentNode(state.nodes[id]);
      const label = scatterDisplayLabel(state.nodes[id]);
      const measureInput = directMeasureInput(state.nodes[id]!, fontSize, "scatter");
      const own = ownNodeMeasure(measureInput, { direct: true });
      const localConnection = connectionOf(measureInput);
      const cardSize = own ?? nodeCardSize(state.nodes[id]) ?? (agent && agentNodeMetric(agent));
      const w = cardSize ? cardSize.w : radius * 2 + 7 + textWidth(label.replace(/\n/g, " "), fontSize) + 8;
      return [id, { radius, fontSize, w, h: cardSize ? cardSize.h : Math.max(radius * 2, fontSize * 1.4), cardSize, localConnection }];
    }));
    const position = (id: string, x: number, y: number, collapsed: boolean): LayoutNodePosition => {
      const m = metrics.get(id)!;
      const h = m.cardSize ? m.h : m.radius * 2;
      return { x, y, w: m.cardSize ? m.w : m.radius * 2, h,
        depth: depthOf[id], fontSize: m.fontSize, scatterCollapsedGroup: collapsed,
        ...(m.localConnection ? { connection: {
          cx: x + m.localConnection.cx, cy: y - h / 2 + m.localConnection.cy, r: m.localConnection.r,
        } } : {}),
      };
    };
    if (circularPlacement()) {
      const order = ids.filter(id => visibleNodeIds.has(id));
      const pos: LayoutResult["pos"] = {};
      for (const id of order) pos[id] = position(id, 0, 0, viewState.collapsedIds.has(id));
      // Mail can change the graph on every turn. Keep each participant at their
      // arrival position while the roster stays the same, even on a reply.
      const relations = liveNetwork ? [] : graphLinks.flatMap(link => {
        const sourceNodeId = scatterRenderNodeIdFor(state, link.sourceNodeId, pos);
        const targetNodeId = scatterRenderNodeIdFor(state, link.targetNodeId, pos);
        return sourceNodeId && targetNodeId && !isParentChildPair(state.nodes[sourceNodeId], state.nodes[targetNodeId])
          ? [{ sourceNodeId, targetNodeId }] : [];
      });
      const centres = circularCentres(order.map(id => ({ id, ...metrics.get(id)! })), relations, options.space);
      let totalWidth = 800, totalHeight = 600;
      for (const [id, { x, y }] of centres) {
        const left = x - pos[id].w / 2;
        pos[id] = position(id, left, y, viewState.collapsedIds.has(id));
        totalWidth = Math.max(totalWidth, left + metrics.get(id)!.w + 80);
        totalHeight = Math.max(totalHeight, y + pos[id].h / 2 + 80);
      }
      // Tree containment is independent of the relation components used for angular order.
      const members = new Map<string, string[]>();
      for (const id of order.slice().reverse()) {
        const children = childrenOf(id).filter(child => pos[child]);
        if (children.length) members.set(id, [id, ...children.flatMap(child => members.get(child) ?? [child])]);
      }
      const groups = disperseGroupBoundaries(pos, members, options.space);
      return { pos, order, groups, totalWidth, totalHeight };
    }
    const seeds = scatterSeedPositions(state, displayRootId, all, depthOf);
    const nodes = ids.map(id => {
      const m = metrics.get(id)!, saved = surface?.nodeViews?.[id], seed = seeds[id];
      const x = Number.isFinite(saved?.x) ? Number(saved!.x) : seed.x - m.radius;
      const y = Number.isFinite(saved?.y) ? Number(saved!.y) : seed.y;
      return { id, label: uiLabel(state.nodes[id]), parentId: idSet.has(state.nodes[id].parentId || "") ? state.nodes[id].parentId! : undefined,
        x: x + m.w / 2, y, w: m.w, h: m.h };
    });
    const links = Object.values(state.links || {}).filter(e => idSet.has(e.sourceNodeId) && idSet.has(e.targetNodeId))
      .map(e => ({ id: e.id, source: e.sourceNodeId, target: e.targetNodeId }));
    const key = `${LOCAL_MAP_ID || state.rootId}:${displayRootId}`;
    if (key !== disperseForceKey) { commitDispersePositions(); disperseForceKey = key; disperseFitAfterSettle = true; }
    disperseForceSurface = surface;
    const hasSavedPositions = ids.every(id => Number.isFinite(surface?.nodeViews?.[id]?.x) && Number.isFinite(surface?.nodeViews?.[id]?.y));
    if (hasSavedPositions && !rankFlow) disperseFitAfterSettle = false;
    let forceNodes = nodes;
    if (rankFlow) {
      const dag = computeDagRank({ nodeIds: ids, links: Object.values(state.links ?? {}) });
      const targets = rankTargets(nodes, dag.rank, viewState.collapsedIds);
      forceNodes = nodes.map(n => ({ ...n, rankX: targets.get(n.id) }));
      rankCycles = dag.cyclicLinkIds;
    }
    const changed = disperseForce.sync(key, { nodes: forceNodes, links }, new Set([...viewState.collapsedIds].filter(id => idSet.has(id))), scatterAnimationEnabled && !isReadOnlyLink(), !hasSavedPositions && !dispersePauseOnRestore, { repulsion: scatterRepulsion / 100, length: scatterEdgeLength });
    dispersePauseOnRestore = false;
    const snapshot = disperseForce.snapshot()!;
    activeLayoutCache.result.computed = changed ? 1 : 0;
    if (changed) { disperseForceUndoPending = false; }
    const pos: LayoutResult["pos"] = {};
    for (const n of snapshot.nodes) {
      pos[n.id] = position(n.id, n.x - n.w / 2, n.y, n.collapsed);
    }
    visibleNodeIds.clear(); snapshot.nodes.forEach(n => visibleNodeIds.add(n.id));
    const result: LayoutResult = { pos, order: snapshot.nodes.map(n => n.id), groups: snapshot.groups.map(g => ({ ...g, memberIds: g.members })),
      totalWidth: Math.max(800, ...snapshot.nodes.map(n => n.x + n.w / 2 + 80), ...snapshot.groups.map(g => g.x + g.w + 80)),
      totalHeight: Math.max(600, ...snapshot.nodes.map(n => n.y + n.h / 2 + 80), ...snapshot.groups.map(g => g.y + g.h + 80)) };
    startScatterAnimation();
    return result;
  }

  if (mode === "system" && displayRootNode) {
    const surfaceNodes = visibleChildren(displayRootNode);
    const flowCells: Record<string, { col: number; row: number; isReference: boolean }> = {};
    visibleNodeIds.clear();
    visibleNodeIds.add(displayRootId);
    surfaceNodes.forEach((nodeId) => {
      const node = state.nodes[nodeId];
      if (!node) return;
      visibleNodeIds.add(nodeId);
      const nodeStyles = effectiveNodeStyleAttrs(node);
      const label = diagramLabel(node, nodeStyles);
      const previewLayout = buildFlowPreviewLayout(node);
      const metricKey = JSON.stringify([label, isLatexNode(node), node.text, parseNodeComponent(node)?.kind, nodeCardSize(node), previewLayout?.totalWidth, previewLayout?.totalHeight,
        node.extensions?.length ? [node.extensions, node.attributes, currentPaintContexts().key(node)] : null]);
      boxSizes[nodeId] = layoutMetricCache.get(nodeId, metricKey, () => {
        const cardSize = ownNodeMeasure(directMeasureInput(node, VIEWER_TUNING.typography.nodeFont, "tree")) ?? nodeCardSize(node);
        if (cardSize) return cardSize;
        const baseMetric = isLatexNode(node) ? measureLatex(node.text) : measureNodeLabel(label, VIEWER_TUNING.typography.nodeFont);
        return previewLayout ? {
          w: Math.max(baseMetric.w + 28, previewLayout.totalWidth),
          h: Math.max(VIEWER_TUNING.layout.leafHeight + 18, previewLayout.totalHeight),
        } : baseMetric;
      });
      flowCells[nodeId] = { col: flowColOf(node, surfaceNodes.indexOf(nodeId)), row: flowRowOf(node, 0), isReference: isReferenceNode(node) };
    });
    activeLayoutCache.previews.retain(new Set(surfaceNodes));
    options.flowCells = flowCells;
  }

  // Compare only the visible layout inputs. Hidden scopes and unrelated links do
  // not invalidate this result; aliases and System previews contribute metrics.
  const nodeIds = Array.from(visibleNodeIds);
  const localLinks = graphLinks.filter(link => visibleNodeIds.has(link.sourceNodeId) && visibleNodeIds.has(link.targetNodeId));
  const { treeCache: _cache, ...layoutOptions } = options;
  const key = JSON.stringify([mode, layoutOptions,
    nodeIds.map(id => [id, childrenOf(id), boxSizes[id]]), localLinks]);
  if (mode === "radial") {
    return radialViewerLayout(key, { nodeIds, childrenOf, graphLinks: localLinks }, boxSizes, displayRootId);
  }
  return activeLayoutCache.result.get("layout", key, () => layoutPortLayout(
    { nodeIds, childrenOf, graphLinks: localLinks }, boxSizes, mode, options,
  ));
}

function updateMapTitle(): void {
  const appTitle = "M3E";
  if (!map) {
    document.title = appTitle;
    return;
  }

  const scopeId = normalizedCurrentScopeId();
  const scopeNode = map.state.nodes[scopeId];
  const scopeLabel = uiLabel(scopeNode).trim();
  document.title = scopeLabel ? `${appTitle} - ${scopeLabel}` : appTitle;
}

let _renderScheduled = false;
let renderDepth = 0;
let renderAgain = false;
function scheduleRender(): void {
  // MathJax or a font can resolve while this render is still measuring the old widths.
  if (renderDepth > 0) {
    renderAgain = true;
    return;
  }
  if (_renderScheduled) {
    return;
  }
  _renderScheduled = true;
  board.dataset.renderPending = "true";
  requestAnimationFrame(() => {
    _renderScheduled = false;
    try {
      render();
    } finally {
      // Preserve pending state if this render queued another frame.
      if (!_renderScheduled) delete board.dataset.renderPending;
    }
  });
}

let _zoomApplyScheduled = false;
let _zoomApplyShouldSyncDependents = false;
function scheduleApplyZoom(options: ViewportApplyOptions = {}): void {
  _zoomApplyShouldSyncDependents = _zoomApplyShouldSyncDependents || options.syncDependents !== false;
  if (_zoomApplyScheduled) {
    return;
  }
  _zoomApplyScheduled = true;
  requestAnimationFrame(() => {
    _zoomApplyScheduled = false;
    const syncDependents = _zoomApplyShouldSyncDependents;
    _zoomApplyShouldSyncDependents = false;
    applyZoom({ syncDependents });
  });
}

function layoutEdgePath(
  mode: StructuredSurfaceMode,
  parent: LayoutResult["pos"][string],
  child: LayoutResult["pos"][string],
  route: SurfaceEdgeRoute = viewState.surfaceEdgeRoute,
): { d: string; labelX: number; labelY: number; sourceSide: EdgeAnchorSide; targetSide: EdgeAnchorSide } {
  const box = mode === "tree" || mode === "radial" ? treeBoxRect : positionRect;
  const parentRect = box(parent);
  const childRect = box(child);
  const routeStyle: EdgeRouteStyle = route === "straight" || (mode === "radial" && route === "elbow") ? "line" : route === "elbow" ? "orthogonal" : "curve";
  const routed = routeParentChildEdge({
    relation: { kind: "parent-child", parentNodeId: "parent", childNodeId: "child" },
    parentRect,
    childRect,
    childPosition: child,
    surfaceMode: mode as ParentChildSurfaceMode,
    direction: viewState.surfaceLayoutDirection,
    routeStyle,
  });
  const { source, target } = routed.ports;
  return {
    d: routed.path.d,
    labelX: (source.x + target.x) / 2,
    labelY: (source.y + target.y) / 2 - 8,
    sourceSide: source.side,
    targetSide: target.side,
  };
}

function graphLinkPathForRoute(
  source: { x: number; y: number; side?: EdgeAnchorSide },
  target: { x: number; y: number; side?: EdgeAnchorSide },
  route: SurfaceLinkRoute,
  waveOffset = 0,
): string {
  if (route === "straight") {
    return `M ${source.x} ${source.y} L ${target.x} ${target.y}`;
  }
  if (route === "orthogonal") {
    const midX = source.x + (target.x - source.x) * 0.5;
    return roundedOrthogonalPath(source.x, source.y, target.x, target.y, { radius: 9, midX });
  }
  return graphLinkPathWithPorts(
    { x: source.x, y: source.y, side: source.side || "right" },
    { x: target.x, y: target.y, side: target.side || "left" },
    waveOffset,
  );
}

function graphLinkLabelPointForRoute(
  source: { x: number; y: number; side?: EdgeAnchorSide },
  target: { x: number; y: number; side?: EdgeAnchorSide },
  route: SurfaceLinkRoute,
  waveOffset = 0,
): { x: number; y: number } {
  if (route === "straight" || route === "orthogonal") {
    return { x: (source.x + target.x) / 2, y: (source.y + target.y) / 2 };
  }
  return graphLinkLabelPointWithPorts(
    { x: source.x, y: source.y, side: source.side || "right" },
    { x: target.x, y: target.y, side: target.side || "left" },
    waveOffset,
  );
}

function directTheme(): DirectTheme {
  return DIRECT_THEMES[document.documentElement.dataset.theme === "dark" ? "dark" : "light"];
}

function directStyleAttributes(node: TreeNode): Record<string, string | undefined> {
  const style = effectiveNodeStyleAttrs(node);
  const attributes: Record<string, string | undefined> = {};
  if (style.bg) attributes["m3e:bg"] = style.bg;
  if (style.color) attributes["m3e:color"] = style.color;
  if (style.border) attributes["m3e:border"] = style.border;
  if (style.borderStyle) attributes["m3e:border-style"] = style.borderStyle;
  if (style.borderWidth != null) attributes["m3e:border-width"] = String(style.borderWidth);
  if (style.shape) attributes["m3e:shape"] = style.shape;
  if (style.status) attributes["m3e:status"] = style.status;
  if (style.edgeColor) attributes["m3e:edge-color"] = style.edgeColor;
  if (style.edgeStyle) attributes["m3e:edge-style"] = style.edgeStyle;
  if (style.edgeWidth != null) attributes["m3e:edge-width"] = String(style.edgeWidth);
  if (style.confidence != null) attributes["m3e:certainty"] = String(Math.round(style.confidence * 100));
  else if (typeof node.certainty === "number" && node.certainty >= 0) attributes["m3e:certainty"] = String(node.certainty);
  const link = (node.link || "").trim();
  if (link) attributes["link"] = link;
  const styleJson = node.attributes?.["m3e:style"];
  if (styleJson) attributes["m3e:style"] = styleJson;
  return attributes;
}

function currentPaintContexts(): PaintContexts {
  if (paintContexts) return paintContexts;
  const state = map!.state;
  const sigma = sigmaContextFor(state);
  return paintContexts = new PaintContexts({
    state,
    surface: currentSurfaceIsScatterMode() ? "scatter" : "tree",
    now: Date.now(),
    readOnly: isReadOnlyLink(),
    picture: viewState.surfaceViewMode !== "tree",
    label: uiLabel,
    derived: (node) => sigma.defsFor(node).length ? evaluateDerived(state, sigma, node.id) : undefined,
    fieldsOpen: fieldsAreOpen,
    view: (id) => nodePaintViews.get(id),
    unloaded: (id) => Boolean(scopeView.entryChildCount(id)),
  });
}

function directMeasureInput(node: TreeNode, fontSize: number, surface: "tree" | "scatter"): NodePaintInput {
  const formula = isLatexNode(node);
  const text = formula ? (node.text || "") : directNodeLabel(node, surface === "scatter");
  const attributes = directStyleAttributes(node);
  const component = node.attributes?.[NODE_COMPONENT_ATTR];
  if (component) attributes["m3e:component"] = component;
  const viewType = node.attributes?.[LEGACY_VIEW_TYPE_ATTR];
  if (viewType) attributes["m3e:view-type"] = viewType;
  const agent = node.attributes?.["m3e:agent"];
  if (agent) attributes["m3e:agent"] = agent;
  for (const key of extensionAttributeKeys(node.extensions)) attributes[key] = node.attributes?.[key];
  return emptyPaintInput({
    id: node.id,
    text,
    body: node.details || "",
    nodeType: node.nodeType || "text",
    extensions: node.extensions ? [...node.extensions] : [],
    attributes,
    labelLines: splitLabelLines(text),
    fontSize,
    surface,
    isRoot: false,
    zoom: viewState.zoom,
    ...currentPaintContexts().of(node),
  });
}

/** Read once for each drawing of the scene: a colour theme that changes draws the scene again. */
let svgSceneTheme: DirectTheme | null = null;
/** What an extension of this node draws, for a scene that is still SVG. */
function paintedContent(node: TreeNode, place: NodePosition, view: { selected: boolean; primarySelected: boolean }): NodeDrawInput["content"] | null {
  if (!node.extensions?.length) return null;
  const commands = ownDrawing({
    ...directMeasureInput(node, place.fontSize ?? VIEWER_TUNING.typography.nodeFont, "tree"),
    width: place.w, height: place.h, selected: view.selected, primary: view.primarySelected, theme: svgSceneTheme ??= directTheme(),
  });
  return commands && { kind: "paint", svg: paintSvg(commands) };
}

function directAuthoredAgent(node: TreeNode): AgentPaintPayload | null {
  const card = readAgentNode(node);
  if (!card) return null;
  const sprite = petCatalog.some((pet) => pet.id === card.icon)
    ? resolvePetSprite(card.icon, card.lifecycleState, initialLifecycleAnimationMapping, true)
    : undefined;
  return { card, sprite, displayAt: Date.now(), frameTime: performance.now(), zoom: 1, network: false };
}

function directFolderPreview(node: TreeNode, visual: { x: number; y: number; w: number; h: number }, placeH: number): FolderPreviewPayload | null {
  const layout = buildFlowPreviewLayout(node);
  if (!layout || !map) return null;
  const frameH = Math.max(VIEWER_TUNING.layout.nodeHitHeight, placeH) - 12;
  const originX = -14;
  const originY = (visual.h - frameH) / 2;
  const children = layout.childIds.flatMap((childId) => {
    const child = map?.state.nodes[childId];
    const place = layout.positions[childId];
    if (!child || !place) return [];
    return [{
      id: childId,
      label: diagramLabel(child, readNodeStyleAttrs(child.attributes || {}, child.certainty)),
      x: originX + place.x,
      y: originY + place.y,
      w: place.w,
      h: place.h,
      scope: isFolderNode(child),
    }];
  });
  const ids = new Set(children.map((child) => child.id));
  const links = Object.values(map.state.links || {}).flatMap((raw) => {
    const link = normalizeGraphLink(raw);
    const source = map?.state.nodes[link.sourceNodeId];
    const target = map?.state.nodes[link.targetNodeId];
    if (!source || !target || !ids.has(link.sourceNodeId) || !ids.has(link.targetNodeId) || isParentChildPair(source, target)) return [];
    const label = (link.label || link.relationType || "").trim();
    return [{ source: link.sourceNodeId, target: link.targetNodeId, label: label || undefined }];
  });
  return { children, links };
}

function agentLodBand(zoom: number): string {
  return zoom < 0.4 ? "far" : zoom < 0.8 ? "middle" : "near";
}

function repaintDirectIds(ids: Set<string>): void {
  if (!directRequest || !directSnapshot || ids.size === 0) return;
  updateDirectPaint(paintDirectNodes(directRequest, ids), ids);
}

function updateDirectPaint(paint: NonNullable<RenderSnapshot["paintScene"]>, ids: Set<string>): void {
  if (!directSnapshot) return;
  if (isWebGLRendererActive() && webglProjection && webglLastSnapshot) {
    const scene = webglProjection.updateNodePaint(paint, ids);
    if (scene) {
      webglLastSnapshot = { ...webglLastSnapshot, paintScene: scene };
      directSnapshot = { ...directSnapshot, paintScene: scene };
    }
    return;
  }
  if (canvasTiles && paintCanvas && !paintCanvas.hidden) {
    canvasTiles.updateNodes(paint, ids);
    directSnapshot = { ...directSnapshot, paintScene: canvasTilesScene() };
  } else if (directSnapshot.paintScene) {
    // fit can run before either presenter exists. Retain the corrected paint for activation.
    directSnapshot = { ...directSnapshot, paintScene: replaceNodePaint(directSnapshot.paintScene, paint, ids) };
  }
}

function canvasTilesScene(): NonNullable<RenderSnapshot["paintScene"]> {
  return canvasTiles?.scene() ?? directSnapshot?.paintScene ?? { commands: [] };
}

function syncAgentLodBand(): void {
  const band = agentLodBand(viewState.zoom);
  if (canvas.dataset.directPaint !== "1" || !directRequest) {
    paintedAgentBand = band;
    return;
  }
  // An authored card keeps its near detail across ordinary zoom. Only a NETWORK card follows the camera.
  const networkIds = new Set<string>();
  for (const node of directRequest.nodes) {
    if (!node.agent?.network) continue;
    node.agent.zoom = viewState.zoom;
    networkIds.add(node.id);
  }
  if (band === paintedAgentBand) return;
  paintedAgentBand = band;
  repaintDirectIds(networkIds);
}

let ordinaryOverview = false;
function syncDetailsIndicatorZoom(): void {
  const visible = detailsIndicatorVisible(viewState.zoom);
  const band = visible ? "visible" : "hidden";
  canvas.dataset.detailsIndicators = band;
  if (canvas.dataset.directPaint !== "1" || !directRequest) return;
  const repaint = syncDetailsIndicatorNodes(directRequest.nodes, viewState.zoom);
  const nextOverview = overviewBand(viewState.zoom, ordinaryOverview);
  if (nextOverview !== ordinaryOverview) {
    ordinaryOverview = nextOverview;
    for (const n of directRequest.nodes) { n.overview = nextOverview; repaint.add(n.id); }
  }
  repaintDirectIds(repaint);
  const changed = new Set<string>();
  const commands: PaintCommand[] = [];
  for (const edge of directRequest.edges) {
    if (!edge.hasDetails) continue;
    const previous = detailsIndicatorVisible(edge.zoom ?? 1);
    edge.zoom = viewState.zoom;
    if (previous === visible) continue;
    changed.add(edgePaintOwner(edge));
    commands.push(...edgeCommands(edge, directRequest.surface, directRequest.theme));
  }
  if (changed.size) updateDirectPaint({ commands }, changed);
}

function startAgentFrames(): void {
  if (agentFrameHandle) cancelAnimationFrame(agentFrameHandle);
  agentFrameHandle = 0;
  if (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const tick = (): void => {
    agentFrameHandle = 0;
    if (canvas.dataset.directPaint !== "1" || !directRequest) return;
    const now = performance.now();
    const ids = new Set<string>();
    for (const node of directRequest.nodes) {
      const sprite = node.agent?.sprite;
      if (!node.agent || node.agent.network || !sprite?.animate || sprite.gridStatus !== "visually-verified-regions" || (sprite.sourceFrames?.length || 0) < 2) continue;
      node.agent.frameTime = now;
      ids.add(node.id);
    }
    if (!ids.size) return;
    repaintDirectIds(ids);
    agentFrameHandle = requestAnimationFrame(tick);
  };
  agentFrameHandle = requestAnimationFrame(tick);
}

function directAlias(node: TreeNode): "none" | "read" | "write" | "broken" {
  if (!isAliasNode(node)) return "none";
  if (isBrokenAlias(node)) return "broken";
  return aliasAccess(node) === "write" ? "write" : "read";
}

function directLock(id: string): "none" | "self" | "other" {
  const nodeLock = scopeLockMap.get(id);
  if (!nodeLock) return "none";
  return nodeLock.entityId === collabEntityId ? "self" : "other";
}

function directCollapsedCount(node: TreeNode): number | undefined {
  const entered = scopeView.entryChildCount(node.id);
  if (entered) return entered;
  if (viewState.collapsedIds.has(node.id) && (node.children || []).length > 0) return Math.max(1, countHiddenDescendants(node.id));
  return undefined;
}

function directAnnotations(state: AppState): DirectAnnotation[] {
  const scopeId = normalizedCurrentScopeId();
  const list: DirectAnnotation[] = [];
  for (const annotation of Object.values(state.annotations || {})) {
    if (annotation.scopeId && annotation.scopeId !== scopeId) continue;
    if (annotation.kind === "pen") {
      list.push({ id: annotation.id, kind: "pen", d: annotation.d, stroke: annotation.stroke, strokeWidth: annotation.strokeWidth, opacity: annotation.opacity });
    } else if (annotation.kind === "text") {
      list.push({ id: annotation.id, kind: "text", text: annotation.text, x: annotation.x, y: annotation.y, fill: annotation.fill, fontSize: annotation.fontSize });
    }
  }
  if (penDraft && penDraft.scopeId === scopeId && penDraft.d) {
    list.push({ id: "draft", kind: "pen", d: penDraft.d, stroke: penDraft.stroke, strokeWidth: penDraft.strokeWidth, opacity: penDraft.opacity });
  }
  return list;
}

function directNodeLabel(node: TreeNode, scatter: boolean): string {
  const styles = effectiveNodeStyleAttrs(node);
  if (scatter) {
    const base = scatterDisplayLabel(node);
    return styles.icon ? `${styles.icon} ${base}` : base;
  }
  return diagramLabel(node, styles);
}

function fieldsAreOpen(id: string): boolean {
  return viewState.surfaceViewMode === "tree" && fieldTreeOpen.has(id) && !viewState.collapsedIds.has(id);
}

function fieldWorldToClient(point: { x: number; y: number }): { x: number; y: number } {
  const screen = worldToScreen(point, { x: viewState.cameraX, y: viewState.cameraY, zoom: viewState.zoom });
  const rect = (webglCanvas ?? board).getBoundingClientRect();
  return { x: screen.x + rect.left, y: screen.y + rect.top };
}

function activeFieldEditor(): FieldEditor {
  if (!fieldEditorInstance) {
    fieldEditorInstance = createFieldEditor(document.body, {
      worldToClient: fieldWorldToClient,
      readOnly: isReadOnlyLink,
      onOpenChange: syncViewerKeyboardMode,
      onCommit: ({ nodeId, key, owner, editor }, control) => {
        if (!map?.state.nodes[nodeId]) {
          const written = editor === "string" ? `書いていた文：${control}` : "";
          setStatus(`編集していた node がもうこの画面に無いので、書き込めませんでした。${written}`, true, 20_000);
        } else if (key === ROW_TITLE) applyNodeTextEdit(nodeId, control, "node-text", owner);
        else commitNodeField(nodeId, key, control, owner);
      },
      onUnreadable: ({ editor }) =>
        setStatus(`${editor === "time" ? "日付が最後まで入っていない（年は 4 桁）" : "数として読めない"}ので、値は変えていません。`, true),
      onToggle: () => {
        const current = fieldEditorInstance?.current();
        if (current && !current.owner) toggleFieldForm(current.nodeId);
      },
    });
  }
  return fieldEditorInstance;
}

/** Nodes that a reference field can name: those that carry one of these extensions. */
function nodesCarrying(extensionNames: readonly string[]): Array<{ id: string; name: string }> {
  if (!map) return [];
  const choices: Array<{ id: string; name: string }> = [];
  for (const node of Object.values(map.state.nodes)) {
    if (isAliasNode(node) || !extensionNames.some((name) => carriesExtensionName(node.extensions, name))) continue;
    const label = uiLabel(node).trim();
    choices.push({ id: node.id, name: !label || label === node.id ? NAMELESS : label });
  }
  choices.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  return choices;
}

/** Runs an edit made in the box of a node, and leaves that box where it was on the screen. */
function keepInPlace(nodeId: string, edit: () => void): void {
  const before = nodeViewportAnchor(nodeId);
  edit();
  preserveNodeViewportAnchor(nodeId, before);
}

/** `owner` is the node in whose box the field was edited, when that is another node. */
function commitNodeField(nodeId: string, key: string, control: string, owner = nodeId): void {
  if (!map || isReadOnlyLink()) return;
  const node = map.state.nodes[nodeId];
  if (!node) return;
  const shown = directFields.find((field) => field.nodeId === nodeId && field.key === key);
  if (shown && shown.control === control) return;
  const painter = fieldPainter(key);
  if (!painter?.writeField) return;
  const current = node.attributes?.[key];
  const stored = painter.writeField(key, control, current);
  if (stored === current) return;
  if (stored === null && (current === undefined || current === "")) return;
  pushUndoSnapshot({ nodes: [nodeId] }, ["attributes"]);
  const attrs = ensureNodeAttributes(node);
  if (stored === null) delete attrs[key];
  else attrs[key] = stored;
  keepInPlace(owner, () => touchDocument(false, { nodes: [nodeId] }));
}

function drawnField({ nodeId, key, owner }: Pick<FieldEditTarget, "nodeId" | "key" | "owner">): DecoratedField | undefined {
  return directFields.find((item) => item.nodeId === nodeId && item.key === key && item.owner === owner);
}

function openNodeField(nodeId: string, key: string, owner?: string): void {
  if (isReadOnlyLink()) return;
  // What is still being edited is written first, since that can move this field.
  fieldEditorInstance?.commit();
  const field = drawnField({ nodeId, key, owner });
  if (!field) return;
  activeFieldEditor().open({
    nodeId,
    key,
    owner,
    editor: field.editor,
    control: field.control,
    options: field.options,
    optionLabels: field.optionLabels,
    choices: field.refExtensions ? nodesCarrying(field.refExtensions) : undefined,
    noChoice: field.noChoice,
    anchor: field,
    fontSize: field.fontSize,
  });
}

/**
 * After a drawing the open editor goes to where its field stands now. A field that is not drawn any more, also
 * because its node is gone, leaves the editor where it was: nobody but the writer ends what is being typed.
 */
function followEditedField(): void {
  const edited = fieldEditorInstance?.current();
  if (!edited) return;
  const field = drawnField(edited);
  const place = edited.key === ROW_TITLE ? rowTitlePlace(edited.owner!, edited.nodeId) : field && { anchor: field, fontSize: field.fontSize };
  if (place) fieldEditorInstance!.follow(place);
}

/** `edited` is the field whose edit goes on in the other form. */
function toggleFieldForm(nodeId: string, edited = fieldEditorInstance?.current() ?? null): void {
  if (!map || viewState.surfaceViewMode !== "tree") return;
  const node = map.state.nodes[nodeId];
  if (!node) return;
  const painter = resolvePainter({
    extensions: node.extensions,
    nodeType: node.nodeType || "text",
    isRoot: nodeId === currentScopeRootId(),
    surface: "tree",
  });
  if (!painter.fields) return;
  fieldEditorInstance?.commit();
  if (fieldTreeOpen.has(nodeId)) fieldTreeOpen.delete(nodeId);
  else fieldTreeOpen.add(nodeId);
  keepInPlace(nodeId, render);
  if (edited?.nodeId === nodeId && !edited.owner) openNodeField(nodeId, edited.key);
}

/** Changes how this page shows a node. Nothing is saved. */
function showNodeView(nodeId: string, name: string, value: string): void {
  nodePaintViews.set(nodeId, { ...nodePaintViews.get(nodeId), [name]: value });
  keepInPlace(nodeId, render);
}

/** Key of the field editor's session while it edits the text of a row's node. */
const ROW_TITLE = "$text";

function rowIds(listId: string): string[] {
  return directRequest?.nodes.find((node) => node.id === listId)?.rows?.rows.map((row) => row.nodeId) ?? [];
}

function rowPart(listId: string, nodeId: string): DirectPart | undefined {
  return directParts.find(({ owner, act }) => owner === listId && act.kind === "select" && act.nodeId === nodeId);
}

/** The row the keys follow. Undo and redo choose a node by themselves: while the list shows it, that is still its row. */
function currentRow(): { listId: string; nodeId: string; index: number } | null {
  if (!rowCursor || viewState.surfaceViewMode !== "tree" || !directRequest?.nodes.some((node) => node.id === rowCursor!.listId)) return null;
  const { listId } = rowCursor, nodeId = viewState.selectedNodeId;
  if (rowCursor.nodeId === nodeId) return { listId, nodeId, index: rowCursor.index };
  const index = rowIds(listId).indexOf(nodeId);
  return index < 0 ? null : { listId, nodeId, index };
}

/** The list is selected only because its last row went away. Nobody chose it. */
function ranOutOfRows(): boolean {
  return Boolean(rowCursor && !rowCursor.nodeId && rowCursor.listId === viewState.selectedNodeId);
}

/** The scene box of the chosen row, up to the end of its title. What opens beside a selected node opens there. */
function currentRowBox(): { x: number; y: number; w: number; h: number } | null {
  const row = currentRow();
  const part = row && rowPart(row.listId, row.nodeId);
  const list = row && directRequest?.nodes.find((node) => node.id === row.listId)?.visual;
  if (!part || part.act.kind !== "select" || !list) return null;
  const { label } = part.act;
  return { x: part.x, y: part.y, w: list.x + label.x + label.w - part.x, h: part.h };
}

function selectRow(listId: string, nodeId: string, keys: { toggle: boolean; range: boolean }): void {
  const ids = rowIds(listId);
  if (keys.range) setRangeSelection(nodeId, ids);
  else selectByPointerModifiers(nodeId, keys);
  // A task behind the foot line has no place among the rows.
  rowCursor = { listId, nodeId, index: Math.max(0, ids.indexOf(nodeId)) };
}

function moveRow(row: { listId: string; nodeId: string; index: number }, direction: -1 | 1, extend: boolean): void {
  const at = rowIds(row.listId).indexOf(row.nodeId);
  // A task that was finished may have left the list. The one that took its place is then the next one down.
  selectRowAt(row.listId, at >= 0 ? at + direction : row.index + Math.min(0, direction), extend);
}

/** Selects the row at a place, or the nearest one there is. An empty list is selected itself. */
function selectRowAt(listId: string, index: number, extend = false): void {
  const ids = rowIds(listId);
  const nodeId = ids[Math.min(ids.length - 1, Math.max(0, index))];
  if (!nodeId) {
    selectNode(listId);
    rowCursor = { listId, index: 0 };
    return;
  }
  selectRow(listId, nodeId, { toggle: false, range: extend });
  const part = rowPart(listId, nodeId);
  if (!part) return;
  const { left, right } = activeSafeViewport();
  const top = viewState.cameraY + part.y * viewState.zoom;
  // Rows can be wider than the window. Moving along them never moves the map sideways.
  nudgeRectIntoView({ left, right, top, bottom: top + part.h * viewState.zoom });
}

/** Where a list shows the text of a row's node. */
function rowTitlePlace(listId: string, nodeId: string): FieldPlace | undefined {
  const part = rowPart(listId, nodeId);
  const box = directRequest?.nodes.find((node) => node.id === listId)?.visual;
  if (!box || part?.act.kind !== "select") return undefined;
  const { x, y, w, lineHeight, fontSize } = part.act.label;
  return { anchor: { x: box.x + x, y: box.y + y, w, h: lineHeight }, fontSize };
}

/** Edits the text of a row's node where the row shows it. */
function editRowTitle(listId: string, nodeId: string): void {
  if (isReadOnlyLink()) return;
  fieldEditorInstance?.commit();
  const node = map?.state.nodes[nodeId], place = rowTitlePlace(listId, nodeId);
  if (!node || !place) return;
  activeFieldEditor().open({
    nodeId, key: ROW_TITLE, owner: listId, editor: "string", escapeKeeps: true, ...place,
    control: editInputForMarkdownLinkNode({ text: node.text || "", link: node.link || "", attributes: node.attributes || {} }),
  });
}

/** Goes to a node where it stands in the tree: opens what hides it, selects it, and brings it to the middle. */
function revealNode(nodeId: string): void {
  if (!map?.state.nodes[nodeId]) return;
  const { nodes, rootId } = map.state;
  const scopeId = edgeScopeRootOf(nodes, rootId, nodeId) || rootId;
  if (scopeId !== normalizedCurrentScopeId()) EnterScopeCommand(scopeId);
  // Up to the scope's own root: that one can be folded too, and often is when it draws the list.
  for (let id: string | null = nodeId; id && id !== scopeId;) {
    id = nodes[id]?.parentId ?? null;
    if (id) viewState.collapsedIds.delete(id);
  }
  setSingleSelection(nodeId, false);
  render();
  centerOnNode(nodeId);
  focusBoard(board);
}

function decorateDirectFields(layout: LayoutResult, request: DirectSceneRequest): void {
  const inputs = new Map(request.nodes.map((node) => [node.id, { painter: resolvePainter(node), node }]));
  const decorated = layoutFieldHits({
    nodes: request.nodes,
    leads: layout.leads,
    fieldsOpen: fieldsAreOpen,
    regionsFor: (id) => {
      const { painter, node } = inputs.get(id)!;
      return painter.fields?.(paintInputFor(node)) ?? null;
    },
    rowRegionsFor: (id) => {
      const { painter, node } = inputs.get(id)!;
      return painter.rowFields?.(paintInputFor(node)) ?? null;
    },
  });
  directFields = decorated.fields;
  directToggles = decorated.toggles;
  const painted = decorated.fields.filter((field) => !field.owner && fieldsAreOpen(field.nodeId));
  if (painted.length) request.fields = painted;
  if (decorated.toggles.length) request.toggles = decorated.toggles;
}

/** Tree and Disperse paint from layout. The SVG scene is cleared and not rebuilt. */
function renderDirectSurface(state: AppState, layout: LayoutResult, displayRootId: string): boolean {
  const scatter = currentSurfaceIsScatterMode();
  if (viewState.surfaceViewMode !== "tree" && !scatter) {
    canvas.dataset.directPaint = "0";
    delete canvas.dataset.directSurface;
    canvas.dataset.svgSceneBuilt = "1";
    directSnapshot = null;
    directRequest = null;
    Object.assign(board, { nodePresentation: undefined });
    directSelection = null;
    directCollapseHits = [];
    directFields = [];
    directToggles = [];
    directParts = [];
    directRowHits = [];
    if (agentFrameHandle) cancelAnimationFrame(agentFrameHandle);
    agentFrameHandle = 0;
    hideCanvasPaint();
    return false;
  }
  syncThinkingModeUi();
  installLabelMeasurer();
  canvas.dataset.directPaint = "1";
  canvas.dataset.directSurface = scatter ? "scatter" : "tree";
  canvas.dataset.svgSceneBuilt = "0";
  displayScripts.enter(WORKSPACE_ID, LOCAL_MAP_ID);
  scriptPaint.reset(state, appliedRules);
  viewerFilter.enterMap(LOCAL_MAP_ID);
  const structuredMode = structuredSurfaceMode() || "tree";
  const pos = layout.pos;
  const filteredOut = (id: string, kind: "node" | "link" = "node"): boolean => {
    const { result } = viewerFilter.getSnapshot();
    return result.active && !(kind === "link" ? result.links : result.nodes).has(id);
  };
  const request = collectDirectScene({
    stateNodes: state.nodes,
    links: state.links || {},
    layout,
    scatter,
    displayRootId,
    theme: directTheme(),
    selectedIds: viewState.selectedNodeIds,
    primaryId: viewState.selectedNodeId,
    dropTargetId: dropReceiverId(),
    collapsedIds: viewState.collapsedIds,
    selectedLinkId: selectedGraphLinkId,
    nodeHitHeight: VIEWER_TUNING.layout.nodeHitHeight,
    label: (node) => directNodeLabel(node, scatter),
    inScope: isNodeInScope,
    runtime: (id) => orreryNetwork.isRuntimeNode(id),
    parentChild: isParentChildPair,
    scatterRenderId: (id) => scatterRenderNodeIdFor(state, id, pos),
    normalizeLink: normalizeGraphLink,
    portal: isScopePortalNode,
    alias: directAlias,
    lock: directLock,
    badge: nodeBadge,
    collapsedCount: directCollapsedCount,
    styleAttributes: directStyleAttributes,
    scriptNode: (id) => scriptPaint.node(id),
    scriptEdge: (source, target, linkId) => scriptPaint.edge(source, target, linkId),
    dimmed: (id, kind = "node") => {
      if (kind === "node" && state.nodes[id] && currentPaintContexts().of(state.nodes[id]!)?.rows) return false;
      return filteredOut(id, kind);
    },
    parentPath: (parent, child) => {
      const routed = layoutEdgePath(structuredMode, parent, child);
      return { d: routed.d, labelX: routed.labelX, labelY: routed.labelY, sourceSide: routed.sourceSide, targetSide: routed.targetSide };
    },
    linkEnds: (source, target, link) => edgeEndsForGraphLink(source, target, link, 0, "tree"),
    linkPath: (source, target, wave) => graphLinkPathForRoute(source, target, viewState.surfaceLinkRoute, wave),
    linkLabel: (source, target, wave) => graphLinkLabelPointForRoute(source, target, viewState.surfaceLinkRoute, wave),
    scatterLine: scatterLineEndpoints,
    onGraph: (key, link, source, target) => lineSelection.graph(key, link, source, target),
    onParent: (parent, child) => lineSelection.parent(parent, child),
    annotations: directAnnotations(state),
    fieldContext: (node) => {
      const context = currentPaintContexts().of(node);
      return context?.rows ? { ...context, rows: markRows(context.rows, (id) => viewState.selectedNodeIds.has(id), filteredOut) } : context;
    },
    zoom: viewState.zoom,
    derived: (node) => {
      const sigma = sigmaContextFor(state);
      return sigma.defsFor(node).length ? evaluateDerived(state, sigma, node.id) : undefined;
    },
    agentPaint: (node) => orreryNetwork.agentPaint(node.id) ?? directAuthoredAgent(node),
    preview: (id, visual, placeH) => directFolderPreview(state.nodes[id]!, visual, placeH),
    tableChildren: (id) => {
      const parent = state.nodes[id];
      return parent ? directTableViewChildren(parent, state.nodes) : [];
    },
    children: (id) => {
      const parent = state.nodes[id];
      if (!parent) return [];
      const visible = visibleChildren(parent);
      const extra = (parent.children || []).filter((child) => orreryNetwork.isRuntimeNode(child) && !visible.includes(child));
      return extra.length ? [...visible, ...extra] : visible;
    },
  });
  for (const edge of request.edges) {
    edge.hasDetails = edge.kind === "graph-link" && Boolean(detailsForEdge(edge.id));
    edge.zoom = viewState.zoom;
  }
  decorateDirectFields(layout, request);
  lineSelection.finish();
  const relation = lineSelection.relationPaint();
  const endpoints = new Set(relation.nodeIds);
  for (const node of request.nodes) node.relationEndpoint = endpoints.has(node.id);
  if (relation.groupId) {
    const group = request.groups.find((item) => item.id === relation.groupId);
    if (group) group.selected = true;
  }
  if (relation.selectedKey) {
    const edge = request.edges.find((item) => item.id === relation.selectedKey);
    if (edge) edge.selected = true;
  }
  if (scatter) request.guide = lineSelection.guideLine();
  if (scatter && rankFlow) for (const edge of request.edges) {
    if (rankCycles.has(edge.id)) { edge.color = request.theme.accent; edge.dash = [5, 3]; }
  }
  directSelection = scatter ? new DirectSelection(request, currentDisperseOptions().neighbourEmphasis) : null;
  directSelection?.update(viewState.selectedNodeId, navigationTarget, new Set());
  if (liveNetwork) {
    for (const edge of request.edges) {
      if (!edge.label) {
        edge.width = Math.min(1.5, edge.width);
        edge.color = request.theme.nodeLine;
      }
      // Keep the arrowhead within the 16px clearance of a portrait name,
      // even when neighbour emphasis widens the line.
      edge.markerWidth = Math.min(edge.width, 2.4);
      if (!edge.label || edge.labelY == null) continue;
      edge.color = request.theme.line;
      edge.labelCaption = liveNetwork.caption;
      edge.labelBackground = true;
      const a = directSelection?.nodes.get(edge.sourceNodeId)?.visual;
      const b = directSelection?.nodes.get(edge.targetNodeId)?.visual;
      // Centre the two lines between portraits, away from either arrowhead.
      // On a horizontal link the full label needs clearance above both faces.
      if (a && b) edge.labelY = Math.abs(a.y - b.y) < a.h / 2
        ? Math.min(a.y, b.y) - 26
        : (a.y + b.y) / 2 + (a.h + b.h) / 4 + 12;
      const box = edgeLabelBox(edge);
      if (box) edge.labelY += clearNetworkLabel(box, request.nodes.map(n => n.visual));
    }
    // Keep the latest message above crossing paths, including the other
    // destinations of a multicast. Preserve order among unlabelled edges.
    const index = request.edges.findIndex(edge => edge.labelBackground);
    if (index >= 0) request.edges.push(request.edges.splice(index, 1)[0]!);
  }
  const placements = placeEdgeDetailsIndicators(request.edges, request.nodes.flatMap(node => [node.hit, ...(node.hasDetails ? [indicatorRect(node.visual)] : [])]));
  for (const edge of request.edges) edge.indicator = placements.get(edge.id) ?? null;
  ordinaryOverview = overviewBand(viewState.zoom, ordinaryOverview);
  for (const n of request.nodes) {
    n.overview = ordinaryOverview;
    if (n.body) prepareDiagram(n, scheduleRender);
  }
  request.extraCommands = orreryNetwork.paintChrome(request.theme);
  const built = buildDirectScene(request);
  const presentation = built.presentation;
  if (liveNetwork && presentation) {
    const describe = presentation.detailsFor.bind(presentation);
    presentation.detailsFor = id => {
      const link = request.edges.find(edge => edge.id === id);
      const name = (nodeId: string) => state.nodes[nodeId]?.text ?? "";
      const info = link ? { title: `${name(link.sourceNodeId)} と ${name(link.targetNodeId)}`, fields: [] } : describe(id);
      if (!info) return undefined;
      const lines = liveNetwork.entries(id);
      return { ...info, fields: [...info.fields, ...lines.map((line, i): [string,string] =>
        [i === 0 ? "最新" : "履歴 " + i, line])] };
    };
  }
  Object.assign(board, { nodePresentation: presentation });
  directSnapshot = built.snapshot;
  directSceneGeneration += 1;
  directRequest = request;
  directCollapseHits = built.collapseHits;
  directRowHits = built.rowHits;
  directParts = built.parts;
  followEditedField();
  // The SVG scene is empty, so the filter reads the nodes and graph links that were painted.
  const paintedIds = new Set(request.nodes.flatMap((node) => [node.id, ...(node.rows?.rows.map((row) => row.nodeId) ?? [])]));
  viewerFilter.setScene(LOCAL_MAP_ID, {
    nodes: [...paintedIds].flatMap((id) => {
      const source = state.nodes[id];
      return source ? [{ id: source.id, attributes: source.attributes }] : [];
    }),
    links: request.edges.flatMap((edge) => {
      if (edge.kind !== "graph-link") return [];
      const link = state.links?.[edge.id];
      return link ? [{ ...link, sourceNodeId: edge.sourceNodeId, targetNodeId: edge.targetNodeId }] : [];
    }),
  });
  paintedAgentBand = agentLodBand(viewState.zoom);
  startAgentFrames();
  retainedSvgScene.update(canvas, [], true);
  const bounds = built.snapshot.bounds;
  contentMinX = bounds.minX;
  contentMinY = bounds.minY;
  contentWidth = Math.max(1, bounds.maxX - bounds.minX);
  contentHeight = Math.max(1, bounds.maxY - bounds.minY);
  canvas.setAttribute("width", String(contentWidth));
  canvas.setAttribute("height", String(contentHeight));
  canvas.setAttribute("viewBox", `${contentMinX} ${contentMinY} ${contentWidth} ${contentHeight}`);
  webglPaintedSelection = new Set(viewState.selectedNodeIds);
  webglPaintedPrimary = viewState.selectedNodeId;
  webglPaintedLink = selectedGraphLinkId;
  paintedDragNodes.clear();
  if (viewState.dragState) paintedDragNodes.add(viewState.dragState.sourceNodeId);
  if (dropReceiverId()) paintedDragNodes.add(dropReceiverId()!);
  board.dataset.renderRevision = String(renderRevision);
  board.dataset.editWork = JSON.stringify({ incremental: false, measured: layoutMetricCache.computed,
    layouts: activeLayoutCache.result.computed, branches: treeSpanCache.computed, nodes: request.nodes.length, edges: request.edges.length, fragments: 0 });
  if (webglSurfaceSupported()) {
    hideCanvasPaint();
    if (!(webglRendererActive && publishActiveWebGLScene())) scheduleWebGLProjectionActivation();
    else if (webglActivationFrame !== null) webglNeedsPresent = true;
  } else {
    deactivateWebGLProjection();
    showCanvasPaint();
    applyZoom();
  }
  const version = map?.version ?? "n/a";
  const savedAt = map?.savedAt ?? "n/a";
  const nodeCount = Object.keys(state.nodes).length;
  const linkCount = request.edges.filter((edge) => edge.kind === "graph-link").length;
  const annotationCount = Object.keys(state.annotations || {}).length;
  const selected = state.nodes[viewState.selectedNodeId];
  const linkSourceLabel = viewState.linkSourceNodeId && state.nodes[viewState.linkSourceNodeId]
    ? uiLabel(state.nodes[viewState.linkSourceNodeId]!)
    : "none";
  const moveNodes = Array.from(viewState.reparentSourceIds)
    .map((nodeId) => state.nodes[nodeId])
    .filter((node): node is TreeNode => Boolean(node));
  metaEl.dataset.selectedNodeId = selected?.id || "";
  metaEl.dataset.selectedLinkId = liveNetwork && selectedGraphLinkId || "";
  metaEl.dataset.selectedNodeLabel = selected ? uiLabel(selected) : "";
  metaEl.dataset.scopeId = normalizedCurrentScopeId();
  metaEl.dataset.mapId = LOCAL_MAP_ID;
  renderedMetaPrefix = `workspace: ${WORKSPACE_LABEL} (${WORKSPACE_ID}) | map: ${MAP_LABEL} (${LOCAL_MAP_ID}) | slug: ${MAP_SLUG} | cloud: ${CLOUD_MAP_ID} | version: ${version} | savedAt: ${savedAt} | nodes: ${nodeCount} | links: ${linkCount} | annotations: ${annotationCount} | scope: ${normalizedCurrentScopeId()}`;
  renderedMetaSuffix = ` | link-source: ${linkSourceLabel} | move-node: ${moveNodes.length > 0 ? `${moveNodes.length} selected` : "none"}`;
  syncNodeSelectionPresentation();
  updateScopeMeta();
  updateScopeSummary();
  updateMapTitle();
  renderLinearPanel();
  // An active projection is published above without the activation step that also placed the memo panel.
  syncLinearPanelPosition();
  patchDocumentScene = () => false;
  return true;
}

function render(incremental = false): void {
  renderDepth += 1;
  const metricStartedAt = performance.now();
  try {
    renderScene(incremental);
  } finally {
    renderUpdateMetrics.record("render", performance.now() - metricStartedAt);
    renderDepth -= 1;
    if (renderDepth === 0) {
      // Selection refresh skips its own handle write while this render is queued.
      // Publish the handle from the scene that just landed, or the frame moves alone.
      syncNodeResizeHandle();
      if (renderAgain) {
        renderAgain = false;
        scheduleRender();
      }
    }
  }
}

let paintedDay = "";
/** Words such as 「あす」 turn at midnight, also on a page that nobody touches or that slept through it. */
function refreshAfterMidnight(): void {
  if (map && paintedDay && paintedDay !== new Date().toDateString()) scheduleRender();
}
function awaitMidnight(): void {
  const midnight = new Date();
  midnight.setHours(24, 0, 1, 0);
  window.setTimeout(() => { refreshAfterMidnight(); awaitMidnight(); }, midnight.getTime() - Date.now());
}
awaitMidnight();
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") refreshAfterMidnight(); });

function renderScene(incremental: boolean): void {
  patchDocumentScene = null; retainedTree = null;
  paintContexts = null;
  paintedDay = new Date().toDateString();
  if (map) { agentNodePresence.change(map.state, undefined, true); aliasIndex.change(map.state,undefined,true); }
  scopeView.guardScope();
  prepareConcretenessView();
  board.dataset.concretenessLevel = String(viewState.concretenessLevel);
  activeLayoutCache = scopeLayoutCaches.get(JSON.stringify([LOCAL_MAP_ID, map?.state.rootId, currentScopeRootId(), viewState.surfaceViewMode, viewState.concretenessLevel]));
  layoutMetricCache = activeLayoutCache.metrics;
  treeSpanCache = activeLayoutCache.spans;
  layoutMetricCache.begin();
  activeLayoutCache.result.begin();
  treeSpanCache.computed = 0;
  if (!laneView.prepare()) return;
  const scope = map ? normalizedCurrentScopeId() : "";
  if (scope !== fitCycleScope) {
    resetFitCycle();
    fitCycleScope = scope;
  }
  renderRevision++;
  nodeSvgCache.begin(!incremental);
  edgeSvgCache.begin(!incremental);
  incrementalProjection = incremental;
  updateModeBadge();
  if (!map) {
    syncAgentActivity();
    syncThinkingModeUi();
    syncNodeComponentUi();
    updateScopeMeta();
    updateScopeSummary();
    metaEl.textContent = "No data loaded";
    (canvas as Element).innerHTML = "";
    updateMapTitle();
    renderLinearPanel();
    syncLinearPanelPosition();
    return;
  }

  normalizeSelectionState();

  const state = orreryNetwork.readView(map.state);
  installLabelMeasurer();
  svgSceneTheme = null;
  if (!viewState.currentScopeRootId || !state.nodes[viewState.currentScopeRootId]) {
    viewState.currentScopeRootId = state.rootId;
  }
  const layout = orreryNetwork.extendLayout(buildLayout(map.state));
  lastLayout = layout;
  nodeDrawInputs.clear();
  nodeAuxMarkup.clear();
  visibleOrder = layout.order.filter((id) => !orreryNetwork.isRuntimeNode(id));
  _linearPanelLayoutDirty = true;
  const displayRootId = laneView.displayRootId();
  const displayRootNode = state.nodes[displayRootId];
  const flowSurface = currentSurfaceIsFlowMode();
  const scatterSurface = currentSurfaceIsScatterMode();
  const structuredMode = structuredSurfaceMode() || "tree";
  const rootlessSurface = flowSurface || scatterSurface || Boolean(layout.lane);
  const scatterNodeRenderable = (nodeId: string): boolean =>
    !scatterSurface || nodeId !== displayRootId;

  const stableScene = new StableScenePatch(layout);
  const paintDependency = (id: string) => JSON.stringify([state.nodes[id]?.parentId, effectiveNodeStyleAttrs(state.nodes[id]), state.nodes[id]?.targetNodeId]);
  const pos = layout.pos;
  lineSelection.begin(layout, `${LOCAL_MAP_ID}:${scope}:${viewState.concretenessLevel}`);
  if (renderDirectSurface(state, layout, displayRootId)) return;
  const nodeExtents = new SceneBounds();
  let maxX = VIEWER_TUNING.layout.minCanvasWidth, maxY = VIEWER_TUNING.layout.minCanvasHeight;
  const extent = (id: string, output = { maxX: 0, maxY: 0 }) => nodeExtents.set(id, {x:0,y:0,
    width:Math.max(pos[id].x+pos[id].w+VIEWER_TUNING.layout.nodeRightPad,output.maxX),
    height:Math.max(pos[id].y+pos[id].h+VIEWER_TUNING.layout.nodeBottomPad,output.maxY)});
  const sceneExtent = () => [Math.max(maxX,layout.totalWidth,nodeExtents.box?.width || 0),
    Math.max(maxY,layout.totalHeight+VIEWER_TUNING.layout.topPad+VIEWER_TUNING.layout.canvasBottomPad,nodeExtents.box?.height || 0)] as const;
  let defs = "<defs>";
  let surfaceFrames = laneFrames(layout, escapeXml, viewState.selectedNodeIds, id => Boolean(detailsPreviewForNode(id)));
  let disperseGroups = "";
  let edges = "";
  let graphLinks = "";
  let graphLinkHits = "";
  let overlays = "";
  const linePortOverlays: Array<{ id: string; svg: string }> = [];
  const detailMarks: Array<{ id: string; d: string; label: string; labelX: number; labelY: number }> = [];
  let annotations = "";
  const nodeParts: Array<[string, string]> = [];
  const edgeParts: Array<[string, string]> = [];

  if (scatterSurface) {
    layout.groups?.forEach((group) => {
      if (!Number.isFinite(group.x + group.y + group.w + group.h) || group.w <= 0 || group.h <= 0) {
        return;
      }
      disperseGroups += `<rect class="disperse-group" data-group-id="${escapeXmlAttr(group.id)}" x="${group.x}" y="${group.y}" width="${group.w}" height="${group.h}" rx="12" pointer-events="none" aria-hidden="true" />`;
      maxX = Math.max(maxX, group.x + group.w + VIEWER_TUNING.layout.canvasRightPad);
      maxY = Math.max(maxY, group.y + group.h + VIEWER_TUNING.layout.canvasBottomPad);
    });
  }

  let topArchCount = 0;
  let bottomArchCount = 0;
  const renderedSurfaceLinks = new Set<string>();
  const renderedPairOffsets = new Map<string, number>();
  const parentChildLinkLabels = new Map<string, string>();
  const parentChildEdgeKey = (parentId: string, childId: string): string => `${parentId}->${childId}`;
  const recordParentChildLinkLabel = (parentId: string, childId: string, label: string): void => {
    const key = parentChildEdgeKey(parentId, childId);
    const existing = parentChildLinkLabels.get(key);
    if (!existing) {
      parentChildLinkLabels.set(key, label);
      return;
    }
    const parts = existing.split(" / ");
    if (!parts.includes(label)) {
      parentChildLinkLabels.set(key, `${existing} / ${label}`);
    }
  };
  Object.values(state.links || {}).forEach((rawLink) => {
    const link = normalizeGraphLink(rawLink);
    const label = (link.label || link.relationType || "").trim();
    if (!label) {
      return;
    }
    const source = state.nodes[link.sourceNodeId];
    const target = state.nodes[link.targetNodeId];
    if (!source || !target || !isParentChildPair(source, target)) {
      return;
    }
    if (target.parentId === source.id) {
      recordParentChildLinkLabel(source.id, target.id, label);
    } else if (source.parentId === target.id) {
      recordParentChildLinkLabel(target.id, source.id, label);
    }
  });
  const PORTAL_BRACKET_ARM = 14;
  // Include every positioned node in avoid set so U-arches clear them even if the
  // scope predicate is stricter than visibility (representatives, siblings etc).
  const linkAvoidBoxes = collectEdgeAvoidBoxes(
    pos,
    () => true,
    flowSurface ? PORTAL_BRACKET_ARM : 0,
  );

  if (structuredMode === "timeline" && displayRootNode) {
    const rootPos = pos[displayRootId];
    const timelineChildren = visibleChildren(displayRootNode).filter((nodeId) => Boolean(pos[nodeId]));
    if (rootPos && timelineChildren.length > 0) {
      const first = pos[timelineChildren[0]!]!;
      const last = pos[timelineChildren[timelineChildren.length - 1]!]!;
      const axisStart = rootPos.x + rootPos.w + 32;
      const axisEnd = last.x + last.w / 2 + 44;
      surfaceFrames += `<line class="timeline-axis" x1="${axisStart}" y1="${rootPos.y}" x2="${axisEnd}" y2="${rootPos.y}" />`;
      timelineChildren.forEach((nodeId) => {
        const child = pos[nodeId]!;
        surfaceFrames += `<circle class="timeline-dot" data-node-id="${nodeId}" cx="${child.x + child.w / 2}" cy="${rootPos.y}" r="5" />`;
        const connector = layoutEdgePath("timeline", { ...rootPos, x: child.x, w: child.w }, child);
        surfaceFrames += `<path class="timeline-stem" data-node-id="${nodeId}" d="${connector.d}" />`;
      });
      maxX = Math.max(maxX, axisEnd + VIEWER_TUNING.layout.canvasRightPad);
    }
  }

  Object.values(state.links || {}).forEach((rawLink) => {
    const link = normalizeGraphLink(rawLink);
    const source = state.nodes[link.sourceNodeId];
    const target = state.nodes[link.targetNodeId];
    let sourceRenderId = link.sourceNodeId;
    let targetRenderId = link.targetNodeId;
    let sourcePos = pos[sourceRenderId];
    let targetPos = pos[targetRenderId];
    if ((!sourcePos || !targetPos) && scatterSurface) {
      sourceRenderId = scatterRenderNodeIdFor(state, link.sourceNodeId, pos) || sourceRenderId;
      targetRenderId = scatterRenderNodeIdFor(state, link.targetNodeId, pos) || targetRenderId;
      sourcePos = pos[sourceRenderId];
      targetPos = pos[targetRenderId];
    }
    if ((!sourcePos || !targetPos) && flowSurface) {
      sourceRenderId = representativeNodeIdInCurrentScope(link.sourceNodeId) || sourceRenderId;
      targetRenderId = representativeNodeIdInCurrentScope(link.targetNodeId) || targetRenderId;
      sourcePos = pos[sourceRenderId];
      targetPos = pos[targetRenderId];
    }
    if (!source || !target || !sourcePos || !targetPos) {
      return;
    }
    if (!scatterNodeRenderable(sourceRenderId) || !scatterNodeRenderable(targetRenderId)) {
      return;
    }
    if (isParentChildPair(source, target)) {
      return;
    }
    if ((!orreryNetwork.isRuntimeNode(source.id) && !isNodeInScope(source.id)) || (!orreryNetwork.isRuntimeNode(target.id) && !isNodeInScope(target.id))) {
      return;
    }
    if (sourceRenderId === targetRenderId) {
      return;
    }
    // Lane draws only links between drawn grandchildren; lane names and root have positions for editing only.
    if (layout.lane && !(layout.order.includes(sourceRenderId) && layout.order.includes(targetRenderId))) return;
    const sourceRenderNode = state.nodes[sourceRenderId] || source;
    const targetRenderNode = state.nodes[targetRenderId] || target;
    if (isParentChildPair(sourceRenderNode, targetRenderNode)) {
      return;
    }
    const surfaceKey = flowSurface
      ? `${sourceRenderId}->${targetRenderId}:${link.label || link.relationType || ""}`
      : link.id;
    lineSelection.graph(surfaceKey, link, sourceRenderId, targetRenderId);
    if (renderedSurfaceLinks.has(surfaceKey)) {
      return;
    }
    renderedSurfaceLinks.add(surfaceKey);
    if (scatterSurface) {
      const line = scatterLineEndpoints(sourcePos, targetPos);
      const stroke = sanitizeColor(link.color) || directTheme().line;
      const markerEndId = `graph-link-arrow-end-${link.id}`;
      const markerStartId = `graph-link-arrow-start-${link.id}`;
      const markerStart = link.direction === "backward" || link.direction === "both"
        ? ` marker-start="url(#${markerStartId})"`
        : "";
      const markerEnd = link.direction === "forward" || link.direction === "both"
        ? ` marker-end="url(#${markerEndId})"`
        : "";
      const styleClass = `${link.style === "default" ? "" : ` graph-link-${link.style}`}`;
      const label = (link.label || link.relationType || "").trim();
      defs += `
      <marker id="${markerEndId}" viewBox="0 0 12 12" refX="10" refY="6" markerWidth="8" markerHeight="8" orient="auto">
        <path d="M 0 1 L 10 6 L 0 11 z" fill="${stroke}" />
      </marker>
      <marker id="${markerStartId}" viewBox="0 0 12 12" refX="2" refY="6" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
        <path d="M 10 1 L 0 6 L 10 11 z" fill="${stroke}" />
      </marker>`;
      graphLinks += `<line class="graph-link scatter-edge${styleClass}" data-link-id="${link.id}" data-edge-id="${link.id}" data-source-node-id="${sourceRenderId}" data-target-node-id="${targetRenderId}" stroke="${stroke}" x1="${line.x1}" y1="${line.y1}" x2="${line.x2}" y2="${line.y2}"${markerStart}${markerEnd} />`;
      graphLinks += `<line class="graph-link-hit" data-link-id="${link.id}" data-edge-id="${link.id}" data-source-node-id="${sourceRenderId}" data-target-node-id="${targetRenderId}" x1="${line.x1}" y1="${line.y1}" x2="${line.x2}" y2="${line.y2}" />`;
      if (label) {
        graphLinks += `<text class="graph-link-label scatter-link-label" data-link-id="${link.id}" x="${line.mx}" y="${line.my - 10}" text-anchor="middle">${escapeXml(label)}</text>`;
      }
      return;
    }
    const pairKey = [sourceRenderId, targetRenderId].sort().join("<->");
    const pairOffsetIndex = renderedPairOffsets.get(pairKey) ?? 0;
    renderedPairOffsets.set(pairKey, pairOffsetIndex + 1);

    const linkBoundsMode: LinkConnectionBoundsMode = structuredMode === "tree" || structuredMode === "radial" ? "tree" : "box";
    const { source: sourceEnd, target: targetEnd } = layout.lane ? laneLinkGeometry(layout, link) : edgeEndsForGraphLink(sourcePos, targetPos, link, 0, linkBoundsMode);
    // If the rendered node appears as a portal subsystem (`[[...]]`), push the edge end past the bracket glyph.
    const sourceIsPortal = isScopePortalNode(sourceRenderNode);
    const targetIsPortal = isScopePortalNode(targetRenderNode);
    const srcCx = sourcePos.x + sourcePos.w / 2;
    const tgtCx = targetPos.x + targetPos.w / 2;
    const srcCy = sourcePos.y;
    const tgtCy = targetPos.y;
    const facingHorizontal = Math.abs(tgtCx - srcCx) >= Math.abs(tgtCy - srcCy);
    if (facingHorizontal && sourceEnd.side !== "top" && sourceEnd.side !== "bottom" && targetEnd.side !== "top" && targetEnd.side !== "bottom") {
      const rightward = tgtCx >= srcCx;
      if (sourceIsPortal) sourceEnd.x += (rightward ? 1 : -1) * PORTAL_BRACKET_ARM;
      if (targetIsPortal) targetEnd.x += (rightward ? -1 : 1) * PORTAL_BRACKET_ARM;
    }
    const sourceX = sourceEnd.x;
    const sourceY = sourceEnd.y;
    const targetX = targetEnd.x;
    const targetY = targetEnd.y;
    const forward = targetX >= sourceX;
    const depthBack = targetPos.depth < sourcePos.depth
      || (targetPos.depth === sourcePos.depth && targetY < sourceY);
    const isReverseFlow = flowSurface && !forward;
    const needsUArch = flowSurface && (depthBack || isReverseFlow);
    const pairWaveOffset = layout.lane || pairOffsetIndex === 0
      ? 0
      : Math.ceil(pairOffsetIndex / 2) * 26 * (pairOffsetIndex % 2 === 0 ? -1 : 1);

    let controlX: number;
    let controlY: number;
    let graphLinkPathD: string;
    if (needsUArch) {
      // Decide side (TOP / BOTTOM) based on where OTHER boxes sit relative to the edge row.
      // Placing verticals on the clearer side avoids passing through unrelated boxes.
      const edgeMidY = (srcCy + tgtCy) / 2;
      let boxesAbove = 0;
      let boxesBelow = 0;
      for (const b of linkAvoidBoxes) {
        const bMid = (b.top + b.bottom) / 2;
        if (Math.abs(bMid - edgeMidY) < 8) continue; // same row — source/target themselves
        if (bMid < edgeMidY) boxesAbove += 1; else boxesBelow += 1;
      }
      // Prefer the side with fewer obstructions. Tie → TOP (visually cleaner for LR flow).
      const useTop = boxesBelow >= boxesAbove;
      const archIndex = useTop ? topArchCount++ : bottomArchCount++;
      const srcPad = VIEWER_TUNING.layout.edgeStartPad;
      const tgtPad = VIEWER_TUNING.layout.edgeEndPad;
      const archSourcePort = edgePortForSide(positionRect(sourcePos), useTop ? "top" : "bottom", srcPad);
      const archTargetPort = edgePortForSide(positionRect(targetPos), useTop ? "top" : "bottom", tgtPad);
      const sxArch = archSourcePort.x;
      const txArch = archTargetPort.x;
      // Extra lift reserved for scope-frame title band (top-side only).
      const titleReserve = useTop ? 48 : 14;
      // Stagger each back-edge on same side so horizontal segments don't overlap.
      const lift = titleReserve + archIndex * 18;
      const syArch = archSourcePort.y;
      const tyArch = archTargetPort.y;
      let apexY: number;
      if (useTop) {
        apexY = uArchTopApex(linkAvoidBoxes, syArch, tyArch, lift);
      } else {
        apexY = uArchBottomApex(linkAvoidBoxes, syArch, tyArch, lift);
      }
      graphLinkPathD = smoothArchLinkPath(sxArch, syArch, txArch, tyArch, apexY);
      controlX = (sxArch + txArch) / 2;
      controlY = useTop ? apexY - 10 : apexY + 16;
    } else {
      graphLinkPathD = graphLinkPathForRoute(sourceEnd, targetEnd, viewState.surfaceLinkRoute, pairWaveOffset);
      const labelPoint = graphLinkLabelPointForRoute(sourceEnd, targetEnd, viewState.surfaceLinkRoute, pairWaveOffset);
      controlX = labelPoint.x;
      controlY = labelPoint.y - 12 - Math.abs(pairWaveOffset) * 0.35;
    }
    const selectedLinkClass = selectedGraphLinkId === link.id ? " is-selected" : "";
    const styleClass = `${scatterSurface ? " scatter-edge" : ""}${selectedLinkClass}${link.style === "default" ? "" : ` graph-link-${link.style}`}`;
    const colorSeed = Math.round(Math.abs(sourcePos.depth * 31 + targetPos.depth * 17 + sourceY + targetY));
    const stroke = sanitizeColor(link.color) || (scatterSurface ? directTheme().line : branchColor(directTheme(), colorSeed));
    const markerEndId = `graph-link-arrow-end-${link.id}`;
    const markerStartId = `graph-link-arrow-start-${link.id}`;
    const markerStart = link.direction === "backward" || link.direction === "both"
      ? ` marker-start="url(#${markerStartId})"`
      : "";
    const markerEnd = link.direction === "forward" || link.direction === "both"
      ? ` marker-end="url(#${markerEndId})"`
      : "";
    const label = (link.label || link.relationType || "").trim();

    defs += `
      <marker id="${markerEndId}" viewBox="0 0 12 12" refX="10" refY="6" markerWidth="8" markerHeight="8" orient="auto">
        <path d="M 0 1 L 10 6 L 0 11 z" fill="${stroke}" />
      </marker>
      <marker id="${markerStartId}" viewBox="0 0 12 12" refX="2" refY="6" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
        <path d="M 10 1 L 0 6 L 10 11 z" fill="${stroke}" />
      </marker>`;

    const selectedClass = viewState.selectedLinkId === link.id || selectedGraphLinkId === link.id ? " selected" : "";
    graphLinks += `<path class="graph-link${styleClass}${selectedClass}" data-link-id="${link.id}" data-edge-id="${link.id}" data-source-node-id="${sourceRenderId}" data-target-node-id="${targetRenderId}" stroke="${stroke}" d="${graphLinkPathD}"${markerStart}${markerEnd} />`;
    const hit = `<path class="graph-link-hit" data-link-id="${link.id}" data-edge-id="${link.id}" data-source-node-id="${sourceRenderId}" data-target-node-id="${targetRenderId}" d="${graphLinkPathD}" />`;
    if (layout.lane) graphLinkHits += hit; else graphLinks += hit;
    if (label) {
      const labelWidth = edgeLabelBox({ label, labelX: controlX, labelY: controlY })!.w;
      const labelY = controlY - 10;
      graphLinks += `<rect class="graph-link-label-bg" data-link-id="${link.id}" x="${controlX - labelWidth / 2}" y="${labelY - 14}" width="${labelWidth}" height="19" rx="9.5" />`;
      graphLinks += `<text class="graph-link-label" data-link-id="${link.id}" x="${controlX}" y="${labelY}" text-anchor="middle">${escapeXml(label)}</text>`;
      // Label paint is pointer-transparent. Keep its hit below nodes, also in Lane
      // whose visible links are above nodes, so an overlapping node retains priority.
      const labelHit = `<rect class="graph-link-label-hit" data-link-id="${link.id}" x="${controlX - labelWidth / 2}" y="${labelY - 14}" width="${labelWidth}" height="19" fill="none" pointer-events="all" />`;
      if (layout.lane) graphLinkHits += labelHit; else graphLinks += labelHit;
    }
    detailMarks.push({ id: link.id, d: graphLinkPathD, label, labelX: controlX, labelY: controlY - 10 });
    if (lineSelection.portControls(link.id)) {
      linePortOverlays.push({ id: link.id, svg: renderGraphLinkPortControls(link, sourcePos, targetPos, sourceEnd, targetEnd, linkBoundsMode) });
    }
  });
  // Later links can merge into a previously singleton presentation.
  overlays += linePortOverlays.filter(item => lineSelection.portControls(item.id)).map(item => item.svg).join("");
  defs += "</defs>";

  function renderNodeComponent(
    component: NodeComponent,
    parentId: string,
    parentPos: { x: number; y: number; w: number; h: number },
  ): string {
    if (component.kind === "tabular") {
      return renderTabularComponent(component, parentId, parentPos);
    }
    return "";
  }

  function renderTabularComponent(
    component: TabularNodeComponent,
    parentId: string,
    parentPos: { x: number; y: number; w: number; h: number },
  ): string {
    const parent = state.nodes[parentId];
    if (!parent) return "";
    const childNodes = directTableViewChildren(parent, state.nodes);
    const tableModel = buildTableViewModel(childNodes);

    const densityClass = component.props.density === "compact"
      ? "m3e-component--density-compact"
      : "m3e-component--density-regular";
    const maxHeightClass = `m3e-component--max-${component.props.maxHeight}`;

    const html = renderTableViewHtml(tableModel);

    const tableW = Math.max(tableModel.attributeColumns.length * 150 + (tableModel.includeDetails ? 150 : 0) + 200, 600);
    const maxHeightPx = component.props.maxHeight === "small" ? 360 : component.props.maxHeight === "large" ? 960 : 720;
    const rowHeight = component.props.density === "compact" ? 28 : 32;
    const tableH = Math.min((Math.max(1, childNodes.length) + 1) * rowHeight + 16, maxHeightPx);
    const foX = parentPos.x - 20;
    const foY = parentPos.y + parentPos.h / 2 + 20;
    maxX = Math.max(maxX, foX + tableW + VIEWER_TUNING.layout.nodeRightPad);
    maxY = Math.max(maxY, foY + tableH + VIEWER_TUNING.layout.nodeBottomPad);

    return `<foreignObject data-node-id="${escapeXmlAttr(parentId)}" data-component-kind="tabular" x="${foX}" y="${foY}" width="${tableW}" height="${tableH}"><div xmlns="http://www.w3.org/1999/xhtml" class="m3e-component m3e-component--tabular ${densityClass} ${maxHeightClass}">${html}</div></foreignObject>`;
  }

  function nodeDrawStyleFromAttrs(attrs: NodeStyleAttrs): NodeDrawStyle {
    return {
      fill: attrs.bg ?? undefined,
      text: attrs.color ?? undefined,
      border: attrs.border ?? undefined,
      borderStyle: attrs.borderStyle as NodeDrawStyle["borderStyle"] | undefined,
      borderWidth: attrs.borderWidth ?? undefined,
      shape: attrs.shape as NodeDrawStyle["shape"] | undefined,
      icon: attrs.icon ?? undefined,
      status: attrs.status as NodeDrawStyle["status"] | undefined,
      confidence: attrs.confidence ?? undefined,
      band: attrs.band as NodeDrawStyle["band"] | undefined,
    };
  }

  function nodeDrawAliasState(node: TreeNode): AliasDrawState {
    if (!isAliasNode(node)) return "none";
    if (isBrokenAlias(node)) return "broken";
    return aliasAccess(node) === "write" ? "write" : "read";
  }

  function nodeDrawLockState(nodeId: string): ScopeLockDrawState {
    const nodeLock = scopeLockMap.get(nodeId);
    if (!nodeLock) return "none";
    return nodeLock.entityId === collabEntityId ? "self" : "other";
  }

  function nodeDrawSurface(): NodeDrawSurface {
    return {
      view: canonicalSurfaceViewName(layout.lane ? "lane" : scatterSurface ? "scatter" : structuredMode),
      structuredMode: canonicalSurfaceViewName(structuredMode),
      displayRootId,
      rootless: rootlessSurface,
    };
  }

  function renderLatexHtml(text: string): { html: string; displayMode: boolean } {
    let htmlStr = latexHtmlCache.get(text);
    const { latex, displayMode } = latexSource(text);
    if (!htmlStr) {
      try {
        htmlStr = katex.renderToString(latex, { displayMode, throwOnError: false });
      } catch {
        htmlStr = escapeXml(text);
      }
      latexHtmlCache.set(text, htmlStr);
    }
    return { html: htmlStr, displayMode };
  }

  function toNodeDrawInput(node: TreeNode, p: NodePosition, nodeStyles: NodeStyleAttrs): NodeDrawInput {
    const treatAsRoot = node.id === displayRootId && !rootlessSurface;
    const label = diagramLabel(node, nodeStyles);
    const aliasState = nodeDrawAliasState(node);
    const fontSize = p.fontSize ?? (treatAsRoot ? VIEWER_TUNING.typography.rootFont : VIEWER_TUNING.typography.nodeFont);
    const agent = readAgentNode(node);
    const attrs = node.attributes || {};
    const componentKind = parseNodeComponent(node)?.kind;
    const selection = nodeSelectionView(node.id);
    const content: NodeDrawInput["content"] = paintedContent(node, p, selection) ?? (componentKind === "money" ? moneyCardContent(attrs, evaluateDerived(state, sigmaContextFor(state), node.id)) : componentKind === "meeting-card" ? {
      kind: "meeting-card", category: attrs["m3e:meeting-kind"] || "", status: attrs["m3e:meeting-status"] || "",
      area: attrs["m3e:meeting-area"] || "", priority: attrs["m3e:meeting-priority"] || "",
      summary: attrs["m3e:meeting-summary"] || node.details || "",
      footer: [attrs["m3e:meeting-owner"], attrs["m3e:meeting-due"], attrs["m3e:meeting-source"]].filter(Boolean).join(" · "),
    } : agent ? {
      kind: "agent", agent: {
        card: agent, width: 320, lod: "near", displayAt: Date.now(),
        sprite: petCatalog.some(pet => pet.id === agent.icon)
          ? resolvePetSprite(agent.icon, agent.lifecycleState, initialLifecycleAnimationMapping, true)
          : undefined,
      },
    } : isLatexNode(node)
      ? { kind: "latexHtml" as const, ...renderLatexHtml(node.text) }
      : {
          kind: "plainLabel" as const,
          labelLines: p.labelLines || splitLabelLines(treatAsRoot ? (uiLabel(node) || "(empty)") : label),
          fontSize,
          textAnchor: treatAsRoot || structuredMode === "radial" ? "middle" as const : "start" as const,
        });
    return {
      node: {
        id: node.id,
        type: (isAliasNode(node) ? "alias" : isFolderNode(node) ? "folder" : node.nodeType || "text") as NodeDrawInput["node"]["type"],
        kind: treatAsRoot ? "root" : isLatexNode(node) ? "latex" : nodeStyles.status ? "status" : isFolderNode(node) ? "folder" : "plain",
        label: uiLabel(node),
        text: node.text,
        alias: aliasState,
        aliasLabel: node.aliasLabel,
        targetLabel: resolveAliasTarget(node)?.text,
        snapshotLabel: node.targetSnapshotLabel,
        isFolder: isFolderNode(node),
        isScopePortal: isScopePortalNode(node),
        isRoot: treatAsRoot,
        isLatex: isLatexNode(node),
        isScatterGroup: Boolean(p.scatterCollapsedGroup),
        scatterRole: rawAttr(node, "m3e:scatter-role") as NodeDrawInput["node"]["scatterRole"],
        badge: nodeBadge(node) || undefined,
        hasDetails: Boolean(detailsPreviewForNode(node.id)),
      },
      position: p,
      style: nodeDrawStyleFromAttrs(nodeStyles),
      view: {
        ...selection,
        linkSource: viewState.linkSourceNodeId === node.id,
        cutPending: viewState.clipboardState?.type === "cut" && viewState.clipboardState.sourceIds.has(node.id),
        reparentSource: viewState.reparentSourceIds.has(node.id),
        dragSource: Boolean(viewState.dragState && node.id === viewState.dragState.sourceNodeId),
        dropTarget: node.id === dropReceiverId(),
        collapsedCount: layout.lane?.hiddenCounts[node.id] || scopeView.entryChildCount(node.id) || (viewState.collapsedIds.has(node.id) && (node.children || []).length > 0
          ? Math.max(1, countHiddenDescendants(node.id))
          : undefined),
        lockedBy: nodeDrawLockState(node.id),
      },
      surface: nodeDrawSurface(),
      content,
    };
  }

  function renderParentChildEdges(nodeId: string, nodeStyles: NodeStyleAttrs, p: LayoutResult["pos"][string], childIds: string[], indexOffset = 0): string {
    let result = "";
    const theme = directTheme();
    childIds.forEach((childId, i) => {
      const child = pos[childId];
      if (!child) return;
      const defaultStroke = branchColor(theme, p.depth + i + indexOffset);
      const stroke = nodeStyles.edgeColor || defaultStroke;
      const edgeInline = buildEdgeStyle(nodeStyles);
      const edgePath = layoutEdgePath(structuredMode, p, child);
      result += `<path class="edge edge-${structuredMode}" data-source-node-id="${nodeId}" data-target-node-id="${childId}" data-source-port-side="${edgePath.sourceSide}" data-target-port-side="${edgePath.targetSide}" stroke="${stroke}" d="${edgePath.d}"${edgeInline ? ` style="${edgeInline}"` : ""} />`;

      const childNode = state.nodes[childId];
      const childStyles = readNodeStyleAttrs(childNode?.attributes || {}, childNode?.certainty);
      const edgeLabel = childStyles.edgeLabel || parentChildLinkLabels.get(parentChildEdgeKey(nodeId, childId));
      if (edgeLabel) {
        result += `<text class="edge-label" data-node-id="${childId}" x="${edgePath.labelX}" y="${edgePath.labelY}" text-anchor="middle">${escapeXml(edgeLabel)}</text>`;
      }
    });
    return result;
  }

  function renderFolderPreview(node: TreeNode, nodeStyles: NodeStyleAttrs, p: NodePosition): string {
    const previewLayout = buildFlowPreviewLayout(node);
    if (!previewLayout) return "";
    const frameInsetY = 12;
    const framePadX = 14;
    const frameH = Math.max(VIEWER_TUNING.layout.nodeHitHeight, p.h) - frameInsetY;
    const folderFrameX = p.x - framePadX;
    const folderFrameY = p.y - frameH / 2;
    let result = "";
    const previewIds = new Set(previewLayout.childIds);
    Object.values(state.links || {}).forEach((rawLink) => {
      const link = normalizeGraphLink(rawLink);
      const sourceNode = state.nodes[link.sourceNodeId];
      const targetNode = state.nodes[link.targetNodeId];
      if (!sourceNode || !targetNode || isParentChildPair(sourceNode, targetNode)) return;
      if (!previewIds.has(link.sourceNodeId) || !previewIds.has(link.targetNodeId)) return;
      const sourcePreview = previewLayout.positions[link.sourceNodeId];
      const targetPreview = previewLayout.positions[link.targetNodeId];
      if (!sourcePreview || !targetPreview) return;
      const sourceRect = {
        x: folderFrameX + sourcePreview.x,
        y: folderFrameY + sourcePreview.y,
        w: sourcePreview.w,
        h: sourcePreview.h,
      };
      const targetRect = {
        x: folderFrameX + targetPreview.x,
        y: folderFrameY + targetPreview.y,
        w: targetPreview.w,
        h: targetPreview.h,
      };
      const { source: sourceEnd, target: targetEnd } = edgePortPairBetweenRects(sourceRect, targetRect);
      const previewEdgePath = smoothGraphLinkPath(sourceEnd.x, sourceEnd.y, targetEnd.x, targetEnd.y);
      result += `<path class="flow-preview-edge" d="${previewEdgePath}" />`;
      const edgeLabel = (link.label || link.relationType || "").trim();
      if (edgeLabel) {
        result += `<text class="flow-preview-edge-label" x="${(sourceEnd.x + targetEnd.x) / 2}" y="${(sourceEnd.y + targetEnd.y) / 2 - 6}" text-anchor="middle">${escapeXml(edgeLabel)}</text>`;
      }
    });

    previewLayout.childIds.forEach((previewChildId) => {
      const previewChild = state.nodes[previewChildId];
      const previewPos = previewLayout.positions[previewChildId];
      if (!previewChild || !previewPos) return;
      const previewStyles = readNodeStyleAttrs(previewChild.attributes || {}, previewChild.certainty);
      const previewLabel = escapeXml(diagramLabel(previewChild, previewStyles));
      const previewX = folderFrameX + previewPos.x;
      const previewY = folderFrameY + previewPos.y;
      const previewClass = isFolderNode(previewChild) ? "flow-preview-node flow-preview-node-scope" : "flow-preview-node";
      result += `<rect class="${previewClass}" x="${previewX}" y="${previewY}" width="${previewPos.w}" height="${previewPos.h}" rx="8" />`;
      result += `<text class="flow-preview-node-label" x="${previewX + 10}" y="${previewY + previewPos.h / 2}" dominant-baseline="middle" text-anchor="start">${previewLabel}</text>`;
    });
    return result;
  }

  function drawNode(nodeId: string): void {
    const node = state.nodes[nodeId];
    const p = pos[nodeId];
    if (!node || !p || !scatterNodeRenderable(nodeId)) {
      return;
    }

    extent(nodeId);

    const runtimeCard = orreryNetwork.drawCard(nodeId, p);
    if (runtimeCard !== null) {
      nodeParts.push([`node:${nodeId}`, runtimeCard]);
      return;
    }

    const children = scatterSurface ? [] : visibleChildren(node);
    stableScene.remember(nodeId, children, paintDependency(nodeId));
    const component = scatterSurface ? null : parseNodeComponent(node);
    const nodeComponent = component?.kind === "tabular" ? component : null;
    const nodeStyles = effectiveNodeStyleAttrs(node);
    if (!layout.lane && !nodeComponent) {
      const geometry = (position: LayoutResult["pos"][string] | undefined) => position && [position.x, position.y, position.w, position.h, position.depth, position.branchSide, position.branchPortSide];
      children.forEach((id, index) => {
        lineSelection.parent(nodeId, id);
        const edgeId = `edge:${nodeId}:${id}`;
        const key = JSON.stringify([geometry(p), geometry(pos[id]), index, nodeStyles,
          state.nodes[id]?.attributes, parentChildLinkLabels.get(parentChildEdgeKey(nodeId, id)), structuredMode, viewState.surfaceEdgeRoute]);
        edgeParts.push([edgeId, edgeSvgCache.get(edgeId, key, () => renderParentChildEdges(nodeId, nodeStyles, p, [id], index))]);
      });
    }

    const drawInput = laneNodeInput(toNodeDrawInput(node, p, nodeStyles), Boolean(layout.lane));
    nodeDrawInputs.set(node.id, drawInput);
    const output = nodeSvgCache.get(nodeId, JSON.stringify(drawInput), () => renderNodeSvg(drawInput));
    let nodeMarkup = output.svg;
    extent(nodeId, output.bounds);

    if (!scatterSurface && !nodeComponent && isFolderNode(node) && drawInput.content.kind !== "paint") {
      nodeMarkup += renderFolderPreview(node, nodeStyles, p);
    }

    // In tree surfaces the display root comes through this same path, so a
    // root-owned table is valid. Rootless surfaces intentionally omit their
    // hidden display root and therefore cannot anchor a projection there.
    if (nodeComponent) {
      nodeMarkup += renderNodeComponent(nodeComponent, nodeId, p);
    }
    nodeAuxMarkup.set(nodeId, nodeMarkup.slice(output.svg.length));
    nodeParts.push([`node:${nodeId}`, nodeMarkup]);
    if (!nodeComponent) children.forEach((cid) => drawNode(cid));
  }

  if (layout.lane) {
    visibleOrder.forEach(drawNode);
  } else if (scatterSurface) {
    visibleOrder.filter(scatterNodeRenderable).forEach((nodeId) => drawNode(nodeId));
  } else if (rootlessSurface && displayRootNode) {
    const surfaceNodeIds = visibleChildren(displayRootNode).filter((nodeId) => Boolean(pos[nodeId]));
    if (surfaceNodeIds.length > 0) {
      let left = Number.POSITIVE_INFINITY;
      let right = Number.NEGATIVE_INFINITY;
      let top = Number.POSITIVE_INFINITY;
      let bottom = Number.NEGATIVE_INFINITY;
      surfaceNodeIds.forEach((nodeId) => {
        const p = pos[nodeId]!;
        const boxHeight = Math.max(VIEWER_TUNING.layout.nodeHitHeight, p.h);
        left = Math.min(left, p.x - 42);
        right = Math.max(right, p.x + p.w + 42);
        top = Math.min(top, p.y - boxHeight / 2 - 46);
        bottom = Math.max(bottom, p.y + boxHeight / 2 + 38);
      });
      const frameX = Math.max(24, left);
      const frameY = Math.max(24, top);
      const frameW = Math.max(320, right - frameX);
      const frameH = Math.max(180, bottom - frameY);
      const frameLabel = escapeXml(diagramLabel(displayRootNode, readNodeStyleAttrs(displayRootNode.attributes || {}, displayRootNode.certainty)));
      surfaceFrames += `<rect class="surface-scope-box" x="${frameX}" y="${frameY}" width="${frameW}" height="${frameH}" rx="20" />`;
      surfaceFrames += `<text class="surface-scope-title" x="${frameX + 22}" y="${frameY + 30}" text-anchor="start">${frameLabel}</text>`;
      maxX = Math.max(maxX, frameX + frameW + 28);
      maxY = Math.max(maxY, frameY + frameH + 28);
    }
    visibleChildren(displayRootNode).forEach((cid) => drawNode(cid));
  } else {
    drawNode(displayRootId);
  }

  orreryNetwork.runtimeNodeIds.forEach(drawNode);

  if (viewState.surfaceViewMode === "tree" && refreshLinearPanelCanvasLayout()) {
    const panelRightPad = 640;
    const panelBottomPad = 80;
    maxX = Math.max(maxX, _linearPanelAnchorCanvasX + linearPanelCanvasWidth + panelRightPad);
    maxY = Math.max(maxY, _linearPanelAnchorCanvasY + _linearPanelCanvasHeight + panelBottomPad);
  }

  let dragOverlay = "";
  if (viewState.dragState?.proposal?.kind === "reorder") {
    const proposal = viewState.dragState.proposal;
    const bounds = getReorderLineBounds(proposal.parentId, proposal.index, viewState.dragState.sourceNodeId);
    if (bounds) {
      dragOverlay = `<line class="reorder-line" x1="${bounds.x1}" y1="${proposal.lineY}" x2="${bounds.x2}" y2="${proposal.lineY}" />`;
    }
  }

  const annotationRender = renderAnnotationsForCurrentScope(state);
  annotations = annotationRender.svg;
  maxX = Math.max(maxX, annotationRender.maxX);
  maxY = Math.max(maxY, annotationRender.maxY);

  let edgeDetailHits = "", nodeDetailHits = "", laneHeadingHits = "";
  const extractDetailHits = (svg: string): string => svg.replace(/<rect class="(?:graph-link-label-hit|details-indicator-hit)"[^>]*\/>/g, hit => {
    if (hit.includes("data-link-id=")) edgeDetailHits += hit; else nodeDetailHits += hit;
    return "";
  });
  graphLinks = extractDetailHits(graphLinks); graphLinkHits = extractDetailHits(graphLinkHits);
  surfaceFrames = extractDetailHits(surfaceFrames).replace(/<text [^>]*data-lane-header="true"[^>]*>.*?<\/text>/g, heading => {
    laneHeadingHits += heading;
    return "";
  });
  const nodeHitParts: Array<[string, string]> = [];
  const bodyParts = nodeParts.map(([key, svg]) => {
    const split = separateNodeDetailHit(svg);
    nodeHitParts.push([`detail-hit:${key}`, split.hit]);
    return [key, split.body] as [string, string];
  });
  const replaced = retainedSvgScene.update(canvas, [
    ["defs", defs], ["frames", surfaceFrames], ["groups", disperseGroups],
    ["edges", edges], ...edgeParts, ["guides", ""], ...laneLinkParts(Boolean(layout.lane), graphLinks, graphLinkHits, false),
    ["edge-detail-hits", edgeDetailHits], ["edge-mark-hits", ""], ["edge-marks", ""], ["node-detail-hits", nodeDetailHits], ...nodeHitParts, ["lane-headings", laneHeadingHits],
    ["overlays", overlays], ["drag-overlays", dragOverlay], ...bodyParts, ...laneLinkParts(Boolean(layout.lane), graphLinks, graphLinkHits, true), ["annotations", annotations],
  ], !incremental);
  const obstacles = Array.from(canvas.querySelectorAll<SVGGraphicsElement>(".node-hit, .details-indicator-hit[data-node-id], [data-lane-header], .edge-label, .graph-link-label")).map(el => {
    if (el instanceof SVGRectElement && el.matches(".details-indicator-hit")) return { x: el.x.baseVal.value, y: el.y.baseVal.value, w: el.width.baseVal.value, h: el.height.baseVal.value };
    const box = el.getBBox(); return { x: box.x, y: box.y, w: box.width, h: box.height };
  });
  const markedEdges = detailMarks.map(edge => ({ ...edge, hasDetails: lineSelection.graphLinkIds(edge.id).some(id => detailsForEdge(id)) }));
  const placements = placeEdgeDetailsIndicators(markedEdges, obstacles);
  let markHits = "";
  const marks = markedEdges.map(edge => edgeDetailsIndicatorSvg({ ...edge, indicator: placements.get(edge.id) })).join("").replace(/<rect class="details-indicator-hit"[^>]*\/>/g, hit => { markHits += hit; return ""; });
  retainedSvgScene.patch("edge-marks", marks);
  retainedSvgScene.patch("edge-mark-hits", markHits);
  lineSelection.finish();
  displayScripts.enter(WORKSPACE_ID, LOCAL_MAP_ID);
  scriptPaint.reset(state, appliedRules);
  viewerFilter.enterMap(LOCAL_MAP_ID);
  viewerFilter.setScene(LOCAL_MAP_ID, filterSceneInput(canvas, state.nodes, state.links || {}));
  applyViewFilter();
  webglPaintedSelection = new Set(viewState.selectedNodeIds);
  webglPaintedPrimary = viewState.selectedNodeId;
  webglPaintedLink = selectedGraphLinkId;
  paintedDragNodes.clear();
  if (viewState.dragState) paintedDragNodes.add(viewState.dragState.sourceNodeId);
  if (dropReceiverId()) paintedDragNodes.add(dropReceiverId()!);
  nodeSvgCache.retain(new Set(nodeDrawInputs.keys()));
  edgeSvgCache.retain(new Set(edgeParts.map(([id]) => id)));
  board.dataset.renderRevision = String(renderRevision);
  board.dataset.editWork = JSON.stringify({ incremental, measured: layoutMetricCache.computed,
    layouts: activeLayoutCache.result.computed, branches: treeSpanCache.computed, nodes: nodeSvgCache.computed, edges: edgeSvgCache.computed, fragments: replaced });
  // Measure world geometry, including negative positions and curved paths.
  // A hidden SVG cannot be measured reliably; it is hidden again by the
  // projection before presentation, without changing saved node coordinates.
  const bounds = sceneWorldBounds(sceneBox(), ...sceneExtent());
  contentMinX = bounds.minX;
  contentMinY = bounds.minY;
  contentWidth = bounds.maxX - bounds.minX;
  contentHeight = bounds.maxY - bounds.minY;
  canvas.setAttribute("width", String(contentWidth));
  canvas.setAttribute("height", String(contentHeight));
  canvas.setAttribute("viewBox", `${contentMinX} ${contentMinY} ${contentWidth} ${contentHeight}`);
  if (webglSurfaceSupported()) {
    scheduleWebGLProjectionActivation();
  } else {
    deactivateWebGLProjection();
    applyZoom();
  }

  const version = map.version ?? "n/a";
  const savedAt = map.savedAt ?? "n/a";
  const nodeCount = Object.keys(state.nodes).length;
  const linkCount = Object.values(state.links || {}).filter((rawLink) => {
    const link = normalizeGraphLink(rawLink);
    const source = state.nodes[link.sourceNodeId];
    const target = state.nodes[link.targetNodeId];
    return !!source && !!target && !isParentChildPair(source, target) && !!pos[link.sourceNodeId] && !!pos[link.targetNodeId];
  }).length;
  const annotationCount = Object.keys(state.annotations || {}).length;
  const selected = state.nodes[viewState.selectedNodeId];
  const linkSourceLabel = viewState.linkSourceNodeId && state.nodes[viewState.linkSourceNodeId]
    ? uiLabel(state.nodes[viewState.linkSourceNodeId]!)
    : "none";
  const moveNodes = Array.from(viewState.reparentSourceIds)
    .map((nodeId) => state.nodes[nodeId])
    .filter((node): node is TreeNode => Boolean(node));
  syncThinkingModeUi();
  metaEl.dataset.selectedNodeId = selected?.id || "";
  metaEl.dataset.selectedLinkId = liveNetwork && selectedGraphLinkId || "";
  metaEl.dataset.selectedNodeLabel = selected ? uiLabel(selected) : "";
  metaEl.dataset.scopeId = normalizedCurrentScopeId();
  metaEl.dataset.mapId = LOCAL_MAP_ID;
  renderedMetaPrefix = `workspace: ${WORKSPACE_LABEL} (${WORKSPACE_ID}) | map: ${MAP_LABEL} (${LOCAL_MAP_ID}) | slug: ${MAP_SLUG} | cloud: ${CLOUD_MAP_ID} | version: ${version} | savedAt: ${savedAt} | nodes: ${nodeCount} | links: ${linkCount} | annotations: ${annotationCount} | scope: ${normalizedCurrentScopeId()}`;
  renderedMetaSuffix = ` | link-source: ${linkSourceLabel} | move-node: ${moveNodes.length > 0 ? `${moveNodes.length} selected` : "none"}`;
  syncNodeSelectionPresentation();
  updateScopeMeta();
  updateScopeSummary();
  updateMapTitle();
  renderLinearPanel();
  if (state === map.state && viewState.surfaceViewMode === "tree") {
    const retainedContext = saveViewKey();
    const tree = retainedTree = new TreeReorder(layout, id => visibleChildren(state.nodes[id]), id => treeSpanCache.span(id), viewState.surfaceLayoutDirection, () => activeLayoutCache.result.begin(true));
    patchDocumentScene = (touches, reorder, childrenUnchanged) => {
      if (map?.state !== state || retainedContext !== saveViewKey() || viewerFilter.getSnapshot().result.active || !retainedSceneBounds.box) return false;
      const changed = new Set(touches.nodes);
      if (scriptPaint.active && (!childrenUnchanged || touches.links?.length || touches.edges?.length || [...changed].some(id => scriptPaint.nodeChangeAffectsEdges(id)))) return false;
      if ((changed.has(displayRootId) && !childrenUnchanged) || (reorder && (structuredMode !== "tree" || orreryNetwork.enabled || lineSelection.hasGraphLinks(reorder.changed)))) return false;
      // Components and previews can own geometry beyond their measured node box.
      for (const id of changed) if (!state.nodes[id] || parseNodeComponent(state.nodes[id]) || nodeAuxMarkup.get(id)) return false;
      const applied = stableScene.apply(touches, {
        children: id => visibleChildren(state.nodes[id]), childrenUnchanged, dependency: paintDependency,
        measure: id => childrenUnchanged ? measureLayoutNode(state,id,displayRootId,structuredLayoutConfig(structuredMode)) : cachedLayoutNode(state, id, displayRootId, structuredLayoutConfig(structuredMode)),
        beforeDraw: () => { if (reorder) tree.apply(reorder); },
        draw: id => {
          const input = toNodeDrawInput(state.nodes[id], pos[id], effectiveNodeStyleAttrs(state.nodes[id]));
          const output = renderNodeSvg(input);
          extent(id, output.bounds);
          patchSvgNodeWithDetailHit(id, output.svg);
          nodeDrawInputs.set(id, input);
          retainedSceneBounds.set(`node:${id}`, fragmentBox(`node:${id}`));
          const fragment = retainedSvgScene.element(`node:${id}`)!;
          if (scriptPaint.active) {
            const { result, selection } = viewerFilter.getSnapshot();
            filterScene.apply(fragment, result, selection, state.nodes, scriptPaint);
          }
          refreshCapturedNodeFragment(canvas, id, fragment); lineSelection.refreshNode(id, fragment);
          if (reorder) {
            const parent = state.nodes[id].parentId!, key = `edge:${parent}:${id}`;
            retainedSvgScene.patch(key, renderParentChildEdges(parent, effectiveNodeStyleAttrs(state.nodes[parent]), pos[parent], [id], tree.index(id)!));
            const edge = retainedSvgScene.element(key)!;
            retainedSceneBounds.set(key, fragmentBox(key));refreshCapturedNodeFragment(canvas, key, edge);lineSelection.refreshParent(parent, id, edge);
          }
        },
      });
      if (!applied) return false;
      const paintOrder: string[][] = [];
      if (reorder) {
        const ordered = tree.ordered(reorder), edgeKeys = (ids: string[]) => ids.map(id => `edge:${state.nodes[id].parentId}:${id}`);
        const internal = (ids: string[]) => ids.flatMap(id => visibleChildren(state.nodes[id]).map(child => `edge:${id}:${child}`));
        const roots = [...reorder.roots].sort((a,b) => tree.index(a)!-tree.index(b)!);
        retainedSvgScene.reorder(reorder.changed.map(id=>`node:${id}`),ordered.map(id=>`node:${id}`));
        retainedSvgScene.reorder(edgeKeys(reorder.roots),edgeKeys(roots));
        retainedSvgScene.reorder(internal(reorder.changed),internal(ordered));
        paintOrder.push(ordered,edgeKeys(roots),internal(ordered));
      }
      const sceneBounds = retainedSceneBounds.box;
      if (!sceneBounds) return false;
      const bounds = sceneWorldBounds(sceneBounds, ...sceneExtent());
      contentMinX = bounds.minX; contentMinY = bounds.minY;
      contentWidth = bounds.maxX - bounds.minX; contentHeight = bounds.maxY - bounds.minY;
      canvas.setAttribute("width", String(contentWidth)); canvas.setAttribute("height", String(contentHeight));
      canvas.setAttribute("viewBox", `${contentMinX} ${contentMinY} ${contentWidth} ${contentHeight}`);
      applyCanvasViewportTransform();
      if (isWebGLRendererActive() && webglProjection && webglLastSnapshot) {
        const paintIds = new Set(changed);
        if (reorder) {
          const positions = new Map<string, { x: number; y: number; edge?: Array<{x:number;y:number}> }>();
          for (const id of changed) {
            const key = `edge:${state.nodes[id].parentId}:${id}`, edge = retainedSvgScene.element(key)!.querySelector('.edge')!;
            paintIds.add(key);positions.set(id, {x:pos[id].x,y:pos[id].y-Math.max(VIEWER_TUNING.layout.nodeHitHeight,pos[id].h)/2,edge:sampledPathData(edge.getAttribute('d')||'')||undefined});
          }
          webglProjection.updateTreePositions(positions);
        }
        const paint = captureHiddenNodePaint(canvas, paintIds);
        const scene = webglProjection.updateNodePaint(paint, paintIds);
        if (scene) webglLastSnapshot = { ...webglLastSnapshot, paintScene: scene };
        for (const order of paintOrder) webglProjection.reorderPaint(order);
        webglProjection.present();
      } else if (webglSurfaceSupported()) scheduleWebGLProjectionActivation();
      if (reorder) {
        for (const id of reorder.roots) scopeSummaryOrder.set(id, tree.index(id)!);
        visibleOrder = layout.order;
      }
      renderRevision++;
      board.dataset.renderRevision = String(renderRevision);
      board.dataset.editWork = JSON.stringify({ incremental: true, measured: changed.size, layouts: 0, branches: 0, nodes: changed.size, edges: reorder ? changed.size : 0, fragments: changed.size * (reorder ? 2 : 1) });
      retainedSvgScene.refreshViewport(currentSvgViewport());
      syncAgentActivity();
      syncNodeSelectionPresentation(); updateScopeMeta(); updateScopeSummary([...changed]); updateMapTitle();
      return true;
    };
  }
  retainedSvgScene.virtualize(canvas, currentSvgViewport(), fragmentBox);
}

interface LayoutDiagnosticBox {
  nodeId: string;
  text: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

interface LayoutDiagnosticIssue {
  kind:
    | "label-overlap"
    | "hit-overlap"
    | "direction-violation"
    | "edge-endpoint-inside"
    | "edge-dangling-endpoint"
    | "edge-continuity"
    | "edge-node-penetration";
  nodeId?: string;
  otherNodeId?: string;
  edgeId?: string;
  area?: number;
  message: string;
}

interface LayoutDiagnosticResult {
  ok: boolean;
  mode: SurfaceViewMode;
  space: SurfaceSpace;
  direction: SurfaceLayoutDirection;
  labelCount: number;
  hitCount: number;
  issues: LayoutDiagnosticIssue[];
}

function svgBoxFor(el: SVGGraphicsElement): LayoutDiagnosticBox | null {
  const nodeId = el.getAttribute("data-node-id");
  if (!nodeId) return null;
  try {
    const box = el.getBBox();
    return {
      nodeId,
      text: (el.textContent || "").trim(),
      x: box.x,
      y: box.y,
      w: box.width,
      h: box.height,
    };
  } catch {
    return null;
  }
}

function overlapArea(a: LayoutDiagnosticBox, b: LayoutDiagnosticBox, pad = 1): number {
  const left = Math.max(a.x - pad, b.x - pad);
  const right = Math.min(a.x + a.w + pad, b.x + b.w + pad);
  const top = Math.max(a.y - pad, b.y - pad);
  const bottom = Math.min(a.y + a.h + pad, b.y + b.h + pad);
  return Math.max(0, right - left) * Math.max(0, bottom - top);
}

function pointInsideBox(point: { x: number; y: number }, box: LayoutDiagnosticBox, epsilon = 1.5): boolean {
  return point.x > box.x + epsilon
    && point.x < box.x + box.w - epsilon
    && point.y > box.y + epsilon
    && point.y < box.y + box.h - epsilon;
}

function endpointDistanceToBox(point: { x: number; y: number }, box: LayoutDiagnosticBox): number {
  const dx = point.x < box.x ? box.x - point.x : point.x > box.x + box.w ? point.x - (box.x + box.w) : 0;
  const dy = point.y < box.y ? box.y - point.y : point.y > box.y + box.h ? point.y - (box.y + box.h) : 0;
  return Math.hypot(dx, dy);
}

function svgEdgeEndpoints(el: SVGGeometryElement): { start: DOMPoint; end: DOMPoint; length: number } | null {
  try {
    const length = el.getTotalLength();
    if (!Number.isFinite(length) || length < 2) {
      return null;
    }
    return {
      start: el.getPointAtLength(0),
      end: el.getPointAtLength(length),
      length,
    };
  } catch {
    return null;
  }
}

function labelBoxesFromPaint(commands: { kind: string; nodeId?: string; text?: string; bounds: { x: number; y: number; width: number; height: number } }[]): LayoutDiagnosticBox[] {
  const byNode = new Map<string, LayoutDiagnosticBox>();
  for (const command of commands) {
    if (command.kind !== "text" || !command.nodeId) continue;
    const box = command.bounds;
    const prev = byNode.get(command.nodeId);
    if (!prev) {
      byNode.set(command.nodeId, { nodeId: command.nodeId, text: command.text || "", x: box.x, y: box.y, w: box.width, h: box.height });
      continue;
    }
    const x = Math.min(prev.x, box.x);
    const y = Math.min(prev.y, box.y);
    prev.w = Math.max(prev.x + prev.w, box.x + box.width) - x;
    prev.h = Math.max(prev.y + prev.h, box.y + box.height) - y;
    prev.x = x;
    prev.y = y;
    prev.text += command.text || "";
  }
  return [...byNode.values()];
}

function collectLayoutDiagnostics(): LayoutDiagnosticResult {
  const issues: LayoutDiagnosticIssue[] = [];
  const snapshot = directSnapshot;
  const request = directRequest;
  const direct = canvas.dataset.directPaint === "1" && snapshot && request;
  const labels = direct
    ? labelBoxesFromPaint(snapshot.paintScene?.commands || [])
    : Array.from(canvas.querySelectorAll<SVGGraphicsElement>("text.label-root[data-node-id], text.label-node[data-node-id]"))
      .map(svgBoxFor)
      .filter((box): box is LayoutDiagnosticBox => Boolean(box));
  const hits = direct
    ? snapshot.nodes.map((node) => ({ nodeId: node.id, text: node.label, x: node.x, y: node.y, w: node.width, h: node.height }))
    : Array.from(canvas.querySelectorAll<SVGGraphicsElement>("rect.node-hit[data-node-id], circle.scatter-node-circle[data-node-id]"))
      .map(svgBoxFor)
      .filter((box): box is LayoutDiagnosticBox => Boolean(box));
  const edgeAnchorBoxes = direct
    ? hits
    : Array.from(canvas.querySelectorAll<SVGGraphicsElement>(
      [
        "rect.root-box[data-node-id]",
        "rect.folder-box[data-node-id]",
        "path.folder-box[data-node-id]",
        "path.node-shape[data-node-id]",
        "text.label-root[data-node-id]",
        "text.label-node[data-node-id]",
        "rect.node-hit[data-node-id]",
        "circle.scatter-node-circle[data-node-id]",
      ].join(", "),
    ))
      .map(svgBoxFor)
      .filter((box): box is LayoutDiagnosticBox => Boolean(box));

  function collectOverlapIssues(kind: "label-overlap" | "hit-overlap", boxes: LayoutDiagnosticBox[], threshold: number): void {
    for (let i = 0; i < boxes.length; i += 1) {
      for (let j = i + 1; j < boxes.length; j += 1) {
        const a = boxes[i]!;
        const b = boxes[j]!;
        if (a.nodeId === b.nodeId) continue;
        const area = overlapArea(a, b);
        if (area > threshold) {
          issues.push({
            kind,
            nodeId: a.nodeId,
            otherNodeId: b.nodeId,
            area,
            message: `${kind}: ${a.nodeId} intersects ${b.nodeId} (${area.toFixed(1)}px^2)`,
          });
        }
      }
    }
  }

  collectOverlapIssues("label-overlap", labels, 6);
  collectOverlapIssues("hit-overlap", hits, 18);
  const hitByNodeId = new Map(hits.map((box) => [box.nodeId, box]));
  const edgeAnchorBoxByNodeId = new Map<string, LayoutDiagnosticBox>();
  const layoutEdgeAnchorBoxByNodeId = new Map<string, LayoutDiagnosticBox>();
  edgeAnchorBoxes.forEach((box) => {
    if (!edgeAnchorBoxByNodeId.has(box.nodeId)) {
      edgeAnchorBoxByNodeId.set(box.nodeId, box);
    }
  });
  if (lastLayout && viewState.surfaceViewMode !== "scatter") {
    const mode = structuredSurfaceMode() || "tree";
    Object.entries(lastLayout.pos).forEach(([nodeId, p]) => {
      const rect = mode === "tree" ? treeBoxRect(p) : renderedBoxRect(p);
      layoutEdgeAnchorBoxByNodeId.set(nodeId, {
        nodeId,
        text: map?.state.nodes[nodeId]?.text || "",
        x: rect.x,
        y: rect.y,
        w: rect.w,
        h: rect.h,
      });
    });
  }
  const pointAlong = (points: Array<{ x: number; y: number }>, distance: number): { x: number; y: number } => {
    if (points.length === 0) return { x: 0, y: 0 };
    if (points.length === 1 || distance <= 0) return points[0]!;
    let left = distance;
    for (let index = 1; index < points.length; index += 1) {
      const previous = points[index - 1]!;
      const next = points[index]!;
      const step = Math.hypot(next.x - previous.x, next.y - previous.y);
      if (left <= step || index === points.length - 1) {
        const t = step === 0 ? 0 : Math.min(1, left / step);
        return { x: previous.x + (next.x - previous.x) * t, y: previous.y + (next.y - previous.y) * t };
      }
      left -= step;
    }
    return points[points.length - 1]!;
  };
  const measuredEdges: Array<{ id: string; sourceId: string; targetId: string; parentChild: boolean; length: number; start: { x: number; y: number }; end: { x: number; y: number }; at: (distance: number) => { x: number; y: number } }> = [];
  if (direct && request) {
    for (const edge of request.edges) {
      const points = samplePath(edge.d) || [];
      if (points.length < 2) {
        measuredEdges.push({
          id: edge.id, sourceId: edge.sourceNodeId, targetId: edge.targetNodeId, parentChild: edge.kind === "edge",
          length: 0, start: { x: Number.NaN, y: Number.NaN }, end: { x: Number.NaN, y: Number.NaN }, at: () => ({ x: 0, y: 0 }),
        });
        continue;
      }
      let length = 0;
      for (let index = 1; index < points.length; index += 1) length += Math.hypot(points[index]!.x - points[index - 1]!.x, points[index]!.y - points[index - 1]!.y);
      measuredEdges.push({
        id: edge.id, sourceId: edge.sourceNodeId, targetId: edge.targetNodeId, parentChild: edge.kind === "edge",
        length, start: points[0]!, end: points[points.length - 1]!, at: (distance) => pointAlong(points, distance),
      });
    }
  } else {
    const edgeElements = Array.from(canvas.querySelectorAll<SVGGeometryElement>(
      "path.edge[data-source-node-id][data-target-node-id], path.graph-link[data-source-node-id][data-target-node-id], line.graph-link[data-source-node-id][data-target-node-id]",
    ));
    edgeElements.forEach((edgeEl, index) => {
      const endpoints = svgEdgeEndpoints(edgeEl);
      if (!endpoints) return;
      measuredEdges.push({
        id: edgeEl.getAttribute("data-edge-id") || edgeEl.getAttribute("data-link-id") || `edge-${index}`,
        sourceId: edgeEl.getAttribute("data-source-node-id") || "",
        targetId: edgeEl.getAttribute("data-target-node-id") || "",
        parentChild: edgeEl.classList.contains("edge-tree"),
        length: endpoints.length,
        start: endpoints.start,
        end: endpoints.end,
        at: (distance) => edgeEl.getPointAtLength(distance),
      });
    });
  }
  measuredEdges.forEach((edge) => {
    const sourceId = edge.sourceId;
    const targetId = edge.targetId;
    const edgeId = edge.id;
    const sourceBox = (edge.parentChild ? layoutEdgeAnchorBoxByNodeId.get(sourceId) : null)
      || edgeAnchorBoxByNodeId.get(sourceId)
      || hitByNodeId.get(sourceId);
    const targetBox = (edge.parentChild ? layoutEdgeAnchorBoxByNodeId.get(targetId) : null)
      || edgeAnchorBoxByNodeId.get(targetId)
      || hitByNodeId.get(targetId);
    const endpoints = edge.length >= 2 ? { start: edge.start, end: edge.end, length: edge.length } : null;
    if (!sourceBox || !targetBox || !endpoints) {
      issues.push({
        kind: "edge-dangling-endpoint",
        edgeId,
        nodeId: sourceId || targetId || undefined,
        message: `edge-dangling-endpoint: ${edgeId} cannot resolve source/target geometry`,
      });
      return;
    }
    if (!Number.isFinite(endpoints.start.x + endpoints.start.y + endpoints.end.x + endpoints.end.y)) {
      issues.push({
        kind: "edge-continuity",
        edgeId,
        nodeId: sourceId,
        otherNodeId: targetId,
        message: `edge-continuity: ${edgeId} has a non-finite endpoint`,
      });
      return;
    }
    if (pointInsideBox(endpoints.start, sourceBox)) {
      issues.push({
        kind: "edge-endpoint-inside",
        edgeId,
        nodeId: sourceId,
        message: `edge-endpoint-inside: ${edgeId} starts inside ${sourceId}`,
      });
    }
    if (pointInsideBox(endpoints.end, targetBox)) {
      issues.push({
        kind: "edge-endpoint-inside",
        edgeId,
        nodeId: targetId,
        message: `edge-endpoint-inside: ${edgeId} ends inside ${targetId}`,
      });
    }
    if (endpointDistanceToBox(endpoints.start, sourceBox) > 5 || endpointDistanceToBox(endpoints.end, targetBox) > 5) {
      issues.push({
        kind: "edge-dangling-endpoint",
        edgeId,
        nodeId: sourceId,
        otherNodeId: targetId,
        message: `edge-dangling-endpoint: ${edgeId} is detached from source or target bbox`,
      });
    }
    const sampleCount = Math.min(36, Math.max(10, Math.floor(endpoints.length / 42)));
    for (let sample = 1; sample < sampleCount; sample += 1) {
      const point = edge.at((endpoints.length * sample) / sampleCount);
      for (const box of hits) {
        if (box.nodeId === sourceId || box.nodeId === targetId) continue;
        if (pointInsideBox(point, box, 3)) {
          issues.push({
            kind: "edge-node-penetration",
            edgeId,
            nodeId: box.nodeId,
            message: `edge-node-penetration: ${edgeId} crosses ${box.nodeId}`,
          });
          return;
        }
      }
    }
  });

  if (map && lastLayout && viewState.surfaceViewMode !== "scatter") {
    const pos = lastLayout.pos;
    const direction = viewState.surfaceLayoutDirection;
    Object.values(map.state.nodes).forEach((node) => {
      const parentId = node.parentId;
      if (!parentId) return;
      const parent = pos[parentId];
      const child = pos[node.id];
      if (!parent || !child) return;
      const parentCenter = parent.x + parent.w / 2;
      const childCenter = child.x + child.w / 2;
      const minDelta = 8;
      if (direction === "right" && childCenter < parentCenter + minDelta) {
        issues.push({
          kind: "direction-violation",
          nodeId: node.id,
          otherNodeId: parentId,
          message: `right depth violation: ${node.id} is not right of ${parentId}`,
        });
      }
      if (direction === "left" && childCenter > parentCenter - minDelta) {
        issues.push({
          kind: "direction-violation",
          nodeId: node.id,
          otherNodeId: parentId,
          message: `left depth violation: ${node.id} is not left of ${parentId}`,
        });
      }
    });
  }

  return {
    ok: issues.length === 0,
    mode: viewState.surfaceViewMode,
    space: viewState.surfaceSpace,
    direction: viewState.surfaceLayoutDirection,
    labelCount: labels.length,
    hitCount: hits.length,
    issues,
  };
}

(globalThis as any).__m3eDiagnoseLayout = collectLayoutDiagnostics;

function clientToCanvasPoint(clientX: number, clientY: number): { x: number; y: number } {
  const boardRect = board.getBoundingClientRect();
  return {
    x: (clientX - boardRect.left - viewState.cameraX) / viewState.zoom,
    y: (clientY - boardRect.top - viewState.cameraY) / viewState.zoom,
  };
}

function interactionHalfHeight(nodePos: NodePosition): number {
  return Math.max(VIEWER_TUNING.layout.nodeHitHeight, nodePos.h) / 2;
}

function getNodeHitBounds(nodeId: string): { left: number; right: number; top: number; bottom: number } | null {
  if (!map || !lastLayout) {
    return null;
  }
  const p = lastLayout.pos[nodeId];
  if (!p) {
    return null;
  }
  const displayRootId = currentScopeRootId();
  const left = nodeId === displayRootId ? p.x : p.x - 8;
  const width = nodeId === displayRootId ? p.w : p.w + 36;
  const halfH = interactionHalfHeight(p);
  return {
    left,
    right: left + width,
    top: p.y - halfH,
    bottom: p.y + halfH,
  };
}

function findNodeAtCanvasPoint(x: number, y: number): string | null {
  if (!lastLayout) {
    return null;
  }
  let hitNodeId: string | null = null;
  visibleOrder.forEach((nodeId) => {
    const bounds = getNodeHitBounds(nodeId);
    if (!bounds) {
      return;
    }
    if (x >= bounds.left && x <= bounds.right && y >= bounds.top && y <= bounds.bottom) {
      hitNodeId = nodeId;
    }
  });
  return hitNodeId;
}

function getVisibleChildrenForDrop(parentId: string, sourceId: string): string[] {
  const parent = getNode(parentId);
  const children = visibleChildren(parent);
  const sourceNode = getNode(sourceId);
  if (sourceNode.parentId === parentId) {
    return children.filter((childId) => childId !== sourceId);
  }
  return children;
}

function getReorderLineBounds(parentId: string, index: number, sourceId: string): { x1: number; x2: number } | null {
  if (!lastLayout) {
    return null;
  }
  const parentPos = lastLayout.pos[parentId];
  if (!parentPos) {
    return null;
  }
  const children = getVisibleChildrenForDrop(parentId, sourceId);
  if (children.length === 0) {
    return null;
  }
  const childBounds = children
    .map((childId) => getNodeHitBounds(childId))
    .filter((bounds): bounds is { left: number; right: number; top: number; bottom: number } => Boolean(bounds));
  if (childBounds.length === 0) {
    return null;
  }
  const x1 = Math.min(
    ...childBounds.map((bounds) => bounds.left),
    parentPos.x + parentPos.w - DRAG_REORDER_PARENT_LANE_PAD
  );
  const x2 = Math.max(...childBounds.map((bounds) => bounds.right)) + 20;
  return { x1, x2 };
}

function getSiblingMidpointBand(
  childBounds: Array<{ id: string; top: number; bottom: number; hitLeft: number; hitRight: number }>,
  index: number,
  parentBandBottom: number
): { startY: number; endY: number; lineY: number } {
  const current = childBounds[index]!;
  const prev = childBounds[index - 1];
  const next = childBounds[index + 1];
  const prevMid = prev ? (prev.top + prev.bottom) / 2 : parentBandBottom;
  const currentMid = (current.top + current.bottom) / 2;
  const nextMid = next ? (next.top + next.bottom) / 2 : current.bottom + DRAG_REORDER_TAIL;
  return {
    startY: prev ? (prevMid + currentMid) / 2 : parentBandBottom,
    endY: (currentMid + nextMid) / 2,
    lineY: current.top,
  };
}

function getNextVisibleNodeTopAtDepth(nodeId: string, depth: number): number | null {
  if (!lastLayout) {
    return null;
  }
  const currentIndex = visibleOrder.indexOf(nodeId);
  if (currentIndex < 0) {
    return null;
  }
  for (let index = currentIndex + 1; index < visibleOrder.length; index += 1) {
    const nextNodeId = visibleOrder[index]!;
    const nextPos = lastLayout.pos[nextNodeId];
    if (!nextPos || nextPos.depth !== depth) {
      continue;
    }
    return nextPos.y - interactionHalfHeight(nextPos);
  }
  return null;
}

function canDropUnderParent(sourceId: string | null | undefined, targetParentId: string | null | undefined): boolean {
  if (!sourceId || !targetParentId) {
    return false;
  }
  if (sourceId === targetParentId) {
    return false;
  }
  const sourceNode = getNode(sourceId);
  if (sourceNode.parentId === null) {
    return false;
  }
  if (isDescendant(targetParentId, sourceId)) {
    return false;
  }
  return true;
}

function isInExplicitReparentZone(nodeId: string, x: number, y: number): boolean {
  if (!lastLayout) {
    return false;
  }
  const nodePos = lastLayout.pos[nodeId];
  if (!nodePos) {
    return false;
  }
  const horizontalInset = Math.min(48, Math.max(14, nodePos.w * 0.2));
  const left = nodePos.x + horizontalInset;
  const right = nodePos.x + nodePos.w - horizontalInset;
  const halfH = interactionHalfHeight(nodePos);
  const topEdge = nodePos.y - halfH + DRAG_EDGE_BAND;
  const bottomEdge = nodePos.y + halfH - DRAG_EDGE_BAND;
  return x >= left && x <= right && y >= topEdge && y <= bottomEdge;
}

function proposeReorderDrop(sourceId: string, x: number, y: number): DragDropProposal | null {
  if (!lastLayout) {
    return null;
  }
  const layout = lastLayout;

  for (const parentId of visibleOrder) {
    const parentPos = layout.pos[parentId];
    if (!parentPos || !canDropUnderParent(sourceId, parentId)) {
      continue;
    }

    const children = getVisibleChildrenForDrop(parentId, sourceId);
    if (children.length === 0) {
      continue;
    }

    const childBounds = children
      .map((childId) => {
        const p = layout.pos[childId];
        const hit = getNodeHitBounds(childId);
        if (!p || !hit) {
          return null;
        }
        return {
          id: childId,
          top: hit.top,
          bottom: hit.bottom,
          hitLeft: hit.left,
          hitRight: hit.right,
        };
      })
      .filter((entry): entry is { id: string; top: number; bottom: number; hitLeft: number; hitRight: number } => Boolean(entry));

    if (childBounds.length === 0) {
      continue;
    }

    const x1 = Math.min(
      ...childBounds.map((entry) => entry.hitLeft),
      parentPos.x + parentPos.w - DRAG_REORDER_PARENT_LANE_PAD
    );
    const x2 = Math.max(...childBounds.map((entry) => entry.hitRight)) + 20;
    if (x < x1 || x > x2) {
      continue;
    }

    const parentBandBottom = Math.min(
      parentPos.y + DRAG_CENTER_BAND_HALF,
      childBounds[0]!.top - DRAG_EDGE_BAND
    );
    for (let index = 0; index < childBounds.length; index += 1) {
      const current = childBounds[index]!;
      const beforeBand = getSiblingMidpointBand(childBounds, index, parentBandBottom);
      const isInParentLane = x < current.hitLeft;
      const beforeStart = isInParentLane ? beforeBand.startY : Math.max(beforeBand.startY, current.top - DRAG_EDGE_BAND);
      const beforeEnd = isInParentLane ? beforeBand.endY : current.top + DRAG_EDGE_BAND;
      if (y >= beforeStart && y <= beforeEnd) {
        return {
          kind: "reorder",
          parentId,
          index,
          lineY: beforeBand.lineY,
        };
      }

      const next = childBounds[index + 1];
      if (!next) {
        const nextSameDepthTop = getNextVisibleNodeTopAtDepth(current.id, parentPos.depth + 1);
        const tailBottom = nextSameDepthTop === null
          ? current.bottom + DRAG_REORDER_TAIL
          : Math.min(current.bottom + DRAG_REORDER_TAIL, nextSameDepthTop);
        if (y >= current.bottom && y <= tailBottom) {
          return {
            kind: "reorder",
            parentId,
            index: childBounds.length,
            lineY: (current.bottom + tailBottom) / 2,
          };
        }
        continue;
      }
      if (y >= current.bottom && y <= next.top) {
        return {
          kind: "reorder",
          parentId,
          index: index + 1,
          lineY: (current.bottom + next.top) / 2,
        };
      }
    }
  }

  return null;
}

function proposeDrop(sourceId: string, clientX: number, clientY: number): DragDropProposal | null {
  const point = clientToCanvasPoint(clientX, clientY);
  const reorderProposal = proposeReorderDrop(sourceId, point.x, point.y);
  const targetNodeId = findNodeAtCanvasPoint(point.x, point.y);
  if (targetNodeId) {
    const targetPos = lastLayout?.pos[targetNodeId];
    const targetNode = map?.state.nodes[targetNodeId];
    if (targetPos && targetNode?.parentId) {
      const targetIndex = getVisibleChildrenForDrop(targetNode.parentId, sourceId).indexOf(targetNodeId);
      const targetHalfH = interactionHalfHeight(targetPos);
      const topEdge = targetPos.y - targetHalfH + DRAG_EDGE_BAND;
      const bottomEdge = targetPos.y + targetHalfH - DRAG_EDGE_BAND;
      if (point.y < topEdge && targetIndex >= 0 && canDropUnderParent(sourceId, targetNode.parentId)) {
        return {
          kind: "reorder",
          parentId: targetNode.parentId,
          index: targetIndex,
          lineY: targetPos.y - targetHalfH,
        };
      }
      if (point.y > bottomEdge && targetIndex >= 0 && canDropUnderParent(sourceId, targetNode.parentId)) {
        return {
          kind: "reorder",
          parentId: targetNode.parentId,
          index: targetIndex + 1,
          lineY: targetPos.y + targetHalfH,
        };
      }
    }

    if (reorderProposal) {
      return reorderProposal;
    }

    if (canDropUnderParent(sourceId, targetNodeId) && isInExplicitReparentZone(targetNodeId, point.x, point.y)) {
      return {
        kind: "reparent",
        parentId: targetNodeId,
      };
    }
  }

  return reorderProposal;
}

function canDropAllUnderParent(sourceIds: string[], targetParentId: string): boolean {
  return sourceIds.every((sourceId) => canDropUnderParent(sourceId, targetParentId));
}

function proposeDropForSources(sourceIds: string[], clientX: number, clientY: number): DragDropProposal | null {
  if (sourceIds.length === 0) {
    return null;
  }
  if (sourceIds.length === 1) {
    return proposeDrop(sourceIds[0]!, clientX, clientY);
  }
  const point = clientToCanvasPoint(clientX, clientY);
  const targetNodeId = findNodeAtCanvasPoint(point.x, point.y);
  if (!targetNodeId) {
    return null;
  }
  if (!canDropAllUnderParent(sourceIds, targetNodeId)) {
    return null;
  }
  return {
    kind: "reparent",
    parentId: targetNodeId,
  };
}

function normalizeSelectionState(): void {
  if (!map) {
    return;
  }

  if (!map.state.nodes[viewState.selectedNodeId] || !isNodeInScope(viewState.selectedNodeId)) {
    viewState.selectedNodeId = preferredSelectionForScope(normalizedCurrentScopeId());
  }

  const normalizedSelectedIds = new Set<string>();
  viewState.selectedNodeIds.forEach((nodeId) => {
    if (map!.state.nodes[nodeId] && isNodeInScope(nodeId)) {
      normalizedSelectedIds.add(nodeId);
    }
  });
  viewState.selectedNodeIds = normalizedSelectedIds;

  if (!viewState.selectedNodeIds.has(viewState.selectedNodeId)) {
    viewState.selectedNodeIds.add(viewState.selectedNodeId);
  }

  if (viewState.selectionAnchorId && !viewState.selectedNodeIds.has(viewState.selectionAnchorId)) {
    viewState.selectionAnchorId = null;
  }

  const normalizedReparentSourceIds = new Set<string>();
  viewState.reparentSourceIds.forEach((nodeId) => {
    if (map!.state.nodes[nodeId]) {
      normalizedReparentSourceIds.add(nodeId);
    }
  });
  viewState.reparentSourceIds = normalizedReparentSourceIds;

  if (viewState.clipboardState?.type === "cut") {
    const normalizedCutSourceIds = new Set<string>();
    viewState.clipboardState.sourceIds.forEach((nodeId) => {
      if (map!.state.nodes[nodeId]) {
        normalizedCutSourceIds.add(nodeId);
      }
    });
    viewState.clipboardState = normalizedCutSourceIds.size > 0
      ? { type: "cut", sourceIds: normalizedCutSourceIds }
      : null;
  }

  if (viewState.linkSourceNodeId && !map.state.nodes[viewState.linkSourceNodeId]) {
    viewState.linkSourceNodeId = "";
  }
  if (viewState.selectedLinkId && !map.state.links?.[viewState.selectedLinkId]) {
    viewState.selectedLinkId = "";
  }
  if (selectedGraphLinkId && !map.state.links?.[selectedGraphLinkId]) {
    selectedGraphLinkId = null;
  }
}

function syncSelectionMetadata(): void {
  if (map) renderedMetaPrefix = renderedMetaPrefix.replace(/( \| savedAt: )[^|]*/, `$1${map.savedAt} `);
  const selected = map?.state.nodes[viewState.selectedNodeId];
  const proposal = viewState.dragState?.proposal;
  const parentLabel = proposal ? (map?.state.nodes[proposal.parentId]?.text ?? proposal.parentId) : "";
  const dropLabel = proposal?.kind === "reparent" ? `child of ${parentLabel}`
    : proposal?.kind === "reorder" ? `reorder in ${parentLabel} @ ${proposal.index}` : "none";
  metaEl.dataset.selectedNodeId = selected?.id || "";
  metaEl.dataset.selectedLinkId = liveNetwork && selectedGraphLinkId || "";
  metaEl.dataset.selectedNodeLabel = selected ? uiLabel(selected) : "";
  metaEl.textContent = `${renderedMetaPrefix} | selected: ${selected ? uiLabel(selected) : "n/a"} (${viewState.selectedNodeIds.size})${renderedMetaSuffix} | drop-target: ${dropLabel}`;
}

let selectionRefreshFrame: number | null = null;
function nodeSelectionView(id: string) {
  return lineSelection.nodeView(id, {
    selected: viewState.selectedNodeIds.has(id),
    multiSelected: viewState.selectedNodeIds.has(id),
    primarySelected: viewState.selectedNodeId === id,
  });
}

/** Frame paint and its controls form one selection presentation transaction. */
function syncNodeSelectionPresentation(): void {
  syncSelectionMetadata();
  syncNodeComponentUi();
  syncInlineEditorPosition();
  syncNodeResizeHandle();
}

/** Keep mark hits below every node body, including incremental selection and geometry updates. */
function separateNodeDetailHit(svg: string): { body: string; hit: string } {
  let hit = "";
  const body = svg.replace(/<rect class="details-indicator-hit"[^>]*\/>/g, markup => { hit += markup; return ""; });
  return { body, hit };
}
function patchSvgNodeWithDetailHit(id: string, svg: string): void {
  const split = separateNodeDetailHit(svg);
  retainedSvgScene.patch(`detail-hit:node:${id}`, split.hit);
  retainedSvgScene.patch(`node:${id}`, split.body);
}

/** Interaction state does not invalidate metrics, layout, edges or node content. */
function refreshSvgNodeInteraction(id: string): void {
  const previous = nodeDrawInputs.get(id);
  // Lane names and the root heading are frame text, not node cards.
  canvas.querySelector(`[data-lane-header][data-node-id="${CSS.escape(id)}"]`)?.classList.toggle("selected", viewState.selectedNodeIds.has(id));
  if (!previous) return;
  const selection = nodeSelectionView(id);
  const node = map?.state.nodes[id];
  const input: NodeDrawInput = { ...previous, view: { ...previous.view,
    ...selection,
    dragSource: viewState.dragState?.sourceNodeId === id,
    dropTarget: id === dropReceiverId(),
  }, content: previous.content.kind === "paint" && node && paintedContent(node, previous.position, selection) || previous.content };
  patchSvgNodeWithDetailHit(id, renderNodeSvg(input).svg + (nodeAuxMarkup.get(id) || ""));
  const fragment = retainedSvgScene.element(`node:${id}`);
  if (fragment && (scriptPaint.active || viewerFilter.getSnapshot().result.active)) {
    const { result, selection } = viewerFilter.getSnapshot();
    filterScene.apply(fragment, result, selection, map?.state.nodes || {}, scriptPaint);
  }
  nodeDrawInputs.set(id, input);
}

let fileReceiverId: string | null = null;
/** The node that the nodes or the files being dragged over the map would become children of. */
function dropReceiverId(): string | null {
  const proposal = viewState.dragState?.proposal;
  return proposal?.kind === "reparent" ? proposal.parentId : fileReceiverId;
}

const paintedDragNodes = new Set<string>();
const dragOverlayFrame = new FrameInvalidation(() => {
  if (isWebGLRendererActive()) {
    syncWebGLInteraction(); // Also with a render ahead: while Disperse settles, a render moves the nodes and nothing else.
    syncSelectionMetadata();
    return;
  }
  if (_renderScheduled) return;
  const next = new Set<string>();
  const drag = viewState.dragState;
  if (drag) next.add(drag.sourceNodeId);
  if (dropReceiverId()) next.add(dropReceiverId()!);
  new Set([...paintedDragNodes, ...next]).forEach(refreshSvgNodeInteraction);
  paintedDragNodes.clear(); next.forEach(id => paintedDragNodes.add(id));
  if (canvas.dataset.directPaint === "1" && canvasTiles && paintCanvas && !paintCanvas.hidden) canvasTiles.setChrome(canvasChrome());
  let markup = "";
  if (drag?.proposal?.kind === "reorder") {
    const p = drag.proposal;
    const bounds = getReorderLineBounds(p.parentId, p.index, drag.sourceNodeId);
    if (bounds) markup = `<line class="reorder-line" x1="${bounds.x1}" y1="${p.lineY}" x2="${bounds.x2}" y2="${p.lineY}" />`;
  }
  retainedSvgScene.patch("drag-overlays", markup);
  syncSelectionMetadata();
});

/** Selection and preview replace only changed owners in the retained tiles.
 * A Force frame can have moved the endpoints since the last scene collection. */
function refreshDisperseSelection(request: DirectSceneRequest, selection: DirectSelection, changed: Set<string>): void {
  const edges = selection.update(viewState.selectedNodeId, navigationTarget, changed);
  if (!changed.size && !edges.size) return;
  const commands: PaintCommand[] = [];
  for (const id of changed) {
    const node = selection.nodes.get(id);
    if (!node) continue;
    node.selected = viewState.selectedNodeIds.has(id);
    node.primary = viewState.selectedNodeId === id;
    commands.push(...nodePaintCommands(node));
  }
  for (const edge of edges) {
    const source = lastLayout?.pos[edge.sourceNodeId], target = lastLayout?.pos[edge.targetNodeId];
    if (!source || !target) continue;
    const line = scatterLineEndpoints(source, target);
    edge.d = `M ${line.x1} ${line.y1} L ${line.x2} ${line.y2}`;
    edge.labelX = line.mx;
    edge.labelY = line.my - 10;
    changed.add(edgePaintOwner(edge));
    commands.push(...edgeCommands(edge, request.surface, request.theme));
  }
  updateDirectPaint({ commands }, changed);
}

/** Rows show the selection too, so a node that draws one of the changed nodes is painted again with them. */
function markSelectedRows(request: DirectSceneRequest, changed: Set<string>): void {
  for (const node of request.nodes) {
    if (!node.rows?.rows.some((row) => changed.has(row.nodeId))) continue;
    for (const row of node.rows.rows) row.selected = viewState.selectedNodeIds.has(row.nodeId);
    changed.add(node.id);
  }
}

function scheduleSelectionRefresh(): void {
  if (!lastLayout || webglPaintedLink !== selectedGraphLinkId) {
    scheduleRender();
    return;
  }
  if (selectionRefreshFrame !== null) return;
  selectionRefreshFrame = requestAnimationFrame(() => {
    selectionRefreshFrame = null;
    if (_renderScheduled) return;
    const webgl = isWebGLRendererActive() && webglProjection && webglLastSnapshot;
    const changed = new Set<string>();
    webglPaintedSelection.forEach((id) => { if (!viewState.selectedNodeIds.has(id)) changed.add(id); });
    viewState.selectedNodeIds.forEach((id) => { if (!webglPaintedSelection.has(id)) changed.add(id); });
    if (webglPaintedPrimary !== viewState.selectedNodeId) {
      changed.add(webglPaintedPrimary); changed.add(viewState.selectedNodeId);
    }
    changed.delete("");
    if (directRequest) markSelectedRows(directRequest, changed);
    if (directSelection && directRequest) {
      refreshDisperseSelection(directRequest, directSelection, changed);
    } else if (changed.size && !webgl && canvas.dataset.directPaint === "1" && directRequest) {
      for (const id of changed) {
        const node = directRequest.nodes.find((item) => item.id === id);
        if (!node) continue;
        node.selected = viewState.selectedNodeIds.has(id);
        node.primary = viewState.selectedNodeId === id;
      }
      const built = buildDirectScene(directRequest);
      directSnapshot = built.snapshot;
      directCollapseHits = built.collapseHits;
      directRowHits = built.rowHits;
      showCanvasPaint();
    } else if (changed.size && !webgl) {
      changed.forEach(refreshSvgNodeInteraction);
    } else if (changed.size && webgl && canvas.dataset.directPaint === "1" && directRequest) {
      for (const id of changed) {
        const node = directRequest.nodes.find((item) => item.id === id);
        if (!node) continue;
        node.selected = viewState.selectedNodeIds.has(id);
        node.primary = viewState.selectedNodeId === id;
      }
      const scene = webglProjection!.updateNodePaint(paintDirectNodes(directRequest, changed), changed);
      if (scene) webglLastSnapshot = { ...webglLastSnapshot!, paintScene: scene };
    } else if (changed.size && webgl) {
      // Retain layout, hit geometry and all unrelated GPU tiles. Only old/new
      // selection paint changes; keep the canonical SVG's fill/font styling.
      changed.forEach((id) => {
        retainedSvgScene.invalidate(`node:${id}`);
        capturedNodeElements(canvas, id).forEach((element) => {
          element.classList.toggle("selected", viewState.selectedNodeIds.has(id));
          element.classList.toggle("multi-selected", viewState.selectedNodeIds.has(id));
          element.classList.toggle("primary-selected", viewState.selectedNodeId === id);
        });
      });
      applyViewFilter();
      const paint = captureHiddenNodePaint(canvas, changed);
      const scene = webglProjection!.updateNodePaint(paint, changed);
      if (scene) webglLastSnapshot = { ...webglLastSnapshot!, paintScene: scene };
    }
    webglPaintedSelection = new Set(viewState.selectedNodeIds);
    webglPaintedPrimary = viewState.selectedNodeId;
    syncWebGLInteraction();
    syncNodeSelectionPresentation();
    syncLinearCaretToSelectedNode();
  });
}

function setSingleSelection(nodeId: string, renderNow = true): void {
  getNode(nodeId);
  if (!isNodeInScope(nodeId)) {
    return;
  }
  rowCursor = null;
  viewState.selectedLinkId = "";
  selectedGraphLinkId = null;
  lineSelection.node(nodeId);
  if (liveNetwork) setStatus(liveNetwork.describe(nodeId), false, Infinity);
  viewState.selectedNodeId = nodeId;
  viewState.selectedNodeIds = new Set([nodeId]);
  viewState.selectionAnchorId = null;
  syncV4Panel(false);
  if (renderNow) {
    scheduleSelectionRefresh();
  }
}

function getVisibleRangeSelection(anchorId: string, targetId: string, order: readonly string[] = visibleOrder): Set<string> {
  const anchorIndex = order.indexOf(anchorId);
  const targetIndex = order.indexOf(targetId);
  if (anchorIndex < 0 || targetIndex < 0) {
    return new Set([targetId]);
  }
  const start = Math.min(anchorIndex, targetIndex);
  const end = Math.max(anchorIndex, targetIndex);
  return new Set(order.slice(start, end + 1));
}

function setRangeSelection(targetId: string, order: readonly string[] = visibleOrder): void {
  rowCursor = null;
  lineSelection.node(targetId);
  viewState.selectedLinkId = "";
  selectedGraphLinkId = null;
  const anchorId = viewState.selectionAnchorId && map?.state.nodes[viewState.selectionAnchorId]
    ? viewState.selectionAnchorId
    : viewState.selectedNodeId;
  if (!anchorId) {
    setSingleSelection(targetId);
    return;
  }
  viewState.selectedNodeId = targetId;
  viewState.selectionAnchorId = anchorId;
  viewState.selectedNodeIds = getVisibleRangeSelection(anchorId, targetId, order);
  viewState.selectedNodeIds.add(targetId);
  syncV4Panel(false);
  scheduleSelectionRefresh();
}

function toggleNodeSelection(nodeId: string): void {
  rowCursor = null;
  lineSelection.node(nodeId);
  viewState.selectedLinkId = "";
  selectedGraphLinkId = null;
  viewState.selectionAnchorId = nodeId;
  if (viewState.selectedNodeIds.has(nodeId)) {
    if (viewState.selectedNodeIds.size === 1) {
      viewState.selectedNodeId = nodeId;
      scheduleSelectionRefresh();
      return;
    }
    viewState.selectedNodeIds.delete(nodeId);
    if (viewState.selectedNodeId === nodeId) {
      viewState.selectedNodeId = viewState.selectedNodeIds.values().next().value as string;
    }
    syncV4Panel(false);
    scheduleSelectionRefresh();
    return;
  }

  viewState.selectedNodeIds.add(nodeId);
  viewState.selectedNodeId = nodeId;
  syncV4Panel(false);
  scheduleSelectionRefresh();
}

function selectNode(nodeId: string): void {
  setSingleSelection(nodeId);
}

function selectGraphLink(linkId: string): void {
  if (markdownPreviewTarget?.kind === "edges" && markdownPreviewTarget.linkIds.includes(linkId)) pinDetailsHoverPreview();
  lineSelection.click(linkId);
}

function selectByPointerModifiers(nodeId: string, options: { toggle: boolean; range: boolean }): void {
  getNode(nodeId);
  if (!isNodeInScope(nodeId)) {
    return;
  }
  if (options.range) {
    setRangeSelection(nodeId);
    return;
  }
  if (options.toggle) {
    toggleNodeSelection(nodeId);
    return;
  }
  setSingleSelection(nodeId);
}

function updateScopeInUrl(scopeId: string): void {
  if (scopeView.active()) return;
  if (STANDALONE_FIXTURE_VIEWER) {
    const params = new URLSearchParams(window.location.search);
    if (!map || scopeId === map.state.rootId) {
      params.delete("scope");
    } else {
      params.set("scope", scopeId);
    }
    const qs = params.toString();
    history.replaceState(history.state, "", qs ? `?${qs}` : window.location.pathname);
    return;
  }
  const path = buildViewerPath(BASE_PATH, {
    workspaceId: viewerLocation?.workspaceId, mapId: REQUESTED_MAP_ID || LOCAL_MAP_ID,
    scopeId: !map || scopeId === map.state.rootId ? null : scopeId,
  });
  history.replaceState(history.state, "", withCanonicalQuery(path, window.location.search));
}

function EnterScopeCommand(scopeId = viewState.selectedNodeId): void {
  if (!map || !map.state.nodes[scopeId]) {
    return;
  }
  const currentScopeId = normalizedCurrentScopeId();
  if (scopeId === currentScopeId) {
    return;
  }
  if (scopeView.moveTo(scopeId)) return;
  stopScatterAnimation(true); disperseForce.invalidate(); disperseForceKey = "";
  viewState.scopeHistory.push(currentScopeId);
  viewState.currentScopeId = scopeId;
  viewState.currentScopeRootId = scopeId;
  viewState.surfaceViewMode = inferSurfaceViewModeForScope(scopeId);
  viewState.surfaceSpace = inferSurfaceSpaceForScope(scopeId, viewState.surfaceViewMode);
  viewState.surfaceLayoutDirection = inferSurfaceLayoutDirectionForScope(scopeId);
  setSingleSelection(preferredSelectionForScope(scopeId), false);
  normalizeSelectionState();
  const anchor = captureScopeAnchor(scopeId);
  render();
  alignToScopeAnchor(anchor);
  triggerCameraMove("scope");
  setStatus(`Entered scope: ${getNode(scopeId).text}`);
  updateScopeInUrl(scopeId);
}

function ExitScopeCommand(): void {
  if (!map || viewState.scopeHistory.length === 0) {
    return;
  }
  if (scopeView.moveTo(viewState.scopeHistory[viewState.scopeHistory.length - 1]!)) return;
  stopScatterAnimation(true); disperseForce.invalidate(); disperseForceKey = "";
  const exitedScopeId = normalizedCurrentScopeId();
  const previousScopeId = viewState.scopeHistory.pop()!;
  viewState.currentScopeId = map.state.nodes[previousScopeId] ? previousScopeId : map.state.rootId;
  viewState.currentScopeRootId = viewState.currentScopeId;
  viewState.surfaceViewMode = inferSurfaceViewModeForScope(viewState.currentScopeId);
  viewState.surfaceSpace = inferSurfaceSpaceForScope(viewState.currentScopeId, viewState.surfaceViewMode);
  viewState.surfaceLayoutDirection = inferSurfaceLayoutDirectionForScope(viewState.currentScopeId);
  const selectionAfterExit =
    map.state.nodes[exitedScopeId] && isNodeInScope(exitedScopeId)
      ? exitedScopeId
      : preferredSelectionForScope(viewState.currentScopeId);
  setSingleSelection(selectionAfterExit, false);
  normalizeSelectionState();
  const anchor = captureScopeAnchor(exitedScopeId);
  render();
  alignToScopeAnchor(anchor);
  triggerCameraMove("scope");
  setStatus(`Exited scope: ${getNode(viewState.currentScopeId).text}`);
  updateScopeInUrl(viewState.currentScopeId);
}

// ---- .mm (Freeplane/FreeMind) export ----

function escapeXmlAttr(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function downloadMm(rootId?: string): void {
  if (scopeView.blocks("Export from the viewer")) return;
  const state = stateForExport(rootId);
  const xml = treeToMm(state);
  const blob = new Blob([xml], { type: "application/xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  const rootText = state.nodes[state.rootId]?.text || "export";
  const safeName = rootText.replace(/[<>:"/\\|?*]/g, "_").substring(0, 100);
  anchor.download = `${safeName}.mm`;
  anchor.click();
  URL.revokeObjectURL(url);
  setStatus("Exported as .mm (FreeMind/Freeplane)");
}

// ── Home Screen ──

function collectFolderTree(parentId: string): { id: string; label: string; childCount: number; subFolders: ReturnType<typeof collectFolderTree> }[] {
  if (!map) {
    return [];
  }
  const parent = map.state.nodes[parentId];
  if (!parent) {
    return [];
  }
  const result: { id: string; label: string; childCount: number; subFolders: ReturnType<typeof collectFolderTree> }[] = [];
  for (const childId of parent.children || []) {
    const child = map.state.nodes[childId];
    if (!child) {
      continue;
    }
    if (isFolderNode(child)) {
      result.push({
        id: child.id,
        label: uiLabel(child),
        childCount: countHiddenDescendants(child.id),
        subFolders: collectFolderTree(child.id),
      });
    }
  }
  return result;
}

function renderScopeTree(
  container: HTMLElement,
  folders: ReturnType<typeof collectFolderTree>,
): void {
  container.innerHTML = "";
  for (const folder of folders) {
    const hasChildren = folder.subFolders.length > 0;

    const row = document.createElement("div");
    row.className = "home-scope-row";
    row.dataset.scopeId = folder.id;

    const toggle = document.createElement("button");
    toggle.className = "home-scope-toggle" + (hasChildren ? "" : " no-children");
    toggle.textContent = "\u25B6";
    toggle.type = "button";

    const name = document.createElement("span");
    name.className = "home-scope-name";
    name.textContent = folder.label;

    const count = document.createElement("span");
    count.className = "home-scope-count";
    count.textContent = `${folder.childCount} nodes`;

    row.appendChild(toggle);
    row.appendChild(name);
    row.appendChild(count);
    container.appendChild(row);

    let childContainer: HTMLElement | null = null;
    if (hasChildren) {
      childContainer = document.createElement("div");
      childContainer.className = "home-scope-children";
      childContainer.hidden = true;
      renderScopeTree(childContainer, folder.subFolders);
      container.appendChild(childContainer);
    }

    toggle.addEventListener("click", (e) => {
      e.stopPropagation();
      if (!childContainer) {
        return;
      }
      const isExpanded = !childContainer.hidden;
      childContainer.hidden = isExpanded;
      toggle.classList.toggle("expanded", !isExpanded);
    });

    row.addEventListener("click", () => {
      hideHomeScreen();
      EnterScopeCommand(folder.id);
    });
  }
}

function buildHomeBreadcrumb(): void {
  if (!map || !homeScreenEl) {
    return;
  }
  const existingBreadcrumb = homeScreenEl.querySelector(".home-breadcrumb");
  if (existingBreadcrumb) {
    existingBreadcrumb.remove();
  }

  const scopeId = currentScopeRootId();
  if (!scopeId || scopeId === map.state.rootId) {
    return;
  }

  const pathIds = scopePathIds(scopeId);
  if (pathIds.length <= 1) {
    return;
  }

  const breadcrumb = document.createElement("div");
  breadcrumb.className = "home-breadcrumb";

  for (let i = 0; i < pathIds.length; i++) {
    if (i > 0) {
      const sep = document.createElement("span");
      sep.className = "home-breadcrumb-sep";
      sep.textContent = "/";
      breadcrumb.appendChild(sep);
    }

    const nodeId = pathIds[i];
    const isLast = i === pathIds.length - 1;
    const label = nodeId === map.state.rootId ? "root" : uiLabel(map.state.nodes[nodeId]);

    const item = document.createElement("button");
    item.className = "home-breadcrumb-item" + (isLast ? " current" : "");
    item.textContent = label;
    item.type = "button";

    if (!isLast) {
      item.addEventListener("click", () => {
        hideHomeScreen();
        EnterScopeCommand(nodeId);
      });
    }

    breadcrumb.appendChild(item);
  }

  const homeBody = homeScreenEl.querySelector(".home-body");
  if (homeBody) {
    homeBody.insertBefore(breadcrumb, homeBody.firstChild);
  }
}

function showHomeScreen(): void {
  if (!homeScreenEl || !homeScopeTreeEl || !map) {
    return;
  }
  homeScreenVisible = true;
  homeScreenEl.hidden = false;
  scopeNavBtn?.setAttribute("aria-expanded", "true");
  appEl?.classList.add("home-active");

  const rootId = map.state.rootId;
  const folders = collectFolderTree(rootId);
  renderScopeTree(homeScopeTreeEl, folders);
  buildHomeBreadcrumb();
}

function hideHomeScreen(): void {
  if (!homeScreenEl) {
    return;
  }
  homeScreenVisible = false;
  homeScreenEl.hidden = true;
  scopeNavBtn?.setAttribute("aria-expanded", "false");
  appEl?.classList.remove("home-active");
  focusBoard(board);
}

function toggleHomeScreen(): void {
  if (homeScreenVisible) {
    hideHomeScreen();
    return;
  }
  showHomeScreen();
}

scopeNavBtn?.addEventListener("click", () => {
  toggleHomeScreen();
});

scopeNavCloseBtn?.addEventListener("click", () => {
  hideHomeScreen();
});

localFsToggleBtn?.addEventListener("click", () => {
  toggleLocalFsPanel();
});

localFsCloseBtn?.addEventListener("click", () => {
  hideLocalFsPanel();
});

localFsConnectBtn?.addEventListener("click", () => {
  void connectLocalFsRoot();
});

localFsRefreshBtn?.addEventListener("click", () => {
  resetLocalFsTree();
  void loadLocalFsDirectory("", true);
});

localFsRootInputEl?.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    void connectLocalFsRoot();
  }
});

// ---- Entity List Panel ----

function collectEntityTree(parentId: string): { id: string; label: string; nodeType: string; children: ReturnType<typeof collectEntityTree> }[] {
  if (!map) {
    return [];
  }
  const parent = map.state.nodes[parentId];
  if (!parent) {
    return [];
  }
  const result: { id: string; label: string; nodeType: string; children: ReturnType<typeof collectEntityTree> }[] = [];
  for (const childId of parent.children || []) {
    const child = map.state.nodes[childId];
    if (!child) {
      continue;
    }
    result.push({
      id: child.id,
      label: uiLabel(child),
      nodeType: child.nodeType || "text",
      children: collectEntityTree(child.id),
    });
  }
  return result;
}

function highlightText(text: string, query: string): string {
  if (!query) {
    return escapeHtml(text);
  }
  const escaped = escapeHtml(text);
  const escapedQuery = escapeHtml(query);
  const regex = new RegExp(`(${escapedQuery.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "gi");
  return escaped.replace(regex, '<span class="entity-highlight">$1</span>');
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function filterEntityTree(
  nodes: ReturnType<typeof collectEntityTree>,
  query: string,
): ReturnType<typeof collectEntityTree> {
  if (!query) {
    return nodes;
  }
  const lowerQuery = query.toLowerCase();
  const result: ReturnType<typeof collectEntityTree> = [];
  for (const node of nodes) {
    const filteredChildren = filterEntityTree(node.children, query);
    if (node.label.toLowerCase().includes(lowerQuery) || filteredChildren.length > 0) {
      result.push({
        ...node,
        children: filteredChildren,
      });
    }
  }
  return result;
}

function renderEntityTree(
  container: HTMLElement,
  nodes: ReturnType<typeof collectEntityTree>,
  query: string,
  forceExpand: boolean,
): void {
  container.innerHTML = "";
  for (const node of nodes) {
    const hasChildren = node.children.length > 0;

    const row = document.createElement("div");
    row.className = "entity-row";
    if (viewState.selectedNodeId === node.id) {
      row.classList.add("is-selected");
    }
    row.dataset.nodeId = node.id;

    const toggle = document.createElement("button");
    toggle.className = "entity-toggle" + (hasChildren ? "" : " no-children");
    toggle.textContent = "\u25B6";
    toggle.type = "button";
    if (forceExpand && hasChildren) {
      toggle.classList.add("expanded");
    }

    const name = document.createElement("span");
    name.className = "entity-name";
    name.innerHTML = highlightText(node.label, query);

    row.appendChild(toggle);
    row.appendChild(name);

    if (node.nodeType === "folder") {
      const badge = document.createElement("span");
      badge.className = "entity-badge entity-badge-folder";
      badge.textContent = "folder";
      row.appendChild(badge);
      // Show lock badge on folder nodes in entity tree
      const folderLock = scopeLockMap.get(node.id);
      if (folderLock) {
        const lockBadge = document.createElement("span");
        const isOwn = folderLock.entityId === collabEntityId;
        lockBadge.className = "entity-scope-lock-badge " + (isOwn ? "lock-own" : "lock-other");
        lockBadge.textContent = isOwn ? "\uD83D\uDD12" : "\uD83D\uDD12";
        lockBadge.title = `Locked by ${folderLock.displayName}`;
        row.appendChild(lockBadge);
      }
    } else if (node.nodeType === "alias") {
      const actualNode = map ? map.state.nodes[node.id] : null;
      const broken = actualNode ? isBrokenAlias(actualNode) : false;
      const badge = document.createElement("span");
      if (broken) {
        badge.className = "entity-badge entity-badge-broken";
        badge.textContent = "broken";
        row.classList.add("alias-broken-row");
        // Add repair and delete buttons
        const repairBtn = document.createElement("button");
        repairBtn.className = "entity-alias-action-btn repair-btn";
        repairBtn.textContent = "Repair";
        repairBtn.title = "Convert to text node";
        repairBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          repairBrokenAlias(node.id);
        });
        const deleteBtn = document.createElement("button");
        deleteBtn.className = "entity-alias-action-btn delete-btn";
        deleteBtn.textContent = "Delete";
        deleteBtn.title = "Remove broken alias";
        deleteBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          deleteBrokenAlias(node.id);
        });
        row.appendChild(badge);
        row.appendChild(repairBtn);
        row.appendChild(deleteBtn);
      } else {
        badge.className = "entity-badge entity-badge-alias";
        badge.textContent = "alias";
        row.appendChild(badge);
      }
    }

    container.appendChild(row);

    let childContainer: HTMLElement | null = null;
    if (hasChildren) {
      childContainer = document.createElement("div");
      childContainer.className = "entity-children";
      childContainer.hidden = !forceExpand;
      renderEntityTree(childContainer, node.children, query, forceExpand);
      container.appendChild(childContainer);
    }

    toggle.addEventListener("click", (e) => {
      e.stopPropagation();
      if (!childContainer) {
        return;
      }
      const isExpanded = !childContainer.hidden;
      childContainer.hidden = isExpanded;
      toggle.classList.toggle("expanded", !isExpanded);
    });

    row.addEventListener("click", (e) => {
      if ((e.target as HTMLElement).closest(".entity-toggle")) {
        return;
      }
      hideEntityListPanel();
      setSingleSelection(node.id);
      centerOnNode(node.id, Math.max(1, viewState.zoom));
      setStatus(`Focused: ${node.label}`);
    });
  }
}

function buildEntityList(query = ""): void {
  if (!map || !entityListTreeEl) {
    return;
  }
  const scopeRoot = currentScopeRootId();
  const allNodes = collectEntityTree(scopeRoot);
  const filtered = filterEntityTree(allNodes, query);
  const forceExpand = Boolean(query);
  renderEntityTree(entityListTreeEl, filtered, query, forceExpand);
  applyPresenceBadges();
  applyChangeHighlights();
}

function showEntityListPanel(): void {
  if (!entityListPanelEl || !map) {
    return;
  }
  entityListVisible = true;
  entityListPanelEl.hidden = false;
  if (entityListSearchEl) {
    entityListSearchEl.value = "";
  }
  buildEntityScopeList();
  buildEntityList();
  startPresenceWatch();
  applyPresenceBadges();
  fetchChangedNodes();
}

function hideEntityListPanel(): void {
  if (!entityListPanelEl) {
    return;
  }
  entityListVisible = false;
  entityListPanelEl.hidden = true;
  stopPresenceWatch();
  focusBoard(board);
}

function toggleEntityListPanel(): void {
  if (entityListVisible) {
    hideEntityListPanel();
  } else {
    showEntityListPanel();
  }
}

if (entityListSearchEl) {
  entityListSearchEl.addEventListener("input", () => {
    buildEntityList(entityListSearchEl!.value.trim());
  });
  entityListSearchEl.addEventListener("keydown", (e) => {
    e.stopPropagation();
  });
}

if (entityListCloseBtn) {
  entityListCloseBtn.addEventListener("click", () => {
    hideEntityListPanel();
  });
}

// ---- Entity Scope List (Frames-style) ----

function buildEntityScopeList(): void {
  if (!entityScopeListEl || !map) {
    return;
  }
  entityScopeListEl.innerHTML = "";

  const rootId = map.state.rootId;
  const folders = collectFolderTree(rootId);
  const currentScope = currentScopeRootId();

  // Add root scope entry
  const rootRow = document.createElement("div");
  rootRow.className = "entity-scope-row" + (currentScope === rootId ? " is-current-scope" : "");
  rootRow.dataset.scopeId = rootId;

  const rootIcon = document.createElement("span");
  rootIcon.className = "entity-scope-icon";
  rootIcon.textContent = "\u25C6";

  const rootName = document.createElement("span");
  rootName.className = "entity-scope-name";
  rootName.textContent = uiLabel(map.state.nodes[rootId]) || "Root";

  rootRow.appendChild(rootIcon);
  rootRow.appendChild(rootName);

  // Lock badge for root scope
  appendScopeLockBadge(rootRow, rootId);

  entityScopeListEl.appendChild(rootRow);

  rootRow.addEventListener("click", () => {
    EnterScopeCommand(rootId);
    buildEntityScopeList();
    buildEntityList(entityListSearchEl?.value.trim() || "");
  });

  rootRow.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    showScopeLockContextMenu(e.clientX, e.clientY, rootId);
  });

  // Add folder scopes recursively
  renderEntityScopeItems(entityScopeListEl, folders, currentScope, 1);
}

function renderEntityScopeItems(
  container: HTMLElement,
  folders: ReturnType<typeof collectFolderTree>,
  currentScope: string,
  depth: number,
): void {
  for (const folder of folders) {
    const row = document.createElement("div");
    row.className = "entity-scope-row" + (currentScope === folder.id ? " is-current-scope" : "");
    row.dataset.scopeId = folder.id;
    row.style.paddingLeft = `${8 + depth * 12}px`;

    const icon = document.createElement("span");
    icon.className = "entity-scope-icon";
    icon.textContent = "\u25C7";

    const name = document.createElement("span");
    name.className = "entity-scope-name";
    name.textContent = folder.label;

    const count = document.createElement("span");
    count.className = "entity-scope-count";
    count.textContent = `${folder.childCount}`;

    row.appendChild(icon);
    row.appendChild(name);
    row.appendChild(count);

    // Lock badge for this folder scope
    appendScopeLockBadge(row, folder.id);

    container.appendChild(row);

    row.addEventListener("click", () => {
      EnterScopeCommand(folder.id);
      buildEntityScopeList();
      buildEntityList(entityListSearchEl?.value.trim() || "");
    });

    row.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      showScopeLockContextMenu(e.clientX, e.clientY, folder.id);
    });

    if (folder.subFolders.length > 0) {
      renderEntityScopeItems(container, folder.subFolders, currentScope, depth + 1);
    }
  }
}

function appendScopeLockBadge(row: HTMLElement, scopeId: string): void {
  const lock = scopeLockMap.get(scopeId);
  if (!lock) {
    return;
  }
  const badge = document.createElement("span");
  const isOwn = lock.entityId === collabEntityId;
  badge.className = "entity-scope-lock-badge " + (isOwn ? "lock-own" : "lock-other");
  badge.textContent = isOwn ? "\uD83D\uDD12 You" : "\uD83D\uDD12 " + lock.displayName;
  badge.title = `Locked by ${lock.displayName} (priority ${lock.priority})`;
  row.appendChild(badge);
}

function buildMapPath(nodeId: string): string | null {
  if (!map) return null;
  const nodes = map.state.nodes;
  const pathNodes: TreeNode[] = [];
  let cur: TreeNode | undefined = nodes[nodeId];
  let guard = 0;
  while (cur && guard++ < 10000) {
    pathNodes.unshift(cur);
    if (cur.parentId === null || cur.parentId === undefined) break;
    cur = nodes[cur.parentId];
  }
  if (pathNodes.length === 0) return null;
  return formatMapPath(pathNodes);
}

function formatMapPath(pathNodes: TreeNode[]): string {
  const configuredLabel = MAP_META[LOCAL_MAP_ID]?.label;
  const rootLabel = map?.state.nodes[map.state.rootId]?.text?.trim();
  const mapLabel = configuredLabel || rootLabel || MAP_LABEL;
  const parts = pathNodes
    .filter((node) => node.id !== map?.state.rootId)
    .map((node) => ({ label: uiLabel(node), isScopeRoot: isFolderNode(node) }));
  if (parts.length === 0) {
    return `M:(${mapLabel})> root`;
  }
  let path = `M:(${mapLabel})> ${parts[0].label}`;
  for (let i = 1; i < parts.length; i++) {
    path += parts[i].isScopeRoot ? " >> " : " > ";
    path += parts[i].label;
  }
  return path;
}

async function copyMapPathToClipboard(nodeId: string): Promise<void> {
  const path = buildMapPath(nodeId);
  if (!path) {
    setStatus("Failed to copy node path: node not found.", true);
    return;
  }
  if (await copyTextToSystemClipboard(path)) {
    setStatus(`Path copied: ${path}`);
    return;
  }
  setStatus("Failed to copy node path to system clipboard.", true);
}

type ContextMenuItem = { label: string; danger?: boolean; action: () => void };

function showScopeLockContextMenu(x: number, y: number, scopeId: string): void {
  showContextMenu(x, y, scopeLockMenuItems(scopeId));
}

function scopeLockMenuItems(scopeId: string): ContextMenuItem[] {
  const lock = scopeLockMap.get(scopeId);
  const items: ContextMenuItem[] = [];

  items.push({
    label: "\uD83D\uDCCB Copy path (M:(map)> \u2026)",
    action: () => void copyMapPathToClipboard(scopeId),
  });

  if (!lock) {
    items.push({
      label: "\uD83D\uDD12 Lock this scope",
      action: () => void acquireScopeLockFromUi(scopeId),
    });
  } else if (lock.entityId === collabEntityId) {
    items.push({
      label: "\uD83D\uDD13 Unlock this scope",
      action: () => void releaseScopeLockFromUi(scopeId),
    });
  } else {
    items.push({
      label: `Locked by ${lock.displayName}`,
      action: () => { /* no-op, info only */ },
    });
  }
  return items;
}

// ---- Presence Badges ----

function startPresenceWatch(): void {
  if (presenceEs) {
    return;
  }
  const url = browserUrlPath(`/api/maps/${encodeURIComponent(LOCAL_MAP_ID)}/presence`);
  presenceEs = new EventSource(url);
  presenceEs.addEventListener("message", (event) => {
    try {
      const data = JSON.parse(event.data);
      if (data && typeof data === "object") {
        updatePresenceMap(data);
        if (entityListVisible) {
          applyPresenceBadges();
        }
      }
    } catch {
      // ignore parse errors
    }
  });
  presenceEs.addEventListener("error", () => {
    stopPresenceWatch();
  });
}

function stopPresenceWatch(): void {
  if (presenceEs) {
    presenceEs.close();
    presenceEs = null;
  }
}

function updatePresenceMap(data: Record<string, unknown>): void {
  presenceMap.clear();
  const users = (data as { users?: { userId: string; color?: string; nodeId?: string }[] }).users;
  if (!Array.isArray(users)) {
    return;
  }
  for (const user of users) {
    if (!user.nodeId) {
      continue;
    }
    const existing = presenceMap.get(user.nodeId) || [];
    existing.push({
      userId: user.userId,
      color: user.color || "var(--accent-fill)",
      nodeId: user.nodeId,
    });
    presenceMap.set(user.nodeId, existing);
  }
}

function applyPresenceBadges(): void {
  if (!entityListTreeEl) {
    return;
  }
  // Remove existing badges
  const existingBadges = entityListTreeEl.querySelectorAll(".presence-badges");
  existingBadges.forEach((el) => el.remove());

  // Apply new badges
  presenceMap.forEach((users, nodeId) => {
    const row = entityListTreeEl!.querySelector(`[data-node-id="${nodeId}"]`);
    if (!row) {
      return;
    }
    const badgesContainer = document.createElement("span");
    badgesContainer.className = "presence-badges";
    for (const user of users.slice(0, 3)) {
      const badge = document.createElement("span");
      badge.className = "presence-badge";
      badge.style.backgroundColor = user.color;
      badge.title = user.userId;
      badgesContainer.appendChild(badge);
    }
    if (users.length > 3) {
      const more = document.createElement("span");
      more.className = "presence-badge";
      more.style.backgroundColor = "var(--muted)";
      more.title = `+${users.length - 3} more`;
      badgesContainer.appendChild(more);
    }
    row.appendChild(badgesContainer);
  });
}

// ---- Away Changes (audit infrastructure) ----

function fetchChangedNodes(): void {
  const url = browserUrlPath(`/api/maps/${encodeURIComponent(LOCAL_MAP_ID)}/audit?since=last-session`);
  fetch(url, { cache: "no-store" })
    .then((r) => {
      if (!r.ok) {
        return null;
      }
      return r.json();
    })
    .then((data) => {
      if (!data || !Array.isArray(data.changedNodeIds)) {
        return;
      }
      changedNodeIds = new Set(data.changedNodeIds as string[]);
      if (entityListVisible) {
        applyChangeHighlights();
      }
    })
    .catch(() => {
      // audit endpoint may not exist yet
    });
}

function applyChangeHighlights(): void {
  if (!entityListTreeEl || changedNodeIds.size === 0) {
    return;
  }
  changedNodeIds.forEach((nodeId) => {
    const row = entityListTreeEl!.querySelector(`[data-node-id="${nodeId}"]`);
    if (row) {
      row.classList.add("has-changes");
    }
  });
}

function loadCollabPrefs(): CollabPrefs {
  try {
    const raw = window.localStorage.getItem(COLLAB_PREFS_KEY);
    if (!raw) return { displayName: "", joinToken: "" };
    const parsed = JSON.parse(raw) as Partial<CollabPrefs>;
    return {
      displayName: typeof parsed.displayName === "string" ? parsed.displayName : "",
      joinToken: typeof parsed.joinToken === "string" ? parsed.joinToken : "",
    };
  } catch {
    return { displayName: "", joinToken: "" };
  }
}

function saveCollabPrefs(prefs: CollabPrefs): void {
  window.localStorage.setItem(COLLAB_PREFS_KEY, JSON.stringify(prefs));
}

function syncCollabUi(): void {
  const prefs = loadCollabPrefs();
  if (collabDisplayNameInputEl && !collabDisplayNameInputEl.value && prefs.displayName) {
    collabDisplayNameInputEl.value = prefs.displayName;
  }
  if (collabJoinTokenInputEl) {
    if (!collabJoinTokenInputEl.value && prefs.joinToken) {
      collabJoinTokenInputEl.value = prefs.joinToken;
    }
    collabJoinTokenInputEl.hidden = !(collabConfig?.requiresJoinToken ?? false);
  }
  if (collabMetaEl) {
    collabMetaEl.textContent = collabConfig
      ? `Workspace: ${collabConfig.workspaceId} | Map: ${collabConfig.mapLabel}`
      : "Workspace: n/a";
  }
  if (collabSyncBadgeEl) {
    collabSyncBadgeEl.classList.remove("on", "conflict");
    if (!collabConfig?.enabled) {
      collabSyncBadgeEl.textContent = "Collab: off";
    } else if (collabEntityId && collabToken) {
      collabSyncBadgeEl.textContent = "Collab: joined";
      collabSyncBadgeEl.classList.add("on");
    } else if (collabConfig.requiresJoinToken) {
      collabSyncBadgeEl.textContent = "Collab: join required";
      collabSyncBadgeEl.classList.add("conflict");
    } else {
      collabSyncBadgeEl.textContent = "Collab: ready";
    }
  }
  if (collabJoinBtn) {
    collabJoinBtn.disabled = !collabConfig?.enabled;
  }
  if (collabLeaveBtn) {
    collabLeaveBtn.disabled = !collabEntityId;
  }
}

function getOwnedScopeLock(scopeId: string): ClientScopeLock | null {
  const lock = scopeLockMap.get(scopeId);
  if (!lock || lock.entityId !== collabEntityId || !lock.lockId) {
    return null;
  }
  return lock;
}

function cloneNodeForCollab(nodeId: string, source: AppState): TreeNode | null {
  if (!map) {
    return null;
  }
  const node = source.nodes[nodeId];
  if (!node) {
    return null;
  }
  return {
    ...node,
    children: [...(node.children || [])],
    attributes: { ...(node.attributes || {}) },
  };
}

function collectScopeNodeChanges(scopeId: string): Record<string, TreeNode> {
  const changes: Record<string, TreeNode> = {};
  if (!map || !map.state.nodes[scopeId]) {
    return changes;
  }
  const source = canonicalMapState();
  const stack = [scopeId];
  const seen = new Set<string>();
  while (stack.length > 0) {
    const nodeId = stack.pop()!;
    if (seen.has(nodeId)) {
      continue;
    }
    seen.add(nodeId);
    const snapshot = cloneNodeForCollab(nodeId, source);
    if (!snapshot) {
      continue;
    }
    changes[nodeId] = snapshot;
    for (const childId of snapshot.children || []) {
      if (!seen.has(childId)) {
        stack.push(childId);
      }
    }
  }
  return changes;
}

async function pushCurrentScopeToCollab(showStatus = false): Promise<boolean> {
  if (grabSession) { grabSession.pendingSave = true; return false; }
  if (!map || !collabToken || !collabEntityId) {
    return false;
  }
  const revision = localSaveRevision;
  const mapWithVersion = map as SavedMap & { mapVersion?: number };
  const scopeId = viewState.concretenessLevel === 0 ? currentScopeRootId() : canonicalMapState().rootId;
  const lock = getOwnedScopeLock(scopeId);
  if (!lock) {
    showLocalSaveFailure("scope lock unavailable");
    return false;
  }
  const nodes = collectScopeNodeChanges(scopeId);
  if (Object.keys(nodes).length === 0) {
    return false;
  }
  const pushNodesWithBaseVersion = async (baseVersion: number): Promise<CollabPushResponse> => {
    const res = await fetch(browserUrlPath(`/api/collab/push/${encodeURIComponent(LOCAL_MAP_ID)}`), {
      method: "POST",
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        Authorization: `Bearer ${collabToken}`,
        "X-M3E-Tab-Id": TAB_ID,
      },
      body: JSON.stringify({
        scopeId,
        lockId: lock.lockId,
        baseVersion,
        changes: { nodes },
      }),
    });
    const payload = await res.json().catch(() => ({ ok: false, version: baseVersion, applied: [], rejected: [], conflicts: [], error: `HTTP ${res.status}` })) as CollabPushResponse;
    if (!res.ok) {
      payload.ok = false;
      if (!payload.error) {
        payload.error = `HTTP ${res.status}`;
      }
    }
    return payload;
  };

  try {
    const payload = await pushNodesWithBaseVersion(mapWithVersion.mapVersion ?? 0);
    if (!payload.ok) {
      if (payload.error === "Version conflict.") {
        const remoteResponse = await fetch(browserUrlPath(`/api/maps/${encodeURIComponent(LOCAL_MAP_ID)}`), { cache: "no-store" });
        if (remoteResponse.ok) {
          const remotePayload = ensureDocShape(await remoteResponse.json()) as SavedMap & { mapVersion?: number };
          showConflictPanel(remotePayload.state, {
            localLabel: "Use Local",
            remoteLabel: "Use Team",
            onUseLocal: () => {
              void (async () => {
                const retry = await pushNodesWithBaseVersion(remotePayload.mapVersion ?? 0);
                if (retry.ok) {
                  mapWithVersion.mapVersion = retry.version;
                  void loadDocFromLocalDb(false);
                  setStatus(`Collab push completed (${retry.applied.length} nodes).`);
                } else {
                  setStatus(`Collab push failed: ${retry.error || "Unknown error"}`, true);
                }
              })();
            },
            onUseRemote: () => {
              loadPayload(remotePayload);
              setStatus("Loaded team version.");
            },
          });
          setStatus("Collab conflict detected. Choose Use Local or Use Team.", true);
          return false;
        }
      }
      if (payload.error !== "Version conflict.") {
        showLocalSaveFailure(payload.error === "Request body too large." ? "too large" : "server error");
      }
      if (showStatus) {
        setStatus(`Collab push failed: ${payload.error || "Unknown error"}`, true);
      }
      return false;
    }
    mapWithVersion.mapVersion = payload.version;
    markLocalSaveSucceeded(revision);
    if (showStatus) {
      setStatus(`Collab push completed (${payload.applied.length} nodes).`);
    }
    return true;
  } catch (err) {
    showLocalSaveFailure("network error");
    if (showStatus) {
      setStatus(`Collab push failed: ${(err as Error).message}`, true);
    }
    return false;
  }
}

async function fetchCollabConfig(): Promise<void> {
  try {
    const res = await fetch(browserUrlPath("/api/collab/config"), { cache: "no-store" });
    if (res.ok) {
      const data = await res.json() as CollabConfigResponse;
      if (data.ok) {
        collabConfig = data;
      }
    } else {
      collabConfig = null;
    }
  } catch {
    collabConfig = null;
  }
  syncCollabUi();
}

function stopCollabHeartbeat(): void {
  if (collabHeartbeatTimer) {
    clearInterval(collabHeartbeatTimer);
    collabHeartbeatTimer = null;
  }
}

function startCollabHeartbeat(): void {
  stopCollabHeartbeat();
  if (!collabToken) {
    return;
  }
  collabHeartbeatTimer = setInterval(() => {
    if (!collabToken) return;
    const ownLockIds = Array.from(scopeLockMap.values())
      .filter((lock) => lock.entityId === collabEntityId)
      .map((lock) => lock.lockId)
      .filter((lockId): lockId is string => Boolean(lockId));
    void fetch(browserUrlPath("/api/collab/heartbeat"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${collabToken}`,
      },
      body: JSON.stringify({ lockIds: ownLockIds, mapId: LOCAL_MAP_ID }),
    }).catch(() => undefined);
  }, 10_000);
}

async function unregisterCollabEntity(showStatus = false): Promise<void> {
  stopCollabHeartbeat();
  stopCollabEventSource();
  if (collabToken) {
    try {
      await fetch(browserUrlPath("/api/collab/unregister"), {
        method: "DELETE",
        headers: { Authorization: `Bearer ${collabToken}` },
      });
    } catch {
      // ignore unregister errors on reconnect/shutdown
    }
  }
  collabEntityId = null;
  collabToken = null;
  scopeLockMap.clear();
  syncCollabUi();
  if (showStatus) {
    setStatus("Left team collaboration.");
  }
}

async function registerCollabEntity(displayName: string, joinToken: string): Promise<boolean> {
  if (scopeView.blocks("Team collaboration")) return false;
  if (!collabConfig?.enabled) {
    setStatus("Collaboration is not enabled on this server.", true);
    return false;
  }
  const trimmedName = displayName.trim();
  const trimmedJoinToken = joinToken.trim();
  if (!trimmedName) {
    setStatus("Display name is required.", true);
    return false;
  }
  if (collabConfig.requiresJoinToken && !trimmedJoinToken) {
    setStatus("Join token is required.", true);
    return false;
  }
  await unregisterCollabEntity(false);
  try {
    const res = await fetch(browserUrlPath("/api/collab/register"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        displayName: trimmedName,
        role: "human",
        capabilities: ["read", "write"],
        joinToken: trimmedJoinToken || undefined,
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok || !data.entityId || !data.token) {
      setStatus(`Collab join failed: ${data?.error || `HTTP ${res.status}`}`, true);
      syncCollabUi();
      return false;
    }
    collabEntityId = data.entityId;
    collabToken = data.token;
    saveCollabPrefs({ displayName: trimmedName, joinToken: trimmedJoinToken });
    startCollabEventSource();
    startCollabHeartbeat();
    syncCollabUi();
    setStatus(`Joined team collaboration as ${trimmedName}.`);
    return true;
  } catch (err) {
    setStatus(`Collab join failed: ${(err as Error).message}`, true);
    syncCollabUi();
    return false;
  }
}

// ---- Scope Lock Management ----

function startCollabEventSource(): void {
  if (collabEventSource || !collabToken || !collabEntityId) {
    return;
  }
  const params = new URLSearchParams({ token: collabToken });
  const url = browserUrlPath(`/api/collab/events/${encodeURIComponent(collabEntityId)}?${params.toString()}`);
  collabEventSource = new EventSource(url);

  collabEventSource.addEventListener("lock_acquired", (event: Event) => {
    try {
      const data = JSON.parse((event as MessageEvent).data);
      const existing = scopeLockMap.get(data.scopeId);
      scopeLockMap.set(data.scopeId, {
        scopeId: data.scopeId,
        entityId: data.entityId,
        displayName: data.displayName || data.entityId,
        priority: data.priority || 0,
        lockId: existing && existing.entityId === data.entityId ? existing.lockId : undefined,
      });
      render();
      if (entityListVisible) {
        buildEntityScopeList();
      }
    } catch { /* ignore */ }
  });

  collabEventSource.addEventListener("lock_released", (event: Event) => {
    try {
      const data = JSON.parse((event as MessageEvent).data);
      scopeLockMap.delete(data.scopeId);
      render();
      if (entityListVisible) {
        buildEntityScopeList();
      }
    } catch { /* ignore */ }
  });

  collabEventSource.addEventListener("lock_preempted", (event: Event) => {
    try {
      const data = JSON.parse((event as MessageEvent).data);
      // The old lock holder lost the lock; update to new holder
      scopeLockMap.set(data.scopeId, {
        scopeId: data.scopeId,
        entityId: data.newEntity,
        displayName: data.newEntity,
        priority: 0,
      });
      if (data.oldEntity === collabEntityId) {
        setStatus(`Lock on scope preempted by higher-priority entity.`, true);
      }
      render();
      if (entityListVisible) {
        buildEntityScopeList();
      }
    } catch { /* ignore */ }
  });

  collabEventSource.addEventListener("state_update", (event: Event) => {
    try {
      const data = JSON.parse((event as MessageEvent).data) as { version?: number; entityId?: string };
      if (map && typeof data.version === "number") {
        (map as SavedMap & { mapVersion?: number }).mapVersion = data.version;
      }
      if (data.entityId === collabEntityId) {
        return;
      }
      if (autosaveTimer !== null) {
        setStatus("Collab update available — save your edits first.", false);
        return;
      }
      void loadDocFromLocalDb(false);
    } catch {
      // ignore malformed state updates
    }
  });

  collabEventSource.addEventListener("error", () => {
    if (collabEventSource) {
      collabEventSource.close();
      collabEventSource = null;
    }
  });
}

function stopCollabEventSource(): void {
  if (collabEventSource) {
    collabEventSource.close();
    collabEventSource = null;
  }
}

async function acquireScopeLockFromUi(scopeId: string): Promise<void> {
  if (!collabToken) {
    setStatus("Collab not registered. Lock unavailable.", true);
    return;
  }
  try {
    const res = await fetch(browserUrlPath(`/api/collab/scope/${encodeURIComponent(scopeId)}/lock`), {
      method: "POST",
      headers: { Authorization: `Bearer ${collabToken}` },
    });
    const data = await res.json();
    if (data.ok) {
      setStatus(`Scope locked.`);
      // SSE will update the map, but update eagerly for responsiveness
      scopeLockMap.set(scopeId, {
        scopeId,
        entityId: collabEntityId!,
        displayName: "You",
        priority: 0,
        lockId: data.lockId,
      });
      render();
      if (entityListVisible) {
        buildEntityScopeList();
      }
    } else {
      setStatus(`Lock failed: ${data.error || "Unknown error"}`, true);
    }
  } catch (err) {
    setStatus(`Lock request failed: ${(err as Error).message}`, true);
  }
}

async function releaseScopeLockFromUi(scopeId: string): Promise<void> {
  if (!collabToken) {
    return;
  }
  try {
    const res = await fetch(browserUrlPath(`/api/collab/scope/${encodeURIComponent(scopeId)}/lock`), {
      method: "DELETE",
      headers: { Authorization: `Bearer ${collabToken}` },
    });
    const data = await res.json();
    if (data.ok) {
      setStatus(`Scope unlocked.`);
      scopeLockMap.delete(scopeId);
      render();
      if (entityListVisible) {
        buildEntityScopeList();
      }
    } else {
      setStatus(`Unlock failed: ${data.error || "Unknown error"}`, true);
    }
  } catch (err) {
    setStatus(`Unlock request failed: ${(err as Error).message}`, true);
  }
}

// Try to register as collab entity on startup (only when M3E_COLLAB is active)
function tryCollabRegister(): void {
  const prefs = loadCollabPrefs();
  const displayName = prefs.displayName || "Viewer";
  const joinToken = prefs.joinToken || "";
  if (collabConfig?.requiresJoinToken && !joinToken) {
    syncCollabUi();
    return;
  }
  void registerCollabEntity(displayName, joinToken);
}

if (collabJoinBtn) {
  collabJoinBtn.addEventListener("click", () => {
    const displayName = collabDisplayNameInputEl?.value || "";
    const joinToken = collabJoinTokenInputEl?.value || "";
    void registerCollabEntity(displayName, joinToken);
  });
}

if (collabLeaveBtn) {
  collabLeaveBtn.addEventListener("click", () => {
    void unregisterCollabEntity(true);
  });
}

// ---- Template Completion (VS Code-style framework snippets) ----

type TemplateCompletionCandidate = {
  id: string;
  label: string;
  path: string;
  childCount: number;
  searchText: string;
};

type TemplateCompletionState = {
  root: HTMLElement;
  input: HTMLInputElement;
  list: HTMLElement;
  detail: HTMLElement;
  anchorNodeId: string;
  candidates: TemplateCompletionCandidate[];
  filtered: TemplateCompletionCandidate[];
  selectedIndex: number;
  closeHandler: (event: MouseEvent) => void;
};

const TEMPLATE_CACHE_PATH = ["SYSTEM", "TEMPLATE", "cache"];
let templateCompletionState: TemplateCompletionState | null = null;

function normalizedTemplateToken(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9ぁ-んァ-ヶ一-龠]/g, "");
}

function templateSearchText(node: TreeNode, path: string): string {
  const attributes = node.attributes || {};
  return [
    node.text,
    path,
    attributes["m3e:aliases"],
    attributes["m3e:keywords"],
    attributes["template:aliases"],
    attributes["template:keywords"],
  ].filter(Boolean).join(" ");
}

function nodePathText(nodeId: string): string {
  if (!map) return "";
  const labels: string[] = [];
  let current: TreeNode | undefined = map.state.nodes[nodeId];
  while (current) {
    labels.unshift(current.text || "(untitled)");
    if (!current.parentId) break;
    current = map.state.nodes[current.parentId];
  }
  return labels.join(" > ");
}

function findChildByLabel(parentId: string, label: string): TreeNode | null {
  if (!map) return null;
  const parent = map.state.nodes[parentId];
  if (!parent) return null;
  const normalizedLabel = label.trim().toLowerCase();
  for (const childId of parent.children || []) {
    const child = map.state.nodes[childId];
    if (child && child.text.trim().toLowerCase() === normalizedLabel) {
      return child;
    }
  }
  return null;
}

function resolveTemplateCacheNode(): TreeNode | null {
  if (!map) return null;
  let current = map.state.nodes[map.state.rootId];
  if (!current) return null;
  for (const segment of TEMPLATE_CACHE_PATH) {
    const next = findChildByLabel(current.id, segment);
    if (!next) return null;
    current = next;
  }
  return current;
}

function collectTemplateCandidates(): TemplateCompletionCandidate[] {
  if (!map) return [];
  const cache = resolveTemplateCacheNode();
  if (!cache) return [];
  return (cache.children || [])
    .map((nodeId) => map!.state.nodes[nodeId])
    .filter((node): node is TreeNode => Boolean(node))
    .map((node) => {
      const path = nodePathText(node.id);
      return {
        id: node.id,
        label: node.text || "(untitled)",
        path,
        childCount: (node.children || []).length,
        searchText: templateSearchText(node, path),
      };
    })
    .sort((a, b) => a.label.localeCompare(b.label, "ja"));
}

function filterTemplateCandidates(candidates: TemplateCompletionCandidate[], query: string): TemplateCompletionCandidate[] {
  const normalizedQuery = normalizedTemplateToken(query);
  if (!normalizedQuery) {
    return candidates.slice(0, 12);
  }
  return candidates
    .map((candidate) => {
      const normalizedLabel = normalizedTemplateToken(candidate.label);
      const normalizedSearch = normalizedTemplateToken(candidate.searchText);
      const score = normalizedLabel.startsWith(normalizedQuery)
        ? 0
        : normalizedLabel.includes(normalizedQuery)
          ? 1
          : normalizedSearch.includes(normalizedQuery)
            ? 2
            : 99;
      return { candidate, score };
    })
    .filter((entry) => entry.score < 99)
    .sort((a, b) => a.score - b.score || a.candidate.label.localeCompare(b.candidate.label, "ja"))
    .slice(0, 12)
    .map((entry) => entry.candidate);
}

function templateCompletionPlacement(nodeId: string): { left: number; top: number } {
  if (!lastLayout || !lastLayout.pos[nodeId]) {
    return { left: Math.max(16, window.innerWidth / 2 - 170), top: Math.max(16, window.innerHeight / 2 - 90) };
  }
  const nodePos = lastLayout.pos[nodeId]!;
  const boardRect = board.getBoundingClientRect();
  const screenX = boardRect.left + viewState.cameraX + (nodePos.x + nodePos.w) * viewState.zoom + 10;
  const screenY = boardRect.top + viewState.cameraY + (nodePos.y - nodePos.h / 2) * viewState.zoom;
  return {
    left: Math.max(8, Math.min(window.innerWidth - 380, screenX)),
    top: Math.max(8, Math.min(window.innerHeight - 260, screenY)),
  };
}

function syncTemplateCompletionPlacement(): void {
  const state = templateCompletionState;
  if (!state) return;
  const placement = templateCompletionPlacement(state.anchorNodeId);
  state.root.style.left = `${placement.left}px`;
  state.root.style.top = `${placement.top}px`;
}

function renderTemplateCompletion(): void {
  const state = templateCompletionState;
  if (!state) return;
  const query = state.input.value.trim();
  state.filtered = filterTemplateCandidates(state.candidates, query);
  if (state.selectedIndex >= state.filtered.length) {
    state.selectedIndex = Math.max(0, state.filtered.length - 1);
  }
  if (state.selectedIndex < 0) {
    state.selectedIndex = 0;
  }
  state.list.textContent = "";

  if (state.filtered.length === 0) {
    const empty = document.createElement("div");
    empty.className = "template-completion-empty";
    empty.textContent = query ? "No matching templates" : "No templates";
    state.list.appendChild(empty);
    state.detail.textContent = "SYSTEM > TEMPLATE > cache";
    return;
  }

  state.filtered.forEach((candidate, index) => {
    const item = document.createElement("button");
    item.type = "button";
    item.className = `template-completion-item${index === state.selectedIndex ? " is-selected" : ""}`;
    item.dataset.templateId = candidate.id;
    item.innerHTML = `<span>${escapeHtml(candidate.label)}</span><small>${candidate.childCount} child${candidate.childCount === 1 ? "" : "ren"}</small>`;
    item.addEventListener("mouseenter", () => {
      state.selectedIndex = index;
      renderTemplateCompletion();
    });
    item.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      state.selectedIndex = index;
      applySelectedTemplateCompletion();
    });
    state.list.appendChild(item);
  });

  const selected = state.filtered[state.selectedIndex];
  state.detail.textContent = selected ? `${selected.path} · ${selected.childCount} child${selected.childCount === 1 ? "" : "ren"}` : "";
}

function hideTemplateCompletion(): void {
  if (!templateCompletionState) return;
  document.removeEventListener("mousedown", templateCompletionState.closeHandler, true);
  templateCompletionState.root.remove();
  templateCompletionState = null;
  focusBoard(board);
}

function cloneTemplateNodeSubtree(sourceId: string, parentId: string): number {
  if (!map) return 0;
  const source = map.state.nodes[sourceId];
  if (!source) return 0;
  const id = newId();
  map.state.nodes[id] = {
    ...source,
    id,
    parentId,
    children: [],
    scopeId: undefined,
  };
  const parent = map.state.nodes[parentId];
  parent.children.push(id);
  let added = 1;
  for (const childId of source.children || []) {
    added += cloneTemplateNodeSubtree(childId, id);
  }
  return added;
}

function applyTemplateToActiveNode(templateId: string): { added: number; skipped: number; label: string } {
  if (!map || !viewState.selectedNodeId) {
    throw new Error("Select a node first.");
  }
  const template = map.state.nodes[templateId];
  if (!template) {
    throw new Error("Template not found.");
  }
  if ((template.children || []).length === 0) {
    return { added: 0, skipped: 0, label: template.text || "(untitled)" };
  }

  const target = getNode(viewState.selectedNodeId);
  if (isAliasNode(target)) {
    throw new Error("Alias nodes cannot own template children.");
  }
  const existingLabels = new Set(
    (target.children || [])
      .map((childId) => map!.state.nodes[childId]?.text?.trim().toLowerCase())
      .filter((value): value is string => Boolean(value)),
  );

  pushUndoSnapshot();
  let added = 0;
  let skipped = 0;
  for (const childId of template.children || []) {
    const child = map.state.nodes[childId];
    const key = child?.text?.trim().toLowerCase();
    if (!child || !key || existingLabels.has(key)) {
      skipped += 1;
      continue;
    }
    added += cloneTemplateNodeSubtree(childId, target.id);
    existingLabels.add(key);
  }

  if (added > 0) {
    viewState.collapsedIds.delete(target.id);
    target.collapsed = false;
    touchDocument();
    render();
  } else {
    undoStack.pop();
  }
  return { added, skipped, label: template.text || "(untitled)" };
}

function applySelectedTemplateCompletion(): void {
  const state = templateCompletionState;
  if (!state) return;
  const selected = state.filtered[state.selectedIndex];
  if (!selected) {
    setStatus("No template selected.", true);
    return;
  }
  try {
    const result = applyTemplateToActiveNode(selected.id);
    hideTemplateCompletion();
    if (result.added === 0) {
      setStatus(`Template has no new children: ${result.label}`, true);
      return;
    }
    setStatus(`Template applied: ${result.label} (${result.added} node(s), ${result.skipped} skipped)`);
  } catch (err) {
    hideTemplateCompletion();
    setStatus(`Template apply failed: ${(err as Error).message}`, true);
  }
}

function showTemplateCompletion(): void {
  hideTemplateCompletion();
  if (!map || !viewState.selectedNodeId) {
    setStatus("Select a node first.", true);
    return;
  }
  if (scopeView.blocks("Template completion")) return;
  const candidates = collectTemplateCandidates();
  if (candidates.length === 0) {
    setStatus("No templates found at SYSTEM > TEMPLATE > cache.", true);
    return;
  }

  const root = document.createElement("div");
  root.className = "template-completion-popover";
  const placement = templateCompletionPlacement(viewState.selectedNodeId);
  root.style.left = `${placement.left}px`;
  root.style.top = `${placement.top}px`;
  root.innerHTML = `
    <input class="template-completion-input" type="text" autocomplete="off" spellcheck="false" placeholder="Template..." />
    <div class="template-completion-list" role="listbox"></div>
    <div class="template-completion-detail"></div>
  `;
  const input = root.querySelector<HTMLInputElement>(".template-completion-input")!;
  const list = root.querySelector<HTMLElement>(".template-completion-list")!;
  const detail = root.querySelector<HTMLElement>(".template-completion-detail")!;
  const closeHandler = (event: MouseEvent) => {
    if (!root.contains(event.target as Node)) {
      hideTemplateCompletion();
    }
  };

  root.addEventListener("mousedown", (event) => event.stopPropagation());
  root.addEventListener("click", (event) => event.stopPropagation());
  input.addEventListener("input", () => {
    const state = templateCompletionState;
    if (!state) return;
    state.selectedIndex = 0;
    renderTemplateCompletion();
  });
  input.addEventListener("keydown", (event) => {
    if (isImeComposingEvent(event)) return;
    const state = templateCompletionState;
    if (!state) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      hideTemplateCompletion();
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      event.stopPropagation();
      state.selectedIndex = Math.min(state.filtered.length - 1, state.selectedIndex + 1);
      renderTemplateCompletion();
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      event.stopPropagation();
      state.selectedIndex = Math.max(0, state.selectedIndex - 1);
      renderTemplateCompletion();
      return;
    }
    if (event.key === "Enter" || event.key === "Tab") {
      event.preventDefault();
      event.stopPropagation();
      applySelectedTemplateCompletion();
      return;
    }
    event.stopPropagation();
  });

  document.body.appendChild(root);
  templateCompletionState = {
    root,
    input,
    list,
    detail,
    anchorNodeId: viewState.selectedNodeId,
    candidates,
    filtered: candidates,
    selectedIndex: 0,
    closeHandler,
  };
  renderTemplateCompletion();
  setTimeout(() => document.addEventListener("mousedown", closeHandler, true), 0);
  input.focus({ preventScroll: true });
  input.select();
}

// ---- Broken Alias Detection ----

function findBrokenAliases(): { nodeId: string; label: string; targetNodeId: string }[] {
  if (!map) {
    return [];
  }
  const result: { nodeId: string; label: string; targetNodeId: string }[] = [];
  for (const node of Object.values(map.state.nodes)) {
    if (node.nodeType !== "alias") {
      continue;
    }
    if (!node.targetNodeId || (!map.state.nodes[node.targetNodeId] && !scopeView.isExternalTarget(node.targetNodeId))) {
      result.push({
        nodeId: node.id,
        label: uiLabel(node),
        targetNodeId: node.targetNodeId || "",
      });
    }
  }
  return result;
}

function deleteBrokenAlias(aliasNodeId: string): void {
  if (!map) {
    return;
  }
  const node = map.state.nodes[aliasNodeId];
  if (!node) {
    return;
  }
  pushUndoSnapshot();
  const parentId = node.parentId;
  if (parentId && map.state.nodes[parentId]) {
    map.state.nodes[parentId].children = map.state.nodes[parentId].children.filter((c) => c !== aliasNodeId);
  }
  delete map.state.nodes[aliasNodeId];
  if (viewState.selectedNodeId === aliasNodeId) {
    viewState.selectedNodeId = parentId || map.state.rootId;
    viewState.selectedNodeIds = new Set([viewState.selectedNodeId]);
  }
  viewState.selectedNodeIds.delete(aliasNodeId);
  setStatus(`Deleted broken alias.`);
  scheduleAutosave();
  render();
  if (entityListVisible) {
    buildEntityList(entityListSearchEl?.value.trim() || "");
  }
}

function repairBrokenAlias(aliasNodeId: string): void {
  if (!map) {
    return;
  }
  const node = map.state.nodes[aliasNodeId];
  if (!node || node.nodeType !== "alias") {
    return;
  }
  // Convert broken alias to a regular text node, keeping the snapshot label
  pushUndoSnapshot();
  node.nodeType = "text";
  node.isBroken = undefined;
  node.targetNodeId = undefined;
  node.aliasLabel = undefined;
  node.access = undefined;
  node.targetSnapshotLabel = undefined;
  if (!node.text || node.text.endsWith("(deleted)")) {
    node.text = node.targetSnapshotLabel || "Repaired node";
  }
  setStatus(`Repaired alias: converted to text node.`);
  scheduleAutosave();
  render();
  if (entityListVisible) {
    buildEntityList(entityListSearchEl?.value.trim() || "");
  }
}

function toggleSelectedTabularComponent(): void {
  if (!map || !viewState.selectedNodeId) {
    setStatus("Select a node to toggle tabular component.", true);
    return;
  }
  const node = getNode(viewState.selectedNodeId);
  if (isAliasNode(node)) {
    setStatus("Alias nodes cannot own HTML object components.", true);
    return;
  }

  pushUndoSnapshot();
  const attrs = ensureNodeAttributes(node);
  const existing = parseNodeComponent(node);
  if (existing?.kind === "tabular") {
    delete attrs[NODE_COMPONENT_ATTR];
    delete attrs[LEGACY_VIEW_TYPE_ATTR];
    touchDocument();
    setStatus("Tabular component removed.");
    focusBoard(board);
    return;
  }

  attrs[NODE_COMPONENT_ATTR] = serializedTabularComponentSpec();
  delete attrs[LEGACY_VIEW_TYPE_ATTR];
  touchDocument();
  setStatus("Tabular component enabled.");
  focusBoard(board);
}

// ---- Context Menu ----

function showContextMenu(x: number, y: number, items: { label: string; danger?: boolean; action: () => void }[]): void {
  hideContextMenu();
  const menu = document.createElement("div");
  menu.className = "scope-context-menu";
  menu.style.left = `${x}px`;
  menu.style.top = `${y}px`;

  for (const item of items) {
    const row = document.createElement("div");
    row.className = "scope-context-menu-item" + (item.danger ? " danger" : "");
    row.textContent = item.label;
    row.addEventListener("click", (e) => {
      e.stopPropagation();
      hideContextMenu();
      item.action();
    });
    menu.appendChild(row);
  }

  document.body.appendChild(menu);
  activeContextMenu = menu;

  closeOnOutsideClick(menu, hideContextMenu);
}

function hideContextMenu(): void {
  if (activeContextMenu) {
    activeContextMenu.remove();
    activeContextMenu = null;
  }
}

// ---- Color Palette Popover (Miro-style node decoration) ----

let activeColorPalette: HTMLElement | null = null;

/** Update `m3e:style` JSON attribute on a single node. Removes the attribute
 *  entirely when the resulting object is empty. */
function updateStyleJson(
  nodeId: string,
  mutate: (style: Record<string, unknown>) => void,
): boolean {
  if (!map) return false;
  const node = map.state.nodes[nodeId];
  if (!node) return false;
  node.attributes = node.attributes || {};
  const attrs = node.attributes as Record<string, string>;
  let style: Record<string, unknown> = {};
  const raw = attrs["m3e:style"];
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") style = parsed as Record<string, unknown>;
    } catch {
      style = {};
    }
  }
  mutate(style);
  const hasKeys = Object.keys(style).length > 0;
  if (hasKeys) {
    attrs["m3e:style"] = JSON.stringify(style);
  } else {
    delete attrs["m3e:style"];
  }
  return true;
}

function applyFillToSelection(color: string | null): void {
  if (!map) return;
  const ids = viewState.selectedNodeIds.size > 0
    ? Array.from(viewState.selectedNodeIds)
    : (viewState.selectedNodeId ? [viewState.selectedNodeId] : []);
  if (ids.length === 0) return;
  let changed = 0;
  for (const id of ids) {
    const ok = updateStyleJson(id, (style) => {
      if (color === null) {
        delete style.fill;
      } else {
        style.fill = color;
      }
    });
    if (ok) changed++;
  }
  if (changed > 0) {
    setStatus(`Color: ${color === null ? "cleared" : color} on ${changed} node${changed === 1 ? "" : "s"}.`);
    touchDocument();
  }
}

function clearDecorationOnSelection(): void {
  if (!map) return;
  const ids = viewState.selectedNodeIds.size > 0
    ? Array.from(viewState.selectedNodeIds)
    : (viewState.selectedNodeId ? [viewState.selectedNodeId] : []);
  if (ids.length === 0) return;
  let changed = 0;
  for (const id of ids) {
    const ok = updateStyleJson(id, (style) => {
      delete style.fill;
      delete style.border;
      delete style.text;
    });
    if (ok) changed++;
  }
  if (changed > 0) {
    setStatus(`Cleared decoration on ${changed} node${changed === 1 ? "" : "s"}.`);
    touchDocument();
  }
}

function editEdgeLabelForSelectedNode(): void {
  if (!map) return;
  const node = getNode(viewState.selectedNodeId);
  if (!node || !node.parentId) {
    setStatus("Select a child node to label its parent edge.", true);
    return;
  }
  const attrs = node.attributes || {};
  const current = attrs["m3e:edge-label"] || "";
  const next = window.prompt("Edge label", current);
  if (next === null) {
    return;
  }
  const trimmed = next.trim();
  if (trimmed === current.trim()) {
    return;
  }
  pushUndoSnapshot();
  node.attributes = node.attributes || {};
  if (trimmed) {
    node.attributes["m3e:edge-label"] = trimmed;
    setStatus(`Edge label: ${trimmed}`);
  } else {
    delete node.attributes["m3e:edge-label"];
    setStatus("Edge label cleared.");
  }
  touchDocument();
  focusBoard(board);
}

function hideColorPalette(): void {
  if (activeColorPalette) {
    activeColorPalette.remove();
    activeColorPalette = null;
  }
}

function showColorPalette(): void {
  hideColorPalette();
  if (!map) return;
  const anchorId = viewState.selectedNodeId;
  if (!anchorId || !lastLayout || !lastLayout.pos[anchorId]) return;

  // Compute screen position near the anchor node.
  const nodePos = lastLayout.pos[anchorId]!;
  const boardRect = board.getBoundingClientRect();
  const screenX = boardRect.left + viewState.cameraX + (nodePos.x + nodePos.w) * viewState.zoom + 8;
  const screenY = boardRect.top + viewState.cameraY + nodePos.y * viewState.zoom;

  const menu = document.createElement("div");
  menu.className = "color-palette-popover";
  menu.style.left = `${Math.max(8, Math.min(window.innerWidth - 220, screenX))}px`;
  menu.style.top = `${Math.max(8, Math.min(window.innerHeight - 80, screenY))}px`;

  for (const swatch of AUTHORED_COLORS.nodeSwatches) {
    const btn = document.createElement("button");
    btn.className = "color-palette-swatch";
    btn.type = "button";
    btn.title = swatch.label;
    if (swatch.color === "") {
      btn.classList.add("clear");
      btn.textContent = "✕";
    } else {
      btn.style.background = swatch.color;
    }
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      applyFillToSelection(swatch.color === "" ? null : swatch.color);
      hideColorPalette();
    });
    menu.appendChild(btn);
  }

  document.body.appendChild(menu);
  activeColorPalette = menu;

  const closeHandler = (e: MouseEvent) => {
    if (!menu.contains(e.target as Node)) {
      hideColorPalette();
      document.removeEventListener("click", closeHandler, true);
    }
  };
  setTimeout(() => document.addEventListener("click", closeHandler, true), 0);
}

// ---- Conflict Panel ----

function collectFlatNodes(state: AppState, rootId: string): { id: string; text: string; depth: number }[] {
  const result: { id: string; text: string; depth: number }[] = [];
  const stack: { id: string; depth: number }[] = [{ id: rootId, depth: 0 }];
  while (stack.length > 0) {
    const { id, depth } = stack.pop()!;
    const node = state.nodes[id];
    if (!node) {
      continue;
    }
    result.push({ id, text: node.text || "Untitled", depth });
    const children = [...(node.children || [])].reverse();
    for (const childId of children) {
      stack.push({ id: childId, depth: depth + 1 });
    }
  }
  return result;
}

interface ConflictDiffResult {
  localOnly: Set<string>;
  remoteOnly: Set<string>;
  changed: Set<string>;
  addedCount: number;
  removedCount: number;
  changedCount: number;
}

function diffStates(localState: AppState, remoteState: AppState): ConflictDiffResult {
  const localIds = new Set(Object.keys(localState.nodes));
  const remoteIds = new Set(Object.keys(remoteState.nodes));

  const localOnly = new Set<string>();
  const remoteOnly = new Set<string>();
  const changed = new Set<string>();

  for (const id of localIds) {
    if (!remoteIds.has(id)) {
      localOnly.add(id);
    }
  }

  for (const id of remoteIds) {
    if (!localIds.has(id)) {
      remoteOnly.add(id);
    }
  }

  for (const id of localIds) {
    if (remoteIds.has(id)) {
      const localNode = localState.nodes[id];
      const remoteNode = remoteState.nodes[id];
      if (localNode.text !== remoteNode.text ||
          JSON.stringify(localNode.children) !== JSON.stringify(remoteNode.children) ||
          localNode.parentId !== remoteNode.parentId ||
          localNode.nodeType !== remoteNode.nodeType) {
        changed.add(id);
      }
    }
  }

  return {
    localOnly,
    remoteOnly,
    changed,
    addedCount: remoteOnly.size,
    removedCount: localOnly.size,
    changedCount: changed.size,
  };
}

function renderConflictTree(
  container: HTMLElement,
  flatNodes: { id: string; text: string; depth: number }[],
  diffClasses: Map<string, string>,
): void {
  container.innerHTML = "";
  for (const node of flatNodes) {
    const row = document.createElement("div");
    row.className = "conflict-node-row";
    const diffClass = diffClasses.get(node.id);
    if (diffClass) {
      row.classList.add(diffClass);
    }

    const indent = document.createElement("span");
    indent.className = "conflict-node-indent";
    indent.style.width = `${node.depth * 16}px`;

    const text = document.createElement("span");
    text.className = "conflict-node-text";
    text.textContent = node.text;

    row.appendChild(indent);
    row.appendChild(text);
    container.appendChild(row);
  }
}

function showConflictPanel(
  remoteState: AppState,
  options?: {
    localLabel?: string;
    remoteLabel?: string;
    onUseLocal?: () => void;
    onUseRemote?: () => void;
  },
): void {
  if (!conflictPanelEl || !conflictLocalTreeEl || !conflictRemoteTreeEl || !conflictDiffSummaryEl || !map) {
    return;
  }

  conflictRemoteState = remoteState;
  conflictUseLocalAction = options?.onUseLocal ?? null;
  conflictUseRemoteAction = options?.onUseRemote ?? null;
  conflictPanelVisible = true;
  conflictPanelEl.hidden = false;
  if (conflictUseLocalBtn) {
    conflictUseLocalBtn.textContent = options?.localLabel || "Use Local";
  }
  if (conflictUseRemoteBtn) {
    conflictUseRemoteBtn.textContent = options?.remoteLabel || "Use Remote";
  }

  const localState = map.state;
  const diff = diffStates(localState, remoteState);

  // Build diff class maps
  const localDiffClasses = new Map<string, string>();
  const remoteDiffClasses = new Map<string, string>();

  for (const id of diff.localOnly) {
    localDiffClasses.set(id, "diff-removed");
  }
  for (const id of diff.remoteOnly) {
    remoteDiffClasses.set(id, "diff-added");
  }
  for (const id of diff.changed) {
    localDiffClasses.set(id, "diff-changed");
    remoteDiffClasses.set(id, "diff-changed");
  }

  const localFlat = collectFlatNodes(localState, localState.rootId);
  const remoteFlat = collectFlatNodes(remoteState, remoteState.rootId);

  renderConflictTree(conflictLocalTreeEl, localFlat, localDiffClasses);
  renderConflictTree(conflictRemoteTreeEl, remoteFlat, remoteDiffClasses);

  const parts: string[] = [];
  if (diff.addedCount > 0) {
    parts.push(`${diff.addedCount} node(s) added in remote`);
  }
  if (diff.removedCount > 0) {
    parts.push(`${diff.removedCount} node(s) removed in remote`);
  }
  if (diff.changedCount > 0) {
    parts.push(`${diff.changedCount} node(s) modified`);
  }
  if (parts.length === 0) {
    parts.push("No structural differences detected (metadata may differ).");
  }
  conflictDiffSummaryEl.textContent = parts.join(" | ");
}

function hideConflictPanel(): void {
  if (!conflictPanelEl) {
    return;
  }
  conflictPanelVisible = false;
  conflictPanelEl.hidden = true;
  conflictRemoteState = null;
  conflictUseLocalAction = null;
  conflictUseRemoteAction = null;
  if (conflictUseLocalBtn) {
    conflictUseLocalBtn.textContent = "Use Local";
  }
  if (conflictUseRemoteBtn) {
    conflictUseRemoteBtn.textContent = "Use Remote";
  }
  focusBoard(board);
}

if (conflictCloseBtn) {
  conflictCloseBtn.addEventListener("click", () => {
    hideConflictPanel();
  });
}

if (conflictUseLocalBtn) {
  conflictUseLocalBtn.addEventListener("click", () => {
    const action = conflictUseLocalAction;
    hideConflictPanel();
    if (action) {
      action();
      return;
    }
    void pushDocToCloud(true, true);
  });
}

if (conflictUseRemoteBtn) {
  conflictUseRemoteBtn.addEventListener("click", () => {
    const action = conflictUseRemoteAction;
    if (action) {
      hideConflictPanel();
      action();
      return;
    }
    if (conflictRemoteState && map) {
      hideConflictPanel();
      void pullDocFromCloud(true);
    }
  });
}

function addChild(): void {
  const parent = getNode(viewState.selectedNodeId);
  if (isAliasNode(parent)) {
    setStatus("Alias nodes cannot own children.", true);
    return;
  }
  insertChild(parent, parent.children.length, parent.id, true);
}

function addSibling(): void {
  const node = getNode(viewState.selectedNodeId);
  if (node.parentId === null) {
    addChild();
    return;
  }
  const parent = getNode(node.parentId);
  insertChild(parent, parent.children.indexOf(node.id) + 1, node.id, false);
}

function insertChild(parent: TreeNode, index: number, anchorId: string, expand: boolean): void {
  insertLeaves(parent, index, [createNodeRecord(newId(), parent.id, "")], anchorId, expand);
}

/** Fresh leaves side by side as one edit. Undo, the save and the other tabs get the leaves and the keys beside them, not the map. */
function insertLeaves(parent: TreeNode, index: number, leaves: TreeNode[], anchorId: string, expand: boolean, scopeId?: string, select = true): void {
  const before = nodeViewportAnchor(anchorId), ids = leaves.map(leaf => leaf.id);
  const beforeInsert = !concretenessView && viewState.concretenessLevel === 0 && saveStateTracker?.state === map!.state && saveStateTracker.hasIndexedEdges ? captureNodeInsertion(map!.state, parent.id, ids, index) : undefined;
  pushUndoSnapshot(beforeInsert?.touches, undefined, beforeInsert);
  for (const leaf of leaves) { map!.state.nodes[leaf.id] = leaf; placeEdgeOnOpenScope(leaf, scopeId); }
  parent.children.splice(index, 0, ...ids);
  if (beforeInsert) assignInsertionOrder(map!.state, beforeInsert, ids, index, () => saveStateTracker!.markParentEdge(ids[0]!, index));
  if (expand) { viewState.collapsedIds.delete(parent.id); parent.collapsed = false; }
  if (select) setSingleSelection(ids[0]!, false);
  const inserted = beforeInsert && inverseStatePatch(map!.state, beforeInsert);
  touchDocument(true, inserted?.touches, false, inserted);
  preserveNodeViewportAnchor(anchorId, before);
  if (!select) return;
  nudgeActiveNodeIntoView({ animate: false });
  focusBoard(board);
}

/** The selection, the focus and the camera stay with a person who is typing or has moved on since the files were dropped. */
function addImageNodes(parentId: string, images: readonly NamedImage[], place: { scopeId: string; select: boolean }): void {
  finishGrab(true); // Its undo step counts the children as they were.
  const parent = getNode(parentId), select = place.select && viewerKeyboardMode() === "navigate";
  const leaves = images.map(({ name, image }) => {
    const node = createNodeRecord(newId(), parentId, name);
    writeImage(node, image);
    return node;
  });
  if (cameraMotion) moveCameraTo(cameraMotion.to, { animate: false });
  insertLeaves(parent, parent.children.length, leaves, select ? parentId : viewState.selectedNodeId, true, place.scopeId, select);
}

function replaceNodeImage(nodeId: string, image: ImageMeta): void {
  finishGrab(true);
  const fields = ["nodeType", "extensions", "attributes"], before = nodeViewportAnchor(nodeId);
  pushUndoSnapshot({nodes:[nodeId]}, fields);
  writeImage(getNode(nodeId), image);
  touchNodeFields([nodeId], fields);
  preserveNodeViewportAnchor(nodeId, before);
}

function selectedLinkableNode(): TreeNode | null {
  if (!map || !viewState.selectedNodeId) {
    return null;
  }
  const node = map.state.nodes[viewState.selectedNodeId];
  if (!node || isAliasNode(node)) {
    return null;
  }
  return node;
}

function openSelectedHyperlinkNode(): boolean {
  if (inlineEditor || inlineEdgeLabelEditor) {
    return false;
  }
  if (!map || !viewState.selectedNodeId) {
    setStatus("No hyperlink node selected.", true);
    return false;
  }
  const node = map.state.nodes[viewState.selectedNodeId];
  if (!node || isAliasNode(node)) {
    setStatus("Select a non-alias hyperlink node.", true);
    return false;
  }
  const url = safeExternalLinkToOpen(node.link || "");
  if (url) {
    window.open(url, "_blank", "noopener,noreferrer");
    setStatus(`Opened link: ${uiLabel(node)}`);
    return true;
  }
  const localPath = localPathLinkToOpen(node.link || "");
  if (localPath) {
    void openLocalPathViaServer(localPath, uiLabel(node));
    return true;
  }
  setStatus("Selected node has no safe hyperlink to open.", true);
  return false;
}

async function openLocalPathViaServer(localPath: string, label: string): Promise<void> {
  setStatus(`Opening: ${label}…`);
  try {
    const response = await fetch(browserUrlPath("/api/open-local-path"), {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ path: localPath }),
    });
    const payload = await response.json().catch(() => null) as { ok?: boolean; error?: string } | null;
    if (!response.ok || !payload?.ok) {
      setStatus(`Could not open: ${payload?.error || `HTTP ${response.status}`}`, true);
      return;
    }
    setStatus(`Opened link: ${label}`);
  } catch (err) {
    setStatus(`Could not open link: ${(err as Error).message || "request failed"}`, true);
  }
}

function findExistingGraphLink(sourceNodeId: string, targetNodeId: string): GraphLink | null {
  if (!map) {
    return null;
  }
  const links = Object.values(map.state.links || {});
  return links.find((link) => link.sourceNodeId === sourceNodeId && link.targetNodeId === targetNodeId) || null;
}

function markLinkSource(): void {
  if (!map) {
    return;
  }
  const node = selectedLinkableNode();
  if (!node) {
    setStatus("Select a non-alias node to mark link source.", true);
    return;
  }
  if (viewState.linkSourceNodeId === node.id) {
    viewState.linkSourceNodeId = "";
    setStatus("Link source mark cleared.");
    scheduleRender();
    return;
  }
  viewState.linkSourceNodeId = node.id;
  setStatus(`Marked link source: ${uiLabel(node)}`);
  scheduleRender();
}

function applyMarkedLink(): void {
  if (!map) {
    return;
  }
  const sourceId = viewState.linkSourceNodeId;
  if (!sourceId) {
    setStatus("No link source marked.", true);
    return;
  }
  const source = map.state.nodes[sourceId];
  const target = selectedLinkableNode();
  if (!source || !target) {
    setStatus("Select a non-alias target node.", true);
    return;
  }
  if (isAliasNode(source)) {
    setStatus("Alias nodes cannot be graph link endpoints.", true);
    return;
  }
  if (source.id === target.id) {
    setStatus("Graph links cannot connect a node to itself.", true);
    return;
  }
  if (findExistingGraphLink(source.id, target.id)) {
    setStatus("That link already exists.");
    return;
  }

  pushUndoSnapshot();
  const linkId = newId();
  if (!map.state.links) {
    map.state.links = {};
  }
  map.state.links[linkId] = normalizeGraphLink({
    id: linkId,
    sourceNodeId: source.id,
    targetNodeId: target.id,
    direction: "forward",
    style: "default",
  });
  viewState.linkSourceNodeId = "";
  touchDocument();
  setStatus(`Linked ${uiLabel(source)} -> ${uiLabel(target)}.`);
  focusBoard(board);
}

function createGraphLinkBetween(sourceId: string, targetId: string): boolean {
  if (!map) return false;
  const source = map.state.nodes[sourceId];
  const target = map.state.nodes[targetId];
  if (!source || !target || isAliasNode(source) || isAliasNode(target)) {
    setStatus("Edge endpoints must be non-alias nodes.", true);
    return false;
  }
  if (sourceId === targetId) {
    setStatus("Edges cannot connect a node to itself.", true);
    return false;
  }
  if (findExistingGraphLink(sourceId, targetId)) {
    setStatus("That edge already exists.");
    return false;
  }
  pushUndoSnapshot();
  const linkId = newId();
  if (!map.state.links) {
    map.state.links = {};
  }
  map.state.links[linkId] = normalizeGraphLink({
    id: linkId,
    sourceNodeId: sourceId,
    targetNodeId: targetId,
    direction: "forward",
    style: "default",
  });
  touchDocument(false, { links: [linkId] });
  setStatus(`Edge added: ${uiLabel(source)} -> ${uiLabel(target)}.`);
  return true;
}

function addScatterNodeAt(clientX: number, clientY: number): void {
  if (!map || !currentSurfaceIsScatterMode()) {
    return;
  }
  syncMapModelStateFromRuntime();
  const parentId = currentScopeRootId();
  const parent = map.state.nodes[parentId];
  if (!parent || isAliasNode(parent)) {
    setStatus("Current scope cannot own new nodes.", true);
    return;
  }
  const point = clientToCanvasPoint(clientX, clientY);
  pushUndoSnapshot();
  const id = newId();
  map.state.nodes[id] = createNodeRecord(id, parentId, "");
  parent.children.push(id);
  viewState.collapsedIds.delete(parentId);
  parent.collapsed = false;
  const view = ensureSurfaceNodeView(id);
  if (view) {
    view.x = Math.round(point.x);
    view.y = Math.round(point.y);
  }
  setSingleSelection(id, false);
  touchDocument();
  setStatus("Disperse node added.");
  focusBoard(board);
}

function deleteScatterEdge(linkId: string): void {
  if (!map?.state.links?.[linkId]) {
    return;
  }
  pushUndoSnapshot();
  delete map.state.links[linkId];
  touchDocument(false, { links: [linkId] });
  setStatus("Edge deleted.");
}

function colorizeScatterEdge(linkId: string): void {
  if (!map?.state.links?.[linkId]) {
    return;
  }
  pushUndoSnapshot({links:[linkId]});
  map.state.links[linkId] = normalizeGraphLink({
    ...map.state.links[linkId]!,
    color: AUTHORED_COLORS.relationEdge,
  });
  touchDocument(false, { links: [linkId] });
  setStatus("Edge color updated.");
}

function setGraphLinkEndpointPort(
  linkId: string,
  endpoint: LinkEndpointKind,
  side: EdgeAnchorSide,
  withUndo = true,
  replacementNodeId?: string,
): boolean {
  if (!map?.state.links?.[linkId]) {
    return false;
  }
  const current = normalizeGraphLink(map.state.links[linkId]!);
  const nextSourceNodeId = endpoint === "source" ? (replacementNodeId || current.sourceNodeId) : current.sourceNodeId;
  const nextTargetNodeId = endpoint === "target" ? (replacementNodeId || current.targetNodeId) : current.targetNodeId;
  if (replacementNodeId) {
    const replacementNode = map.state.nodes[replacementNodeId];
    if (!replacementNode || isAliasNode(replacementNode)) {
      setStatus("GraphLink endpoints must be existing non-alias nodes.", true);
      return false;
    }
    if (nextSourceNodeId === nextTargetNodeId) {
      setStatus("Graph links cannot connect a node to itself.", true);
      return false;
    }
    const duplicate = Object.values(map.state.links || {}).find((candidate) =>
      candidate.id !== linkId &&
      candidate.sourceNodeId === nextSourceNodeId &&
      candidate.targetNodeId === nextTargetNodeId,
    );
    if (duplicate) {
      setStatus("That GraphLink already exists.", true);
      return false;
    }
  }
  if (withUndo) {
    pushUndoSnapshot(replacementNodeId ? undefined : {links:[linkId]});
  }
  map.state.links[linkId] = normalizeGraphLink({
    ...current,
    sourceNodeId: nextSourceNodeId,
    targetNodeId: nextTargetNodeId,
    sourcePort: endpoint === "source" ? side : current.sourcePort,
    targetPort: endpoint === "target" ? side : current.targetPort,
  });
  viewState.selectedLinkId = linkId;
  selectedGraphLinkId = linkId;
  scheduleRender();
  return true;
}

function setGraphLinkEndpointPortNearPointer(linkId: string, endpoint: LinkEndpointKind, clientX: number, clientY: number): boolean {
  const link = map?.state.links?.[linkId];
  if (!map || !link || !lastLayout) {
    return false;
  }
  const nodeId = endpoint === "source" ? link.sourceNodeId : link.targetNodeId;
  const renderNodeId = currentSurfaceIsFlowMode() ? (representativeNodeIdInCurrentScope(nodeId) || nodeId) : nodeId;
  const pos = lastLayout.pos[renderNodeId];
  if (!pos) {
    return false;
  }
  const point = clientToCanvasPoint(clientX, clientY);
  const linkBoundsMode: LinkConnectionBoundsMode = structuredSurfaceMode() === "tree" ? "tree" : "box";
  const side = nearestEdgePortSideForGraphLinkEdit(linkConnectionRect(pos, linkBoundsMode), point);
  return setGraphLinkEndpointPort(linkId, endpoint, side, false);
}

function scatterDragStartViews(nodeIds: string[]): Record<string, { x: number; y: number }> {
  const starts: Record<string, { x: number; y: number }> = {};
  nodeIds.forEach((nodeId) => {
    const p = lastLayout?.pos[nodeId];
    if (p) {
      starts[nodeId] = { x: p.x, y: p.y };
    }
  });
  return starts;
}

function applyScatterDragDelta(
  _sourceRootIds: string[], _startViews: Record<string, { x: number; y: number }>, delta: { x: number; y: number },
): void {
  disperseForce.moveDrag(delta.x, delta.y); disperseForceDirty = true; startScatterAnimation();
}

function deleteSelectedGraphLink(): boolean {
  if (!map || !viewState.selectedLinkId) {
    return false;
  }
  const link = map.state.links?.[viewState.selectedLinkId];
  if (!link) {
    viewState.selectedLinkId = "";
    return false;
  }
  const source = map.state.nodes[link.sourceNodeId];
  const target = map.state.nodes[link.targetNodeId];
  pushUndoSnapshot();
  delete map.state.links![link.id];
  viewState.selectedLinkId = "";
  selectedGraphLinkId = null;
  touchDocument();
  flushAutosaveNow();
  setStatus(`Deleted link: ${source ? uiLabel(source) || "名称未設定" : "参照先がありません"} -> ${target ? uiLabel(target) || "名称未設定" : "参照先がありません"}.`);
  return true;
}

function deleteGraphLinksForNode(nodeId: string): void {
  if (!map?.state.links) {
    return;
  }
  Object.entries(map.state.links).forEach(([linkId, link]) => {
    if (link.sourceNodeId === nodeId || link.targetNodeId === nodeId) {
      delete map!.state.links![linkId];
    }
  });
}

function cycleSelectedGraphLinkPort(endpoint: "source" | "target"): boolean {
  if (!map || !viewState.selectedLinkId) {
    return false;
  }
  const link = map.state.links?.[viewState.selectedLinkId];
  if (!link) {
    viewState.selectedLinkId = "";
    return false;
  }
  const normalized = normalizeGraphLink(link);
  const key = endpoint === "source" ? "sourcePort" : "targetPort";
  const ports: EdgeAnchorSide[] = ["right", "bottom", "left", "top"];
  const current = sanitizeLinkPort(normalized[key]);
  const next = ports[((current ? ports.indexOf(current) : -1) + 1) % ports.length] || "right";
  pushUndoSnapshot({links:[link.id]});
  link[key] = next;
  selectedGraphLinkId = link.id;
  touchDocument();
  setStatus(`${endpoint === "source" ? "Source" : "Target"} port: ${next}`);
  return true;
}

function touchNodeFields(ids: string[], fields: string[]): void {
  const patch=captureNodeFields(map!.state,ids,fields);
  touchDocument(true,patch.touches,false,patch);
}

/** `shownIn` is the node in whose box the text was edited: a row stands in the box of another node. */
function applyNodeTextEdit(nodeId: string, nextRaw: string, mode: "node-text" | "alias-label" | "target-text" = "node-text", shownIn = nodeId): boolean {
  const node = getNode(nodeId);
  const viewportAnchorBefore = nodeViewportAnchor(shownIn);
  const settle = (): void => {
    preserveNodeViewportAnchor(shownIn, viewportAnchorBefore);
    if (shownIn === nodeId) nudgeNodeIntoView(nodeId, { animate: false });
  };
  const next = String(nextRaw || "").trim();
  if (next === "") {
    setStatus("Node text cannot be empty.", true);
    return false;
  }
  if (isAliasNode(node)) {
    if (mode === "target-text") {
      const target = resolveAliasTarget(node);
      if (!target || isBrokenAlias(node)) {
        setStatus("Broken alias cannot edit target text.", true);
        return false;
      }
      if (target.text === next) {
        return true;
      }
      pushUndoSnapshot({nodes:[target.id,...aliasIndex.forTarget(map!.state,target.id)]},["text"]);
      latexMetricsCache.delete(target.text);
      latexHtmlCache.delete(target.text);
      target.text = next;
      const aliases = syncAliasDisplayForTarget(target.id);
      touchNodeFields([target.id,...aliases],["text"]);
      settle();
      return true;
    }
    if ((node.aliasLabel || node.text) === next) {
      return true;
    }
    pushUndoSnapshot({nodes:[node.id]},["text","aliasLabel"]);
    node.aliasLabel = next;
    node.text = next;
    touchNodeFields([node.id],["text","aliasLabel"]);
    settle();
    return true;
  }
  if (mode === "node-text") {
    const applied = applyMarkdownLinkNodeInput({
      text: node.text,
      link: node.link || "",
      attributes: node.attributes || {},
    }, next);
    if (
      node.text === applied.text &&
      (node.link || "") === applied.link &&
      stringRecordEquals(node.attributes || {}, applied.attributes)
    ) {
      return true;
    }
    pushUndoSnapshot({nodes:[node.id,...aliasIndex.forTarget(map!.state,node.id)]},["text","link","attributes"]);
    latexMetricsCache.delete(node.text);
    latexHtmlCache.delete(node.text);
    node.text = applied.text;
    node.link = applied.link;
    node.attributes = applied.attributes;
    const aliases = syncAliasDisplayForTarget(node.id);
    touchNodeFields([node.id,...aliases],["text","link","attributes"]);
    settle();
    return true;
  }
  if (node.text === next) {
    return true;
  }
  pushUndoSnapshot({nodes:[node.id,...aliasIndex.forTarget(map!.state,node.id)]},["text"]);
  latexMetricsCache.delete(node.text);
  latexHtmlCache.delete(node.text);
  node.text = next;
  const aliases = syncAliasDisplayForTarget(node.id);
  touchNodeFields([node.id,...aliases],["text"]);
  settle();
  return true;
}

function stringRecordEquals(left: Record<string, string>, right: Record<string, string>): boolean {
  const leftKeys = Object.keys(left);
  const rightKeys = Object.keys(right);
  if (leftKeys.length !== rightKeys.length) {
    return false;
  }
  return leftKeys.every((key) => left[key] === right[key]);
}

function viewerKeyboardMode(): ViewerKeyboardMode {
  // The edit session owns the mode, not activeElement or renderer readiness.
  return inlineEditor || inlineEdgeLabelEditor || fieldEditorInstance?.current() ? "edit" : grabSession ? "grab" : "navigate";
}

function syncViewerKeyboardMode(): void {
  board.dataset.keyboardMode = viewerKeyboardMode();
}

function beginGrab(): void {
  if (!map || grabSession || isReadOnlyLink()) return;
  const roots = getMovableSelectionRoots();
  const laneGrid = currentLaneGrid();
  const movable = viewState.surfaceViewMode === "tree" || Boolean(laneGrid?.lanes.some((ids) => ids.includes(viewState.selectedNodeId)));
  if (!movable || roots.length !== 1 || roots[0] !== viewState.selectedNodeId || roots[0] === currentScopeRootId()) {
    setStatus("Grab: select one movable subtree in Tree, or one item in Lane.", true);
    return;
  }
  cancelStructureNodeDrag();
  cancelCameraMotion();
  grabSession = {
    map, sourceId: roots[0],
    before: { state: viewState.concretenessLevel ? cloneState(canonicalMapState()) : canonicalMapState(), delta: viewState.concretenessLevel ? undefined : {touches:{},records:[],children:[]},
    concretenessLevel: viewState.concretenessLevel, scopeRootId: currentScopeRootId(), collapsedIds: Array.from(viewState.collapsedIds), selectedNodeId: viewState.selectedNodeId,
      selectedNodeIds: Array.from(viewState.selectedNodeIds), selectionAnchorId: viewState.selectionAnchorId },
    collapsedIds: new Set(viewState.collapsedIds), pendingSave: autosaveTimer !== null, moved: false, orderHistory: new ChildOrderHistory(),
  };
  if (autosaveTimer !== null) clearTimeout(autosaveTimer);
  autosaveTimer = null;
  syncViewerKeyboardMode();
  setStatus("Grab · arrows move the subtree · release M to finish · Escape to cancel");
}

function moveGrab(key: string): void {
  const grab = grabSession;
  if (!grab || !map || map !== grab.map || !lastLayout) return;
  const plan = retainedTree?.planKey(grab.sourceId, key);
  if (plan && grab.before.delta) {
    const parent = getNode(plan.parent), source = getNode(plan.source);
    const outside = isFolderNode(parent) && parent.id !== map.state.rootId && parent.id !== currentScopeRootId();
    if (parent.collapsed === false && (outside ? source.edgeOutsideScope === true : !Object.prototype.hasOwnProperty.call(source, "edgeOutsideScope"))
      && plan.roots.every((id, i) => parent.children[Math.min(plan.from,plan.to)+i] === id)) {
      if (patchDocumentScene?.({nodes:plan.changed}, plan)) {
        grab.orderHistory.record(parent.id,parent.children,plan.from,plan.to);
        rotateRange(parent.children,plan.from,plan.to);grab.orderHistory.recordEdgeOrders(map!.state,grab.sourceId,plan.to);saveStateTracker?.markParentEdge(grab.sourceId,plan.to);grab.before.delta=grab.orderHistory.patch();grab.moved=true;viewState.reparentSourceIds.delete(grab.sourceId);
        return;
      }
    }
  }
  if (grab.before.delta) {
    const original = cloneState(canonicalMapState());applyStatePatch(original,grab.before.delta);
    grab.before.state=original;grab.before.delta=undefined;
  }
  const laneGrid = currentLaneGrid();
  const proposal = laneGrid && lastLayout.lane
    ? laneGrabMove(laneGrid, lastLayout.pos, grab.sourceId, lastLayout.lane.direction, key)
    : treeGrabMove(map.state.nodes, lastLayout.pos, grab.sourceId, currentScopeRootId(), viewState.surfaceLayoutDirection, key);
  if (!proposal || !applyMoveByParentAndIndex(grab.sourceId, proposal.parentId, proposal.index, true,
    { withUndo: false, withTouch: false, withStatus: false })) return;
  grab.moved = true;
  viewState.selectedNodeId = grab.sourceId;
  viewState.selectedNodeIds = new Set([grab.sourceId]);
  render();
  setStatus("Grab · arrows move the subtree · release M to finish · Escape to cancel");
}

function finishGrab(commit: boolean): void {
  const grab = grabSession;
  if (!grab) return;
  grabSession = null;
  syncViewerKeyboardMode();
  if (map !== grab.map) return;
  if (!commit) {
    restoreConcretenessSnapshot(grab.before);
    viewState.collapsedIds = grab.collapsedIds;
    viewState.selectedNodeId = grab.before.selectedNodeId;
    viewState.selectedNodeIds = new Set(grab.before.selectedNodeIds);
    viewState.selectionAnchorId = grab.before.selectionAnchorId;
    if (!grab.before.delta || !drawStatePatch(grab.before.delta)) render();
    if (grab.pendingSave) scheduleAutosave();
    setStatus("Grab canceled.");
    return;
  }
  if (grab.moved && (grab.before.delta ? grab.orderHistory.changed(map!.state.nodes) : JSON.stringify(canonicalMapState()) !== JSON.stringify(grab.before.state))) {
    undoStack.push(grab.before);
    if (undoStack.length > MAX_UNDO_STEPS) undoStack.shift();
    redoStack = [];
    touchDocument(true, {nodes:[grab.sourceId],edges:[grab.sourceId]}, Boolean(grab.before.delta), grab.before.delta ? inverseStatePatch(map!.state,grab.before.delta) : undefined);
  } else { if (grab.before.delta) applyStatePatch(map!.state,grab.before.delta); if (grab.pendingSave) scheduleAutosave(); }
  setStatus("Navigate · Grab finished.");
}

function stopInlineEdit(commit: boolean, options?: { focusBoard?: boolean }): void {
  if (!inlineEditor) {
    return;
  }

  const { nodeId, input, mode, preview } = inlineEditor;
  const next = input.value;
  const wasWebGL = isWebGLRendererActive();
  if (!wasWebGL) {
    if (preview) setEditedSvgNodeVisibility(nodeId,true);
    else setEditedSvgLabelVisibility(nodeId, true);
  }
  inlineEditor = null;
  syncViewerKeyboardMode();
  // Removing a focused input can synchronously dispatch blur. Clear ownership
  // first, but never rely on that reentrant blur to decide whether to commit.
  input.remove();
  preview?.destroy();

  if (commit) {
    applyNodeTextEdit(nodeId, next, mode);
  }
  if (wasWebGL) {
    syncWebGLInteraction();
  }
  syncNodeResizeHandle();

  if (options?.focusBoard !== false) {
    focusBoard(board);
  }
}

function applyIncomingEdgeLabelEdit(nodeId: string, nextRaw: string): boolean {
  if (!map) {
    return false;
  }
  const node = getNode(nodeId);
  if (!node.parentId) {
    setStatus("Root has no incoming edge label.", true);
    return false;
  }
  const next = String(nextRaw || "").trim();
  const current = (node.attributes?.["m3e:edge-label"] || "").trim();
  if (current === next) {
    return true;
  }
  pushUndoSnapshot({nodes:[node.id]},["attributes"]);
  node.attributes = node.attributes || {};
  if (next) {
    node.attributes["m3e:edge-label"] = next;
  } else {
    delete node.attributes["m3e:edge-label"];
  }
  touchDocument(false, { nodes: [node.id] });
  setStatus(next ? "Edge label updated." : "Edge label cleared.");
  return true;
}

function stopInlineEdgeLabelEdit(commit: boolean, options?: { focusBoard?: boolean }): void {
  if (!inlineEdgeLabelEditor) {
    return;
  }
  const { nodeId, input, options: editorOptions } = inlineEdgeLabelEditor;
  const next = input.value;
  setEditedEdgeLabelVisibility(nodeId, true);
  inlineEdgeLabelEditor = null;
  syncViewerKeyboardMode();
  input.remove();
  if (commit) {
    if (editorOptions) editorOptions.commit(next); else applyIncomingEdgeLabelEdit(nodeId, next);
  }
  if (options?.focusBoard !== false) {
    focusBoard(board);
  }
}

function prepareViewportGesture(target: EventTarget | null): boolean {
  if (isTextEntryElement(target)) {
    return false;
  }
  if (inlineEditor) {
    stopInlineEdit(true, { focusBoard: false });
  }
  if (inlineEdgeLabelEditor) {
    stopInlineEdgeLabelEdit(true, { focusBoard: false });
  }
  return true;
}

function startIncomingEdgeLabelEdit(nodeId = viewState.selectedNodeId, options?: LineLabelEditorOptions): void {
  if (!map || !lastLayout) {
    return;
  }
  const node = options ? null : getNode(nodeId);
  if (!options && !node?.parentId) {
    setStatus("Root has no incoming edge label.", true);
    return;
  }
  if (!options && !incomingTreeEdgeLabelLayout(nodeId)) {
    return;
  }
  if (inlineEditor) {
    stopInlineEdit(true, { focusBoard: false });
  }
  if (inlineEdgeLabelEditor) {
    stopInlineEdgeLabelEdit(true, { focusBoard: false });
  }
  const input = document.createElement("textarea");
  input.rows = 1;
  input.value = options ? options.value : (node?.attributes?.["m3e:edge-label"] || "").trim();
  input.className = "inline-edge-label-editor";
  input.setAttribute("aria-label", options ? "Edit selected line label" : "Edit incoming edge label");
  input.placeholder = "edge label";
  board.appendChild(input);
  inlineEdgeLabelEditor = { nodeId, input, options };
  syncViewerKeyboardMode();
  syncInlineEdgeLabelEditorPosition();
  autoSizeInlineEdgeLabelEditor(input);
  input.focus({ preventScroll: true });
  input.select();

  input.addEventListener("keydown", (event: KeyboardEvent) => {
    // The originating edit session owns this entire key, even after removal.
    event.stopPropagation();
    if (isImeComposingEvent(event)) {
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      stopInlineEdgeLabelEdit(true);
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      stopInlineEdgeLabelEdit(false);
    }
  });
  input.addEventListener("blur", () => {
    if (inlineEdgeLabelEditor?.input === input) stopInlineEdgeLabelEdit(true);
  });
  input.addEventListener("input", () => {
    autoSizeInlineEdgeLabelEditor(input);
  });
}

function createNodeByDirectionAndEdit(direction: "breadth" | "depth", commitEditor = false): void {
  if (!map) {
    return;
  }
  // An edit belongs to the destination scene, not a transient scope-camera frame.
  if (cameraMotion) moveCameraTo(cameraMotion.to, { animate: false });
  localEditBatchDepth++;
  try {
    if (commitEditor) stopInlineEdit(true, { focusBoard: false });
    // Lane hides a grandchild's children, so a new child would vanish: add in the same lane.
    const laneItem = currentLaneGrid()?.lanes.some((ids) => ids.includes(viewState.selectedNodeId));
    if (direction === "depth" && !laneItem) addChild();
    else addSibling();
  } finally {
    localEditBatchDepth--;
    if (!localEditBatchDepth && localEditBatch.length) settleDocument(true, unionTouches(localEditBatch.splice(0)));
  }
  nudgeActiveNodeIntoView({ animate: false });
  startInlineEdit(viewState.selectedNodeId, { nudgeIntoView: false });
}

function autoSizeInlineEdgeLabelEditor(input: HTMLTextAreaElement): void {
  input.style.height = "auto";
  input.style.height = `${Math.max(16, input.scrollHeight)}px`;
}

function startInlineEdit(nodeId: string, options?: { selectAll?: boolean; nudgeIntoView?: boolean }): void {
  cancelMarkdownHoverOpen();
  if (markdownPreviewMode === "hover") hideMarkdownPreview();
  // New nodes are editable in the same task that creates them. A retained
  // WebGL snapshot may intentionally still show the previous frame.
  if (!map?.state.nodes[nodeId] || !lastLayout?.pos[nodeId]) {
    return;
  }

  if (inlineEdgeLabelEditor) {
    stopInlineEdgeLabelEdit(true, { focusBoard: false });
  }
  if (inlineEditor) {
    stopInlineEdit(true);
  }

  const node = getNode(nodeId);
  const mode = isAliasNode(node)
    ? ((isBrokenAlias(node) || aliasAccess(node) === "read") ? "alias-label" : "target-text")
    : "node-text";
  const input = document.createElement("textarea");
  input.rows = 1;
  input.value = mode === "target-text"
    ? (resolveAliasTarget(node)?.text || node.text || "")
    : mode === "node-text"
      ? editInputForMarkdownLinkNode({ text: node.text || "", link: node.link || "", attributes: node.attributes || {} })
      : uiLabel(node);
  input.className = "inline-node-editor";
  input.setAttribute("aria-label", mode === "target-text" ? "Edit target node text" : "Edit node label");
  board.appendChild(input);

  inlineEditor = { nodeId, input, mode };
  input.dataset.nodeId = nodeId;
  syncViewerKeyboardMode();
  const source = nodeDrawInputs.get(nodeId);
  if (source && source.content.kind !== "paint") {
    let label = canvas.querySelector<SVGTextElement>(`text.label-root[data-node-id="${CSS.escape(nodeId)}"],text.label-node[data-node-id="${CSS.escape(nodeId)}"]`);
    let probe: SVGTextElement | undefined;
    if (!label) {
      probe = document.createElementNS("http://www.w3.org/2000/svg","text");
      probe.setAttribute("class","label-node selected");
      probe.style.fontSize = `${source.position.fontSize || VIEWER_TUNING.typography.nodeFont}px`;
      canvas.appendChild(probe); label = probe;
    }
    const labelClasses = label.getAttribute("class");
    if (label.classList.contains("label-node")) label.classList.add("selected","primary-selected");
    const preview = new InlineNodeEditorPreview(input, {
      ...source, view:{...source.view, selected:true,multiSelected:true,primarySelected:true},
    }, getComputedStyle(label), source.surface.structuredMode === "Tree" ? (explicitNodeLabelWidth(node) ?? defaultWrapCharacters * (source.position.fontSize || VIEWER_TUNING.typography.nodeFont) + 20) : undefined);
    if (labelClasses !== null) label.setAttribute("class",labelClasses);
    probe?.remove();
    inlineEditor.preview = preview;
    board.appendChild(preview.element);
    preview.refresh();
  }
  syncInlineEditorPosition();
  if (!inlineEditor.preview) autoSizeInlineEditor(input, inlineEditor.lowest);
  if (options?.nudgeIntoView !== false) {
    nudgeNodeIntoView(nodeId);
  }
  syncNodeResizeHandle();
  input.focus({ preventScroll: true });
  if (options?.selectAll ?? true) {
    input.select();
  } else {
    const end = input.value.length;
    input.setSelectionRange(end, end);
  }

  input.addEventListener("keydown", (event: KeyboardEvent) => {
    // Keep native text editing/IME defaults, but never bubble into Navigate.
    event.stopPropagation();
    if (isImeComposingEvent(event)) {
      return;
    }
    const action = nodeLabelEditAction(event, KEYBOARD_PLATFORM);
    if (action === "next") {
      event.preventDefault();
      // Equivalent to Esc -> DownArrow -> Enter while editing.
      stopInlineEdit(true, { focusBoard: false });
      selectBreadth(1);
      startInlineEdit(viewState.selectedNodeId, { selectAll: false });
      return;
    }

    if (action === "child") {
      event.preventDefault();
      createNodeByDirectionAndEdit("depth", true);
      return;
    }

    if (action === "sibling") {
      event.preventDefault();
      createNodeByDirectionAndEdit("breadth", true);
      return;
    }

    if (action === "finish") {
      event.preventDefault();
      // Escape ends label editing with the draft intact; it is not Undo.
      stopInlineEdit(true);
    }
  });

  input.addEventListener("blur", () => {
    // A departing editor must not commit/close a newly focused editor.
    if (inlineEditor?.input === input) stopInlineEdit(true);
  });

  input.addEventListener("input", () => {
    if (inlineEditor?.input !== input) return;
    // Draft-local only: do not call render, layout, touchDocument or autosave.
    if (inlineEditor.preview) inlineEditor.preview.refresh();
    else autoSizeInlineEditor(input, inlineEditor.lowest);
  });
  syncWebGLInteraction();
}

function nodeDepth(nodeId: string): number {
  if (!map) {
    return 0;
  }
  const stateNodes = map.state.nodes;
  let depth = 0;
  let cursor: string | null = nodeId;
  while (cursor) {
    const node: TreeNode | undefined = stateNodes[cursor];
    if (!node) {
      break;
    }
    cursor = node.parentId;
    if (cursor) {
      depth += 1;
    }
  }
  return depth;
}

function getSelectionRoots(selectedIds = viewState.selectedNodeIds): string[] {
  if (!map) {
    return [];
  }
  return structuralRoots(map.state.nodes, selectedIds, id => retainedTree?.index(id));
}

function getMovableSelectionRoots(selectedIds = viewState.selectedNodeIds): string[] {
  if (!map) {
    return [];
  }
  const movableIds = new Set<string>();
  selectedIds.forEach((nodeId) => {
    const node = map!.state.nodes[nodeId];
    if (node && node.parentId !== null) {
      movableIds.add(nodeId);
    }
  });
  return getSelectionRoots(movableIds);
}

function deleteSelected(): void {
  if (deleteSelectedGraphLink()) {
    return;
  }
  const roots = getSelectionRoots();
  if (roots.length === 0) {
    return;
  }

  const deletableRoots = roots.filter((rootId) => getNode(rootId).parentId !== null);
  if (deletableRoots.length === 0) {
    setStatus("Root node cannot be deleted.", true);
    return;
  }

  if (scopeView.refusesDelete(deletableRoots, map!.state.nodes)) return;
  const row = currentRow();
  const rowsBefore = row ? rowIds(row.listId) : [];
  const firstRootParentId = getNode(deletableRoots[0]!).parentId;
  const sortedRoots = [...deletableRoots].sort((a, b) => nodeDepth(b) - nodeDepth(a));
  pushUndoSnapshot();

  sortedRoots.forEach((rootId) => {
    const rootNode = map!.state.nodes[rootId];
    if (!rootNode || rootNode.parentId === null) {
      return;
    }
    const parent = getNode(rootNode.parentId);
    parent.children = parent.children.filter((id) => id !== rootId);
    const stack: string[] = [rootId];
    while (stack.length > 0) {
      const currentId = stack.pop()!;
      const current = map!.state.nodes[currentId];
      if (!current) {
        continue;
      }
      if (!isAliasNode(current)) {
        markAliasesBrokenInViewer(currentId, uiLabel(current));
      }
      deleteGraphLinksForNode(currentId);
      stack.push(...(current.children || []));
      viewState.reparentSourceIds.delete(currentId);
      delete map!.state.nodes[currentId];
    }
  });

  let cursor: string | null = firstRootParentId ?? map!.state.rootId;
  while (cursor && !map!.state.nodes[cursor]) {
    cursor = cursor === map!.state.rootId ? null : (map!.state.nodes[cursor]?.parentId ?? null);
  }
  setSingleSelection(cursor || map!.state.rootId, false);

  if (!map!.state.nodes[viewState.currentScopeId]) {
    viewState.currentScopeId = viewState.selectedNodeId;
  }
  if (!map!.state.nodes[viewState.currentScopeRootId]) {
    viewState.currentScopeRootId = viewState.currentScopeId;
  }
  touchDocument();
  flushAutosaveNow();
  if (row && map!.state.nodes[row.listId]) {
    // Deleting in a list goes on in that list, with the row that came to the empty place. More than one row
    // can be gone, and a finished task was not among the rows, only its place was.
    const at = rowsBefore.indexOf(row.nodeId);
    const above = rowsBefore.slice(0, at < 0 ? row.index : at).filter((id) => map!.state.nodes[id]);
    selectRowAt(row.listId, above.length);
  }
}

function toggleCollapse(): void {
  const targetIds = Array.from(viewState.selectedNodeIds);
  if (targetIds.length === 1 && scopeView.openEntry(targetIds[0]!)) return;
  const collapsibleIds = targetIds.filter((nodeId) => {
    const node = getNode(nodeId);
    return (node.children || []).length > 0;
  });
  if (collapsibleIds.length === 0) {
    return;
  }

  const shouldExpand = collapsibleIds.every((nodeId) => viewState.collapsedIds.has(nodeId));
  collapsibleIds.forEach((nodeId) => {
    const node = getNode(nodeId);
    if (shouldExpand) {
      viewState.collapsedIds.delete(nodeId);
      node.collapsed = false;
    } else {
      viewState.collapsedIds.add(nodeId);
      node.collapsed = true;
    }
  });
  touchDocument(false, { nodes: collapsibleIds });
}

function downloadJson(rootId?: string): void {
  if (scopeView.blocks("Export from the viewer")) return;
  commitDispersePositions();
  const state = stateForExport(rootId);
  const blob = new Blob([JSON.stringify({ version: map!.version, savedAt: nowIso(), state }, null, 2)], {
    type: "application/json;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = rootId ? `${exportFileName(state.nodes[state.rootId]!.text)}.json` : "rapid-edited.json";
  anchor.click();
  URL.revokeObjectURL(url);
}

function exportFileName(label: string): string {
  return label.replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").trim().substring(0, 100) || "export";
}

function stateForExport(rootId?: string): AppState {
  if (!map) throw new Error("No map loaded.");
  if (!rootId) return canonicalMapState();
  if (!map.state.nodes[rootId]) throw new Error("Export node is no longer available.");
  const state = concretenessSubtree(canonicalMapState(), map.state, rootId);
  const included = new Set(Object.keys(state.nodes));
  state.links = Object.fromEntries(Object.entries(state.links || {}).filter(([, link]) => included.has(link.sourceNodeId) && included.has(link.targetNodeId)));
  state.scopes = Object.fromEntries(Object.entries(state.scopes || {}).filter(([, scope]) => scope.rootNodeIds.length > 0 && scope.rootNodeIds.every(id => included.has(id))));
  for (const scope of Object.values(state.scopes)) {
    scope.relationIds = scope.relationIds.filter(id => state.links![id]);
  }
  state.surfaces = Object.fromEntries(Object.entries(state.surfaces || {}).filter(([, surface]) => state.scopes![surface.scopeId]));
  for (const surface of Object.values(state.surfaces)) {
    surface.nodeViews = Object.fromEntries(Object.entries(surface.nodeViews || {}).filter(([id]) => included.has(id)));
  }
  state.annotations = Object.fromEntries(Object.entries(state.annotations || {}).filter(([, annotation]) => annotation.scopeId && included.has(annotation.scopeId)));
  state.linearNotesByScope = Object.fromEntries(Object.entries(state.linearNotesByScope || {}).filter(([id]) => included.has(id)));
  for (const node of Object.values(state.nodes)) {
    if (node.scopeId && !state.scopes[node.scopeId]) delete node.scopeId;
    if (node.nodeType === "alias" && node.targetNodeId && !included.has(node.targetNodeId)) node.isBroken = true;
  }
  return state;
}

window.addEventListener("m3e:export-subtree", (event) => {
  const format = (event as CustomEvent).detail?.format;
  const nodeId = viewState.selectedNodeId;
  if (!map?.state.nodes[nodeId]) return;
  if (format === "json") downloadJson(nodeId);
  else if (format === "mm") downloadMm(nodeId);
  else if (format === "vault") {
    void (async () => {
      try {
        const vaultPath = await promptVaultPath(vaultUiPrefs.vaultPath);
        if (!vaultPath) return;
        if (!await saveDocToLocalDb(false)) throw new Error("Save the current map before exporting to Vault.");
        await runVaultExport(vaultPath, nodeId);
      } catch (err) {
        setStatus(`Vault export failed (${(err as Error).message}).`, true);
      }
    })();
  }
});

function currentDocSnapshot(): SavedMap {
  syncLinearNotesToDocState();
  syncMapModelStateFromRuntime();
  return {
    version: 1,
    savedAt: nowIso(),
    state: canonicalMapState(),
  };
}

function cloneStateForSave(state: AppState | null): AppState | null {
  return state ? JSON.parse(JSON.stringify(state)) as AppState : null;
}

function parseCloudMapVersion(payload: { cloudMapVersion?: unknown; mapVersion?: unknown }): number | null {
  const value = payload.cloudMapVersion ?? payload.mapVersion;
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

async function saveDocToLocalDb(showStatus = false, force = false): Promise<boolean> {
  while (saveInFlight) await saveInFlight;
  const pending = saveDocToLocalDbOnce(showStatus, force);
  saveInFlight = pending;
  try { return await pending; }
  finally { saveInFlight = null; }
}

async function saveDocToLocalDbOnce(showStatus = false, force = false): Promise<boolean> {
  if (showStatus) commitDispersePositions();
  if (grabSession) { grabSession.pendingSave = true; return false; }
  if (!map) {
    return false;
  }
  if (isReadOnlyLink()) {
    if (showStatus) {
      setStatus("Read-only link. Local save is disabled.", true);
    }
    return false;
  }

  const revision = localSaveRevision;
  const requestBase = lastServerBaseState;
  const requestSavedAt = lastServerSavedAt;
  let saveConflict = false;
  let failureReason = "save error";
  let captured: ReturnType<SaveStateTracker<AppState>["capture"]> | null = null;
  try {
    if (collabEntityId && collabToken && !force) {
      return await pushCurrentScopeToCollab(showStatus);
    }
    const prepared = preparedSaveState === map.state && preparedSaveView === saveViewKey()
      && saveStateTracker?.state === map.state && !saveStateTracker.needsFullSave;
    const submitted = prepared
      ? { version: 1 as const, savedAt: nowIso(), state: map.state }
      : currentDocSnapshot();
    if (!prepared || force) markSaveChanges();
    if (lastServerBaseState) {
      if (!saveStateTracker || saveStateTracker.state !== submitted.state || saveStateTracker.base !== lastServerBaseState) {
        saveStateTracker = new SaveStateTracker(lastServerBaseState, submitted.state);
        saveStateTracker.mark();
      }
      captured = saveStateTracker.capture();
    }
    const submittedState = captured ? submitted.state : cloneStateForSave(submitted.state);
    const wholeBody = (): string => JSON.stringify({
      ...submitted,
      state: captured ? captured.materialize() : submittedState,
      baseSavedAt: requestSavedAt,
      baseState: cloneStateForSave(requestBase),
      force,
    });
    failureReason = "network error";
    const saveUrl = browserUrlPath(`/api/maps/${encodeURIComponent(LOCAL_MAP_ID)}`);
    const base = force ? null : requestBase;
    const response = scopeView.active() ? await scopeView.save(saveUrl, TAB_ID, base, submittedState, requestSavedAt, captured?.changes)
      : base && typeof base.rootId === "string" && base.nodes && submittedState
      ? await postSaveCommand(saveUrl, TAB_ID, base, submittedState, requestSavedAt, wholeBody, captured?.changes)
      : await fetch(saveUrl, { method: "POST", headers: { "Content-Type": "application/json; charset=utf-8", "X-M3E-Tab-Id": TAB_ID }, body: wholeBody() });
    if (lastServerBaseState !== requestBase) return false;
    failureReason = response.headers?.get("X-M3E-Save-Blocked") || (response.status === 413 ? "too large" : `server error (HTTP ${response.status})`);

    if (response.status === 409) {
      saveConflict = true;
      const conflict = await response.json().catch(() => ({ error: "Map conflict." }));
      const remoteState = (conflict as { state?: AppState }).state;
      const conflictCode = String((conflict as { code?: unknown }).code || "");
      const isQuestionConflict = conflictCode === "DOC_NODE_CONFLICT_Q";
      if (remoteState) {
        showConflictPanel(remoteState, {
          localLabel: "Use Local",
          remoteLabel: isQuestionConflict ? "Use Current" : "Use Vault",
          onUseLocal: () => {
            void saveDocToLocalDb(showStatus, true);
          },
          onUseRemote: () => {
            if (!map) {
              return;
            }
            const savedAt = typeof (conflict as { savedAt?: unknown }).savedAt === "string"
              ? String((conflict as { savedAt?: string }).savedAt)
              : nowIso();
            loadPayload({
              version: 1,
              savedAt,
              state: remoteState,
              scopeView: (conflict as { scopeView?: unknown }).scopeView,
            });
            setStatus("Loaded vault version. Local changes were kept out of the database.", true);
          },
        });
      }
      setStatus(
        isQuestionConflict
          ? "Q conflict: same node changed differently. Choose a result."
          : "Vault conflict detected. Choose Use Local or Use Vault.",
        true,
      );
      throw new Error(String((conflict as { error?: string }).error || "Map changed externally."));
    }

    if (!response.ok) {
      const errorPayload = await response.json().catch(() => ({ error: `HTTP ${response.status}` }));
      throw new Error(String(errorPayload.error || `HTTP ${response.status}`));
    }

    failureReason = "save error";
    const payload = await response.json().catch(() => ({ savedAt: nowIso() }));
    if (lastServerBaseState !== requestBase) return true;
    map.savedAt = String(payload.savedAt || nowIso());
    if (typeof payload.mapVersion === "number") {
      (map as SavedMap & { mapVersion?: number }).mapVersion = Number(payload.mapVersion);
    }
    lastServerSavedAt = map.savedAt;
    // A held Grab may already be previewing a new state while this save returns.
    if (captured) captured.accept();
    else lastServerBaseState = submittedState;
    captured = null;
    broadcastState();
    if (collabEntityId && collabToken) {
      void pushCurrentScopeToCollab(false);
    }
    if (cloudSyncEnabled) {
      void pushDocToCloud(false);
    }
    markLocalSaveSucceeded(revision);
    if (showStatus) {
      setStatus("Saved locally.");
    }
    syncSelectionMetadata();
    return true;
  } catch (err) {
    captured?.retry();
    if (!saveConflict) showLocalSaveFailure(failureReason);
    if (showStatus) {
      setStatus(`Local save failed (${(err as Error).message}).`, true);
    }
    return false;
  }
}

async function fetchCloudSyncStatus(): Promise<void> {
  try {
    const response = await fetch(browserUrlPath(`/api/sync/status/${encodeURIComponent(CLOUD_MAP_ID)}`), { cache: "no-store" });
    if (!response.ok) {
      cloudSyncEnabled = false;
      cloudSyncExists = false;
      cloudSavedAt = null;
      cloudMapVersion = null;
      updateCloudSyncUi();
      return;
    }
    const payload = await response.json().catch(() => ({ enabled: false, exists: false, cloudSavedAt: null }));
    cloudSyncEnabled = Boolean(payload.enabled);
    cloudSyncExists = Boolean(payload.exists);
    cloudSavedAt = payload.cloudSavedAt ? String(payload.cloudSavedAt) : null;
    cloudMapVersion = parseCloudMapVersion(payload);
    cloudConflictPending = false;
    updateCloudSyncUi();
  } catch {
    cloudSyncEnabled = false;
    cloudSyncExists = false;
    cloudSavedAt = null;
    cloudMapVersion = null;
    cloudConflictPending = false;
    updateCloudSyncUi();
  }
}

async function pushDocToCloud(showStatus = false, force = false): Promise<boolean> {
  if (grabSession) { grabSession.pendingSave = true; return false; }
  if (!map || !cloudSyncEnabled || scopeView.blocks("Cloud push", showStatus)) {
    return false;
  }
  if (isReadOnlyLink()) {
    if (showStatus) {
      setStatus("Read-only link. Cloud push is disabled.", true);
    }
    return false;
  }
  if (cloudConflictPending && !force) {
    return false;
  }
  try {
    const baseSavedAt = cloudSavedAt;
    const baseMapVersion = cloudMapVersion;
    const response = await fetch(browserUrlPath(`/api/sync/push/${encodeURIComponent(CLOUD_MAP_ID)}`), {
      method: "POST",
      headers: {
        "Content-Type": "application/json; charset=utf-8",
      },
      body: JSON.stringify({
        ...currentDocSnapshot(),
        baseSavedAt,
        baseMapVersion,
        force,
      }),
    });

    if (response.status === 409) {
      const conflict = await response.json().catch(() => ({ cloudSavedAt: null }));
      cloudConflictPending = true;
      cloudSavedAt = conflict.cloudSavedAt ? String(conflict.cloudSavedAt) : cloudSavedAt;
      cloudMapVersion = parseCloudMapVersion(conflict) ?? cloudMapVersion;
      updateCloudSyncUi();
      if (showStatus) {
        setStatus("Cloud conflict detected. Choose Use Local or Use Cloud.", true);
      }
      // Attempt to fetch remote state to populate conflict panel
      try {
        const pullResp = await fetch(browserUrlPath(`/api/sync/pull/${encodeURIComponent(CLOUD_MAP_ID)}`), {
          method: "POST",
          headers: { "Content-Type": "application/json; charset=utf-8" },
          body: JSON.stringify({}),
        });
        if (pullResp.ok) {
          const pullPayload = await pullResp.json();
          if (pullPayload.state) {
            showConflictPanel(pullPayload.state as AppState);
          }
        }
      } catch {
        // Conflict panel will not be shown if remote fetch fails
      }
      return false;
    }

    if (!response.ok) {
      const errorPayload = await response.json().catch(() => ({ error: `HTTP ${response.status}` }));
      throw new Error(String(errorPayload.error || `HTTP ${response.status}`));
    }

    const payload = await response.json().catch(() => ({ savedAt: nowIso() }));
    map.savedAt = String(payload.savedAt || nowIso());
    cloudSavedAt = String(payload.savedAt || nowIso());
    cloudMapVersion = parseCloudMapVersion(payload) ?? cloudMapVersion;
    cloudSyncExists = true;
    cloudConflictPending = false;
    updateCloudSyncUi();
    if (showStatus) {
      setStatus(force ? "Cloud sync force-push completed." : "Cloud sync push completed.");
    }
    scheduleRender();
    return true;
  } catch (err) {
    if (showStatus) {
      setStatus(`Cloud push failed (${(err as Error).message}).`, true);
    }
    return false;
  }
}

async function pullDocFromCloud(showStatus = false): Promise<boolean> {
  if (!cloudSyncEnabled) {
    return false;
  }
  try {
    const response = await fetch(browserUrlPath(`/api/sync/pull/${encodeURIComponent(CLOUD_MAP_ID)}`), {
      method: "POST",
      headers: {
        "Content-Type": "application/json; charset=utf-8",
      },
      body: JSON.stringify({}),
    });

    if (response.status === 404) {
      cloudSyncExists = false;
      cloudSavedAt = null;
      cloudMapVersion = null;
      updateCloudSyncUi();
      return false;
    }

    if (!response.ok) {
      const errorPayload = await response.json().catch(() => ({ error: `HTTP ${response.status}` }));
      throw new Error(String(errorPayload.error || `HTTP ${response.status}`));
    }

    const payload = await response.json();
    loadPayload(payload);
    cloudSyncExists = true;
    cloudSavedAt = payload.savedAt ? String(payload.savedAt) : null;
    cloudMapVersion = parseCloudMapVersion(payload);
    cloudConflictPending = false;
    updateCloudSyncUi();
    broadcastState();
    if (showStatus) {
      setStatus("Loaded cloud map.");
    }
    return true;
  } catch (err) {
    if (showStatus) {
      setStatus(`Cloud pull failed (${(err as Error).message}).`, true);
    }
    return false;
  }
}

type LocalMapLoadResult =
  | { ok: true; payload: unknown }
  | { ok: false; reason: "not-found" | "failed"; message: string };

async function fetchLocalMapPayload(): Promise<LocalMapLoadResult> {
  if (scopeView.active()) return scopeView.fetchPayload(LOCAL_MAP_ID);
  try {
    const response = await fetch(browserUrlPath(`/api/maps/${encodeURIComponent(LOCAL_MAP_ID)}`), { cache: "no-store" });
    if (response.status === 404) {
      return { ok: false, reason: "not-found", message: `Map not found: ${LOCAL_MAP_ID}` };
    }
    if (!response.ok) {
      const errorPayload = await response.json().catch(() => ({ error: `HTTP ${response.status}` }));
      return { ok: false, reason: "failed", message: String(errorPayload.error || `HTTP ${response.status}`) };
    }
    return { ok: true, payload: await response.json() };
  } catch (err) {
    return { ok: false, reason: "failed", message: (err as Error).message };
  }
}

async function loadDocFromLocalDb(showStatus = false): Promise<boolean> {
  const result = await fetchLocalMapPayload();
  if (!result.ok) {
    if (showStatus) {
      setStatus(`Local load failed (${result.message}).`, true);
    }
    return false;
  }
  try {
    loadPayload(result.payload);
    if (showStatus) {
      setStatus("Loaded local map.");
    }
    return true;
  } catch (err) {
    if (showStatus) {
      setStatus(`Local load failed (${(err as Error).message}).`, true);
    }
    return false;
  }
}

async function loadLinearNotesFromLocalDbFallback(): Promise<void> {
  if (!map || hasLinearNotes(sanitizeLinearNotesByScope(map.state.linearNotesByScope))) {
    return;
  }
  try {
    const response = await fetch(browserUrlPath(`/api/maps/${encodeURIComponent(LOCAL_MAP_ID)}`), { cache: "no-store" });
    if (response.status === 404 || !response.ok) {
      return;
    }
    const payload = await response.json();
    const candidate = ensureDocShape(payload);
    const fallbackNotes = sanitizeLinearNotesByScope(candidate.state.linearNotesByScope);
    if (!hasLinearNotes(fallbackNotes)) {
      return;
    }
    Object.keys(linearNotesByScope).forEach((scopeId) => {
      delete linearNotesByScope[scopeId];
    });
    Object.assign(linearNotesByScope, fallbackNotes);
    syncLinearNotesToDocState();
    scheduleRender();
  } catch {
    // Fallback load is best-effort. Keep current map as-is when unavailable.
  }
}

function scheduleAutosave(marked = false): void {
  if (!marked) { markSaveChanges(); preparedSaveState = null; }
  if (grabSession) { grabSession.pendingSave = true; return; }
  if (!map) {
    return;
  }
  if (isReadOnlyLink()) {
    return;
  }
  localSaveRevision += 1;
  updateLinearSaveStatus();
  if (autosaveTimer !== null) {
    clearTimeout(autosaveTimer);
  }
  autosaveTimer = setTimeout(() => {
    autosaveTimer = null;
    void saveDocToLocalDb(false);
  }, AUTOSAVE_DELAY_MS);
}

function flushAutosaveNow(): void {
  if (!map || isReadOnlyLink()) {
    return;
  }
  if (autosaveTimer !== null) {
    clearTimeout(autosaveTimer);
    autosaveTimer = null;
  }
  void saveDocToLocalDb(false).then((ok) => {
    if (!ok) {
      setStatus("Local save failed after delete.", true);
    }
  });
}

function isValidAppState(s: unknown): s is AppState {
  if (!s || typeof s !== "object") return false;
  const obj = s as Record<string, unknown>;
  return typeof obj.rootId === "string" && !!obj.nodes && typeof obj.nodes === "object";
}

function initBroadcastSync(): void {
  // Scope view: another tab holds a different part of the map, so tabs follow the server instead.
  if (typeof BroadcastChannel === "undefined" || scopeView.active()) return;
  try {
    bc = new BroadcastChannel(`m3e-map-${LOCAL_MAP_ID}`);
  } catch {
    return;
  }
  deltaBroadcast = new DeltaBroadcast(bc, TAB_ID,
    () => map ? { state: canonicalMapState(), savedAt: lastServerSavedAt || "" } : null,
    message => {
      if (!map) return;
      if (message.savedAt) lastServerSavedAt = message.savedAt;
      if (message.patch) {
        if (!message.patch.records.length && !message.patch.children?.length && !message.patch.fields?.length) return;
        finishGrab(false);
        applyStatePatch(map.state, message.patch);
        agentNodePresence.change(map.state, message.patch.touches.nodes);aliasIndex.change(map.state,message.patch.touches.nodes);
        if (saveStateTracker) saveStateTracker.acceptExternal(message.patch.touches,(base,keyed)=>applyStatePatch(base,message.patch!,keyed));
        else if (lastServerBaseState) applyStatePatch(lastServerBaseState, message.patch);
        restoreIndex(map.state, message.patch.touches);
        if (!drawStatePatch(message.patch)) scheduleRender();
      } else if (message.state && isValidAppState(message.state)) {
        finishGrab(false); stopScatterAnimation(false); disperseForce.invalidate();
        map.state = message.state; trackSavedState(); scheduleRender();
      }
    });
  bc.onmessage = ev => deltaBroadcast?.accept(ev.data);
  deltaBroadcast.start();
  window.addEventListener("beforeunload", () => bc?.close());
}

function broadcastState(): void {
  if (map && !grabSession) deltaBroadcast?.send();
}

// ---------------------------------------------------------------------------
// Map-watch SSE — auto-refresh on external DB changes
// ---------------------------------------------------------------------------

let mapWatchEs: EventSource | null = null;
let lastAppliedSavedAt: string | null = null;

function initDocWatch(): void {
  if (mapWatchEs) return;
  if (document.visibilityState === "hidden") return;
  const url = browserUrlPath(`/api/maps/${encodeURIComponent(LOCAL_MAP_ID)}/watch`);
  mapWatchEs = new EventSource(url);

  mapWatchEs.addEventListener("map_updated", (ev: MessageEvent) => {
    try {
      const data = JSON.parse(ev.data) as { mapId: string; savedAt: string; sourceTabId: string | null; synchronized?: boolean };
      // Ignore our own saves
      if (data.sourceTabId === TAB_ID) return;
      // Advance the conflict-detection baseline even if we skip state overwrite,
      // so a pending autosave doesn't 409 against the just-committed server savedAt.
      if (typeof data.savedAt === "string" && data.savedAt) {
        lastServerSavedAt = data.savedAt;
      }
      // Ignore duplicate events
      if (!data.synchronized && data.savedAt === lastAppliedSavedAt) return;
      // If user has unsaved edits, notify instead of overwriting
      if (autosaveTimer !== null) {
        setStatus("External update available — save your edits first.", false);
        return;
      }
      void applyExternalUpdate(data.savedAt, data.synchronized);
    } catch {
      // ignore malformed events
    }
  });
}

function stopDocWatch(): void {
  if (!mapWatchEs) {
    return;
  }
  mapWatchEs.close();
  mapWatchEs = null;
}

function syncLiveStreamsForVisibility(): void {
  if (document.visibilityState === "hidden") {
    stopDocWatch();
    stopVaultWatchStream();
    return;
  }
  initDocWatch();
  initVaultWatchStream();
}

function initVisibilityManagedLiveStreams(): void {
  if (!liveStreamVisibilityHandlerInstalled) {
    liveStreamVisibilityHandlerInstalled = true;
    document.addEventListener("visibilitychange", syncLiveStreamsForVisibility);
    window.addEventListener("pagehide", () => {
      stopDocWatch();
      stopVaultWatchStream();
    });
    window.addEventListener("beforeunload", () => {
      stopDocWatch();
      stopVaultWatchStream();
    });
  }
  syncLiveStreamsForVisibility();
}

async function applyExternalUpdate(savedAt: string, synchronized = false): Promise<void> {
  try {
    const revision = localSaveRevision;
    const result = await fetchLocalMapPayload();
    if (synchronized && (localSaveRevision !== revision || autosaveTimer !== null || grabSession)) {
      setStatus("External update available — save your edits first.", false);
      return;
    }
    if (!result.ok) {
      if (synchronized && result.reason === "not-found") showFatalLoadError("Map not found", "The map was removed during synchronization.");
      return;
    }
    const newDoc = ensureDocShape(result.payload);
    // Only apply if actually newer
    if (!synchronized && map && newDoc.savedAt <= (map.savedAt || "")) return;
    if (!scopeView.adopt(result.payload)) return;
    finishGrab(false);
    lastAppliedSavedAt = savedAt;

    // Preserve view state
    const prevScopeId = viewState.currentScopeId;
    const prevSelectedId = viewState.selectedNodeId;
    const prevCollapsed = new Set(viewState.collapsedIds);
    const prevScopeHistory = [...viewState.scopeHistory];

    stopScatterAnimation(false); disperseForce.invalidate();
    map = newDoc;
    lastServerSavedAt = newDoc.savedAt || lastServerSavedAt;
    trackSavedState();
    hydrateLinearNotesFromDocState();
    hydrateLinearTextFontScaleFromDocState();
    if (map.state.linearPanelWidth != null) {
      linearPanelCanvasWidth = map.state.linearPanelWidth;
    }

    // Restore view state if nodes still exist
    if (map.state.nodes[prevScopeId]) {
      viewState.currentScopeId = prevScopeId;
      viewState.currentScopeRootId = prevScopeId;
      viewState.scopeHistory = prevScopeHistory;
    }
    if (map.state.nodes[prevSelectedId]) {
      viewState.selectedNodeId = prevSelectedId;
      viewState.selectedNodeIds = new Set([prevSelectedId]);
    }
    viewState.collapsedIds = prevCollapsed;

    render();
    setStatus("Map updated externally.");
    broadcastState();
  } catch {
    // will retry on next SSE event
  }
}

// ── Review Mode ──────────────────────────────────────────────

function advanceToNextVisibleNode(): void {
  const sel = viewState.selectedNodeId;
  const idx = visibleOrder.indexOf(sel);
  if (idx < 0 || idx >= visibleOrder.length - 1) return;
  const next = visibleOrder[idx + 1];
  if (next) setSingleSelection(next);
}

function ensureNodeAttributes(node: TreeNode): Record<string, string> {
  node.attributes = node.attributes || {};
  return node.attributes as Record<string, string>;
}

function resolveReviewQuestionNode(node: TreeNode): TreeNode {
  if (!map) return node;
  if (node.attributes?.["runtime:kind"] === "review-question") {
    return node;
  }
  if (node.parentId) {
    const parent = map.state.nodes[node.parentId];
    if (parent?.attributes?.["runtime:kind"] === "review-question") {
      return parent;
    }
  }
  return node;
}

function reviewAccept(): void {
  if (!map) return;
  const sel = viewState.selectedNodeId;
  const node = map.state.nodes[sel];
  if (!node || !node.parentId) { setStatus("Select an option node to accept.", true); return; }
  const parent = map.state.nodes[node.parentId];
  if (!parent) { setStatus("Parent question not found.", true); return; }

  const optionAttrs = ensureNodeAttributes(node);
  optionAttrs["selected"] = "yes";

  for (const childId of parent.children) {
    if (childId === node.id) continue;
    const sibling = map.state.nodes[childId];
    if (!sibling) continue;
    const siblingAttrs = ensureNodeAttributes(sibling);
    delete siblingAttrs["selected"];
  }

  const parentAttrs = ensureNodeAttributes(parent);
  parentAttrs["status"] = "decided";
  parentAttrs["decided"] = nowIso();

  updateStyleJson(parent.id, (s) => {
    s.fill = AUTHORED_COLORS.accepted.fill;
    s.border = AUTHORED_COLORS.accepted.border;
  });
  updateStyleJson(sel, (s) => { s.border = AUTHORED_COLORS.accepted.border; });
  touchDocument();
  setStatus(`Accepted: ${node.text.substring(0, 40)}`);
  advanceToNextVisibleNode();
}

function reviewReject(): void {
  if (!map) return;
  const sel = viewState.selectedNodeId;
  const node = map.state.nodes[sel];
  if (!node) { setStatus("No node selected.", true); return; }

  const qNode = resolveReviewQuestionNode(node);
  const qAttrs = ensureNodeAttributes(qNode);
  qAttrs["status"] = "rejected";
  qAttrs["decided"] = nowIso();

  for (const childId of qNode.children) {
    const child = map.state.nodes[childId];
    if (!child) continue;
    const childAttrs = ensureNodeAttributes(child);
    delete childAttrs["selected"];
  }

  updateStyleJson(qNode.id, (s) => {
    s.fill = AUTHORED_COLORS.rejected.fill;
    s.border = AUTHORED_COLORS.rejected.border;
  });
  touchDocument();
  setStatus(`Rejected: ${qNode.text.substring(0, 40)}`);
  advanceToNextVisibleNode();
}

function reviewExplain(): void {
  if (!map) return;
  const sel = viewState.selectedNodeId;
  const node = map.state.nodes[sel];
  if (!node) return;
  const details = node.details || node.note || "(no details)";
  setStatus(details.substring(0, 200));
  viewState.collapsedIds.delete(sel);
  node.collapsed = false;
  markSaveChanges({ nodes: [node.id] });
  render();
}

function updateModeBadge(): void {
  if (!modeBadgeEl) return;
  if (isReadOnlyLink()) {
    modeBadgeEl.textContent = "VIEW";
    modeBadgeEl.classList.remove("review");
    modeBadgeEl.classList.add("readonly");
    return;
  }
  modeBadgeEl.classList.remove("readonly");
  if (viewState.reviewMode) {
    modeBadgeEl.textContent = "REVIEW";
    modeBadgeEl.classList.add("review");
  } else {
    modeBadgeEl.textContent = "EDIT";
    modeBadgeEl.classList.remove("review");
  }
}

function toggleReviewMode(): void {
  viewState.reviewMode = !viewState.reviewMode;
  if (viewState.reviewMode) {
    setStatus("REVIEW MODE — [a]ccept(green) [x]reject(red) [e]xplain [Esc]exit");
  } else {
    setStatus("Review mode off.");
  }
  render();
}

function touchDocument(incremental = false, touches?: SaveTouches, alreadyDrawn = false, patch?: StatePatch): void {
  if (!map) {
    return;
  }
  markSaveChanges(touches);
  if (patch) deltaBroadcast?.childOrder(patch.children||[],patch.fields);
  if (incremental && localEditBatchDepth) localEditBatch.push(touches);
  else settleDocument(incremental, touches, alreadyDrawn, patch);
}

/** The rest of an edit, after its write set has been marked: normalize, draw, save and tell the other tabs. */
function settleDocument(incremental: boolean, touches?: SaveTouches, alreadyDrawn = false, patch?: StatePatch): void {
  if (!map) return;
  if (!touches) syncLinearNotesToDocState();
  if (!alreadyDrawn) syncMapModelStateFromRuntime(touches);
  map.savedAt = nowIso();
  if (!alreadyDrawn && (patch ? !drawStatePatch(patch) : !touches || !patchDocumentScene?.(touches))) render(incremental);
  else if (new URLSearchParams(location.search).get("deltaDebug") === "1") {
    const markup = canvas.innerHTML, layout = JSON.stringify(lastLayout);
    render();
    if (markup !== canvas.innerHTML || layout !== JSON.stringify(lastLayout)) throw new Error("Incremental scene differs from full rebuild");
  }
  scheduleAutosave(true);
  preparedSaveState = map.state;
  preparedSaveView = saveViewKey();
  broadcastState();
}

async function loadDefaultSample(): Promise<void> {
  const response = await fetch(browserUrlPath("/data/rapid-sample.json"), { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  const payload = await response.json();
  loadPayload(payload);
}

const networkReturn = "m3e:network-return";
function toggleNetwork(): void {
  if (liveNetwork) {
    if (history.state?.returnToViewer) history.back();
    else {
      const url = new URL(location.href);
      url.searchParams.delete("surface");
      location.replace(url);
    }
    return;
  }
  if (!map) return;
  const url = new URL(location.href);
  url.searchParams.set("surface", "agent-network");
  sessionStorage.setItem(networkReturn, JSON.stringify({ url: location.href,
    selected: viewState.selectedNodeId, zoom: viewState.zoom, cameraX: viewState.cameraX, cameraY: viewState.cameraY }));
  location.assign(url);
}
window.addEventListener("m3e:toggle-agent-network", toggleNetwork);
if (liveNetwork) window.addEventListener("keydown", event => {
  if (event.key === "Escape" && !document.querySelector("dialog[open], :popover-open")) {
    event.stopImmediatePropagation();
    toggleNetwork();
  }
}, true);

function startNetworkProjection(network: NetworkProjection): void {
  const saved = sessionStorage.getItem(networkReturn);
  if (saved && JSON.parse(saved).url === document.referrer) history.replaceState({ returnToViewer: true }, "");
  const doc = createEmptyDoc();
  doc.state.nodes[doc.state.rootId]!.text = "Agent Network";
  loadPayload(doc);
  document.title = "M3E · Agent Network";
  viewState.surfaceViewMode = "scatter";
  viewState.surfaceSpace = inferSurfaceSpaceForScope(doc.state.rootId, "scatter");
  syncThinkingModeUi();
  render();
  board.dataset.ready = "true";
  setStatus("接続中", false, Infinity);
  const controller = new AbortController();
  let frame = 0;
  const animate = () => {
    frame = 0;
    const request = directRequest;
    if (!request || !network.pulses.size) return;
    const changed = new Set<string>();
    const commands: PaintCommand[] = [];
    const now = performance.now();
    for (const edge of request.edges) {
      const start = network.pulses.get(edge.id);
      if (start == null) continue;
      if (!start) network.pulses.set(edge.id, now);
      const t = start ? (now - start) / 1500 : 0;
      edge.progress = t >= 1 ? undefined : t;
      changed.add(edgePaintOwner(edge));
      commands.push(...edgeCommands(edge, request.surface, request.theme));
    }
    for (const [id, start] of network.pulses) if (now - start >= 1500) network.pulses.delete(id);
    if (changed.size) updateDirectPaint({ commands }, changed);
    if (network.pulses.size) frame = requestAnimationFrame(animate);
  };
  let fitFrame = 0;
  const receive = (snapshot: OrrerySnapshot | null, connected: boolean) => {
    if (!map) return;
    const state = map.state;
    const root = state.nodes[state.rootId]!;
    const previous = root.children.join("\n");
    const status = network.update(state, snapshot, connected, createNodeRecord);
    if (!state.nodes[viewState.selectedNodeId]) {
      viewState.selectedNodeId = state.rootId;
      viewState.selectedNodeIds = new Set([state.rootId]);
    }
    render();
    if (previous !== root.children.join("\n")) {
      // On a warm start the first observation can precede the Workbench
      // filter bar. Fit after its layout so the top portrait stays exposed.
      cancelAnimationFrame(fitFrame);
      fitFrame = requestAnimationFrame(() => {
        fitFrame = requestAnimationFrame(() => {
          const message = statusEl.textContent ?? "";
          fitDocument({ animate: false });
          setStatus(message, !connected, Infinity);
        });
      });
    }
    // A failed EventSource retry must not replace the selected communication.
    const focus = selectedGraphLinkId ?? viewState.selectedNodeId;
    setStatus(connected ? status : network.describe(focus), !connected, Infinity);
    if (network.pulses.size && !frame) frame = requestAnimationFrame(animate);
  };
  window.addEventListener("m3e:network-focus", event => {
    const snapshot = network.observation();
    if (network.setFocus((event as CustomEvent).detail) && snapshot) receive(snapshot, true);
  }, { signal: controller.signal });
  window.dispatchEvent(new CustomEvent("m3e:observe-network", { detail: { render: receive, signal: controller.signal } }));
}

async function initializeDocument(): Promise<void> {
  if (liveNetwork) return startNetworkProjection(liveNetwork);
  await fetchLinearTransformStatus();

  if (LOCAL_FS_VIEW_MODE) {
    await loadLocalFsMap(LOCAL_FS_VIEW_ROOT);
    return;
  }

  const localResult = await fetchLocalMapPayload();
  if (scopeView.active()) {
    // Scope view has no fallback: a sample or a cloud copy is a different map.
    if (localResult.ok) loadPayload(localResult.payload);
    else showFatalLoadError("Scope view load failed", localResult.message);
    return;
  }
  if (localResult.ok) {
    loadPayload(localResult.payload);
    await fetchCloudSyncStatus();
    if (cloudSyncEnabled && cloudSyncExists) {
      const loadedFromCloud = await pullDocFromCloud(false);
      if (loadedFromCloud) {
        await loadLinearNotesFromLocalDbFallback();
      }
    }
    return;
  }
  if (HAS_EXPLICIT_MAP_ID && localResult.reason === "failed") {
    showFatalLoadError("Map load failed", localResult.message);
    return;
  }

  await fetchCloudSyncStatus();
  if (cloudSyncEnabled && cloudSyncExists) {
    const loadedFromCloud = await pullDocFromCloud(false);
    if (loadedFromCloud) {
      await loadLinearNotesFromLocalDbFallback();
      return;
    }
  }
  if (HAS_EXPLICIT_MAP_ID) {
    showFatalLoadError("Map not found", `The requested map could not be loaded. M3E will not show a sample map in place of an explicit map URL.`);
    return;
  }

  try {
    await loadDefaultSample();
  } catch {
    loadPayload(createEmptyDoc());
  }
}

function selectRelative(offset: number): void {
  if (!visibleOrder.length) {
    return;
  }
  const currentIndex = Math.max(0, visibleOrder.indexOf(viewState.selectedNodeId));
  const nextIndex = Math.min(visibleOrder.length - 1, Math.max(0, currentIndex + offset));
  selectNode(visibleOrder[nextIndex]!);
}

function selectParent(): void {
  if (!map) {
    return;
  }
  const node = getNode(viewState.selectedNodeId);
  if (node.parentId && isNodeInScope(node.parentId)) {
    selectNode(node.parentId);
  }
}

function selectChild(): void {
  if (!map) {
    return;
  }
  const node = getNode(viewState.selectedNodeId);
  const children = visibleChildren(node);
  if (children.length === 0) {
    return;
  }
  selectNode(children[0]!);
}

function getFlowDirectionalTarget(axis: "horizontal" | "vertical", direction: -1 | 1): string | null {
  if (!map || !lastLayout || !visibleOrder.length) {
    return null;
  }
  const currentId = viewState.selectedNodeId;
  const currentPos = lastLayout.pos[currentId];
  if (!currentPos) {
    return null;
  }
  const candidates = visibleOrder
    .filter((id) => id !== currentId)
    .map((id) => ({ id, pos: lastLayout!.pos[id]! }))
    .filter((entry) => Boolean(entry.pos));

  const filtered = candidates.filter((entry) => {
    if (axis === "horizontal") {
      return direction < 0 ? entry.pos.x < currentPos.x : entry.pos.x > currentPos.x;
    }
    return direction < 0 ? entry.pos.y < currentPos.y : entry.pos.y > currentPos.y;
  });
  if (filtered.length === 0) {
    return null;
  }
  filtered.sort((a, b) => {
    const primaryA = axis === "horizontal" ? Math.abs(a.pos.x - currentPos.x) : Math.abs(a.pos.y - currentPos.y);
    const primaryB = axis === "horizontal" ? Math.abs(b.pos.x - currentPos.x) : Math.abs(b.pos.y - currentPos.y);
    if (primaryA !== primaryB) return primaryA - primaryB;
    const secondaryA = axis === "horizontal" ? Math.abs(a.pos.y - currentPos.y) : Math.abs(a.pos.x - currentPos.x);
    const secondaryB = axis === "horizontal" ? Math.abs(b.pos.y - currentPos.y) : Math.abs(b.pos.x - currentPos.x);
    return secondaryA - secondaryB;
  });
  return filtered[0]!.id;
}

function selectFlowHorizontal(direction: -1 | 1): void {
  const target = getFlowDirectionalTarget("horizontal", direction);
  if (target) selectNode(target);
}

function selectFlowVertical(direction: -1 | 1): void {
  const target = getFlowDirectionalTarget("vertical", direction);
  if (target) selectNode(target);
}

function getBreadthSelectionTarget(direction: -1 | 1): string | null {
  if (!map || !lastLayout) {
    if (!visibleOrder.length) {
      return null;
    }
    const currentIndex = Math.max(0, visibleOrder.indexOf(viewState.selectedNodeId));
    const nextIndex = Math.min(visibleOrder.length - 1, Math.max(0, currentIndex + direction));
    return visibleOrder[nextIndex] ?? null;
  }
  const layout = lastLayout;

  const currentId = viewState.selectedNodeId;
  const currentNode = getNode(currentId);
  if (currentNode.parentId) {
    const parent = getNode(currentNode.parentId);
    const siblings = visibleChildren(parent);
    const siblingIndex = siblings.indexOf(currentId);
    const nextSiblingIndex = siblingIndex + direction;
    if (nextSiblingIndex >= 0 && nextSiblingIndex < siblings.length) {
      return siblings[nextSiblingIndex]!;
    }
  }

  const currentPos = layout.pos[currentId];
  if (!currentPos) {
    if (!visibleOrder.length) {
      return null;
    }
    const currentIndex = Math.max(0, visibleOrder.indexOf(viewState.selectedNodeId));
    const nextIndex = Math.min(visibleOrder.length - 1, Math.max(0, currentIndex + direction));
    return visibleOrder[nextIndex] ?? null;
  }

  const sameDepth = visibleOrder
    .filter((id) => id !== currentId)
    .filter((id) => layout.pos[id]?.depth === currentPos.depth)
    .sort((a, b) => layout.pos[a]!.y - layout.pos[b]!.y);

  const target = direction < 0
    ? [...sameDepth].reverse().find((id) => layout.pos[id]!.y < currentPos.y)
    : sameDepth.find((id) => layout.pos[id]!.y > currentPos.y);

  if (target) {
    return target;
  }

  if (!visibleOrder.length) {
    return null;
  }
  const currentIndex = Math.max(0, visibleOrder.indexOf(viewState.selectedNodeId));
  const nextIndex = Math.min(visibleOrder.length - 1, Math.max(0, currentIndex + direction));
  return visibleOrder[nextIndex] ?? null;
}

function selectBreadth(direction: -1 | 1): void {
  const target = getBreadthSelectionTarget(direction);
  if (target) {
    selectNode(target);
  }
}

function extendSelectionBreadth(direction: -1 | 1): void {
  if (!visibleOrder.length) {
    return;
  }
  const currentIndex = Math.max(0, visibleOrder.indexOf(viewState.selectedNodeId));
  const nextIndex = Math.min(visibleOrder.length - 1, Math.max(0, currentIndex + direction));
  const target = visibleOrder[nextIndex] ?? null;
  if (!target) {
    return;
  }
  if (!viewState.selectionAnchorId) {
    viewState.selectionAnchorId = viewState.selectedNodeId;
  }
  viewState.selectedNodeId = target;
  const anchorId = viewState.selectionAnchorId || viewState.selectedNodeId;
  viewState.selectedNodeIds = getVisibleRangeSelection(anchorId, target);
  viewState.selectedNodeIds.add(target);
  scheduleSelectionRefresh();
  setStatus(`Selected ${viewState.selectedNodeIds.size} node(s).`);
}

function loadPayload(payload: unknown, preferredSelectionId = ""): void {
  if (!scopeView.adopt(payload)) return;
  stopScatterAnimation(false); disperseForce.invalidate(); disperseForceDirty = false; disperseForceKey = "";
  finishGrab(false);
  resetFitCycle();
  try {
    const raw = payload as Partial<SavedMap> | null;
    const state = raw?.state ?? payload as AppState | null;
    const persistedCollections = { scopes: state?.scopes, surfaces: state?.surfaces };
    map = ensureDocShape(payload);
    concretenessView = null; concretenessFrames.clear(); viewState.concretenessLevel = 0;
    lastServerSavedAt = map.savedAt || null;
    trackSavedState(persistedCollections);
    hydrateLinearNotesFromDocState();
    hydrateLinearTextFontScaleFromDocState();
    if (map.state.linearPanelWidth != null) {
      linearPanelCanvasWidth = map.state.linearPanelWidth;
    }
    undoStack = [];
    redoStack = [];
    linearDirty = false;
    const home = scopeView.homeScopeId(map.state.rootId);
    viewState.currentScopeId = home;
    viewState.scopeHistory = scopeView.homeHistory();
    viewState.selectedNodeId = home;
    viewState.selectedNodeIds = new Set([home]);
    viewState.selectionAnchorId = null;
    viewState.currentScopeRootId = home;
    viewState.thinkingMode = "rapid";
    viewState.surfaceViewMode = inferSurfaceViewModeForScope(home);
    viewState.surfaceSpace = inferSurfaceSpaceForScope(home, viewState.surfaceViewMode);
    viewState.surfaceLayoutDirection = inferSurfaceLayoutDirectionForScope(home);
    viewState.clipboardState = null;
    viewState.linkSourceNodeId = "";
    viewState.reparentSourceIds = new Set<string>();
    viewState.collapsedIds = new Set(
      Object.values(map.state.nodes)
        .filter((n) => n.collapsed === true)
        .map((n) => n.id),
    );
    // A caller that knows which node should be selected says so before the draw, so the scope is drawn once.
    if (preferredSelectionId && preferredSelectionId !== home && map.state.nodes[preferredSelectionId] && isNodeInScope(preferredSelectionId)) {
      viewState.selectedNodeId = preferredSelectionId;
      viewState.selectedNodeIds = new Set([preferredSelectionId]);
    }
    // At startup the URL's scope is drawn by the startup sequence; drawing the home scope first would draw twice.
    if (!startupScopeDrawPending(map)) render();
    setStatus("Loaded.");
  } catch (err) {
    setStatus((err as Error).message, true);
  }
}

let startupSequenceDone = false;
function startupScopeDrawPending(doc: SavedMap): boolean {
  if (startupSequenceDone) return false;
  const id = REQUESTED_SCOPE_ID;
  return !!id && !!doc.state.nodes[id] && id !== doc.state.rootId;
}

function resetCamera(): void {
  resetFitCycle();
  cancelCameraMotion();
  applyCameraTarget({
    zoom: 1,
    cameraX: VIEWER_TUNING.pan.initialCameraX,
    cameraY: VIEWER_TUNING.pan.initialCameraY,
  });
}

function centerOnNode(nodeId: string, zoom = viewState.zoom, options: CameraMoveOptions = {}): boolean {
  if (!map || !lastLayout || !lastLayout.pos[nodeId]) {
    return false;
  }
  const nodePos = lastLayout.pos[nodeId]!;
  const safe = activeSafeViewport();
  const targetZoom = clampZoom(zoom);
  moveCameraTo({
    zoom: targetZoom,
    cameraX: (safe.left + safe.right) / 2 - (nodePos.x + nodePos.w / 2) * targetZoom,
    cameraY: (safe.top + safe.bottom) / 2 - nodePos.y * targetZoom,
  }, options);
  return true;
}

function resetFitCycle(): void {
  fitCycleMode = null;
  delete board.dataset.fitMode;
}

function linearPanelAvailableForFit(): boolean {
  return Boolean(linearPanelEl && !linearPanelEl.hidden && !LOCAL_FS_VIEW_MODE &&
    viewState.surfaceViewMode === "tree" && lastLayout && visibleOrder.length);
}

function selectedFitNodeIds(includeDescendants: boolean): Set<string> {
  const id = orreryNetwork.selectedNodeId ?? viewState.selectedNodeId;
  const ids = new Set<string>();
  if (!map || !id || !lastLayout?.pos[id]) return ids;
  const visit = (nodeId: string): void => {
    if (ids.has(nodeId) || !lastLayout?.pos[nodeId]) return;
    ids.add(nodeId);
    if (includeDescendants && map!.state.nodes[nodeId]) {
      visibleChildren(map!.state.nodes[nodeId]).forEach(visit);
    }
  };
  visit(id);
  // Rootless surfaces have a layout root but no painted root node.
  return new Set([...ids].filter((nodeId) => canvas.dataset.directPaint === "1"
    ? Boolean(lastLayout?.pos[nodeId] && (nodeId !== currentScopeRootId() || !currentSurfaceIsScatterMode()))
    : retainedSvgScene.element(`node:${nodeId}`)));
}

/** Box of the whole drawn scene: from the markup when every fragment allows it, otherwise measured. */
function sceneBox(): MarkupBox {
  if (canvas.dataset.directPaint === "1" && directSnapshot) {
    const box = directSnapshot.bounds;
    return { x: box.minX, y: box.minY, width: Math.max(0, box.maxX - box.minX), height: Math.max(0, box.maxY - box.minY) };
  }
  retainedSceneBounds.clear();
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, known = true;
  for (const fragment of Array.from(retainedSvgScene.elements())) {
    if (!fragment.childElementCount || fragment.dataset.renderKey === "defs") continue;
    const box = fragmentBox(fragment.dataset.renderKey || "");
    retainedSceneBounds.set(fragment.dataset.renderKey || "", box);
    if (!box) { known = false; break; }
    minX = Math.min(minX, box.x); minY = Math.min(minY, box.y);
    maxX = Math.max(maxX, box.x + box.width); maxY = Math.max(maxY, box.y + box.height);
  }
  if (known) return Number.isFinite(minX + minY + maxX + maxY) ? { x: minX, y: minY, width: maxX - minX, height: maxY - minY } : { x: 0, y: 0, width: 0, height: 0 };
  const wasHidden = canvas.hasAttribute("hidden");
  canvas.removeAttribute("hidden");
  try {
    return canvas.getBBox();
  } finally {
    if (wasHidden) canvas.setAttribute("hidden", "");
  }
}

function fitTarget(mode: FitMode, options: CameraMoveOptions = {}): boolean {
  if (!map) return false;
  if (mode === "graph-linear" && !linearPanelAvailableForFit()) return false;
  const selected = mode === "node" || mode === "subtree" ? selectedFitNodeIds(mode === "subtree") : null;
  if (selected && !selected.size) return false;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const include = (x: number, y: number, width: number, height: number): void => {
    if (!Number.isFinite(x + y + width + height) || (width <= 0 && height <= 0)) return;
    minX = Math.min(minX, x); minY = Math.min(minY, y);
    maxX = Math.max(maxX, x + width); maxY = Math.max(maxY, y + height);
  };
  // Measure retained graph geometry, even while WebGL presents it. Canvas extent
  // also contains the linear panel and minimum padding, which are not graph fit.
  let wasHidden: boolean | null = null;
  try {
    if (canvas.dataset.directPaint === "1" && directRequest) {
      for (const node of directRequest.nodes) {
        if (selected && !selected.has(node.id)) continue;
        include(node.hit.x, node.hit.y, node.hit.w, node.hit.h);
      }
      if (!selected) for (const group of directRequest.groups) include(group.x, group.y, group.w, group.h);
      for (const field of directFields) {
        // A field in the box of another node says nothing about where its own node stands.
        if (field.owner || (selected && !selected.has(field.nodeId))) continue;
        include(field.x, field.y, field.w, field.h);
      }
      for (const edge of directRequest.edges) {
        if (selected && (!selected.has(edge.sourceNodeId) || !selected.has(edge.targetNodeId))) continue;
        const points = samplePath(edge.d) || [];
        for (const point of points) include(point.x, point.y, 1, 1);
        if (edge.labelX != null && edge.labelY != null) include(edge.labelX, edge.labelY, 1, 1);
      }
    }
    for (const fragment of Array.from(retainedSvgScene.elements())) {
      const key = fragment.dataset.renderKey || "";
      let wanted = key.startsWith("node:") || key.startsWith("edge:") ||
        ["frames", "groups", "edges", "links"].includes(key);
      if (selected) {
        wanted = key.startsWith("node:") && selected.has(key.slice(5));
        if (key.startsWith("edge:")) {
          const edge = fragment.querySelector("[data-source-node-id][data-target-node-id]");
          wanted = Boolean(edge && selected.has(edge.getAttribute("data-source-node-id")!) &&
            selected.has(edge.getAttribute("data-target-node-id")!));
        }
      }
      if (!wanted || !fragment.childElementCount) continue;
      let box: MarkupBox | null | undefined = fragmentBox(key);
      if (!box) {
        // A hidden SVG cannot be measured; it is hidden again below.
        if (wasHidden === null) { wasHidden = canvas.hasAttribute("hidden"); canvas.removeAttribute("hidden"); }
        box = fragment.getBBox();
      }
      include(box.x, box.y, box.width, box.height);
    }
  } finally {
    if (wasHidden) canvas.setAttribute("hidden", "");
  }
  if (mode === "graph-linear") {
    include(_linearPanelAnchorCanvasX, _linearPanelAnchorCanvasY, linearPanelCanvasWidth, _linearPanelCanvasHeight);
  }
  if (!Number.isFinite(minX + minY + maxX + maxY)) return false;
  const safe = activeSafeViewport();
  const width = Math.max(1, maxX - minX), height = Math.max(1, maxY - minY);
  // A single node stays readable without becoming a screen-sized glyph.
  const zoom = clampZoom(Math.min(
    Math.min((safe.right - safe.left) / width, (safe.bottom - safe.top) / height) * 0.92,
    mode === "node" ? 1 : Infinity,
  ));
  moveCameraTo({
    zoom,
    cameraX: (safe.left + safe.right) / 2 - (minX + maxX) / 2 * zoom,
    cameraY: (safe.top + safe.bottom) / 2 - (minY + maxY) / 2 * zoom,
  }, options);
  board.dataset.fitMode = mode;
  setStatus(`Fit：${FIT_LABELS[mode]}`);
  return true;
}

function fitDocument(options: CameraMoveOptions = {}): boolean {
  resetFitCycle();
  // Model/layout changes render at their owner; fitting only moves the camera.
  const fitted = fitTarget("graph", options);
  if (fitted && viewState.surfaceViewMode === "radial" && radialJob?.worker) radialJob.fitCamera = radialCameraKey();
  return fitted;
}

function cycleFit(reverse = false): void {
  if (!map) return;
  const direction = reverse ? -1 : 1;
  const start = fitCycleMode === null ? (reverse ? 0 : -1) : FIT_MODES.indexOf(fitCycleMode);
  for (let step = 1; step <= FIT_MODES.length; step++) {
    const mode = FIT_MODES[(start + direction * step + FIT_MODES.length) % FIT_MODES.length]!;
    if (fitTarget(mode)) {
      fitCycleMode = mode;
      return;
    }
  }
}

function syncCameraMoveUi(): void {
  if (!cameraFollowBtn) {
    return;
  }
  const active = viewState.cameraMove.toggle && viewState.cameraMove.preset !== "off";
  cameraFollowBtn.classList.toggle("is-active", active);
  cameraFollowBtn.setAttribute("aria-pressed", active ? "true" : "false");
  cameraFollowBtn.title = active
    ? "Auto-fit on scope change"
    : "Auto-fit disabled";
}

function toggleCameraMove(): void {
  viewState.cameraMove.toggle = !viewState.cameraMove.toggle;
  syncCameraMoveUi();
  setStatus(`Camera follow: ${viewState.cameraMove.toggle ? "on" : "off"}`);
}

function triggerCameraMove(reason: CameraMoveTrigger): void {
  if (!viewState.cameraMove.toggle || viewState.cameraMove.preset === "off") {
    return;
  }
  if (reason === "scope" || reason === "layout" || reason === "command") {
    fitDocument({ animate: reason !== "command" });
    return;
  }
  if (reason === "selection" && viewState.selectedNodeId) {
    nudgeActiveNodeIntoView({ animate: true });
  }
}

function findNodeIdByText(text: string): string {
  if (!map) {
    return "";
  }
  const target = String(text || "").trim().toLowerCase();
  const node = Object.values(map.state.nodes).find((entry) => String(entry.text || "").trim().toLowerCase() === target);
  return node ? node.id : "";
}

async function loadAircraftMmDemo(): Promise<void> {
  const response = await fetch(browserUrlPath("/data/aircraft.mm"), { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  const payload = parseMmText(await response.text());
  loadPayload(payload);
  setStatus("aircraft.mm demo loaded.");
}

function stopVisualCheck(message = "Visual check stopped."): void {
  visualCheckRunId += 1;
  setVisualCheckStatus(message);
}

async function runAircraftVisualCheck(): Promise<void> {
  const runId = visualCheckRunId + 1;
  visualCheckRunId = runId;

  const steps: Array<{ label: string; run: () => Promise<void> }> = [
    { label: "Load aircraft.mm", run: async () => { await loadAircraftMmDemo(); resetCamera(); centerOnNode(map!.state.rootId, 1); } },
    { label: "Zoom out for whole-map scan", run: async () => { centerOnNode(map!.state.rootId, 0.72); } },
    { label: "Select Body branch", run: async () => { const nodeId = findNodeIdByText("Body"); selectNode(nodeId); centerOnNode(nodeId, 0.95); } },
    { label: "Collapse Body branch", run: async () => { const nodeId = findNodeIdByText("Body"); selectNode(nodeId); if (!viewState.collapsedIds.has(nodeId)) { toggleCollapse(); } centerOnNode(nodeId, 0.95); } },
    { label: "Expand Body branch", run: async () => { const nodeId = findNodeIdByText("Body"); selectNode(nodeId); if (viewState.collapsedIds.has(nodeId)) { toggleCollapse(); } centerOnNode(nodeId, 0.95); } },
    { label: "Select Wing branch", run: async () => { const nodeId = findNodeIdByText("Wing"); selectNode(nodeId); centerOnNode(nodeId, 0.92); } },
    { label: "Collapse Wing branch", run: async () => { const nodeId = findNodeIdByText("Wing"); selectNode(nodeId); if (!viewState.collapsedIds.has(nodeId)) { toggleCollapse(); } centerOnNode(nodeId, 0.92); } },
    { label: "Expand Wing branch", run: async () => { const nodeId = findNodeIdByText("Wing"); selectNode(nodeId); if (viewState.collapsedIds.has(nodeId)) { toggleCollapse(); } centerOnNode(nodeId, 0.92); } },
    { label: "Inspect Main Wing label scale", run: async () => { const nodeId = findNodeIdByText("Main Wing"); selectNode(nodeId); centerOnNode(nodeId, 1.15); } },
    { label: "Inspect Propeller label scale", run: async () => { const nodeId = findNodeIdByText("Propeller"); selectNode(nodeId); centerOnNode(nodeId, 1.15); } },
    { label: "Return to root overview", run: async () => { selectNode(map!.state.rootId); centerOnNode(map!.state.rootId, 0.8); } },
  ];

  function renderProgress(activeIndex: number): void {
    setVisualCheckStatus(steps.map((step, index) => {
      if (index < activeIndex) return `[done] ${step.label}`;
      if (index === activeIndex) return `[run ] ${step.label}`;
      return `[todo] ${step.label}`;
    }));
  }

  try {
    renderProgress(0);
    for (let index = 0; index < steps.length; index += 1) {
      if (visualCheckRunId !== runId) {
        return;
      }
      renderProgress(index);
      await steps[index]!.run();
      await new Promise((resolve) => setTimeout(resolve, 900));
    }
    if (visualCheckRunId !== runId) {
      return;
    }
    setVisualCheckStatus(steps.map((step) => `[done] ${step.label}`).concat("Completed: aircraft visual check"));
    setStatus("Aircraft visual check completed.");
  } catch (err) {
    if (visualCheckRunId !== runId) {
      return;
    }
    setVisualCheckStatus(`Aircraft visual check failed: ${(err as Error).message}`);
    setStatus(`Aircraft visual check failed (${(err as Error).message}).`, true);
  }
}

function isDescendant(candidateParentId: string, nodeId: string): boolean {
  let currentId: string | null = candidateParentId;
  while (currentId) {
    if (currentId === nodeId) {
      return true;
    }
    const current: TreeNode | undefined = map!.state.nodes[currentId];
    currentId = current ? current.parentId : null;
  }
  return false;
}

function markReparentSource(): void {
  if (!map || viewState.selectedNodeIds.size === 0) {
    return;
  }
  viewState.reparentSourceIds = new Set(viewState.selectedNodeIds);
  const roots = getMovableSelectionRoots(viewState.reparentSourceIds);
  setStatus(`Marked move nodes: ${roots.length}`);
  scheduleRender();
}

function sameIdSet(left: Set<string>, right: Set<string>): boolean {
  if (left.size !== right.size) {
    return false;
  }
  for (const id of left) {
    if (!right.has(id)) {
      return false;
    }
  }
  return true;
}

function toggleReparentSource(): void {
  if (!map) {
    return;
  }
  const nextSourceIds = new Set(viewState.selectedNodeIds);
  const currentRoots = new Set(getMovableSelectionRoots(viewState.reparentSourceIds));
  const nextRoots = new Set(getMovableSelectionRoots(nextSourceIds));

  if (nextRoots.size === 0) {
    viewState.reparentSourceIds.clear();
    setStatus("No move node selected.", true);
    scheduleRender();
    return;
  }

  if (sameIdSet(currentRoots, nextRoots)) {
    viewState.reparentSourceIds.clear();
    setStatus("Move node mark cleared.");
    scheduleRender();
    return;
  }

  viewState.reparentSourceIds = nextSourceIds;
  setStatus(`Marked move nodes: ${nextRoots.size}`);
  scheduleRender();
}

function toggleHoldReparent(): void {
  if (viewState.reparentSourceIds.size > 0) {
    applyReparent();
  } else {
    markReparentSource();
  }
}

function applyReparent(): void {
  const sourceRoots = getMovableSelectionRoots(viewState.reparentSourceIds);
  const targetParentId = viewState.selectedNodeId;
  if (sourceRoots.length === 0) {
    setStatus("No move node marked.", true);
    return;
  }
  if (sourceRoots.some((sourceId) => sourceId === targetParentId)) {
    setStatus("Cannot move a node under itself.", true);
    return;
  }
  if (!map || !canMoveSelection(map.state.nodes, sourceRoots, targetParentId)) {
    setStatus("Cannot move a node under its descendant.", true);
    return;
  }

  pushUndoSnapshot();
  let movedCount = 0;
  sourceRoots.forEach((sourceId) => {
    const applied = applyMoveByParentAndIndex(sourceId, targetParentId, getNode(targetParentId).children.length, true, {
      withUndo: false,
      withTouch: false,
      withStatus: false,
    });
    if (applied) {
      movedCount += 1;
    }
  });

  if (movedCount === 0) {
    setStatus("No valid move target for selected nodes.", true);
    return;
  }

  setSingleSelection(targetParentId, false);
  viewState.reparentSourceIds.clear();
  touchDocument();
  setStatus(`Moved ${movedCount} node(s).`);
}

function collectRoutingScopeTargets(): RoutingScopeTarget[] {
  if (!map) {
    return [];
  }
  const targets: RoutingScopeTarget[] = [];
  const visit = (nodeId: string, scopeDepth: number, parentScopeId: string | null): void => {
    const node = map!.state.nodes[nodeId];
    if (!node) {
      return;
    }
    let nextScopeDepth = scopeDepth;
    let nextParentScopeId = parentScopeId;
    if (nodeId === map!.state.rootId || isFolderNode(node)) {
      targets.push({
        id: nodeId,
        label: uiLabel(node) || nodeId,
        parentId: parentScopeId,
        depth: scopeDepth,
      });
      nextScopeDepth = scopeDepth + 1;
      nextParentScopeId = nodeId;
    }
    (node.children || []).forEach((childId) => visit(childId, nextScopeDepth, nextParentScopeId));
  };
  visit(map.state.rootId, 0, null);
  return targets;
}

function ensureRoutingSwitcherEl(): HTMLElement {
  if (routingSwitcherEl) {
    return routingSwitcherEl;
  }
  const el = document.createElement("div");
  el.id = "routing-switcher";
  el.className = "routing-switcher";
  el.hidden = true;
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-label", "Scope routing switcher");
  el.addEventListener("wheel", (event: WheelEvent) => {
    if (!routingScopeHoldDown || !routingSwitcherOpen || event.ctrlKey || event.metaKey) {
      return;
    }
    event.preventDefault();
    cancelCameraMotion();
    const { deltaX, deltaY } = normalizedWheelDeltas(event);
    routePanMoveRoutingScope(deltaX, deltaY);
  }, { passive: false });
  document.body.appendChild(el);
  routingSwitcherEl = el;
  return el;
}

function normalizedWheelDeltas(event: WheelEvent): { deltaX: number; deltaY: number } {
  const deltaScale = event.deltaMode === 1 ? 40 : event.deltaMode === 2 ? 800 : 1;
  return {
    deltaX: event.deltaX * deltaScale,
    deltaY: event.deltaY * deltaScale,
  };
}

function routingScopeState(targets: RoutingScopeTarget[]): AppState {
  const rootId = targets.find((target) => !target.parentId)?.id || targets[0]?.id || "routing-root";
  const nodes: Record<string, TreeNode> = {};
  targets.forEach((target) => {
    nodes[target.id] = {
      ...createNodeRecord(target.id, target.parentId, target.label),
      nodeType: "folder",
      attributes: { "m3e:class": "scope" },
    };
  });
  targets.forEach((target) => {
    if (!target.parentId || !nodes[target.parentId]) {
      return;
    }
    nodes[target.parentId]!.children.push(target.id);
  });
  return { rootId, nodes, links: {}, annotations: {}, scopes: {}, surfaces: {} };
}

function routingSurfaceViewBox(layout: LayoutResult): string {
  const padding = 36;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  layout.order.forEach((nodeId) => {
    const pos = layout.pos[nodeId];
    if (!pos) return;
    const h = Math.max(VIEWER_TUNING.layout.nodeHitHeight, pos.h);
    minX = Math.min(minX, pos.x - 24);
    minY = Math.min(minY, pos.y - h / 2 - 18);
    maxX = Math.max(maxX, pos.x + pos.w + 42);
    maxY = Math.max(maxY, pos.y + h / 2 + 18);
  });
  if (!Number.isFinite(minX) || !Number.isFinite(minY) || !Number.isFinite(maxX) || !Number.isFinite(maxY)) {
    return "0 0 720 430";
  }
  return `${minX - padding} ${minY - padding} ${Math.max(1, maxX - minX + padding * 2)} ${Math.max(1, maxY - minY + padding * 2)}`;
}

function renderRoutingScopeSurface(selectedNodeId: string | null): string {
  const state = routingScopeState(routingScopeTargets);
  const rootId = state.rootId;
  const activeScopeId = selectedRoutingScopeTarget()?.id;
  const routingGraph: VisibleLayoutGraph = {
    nodeIds: Object.keys(state.nodes),
    childrenOf: (nodeId) => state.nodes[nodeId]?.children || [],
    graphLinks: [],
  };
  const routingConfig = structuredLayoutConfig("tree");
  const routingBoxSizes: Record<string, LayoutNodeMetric> = {};
  Object.keys(state.nodes).forEach((nodeId) => {
    routingBoxSizes[nodeId] = measureLayoutNode(state, nodeId, rootId, routingConfig);
  });
  const layout = layoutPortLayout(routingGraph, routingBoxSizes, "Tree", {
    displayRootId: rootId,
    structuredMode: "tree",
    space: viewState.surfaceSpace,
    direction: viewState.surfaceLayoutDirection,
  });
  let edges = "";
  let nodes = "";
  const theme = directTheme();
  layout.order.forEach((nodeId) => {
    const node = state.nodes[nodeId];
    const parentPos = layout.pos[nodeId];
    if (!node || !parentPos) return;
    (node.children || []).forEach((childId, index) => {
      const childPos = layout.pos[childId];
      if (!childPos) return;
      const edgePath = layoutEdgePath("tree", parentPos, childPos);
      const stroke = branchColor(theme, parentPos.depth + index);
      edges += `<path class="edge edge-tree routing-surface-edge" data-source-node-id="${escapeXml(nodeId)}" data-target-node-id="${escapeXml(childId)}" data-source-port-side="${edgePath.sourceSide}" data-target-port-side="${edgePath.targetSide}" stroke="${stroke}" d="${edgePath.d}" />`;
    });
  });
  layout.order.forEach((nodeId) => {
    const node = state.nodes[nodeId];
    const pos = layout.pos[nodeId];
    if (!node || !pos) return;
    const active = nodeId === activeScopeId;
    const disabled = selectedNodeId ? !canDropUnderParent(selectedNodeId, nodeId) : true;
    const visualClasses = ["node-visual-box", nodeId === rootId ? "root-box" : "folder-box", "routing-surface-node"];
    if (active) visualClasses.push("primary-selected", "selected");
    if (disabled) visualClasses.push("routing-disabled");
    const labelClasses = [nodeId === rootId ? "label-root" : "label-node", "routing-surface-label"];
    if (active) labelClasses.push("primary-selected", "selected");
    const labelLines = pos.labelLines || splitLabelLines(uiLabel(node) || "(empty)");
    const fontSize = pos.fontSize ?? (nodeId === rootId ? VIEWER_TUNING.typography.rootFont : VIEWER_TUNING.typography.nodeFont);
    const lineHeight = lineHeightForFont(fontSize);
    const textY = multilineTextStartY(pos.y, labelLines.length, fontSize, lineHeight);
    const dataAttr = `data-routing-scope-id="${escapeXml(nodeId)}" data-node-id="${escapeXml(nodeId)}"`;
    if (nodeId === rootId) {
      const y = pos.y - pos.h / 2;
      nodes += `<g class="routing-surface-scope" ${dataAttr}>`;
      nodes += `<rect class="${visualClasses.join(" ")}" ${dataAttr} x="${pos.x}" y="${y}" width="${pos.w}" height="${pos.h}" rx="8" />`;
      nodes += `<text class="${labelClasses.join(" ")}" ${dataAttr} x="${pos.x + pos.w / 2}" y="${textY}" text-anchor="middle" style="font-size:${fontSize}px">${multilineTspans(labelLines, pos.x + pos.w / 2, lineHeight)}</text>`;
      nodes += `</g>`;
      return;
    }
    const frameInsetY = 12;
    const framePadX = 14;
    const frameH = Math.max(VIEWER_TUNING.layout.nodeHitHeight, pos.h) - frameInsetY;
    const frameX = pos.x - framePadX;
    const frameY = pos.y - frameH / 2;
    const frameW = pos.w + framePadX * 2;
    nodes += `<g class="routing-surface-scope" ${dataAttr}>`;
    nodes += `<rect class="${visualClasses.join(" ")}" ${dataAttr} x="${frameX}" y="${frameY}" width="${frameW}" height="${frameH}" rx="8" />`;
    nodes += `<text class="${labelClasses.join(" ")}" ${dataAttr} x="${pos.x}" y="${textY}" text-anchor="start" style="font-size:${fontSize}px">${multilineTspans(labelLines, pos.x, lineHeight)}</text>`;
    nodes += `</g>`;
  });
  return `<svg class="routing-scope-surface" viewBox="${routingSurfaceViewBox(layout)}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Scope routing surface">${edges}${nodes}</svg>`;
}

function syncRoutingSwitcher(): void {
  if (!routingSwitcherOpen || !map) {
    if (routingSwitcherEl) {
      routingSwitcherEl.hidden = true;
      routingSwitcherEl.innerHTML = "";
    }
    return;
  }
  const el = ensureRoutingSwitcherEl();
  const selectedNode = map.state.nodes[viewState.selectedNodeId];
  const selectedScope = selectedRoutingScopeTarget();
  const nodeLabel = selectedNode ? uiLabel(selectedNode) : viewState.selectedNodeId;
  const scopeLabel = selectedScope ? selectedScope.label : "No scope";
  const routeEnabled = Boolean(selectedNode && selectedScope && canDropUnderParent(selectedNode.id, selectedScope.id));

  el.hidden = false;
  el.innerHTML = `
    <section class="routing-switcher-panel">
      <div class="routing-switcher-head">
        <span>Scope route</span>
        <strong>${escapeHtml(nodeLabel)} -> ${escapeHtml(scopeLabel)}</strong>
      </div>
      ${renderRoutingScopeSurface(selectedNode?.id || null)}
      <div class="routing-switcher-foot">
        <span>${routeEnabled ? "Ready" : "Invalid target"}</span>
        <span>${routingScopeTargets.length} scopes</span>
      </div>
    </section>
  `;
  el.querySelectorAll<SVGGraphicsElement>(".routing-surface-scope[data-routing-scope-id]").forEach((scopeEl) => {
    scopeEl.addEventListener("click", () => {
      const scopeId = scopeEl.dataset.routingScopeId || "";
      const nextIndex = routingScopeTargets.findIndex((target) => target.id === scopeId);
      if (nextIndex >= 0) {
        setRoutingScopeIndex(nextIndex);
        routingSwitcherLane = "scope";
        syncRoutingSwitcher();
      }
    });
  });
}

function openRoutingSwitcher(lane: RoutingSwitcherLane): void {
  if (!map) {
    return;
  }
  routingScopeTargets = collectRoutingScopeTargets();
  const currentScopeIndex = routingScopeTargets.findIndex((target) => target.id === normalizedCurrentScopeId());
  setRoutingScopeIndex(currentScopeIndex >= 0 ? currentScopeIndex : 0);
  routingSwitcherLane = lane;
  routingSwitcherOpen = true;
  syncRoutingSwitcher();
  setStatus(lane === "scope" ? "Routing: active scope." : "Routing: active node.");
}

function closeRoutingSwitcher(): void {
  routingSwitcherOpen = false;
  syncRoutingSwitcher();
}

function setRoutingScopeIndex(index: number): void {
  if (routingScopeTargets.length === 0) {
    routingScopeIndex = 0;
    routingScopeTargetId = null;
    return;
  }
  routingScopeIndex = ((index % routingScopeTargets.length) + routingScopeTargets.length) % routingScopeTargets.length;
  routingScopeTargetId = routingScopeTargets[routingScopeIndex]?.id || null;
}

function selectedRoutingScopeTarget(): RoutingScopeTarget | undefined {
  return routingScopeTargets.find((target) => target.id === routingScopeTargetId) || routingScopeTargets[routingScopeIndex] || routingScopeTargets[0];
}

function moveRoutingScope(direction: -1 | 1): void {
  if (routingScopeTargets.length === 0) {
    return;
  }
  const currentIndex = routingScopeTargets.findIndex((target) => target.id === routingScopeTargetId);
  const baseIndex = currentIndex >= 0 ? currentIndex : routingScopeIndex;
  setRoutingScopeIndex(baseIndex + direction);
  routingSwitcherLane = "scope";
  syncRoutingSwitcher();
}

function moveRoutingScopeHorizontal(direction: "parent" | "child"): void {
  const current = selectedRoutingScopeTarget();
  if (!current) {
    return;
  }
  const nextScopeId = direction === "parent"
    ? current.parentId
    : routingScopeTargets.find((target) => target.parentId === current.id)?.id || null;
  if (!nextScopeId) {
    return;
  }
  const nextIndex = routingScopeTargets.findIndex((target) => target.id === nextScopeId);
  if (nextIndex < 0) {
    return;
  }
  setRoutingScopeIndex(nextIndex);
  routingSwitcherLane = "scope";
  syncRoutingSwitcher();
}

function moveRoutingNode(direction: -1 | 1): void {
  selectBreadth(direction);
  routingSwitcherLane = "node";
  syncRoutingSwitcher();
}

function routePanMoveRoutingScope(deltaX: number, deltaY: number): void {
  const threshold = 48;
  routingWheelCarryX += deltaX;
  routingWheelCarryY += deltaY;

  let moved = false;
  while (Math.abs(routingWheelCarryY) >= threshold) {
    moveRoutingScope(routingWheelCarryY > 0 ? -1 : 1);
    routingWheelCarryY += routingWheelCarryY > 0 ? -threshold : threshold;
    moved = true;
  }
  while (Math.abs(routingWheelCarryX) >= threshold) {
    moveRoutingScopeHorizontal(routingWheelCarryX > 0 ? "parent" : "child");
    routingWheelCarryX += routingWheelCarryX > 0 ? -threshold : threshold;
    moved = true;
  }

  if (moved) {
    setStatus("Routing pan: active scope.");
  }
}

function selectionTarget(direction: { x: number; y: number }, cone: number): string | null {
  if (!directSelection || (!direction.x && !direction.y)) return null;
  const id = viewState.selectedNodeId;
  const origin = directSelection.nodes.get(id);
  if (!origin) return firstDrawnTarget(map?.state.nodes[id]?.children ?? [], directSelection.nodes);
  return directionalTarget(origin, directSelection.candidates(id),
    direction, cone, VIEWER_TUNING.navigation.weight);
}

function moveSelection(direction: { x: number; y: number }, cone: number): boolean {
  const target = selectionTarget(direction, cone);
  if (!target) return false;
  selectNode(target);
  nudgeNodeIntoView(target, { animate: false });
  return true;
}

function previewSelection(id: string | null): void {
  if (navigationTarget === id) return;
  navigationTarget = id;
  scheduleSelectionRefresh();
}

function moveByGesture(x: number, y: number): void {
  const { step, gestureCone } = VIEWER_TUNING.navigation;
  const movement = advanceGesture({ x: routingWheelCarryX, y: routingWheelCarryY }, { x, y }, step);
  routingWheelCarryX = movement.carry.x;
  routingWheelCarryY = movement.carry.y;
  for (let i = 0; i < movement.steps; i++) {
    if (!moveSelection(movement.direction, gestureCone)) break;
  }
  previewSelection(selectionTarget(movement.carry, gestureCone));
}

document.addEventListener("pointermove", (event: PointerEvent) => {
  if (!routingPanKeyDown || !directSelection || event.pointerType !== "mouse" || event.buttons ||
      event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || viewerKeyboardMode() === "edit") return;
  moveByGesture(event.movementX, event.movementY);
});

function routePanMoveActiveNode(deltaX: number, deltaY: number): void {
  // The existing Tree gesture maps positive wheel deltas to left and up.
  if (directSelection) return moveByGesture(-deltaX, -deltaY);
  const threshold = VIEWER_TUNING.navigation.step;
  routingWheelCarryX += deltaX;
  routingWheelCarryY += deltaY;

  let moved = false;
  while (Math.abs(routingWheelCarryY) >= threshold) {
    selectBreadth(routingWheelCarryY > 0 ? -1 : 1);
    routingWheelCarryY += routingWheelCarryY > 0 ? -threshold : threshold;
    moved = true;
  }
  while (Math.abs(routingWheelCarryX) >= threshold) {
    if (routingWheelCarryX > 0) {
      selectParent();
    } else {
      selectChild();
    }
    routingWheelCarryX += routingWheelCarryX > 0 ? -threshold : threshold;
    moved = true;
  }

  if (moved) {
    setStatus("Routing pan: active node.");
  }
}

document.addEventListener("wheel", (event: WheelEvent) => {
  if (!routingScopeHoldDown || !routingSwitcherOpen || event.ctrlKey || event.metaKey) {
    return;
  }
  event.preventDefault();
  event.stopPropagation();
  cancelCameraMotion();
  const { deltaX, deltaY } = normalizedWheelDeltas(event);
  routePanMoveRoutingScope(deltaX, deltaY);
}, { capture: true, passive: false });

function applyRoutingSwitcherRoute(): boolean {
  if (!map || !routingSwitcherOpen) {
    return false;
  }
  const target = selectedRoutingScopeTarget();
  if (!target) {
    setStatus("No route target.", true);
    return false;
  }
  routingScopeTargets = collectRoutingScopeTargets();
  const nextIndex = routingScopeTargets.findIndex((scope) => scope.id === target.id);
  setRoutingScopeIndex(nextIndex >= 0 ? nextIndex : 0);
  routingScopeHoldDown = false;
  closeRoutingSwitcher();
  EnterScopeCommand(target.id);
  setStatus(`Entered scope: ${target.label}.`);
  return true;
}

function groupSelected(): void {
  if (!map) {
    return;
  }
  const roots = getSelectionRoots();
  const parentId = groupParent(map.state.nodes, roots);
  if (!parentId) {
    setStatus("Select multiple siblings to group.", true);
    return;
  }

  const parent = getNode(parentId);
  const insertIndex = parent.children.indexOf(roots[0]);
  if (insertIndex < 0) return;
  pushUndoSnapshot();
  const newGroupId = newId();
  const group = createNodeRecord(newGroupId, parent.id, "");
  map.state.nodes[newGroupId] = group;
  const selected = new Set(roots);
  parent.children = parent.children.filter(id => !selected.has(id));
  parent.children.splice(insertIndex, 0, newGroupId);
  group.children = roots;
  for (const id of roots) {
    const child = getNode(id);
    child.parentId = newGroupId;
    placeEdgeOnOpenScope(child);
    viewState.reparentSourceIds.delete(id);
  }

  setSingleSelection(newGroupId, false);
  touchDocument();
  startInlineEdit(newGroupId);
  setStatus(`Grouped ${roots.length} nodes.`);
}

function selectAllVisibleInScope(): void {
  if (!visibleOrder.length) {
    return;
  }
  const firstVisibleId = visibleOrder[0]!;
  viewState.selectedNodeId = firstVisibleId;
  viewState.selectedNodeIds = new Set(visibleOrder);
  viewState.selectionAnchorId = firstVisibleId;
  scheduleRender();
  setStatus(`Selected ${viewState.selectedNodeIds.size} node(s).`);
}

function subtreeSnapshotFromClipboard(node: ClipboardSnapshotNode): SubtreeSnapshot {
  const values = copiedNodeValues(node);
  return {
    id: node.id,
    ...values,
    targetNodeId: node.alias?.target || undefined,
    aliasLabel: node.alias?.label,
    access: node.alias?.access,
    targetSnapshotLabel: node.alias?.snapshotLabel,
    isBroken: node.alias ? node.alias.broken : undefined,
    children: node.children.map(subtreeSnapshotFromClipboard),
  };
}

function clipboardNodeFromSnapshot(snapshot: SubtreeSnapshot): ClipboardSnapshotNode {
  const values = copiedNodeValues(snapshot);
  return {
    id: snapshot.id,
    ...values,
    alias: values.nodeType === "alias" ? {
      target: snapshot.targetNodeId || "",
      label: snapshot.aliasLabel,
      access: snapshot.access === "write" ? "write" : "read",
      snapshotLabel: snapshot.targetSnapshotLabel,
      broken: Boolean(snapshot.isBroken),
    } : undefined,
    children: (snapshot.children || []).map(clipboardNodeFromSnapshot),
  };
}

function toSubtreeSnapshot(nodeId: string): SubtreeSnapshot {
  const canonical = canonicalMapState();
  const range = concretenessSubtree(canonical, map!.state, nodeId);
  const captured = captureClipboard([nodeId], range.nodes, [], canonical.nodes);
  const snapshot = captured.snapshots[0];
  if (!snapshot) {
    return { id: nodeId, text: "", details: "", note: "", attributes: {}, children: [] };
  }
  return subtreeSnapshotFromClipboard(snapshot);
}

function collectSnapshotNodeIds(snapshot: SubtreeSnapshot, ids: Set<string>): void {
  if (snapshot.id) {
    ids.add(snapshot.id);
  }
  (snapshot.children || []).forEach((child) => collectSnapshotNodeIds(child, ids));
}

function collectSubtreeNodeIds(nodeId: string, ids: Set<string>): void {
  if (ids.has(nodeId)) {
    return;
  }
  ids.add(nodeId);
  (getNode(nodeId).children || []).forEach((childId) => collectSubtreeNodeIds(childId, ids));
}

function collectInternalLinksForRoots(rootIds: string[]): GraphLink[] {
  if (!map) {
    return [];
  }
  const copiedNodeIds = new Set<string>();
  const source = canonicalMapState();
  rootIds.forEach(rootId => Object.keys(concretenessSubtree(source, map!.state, rootId).nodes).forEach(id => copiedNodeIds.add(id)));
  return closedRelationEdges(
    Object.values(source.links || {}).map((link) => normalizeGraphLink(link)),
    copiedNodeIds,
  );
}

/** A relation edge with its id, its ends and the values that copy carries, and nothing else. */
function copiedGraphLink(link: Pick<GraphLink, "id" | "sourceNodeId" | "targetNodeId">): GraphLink {
  return normalizeGraphLink({
    id: link.id,
    sourceNodeId: link.sourceNodeId,
    targetNodeId: link.targetNodeId,
    ...(copiedRelationEdgeValues(link) as Partial<GraphLink>),
  });
}

function materializePastedNode(parentId: string, node: PastedSnapshotNode): void {
  const parent = getNode(parentId);
  map!.state.nodes[node.id] = createNodeRecord(node.id, parentId, node.text ?? "");
  const created = map!.state.nodes[node.id]!;
  Object.assign(created, copiedNodeValues(node));
  if (created.nodeType === "alias" && node.alias) {
    created.targetNodeId = node.alias.target || undefined;
    created.aliasLabel = node.alias.label;
    created.access = node.alias.access || "read";
    created.targetSnapshotLabel = node.alias.snapshotLabel;
    created.isBroken = Boolean(node.alias.broken);
  }
  parent.children.push(node.id);
  node.children.forEach((child) => materializePastedNode(node.id, child));
}

function pasteCopiedPayload(targetParentId: string, snapshots: SubtreeSnapshot[], links: GraphLink[]): void {
  if (!map || snapshots.length === 0) {
    setStatus("Clipboard is empty.", true);
    return;
  }
  pushUndoSnapshot();
  map.state = canonicalMapState();
  concretenessView = null;
  const plan = planClipboardPaste(snapshots.map(clipboardNodeFromSnapshot), links || [], () => newId());
  const pastedRoots = plan.roots.map((root) => root.id);
  const firstPastedId = pastedRoots[0] ?? null;
  plan.roots.forEach((root) => materializePastedNode(targetParentId, root));
  plan.idMap.forEach((newId) => {
    const node = map!.state.nodes[newId];
    if (!isAliasNode(node) || !node.targetNodeId) return;
    if (!map!.state.nodes[node.targetNodeId] && !scopeView.isExternalTarget(node.targetNodeId)) {
      node.isBroken = true;
    }
  });
  let pastedLinks = 0;
  plan.links.forEach((link) => {
    if (findExistingGraphLink(link.sourceNodeId, link.targetNodeId)) return;
    if (!map!.state.links) map!.state.links = {};
    map!.state.links[link.id] = copiedGraphLink(link);
    pastedLinks += 1;
  });
  reconnectConcretenessCopies(map.state, plan.idMap, pastedRoots, targetParentId, viewState.concretenessLevel);
  prepareConcretenessView();
  if (firstPastedId) {
    setSingleSelection(firstPastedId, false);
  }
  touchDocument();
  setStatus(`Pasted ${snapshots.length} copied node(s)${pastedLinks ? ` and ${pastedLinks} link(s)` : ""}.`);
}

function buildStructuredClipboardPayload(snapshots: SubtreeSnapshot[], links: GraphLink[]): SubtreeClipboardPayload {
  const snapshotIds = new Set<string>();
  snapshots.forEach((snapshot) => collectSnapshotNodeIds(snapshot, snapshotIds));
  return {
    kind: "m3e.subtree.clipboard",
    version: 1,
    roots: snapshots,
    links: links.filter((link) => snapshotIds.has(link.sourceNodeId) && snapshotIds.has(link.targetNodeId)),
  };
}

function encodeStructuredClipboardPayload(payload: SubtreeClipboardPayload): string {
  return `${STRUCTURED_CLIPBOARD_PREFIX}${JSON.stringify(payload)}`;
}

function sanitizeSubtreeSnapshot(raw: unknown): SubtreeSnapshot | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const record = raw as Partial<SubtreeSnapshot>;
  const values = copiedNodeValues(record);
  return {
    id: String(record.id || newId()),
    ...values,
    targetNodeId: typeof record.targetNodeId === "string" && record.targetNodeId ? record.targetNodeId : undefined,
    aliasLabel: typeof record.aliasLabel === "string" && record.aliasLabel ? record.aliasLabel : undefined,
    access: values.nodeType === "alias" && record.access === "write" ? "write" : (values.nodeType === "alias" ? "read" : undefined),
    targetSnapshotLabel: typeof record.targetSnapshotLabel === "string" && record.targetSnapshotLabel ? record.targetSnapshotLabel : undefined,
    isBroken: values.nodeType === "alias" ? Boolean(record.isBroken) : undefined,
    children: Array.isArray(record.children)
      ? record.children.map((child) => sanitizeSubtreeSnapshot(child)).filter((child): child is SubtreeSnapshot => Boolean(child))
      : [],
  };
}

function parseStructuredClipboardPayload(text: string): SubtreeClipboardPayload | null {
  if (!text.startsWith(STRUCTURED_CLIPBOARD_PREFIX)) {
    return null;
  }
  try {
    const payload = JSON.parse(text.slice(STRUCTURED_CLIPBOARD_PREFIX.length)) as Partial<SubtreeClipboardPayload>;
    if (payload.kind !== "m3e.subtree.clipboard" || payload.version !== 1 || !Array.isArray(payload.roots)) {
      return null;
    }
    const roots = payload.roots
      .map((snapshot) => sanitizeSubtreeSnapshot(snapshot))
      .filter((snapshot): snapshot is SubtreeSnapshot => Boolean(snapshot));
    if (!roots.length) {
      return null;
    }
    const snapshotIds = new Set<string>();
    roots.forEach((snapshot) => collectSnapshotNodeIds(snapshot, snapshotIds));
    const links = Array.isArray(payload.links)
      ? payload.links
        .filter((link): link is GraphLink => Boolean(link && typeof link === "object"))
        .map((link) => copiedGraphLink(link))
        .filter((link) => snapshotIds.has(link.sourceNodeId) && snapshotIds.has(link.targetNodeId))
      : [];
    return { kind: "m3e.subtree.clipboard", version: 1, roots, links };
  } catch {
    return null;
  }
}

function normalizeClipboardSyncRecord(raw: unknown): ClipboardSyncRecord | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const record = raw as Partial<ClipboardSyncRecord>;
  if (
    record.type !== "M3E_CLIPBOARD_UPDATE" ||
    typeof record.fromTabId !== "string" ||
    typeof record.encoded !== "string" ||
    typeof record.writtenAt !== "number"
  ) {
    return null;
  }
  if (!record.encoded.startsWith(STRUCTURED_CLIPBOARD_PREFIX)) {
    return null;
  }
  if (Date.now() - record.writtenAt > STRUCTURED_CLIPBOARD_MAX_AGE_MS) {
    return null;
  }
  return {
    type: "M3E_CLIPBOARD_UPDATE",
    fromTabId: record.fromTabId,
    encoded: record.encoded,
    writtenAt: record.writtenAt,
  };
}

function applyStructuredClipboardPayload(payload: SubtreeClipboardPayload): void {
  viewState.clipboardState = {
    type: "copy",
    snapshots: payload.roots,
    links: payload.links,
  };
  scheduleRender();
}

function applyStructuredClipboardText(encoded: string): boolean {
  const payload = parseStructuredClipboardPayload(encoded);
  if (!payload) {
    return false;
  }
  applyStructuredClipboardPayload(payload);
  return true;
}

function writeStructuredClipboardFallback(encoded: string): boolean {
  const record: ClipboardSyncRecord = {
    type: "M3E_CLIPBOARD_UPDATE",
    fromTabId: TAB_ID,
    encoded,
    writtenAt: Date.now(),
  };
  let stored = false;
  try {
    window.localStorage.setItem(STRUCTURED_CLIPBOARD_STORAGE_KEY, JSON.stringify(record));
    stored = true;
  } catch {
    stored = false;
  }
  try {
    clipboardBc?.postMessage(record);
  } catch {
    // localStorage is the durable same-origin fallback; BroadcastChannel is best-effort.
  }
  return stored || Boolean(clipboardBc);
}

function readStructuredClipboardFallback(): SubtreeClipboardPayload | null {
  try {
    const record = normalizeClipboardSyncRecord(JSON.parse(window.localStorage.getItem(STRUCTURED_CLIPBOARD_STORAGE_KEY) || "null"));
    return record ? parseStructuredClipboardPayload(record.encoded) : null;
  } catch {
    return null;
  }
}

function initClipboardSync(): void {
  if (typeof BroadcastChannel !== "undefined") {
    try {
      clipboardBc = new BroadcastChannel("m3e-subtree-clipboard");
      clipboardBc.onmessage = (ev: MessageEvent<ClipboardSyncRecord>) => {
        const record = normalizeClipboardSyncRecord(ev.data);
        if (!record || record.fromTabId === TAB_ID) {
          return;
        }
        applyStructuredClipboardText(record.encoded);
      };
    } catch {
      clipboardBc = null;
    }
  }
  window.addEventListener("storage", (ev: StorageEvent) => {
    if (ev.key !== STRUCTURED_CLIPBOARD_STORAGE_KEY || !ev.newValue) {
      return;
    }
    try {
      const record = normalizeClipboardSyncRecord(JSON.parse(ev.newValue));
      if (!record || record.fromTabId === TAB_ID) {
        return;
      }
      applyStructuredClipboardText(record.encoded);
    } catch {
      // Ignore malformed same-origin clipboard fallback records.
    }
  });
  window.addEventListener("beforeunload", () => clipboardBc?.close());
}

async function copyTextViaLocalClipboardApi(text: string): Promise<boolean> {
  if (!text || typeof fetch !== "function" || !/^https?:$/.test(window.location.protocol)) {
    return false;
  }
  try {
    const res = await fetch(browserUrlPath("/api/system-clipboard/write"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });
    if (!res.ok) {
      return false;
    }
    const payload = (await res.json().catch(() => null)) as { ok?: unknown } | null;
    return payload?.ok === true;
  } catch {
    return false;
  }
}

async function copyTextViaBrowserClipboard(text: string): Promise<boolean> {
  if (!text || !navigator.clipboard || typeof navigator.clipboard.writeText !== "function") {
    return false;
  }
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

async function copyTextToSystemClipboard(text: string): Promise<boolean> {
  return (await copyTextViaLocalClipboardApi(text)) || (await copyTextViaBrowserClipboard(text));
}

async function readTextViaLocalClipboardApi(): Promise<string | null> {
  if (typeof fetch !== "function" || !/^https?:$/.test(window.location.protocol)) {
    return null;
  }
  try {
    const res = await fetch(browserUrlPath("/api/system-clipboard/read"), { method: "GET" });
    if (!res.ok) {
      return null;
    }
    const payload = (await res.json().catch(() => null)) as { ok?: unknown; text?: unknown } | null;
    return payload?.ok === true && typeof payload.text === "string" ? payload.text : null;
  } catch {
    return null;
  }
}

async function readTextViaBrowserClipboard(): Promise<string | null> {
  if (!navigator.clipboard || typeof navigator.clipboard.readText !== "function") {
    return null;
  }
  try {
    return await navigator.clipboard.readText();
  } catch {
    return null;
  }
}

async function readTextFromSystemClipboard(): Promise<string | null> {
  return (await readTextViaLocalClipboardApi()) || (await readTextViaBrowserClipboard());
}

async function copyNodePath(): Promise<void> {
  if (!map) return;
  await copyMapPathToClipboard(viewState.selectedNodeId);
}

async function copyScopeId(): Promise<void> {
  if (!map) return;
  const id = normalizedCurrentScopeId();
  if (await copyTextToSystemClipboard(id)) {
    setStatus(`Scope ID copied: ${id}`);
    return;
  }
  setStatus("Failed to copy scope ID to system clipboard.", true);
}

async function copySelected(): Promise<void> {
  const roots = getSelectionRoots();
  if (roots.length === 0) {
    return;
  }
  const snapshots = roots.map((rootId) => toSubtreeSnapshot(rootId));
  const links = collectInternalLinksForRoots(roots);
  const payload = buildStructuredClipboardPayload(snapshots, links);
  const encoded = encodeStructuredClipboardPayload(payload);
  viewState.clipboardState = {
    type: "copy",
    snapshots,
    links,
  };
  const copiedToM3eTabs = writeStructuredClipboardFallback(encoded);
  scheduleRender();
  const message = `Copied ${roots.length} node(s)${links.length ? ` and ${links.length} link(s)` : ""}`;
  if (await copyTextToSystemClipboard(encoded)) {
    setStatus(`${message}.`);
    return;
  }
  if (copiedToM3eTabs) {
    setStatus(`${message} for M3E tabs. System clipboard unavailable.`);
    return;
  }
  setStatus("Failed to copy nodes.", true);
}

function cutSelected(): void {
  const roots = getMovableSelectionRoots();
  if (roots.length === 0) {
    setStatus("Root node cannot be cut.", true);
    return;
  }
  viewState.clipboardState = {
    type: "cut",
    sourceIds: new Set(roots),
  };
  scheduleRender();
  setStatus(`Cut pending: ${roots.length} node(s).`);
}

async function pasteClipboard(): Promise<void> {
  if (!map) {
    return;
  }
  if (!viewState.clipboardState) {
    const clipboardText = await readTextFromSystemClipboard();
    const payload = (clipboardText ? parseStructuredClipboardPayload(clipboardText) : null) || readStructuredClipboardFallback();
    if (!payload) {
      setStatus("Clipboard is empty.", true);
      return;
    }
    const targetParentId = viewState.selectedNodeId;
    const targetParent = getNode(targetParentId);
    if (isAliasNode(targetParent)) {
      setStatus("Alias nodes cannot own children.", true);
      return;
    }
    pasteCopiedPayload(targetParentId, payload.roots, payload.links);
    return;
  }
  const targetParentId = viewState.selectedNodeId;
  const targetParent = getNode(targetParentId);
  if (isAliasNode(targetParent)) {
    setStatus("Alias nodes cannot own children.", true);
    return;
  }

  if (viewState.clipboardState.type === "copy") {
    const snapshots = viewState.clipboardState.snapshots;
    if (!snapshots.length) {
      setStatus("Clipboard is empty.", true);
      return;
    }
    pasteCopiedPayload(targetParentId, snapshots, viewState.clipboardState.links || []);
    return;
  }

  const cutRoots = getSelectionRoots(viewState.clipboardState.sourceIds)
    .filter((nodeId) => getNode(nodeId).parentId !== null);
  if (cutRoots.length === 0) {
    viewState.clipboardState = null;
    scheduleRender();
    setStatus("No cut nodes available.", true);
    return;
  }
  if (cutRoots.some((sourceId) => sourceId === targetParentId || isDescendant(targetParentId, sourceId))) {
    setStatus("Cannot paste cut nodes under their descendant.", true);
    return;
  }

  pushUndoSnapshot();
  cutRoots.forEach((sourceId) => {
    applyMoveByParentAndIndex(sourceId, targetParentId, getNode(targetParentId).children.length, true, {
      withUndo: false,
      withTouch: false,
      withStatus: false,
    });
  });
  setSingleSelection(cutRoots[0]!, false);
  viewState.clipboardState = null;
  touchDocument();
  setStatus(`Moved ${cutRoots.length} cut node(s).`);
}

function clearCutClipboard(): boolean {
  if (viewState.clipboardState?.type !== "cut") {
    return false;
  }
  viewState.clipboardState = null;
  scheduleRender();
  setStatus("Cut pending cleared.");
  return true;
}

function canReparent(sourceId: string | null | undefined, targetParentId: string | null | undefined): boolean {
  return canDropUnderParent(sourceId, targetParentId);
}

function applyMoveByParentAndIndex(
  sourceId: string,
  targetParentId: string,
  targetIndex: number,
  expandParent: boolean,
  options?: { withUndo?: boolean; withTouch?: boolean; withStatus?: boolean }
): boolean {
  const withUndo = options?.withUndo ?? true;
  const withTouch = options?.withTouch ?? true;
  const withStatus = options?.withStatus ?? true;
  if (!canDropUnderParent(sourceId, targetParentId)) {
    return false;
  }
  const sourceNode = getNode(sourceId);
  const oldParent = getNode(sourceNode.parentId!);
  const newParent = getNode(targetParentId);

  const oldIndex = oldParent.children.indexOf(sourceId);
  let normalizedIndex = Math.max(0, Math.min(targetIndex, newParent.children.length));
  if (oldParent.id === newParent.id && oldIndex >= 0) {
    if (oldIndex < normalizedIndex) {
      normalizedIndex -= 1;
    }
    if (normalizedIndex === oldIndex) {
      return false;
    }
  }

  if (withUndo) {
    pushUndoSnapshot();
  }
  oldParent.children = oldParent.children.filter((id) => id !== sourceId);
  const boundedIndex = Math.max(0, Math.min(normalizedIndex, newParent.children.length));
  newParent.children.splice(boundedIndex, 0, sourceId);
  if (expandParent) {
    viewState.collapsedIds.delete(targetParentId);
    newParent.collapsed = false;
  }
  sourceNode.parentId = targetParentId;
  placeEdgeOnOpenScope(sourceNode);
  viewState.reparentSourceIds.delete(sourceId);
  // Save bookkeeping uses the position already known by the write site.
  saveStateTracker?.markParentEdge(sourceId, boundedIndex);
  if (withTouch) {
    touchDocument(true, { nodes: [sourceId, targetParentId], edges: [sourceId] });
  }
  if (withStatus) {
    if (oldParent.id === newParent.id) {
      setStatus(`Reordered "${sourceNode.text}" in "${newParent.text}".`);
    } else {
      setStatus(`Moved "${sourceNode.text}" under "${newParent.text}".`);
    }
  }
  return true;
}

loadDefaultBtn?.addEventListener("click", async () => {
  try {
    await loadDefaultSample();
  } catch (err) {
    setStatus(`Default load failed (${(err as Error).message}). Use file picker.`, true);
  }
});


runAircraftVisualCheckBtn?.addEventListener("click", () => {
  runAircraftVisualCheck();
});

stopVisualCheckBtn?.addEventListener("click", () => {
  stopVisualCheck();
});

modeFlashBtn?.addEventListener("click", () => {
  setThinkingMode("flash");
  showV4Panel(true);
});

modeRapidBtn?.addEventListener("click", () => {
  setThinkingMode("rapid");
});

modeDeepBtn?.addEventListener("click", () => {
  setThinkingMode("deep");
});

viewTreeBtn?.addEventListener("click", () => {
  setSurfaceViewMode("tree");
});

viewLogicChartBtn?.addEventListener("click", () => {
  setSurfaceViewMode("logic-chart");
});

viewRadialBtn?.addEventListener("click", () => setSurfaceViewMode("radial"));

viewTimelineBtn?.addEventListener("click", () => {
  setSurfaceViewMode("timeline");
});

viewSystemBtn?.addEventListener("click", () => {
  setSurfaceViewMode("system");
});

viewScatterBtn?.addEventListener("click", () => {
  setSurfaceViewMode("scatter");
});

meetingCardButton?.addEventListener("click", () => {
  if (meetingCardButton.disabled || !map || !viewState.selectedNodeId || isReadOnlyLink()) return;
  const node = getNode(viewState.selectedNodeId);
  pushUndoSnapshot({ nodes: [node.id] }, ["nodeType", "attributes"]);
  const attrs = ensureNodeAttributes(node);
  if (node.nodeType === "meeting-card") {
    node.nodeType = "text";
    delete attrs[NODE_COMPONENT_ATTR];
  } else {
    node.nodeType = "meeting-card";
    attrs[NODE_COMPONENT_ATTR] = JSON.stringify(meetingCardSpec);
  }
  touchDocument(false, { nodes: [node.id] });
  focusBoard(board);
});

for (const type of nodeTypeButtons) type.button?.addEventListener("click", () => toggleNodeType(type));

componentTabularToggleBtn?.addEventListener("click", () => {
  toggleSelectedTabularComponent();
});

window.addEventListener("m3e:set-surface-layout", (event: Event) => {
  const detail = (event as CustomEvent<{
    mode?: SurfaceViewMode;
    space?: SurfaceSpace;
    direction?: SurfaceLayoutDirection;
    density?: unknown;
  }>).detail || {};
  if (detail.mode) {
    setSurfaceViewMode(detail.mode);
  }
  if (detail.space || detail.density) {
    setSurfaceSpace(sanitizeSurfaceSpace(detail.space ?? detail.density));
  }
  if (detail.direction) {
    setSurfaceLayoutDirection(sanitizeSurfaceLayoutDirection(detail.direction));
  }
});

window.addEventListener("m3e:set-layout-options", (event: Event) => {
  const detail = (event as CustomEvent<{
    direction?: SurfaceLayoutDirection;
    space?: SurfaceSpace;
    depthAlign?: SurfaceDepthAlign;
    edgeRoute?: SurfaceEdgeRoute;
    linkRoute?: SurfaceLinkRoute;
  }>).detail || {};
  if (detail.space) {
    setSurfaceSpace(sanitizeSurfaceSpace(detail.space));
  }
  setPublicLayoutOptions({
    direction: detail.direction,
    depthAlign: detail.depthAlign,
    edge: detail.edgeRoute ? { route: detail.edgeRoute } : undefined,
    link: detail.linkRoute ? { route: detail.linkRoute } : undefined,
  });
});

document.getElementById("scatter-force")?.addEventListener("click", () => setDisperseOptions({ placement: "force" }));
document.getElementById("scatter-circular")?.addEventListener("click", () => setDisperseOptions({ placement: "circular" }));
document.getElementById("scatter-neighbours")?.addEventListener("click", () =>
  setDisperseOptions({ neighbourEmphasis: !currentDisperseOptions().neighbourEmphasis }));
scatterNormalBtn?.addEventListener("click", () => setScatterToolMode("normal"));
scatterAddNodeBtn?.addEventListener("click", () => setScatterToolMode("add-node"));
scatterAddEdgeBtn?.addEventListener("click", () => setScatterToolMode("add-edge"));
scatterColorizeBtn?.addEventListener("click", () => setScatterToolMode("colorize"));
scatterDeleteBtn?.addEventListener("click", () => setScatterToolMode("delete"));
scatterAnimateBtn?.addEventListener("click", () => toggleScatterAnimation());
document.getElementById("scatter-collapse")?.addEventListener("click", () => {
  if (!isReadOnlyLink()) { commitDispersePositions(); toggleCollapse(); }
});
scatterReflowBtn?.addEventListener("click", () => {
  runScatterReflow(180);
  fitDocument();
});
scatterRepulsionInput?.addEventListener("input", () => {
  scatterRepulsion = Number(scatterRepulsionInput.value) || SCATTER_REPULSION_DEFAULT;
});
scatterRepulsionInput?.addEventListener("change", () => {
  scatterAnimationEnabled = true; syncScatterToolbarUi();
  disperseForce.parameters({ repulsion: Math.max(200, Math.min(20000, scatterRepulsion / 100)), length: scatterEdgeLength });
  startScatterAnimation();
});
scatterEdgeLengthInput?.addEventListener("input", () => {
  scatterEdgeLength = Number(scatterEdgeLengthInput.value) || SCATTER_EDGE_LENGTH_DEFAULT;
});
scatterEdgeLengthInput?.addEventListener("change", () => {
  scatterAnimationEnabled = true; syncScatterToolbarUi();
  disperseForce.parameters({ repulsion: Math.max(200, Math.min(20000, scatterRepulsion / 100)), length: scatterEdgeLength });
  startScatterAnimation();
});

penToolBtn?.addEventListener("click", () => {
  togglePenTool();
});

drawSelectBtn?.addEventListener("click", () => {
  setAnnotationTool("select");
  setStatus("Select tool.");
});

drawPenBtn?.addEventListener("click", () => {
  setAnnotationTool("pen");
  setStatus("Pen tool: draw on the map surface.");
});

drawHighlighterBtn?.addEventListener("click", () => {
  setAnnotationTool("highlighter");
  setStatus("Highlighter tool: drag to highlight.");
});

drawDateBtn?.addEventListener("click", () => {
  setAnnotationTool("date");
  setStatus("Date tool: click the map to place a date label.");
});

drawEraserBtn?.addEventListener("click", () => {
  setAnnotationTool("eraser");
  setStatus("Eraser tool: drag over annotations.");
});

penColorBtns.forEach((button) => {
  button.style.backgroundColor = safeAnnotationColor(button.dataset["penColor"], AUTHORED_COLORS.pen);
  button.addEventListener("click", () => {
    activePenStrokeColor = safeAnnotationColor(button.dataset["penColor"], AUTHORED_COLORS.pen);
    penColorBtns.forEach((candidate) => candidate.classList.toggle("is-active", candidate === button));
    if (annotationTool === "select") {
      setAnnotationTool("pen");
    }
  });
});

penWidthInput?.addEventListener("input", () => {
  const width = Number(penWidthInput.value);
  if (Number.isFinite(width) && width > 0) {
    activePenStrokeWidth = width;
  }
});

cameraFollowBtn?.addEventListener("click", () => {
  toggleCameraMove();
});
syncCameraMoveUi();

fileInput.addEventListener("change", (event: Event) => {
  const target = event.target as HTMLInputElement;
  const file = target.files && target.files[0];
  if (!file) {
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const text = String(reader.result || "");
      const isMm = file.name.toLowerCase().endsWith(".mm");
      const isMd = isMarkdownFilename(file.name);
      if (isMd) {
        if (!map) {
          loadPayload(createEmptyDoc());
        }
        const scopeRootId = currentLinearMemoScopeId();
        linearNotesByScope[scopeRootId] = markdownToLinearText(text);
        syncLinearNotesToDocState();
        scheduleAutosave();
        renderLinearPanel("load");
        setStatus(`Imported .md file to Linear Text: ${file.name}`);
        return;
      }
      const payload = isMm ? parseMmText(text) : JSON.parse(text);
      loadPayload(payload);
      if (isMm) {
        setStatus(`Imported .mm file: ${file.name}`);
      }
    } catch (err) {
      setStatus(`Import error: ${(err as Error).message}`, true);
    }
  };
  reader.readAsText(file, "utf-8");
});

linearMenuToggleBtn?.addEventListener("click", (event: MouseEvent) => {
  event.preventDefault();
  renderLinearPanel("load");
  linearMenuVisible = true;
  linearAdjustMenuOpen = !linearAdjustMenuOpen;
  syncLinearAdjustMenuUi();
});

linearFontDecBtn?.addEventListener("click", (event: MouseEvent) => {
  event.preventDefault();
  setLinearTextFontScale(linearTextFontScale - LINEAR_TEXT_FONT_SCALE_STEP);
});

linearFontIncBtn?.addEventListener("click", (event: MouseEvent) => {
  event.preventDefault();
  setLinearTextFontScale(linearTextFontScale + LINEAR_TEXT_FONT_SCALE_STEP);
});

linearFontResetBtn?.addEventListener("click", (event: MouseEvent) => {
  event.preventDefault();
  setLinearTextFontScale(1);
});

linearTextEl?.addEventListener("pointerdown", () => {
  if (document.activeElement === linearTextEl) renderLinearPanel("load");
  linearMenuVisible = true;
  syncLinearAdjustMenuUi();
});

linearTextEl?.addEventListener("focus", () => {
  renderLinearPanel("load");
  linearMenuVisible = true;
  syncLinearAdjustMenuUi();
});

linearTextEl?.addEventListener("input", () => {
  if (!map) {
    return;
  }
  const scopeRootId = currentLinearMemoScopeId();
  if (linearDisplayedScopeId !== scopeRootId) {
    renderLinearPanel("load");
    return;
  }
  linearNotesByScope[scopeRootId] = linearTextEl.value;
  syncLinearNotesToDocState();
  scheduleAutosave();
  const templateText = buildLinearFromScope().text;
  linearDirty = linearTextEl.value !== templateText;
  updateLinearSaveStatus();
  if (linearApplyBtn) linearApplyBtn.disabled = !linearDirty;
  if (linearResetBtn) linearResetBtn.disabled = false;
});

linearTextEl?.addEventListener("keydown", (event: KeyboardEvent) => {
  if (!map) {
    return;
  }
  if (isImeComposingEvent(event)) {
    return;
  }
  if (primaryModifier(event) && !event.altKey && !event.shiftKey && event.key === "Enter") {
    event.preventDefault();
    if (linearDisplayedScopeId !== currentLinearMemoScopeId()) {
      renderLinearPanel("load");
      return;
    }
    linearNotesByScope[currentLinearMemoScopeId()] = linearTextEl.value;
    syncLinearNotesToDocState();
    scheduleAutosave();
    setStatus("Saving locally...");
    return;
  }
});

linearPanelEl?.addEventListener("keydown", (event: KeyboardEvent) => {
  // Keep native button activation inside the panel, away from map shortcuts.
  if ((event.target as Element | null)?.closest("button") && (event.key === "Enter" || event.key === " ")) {
    event.stopPropagation();
  }
});

linearPanelEl?.addEventListener("pointerup", () => {
  captureManualLinearPanelWidth();
  syncLinearPanelPosition();
  scheduleAutosave();
});

linearResizeHandleEl?.addEventListener("pointerdown", (event: PointerEvent) => {
  if (event.button !== 0) {
    return;
  }
  event.preventDefault();
  event.stopPropagation();
  linearResizeState = {
    pointerId: event.pointerId,
    startClientX: event.clientX,
    startCanvasWidth: linearPanelCanvasWidth,
  };
  linearResizeHandleEl.setPointerCapture(event.pointerId);
});

linearResizeHandleEl?.addEventListener("pointermove", (event: PointerEvent) => {
  if (!linearResizeState || event.pointerId !== linearResizeState.pointerId) {
    return;
  }
  event.preventDefault();
  const dx = event.clientX - linearResizeState.startClientX;
  const zoom = Math.max(0.0001, viewState.zoom);
  const nextWidth = linearResizeState.startCanvasWidth + dx / zoom;
  linearPanelCanvasWidth = Math.max(LINEAR_PANEL_WIDTH_MIN, Math.min(LINEAR_PANEL_WIDTH_MAX, nextWidth));
  syncLinearPanelPosition();
});

function endLinearResize(event: PointerEvent): void {
  if (!linearResizeState || event.pointerId !== linearResizeState.pointerId) {
    return;
  }
  event.preventDefault();
  linearResizeHandleEl?.releasePointerCapture(event.pointerId);
  linearResizeState = null;
  syncLinearPanelPosition();
  if (map) {
    map.state.linearPanelWidth = linearPanelCanvasWidth;
    markSaveChanges({ $map: ["linearPanelWidth"] });
    scheduleAutosave();
  }
}

linearResizeHandleEl?.addEventListener("pointerup", endLinearResize);
linearResizeHandleEl?.addEventListener("pointercancel", endLinearResize);

linearApplyBtn?.addEventListener("click", () => {
  if (blockReadOnlyAction("Read-only link. Linear edits are disabled.")) {
    return;
  }
  if (!map || !linearDirty) {
    return;
  }
  applyLinearTextToScope();
});

linearResetBtn?.addEventListener("click", () => {
  renderLinearPanel("reset");
  scheduleAutosave();
  setStatus("Linear text reset to tree state.");
});

cloudPullBtn?.addEventListener("click", async () => {
  const pulled = await pullDocFromCloud(true);
  if (!pulled) {
    setStatus("Cloud map not found.", true);
  }
});

cloudPushBtn?.addEventListener("click", async () => {
  if (blockReadOnlyAction("Read-only link. Cloud push is disabled.")) {
    return;
  }
  await pushDocToCloud(true);
});

cloudUseLocalBtn?.addEventListener("click", async () => {
  if (blockReadOnlyAction("Read-only link. Force push is disabled.")) {
    return;
  }
  await pushDocToCloud(true, true);
});

cloudUseCloudBtn?.addEventListener("click", async () => {
  const pulled = await pullDocFromCloud(true);
  if (!pulled) {
    setStatus("Cloud map not found.", true);
  }
});

importFileBtn?.addEventListener("click", () => {
  if (blockReadOnlyAction("Read-only link. Import is disabled.")) {
    return;
  }
  fileInput.click();
});

importVaultBtn?.addEventListener("click", () => {
  if (blockReadOnlyAction("Read-only link. Import is disabled.")) {
    return;
  }
  void (async () => {
    try {
      const vaultPath = await promptVaultPath(vaultUiPrefs.vaultPath);
      if (!vaultPath) {
        return;
      }
      await runVaultImport(vaultPath);
    } catch (err) {
      setStatus(`Vault import failed (${(err as Error).message}).`, true);
    }
  })();
});

downloadBtn?.addEventListener("click", () => {
  if (!map) return;
  downloadJson();
});

downloadMmBtn?.addEventListener("click", () => {
  if (!map) return;
  downloadMm();
});

exportVaultBtn?.addEventListener("click", () => {
  void (async () => {
    try {
      const vaultPath = await promptVaultPath(vaultUiPrefs.vaultPath);
      if (!vaultPath) {
        return;
      }
      await runVaultExport(vaultPath);
    } catch (err) {
      setStatus(`Vault export failed (${(err as Error).message}).`, true);
    }
  })();
});

/* ── Hamburger & Export dropdown toggle ── */
hamburgerBtn?.addEventListener("click", (e) => {
  e.stopPropagation();
  closeToolbarMenus();
  toggleDropdown(hamburgerMenu, hamburgerBtn);
});

importBtn?.addEventListener("click", (e) => {
  e.stopPropagation();
  closeToolbarMenus();
  toggleDropdown(importMenu, importBtn);
});

exportBtn?.addEventListener("click", (e) => {
  e.stopPropagation();
  closeToolbarMenus();
  toggleDropdown(exportMenu, exportBtn);
});

integrateBtn?.addEventListener("click", (e) => {
  e.stopPropagation();
  closeToolbarMenus();
  toggleDropdown(integrateMenu, integrateBtn);
});

setVaultPathBtn?.addEventListener("click", () => {
  void promptVaultPath(vaultUiPrefs.vaultPath);
});

integrateVaultLiveBtn?.addEventListener("click", () => {
  if (blockReadOnlyAction("Read-only link. Live write is disabled.")) {
    return;
  }
  void (async () => {
    try {
      const vaultPath = await promptVaultPath(vaultUiPrefs.vaultPath);
      if (!vaultPath) {
        return;
      }
      await startVaultLiveIntegration(vaultPath);
    } catch (err) {
      setStatus(`Obsidian Live Mode failed (${(err as Error).message}).`, true);
    }
  })();
});

integrateStopBtn?.addEventListener("click", () => {
  void stopVaultLiveIntegration(true).catch((err) => {
    setStatus(`Failed to stop Obsidian Live Mode (${(err as Error).message}).`, true);
  });
});

v4PanelBtn?.addEventListener("click", () => {
  if (v4PanelVisible) {
    hideV4Panel();
    return;
  }
  showV4Panel();
});

v4PanelCloseBtn?.addEventListener("click", () => {
  hideV4Panel();
});

v4RefreshBtn?.addEventListener("click", () => {
  syncV4Panel(true);
});

v4AddStickyBtn?.addEventListener("click", () => {
  addV4DiscussionNode("sticky");
});

v4AddDecisionBtn?.addEventListener("click", () => {
  addV4DiscussionNode("decision");
});

v4CreateDraftBtn?.addEventListener("click", () => {
  void createV4MapifyDraft().catch((err) => {
    setStatus(`Mapify draft creation failed (${(err as Error).message}).`, true);
  });
});

v4ApplyDraftBtn?.addEventListener("click", () => {
  void applyLatestV4MapifyDraft().catch((err) => {
    setStatus(`Mapify draft apply failed (${(err as Error).message}).`, true);
  });
});

document.addEventListener("click", () => {
  closeToolbarMenus();
});

function performScatterNodeAction(nodeId: string, event: PointerEvent): boolean {
  if (!map || isReadOnlyLink()) return false;
    if (scatterToolMode === "normal" && viewState.collapsedIds.has(nodeId)) {
      const node = map.state.nodes[nodeId];
      if (node && (node.children || []).length > 0) {
        viewState.collapsedIds.delete(nodeId);
        node.collapsed = false;
        setSingleSelection(nodeId, false);
        runScatterReflow(60, { withUndo: false, withTouch: true });
        setStatus("Expanded scatter group.");
        focusBoard(board);
        return true;
      }
    }
    if (scatterToolMode === "delete") {
      setSingleSelection(nodeId, false);
      deleteSelected();
      focusBoard(board);
      return true;
    }
    if (scatterToolMode === "colorize") {
      setSingleSelection(nodeId, false);
      showColorPalette();
      focusBoard(board);
      return true;
    }
    if (scatterToolMode === "add-edge") {
      if (!viewState.linkSourceNodeId) {
        setSingleSelection(nodeId, false);
        markLinkSource();
      } else {
        const sourceId = viewState.linkSourceNodeId;
        setSingleSelection(nodeId, false);
        if (createGraphLinkBetween(sourceId, nodeId)) {
          viewState.linkSourceNodeId = "";
          endScatterLinkOnce();
          scheduleRender();
        }
      }
      focusBoard(board);
      return true;
    }
  if (circularPlacement()) {
    selectByPointerModifiers(nodeId, { toggle: event.ctrlKey || event.metaKey, range: event.shiftKey });
    focusBoard(board);
    return true;
  }
  return false;
}

/** WebGL hit testing feeds the same structural drag commands as SVG. */
webglCanvas?.addEventListener("pointerdown", (event: PointerEvent) => {
  if (!isWebGLRendererActive() || event.button !== 0 || !webglProjection || annotationTool !== "select") return;
  if (canvas.dataset.directPaint === "1") {
    const world = webglClientToWorld(event.clientX, event.clientY);
    if (world) {
      for (let index = directCollapseHits.length - 1; index >= 0; index -= 1) {
        const badge = directCollapseHits[index]!;
        if (world.x < badge.x || world.x > badge.x + badge.w || world.y < badge.y || world.y > badge.y + badge.h) continue;
        event.preventDefault();
        event.stopPropagation();
        setSingleSelection(badge.nodeId, false);
        if (viewState.collapsedIds.has(badge.nodeId)) {
          viewState.collapsedIds.delete(badge.nodeId);
          scheduleRender();
          setStatus("Expanded collapsed branch.");
        }
        focusBoard(board);
        return;
      }
    }
    if (beginPaintedPress(event, webglCanvas)) return;
  }
  const hit = webglProjection.hitTest(event.clientX, event.clientY);
  if (!hit) {
    if (currentSurfaceIsScatterMode() && scatterToolMode === "add-node" && !isReadOnlyLink()) {
      event.preventDefault(); event.stopPropagation(); addScatterNodeAt(event.clientX, event.clientY);
    }
    return;
  }
  event.preventDefault();
  event.stopPropagation();
  if (hit.kind === "node") {
    if (currentSurfaceIsScatterMode() && performScatterNodeAction(hit.nodeId, event)) return;
    if (!currentSurfaceIsScatterMode() && !isReadOnlyLink()) {
      beginStructureNodeDrag(hit.nodeId, event, webglCanvas);
      return;
    }
    const canStartScatterDrag = currentSurfaceIsScatterMode() && !circularPlacement() && scatterToolMode === "normal" && !isReadOnlyLink();
    if (canStartScatterDrag && webglLastSnapshot) {
      const wasSelected = viewState.selectedNodeIds.has(hit.nodeId);
      const sourceRootIds = wasSelected
        ? getMovableSelectionRoots(viewState.selectedNodeIds)
        : getMovableSelectionRoots(new Set([hit.nodeId]));
      const startWorld = webglClientToWorld(event.clientX, event.clientY);
      if (sourceRootIds.length > 0 && startWorld) {
        if (!wasSelected && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
          // Keep the current WebGL click-selection behavior without redrawing
          // SVG before we know whether this becomes a drag. Modifier
          // selection remains pending until pointerup, like the SVG path.
          setSingleSelection(hit.nodeId, false);
        }
        viewState.dragState = {
          mode: "scatter",
          pointerId: event.pointerId,
          sourceNodeId: hit.nodeId,
          sourceRootIds,
          proposal: null,
          startX: event.clientX,
          startY: event.clientY,
          startWorld,
          dragged: false,
          toggleKey: event.ctrlKey || event.metaKey,
          shiftKey: event.shiftKey,
          startViews: scatterDragStartViews(sourceRootIds),
        };
        webglDragBaseSnapshot = webglLastSnapshot;
        webglProjection.beginNodeDrag(sourceRootIds);
        webglCanvas.setPointerCapture(event.pointerId);
        syncWebGLInteraction();
        focusBoard(board);
        return;
      }
    }
    selectByPointerModifiers(hit.nodeId, { toggle: event.ctrlKey || event.metaKey, range: event.shiftKey });
    focusBoard(board);
    return;
  }
  // Link selection is read-only in Phase 1; it only mirrors existing UI state.
  selectGraphLink(hit.edgeId);
  syncWebGLInteraction();
  scheduleRender();
  focusBoard(board);
});

webglCanvas?.addEventListener("pointermove", (event: PointerEvent) => {
  if (!isWebGLRendererActive() || !webglProjection || viewState.panState || viewState.pinchState) return;
  if (viewState.dragState?.mode === "structure") {
    updateStructureNodeDrag(event);
    return;
  }
  if (viewState.dragState?.mode === "scatter" && viewState.dragState.pointerId === event.pointerId) {
    pendingWebGLDragEvent = event;
    webglDragFrame.invalidate();
    return;
  }
  if (webglHoverFrame !== null) cancelAnimationFrame(webglHoverFrame);
  webglHoverFrame = requestAnimationFrame(() => {
    webglHoverFrame = null;
    const hit = webglProjection?.hitTest(event.clientX, event.clientY);
    const next = hit?.kind === "node" ? hit.nodeId : null;
    if (next !== webglHoveredNodeId) {
      webglHoveredNodeId = next;
      syncWebGLInteraction();
    }
  });
});

webglCanvas?.addEventListener("pointerleave", () => {
  if (viewState.dragState) {
    return;
  }
  if (webglHoveredNodeId !== null) {
    webglHoveredNodeId = null;
    syncWebGLInteraction();
  }
});

let pendingWebGLDragEvent: PointerEvent | null = null;
const webglDragFrame = new FrameInvalidation(() => {
  const event = pendingWebGLDragEvent;
  pendingWebGLDragEvent = null;
  if (event) updateWebGLNodeDragPreview(event);
});

function finishWebGLNodeDrag(event: PointerEvent): void {
  const drag = viewState.dragState;
  if (drag?.mode === "scatter" && event.type === "pointercancel") { releaseDisperseDrag(event); return; }
  if (drag?.mode === "structure") {
    finishNodeDrag(event);
    return;
  }
  if (!drag || drag.mode !== "scatter" || event.pointerId !== drag.pointerId) {
    return;
  }
  webglDragFrame.clear();
  pendingWebGLDragEvent = null;
  updateWebGLNodeDragPreview(event);
  const dragged = drag.dragged;
  const startWorld = drag.startWorld;
  const endWorld = webglClientToWorld(event.clientX, event.clientY);
  viewState.dragState = null;
  webglDragBaseSnapshot = null;
  try {
    webglCanvas?.releasePointerCapture(event.pointerId);
  } catch {
    // The pointer may already have been released by the browser.
  }

  if (!dragged) {
    selectByPointerModifiers(drag.sourceNodeId, {
      toggle: drag.toggleKey,
      range: drag.shiftKey,
    });
    syncWebGLInteraction();
    focusBoard(board);
    return;
  }

  if (!startWorld || !endWorld) {
    syncWebGLInteraction();
    focusBoard(board);
    return;
  }
  disperseForce.endDrag(); commitDispersePositions(); startScatterAnimation();
  touchDocument();
  setStatus("Disperse position updated.");
  focusBoard(board);
}

webglCanvas?.addEventListener("pointerup", finishWebGLNodeDrag);
webglCanvas?.addEventListener("pointercancel", finishWebGLNodeDrag);

webglCanvas?.addEventListener("dblclick", (event: MouseEvent) => {
  if (!isWebGLRendererActive() || !webglProjection) {
    return;
  }
  if (canvas.dataset.directPaint === "1" && viewState.surfaceViewMode === "tree") {
    event.stopPropagation();
    openInlineEditAt(event);
    return;
  }
  const hit = webglProjection.hitTest(event.clientX, event.clientY);
  if (hit?.kind !== "node") {
    return;
  }
  event.preventDefault();
  event.stopPropagation();
  selectNode(hit.nodeId);
  startInlineEdit(hit.nodeId, { selectAll: false });
});

canvas.addEventListener("pointerover", (event: PointerEvent) => {
  if (event.pointerType && event.pointerType !== "mouse") return;
  const hovered = previewTargetAt(event);
  if (hovered?.kind === "edges") { if (samePreviewTarget(hovered, directHoverTarget)) return; directHoverTarget = hovered; scheduleEdgeDetailsOpen(hovered); return; }
  const nodeId = hovered?.nodeId;
  if (!nodeId) return;
  if (eventNodeId(event.relatedTarget) === nodeId) return;
  scheduleMarkdownHoverOpen(nodeId);
});

canvas.addEventListener("pointerout", (event: PointerEvent) => {
  if (event.pointerType && event.pointerType !== "mouse") return;
  if (canvas.dataset.directPaint === "1") {
    const related = event.relatedTarget instanceof Node ? event.relatedTarget : null;
    if (related && board.contains(related)) return;
    directHoverTarget = null;
    cancelMarkdownHoverOpen();
    if (markdownPreviewMode === "hover") scheduleMarkdownHoverClose();
    return;
  }
  const edge = (event.target as Element | null)?.closest?.("[data-link-id]");
  if (edge && !edge.contains(event.relatedTarget as Node | null)) { directHoverTarget = null; scheduleMarkdownHoverClose(); }
  const nodeId = eventNodeId(event.target);
  if (!nodeId || eventNodeId(event.relatedTarget) === nodeId) return;
  cancelMarkdownHoverOpen();
  if (markdownPreviewMode === "hover" && previewsNode(nodeId)) {
    scheduleMarkdownHoverClose();
  }
});

canvas.addEventListener("pointerdown", (event: PointerEvent) => {
  if (annotationTool !== "select") {
    return;
  }
  const targetEl = event.target as Element | null;
  const linkPortHandle = targetEl?.getAttribute("data-link-port-handle") as LinkEndpointKind | null;
  const handleLinkId = targetEl?.getAttribute("data-link-id") ?? null;
  if (map && handleLinkId && (linkPortHandle === "source" || linkPortHandle === "target") && event.button === 0) {
    event.preventDefault();
    event.stopPropagation();
    pushUndoSnapshot();
    selectedGraphLinkId = handleLinkId;
    linkPortDragState = {
      pointerId: event.pointerId,
      linkId: handleLinkId,
      endpoint: linkPortHandle,
      startX: event.clientX,
      startY: event.clientY,
      dragged: false,
    };
    canvas.setPointerCapture(event.pointerId);
    focusBoard(board);
    return;
  }
  const linkPortChoice = targetEl?.getAttribute("data-link-port-choice") as LinkEndpointKind | null;
  const linkPortSide = sanitizeLinkPort(targetEl?.getAttribute("data-link-port-side"));
  const choiceLinkId = targetEl?.getAttribute("data-link-id") ?? null;
  if (map && choiceLinkId && (linkPortChoice === "source" || linkPortChoice === "target") && linkPortSide && event.button === 0) {
    event.preventDefault();
    event.stopPropagation();
    setGraphLinkEndpointPort(choiceLinkId, linkPortChoice, linkPortSide);
    touchDocument();
    setStatus(`Link ${linkPortChoice} port: ${linkPortSide}.`);
    focusBoard(board);
    return;
  }
  if (event.button === 0 && beginPaintedPress(event, canvas)) return;
  const directHit = directPointerHit(event, targetEl);
  const linkId = targetEl?.getAttribute("data-link-id") ?? directHit?.linkId ?? null;
  if (map && currentSurfaceIsScatterMode() && linkId && event.button === 0) {
    event.preventDefault();
    event.stopPropagation();
    if (scatterToolMode === "delete") {
      deleteScatterEdge(linkId);
    } else if (map && currentSurfaceIsScatterMode() && scatterToolMode === "colorize") {
      colorizeScatterEdge(linkId);
    } else {
      selectGraphLink(linkId);
    }
    focusBoard(board);
    return;
  }
  if (map && linkId && event.button === 0) {
    event.preventDefault();
    event.stopPropagation();
    selectGraphLink(linkId);
    return;
  }
  const collapseNodeId = (event.target as Element | null)?.getAttribute("data-collapse-node-id") ?? directHit?.collapseId ?? null;
  if (collapseNodeId && event.button === 0) {
    event.preventDefault();
    setSingleSelection(collapseNodeId, false);
    if (viewState.collapsedIds.has(collapseNodeId)) {
      viewState.collapsedIds.delete(collapseNodeId);
      scheduleRender();
      setStatus("Expanded collapsed branch.");
    }
    focusBoard(board);
    return;
  }
  const nodeId = (event.target as Element | null)?.getAttribute("data-node-id") ??
    ((event.target as HTMLElement | null)?.dataset?.["nodeId"] ?? null) ?? directHit?.nodeId ?? null;
  if (map && currentSurfaceIsScatterMode() && !nodeId && event.button === 0) {
    if (scatterToolMode === "add-node") {
      event.preventDefault();
      addScatterNodeAt(event.clientX, event.clientY);
    }
    return;
  }
  if (!map || !nodeId || event.button !== 0) {
    return;
  }
  if ((event.target as Element).hasAttribute("data-lane-header")) {
    event.preventDefault();
    setSingleSelection(nodeId);
    pinMarkdownHoverPreviewForNode(nodeId);
    focusBoard(board);
    return;
  }
  if (currentSurfaceIsScatterMode()) {
    if (performScatterNodeAction(nodeId, event)) { event.preventDefault(); return; }
    const rootIds = viewState.selectedNodeIds.has(nodeId)
      ? getMovableSelectionRoots(viewState.selectedNodeIds)
      : getMovableSelectionRoots(new Set([nodeId]));
    viewState.dragState = {
      mode: "scatter",
      pointerId: event.pointerId,
      sourceNodeId: nodeId,
      sourceRootIds: rootIds,
      proposal: null,
      startX: event.clientX,
      startY: event.clientY,
      dragged: false,
      toggleKey: event.ctrlKey || event.metaKey,
      shiftKey: event.shiftKey,
      startViews: scatterDragStartViews(rootIds),
    };
    canvas.setPointerCapture(event.pointerId);
    event.stopPropagation();
    return;
  }

  if (isReadOnlyLink()) {
    event.preventDefault();
    setSingleSelection(nodeId, event.shiftKey);
    pinMarkdownHoverPreviewForNode(nodeId);
    focusBoard(board);
    scheduleRender();
    return;
  }
  beginStructureNodeDrag(nodeId, event, canvas);
});

function beginStructureNodeDrag(
  nodeId: string,
  event: PointerEvent,
  surface: Element,
  press: typeof paintedPress = null,
): void {
  event.stopPropagation();
  cancelCameraMotion();
  paintedPress = press;
  viewState.dragState = {
    mode: "structure",
    pointerId: event.pointerId,
    sourceNodeId: nodeId,
    sourceRootIds: viewState.selectedNodeIds.has(nodeId)
      ? getMovableSelectionRoots(viewState.selectedNodeIds)
      : getMovableSelectionRoots(new Set([nodeId])),
    proposal: null,
    startX: event.clientX,
    startY: event.clientY,
    dragged: false,
    toggleKey: event.ctrlKey || event.metaKey,
    shiftKey: event.shiftKey,
  };
  surface.setPointerCapture(event.pointerId);
  focusBoard(board);
}

/**
 * A press on something a painter put in a node's box. It acts when the pointer is released in place.
 * A field of a card lets a moving pointer drag the card; a box beside it, a row and a button do not.
 */
function beginPaintedPress(event: PointerEvent, surface: Element): boolean {
  const hit = paintedHitAt(event);
  if (!hit) return false;
  event.preventDefault();
  const owner = hit.kind === "part" ? hit.part.owner : hit.kind === "field" ? hit.owner : undefined;
  const nodeId = owner ?? paintedHitNodeId(hit)!;
  const still = Boolean(owner) || fieldsAreOpen(nodeId) || isReadOnlyLink();
  beginStructureNodeDrag(nodeId, event, surface, { hit, still, edited: fieldEditorInstance?.current() ?? null });
  return true;
}

function finishPaintedPress({ hit, edited }: NonNullable<typeof paintedPress>, keys: { toggle: boolean; range: boolean }): void {
  const act = hit.kind === "part" ? hit.part.act : hit;
  const owner = hit.kind === "part" ? hit.part.owner : hit.kind === "field" ? hit.owner : undefined;
  const nodeId = paintedHitNodeId(hit)!;
  if (owner && owner !== nodeId) selectRow(owner, nodeId, keys);
  // A switch of the list leaves the chosen row chosen, so that its new place can be seen.
  else if (!owner || currentRow()?.listId !== owner) selectByPointerModifiers(nodeId, keys);
  pinMarkdownHoverPreviewForNode(nodeId);
  focusBoard(board);
  // With a modifier key a press selects and does nothing else.
  if (keys.toggle || keys.range) return;
  if (act.kind === "toggle-fields") toggleFieldForm(nodeId, edited);
  else if (act.kind === "field") openNodeField(nodeId, act.key, owner);
  else if (act.kind === "reveal") revealNode(nodeId);
  else if (act.kind === "set") commitNodeField(nodeId, act.key, act.value);
  else if (act.kind === "view") showNodeView(nodeId, act.name, act.value);
}

document.addEventListener("pointerdown", (event: PointerEvent) => {
  const onBoard = event.target instanceof Node && board.contains(event.target);
  presses = [...presses.slice(-1), {
    at: event.timeStamp, x: event.clientX, y: event.clientY,
    painted: onBoard ? paintedHitAt(event) : null, nodeId: onBoard ? paintNodeId(event) : null,
  }];
}, { capture: true });

/**
 * The press that a double click is about. That is its first one, which can move things, by ending an edit for one.
 * When its first click only brought the window to the front, the page has seen no more than the second.
 */
function doubleClickedPress(): (typeof presses)[number] | undefined {
  const [first, second = first] = presses;
  return first && second && second.at - first.at < 1000 && Math.hypot(second.x - first.x, second.y - first.y) < 10 ? first : second;
}

function updateStructureNodeDrag(event: PointerEvent): void {
  const drag = viewState.dragState;
  if (!drag || drag.mode !== "structure" || drag.pointerId !== event.pointerId) return;
  if (!drag.dragged && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < VIEWER_TUNING.drag.reparentThreshold) return;
  drag.dragged = true;
  if (paintedPress?.still) return;
  drag.proposal = proposeDropForSources(drag.sourceRootIds, event.clientX, event.clientY);
  dragOverlayFrame.invalidate();
}

function releaseNodeDragCapture(pointerId: number): void {
  for (const surface of [canvas, webglCanvas]) {
    if (surface?.hasPointerCapture(pointerId)) surface.releasePointerCapture(pointerId);
  }
}

function cancelStructureNodeDrag(event?: PointerEvent): void {
  const drag = viewState.dragState;
  if (!drag || drag.mode !== "structure" || (event && drag.pointerId !== event.pointerId)) return;
  viewState.dragState = null;
  paintedPress = null;
  releaseNodeDragCapture(drag.pointerId);
  dragOverlayFrame.invalidate();
}

canvas.addEventListener("pointermove", (event: PointerEvent) => {
  if (linkPortDragState && event.pointerId === linkPortDragState.pointerId) {
    const dx = event.clientX - linkPortDragState.startX;
    const dy = event.clientY - linkPortDragState.startY;
    if (!linkPortDragState.dragged && Math.hypot(dx, dy) < VIEWER_TUNING.drag.reparentThreshold) {
      return;
    }
    linkPortDragState.dragged = true;
    setGraphLinkEndpointPortNearPointer(linkPortDragState.linkId, linkPortDragState.endpoint, event.clientX, event.clientY);
    return;
  }
  if (!viewState.dragState || event.pointerId !== viewState.dragState.pointerId) {
    return;
  }
  if (viewState.dragState.mode === "structure") {
    updateStructureNodeDrag(event);
    return;
  }
  const dx = event.clientX - viewState.dragState.startX;
  const dy = event.clientY - viewState.dragState.startY;
  const distance = Math.hypot(dx, dy);
  if (!viewState.dragState.dragged && distance < VIEWER_TUNING.drag.reparentThreshold) {
    return;
  }
  if (!viewState.dragState.dragged && viewState.dragState.mode === "scatter") {
    commitDispersePositions(); disperseForce.beginDrag(viewState.dragState.sourceNodeId, viewState.dragState.sourceRootIds);
    pushUndoSnapshot();
  }
  viewState.dragState.dragged = true;
  if (viewState.dragState.mode === "scatter") {
    const startViews = viewState.dragState.startViews || {};
    const canvasDx = dx / viewState.zoom;
    const canvasDy = dy / viewState.zoom;
    applyScatterDragDelta(viewState.dragState.sourceRootIds, startViews, { x: canvasDx, y: canvasDy });
    scheduleRender();
    return;
  }
});

function finishNodeDrag(event: PointerEvent): void {
  if (linkPortDragState && event.pointerId === linkPortDragState.pointerId) {
    const { linkId, endpoint, dragged } = linkPortDragState;
    if (!dragged) {
      setGraphLinkEndpointPortNearPointer(linkId, endpoint, event.clientX, event.clientY);
    }
    linkPortDragState = null;
    canvas.releasePointerCapture(event.pointerId);
    touchDocument();
    setStatus("Link port updated.");
    focusBoard(board);
    return;
  }
  if (!viewState.dragState || event.pointerId !== viewState.dragState.pointerId) {
    return;
  }
  if (viewState.dragState.mode === "structure") {
    if (event.type === "pointercancel") {
      cancelStructureNodeDrag(event);
      return;
    }
    // Resolve the release position too: the last pointermove may be coalesced
    // or missing. Never commit a stale preview from a previous target.
    updateStructureNodeDrag(event);
  }
  const { sourceNodeId, sourceRootIds, proposal, dragged, mode } = viewState.dragState;
  const { toggleKey, shiftKey } = viewState.dragState;
  const press = paintedPress;
  viewState.dragState = null;
  paintedPress = null;
  releaseNodeDragCapture(event.pointerId);
  dragOverlayFrame.invalidate();

  if (!dragged && press) {
    finishPaintedPress(press, { toggle: toggleKey, range: shiftKey });
    return;
  }
  if (!dragged) {
    selectByPointerModifiers(sourceNodeId, {
      toggle: toggleKey,
      range: shiftKey,
    });
    pinMarkdownHoverPreviewForNode(sourceNodeId);
    focusBoard(board);
    return;
  }
  if (press?.still) {
    focusBoard(board);
    return;
  }

  if (mode === "scatter") {
    disperseForce.endDrag(); commitDispersePositions(); startScatterAnimation();
    touchDocument();
    setStatus("Disperse position updated.");
    focusBoard(board);
    return;
  }

  if (proposal) {
    if (proposal.kind === "reparent" && sourceRootIds.length > 1) {
      pushUndoSnapshot();
      let movedCount = 0;
      sourceRootIds.forEach((sourceId) => {
        const applied = applyMoveByParentAndIndex(sourceId, proposal.parentId, getNode(proposal.parentId).children.length, false, {
          withUndo: false,
          withTouch: false,
          withStatus: false,
        });
        if (applied) {
          movedCount += 1;
        }
      });
      if (movedCount > 0) {
        setSingleSelection(proposal.parentId, false);
        touchDocument();
        setStatus(`Moved ${movedCount} node(s).`);
        focusBoard(board);
        return;
      }
    } else {
      const applied = proposal.kind === "reparent"
        ? applyMoveByParentAndIndex(sourceNodeId, proposal.parentId, getNode(proposal.parentId).children.length, false)
        : applyMoveByParentAndIndex(sourceNodeId, proposal.parentId, reorderInsertionIndex(
          getNode(proposal.parentId).children,
          getVisibleChildrenForDrop(proposal.parentId, sourceNodeId),
          proposal.index,
        ), false);
      if (applied) {
        setSingleSelection(sourceNodeId, false);
        scheduleRender();
        focusBoard(board);
        return;
      }
    }
  }

  setStatus("No valid drop target.", true);
  dragOverlayFrame.invalidate();
  focusBoard(board);
}

canvas.addEventListener("pointerup", finishNodeDrag);
canvas.addEventListener("pointercancel", finishNodeDrag);
canvas.addEventListener("lostpointercapture", cancelStructureNodeDrag);
webglCanvas?.addEventListener("lostpointercapture", cancelStructureNodeDrag);
/** A double click edits a text where it stands: that of a node, or that of a row in its list. */
function openInlineEditAt(event: MouseEvent): void {
  if (annotationTool !== "select") return;
  const { painted = null, nodeId = null } = doubleClickedPress() ?? {};
  if (!nodeId || !map?.state.nodes[nodeId]) return;
  if (!painted) {
    // The first press can also have left the scope of that node.
    if (!lastLayout?.pos[nodeId]) return;
    selectNode(nodeId);
    startInlineEdit(nodeId, { selectAll: false });
    return;
  }
  event.preventDefault();
  // Everything else that a painter put there acted on the first click.
  if (painted.kind !== "part" || painted.part.act.kind !== "select") return;
  selectRow(painted.part.owner, nodeId, { toggle: false, range: false });
  editRowTitle(painted.part.owner, nodeId);
}

/** The right-click hit: the paint hit first, then the WebGL picture. */
function contextMenuHit(event: MouseEvent): { nodeId?: string; linkId?: string } {
  const target = event.target instanceof Element ? event.target : null;
  const nodeId = paintNodeId(event);
  if (nodeId) return { nodeId };
  const linkId = target?.closest("[data-link-id]")?.getAttribute("data-link-id") ?? directPointerHit(event, target)?.linkId;
  if (linkId) return { linkId };
  const hit = isWebGLRendererActive() ? webglProjection?.hitTest(event.clientX, event.clientY) : null;
  if (hit?.kind === "node") return { nodeId: hit.nodeId };
  if (hit) return { linkId: hit.edgeId };
  return {};
}

// Editing operations live in the node's right-click menu, not in a permanent panel (Decision Pool 2026-12-28-001).
function openCanvasContextMenu(event: MouseEvent): void {
  if (!map || annotationTool !== "select") return;
  const { nodeId, linkId } = contextMenuHit(event);
  const { clientX: x, clientY: y } = event;
  if (nodeId && map.state.nodes[nodeId]) {
    const items = nodeContextMenuItems(nodeId);
    if (!items.length) return;
    event.preventDefault();
    if (!viewState.selectedNodeIds.has(nodeId) || viewState.selectedNodeIds.size < 2) setSingleSelection(nodeId);
    showContextMenu(x, y, items);
    return;
  }
  if (linkId && map.state.links?.[linkId]) {
    const ids = lineSelection.graphLinkIds(linkId);
    const items = (ids.length ? ids : [linkId]).flatMap(id => edgeContextMenuItems(id, ids.length > 1));
    if (!items.length) return;
    event.preventDefault();
    showContextMenu(x, y, items);
    return;
  }
  if (!currentSurfaceIsScatterMode() || isReadOnlyLink()) return;
  event.preventDefault();
  showContextMenu(x, y, [{ label: "ここにノードを追加", action: () => addScatterNodeAtAndEdit(x, y) }]);
}

function reifyEdgeInViewer(id: string): void {
  if (!map || isReadOnlyLink() || scopeView.blocks("エッジの実体化")) return;
  try {
    const plan = reifyEdge(map.state, id, { node: newId(), folder: newId() });
    if (!plan.link) { setStatus("このエッジは実体化済みです。"); return; }
    const ids = Object.keys(plan.nodes);
    const touches: SaveTouches = { nodes: ids, links: [id],
      scopes: ids.map(inferredScopeId),
      surfaces: ids.map(nodeId => inferredSurfaceId(nodeId, "tree")) };
    pushUndoSnapshot(touches);
    Object.assign(map.state.nodes, plan.nodes);
    map.state.links![id] = plan.link;
    const normalized = normalizeTouched(map.state, ids);
    if (normalized) Object.assign(touches, unionTouches([touches, normalized]));
    render();
    touchDocument(false, touches, true);
    setStatus(`エッジを実体化しました: ${map.state.nodes[plan.nodeId]!.text}`);
  } catch (error) { setStatus(error instanceof ReifyEdgeError ? ({ "missing-edge": "実体化するエッジがありません。", "duplicate-id": "新しいノードの識別子が重複しています。", "invalid-parent": "実体化ノードの親が無効です。", "missing-scope": "エッジが載る面を解決できません。" })[error.reason] : (error as Error).message, true); }
}
function revealReifiedNode(id: string): void {
  if (!map) return;
  if (!map.state.nodes[id] && scopeView.blocks("読み込んだ範囲の外の実体化ノードへの移動")) return;
  hideMarkdownPreview();
  revealNode(id);
}
function revealRelationEdge(id: string): void {
  const link = map?.state.links?.[id];
  if (!link || !map) return;
  const scope = relationEdgeScope(map.state, link);
  if (scope !== normalizedCurrentScopeId() && scopeView.blocks("読み込んだ範囲の外の元のエッジへの移動")) return;
  hideMarkdownPreview();
  if (scope !== normalizedCurrentScopeId()) EnterScopeCommand(scope);
  for (const endpoint of [link.sourceNodeId, link.targetNodeId]) {
    for (let cursor: string | null = endpoint; cursor && cursor !== scope;) {
      cursor = map.state.nodes[cursor]?.parentId ?? null;
      if (cursor) viewState.collapsedIds.delete(cursor);
    }
  }
  render();
  selectGraphLink(id);
  const center = lineSelection.graphLinkCenter(id);
  if (center) {
    const safe = activeSafeViewport();
    moveCameraTo({ cameraX: (safe.left + safe.right) / 2 - center.x * viewState.zoom,
      cameraY: (safe.top + safe.bottom) / 2 - center.y * viewState.zoom, zoom: viewState.zoom }, { animate: false });
  }
  focusBoard(board);
}
function edgeContextMenuItems(id: string, grouped = false): ContextMenuItem[] {
  const link = map?.state.links?.[id];
  if (!link) return [];
  const nodes = edgePreviewNodes(link);
  const reified = reifiedNodeId(link, nodes);
  const suffix = grouped ? `（${edgeDetailsTitle(link, nodes)}）` : "";
  const items: ContextMenuItem[] = reified
    ? [{ label: `実体化したノードへ${suffix}`, action: () => revealReifiedNode(reified) }]
    : isReadOnlyLink() ? [] : [{ label: `エッジを実体化${suffix}`, action: () => reifyEdgeInViewer(id) }];
  if (currentSurfaceIsScatterMode() && !isReadOnlyLink()) items.push(
    { label: "色を変える", action: () => colorizeScatterEdge(id) },
    { label: "削除", danger: true, action: () => deleteScatterEdge(id) });
  return items;
}

function addScatterNodeAtAndEdit(clientX: number, clientY: number): void {
  const before = viewState.selectedNodeId;
  addScatterNodeAt(clientX, clientY);
  if (viewState.selectedNodeId !== before) startInlineEdit(viewState.selectedNodeId, { nudgeIntoView: false });
}

async function openGraphReading(): Promise<void> {
  const [{openReading},{surfaceSvg}] = await Promise.all([import("./reading_dialog"), import("./reading_output")]);
  if (!map || !lastLayout) return;
  const state = map.state, scope = currentScopeRootId();
  const filter = viewerFilter.getSnapshot().result;
  const ids = lastLayout.order.filter(id => state.nodes[id] && (!filter.active || filter.nodes.has(id)));
  const current = readMap(JSON.stringify([WORKSPACE_ID,LOCAL_MAP_ID,scope]),state,lastLayout.pos,ids,
    edge => !filter.active || filter.links.has(edge.id), liveNetwork?.observation());
  const request = canvas.dataset.directPaint === "1" && directRequest ? { ...directRequest,
    nodes:directRequest.nodes.map(n => ({...n,visual:{...n.visual}})),
    edges:directRequest.edges.map(e => ({...e})), groups:directRequest.groups.map(g => ({...g})) } : null;
  const focus = ids.includes(viewState.selectedNodeId) ? viewState.selectedNodeId : ids[0] || "";
  const info = m3eRenderDiagnostics();
  const stats = webglProjection?.getDebugState();
  const frames = [...disperseFrameTimes].sort((a,b)=>a-b);
  const diagnostics = [info.webglActive ? "WebGL" : "SVG",info.directPaint ? "直接描画" : "SVG 経由",
    stats ? "タイル "+stats.tileCount+" 枚 · 表示文字列 "+stats.visibleTextCount+" 件 · テクスチャ転送 "+stats.textureUploads+" 回" : "",
    "描画命令 "+(directSnapshot?.paintScene?.commands.length ?? 0)+" 件",
    "倍率 "+viewState.zoom.toFixed(2), frames.length ? "配置フレーム中央値 "+frames[Math.floor(frames.length/2)].toFixed(1)+" ms" : "",
    "WebGPU API "+("gpu" in navigator ? "あり":"なし"), "WebAssembly "+(typeof WebAssembly!=="undefined" ? "あり":"なし")].filter(Boolean).join(" · ");
  openReading({ current,focus,selection:new Set(viewState.selectedNodeIds), theme:directTheme(),diagnostics,
    sameTitle: isReadOnlyLink() || liveNetwork || LOCAL_FS_VIEW_MODE || scopeView.active() ? undefined : async title => {
      const response = await fetch(browserUrlPath("/api/mcp/call"), {
        method:"POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({name:"m3e_cypher",arguments:sameTitleQuery(LOCAL_MAP_ID,title)})
      });
      if (!response.ok) throw new Error();
      const { rows, truncated } = await response.json();
      return "このマップに "+rows.length+" 件"+(truncated ? "以上" : "");
    },
    create: isReadOnlyLink() || liveNetwork || LOCAL_FS_VIEW_MODE ? undefined : async (view,file) => {
      const state=newGraphMap(view,file,()=>crypto.randomUUID());
      const response=await fetch(browserUrlPath("/api/maps/import-file"),{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({filename:"map.json",content:JSON.stringify(state)})});
      const result=await response.json();
      if (!response.ok || !result.id) throw new Error("新規マップを保存できません。");
      return buildViewerPath(detectBrowserBasePath(),{workspaceId:WORKSPACE_ID,mapId:result.id});
    },
    trail:scopePathIds(scope).map(id=>({name:state.nodes[id]?.text || "マップ",enter:()=>EnterScopeCommand(id)})),
    enter:id=>state.nodes[id] && isScopePortalNode(state.nodes[id]) ? ()=>EnterScopeCommand(id) : undefined,
    surface: request ? view => surfaceSvg(request,view) : undefined,
    reveal: id => { if (map?.state.nodes[id]) revealNode(id); },
    revealEdge: revealRelationEdge,
    apply: isReadOnlyLink() || liveNetwork || LOCAL_FS_VIEW_MODE ? undefined : (before,title) => {
      const node = map?.state.nodes[before.id];
      if (!node || !map || map.state !== state || currentScopeRootId() !== scope || isReadOnlyLink() ||
        isAliasNode(node) || node.text !== before.title || !isNodeInScope(node.id) || isScopePortalNode(node) ||
        node.nodeType !== "text" || title.trim() === "" || title.trim() !== title) return false;
      return applyNodeTextEdit(node.id,title);
    },
  });
}
window.addEventListener("m3e:reading",openGraphReading);

function alignDisperse(ids: string[], anchor: string, axis: "x" | "y"): void {
  if (!map || !currentSurfaceIsScatterMode() || rankFlow || circularPlacement() || isReadOnlyLink()) return;
  const positions = disperseForce.snapshot()?.nodes;
  const target = positions?.find(n => n.id === anchor);
  if (!target || !positions) return;
  // Force boxes include the label. The Viewer aligns the visible node centres.
  const width = (n: typeof target) => lastLayout?.pos[n.id]?.w ?? n.w;
  const centre = target.x - target.w / 2 + width(target) / 2;
  const selected = new Set(ids);
  stopScatterAnimation(true);
  const surface = disperseForceSurface;
  if (!surface) return;
  const touches = {surfaces:[surface.id]};
  pushUndoSnapshot(touches);
  const views = surface.nodeViews ??= {};
  for (const n of positions) {
    if (!selected.has(n.id)) continue;
    const view = views[n.id] ??= {};
    view.x = axis === "x" ? centre - width(n) / 2 : n.x - n.w / 2;
    view.y = axis==="y" ? target.y : n.y;
  }
  scatterAnimationEnabled=false;
  disperseForce.invalidate();
  viewState.selectedNodeIds = selected;
  render();
  touchDocument(false,touches,true);
}

function nodeContextMenuItems(nodeId: string): ContextMenuItem[] {
  const node = map?.state.nodes[nodeId];
  if (!node) return [];
  const items: ContextMenuItem[] = [];
  const selected = [...viewState.selectedNodeIds];
  if (!isReadOnlyLink() && currentSurfaceIsScatterMode() && !rankFlow && !circularPlacement() &&
      selected.length > 1 && selected.includes(nodeId)) {
    items.push({ label:"選択を横にそろえる", action:()=>alignDisperse(selected,nodeId,"y") },
      { label:"選択を縦にそろえる", action:()=>alignDisperse(selected,nodeId,"x") });
  }
  items.push({label:"関係と履歴", action:openGraphReading});
  // Naming a new node keeps the focus in its editor.
  const act = (action: () => void) => () => { setSingleSelection(nodeId, false); action(); if (!inlineEditor) focusBoard(board); };
  if (!isReadOnlyLink()) {
    const linkable = !isAliasNode(node);
    const sourceId = viewState.linkSourceNodeId;
    if (linkable && sourceId && sourceId !== nodeId && map?.state.nodes[sourceId]) {
      items.push({ label: "ここへ線を引く", action: act(() => { applyMarkedLink(); endScatterLinkOnce(); }) });
    }
    // The same as Tab: add the child and start naming it.
    if (linkable) items.push({ label: "子ノードを追加", action: act(() => createNodeByDirectionAndEdit("depth")) });
    if (linkable) items.push({ label: "ここから線を引く", action: act(() => startLinkFromMenu(nodeId)) });
    items.push({ label: "色を変える", action: act(showColorPalette) });
    if ((node.children || []).length > 0) {
      const label = viewState.collapsedIds.has(nodeId) ? "展開" : "折り畳み";
      items.push({ label, action: act(() => { if (currentSurfaceIsScatterMode()) commitDispersePositions(); toggleCollapse(); }) });
    }
    items.push({ label: "削除", danger: true, action: act(deleteSelected) });
  }
  const incoming = Object.values(map?.state.links ?? {}).filter(link => reifiedNodeId(link, map!.state.nodes) === nodeId);
  for (const link of incoming) items.push({ label: incoming.length === 1 ? "元のエッジへ" : `元のエッジへ（${edgeDetailsTitle({ ...link, extensions: [] }, map!.state.nodes)}）`, action: () => revealRelationEdge(link.id) });
  for (const edge of scopeView.reifyingEdges(nodeId)) items.push({ label: `元のエッジへ（${edge.title}）`, action: () => { scopeView.blocks("読み込んだ範囲の外の元のエッジへの移動"); } });
  if (isFolderNode(node)) items.push(...scopeLockMenuItems(nodeId));
  return items;
}

function endScatterLinkOnce(): void {
  if (!scatterLinkOnce) return;
  scatterLinkOnce = false;
  scatterToolMode = "normal";
  syncScatterToolbarUi();
}

/** Marks the source. In Disperse the next node click ends the edge and leaves edge mode. */
function startLinkFromMenu(nodeId: string): void {
  viewState.linkSourceNodeId = "";
  markLinkSource();
  if (viewState.linkSourceNodeId !== nodeId) return;
  if (currentSurfaceIsScatterMode()) {
    scatterToolMode = "add-edge";
    scatterLinkOnce = true;
    syncScatterToolbarUi();
    setStatus("線の行き先のノードを押してください。Esc で取り消し。");
  } else {
    setStatus("線の行き先のノードを右クリックし、「ここへ線を引く」を選んでください。");
  }
}

function eventIsOnSvgCanvas(event: Event): boolean {
  const target = event.target instanceof Element ? event.target : null;
  return Boolean(target && (target === canvas || canvas.contains(target)));
}

canvas.addEventListener("dblclick", (event: MouseEvent) => {
  openInlineEditAt(event);
});
board.addEventListener("dblclick", (event: MouseEvent) => {
  if (eventIsOnSvgCanvas(event)) return;
  const target = event.target instanceof Element ? event.target : null;
  if (target?.closest("button, input, textarea, select, a, [contenteditable=true], .linear-panel")) return;
  openInlineEditAt(event);
});

// Right-click menu on the canvas. The direct picture has no SVG node elements, so the id comes from the paint hit.
canvas.addEventListener("contextmenu", (event: MouseEvent) => {
  openCanvasContextMenu(event);
});
board.addEventListener("contextmenu", (event: MouseEvent) => {
  if (eventIsOnSvgCanvas(event)) return;
  const target = event.target instanceof Element ? event.target : null;
  if (target?.closest("button, input, textarea, select, a, [contenteditable=true], .linear-panel")) return;
  openCanvasContextMenu(event);
});

board.addEventListener("wheel", (event: WheelEvent) => {
  if ((event.target as HTMLElement | null)?.closest(".linear-panel")) {
    return;
  }
  if (!prepareViewportGesture(event.target)) {
    return;
  }
  event.preventDefault();
  cancelCameraMotion();
  // Normalize deltas to pixels so zoom/pan feel identical across browsers and
  // operating systems. deltaMode=0 (pixel) is left as-is — that is the Mac
  // trackpad baseline everything else is scaled to match.
  const { deltaX, deltaY } = normalizedWheelDeltas(event);
  if (routingSwitcherOpen && routingScopeHoldDown && !event.ctrlKey && !event.metaKey) {
    routePanMoveRoutingScope(deltaX, deltaY);
    return;
  }
  if (routingPanKeyDown && !event.ctrlKey && !event.metaKey) {
    routePanMoveActiveNode(deltaX, deltaY);
    return;
  }
  if (!event.ctrlKey && !event.metaKey) {
    resetFitCycle();
    viewState.cameraX -= deltaX * VIEWER_TUNING.pan.wheelFactor;
    viewState.cameraY -= deltaY * VIEWER_TUNING.pan.wheelFactor;
    scheduleApplyZoom({ syncDependents: false });
    scheduleViewportDependentSync();
    return;
  }
  const intensity = Math.min(
    VIEWER_TUNING.zoom.wheelIntensityCap,
    Math.abs(deltaY) / VIEWER_TUNING.zoom.wheelIntensityDivisor
  );
  const factor = Math.exp(-Math.sign(deltaY) * intensity);
  scheduleSetZoom((_pendingZoom ?? viewState.zoom) * factor, event.clientX, event.clientY, { syncDependents: false });
  scheduleViewportDependentSync();
}, { passive: false });

// --- Pointer-based pan & pinch-to-zoom ---
// Tracks all active touch pointers for multi-touch pinch detection.
const activePointers = new Map<number, { x: number; y: number }>();

function pointerDistance(a: { x: number; y: number }, b: { x: number; y: number }): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return Math.sqrt(dx * dx + dy * dy);
}

function startPinch(): void {
  const ids = Array.from(activePointers.keys());
  if (ids.length < 2) return;
  const a = activePointers.get(ids[0])!;
  const b = activePointers.get(ids[1])!;
  cancelCameraMotion();
  // A second touch takes ownership from a pending node drag. Never commit a
  // structural drop when the fingers are being used to navigate the Surface.
  if (viewState.dragState) {
    if (viewState.dragState.mode === "scatter" && viewState.dragState.dragged && !webglDragBaseSnapshot) {
      touchDocument(); // Preserve movement already completed before the pinch.
    }
    viewState.dragState = null;
    webglDragBaseSnapshot = null;
    scheduleRender();
  }
  // Cancel single-finger pan
  if (viewState.panState) {
    viewState.panState = null;
    board.classList.remove("panning");
  }
  viewState.pinchState = {
    pointerA: { id: ids[0], x: a.x, y: a.y },
    pointerB: { id: ids[1], x: b.x, y: b.y },
    initialDistance: Math.max(1, pointerDistance(a, b)),
    initialZoom: viewState.zoom,
    initialCameraX: viewState.cameraX,
    initialCameraY: viewState.cameraY,
    initialCenterX: (a.x + b.x) / 2,
    initialCenterY: (a.y + b.y) / 2,
  };
}

// Observe touches before SVG/WebGL node handlers can stop propagation. The
// first finger keeps normal selection/drag behavior; two fingers own the camera.
board.addEventListener("pointerdown", (event: PointerEvent) => {
  if (event.pointerType !== "touch" || event.button !== 0 || annotationTool !== "select") return;
  if ((event.target as Element | null)?.closest("button, input, textarea, select, [contenteditable=true], .linear-panel")) return;
  activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (activePointers.size < 2) return;
  event.preventDefault();
  event.stopPropagation();
  prepareViewportGesture(event.target);
  for (const id of activePointers.keys()) board.setPointerCapture(id);
  if (!viewState.pinchState) startPinch();
}, { capture: true });

/** The direct picture is on #paint-canvas. The SVG element is transformed away from that picture, so a click on the board must use the paint hit test. */
function handleDirectBoardPointer(event: PointerEvent): boolean {
  if (canvas.dataset.directPaint !== "1" || !directRequest || annotationTool !== "select" || event.button !== 0) return false;
  // The #canvas handler sees the press first and may already have acted (it adds a Disperse node,
  // for one); a second action here would add a second node.
  if (event.defaultPrevented) return false;
  const target = event.target as Element | null;
  // #paint-canvas does not receive hits. The cleared SVG still covers the picture, so a click on it uses the paint hit test.
  if (!target || (target !== board && target !== paintCanvas && target !== canvas)) return false;
  if (target.closest("button, input, textarea, select, a, [contenteditable=true], .linear-panel")) return false;
  if (beginPaintedPress(event, canvas)) return true;
  const hit = directPointerHit(event, target);
  if (hit?.linkId && map) {
    event.preventDefault();
    event.stopPropagation();
    if (currentSurfaceIsScatterMode() && scatterToolMode === "delete") deleteScatterEdge(hit.linkId);
    else if (currentSurfaceIsScatterMode() && scatterToolMode === "colorize") colorizeScatterEdge(hit.linkId);
    else selectGraphLink(hit.linkId);
    focusBoard(board);
    return true;
  }
  if (hit?.collapseId) {
    event.preventDefault();
    event.stopPropagation();
    setSingleSelection(hit.collapseId, false);
    if (viewState.collapsedIds.has(hit.collapseId)) {
      viewState.collapsedIds.delete(hit.collapseId);
      scheduleRender();
      setStatus("Expanded collapsed branch.");
    }
    focusBoard(board);
    return true;
  }
  const nodeId = hit?.nodeId ?? null;
  if (map && currentSurfaceIsScatterMode() && !nodeId && scatterToolMode === "add-node") {
    event.preventDefault();
    event.stopPropagation();
    addScatterNodeAt(event.clientX, event.clientY);
    return true;
  }
  if (!map || !nodeId) return false;
  if (currentSurfaceIsScatterMode()) {
    if (performScatterNodeAction(nodeId, event)) {
      event.preventDefault();
      event.stopPropagation();
      return true;
    }
    const rootIds = viewState.selectedNodeIds.has(nodeId)
      ? getMovableSelectionRoots(viewState.selectedNodeIds)
      : getMovableSelectionRoots(new Set([nodeId]));
    viewState.dragState = {
      mode: "scatter",
      pointerId: event.pointerId,
      sourceNodeId: nodeId,
      sourceRootIds: rootIds,
      proposal: null,
      startX: event.clientX,
      startY: event.clientY,
      dragged: false,
      toggleKey: event.ctrlKey || event.metaKey,
      shiftKey: event.shiftKey,
      startViews: scatterDragStartViews(rootIds),
    };
    canvas.setPointerCapture(event.pointerId);
    event.stopPropagation();
    return true;
  }
  if (isReadOnlyLink()) {
    event.preventDefault();
    event.stopPropagation();
    setSingleSelection(nodeId, event.shiftKey);
    pinMarkdownHoverPreviewForNode(nodeId);
    focusBoard(board);
    scheduleRender();
    return true;
  }
  beginStructureNodeDrag(nodeId, event, canvas);
  return true;
}

board.addEventListener("pointerdown", (event: PointerEvent) => {
  if (event.button !== 0) {
    return;
  }
  if ((event.target as HTMLElement | null)?.closest(".linear-panel")) {
    return;
  }
  if (isStrokeAnnotationTool(annotationTool)) {
    startPenStroke(event);
    return;
  }
  if (annotationTool === "date") {
    addDateAnnotationAt(event);
    return;
  }
  if (annotationTool === "eraser") {
    startEraserStroke(event);
    return;
  }
  cancelCameraMotion();

  if (handleDirectBoardPointer(event)) {
    return;
  }
  if (isNodePointerTarget(event.target)) {
    return;
  }
  if (!prepareViewportGesture(event.target)) {
    return;
  }
  // The edit can move the camera, so it ends before the pan notes where that is.
  fieldEditorInstance?.commit();

  viewState.panState = {
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    cameraX: viewState.cameraX,
    cameraY: viewState.cameraY,
  };
  board.classList.add("panning");
  board.setPointerCapture(event.pointerId);
});

board.addEventListener("pointerleave", () => {
  cancelMarkdownHoverOpen();
  scheduleMarkdownHoverClose();
  directHoverTarget = null;
  board.dispatchEvent(new CustomEvent("m3e:node-hover"));
});

board.addEventListener("pointermove", (event: PointerEvent) => {
  syncPaintHover(event);
  if (updatePenStroke(event)) {
    return;
  }
  if (updateEraserStroke(event)) {
    return;
  }

  // Update tracked pointer position
  if (event.pointerType === "touch" && activePointers.has(event.pointerId)) {
    activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  }

  // Pinch-zoom handling
  if (viewState.pinchState) {
    const { pointerA, pointerB } = viewState.pinchState;
    if (event.pointerId !== pointerA.id && event.pointerId !== pointerB.id) return;
    const a = activePointers.get(pointerA.id);
    const b = activePointers.get(pointerB.id);
    if (!a || !b) return;

    resetFitCycle();
    const pinch = viewState.pinchState;
    viewState.zoom = clampZoom(pinch.initialZoom * pointerDistance(a, b) / pinch.initialDistance);
    const scale = viewState.zoom / pinch.initialZoom;
    const rect = board.getBoundingClientRect();
    // Keep the world point under the initial midpoint under the moving midpoint.
    // Computing from the gesture start also avoids cumulative rounding drift.
    viewState.cameraX = (a.x + b.x) / 2 - rect.left
      - (pinch.initialCenterX - rect.left - pinch.initialCameraX) * scale;
    viewState.cameraY = (a.y + b.y) / 2 - rect.top
      - (pinch.initialCenterY - rect.top - pinch.initialCameraY) * scale;
    scheduleApplyZoom({ syncDependents: false });
    markViewportDependentSyncPending();
    const now = performance.now();
    if (now - _lastZoomStatusAt >= 120) {
      _lastZoomStatusAt = now;
      setStatus(`Zoom ${Math.round(viewState.zoom * 100)}%`);
    }
    return;
  }

  // Single-pointer pan
  if (!viewState.panState || event.pointerId !== viewState.panState.pointerId) {
    return;
  }
  cancelCameraMotion();
  resetFitCycle();
  viewState.cameraX = viewState.panState.cameraX + (event.clientX - viewState.panState.startX);
  viewState.cameraY = viewState.panState.cameraY + (event.clientY - viewState.panState.startY);
  scheduleApplyZoom({ syncDependents: false });
  markViewportDependentSyncPending();
});

function endPointer(event: PointerEvent): void {
  if (finishPenStroke(event)) {
    return;
  }
  if (finishEraserStroke(event)) {
    return;
  }

  // Clean up pinch state
  if (event.pointerType === "touch") {
    activePointers.delete(event.pointerId);
    const pinch = viewState.pinchState;
    if (pinch && (event.pointerId === pinch.pointerA.id || event.pointerId === pinch.pointerB.id)) {
      viewState.pinchState = null;
      setStatus(`Zoom ${Math.round(viewState.zoom * 100)}%`);
      try { board.releasePointerCapture(event.pointerId); } catch { /* already released */ }
      if (activePointers.size >= 2) {
        startPinch();
        return;
      }
      // If one finger remains, start a fresh pan from current position
      if (activePointers.size === 1) {
        const [remainingId, pos] = Array.from(activePointers.entries())[0];
        viewState.panState = {
          pointerId: remainingId,
          startX: pos.x,
          startY: pos.y,
          cameraX: viewState.cameraX,
          cameraY: viewState.cameraY,
        };
        board.classList.add("panning");
      } else {
        flushViewportDependentSync();
      }
      return;
    }
  }

  // Clean up pan state
  if (viewState.panState && event.pointerId === viewState.panState.pointerId) {
    viewState.panState = null;
    board.classList.remove("panning");
    flushViewportDependentSync();
  }

  try { board.releasePointerCapture(event.pointerId); } catch { /* already released */ }
}

board.addEventListener("pointerup", endPointer);
board.addEventListener("pointercancel", endPointer);

document.addEventListener("pointerdown", (event: PointerEvent) => {
  const target = event.target as HTMLElement | null;
  if (target?.closest(".linear-panel")) {
    return;
  }
  linearMenuVisible = false;
  linearAdjustMenuOpen = false;
  syncLinearAdjustMenuUi();
});

const imageInput = connectImageInput({
  board, node: id => map?.state.nodes[id], selected: () => viewState.selectedNodeId, scope: currentScopeRootId,
  nodeAt: event => paintNodeId(event) ?? directPointerHit(event, event.target as Element)?.collapseId ?? null,
  receiver: () => map?.state.nodes[viewState.selectedNodeId] ? viewState.selectedNodeId : currentScopeRootId(),
  writable: () => !isReadOnlyLink(), refuseReadOnly: () => blockReadOnlyAction(),
  markReceiver: id => { fileReceiverId = id; dragOverlayFrame.invalidate(); },
  add: addImageNodes, replace: replaceNodeImage,
  cutWaits: () => viewState.clipboardState?.type === "cut", pasteNodes: () => void pasteClipboard(), status: setStatus,
});

document.addEventListener("keydown", (event: KeyboardEvent) => {
  if (!map || event.defaultPrevented) {
    return;
  }
  if (isImeComposingEvent(event)) {
    return;
  }
  if (viewerKeyboardMode() === "edit") return;
  if (event.key === "Escape" && viewState.dragState?.mode === "structure") {
    event.preventDefault();
    cancelStructureNodeDrag();
    return;
  }
  // The other OS modifier and mixed Command+Control are not aliases.
  if ((event.ctrlKey || event.metaKey) && !primaryModifier(event)) return;

  if (templateCompletionState && event.key === "Escape") {
    event.preventDefault();
    hideTemplateCompletion();
    return;
  }

  if (entityListVisible && event.key === "Escape") {
    event.preventDefault();
    hideEntityListPanel();
    return;
  }

  if (conflictPanelVisible && event.key === "Escape") {
    event.preventDefault();
    hideConflictPanel();
    return;
  }

  if (homeScreenVisible && event.key === "Escape") {
    event.preventDefault();
    hideHomeScreen();
    return;
  }

  if (activeColorPalette && event.key === "Escape") {
    event.preventDefault();
    hideColorPalette();
    return;
  }

  if (linearAdjustMenuOpen && event.key === "Escape") {
    linearMenuVisible = false;
    linearAdjustMenuOpen = false;
    syncLinearAdjustMenuUi();
    event.preventDefault();
    return;
  }

  if (document.activeElement === linearTextEl) {
    return;
  }
  if (isTextEntryElement(event.target)) return;

  if (grabSession) {
    event.preventDefault();
    if (event.key === "Escape") finishGrab(false);
    else if (!event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey && event.key.startsWith("Arrow")) moveGrab(event.key);
    return;
  }

  if (lineSelection.key(event)) return;

  if (markdownPreviewMode && event.key === "Escape") {
    event.preventDefault();
    hideMarkdownPreview();
    focusBoard(board);
    return;
  }

  if (isReadOnlyLink() && !isReadOnlyAllowedKey(event)) {
    event.preventDefault();
    setStatus("Read-only link. Use the editor link to change this map.", true);
    return;
  }

  if (routingSwitcherOpen) {
    if (event.key === "Escape") {
      event.preventDefault();
      closeRoutingSwitcher();
      setStatus("Routing closed.");
      return;
    }
    if (event.key === "Tab") {
      event.preventDefault();
      routingSwitcherLane = "scope";
      syncRoutingSwitcher();
      setStatus("Routing: active scope.");
      return;
    }
    if (!event.ctrlKey && !event.metaKey && !event.altKey && event.key === "Enter") {
      event.preventDefault();
      applyRoutingSwitcherRoute();
      return;
    }
    if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
      event.preventDefault();
      if (routingSwitcherLane === "scope") {
        if (event.key === "ArrowLeft") {
          moveRoutingScopeHorizontal("parent");
        } else {
          moveRoutingScope(-1);
        }
      } else {
        moveRoutingNode(-1);
      }
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowRight") {
      event.preventDefault();
      if (routingSwitcherLane === "scope") {
        if (event.key === "ArrowRight") {
          moveRoutingScopeHorizontal("child");
        } else {
          moveRoutingScope(1);
        }
      } else {
        moveRoutingNode(1);
      }
      return;
    }
  }

  if (!event.ctrlKey && !event.metaKey && !event.altKey && event.shiftKey && event.key.toLowerCase() === "r") {
    event.preventDefault();
    if (!event.repeat) {
      routingScopeHoldDown = true;
      routingWheelCarryX = 0;
      routingWheelCarryY = 0;
      openRoutingSwitcher("scope");
    }
    return;
  }

  if (!event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "r" && !viewState.reviewMode) {
    event.preventDefault();
    if (!event.repeat) {
      routingPanKeyDown = true;
      routingWheelCarryX = 0;
      routingWheelCarryY = 0;
      setStatus("Routing pan: active node.");
    }
    return;
  }

  if (
    !event.ctrlKey &&
    !event.metaKey &&
    !event.altKey &&
    !event.shiftKey &&
    !event.repeat &&
    event.key.toLowerCase() === "t" &&
    !isTextEntryElement(event.target)
  ) {
    event.preventDefault();
    showTemplateCompletion();
    return;
  }

  const row = currentRow();
  if (row && !event.ctrlKey && !event.metaKey && !event.altKey) {
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      moveRow(row, event.key === "ArrowUp" ? -1 : 1, event.shiftKey);
      return;
    }
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      selectNode(row.listId);
      return;
    }
    if (event.key === "ArrowRight") {
      event.preventDefault();
      revealNode(row.nodeId);
      return;
    }
    if (event.key === "Enter" || event.key === "F2") {
      event.preventDefault();
      editRowTitle(row.listId, row.nodeId);
      return;
    }
    // These change what stands beside the node in the tree, so go there first.
    if (event.key === "Tab" || (!event.shiftKey && ["b", "e", "m"].includes(event.key.toLowerCase()))) revealNode(row.nodeId);
  }

  if (
    !event.ctrlKey &&
    !event.metaKey &&
    !event.altKey &&
    !event.shiftKey &&
    !event.repeat &&
    event.key.toLowerCase() === "b" &&
    viewState.surfaceViewMode === "tree" &&
    viewState.selectedNodeId &&
    map.state.nodes[viewState.selectedNodeId]
  ) {
    const selected = map.state.nodes[viewState.selectedNodeId]!;
    const painter = resolvePainter({
      extensions: selected.extensions,
      nodeType: selected.nodeType || "text",
      isRoot: selected.id === currentScopeRootId(),
      surface: "tree",
    });
    if (painter.fields) {
      event.preventDefault();
      toggleFieldForm(selected.id);
      return;
    }
  }

  if (!event.ctrlKey && !event.metaKey && !event.altKey && event.shiftKey && event.key.toLowerCase() === "p") {
    event.preventDefault();
    togglePenTool();
    return;
  }

  if (!event.ctrlKey && !event.metaKey && !event.altKey && event.shiftKey && event.key.toLowerCase() === "h") {
    event.preventDefault();
    setAnnotationTool(annotationTool === "highlighter" ? "select" : "highlighter");
    setStatus(annotationTool === "highlighter" ? "Highlighter tool: drag to highlight." : "Drawing tool off.");
    return;
  }

  if (!event.ctrlKey && !event.metaKey && !event.altKey && event.shiftKey && event.key.toLowerCase() === "d") {
    event.preventDefault();
    setAnnotationTool(annotationTool === "date" ? "select" : "date");
    setStatus(annotationTool === "date" ? "Date tool: click the map to place a date label." : "Drawing tool off.");
    return;
  }

  if (!event.ctrlKey && !event.metaKey && !event.altKey && event.shiftKey && event.key.toLowerCase() === "e") {
    event.preventDefault();
    setAnnotationTool(annotationTool === "eraser" ? "select" : "eraser");
    setStatus(annotationTool === "eraser" ? "Eraser tool: drag over annotations." : "Drawing tool off.");
    return;
  }

  if (annotationTool !== "select" && event.key === "Escape") {
    event.preventDefault();
    if (penDraft) {
      cancelPenStroke(true);
    } else {
      setAnnotationTool("select");
      setStatus("Drawing tool off.");
    }
    return;
  }

  if (currentSurfaceIsScatterMode() && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) {
    const key = event.key.toLowerCase();
    if (key === "escape") {
      event.preventDefault();
      setScatterToolMode("normal");
      return;
    }
    if (key === "a") {
      event.preventDefault();
      toggleScatterAnimation();
      return;
    }
    if (key === "v") {
      event.preventDefault();
      setScatterToolMode("add-node");
      return;
    }
    if (key === "e") {
      event.preventDefault();
      setScatterToolMode("add-edge");
      return;
    }
    if (key === "c") {
      event.preventDefault();
      setScatterToolMode("colorize");
      return;
    }
    if (key === "d") {
      event.preventDefault();
      setScatterToolMode("delete");
      return;
    }
  }

  // ── Review Mode keybindings ──
  if (viewState.reviewMode) {
    if (event.key === "Escape") {
      event.preventDefault();
      viewState.reviewMode = false;
      setStatus("Review mode off.");
      render();
      return;
    }
    if (!event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) {
      if (event.key === "a") {
        event.preventDefault();
        reviewAccept();
        return;
      }
      if (event.key === "x") {
        event.preventDefault();
        reviewReject();
        return;
      }
      if (event.key === "e") {
        event.preventDefault();
        reviewExplain();
        return;
      }
    }
    // Arrow keys fall through to normal navigation
  }
  if (primaryModifier(event) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "z") {
    event.preventDefault();
    undoLastChange();
    return;
  }

  if (primaryModifier(event) && !event.altKey && event.shiftKey && event.key.toLowerCase() === "z") {
    event.preventDefault();
    redoLastChange();
    return;
  }

  if (KEYBOARD_PLATFORM !== "mac" && primaryModifier(event) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "y") {
    event.preventDefault();
    redoLastChange();
    return;
  }

  if (primaryModifier(event) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === "a") {
    event.preventDefault();
    selectAllVisibleInScope();
    return;
  }

  if (primaryModifier(event) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === "c") {
    event.preventDefault();
    void copySelected();
    return;
  }

  if (primaryModifier(event) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === "x") {
    event.preventDefault();
    cutSelected();
    return;
  }

  if (primaryModifier(event) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === "v") {
    imageInput.armPaste(); // The paste event that follows brings images, or else calls pasteClipboard().
    return;
  }

  if (primaryModifier(event) && !event.shiftKey && !event.altKey && event.key === "Enter") {
    event.preventDefault();
    // Equivalent to Esc -> DownArrow -> Enter in normal mode.
    clearCutClipboard();
    selectBreadth(1);
    startInlineEdit(viewState.selectedNodeId, { selectAll: false });
    return;
  }

  if (event.key === "Escape" && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) {
    if (clearCutClipboard()) {
      event.preventDefault();
    }
    return;
  }

  if (event.key === "Tab" && !event.ctrlKey && !event.metaKey && !event.altKey) {
    event.preventDefault();
    createNodeByDirectionAndEdit("depth");
    return;
  }

  if (event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && event.key === "Enter") {
    if (isTextEntryElement(event.target)) {
      return;
    }
    const selected = getNode(viewState.selectedNodeId);
    if (
      !inlineEditor &&
      !inlineEdgeLabelEditor &&
      selected?.parentId &&
      lastLayout &&
      incomingTreeEdgeLabelLayout(selected.id)
    ) {
      event.preventDefault();
      startIncomingEdgeLabelEdit(selected.id);
      return;
    }
    event.preventDefault();
    EnterScopeCommand();
    return;
  }

  if (event.key === "Enter" && !event.ctrlKey && !event.metaKey && !event.altKey) {
    event.preventDefault();
    startInlineEdit(viewState.selectedNodeId, { selectAll: event.shiftKey });
    return;
  }

  if (event.key === "F2" && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) {
    event.preventDefault();
    startInlineEdit(viewState.selectedNodeId, { selectAll: true });
    return;
  }

  if (!event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) {
    if (event.key === "1") {
      event.preventDefault();
      setThinkingMode("flash");
      showV4Panel(true);
      return;
    }
    if (event.key === "2") {
      event.preventDefault();
      setThinkingMode("rapid");
      return;
    }
    if (event.key === "3") {
      event.preventDefault();
      setThinkingMode("deep");
      return;
    }
  }

  if (primaryModifier(event) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === "s") {
    event.preventDefault();
    downloadJson();
    return;
  }

  if (isCopyNodePathShortcut(event)) {
    event.preventDefault();
    void copyNodePath();
    return;
  }

  if (isCopyScopeIdShortcut(event)) {
    event.preventDefault();
    void copyScopeId();
    return;
  }

  if (primaryModifier(event) && event.shiftKey && !event.altKey && event.key.toLowerCase() === "t") {
    event.preventDefault();
    void generateRelatedTopicsForSelectedNode();
    return;
  }

  if (primaryModifier(event) && event.shiftKey && !event.altKey && event.key.toLowerCase() === "d") {
    event.preventDefault();
    showScopeDashboard();
    return;
  }

  if (primaryModifier(event) && !event.shiftKey && !event.altKey && event.key === "0") {
    event.preventDefault();
    fitDocument();
    return;
  }

  if (viewState.selectedLinkId && !event.ctrlKey && !event.metaKey && !event.altKey) {
    if (event.key === "[") {
      event.preventDefault();
      cycleSelectedGraphLinkPort("source");
      return;
    }
    if (event.key === "]") {
      event.preventDefault();
      cycleSelectedGraphLinkPort("target");
      return;
    }
  }

  if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey && event.key === "]") {
    event.preventDefault();
    EnterScopeCommand(viewState.selectedNodeId);
    focusBoard(board);
    return;
  }

  if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey && event.key === "[") {
    event.preventDefault();
    ExitScopeCommand();
    focusBoard(board);
    return;
  }

  if ((event.key === "Delete" || event.key === "Backspace") && !event.ctrlKey && !event.metaKey && !event.altKey) {
        // In a list a held key takes one row, and the key that took the last one does not go on to the list.
        if (rowCursor && (event.repeat || ranOutOfRows())) {
          event.preventDefault();
          if (!event.repeat) setStatus("この一覧に、消す行はもうありません。一覧の node を消すときは、押して選び直してください。", true);
          return;
        }
        if (
          event.key === "Backspace" &&
          !inlineEditor &&
          viewState.scopeHistory.length > 0 &&
          viewState.selectedNodeId === normalizedCurrentScopeId()
        ) {
          event.preventDefault();
          ExitScopeCommand();
          return;
        }
    event.preventDefault();
    deleteSelected();
    return;
  }

  if (!event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey && event.key === "-") {
    event.preventDefault();
    setZoom(viewState.zoom / VIEWER_TUNING.zoom.buttonFactor);
    return;
  }

  if (!event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey && (event.key === "=" || event.key === "+")) {
    event.preventDefault();
    setZoom(viewState.zoom * VIEWER_TUNING.zoom.buttonFactor);
    return;
  }

  if (!event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey && event.key === "0") {
    event.preventDefault();
    setZoom(1);
    return;
  }

  if (isAltLetter(event, "e")) {
    event.preventDefault();
    toggleEntityListPanel();
    return;
  }

  if (isAltLetter(event, "d")) {
    event.preventDefault();
    toggleMarkdownPreviewForSelectedNode();
    return;
  }

  if (primaryModifier(event) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "o") {
    event.preventDefault();
    openSelectedHyperlinkNode();
    return;
  }

  if (isAltLetter(event, "h")) {
    event.preventDefault();
    window.location.href = buildHomeHref();
    return;
  }

  if (isAltLetter(event, "s")) {
    event.preventDefault();
    toggleHomeScreen();
    return;
  }

  if (event.altKey && !event.ctrlKey && !event.metaKey && (event.code === "KeyV" || event.key.toLowerCase() === "v")) {
    event.preventDefault();
    cycleFit(event.shiftKey);
    return;
  }

  if (isAltLetter(event, "j")) {
    event.preventDefault();
    jumpToAliasTarget();
    return;
  }

  if (isAltLetter(event, "l")) {
    event.preventDefault();
    startIncomingEdgeLabelEdit();
    return;
  }

  if (isAltLetter(event, "a")) {
    event.preventDefault();
    addAliasAsChild();
    return;
  }

  if (isAltLetter(event, "p")) {
    event.preventDefault();
    makeSelectedFolder();
    return;
  }

  if (isAltLetter(event, "m")) {
    event.preventDefault();
    toggleHoldReparent();
    return;
  }

  if (primaryModifier(event) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === "m") {
    event.preventDefault();
    if (!event.repeat) {
      toggleReparentSource();
    }
    return;
  }

  if (!event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "a") {
    event.preventDefault();
    if (!event.repeat) {
      addAliasAsChild();
    }
    return;
  }

  if (!event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "f") {
    event.preventDefault();
    makeSelectedFolder();
    return;
  }

  if (!event.ctrlKey && !event.metaKey && !event.altKey && event.shiftKey && event.key.toLowerCase() === "f") {
    event.preventDefault();
    moveSelectedAcrossParentScope();
    return;
  }

  // Node color decoration (Phase 1, Miro-style)
  if (!event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey && event.key === "c") {
    event.preventDefault();
    showColorPalette();
    return;
  }
  if (!event.ctrlKey && !event.metaKey && !event.altKey && event.shiftKey && event.key === "C") {
    event.preventDefault();
    clearDecorationOnSelection();
    return;
  }

  if (!event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "i") {
    event.preventDefault();
    toggleMetaPanelVisibility();
    return;
  }

  if (!event.ctrlKey && !event.metaKey && !event.altKey && event.key === "?") {
    event.preventDefault();
    copyNodeQueryToClipboard();
    return;
  }

  if (!event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey && ["j", "k"].includes(event.key.toLowerCase())) {
    event.preventDefault();
    if (!event.repeat) moveConcretenessLevel(event.key.toLowerCase() === "j" ? 1 : -1);
    return;
  }

  if (!event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "m") {
    event.preventDefault();
    if (!event.repeat) {
      beginGrab();
    }
    return;
  }

  if (!event.ctrlKey && !event.metaKey && !event.altKey && event.shiftKey && event.key.toLowerCase() === "l") {
    event.preventDefault();
    applyMarkedLink();
    return;
  }

  if (!event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "l") {
    event.preventDefault();
    if (!event.repeat) {
      markLinkSource();
    }
    return;
  }

  if (!event.ctrlKey && !event.metaKey && !event.altKey && event.key.toLowerCase() === "p") {
    event.preventDefault();
    applyReparent();
    return;
  }

  if (!event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "e") {
    event.preventDefault();
    toggleCollapse();
    return;
  }

  if (directSelection && arrowVectors[event.key] && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) {
    event.preventDefault();
    moveSelection(arrowVectors[event.key], VIEWER_TUNING.navigation.arrowCone);
    return;
  }

  if (event.key.startsWith("Arrow") && !event.ctrlKey && !event.metaKey && !event.altKey && currentLaneGrid()) {
    event.preventDefault();
    laneArrow(event.key, event.shiftKey);
    return;
  }

  if (event.key === "ArrowUp" && !event.ctrlKey && !event.metaKey && !event.altKey) {
    event.preventDefault();
    if (event.shiftKey) {
      extendSelectionBreadth(-1);
      return;
    }
    if (currentSurfaceIsFlowMode()) {
      selectFlowVertical(-1);
      return;
    }
    selectBreadth(-1);
    return;
  }

  if (event.key === "ArrowDown" && !event.ctrlKey && !event.metaKey && !event.altKey) {
    event.preventDefault();
    if (event.shiftKey) {
      extendSelectionBreadth(1);
      return;
    }
    if (currentSurfaceIsFlowMode()) {
      selectFlowVertical(1);
      return;
    }
    selectBreadth(1);
    return;
  }

  if (primaryModifier(event) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "g") {
    event.preventDefault();
    groupSelected();
    return;
  }

  if (event.key === "ArrowLeft" && !event.ctrlKey && !event.metaKey && !event.altKey) {
    event.preventDefault();
    if (currentSurfaceIsFlowMode()) {
      selectFlowHorizontal(-1);
      return;
    }
    if (viewState.selectedNodeId === normalizedCurrentScopeId() && viewState.scopeHistory.length > 0) {
      ExitScopeCommand();
      return;
    }
    selectParent();
    return;
  }

  if (event.key === "ArrowRight" && !event.ctrlKey && !event.metaKey && !event.altKey) {
    event.preventDefault();
    const selected = getNode(viewState.selectedNodeId);
    if (currentSurfaceIsFlowMode()) {
      selectFlowHorizontal(1);
      return;
    }
    if (isFolderNode(selected) && selected.id !== normalizedCurrentScopeId()) {
      EnterScopeCommand(selected.id);
      return;
    }
    selectChild();
  }
});

document.addEventListener("keyup", (event: KeyboardEvent) => {
  const key = event.key.toLowerCase();
  if (key === "m" || event.code === "KeyM") finishGrab(true);
  if (routingScopeHoldDown && (key === "r" || event.key === "Shift")) {
    if (routingSwitcherOpen) {
      const routed = applyRoutingSwitcherRoute();
      if (routed) {
        return;
      }
    }
    routingScopeHoldDown = false;
    routingWheelCarryX = 0;
    routingWheelCarryY = 0;
    if (routingSwitcherOpen) {
      closeRoutingSwitcher();
    }
    return;
  }
  if (key === "r" && routingPanKeyDown) {
    previewSelection(null);
    routingPanKeyDown = false;
    routingWheelCarryX = 0;
    routingWheelCarryY = 0;
  }
});

window.addEventListener("blur", () => {
  finishGrab(true);
  routingPanKeyDown = false;
  previewSelection(null);
  routingScopeHoldDown = false;
  routingWheelCarryX = 0;
  routingWheelCarryY = 0;
  if (routingSwitcherOpen) {
    closeRoutingSwitcher();
  }
});

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") finishGrab(true);
});
document.addEventListener("pointerdown", () => finishGrab(true), true);
document.addEventListener("focusin", (event) => {
  if (event.target !== board) finishGrab(true);
});

/* ── Shortcut cheatsheet: show on primary modifier + Alt hold ── */
{
  const primaryLabel = KEYBOARD_PLATFORM === "mac" ? "Command" : "Ctrl";
  cheatsheetEl?.querySelectorAll<HTMLElement>("kbd, .automaton-label").forEach((element) => {
    element.textContent = (element.textContent || "").replace(/Mod/g, primaryLabel);
  });
  const historyKey = cheatsheetEl?.querySelector<HTMLElement>("[data-browser-history-key]");
  if (historyKey && KEYBOARD_PLATFORM === "mac") historyKey.textContent = "Command+Y";
  let cheatsheetTimer: ReturnType<typeof setTimeout> | null = null;
  const HOLD_MS = 400;

  function showCheatsheet(): void {
    if (!cheatsheetEl) return;
    cheatsheetEl.hidden = false;
  }

  function hideCheatsheet(): void {
    if (!cheatsheetEl) return;
    cheatsheetEl.hidden = true;
  }

  function clearTimer(): void {
    if (cheatsheetTimer !== null) {
      clearTimeout(cheatsheetTimer);
      cheatsheetTimer = null;
    }
  }

  document.addEventListener("keydown", (event: KeyboardEvent) => {
    if (event.repeat) return;
    if (event.defaultPrevented || viewerKeyboardMode() === "edit" || isTextEntryElement(event.target)) {
      clearTimer();
      return;
    }
    const isModifierChord =
      (event.key === (KEYBOARD_PLATFORM === "mac" ? "Meta" : "Control") || event.key === "Alt") &&
      primaryModifier(event) && event.altKey && !event.shiftKey;
    if (!isModifierChord) {
      clearTimer();
      return;
    }
    if (cheatsheetTimer === null) {
      cheatsheetTimer = setTimeout(showCheatsheet, HOLD_MS);
    }
  });

  document.addEventListener("keyup", (event: KeyboardEvent) => {
    if (event.key === "Control" || event.key === "Alt" || event.key === "Meta") {
      clearTimer();
      if (cheatsheetEl && !cheatsheetEl.hidden) {
        hideCheatsheet();
      }
    }
  });

  // Also hide if window loses focus
  window.addEventListener("blur", () => {
    clearTimer();
    if (cheatsheetEl && !cheatsheetEl.hidden) {
      hideCheatsheet();
    }
  });
}

setVisualCheckStatus("Visual check idle");
syncViewerKeyboardMode();
syncMetaPanelToggleUi();
loadVaultUiPrefs();
loadLocalFsPrefs();
syncVaultUi();
syncAccessModeUi();
updateCloudSyncUi();

if (toolbarEl && !LOCAL_FS_VIEW_MODE) {
  void addLocalSyncToolbar(toolbarEl, async () => {
    if (autosaveTimer === null) return true;
    clearTimeout(autosaveTimer);
    autosaveTimer = null;
    return saveDocToLocalDb();
  }, async () => {
    if (!startupSequenceDone || !map || fatalLoadError || liveNetwork || document.hidden || grabSession || autosaveTimer !== null) return null;
    const current = map;
    const revision = localSaveRevision;
    const savedAt = current.savedAt;
    await new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done())));
    if (!savedAt || map !== current || map.savedAt !== savedAt || localSaveRevision !== revision || document.hidden) return null;
    return { map: LOCAL_MAP_ID, savedAt, refresh: async () => {
      if (map === current && localSaveRevision === revision && !grabSession && autosaveTimer === null)
        await applyExternalUpdate("", true);
    } };
  });
}

void initializeDocument().then(async () => {
  startupSequenceDone = true;
  if (liveNetwork) return;
  if (fatalLoadError || !map) {
    return;
  }
  initClipboardSync();
  if (!LOCAL_FS_VIEW_MODE) {
    initBroadcastSync();
    initVisibilityManagedLiveStreams();
    void fetchVaultWatchStatus().then(() => {
      if (vaultUiPrefs.integrationMode === "obsidian-live" && vaultUiPrefs.vaultPath && !vaultWatchRunning) {
        void startVaultLiveIntegration(vaultUiPrefs.vaultPath).catch((err) => {
          setStatus(`Obsidian Live Mode resume failed (${(err as Error).message}).`, true);
        });
      }
    });
    void fetchCollabConfig().then(() => {
      if (!scopeView.active()) tryCollabRegister();
    });
  }
  const initialScopeId = REQUESTED_SCOPE_ID;
  if (initialScopeId && map && map.state.nodes[initialScopeId] && initialScopeId !== map.state.rootId) {
    // Build ancestor chain so ExitScopeCommand can step back through each level
    const ancestors: string[] = [];
    let cur = map.state.nodes[initialScopeId];
    while (cur && cur.parentId && cur.id !== map.state.rootId) {
      ancestors.unshift(cur.parentId);
      cur = map.state.nodes[cur.parentId];
    }
    viewState.scopeHistory = scopeView.active() ? scopeView.homeHistory() : ancestors;
    viewState.currentScopeId = initialScopeId;
    viewState.currentScopeRootId = initialScopeId;
    viewState.surfaceViewMode = inferSurfaceViewModeForScope(initialScopeId);
    viewState.surfaceSpace = inferSurfaceSpaceForScope(initialScopeId, viewState.surfaceViewMode);
    viewState.surfaceLayoutDirection = inferSurfaceLayoutDirectionForScope(initialScopeId);
    syncThinkingModeUi();
    setSingleSelection(initialScopeId, false);
    normalizeSelectionState();
    render();
    updateScopeInUrl(initialScopeId);
    setStatus(`Loaded scope: ${uiLabel(map.state.nodes[initialScopeId])}. Use Exit scope to return to the map root.`);
  } else if (initialScopeId && map) {
    setStatus(`Scope not found: ${initialScopeId}. Loaded map root.`, true);
    updateScopeInUrl(map.state.rootId);
  }
  const requestedNodeId = queryParams.get("node");
  const requestedSurface = requestedSurfaceViewMode();
  if (requestedSurface) {
    viewState.surfaceViewMode = requestedSurface;
    viewState.surfaceSpace = inferSurfaceSpaceForScope(currentScopeRootId(), requestedSurface);
    viewState.surfaceLayoutDirection = inferSurfaceLayoutDirectionForScope(currentScopeRootId());
    syncThinkingModeUi();
    render();
  }
  fitDocument({ animate: false }) || applyZoom();
  if (requestedNodeId && map.state.nodes[requestedNodeId]) revealNode(requestedNodeId);

  const savedReturn = sessionStorage.getItem(networkReturn);
  if (savedReturn && JSON.parse(savedReturn).url === location.href) {
    sessionStorage.removeItem(networkReturn);
    const { selected, zoom, cameraX, cameraY } = JSON.parse(savedReturn);
    if (map.state.nodes[selected]) selectNode(selected);
    cancelCameraMotion();
    applyCameraTarget({ zoom, cameraX, cameraY });
  }
  // Skip home screen — go straight to map root
  // To open home screen, user can press the toggle shortcut
  board.dataset.ready = "true";
});

window.addEventListener("beforeunload", () => {
  if (collabToken) {
    void unregisterCollabEntity(false);
  }
});

function wholeLatexSource(text: string): boolean {
  const source = text.trim();
  return /^\$\$[\s\S]+\$\$$/.test(source) || /^\$[^$\n]+\$$/.test(source);
}

function paintViewportBox(x: number, y: number, width: number, height: number): { x: number; y: number; width: number; height: number } {
  const rect = board.getBoundingClientRect();
  const zoom = viewState.zoom || 1;
  return {
    x: rect.left + board.clientLeft + viewState.cameraX + x * zoom,
    y: rect.top + board.clientTop + viewState.cameraY + y * zoom,
    width: width * zoom,
    height: height * zoom,
  };
}

/** Read-only Tree/Disperse paint scene. Null on Lane, Radial, Axial and System, which keep an SVG scene. */
function m3ePaintRead(): Record<string, unknown> | null {
  const snapshot = directSnapshot;
  const request = directRequest;
  if (canvas.dataset.directPaint !== "1" || !snapshot || !request) return null;
  const zoom = viewState.zoom || 1;
  const camera = { x: viewState.cameraX, y: viewState.cameraY, zoom };
  const textsByNode = new Map<string, string[]>();
  const opacityByNode = new Map<string, number>();
  const labelBoxByNode = new Map<string, { x: number; y: number; width: number; height: number }>();
  const textCountByNode = new Map<string, number>();
  const imageCountByNode = new Map<string, number>();
  const spriteByNode = new Map<string, string>();
  const fillOpacityByNode = new Map<string, string>();
  const textFills = new Map<string, string>();
  type PaintReadCommand = {
    kind: string; nodeId?: string; text?: string;
    sourceNodeId?: string;
    style?: { opacity?: number; fill?: string };
    bounds: { x: number; y: number; width: number; height: number };
    sourceX?: number; sourceY?: number; sourceW?: number; sourceH?: number;
  };
  const order: string[] = [];
  const seenNodePaint = new Set<string>();
  let sawLinks = false;
  for (const command of (snapshot.paintScene?.commands || []) as PaintReadCommand[]) {
    if (!sawLinks && command.sourceNodeId && !command.nodeId) {
      order.push("links");
      sawLinks = true;
    }
    if (command.nodeId && !seenNodePaint.has(command.nodeId)) {
      seenNodePaint.add(command.nodeId);
      order.push(`node:${command.nodeId}`);
    }
    if (command.kind === "text" && command.text && !textFills.has(command.text)) textFills.set(command.text, command.style?.fill || "");
    if (!command.nodeId) continue;
    const opacity = command.style?.opacity ?? 1;
    const previous = opacityByNode.get(command.nodeId);
    opacityByNode.set(command.nodeId, previous === undefined ? opacity : Math.min(previous, opacity));
    if (command.kind === "text" && command.text) {
      const list = textsByNode.get(command.nodeId) || [];
      list.push(command.text);
      textsByNode.set(command.nodeId, list);
      textCountByNode.set(command.nodeId, (textCountByNode.get(command.nodeId) || 0) + 1);
      const box = command.bounds;
      const prev = labelBoxByNode.get(command.nodeId);
      if (!prev) labelBoxByNode.set(command.nodeId, { x: box.x, y: box.y, width: box.width, height: box.height });
      else {
        const x = Math.min(prev.x, box.x);
        const y = Math.min(prev.y, box.y);
        prev.width = Math.max(prev.x + prev.width, box.x + box.width) - x;
        prev.height = Math.max(prev.y + prev.height, box.y + box.height) - y;
        prev.x = x;
        prev.y = y;
      }
    }
    if (command.kind === "image") {
      imageCountByNode.set(command.nodeId, (imageCountByNode.get(command.nodeId) || 0) + 1);
      spriteByNode.set(command.nodeId, `${spriteByNode.get(command.nodeId) || ""}${command.sourceX ?? ""},${command.sourceY ?? ""},${command.sourceW ?? ""},${command.sourceH ?? ""};`);
    }
    const alpha = (command.style?.fill || "").match(/,([0-9.]+)\)$/);
    if (alpha && alpha[1] !== "1" && !fillOpacityByNode.has(command.nodeId)) fillOpacityByNode.set(command.nodeId, alpha[1]!);
  }
  const sourceById = new Map(request.nodes.map((node) => [node.id, node]));
  const boardBox = (x: number, y: number, width: number, height: number) => ({
    left: camera.x + x * zoom,
    right: camera.x + (x + width) * zoom,
    top: camera.y + y * zoom,
    bottom: camera.y + (y + height) * zoom,
  });
  const slimEdge = (edge: (typeof request.edges)[number]) => ({
    id: edge.id,
    kind: edge.kind,
    sourceNodeId: edge.sourceNodeId,
    targetNodeId: edge.targetNodeId,
    d: edge.d,
    progress: edge.progress,
    color: edge.color,
    width: edge.width,
    opacity: edge.opacity ?? 1,
    selected: Boolean(edge.selected),
    dash: edge.dash || [],
    label: edge.label || "",
    labelCaption: edge.labelCaption,
    indicatorPlacement: edge.indicator,
    detailsIndicator: (() => {
      const box = edge.indicator;
      if (!edge.hasDetails || !box) return null;
      const painted = snapshot.paintScene?.commands.find(c => c.ownerId === edgePaintOwner(edge) && c.detailsIndicator);
      return painted ? { bounds: painted.bounds, diameter: 16 * zoom } : null;
    })(),
    labelX: edge.labelX ?? null,
    labelY: edge.labelY ?? null,
    direction: edge.direction || "none",
    sourceSide: edge.sourceSide || "",
    targetSide: edge.targetSide || "",
  });
  const nodes = snapshot.nodes.map((node) => {
    const source = sourceById.get(node.id);
    return {
      id: node.id,
      x: node.x,
      y: node.y,
      width: node.width,
      height: node.height,
      label: node.label,
      labelLines: node.labelLines,
      fontSize: node.fontSize ?? source?.fontSize ?? 0,
      textColor: node.textColor || "",
      shape: node.shape,
      fill: node.fill,
      stroke: node.stroke,
      opacity: source?.opacity ?? 1,
      commandOpacity: opacityByNode.get(node.id) ?? source?.opacity ?? 1,
      selected: viewState.selectedNodeIds.has(node.id),
      primary: viewState.selectedNodeId === node.id,
      relationEndpoint: Boolean(source?.relationEndpoint),
      isRoot: Boolean(source?.isRoot),
      nodeType: source?.nodeType || "",
      latex: Boolean(source && wholeLatexSource(source.text)),
      tabular: Boolean(source?.table),
      texts: textsByNode.get(node.id) || [],
      textCount: textCountByNode.get(node.id) ?? 0,
      imageCount: imageCountByNode.get(node.id) ?? 0,
      spritePhase: spriteByNode.get(node.id) || "",
      fillOpacity: fillOpacityByNode.get(node.id) || "1",
      hit: source?.hit,
      detailsIndicator: source?.hasDetails ? (() => {
        const painted = snapshot.paintScene?.commands.find(c => c.nodeId === node.id && c.detailsIndicator);
        return painted ? { diameter: 16 * zoom, bounds: painted.bounds } : null;
      })() : null,
      collapsedCount: source?.collapsedCount ?? 0,
      grouped: Boolean(source && source.surface === "scatter" && (source.collapsedCount ?? 0) > 0),
      network: Boolean(source?.agent?.network),
      host: source?.agent?.card.realm || "",
      lod: source?.agent ? agentNodeLod(source.agent.zoom || source.zoom || zoom) : "",
      viewport: paintViewportBox(node.x, node.y, node.width, node.height),
      board: boardBox(node.x, node.y, node.width, node.height),
      labelViewport: (() => {
        const box = labelBoxByNode.get(node.id);
        return box ? paintViewportBox(box.x, box.y, box.width, box.height) : paintViewportBox(node.x, node.y, node.width, node.height);
      })(),
      frame: (() => {
        const place = lastLayout?.pos[node.id];
        if (!place) return null;
        const rect = nodeSelectionFrameRect({
          node: { isRoot: Boolean(source?.isRoot) },
          position: place,
          surface: { structuredMode: viewState.surfaceViewMode === "tree" ? "Tree" : "Disperse", rootless: viewState.surfaceViewMode !== "tree" },
        } as Parameters<typeof nodeSelectionFrameRect>[0]);
        const viewport = paintViewportBox(rect.x, rect.y, rect.w, rect.h);
        return { x: rect.x, y: rect.y, width: rect.w, height: rect.h, right: viewport.x + viewport.width, bottom: viewport.y + viewport.height };
      })(),
    };
  });
  return {
    direct: true,
    surface: viewState.surfaceViewMode,
    camera,
    content: { minX: contentMinX, minY: contentMinY, width: contentWidth, height: contentHeight },
    selectedNodeIds: [...viewState.selectedNodeIds],
    primarySelectedNodeId: viewState.selectedNodeId || null,
    selectedGraphLinkId,
    nodes,
    edges: request.edges.filter((edge) => edge.kind === "edge").map(slimEdge),
    graphLinks: request.edges.filter((edge) => edge.kind === "graph-link").map(slimEdge),
    groups: request.groups.map((group) => ({
      id: group.id, memberIds: [...group.memberIds], x: group.x, y: group.y, width: group.w, height: group.h, selected: Boolean(group.selected),
    })),
    guide: request.guide,
    annotations: request.annotations.map((item) => ({
      id: item.id, kind: item.kind, d: item.d || "", text: item.text || "", x: item.x ?? 0, y: item.y ?? 0,
      stroke: item.stroke || "", strokeWidth: item.strokeWidth ?? 0, fill: item.fill || "", opacity: item.opacity ?? 1,
    })),
    textFills: Object.fromEntries(textFills),
    order,
    networkChrome: (() => {
      const chrome = orreryNetwork.chromeRead();
      return {
        hosts: chrome.hosts,
        flows: chrome.flows,
        devices: chrome.devices.map((device) => ({ hostId: device.hostId, ...paintViewportBox(device.x, device.y, device.width, device.height) })),
      };
    })(),
    rows: directRowHits.map((hit) => ({ ...hit, viewport: paintViewportBox(hit.x, hit.y, hit.w, hit.h) })),
    fields: directFields.map(({ nodeId, key, owner, value, control, unpainted, x, y, w, h }) => ({
      nodeId, key, owner, value, control, unpainted, viewport: paintViewportBox(x, y, w, h),
    })),
    fieldToggles: directToggles.map(({ nodeId, open, x, y, w, h }) => ({ nodeId, open, viewport: paintViewportBox(x, y, w, h) })),
    parts: directParts.map(({ owner, act, x, y, w, h }) => ({ owner, act, viewport: paintViewportBox(x, y, w, h) })),
    tabularCount: request.nodes.filter((node) => node.table).length,
    tabularTexts: request.nodes.filter((node) => node.table).flatMap((node) => textsByNode.get(node.id) || []),
    reorderLine: (() => {
      const line = directReorderLine();
      return line ? { ...line, stroke: directTheme().target } : null;
    })(),
  };
}

// Read-only diagnostics for acceptance and profiling; no mutation API.
function m3eRenderDiagnostics(): { webglActive: boolean; surface: string; directPaint: boolean; svgSceneBuilt: boolean; sceneElementCount: number } {
  return {
    surface: viewState.surfaceViewMode,
    webglActive: isWebGLRendererActive(),
    directPaint: canvas.dataset.directPaint === "1",
    svgSceneBuilt: canvas.dataset.svgSceneBuilt === "1",
    sceneElementCount: canvas.querySelectorAll("path, rect, circle, ellipse, line, polygon, polyline, text, image, foreignObject, use").length,
  };
}
onImageChange((imageKey) => {
  if (canvas.dataset.directPaint !== "1") return;
  if (!webglProjection && !canvasTiles) {
    scheduleRender();
    return;
  }
  webglProjection?.repaintImage(imageKey);
  canvasTiles?.invalidateImage(imageKey);
});
Object.assign(window, {
  m3ePaintRead,
  m3eRenderDiagnostics,
  disperseDiagnostics: () => ({ snapshot: disperseForce.snapshot(), pendingFrame: scatterAnimationFrame !== null,
    renderer: { requested: REQUESTED_RENDERER, active: isWebGLRendererActive(), fallback: webglFallbackReason }, fastFrames: disperseFastFrames, fastGate: disperseFastGate, frameTimes: [...disperseFrameTimes], stepMs: disperseForce.lastStepMs, engine: "ot-barnes-hut", enabled: scatterAnimationEnabled, ...m3eRenderDiagnostics() }),
});
function releaseDisperseDrag(event?: Event): void {
  if (viewState.dragState?.mode !== "scatter") return;
  if (event instanceof PointerEvent && event.pointerId !== viewState.dragState.pointerId) return;
  const pointer = viewState.dragState.pointerId;
  viewState.dragState = null; webglDragBaseSnapshot = null;
  disperseForce.endDrag(); commitDispersePositions(); releaseNodeDragCapture(pointer); startScatterAnimation();
}
window.addEventListener("blur", releaseDisperseDrag);
webglCanvas?.addEventListener("lostpointercapture", releaseDisperseDrag);
canvas.addEventListener("lostpointercapture", releaseDisperseDrag);
