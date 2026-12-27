// Global type declarations for the browser build (script-mode, no module system).
// ViewerTuning and VIEWER_TUNING are declared in viewer.tuning.ts as globals.

declare const katex: {
  render(latex: string, element: HTMLElement, options?: { displayMode?: boolean; throwOnError?: boolean }): void;
  renderToString(latex: string, options?: { displayMode?: boolean; throwOnError?: boolean }): string;
};
declare const joint: any;

type NodeType = "text" | "image" | "folder" | "alias" | "meeting-card";
type AliasAccess = "read" | "write";
type ThinkingMode = "flash" | "rapid" | "deep";
type SurfaceViewMode = "tree" | "system" | "scatter" | "logic-chart" | "timeline" | "radial" | "lane" | "mindmap";
type GraphLinkDirection = "none" | "forward" | "backward" | "both";
type GraphLinkStyle = "default" | "dashed" | "soft" | "emphasis";
type LinkPort = "auto" | "left" | "right" | "top" | "bottom";
type MapNodeClass = "entity" | "scope";
type SurfaceKind = "tree" | "system" | "scatter" | "logic-chart" | "timeline" | "radial" | "lane" | "mindmap";
type SurfaceLayout = "tree" | "flow-lr" | "scatter" | "logic-chart" | "timeline" | "radial" | "lane" | "mindmap";
type SurfaceSpace = "tight" | "normal" | "loose";
type SurfaceLayoutDirection = "left/right" | "left" | "right" | "up/down" | "up" | "down";
type SurfaceDepthAlign = "aligned" | "packed";
type SurfaceEdgeRoute = "elbow" | "bezier" | "straight";
type SurfaceLinkRoute = "simple-bezier" | "orthogonal" | "straight";

interface TreeNode {
  id: string;
  parentId: string | null;
  children: string[];
  nodeType?: NodeType;
  scopeId?: string;
  /** The edge from the parent (a scope) lies outside that scope; see shared/scope_plane.ts. */
  edgeOutsideScope?: boolean;
  text: string;
  collapsed: boolean;
  details: string;
  note: string;
  attributes: Record<string, string>;
  link: string;
  targetNodeId?: string;
  aliasLabel?: string;
  access?: AliasAccess;
  targetSnapshotLabel?: string;
  isBroken?: boolean;
  /** 0 to 100 as a percentage; absent or -1 when unset (Database_Spec 3.2). */
  certainty?: number;
  /** Extensions on this node: `name@version` in string order (Database_Spec 10.4). */
  extensions?: string[];
  /** `relationType` of the parent edge that points at this node. */
  edgeRelationType?: string;
  /** Attributes of the parent edge that points at this node. */
  edgeAttributes?: Record<string, unknown>;
  /** Extensions of the parent edge that points at this node. */
  edgeExtensions?: string[];
  /** Entity validity. Absent means the entity has no period. */
  valid?: { from?: string; to?: string };
}

interface GraphLink {
  id: string;
  sourceNodeId: string;
  targetNodeId: string;
  relationType?: string;
  label?: string;
  direction?: GraphLinkDirection;
  style?: GraphLinkStyle;
  color?: string;
  sourcePort?: LinkPort;
  targetPort?: LinkPort;
  attributes?: Record<string, string>;
  /** Extensions on this relation edge: `name@version`. Omitted when empty. */
  extensions?: string[];
}

interface SurfaceNodeView {
  x?: number;
  y?: number;
  flowCol?: number;
  flowRow?: number;
  shape?: "rect" | "diamond" | "rounded";
}

interface MapSurface {
  id: string;
  scopeId: string;
  kind: SurfaceKind;
  layout: SurfaceLayout;
  surfaceView?: SurfaceView;
  nodeViews?: Record<string, SurfaceNodeView>;
}

interface SurfaceView {
  direction: SurfaceLayoutDirection;
  space: SurfaceSpace;
  disperse?: { placement: "force" | "circular"; neighbourEmphasis: boolean };
}

interface MapScope {
  id: string;
  label: string;
  rootNodeIds: string[];
  relationIds: string[];
  primarySurfaceId?: string;
}

interface PenPoint {
  x: number;
  y: number;
}

