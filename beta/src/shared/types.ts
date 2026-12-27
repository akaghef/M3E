export type NodeType = "text" | "image" | "folder" | "alias" | "meeting-card";
export type AliasAccess = "read" | "write";
export type LinkDirection = "none" | "forward" | "backward" | "both";
export type LinkStyle = "default" | "dashed" | "soft" | "emphasis";
export type LinkPort = "auto" | "left" | "right" | "top" | "bottom";
export type MapNodeClass = "entity" | "scope";
export type SurfaceKind = "tree" | "system" | "scatter" | "logic-chart" | "timeline" | "radial" | "lane" | "mindmap";
export type SurfaceLayout = "tree" | "flow-lr" | "scatter" | "logic-chart" | "timeline" | "radial" | "lane" | "mindmap";

export interface TreeNode {
  id: string;
  parentId: string | null;
  children: string[];
  nodeType?: NodeType;
  scopeId?: string;
  /**
   * True when the parent is a scope root and the edge from it lies outside the parent's
   * scope, on the scope the parent itself lies on (the child stays beside the scope entry).
   * Relative on purpose: it stays right when an ancestor is scoped or unscoped.
   * Absent: the edge lies on the parent's scope. See shared/scope_plane.ts.
   */
  edgeOutsideScope?: boolean;
  /** Stable sibling order of the incoming parent edge; Command compare-and-set token. */
  edgeOrder?: string;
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
  /** Extensions on this node: `name@version`. Omitted when empty. */
  extensions?: string[];
  /** `relationType` of the parent edge that points at this node. */
  edgeRelationType?: string;
  /** Attributes of the parent edge that points at this node. */
  edgeAttributes?: Record<string, unknown>;
  /** Extensions of the parent edge that points at this node. */
  edgeExtensions?: string[];
  /** Entity validity. Absent means the entity has no period. */
  valid?: { from?: string; to?: string };
  /** Copy provenance of this node (source, commit seq, arguments, id map). */
  /** 0 to 100 as a percentage, -1 unset. Omitted in client state means -1 (Database_Spec 3.2). */
  certainty?: number;
  copyOf?: { source: string; mapId?: string; seq: number; mode: string; ids: Record<string, string> };
}

export interface GraphLink {
  id: string;
  sourceNodeId: string;
  targetNodeId: string;
  relationType?: string;
  label?: string;
  direction?: LinkDirection;
  style?: LinkStyle;
  color?: string;
  sourcePort?: LinkPort;
  targetPort?: LinkPort;
  attributes?: Record<string, string>;
  /** Extensions on this relation edge: `name@version`. Omitted when empty. */
  extensions?: string[];
}

export interface SurfaceNodeView {
  x?: number;
  y?: number;
  flowCol?: number;
  flowRow?: number;
  shape?: "rect" | "diamond" | "rounded";
}

export interface MapSurface {
  surfaceView?: { direction: "left/right" | "left" | "right" | "up/down" | "up" | "down"; space: "tight" | "normal" | "loose"; disperse?: import("./disperse_layout").DisperseViewOptions };
  id: string;
  scopeId: string;
  kind: SurfaceKind;
  layout: SurfaceLayout;
  nodeViews?: Record<string, SurfaceNodeView>;
}

export interface MapScope {
  id: string;
  label: string;
  rootNodeIds: string[];
  relationIds: string[];
  primarySurfaceId?: string;
  /** Absent reads as rapid. A scope with a projection is never deep. */
  band?: "rapid" | "deep";
  projection?: {
    mode: "observe" | "work";
    from: { scopeId: string } | { relationType: string };
    range: { root: string; depth?: number } | { entities: string[] };
    baseSeq?: number;
    dissolved?: Array<{ parent: string; child: string }>;
  };
  /** Absent ms reads as 30 days. */
  retention?: { ms?: number; bytes?: number };
}

export interface PenPoint {
  x: number;
  y: number;
}