interface PenAnnotation {
  id: string;
  kind: "pen";
  scopeId?: string;
  d: string;
  points: PenPoint[];
  stroke: string;
  strokeWidth: number;
  opacity?: number;
  createdAt?: string;
}

interface TextAnnotation {
  id: string;
  kind: "text";
  scopeId?: string;
  x: number;
  y: number;
  text: string;
  fill: string;
  fontSize: number;
  fontWeight?: number;
  variant?: "date" | "label";
  createdAt?: string;
}

type MapAnnotation = PenAnnotation | TextAnnotation;

interface AppState {
  rootId: string;
  nodes: Record<string, TreeNode>;
  links?: Record<string, GraphLink>;
  annotations?: Record<string, MapAnnotation>;
  scopes?: Record<string, MapScope>;
  surfaces?: Record<string, MapSurface>;
  linearNotesByScope?: Record<string, string>;
  linearTextFontScale?: number;
  linearPanelWidth?: number;
  /** Workspace extensionDef records (Database_Spec 10.2). */
  extensionDefs?: Array<Record<string, unknown>>;
}

interface SavedMap {
  version: 1;
  savedAt: string;
  state: AppState;
}

type LinearTransformDirection = "tree-to-linear" | "linear-to-tree";
type LinearTransformTransport = "openai-compatible" | "mcp";

interface LinearTransformStatus {
  ok: true;
  enabled: boolean;
  configured: boolean;
  provider: string | null;
  transport: LinearTransformTransport;
  model: string | null;
  endpoint: string | null;
  promptConfigured: boolean;
  message: string;
}

interface LinearTransformRequest {
  direction: LinearTransformDirection;
  sourceText: string;
  scopeRootId?: string | null;
  scopeLabel?: string | null;
  instruction?: string | null;
}

interface LinearTransformResponse {
  ok: true;
  direction: LinearTransformDirection;
  provider: string;
  model: string;
  outputText: string;
  rawText: string;
  usage?: {
    inputTokens?: number;
    outputTokens?: number;
    totalTokens?: number;
  };
}

interface AiFeatureStatus {
  available: boolean;
  promptConfigured: boolean;
}

interface AiStatusResponse {
  ok: true;
  enabled: boolean;
  configured: boolean;
  provider: string | null;
  transport: LinearTransformTransport;
  model: string | null;
  endpoint: string | null;
  message: string;
  features: Record<string, AiFeatureStatus>;
}

interface AiSubagentRequest {
  mapId: string;
  scopeId: string;
  provider?: string | null;
  mode?: "proposal" | "direct-result";
  input: Record<string, unknown>;
  constraints?: {
    timeoutMs?: number;
    maxTokens?: number;
    temperature?: number;
  };
  clientContext?: {
    selectionNodeId?: string;
    requestId?: string;
  };
}

interface AiSubagentSuccessResponse {
  ok: true;
  subagent: string;
  provider: string;
  transport: LinearTransformTransport;
  model: string;
  mode: "proposal" | "direct-result";
  requiresApproval: boolean;
  proposal: {
    kind: string;
    summary?: string;
    result: Record<string, unknown>;
    warnings?: string[];
    explanations?: string[];
  };
  usage?: {
    inputTokens?: number;
    outputTokens?: number;
    totalTokens?: number;
  };
  meta: {
    scopeId: string;
    mapId: string;
    latencyMs: number;
  };
}

interface NodePosition {
  x: number;
  y: number;
  depth: number;
  w: number;
  h: number;
  fontSize?: number;
  labelLines?: string[];
  branchSide?: "left" | "right";
  scatterCollapsedGroup?: boolean;
}

interface LayoutResult {
  pos: Record<string, NodePosition>;
  order: string[];
  totalHeight: number;
  totalWidth: number;
}

interface DragState {
  mode?: "structure" | "scatter";
  pointerId: number;
  sourceNodeId: string;
  sourceRootIds: string[];
  proposal: DragDropProposal | null;
  startX: number;
  startY: number;
  dragged: boolean;
  toggleKey: boolean;
  shiftKey: boolean;
  startViews?: Record<string, { x: number; y: number }>;
  startWorld?: { x: number; y: number };
  /** Set when the pointer went down on a field or the field-form mark. A tree box does not drag. */
  fieldAction?: { kind: "field" | "toggle-fields"; key?: string; tree?: boolean };
}

type DragDropProposal =
  | {
    kind: "reparent";
    parentId: string;
  }
  | {
    kind: "reorder";
    parentId: string;
    index: number;
    lineY: number;
  };

interface PanState {
  pointerId: number;
  startX: number;
  startY: number;
  cameraX: number;
  cameraY: number;
}

interface PinchState {
  pointerA: { id: number; x: number; y: number };
  pointerB: { id: number; x: number; y: number };
  initialDistance: number;
  initialZoom: number;
  initialCameraX: number;
  initialCameraY: number;
  initialCenterX: number;
  initialCenterY: number;
}

type ClipboardJson = null | boolean | number | string | ClipboardJson[] | { [key: string]: ClipboardJson };

interface SubtreeSnapshot {
  id: string;
  nodeType?: NodeType;
  text: string;
  collapsed?: boolean;
  details: string;
  note: string;
  attributes: { [key: string]: ClipboardJson };
  link?: string;
  targetNodeId?: string;
  aliasLabel?: string;
  access?: AliasAccess;
  targetSnapshotLabel?: string;
  isBroken?: boolean;
  extensions?: string[];
  certainty?: number;
  valid?: { [key: string]: ClipboardJson };
  edgeRelationType?: string;
  edgeAttributes?: { [key: string]: ClipboardJson };
  edgeExtensions?: string[];
  children: SubtreeSnapshot[];
}

interface SubtreeClipboardPayload {
  kind: "m3e.subtree.clipboard";
  version: 1;
  roots: SubtreeSnapshot[];
  links: GraphLink[];
}

type ClipboardState =
  | {
    type: "copy";
    snapshots: SubtreeSnapshot[];
    links: GraphLink[];
  }
  | {
    type: "cut";
    sourceIds: Set<string>;
  }
  | null;

interface ViewState {
  concretenessLevel: number;
  selectedNodeId: string;
  selectedNodeIds: Set<string>;
  selectionAnchorId: string | null;
  currentScopeId: string;
  scopeHistory: string[];
  currentScopeRootId: string;
  thinkingMode: ThinkingMode;
  surfaceViewMode: SurfaceViewMode;
  surfaceSpace: SurfaceSpace;
  surfaceLayoutDirection: SurfaceLayoutDirection;
  surfaceDepthAlign: SurfaceDepthAlign;
  surfaceEdgeRoute: SurfaceEdgeRoute;
  surfaceLinkRoute: SurfaceLinkRoute;
  zoom: number;
  cameraX: number;
  cameraY: number;
  panState: PanState | null;
  pinchState: PinchState | null;
  clipboardState: ClipboardState;
  linkSourceNodeId: string;
  selectedLinkId: string;
  reparentSourceIds: Set<string>;
  dragState: DragState | null;
  collapsedIds: Set<string>;
  reviewMode: boolean;
  cameraMove: CameraMoveState;
}

type CameraMovePreset = "off" | "minimal" | "follow-selection" | "cinematic" | "locked";
type CameraMoveTrigger = "scope" | "selection" | "layout" | "continuous" | "command";

interface Window {
  m3eLayout?: (
    graph: {
      nodeIds: string[];
      childrenOf: (id: string) => string[];
      graphLinks: GraphLink[];
    },
    boxSizes: Record<string, { w: number; h: number; labelLines?: string[]; fontSize?: number }>,
    mode: SurfaceKind,
    options?: {
      spacing?: { nodeGap?: number; levelGap?: number; padding?: number };
      direction?: SurfaceLayoutDirection;
      depthAlign?: SurfaceDepthAlign;
      edge?: { route?: SurfaceEdgeRoute };
      link?: { route?: SurfaceLinkRoute };
      displayRootId?: string;
      structuredMode?: "tree" | "logic-chart" | "timeline" | "radial";
      space?: SurfaceSpace;
    },
  ) => {
    pos: Record<string, NodePosition>;
    order: string[];
    totalWidth: number;
    totalHeight: number;
  };
}

interface CameraMoveState {
  preset: CameraMovePreset;
  toggle: boolean;
  lockedNodeId: string | null;
  userFitZoom: number | null;
  userInteractedAt: number;
}