export interface PenAnnotation {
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

export interface TextAnnotation {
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

export type MapAnnotation = PenAnnotation | TextAnnotation;

export interface AppState {
  rootId: string;
  nodes: Record<string, TreeNode>;
  links?: Record<string, GraphLink>;
  annotations?: Record<string, MapAnnotation>;
  scopes?: Record<string, MapScope>;
  surfaces?: Record<string, MapSurface>;
  linearNotesByScope?: Record<string, string>;
  linearTextFontScale?: number;
  linearPanelWidth?: number;
  /**
   * Workspace extensionDef records. When present, the array is the whole set.
   * When absent, a save leaves the stored definitions as they are.
   */
  extensionDefs?: Array<Record<string, unknown>>;
  /**
   * Locks, keyed by the target record key. When present, the object is the whole set
   * (an empty object unlocks every occurrence). When absent, a save leaves stored locks.
   */
  locks?: Record<string, { target: string }>;
  /**
   * Grants, keyed by id. When present, the object is the whole set.
   * When absent, a save leaves stored grants.
   */
  grants?: Record<string, {
    scopeId: string;
    principal: { account: string };
    capability: string;
    grantedBy: string;
    expiresAt?: string;
  }>;
  /**
   * Named portable snapshots, keyed by id. When present, the object is the whole set.
   * When absent, a save leaves stored named snapshots.
   */
  namedSnapshots?: Record<string, { name: string; seq: number; scopeId: string; reason: string }>;
}

export interface SavedMap {
  version: 1;
  savedAt: string;
  state: AppState;
  mapVersion?: number;
}

export type LinearTransformDirection = "tree-to-linear" | "linear-to-tree";
export type LinearTransformTransport = "openai-compatible" | "mcp";

export interface LinearTransformStatus {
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

export interface LinearTransformRequest {
  direction: LinearTransformDirection;
  sourceText: string;
  scopeRootId?: string | null;
  scopeLabel?: string | null;
  instruction?: string | null;
  modelAlias?: string | null;
}

export interface LinearTransformResponse {
  ok: true;
  direction: LinearTransformDirection;
  provider: string;
  model: string;
  modelAlias?: string | null;
  outputText: string;
  rawText: string;
  usage?: {
    inputTokens?: number;
    outputTokens?: number;
    totalTokens?: number;
  };
}

export interface VaultImportOptions {
  maxFiles?: number;
  maxCharsPerFile?: number;
  skipAiTransform?: boolean;
  excludePatterns?: string[];
}

export interface VaultImportRequest {
  vaultPath: string;
  mapId?: string;
  modelAlias?: string | null;
  options?: VaultImportOptions;
}

export type VaultImportPhase = "discovery" | "parse" | "transform" | "links" | "persist";

export interface VaultImportProgress {
  phase: VaultImportPhase;
  total?: number;
  current?: number;
  currentFile?: string;
  status?: "ok";
  message?: string;
}

export interface VaultImportedFileSummary {
  relativePath: string;
  nodeId: string;
  wikilinkCount: number;
  truncated: boolean;
}

export interface VaultImportResult {
  ok: true;
  mapId: string;
  savedAt: string;
  fileCount: number;
  folderCount: number;
  nodeCount: number;
  truncatedFiles: number;
  warnings: string[];
  files: VaultImportedFileSummary[];
  state: AppState;
}

export interface BlueprintImportOptions {
  skipProofUses?: boolean;
  proofUsesRelationType?: string;
  layoutMode?: "chapter-tree" | "dag";
  dagSourceGrouping?: "none" | "chapter";
  dagFacetLayout?: "mixed" | "scoped";
  includeImplementationScope?: boolean;
}

export interface BlueprintImportRequest {
  blueprintPath: string;
  mapId?: string;
  label?: string;
  options?: BlueprintImportOptions;
}

export type BlueprintImportPhase = "discovery" | "parse" | "links" | "persist";

export interface BlueprintImportProgress {
  phase: BlueprintImportPhase;
  total?: number;
  current?: number;
  currentFile?: string;
  status?: "ok";
  message?: string;
}

export interface BlueprintImportedChapterSummary {
  relativePath: string;
  chapterNodeId: string;
  statementCount: number;
  linkCount: number;
}

export interface BlueprintImportResult {
  ok: true;
  mapId: string;
  savedAt: string;
  chapterCount: number;
  statementCount: number;
  nodeCount: number;
  linkCount: number;
  warnings: string[];
  chapters: BlueprintImportedChapterSummary[];
  state: AppState;
}

export interface VaultExportOptions {
  skipAiTransform?: boolean;
  overwrite?: boolean;
}

export interface VaultExportRequest {
  /** View selection for subtree output; not part of persisted map storage. */
  concretenessLevel?: number;
  mapId: string;
  vaultPath: string;
  nodeId?: string;
  modelAlias?: string | null;
  options?: VaultExportOptions;
}

export type VaultExportPhase = "analysis" | "transform" | "write";

export interface VaultExportProgress {
  phase: VaultExportPhase;
  total?: number;
  current?: number;
  currentFile?: string;
  status?: "ok";
  message?: string;
}

export interface VaultExportResult {
  ok: true;
  mapId: string;
  vaultPath: string;
  fileCount: number;
  folderCount: number;
  warnings: string[];
  savedAt: string;
}

export interface VaultWatchStartRequest {
  mapId: string;
  vaultPath: string;
  modelAlias?: string | null;
  debounceMs?: number;
  importOptions?: VaultImportOptions;
  exportOptions?: VaultExportOptions;
}

export interface VaultWatchStopRequest {
  mapId: string;
}

export type VaultWatchEventType =
  | "watch-started"
  | "watch-stopped"
  | "vault-to-m3e"
  | "m3e-to-vault"
  | "watch-error";

export interface VaultWatchEvent {
  type: VaultWatchEventType;
  mapId: string;
  vaultPath: string;
  timestamp: string;
  detail?: string;
}

export interface VaultWatchStatus {
  ok: true;
  mapId: string;
  vaultPath: string;
  integrationMode: "obsidian-live";
  sourceOfTruth: "vault-md";
  running: boolean;
  lastInboundAt: string | null;
  lastOutboundAt: string | null;
  lastError: string | null;
}

export interface AiFeatureStatus {
  available: boolean;
  promptConfigured: boolean;
}

export interface AiStatusResponse {
  ok: true;
  enabled: boolean;
  configured: boolean;
  provider: string | null;
  gateway?: "none" | "litellm";
  transport: LinearTransformTransport;
  model: string | null;
  activeModelAlias?: string | null;
  availableModelAliases?: string[];
  endpoint: string | null;
  message: string;
  features: Record<string, AiFeatureStatus>;
}

// ---------------------------------------------------------------------------
// Cloud Sync Transport
// ---------------------------------------------------------------------------

export interface PushResult {
  ok: boolean;
  savedAt: string;
  mapId: string;
  forced: boolean;
  conflict?: boolean;
  cloudSavedAt?: string | null;
  cloudMapVersion?: number;
  remoteState?: AppState;
  error?: string;
}

export interface PullResult {
  ok: boolean;
  version: number;
  savedAt: string;
  state: AppState;
  mapId: string;
  mapVersion?: number;
  error?: string;
}

export interface SyncStatus {
  ok: boolean;
  enabled: boolean;
  mode: string;
  mapId: string;
  exists: boolean;
  cloudSavedAt: string | null;
  cloudMapVersion?: number | null;
  lastSyncedAt: string | null;
}

export interface CloudSyncTransport {
  readonly mode: string;
  push(mapId: string, map: SavedMap, baseSavedAt: string | null, force: boolean, baseMapVersion?: number | null): Promise<PushResult>;
  pull(mapId: string): Promise<PullResult>;
  status(mapId: string): Promise<SyncStatus>;
}

// ---------------------------------------------------------------------------
// Flash Ingest Pipeline
// ---------------------------------------------------------------------------

export type FlashSourceType = "text" | "markdown";

export type FlashDraftStatus = "pending" | "approved" | "partial" | "rejected";

export interface DraftNode {
  tempId: string;
  parentTempId: string | null;
  text: string;
  details: string;
  note: string;
  confidence: number;
  sourceRef: string;
  attributes: Record<string, string>;
}

export interface StructuredDraft {
  nodes: DraftNode[];
  suggestedParentId: string | null;
}

export interface FlashDraft {
  id: string;
  mapId: string;
  sourceType: FlashSourceType;
  sourceRef: string;
  title: string;
  extractedText: string;
  structured: StructuredDraft;
  status: FlashDraftStatus;
  approvedNodeIds: string[] | null;
  createdAt: string;
  updatedAt: string;
}

export interface FlashIngestRequest {
  mapId: string;
  sourceType: FlashSourceType;
  content: string;
  options?: {
    maxDepth?: number;
    targetNodeId?: string;
  };
}

export interface FlashIngestBatchRequest {
  items: FlashIngestRequest[];
}

export interface FlashApproveRequest {
  mode: "all" | "partial";
  selectedNodeIds?: string[];
  targetParentId?: string;
  edits?: Record<string, { text?: string; details?: string; note?: string }>;
}

export interface AiSubagentRequest {
  mapId: string;
  scopeId: string;
  provider?: string | null;
  modelAlias?: string | null;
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

export interface AiSubagentSuccessResponse {
  ok: true;
  subagent: string;
  provider: string;
  transport: LinearTransformTransport;
  model: string;
  resolvedModelAlias?: string | null;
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
