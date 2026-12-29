"use strict";

import { isCertainty } from "../shared/record_model/certainty";
import fs from "fs";
import path from "path";
import { createHash, randomUUID } from "crypto";
import type http from "http";
import type { AppState, GraphLink, SavedMap, SurfaceKind, TreeNode } from "../shared/types";
import { parseMapPath, resolveNodePath } from "../shared/path_resolve";
import { parseIndentedTextToNodes } from "./indented_text_parser";
import { edgeDetailsBody, edgeDetailsTitle, reifiedNodeId, reifyEdge, ReifyEdgeError, LINK_DETAILS_ATTRIBUTE, REIFIED_EXTENSION } from "../shared/edge_details";
export { LINK_DETAILS_ATTRIBUTE } from "../shared/edge_details";
import { RapidMvpModel } from "./rapid_mvp";
import { awaitDurableCommit, commitMapCommand, readCommittedCommand, type StoredCommand } from "./map_commit";
import { storedCommandFromLine } from "./record_store/legacy_api";
import { diffState, type RecordChange } from "../shared/map_changes";
import { assignOrderKeys, isOrderKey, keysBetween } from "../shared/record_model/order_key";
import { activeRecordStore } from "./record_store/active";
import type { NodeChoice } from "./record_store/bands";
import { applyDelete, type DeleteOperation } from "./record_store/operations";
import { PROVENANCE_LIMIT, type Provenance, type ProvenanceItem } from "./record_store/provenance";
import { accountForConnection } from "./sync/issuer";
import { MIN_SEQ_TIMEOUT_CODE, minSeqTimeoutMs, waitForAppliedSeq } from "./sync/min_seq";
import { isTailscaleHttpsOrigin } from "./remote_access";
import { readMcpCypher } from "./mcp_cypher_read";
import { edgeScopeRootOf, isScopeRootNode } from "../shared/scope_plane";
import { EDGE_LABEL_ATTRIBUTE } from "../shared/record_model/to_snapshot";
import { MINDMAP_PROPERTIES, type MindmapProperty } from "./mindmap_output";
import { carriesExtensionName, extensionsAfter, extensionsListError, fillRequiredDefaults, parseExtensionRef } from "../shared/record_model/extensions";
import { SigmaContext, evaluateDerived, sigmaRange, type SigmaTypeDef } from "../shared/derived_values";
import { TASK_ASSIGNEE_EXTENSIONS, TASK_ATTR, TASK_WAITING_SIGMA, carriesTask, isTaskOverdue, localDateFromDue, parseAssignee } from "../shared/task_node";
import { carriesTaskList, isTaskOrder, isTaskOver, orderTasks, tasksBelow } from "../shared/task_order";
import { TEXT_FIELD_DEFS, fieldText, textField } from "./mcp_field_text";
import { BUILTIN_SIGMA_TYPES } from "../shared/money_card";
import { selectLaneSurface } from "../shared/lane_view";
import { MCP_SURFACE_VIEWS, surfaceLayoutForKind } from "../shared/surface_layout";
import { isBlobRef, type BlobRef } from "../shared/blob_ref";
import { IMAGE_EXTENSION, THUMB_SIDE, writeImage, type ImageMeta } from "../shared/image_node";
import { imageMetaOf } from "./blob/accept_image";
import { blobStoreFor, type BlobStore } from "./blob/blob_store";
import { currentDataDir } from "./data_dir";
import { inParallel } from "../shared/in_parallel";
import { MAX_EXPORT_BYTES, McpExports } from "./mcp_exports";
import { imageEntries } from "./mcp_image_files";
import type { JournalLine, RecordWorkspaceStore } from "./record_store/store";
import { FORBIDDEN_RELATION_TYPES } from "../shared/scope_constraints";
import type { OrreryActorFocus } from "../shared/orrery_seam_interface";
import type { McpFocusBinding, McpFocusCaller } from "./mcp_focus";

const TOOLS = ["m3e_context", "m3e_get", "m3e_cypher", "m3e_create", "m3e_update", "m3e_delete", "m3e_feedback"];
const DOCUMENTS = ["glossary", "data-model", "map-manager", "operations", "mindmap-format"].map((name) => `m3e://docs/${name}`);
const MAX_CONTEXTS = 256;
const MAX_EVENTS = 256;
const MAX_BATCH = 1000;
const MAX_IMAGES = 100;
const MAX_TEXT = 32_000;
const CONTEXT_TTL = 8 * 60 * 60 * 1000;
const JOURNAL_PAGE_SIZE = 64;
const JOURNAL_PAGE_BYTES = 120_000;
/** Records a participation remembers having been shown, newest kept (provenance, Database_Spec 6). */
const READ_SET_LIMIT = 10_000;
type Args = Record<string, unknown>;
/** A map that this call has already read. */
type ReadMap = { mapId: string; doc: SavedMap };
type Ref = { mapId: string; nodeId: string; kind: "map" | "scope" | "node"; uri: string; name: string; ancestors: string[] };
type Event = { cursor: number; type: string; message: string; [key: string]: unknown };
type Context = {
  id: string; dbPath: string; focus: Ref | null; subscriptions: Map<string, Ref>;
  baseline: Map<string, SavedMap>; observed: Map<string, SavedMap | null>; invalidated: boolean;
  events: { event: Event; bytes: number }[]; eventBytes: number; cursor: number; touched: number; listeners: Set<(event: Event) => void>;
  binding?: McpFocusBinding;
  auxiliary?: boolean;
  expiration?: ReturnType<typeof setTimeout>;
  /**
   * Read set: the records (rk) this participation was shown, at the rev it saw, oldest first.
   * Kept only on a store in Neo4j; SQLite has no record keys.
   */
  readSet: Map<string, number>;
  /** Sequence numbers of this participation's own commits: a record it rewrote is still what it read. */
  ownSeqs: Set<number>;
};
const WRITE_TOOLS = new Set(["m3e_create", "m3e_update", "m3e_delete"]);
/** Command lines read from Neo4j before a synchronous mutation, keyed by map id and command id. */
type PrefetchedCommand = Map<string, StoredCommand | null>;
type JournalPosition = { seq: number; history: string; anchor: string; map: string };
type MapChange = { before: SavedMap; after: SavedMap; changes: readonly RecordChange[]; seq: number };

export interface M3eMcpServiceOptions {
  dbPath: () => string;
  feedbackDir: () => string;
  onSaved?: (mapId: string, savedAt: string) => void;
  canWrite?: (mapId: string) => string | null;
  /** Where the images of this server are. The blob store of the data directory when omitted. */
  blobs?: () => BlobStore;
}
class McpError extends Error {
  constructor(readonly code: string, message: string) { super(message); }
}
function fail(code: string, message: string): never { throw new McpError(code, message); }
/** A name with a prefix: `prefix:rest` (Database_Spec 3.8). Names made up on the spot use `misc:`. */
export function hasNamePrefix(name: string): boolean { return /^[A-Za-z][A-Za-z0-9_-]*:\S/.test(name); }
function optionalCommandId(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || !value.trim() || value.length > 200) fail("INVALID_ARGUMENT", "command_id must be nonempty text within 200 characters.");
  return value;
}
const DELETE_OPERATIONS = new Set<DeleteOperation>(["oc1", "oc2", "oc3", "oc4"]);

/** Omitted operation keeps the previous meaning: an alias occurrence is OC1, anything else is OC4. */
function resolvedDeleteOperation(value: unknown, node: TreeNode | undefined): DeleteOperation {
  if (value === undefined) return node?.nodeType === "alias" ? "oc1" : "oc4";
  if (typeof value !== "string" || !DELETE_OPERATIONS.has(value as DeleteOperation)) {
    fail("INVALID_ARGUMENT", "operation must be oc1, oc2, oc3 or oc4.");
  }
  return value as DeleteOperation;
}

/** Reads a node's certainty (Database_Spec 3.2): an alias reads the entity it points at; a broken alias reads -1. */
function certaintyRead(nodes: Record<string, { certainty?: number; nodeType?: string; targetNodeId?: string }>, node: { certainty?: number; nodeType?: string; targetNodeId?: string }): number {
  if (node.nodeType === "alias") return (node.targetNodeId ? nodes[node.targetNodeId]?.certainty : undefined) ?? -1;
  return node.certainty ?? -1;
}

/** Sets a node's certainty (Database_Spec 3.2). An alias has none of its own; -1 is stored as absent. */
function setCertainty(node: TreeNode, value: unknown): void {
  if (!isCertainty(value)) fail("INVALID_ARGUMENT", "certainty must be an integer from -1 to 100.");
  if (node.nodeType === "alias") fail("INVALID_OPERATION", "An alias has no certainty of its own; set it on the entity the alias points at.");
  if (value === -1) delete node.certainty; else node.certainty = value;
}

function commandIntent(tool: string, args: Args): string {
  if (tool === "m3e_delete") return "delete";
  if (tool === "m3e_update") {
    if (args.kind === "move") return "reparent";
    if (args.kind === "scopen") return "scopen";
    if (args.kind === "unscopen") return "unscopen";
    if ((args.attributes !== undefined || args.certainty !== undefined || args.extensions !== undefined) && args.text === undefined) return "set-attribute";
    return "rename";
  }
  if (args.kind === "copy") return "clone";
  return "assert";
}
function object(value: unknown): Args {
  if (!value || typeof value !== "object" || Array.isArray(value)) fail("INVALID_ARGUMENT", "Arguments must be an object.");
  return value as Args;
}
function recordKind(value: unknown, kind: string): boolean {
  return value !== null && typeof value === "object" && (value as Args).kind === kind;
}
function journalHash(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}
function journalAnchor(line: JournalLine): string {
  return journalHash([line.seq, line.mapId, line.commandId, line.changesHash, line.committedAt, line.ops]);
}
function changedContentNodes(changes: readonly RecordChange[]): Set<string> {
  const nodes = new Set<string>();
  for (const change of changes) {
    if (change.kind === "node" && change.op === "update") nodes.add(change.key[0]);
    if (change.kind === "attribute" && change.key[0] === "node") nodes.add(change.key[1]);
  }
  return nodes;
}
function reparentedNodes(changes: readonly RecordChange[]): Set<string> {
  return new Set(changes.filter(change => change.kind === "edge" ||
    (change.kind === "node" && change.op === "update")).map(change => change.key[0]));
}
function str(value: unknown, label: string, max = MAX_TEXT): string {
  if (typeof value !== "string" || !value.trim() || value.length > max) fail("INVALID_ARGUMENT", `${label} must be nonempty text within ${max} characters.`);
  return value;
}
function fields(args: Args, allowed: string[]): void {
  if (Object.keys(args).some((key) => !allowed.includes(key))) fail("INVALID_ARGUMENT", "An unsupported argument was supplied.");
}
function page(args: Args, key = "offset", defaultValue = 0, max = Number.MAX_SAFE_INTEGER): number {
  const value = args[key] ?? defaultValue;
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0 || value > max) fail("INVALID_ARGUMENT", `${key} is outside the supported range.`);
  return value;
}
function copy<T>(value: T): T { return JSON.parse(JSON.stringify(value)) as T; }
function name(node: TreeNode): string { return (node.aliasLabel || node.text || "Untitled").slice(0, 240); }
function publicRef(ref: Ref | null): {uri: string; name: string; kind: string} | null {
  return ref ? { uri: ref.uri, name: ref.name, kind: ref.kind } : null;
}
function mapUri(id: string): string { return `m3e://maps/${encodeURIComponent(id)}`; }
function nodeUri(mapId: string, nodeId: string): string { return `${mapUri(mapId)}/nodes/${encodeURIComponent(nodeId)}`; }
function linkUri(mapId: string, linkId: string): string { return `${mapUri(mapId)}/links/${encodeURIComponent(linkId)}`; }
/** GraphLinks are addressed by their own URI; they are never node targets. */
export function parseLinkUri(value: unknown): { mapId: string; linkId: string } | null {
  const match = typeof value === "string" ? /^m3e:\/\/maps\/([^/?#]+)\/links\/([^/?#]+)$/.exec(value.trim()) : null;
  if (!match) return null;
  try { return { mapId: decodeURIComponent(match[1]!), linkId: decodeURIComponent(match[2]!) }; }
  catch { return fail("INVALID_TARGET", "The resource URI has invalid escaping."); }
}
const LINK_DIRECTIONS = ["none", "forward", "backward", "both"];
const CONTENT_FIELDS = ["details", "text", "extensions", "attributes", "certainty", "style", "edge_label"];

/** Σ values (Database_Spec 9.1) are read-only: computed from the state, never written. */
function sigmaContextOf(state: AppState): SigmaContext {
  const workspace = (state.extensionDefs ?? []) as unknown as SigmaTypeDef[];
  const known = new Set(workspace.map((def) => `${def.name}@${def.version}`));
  return new SigmaContext([...workspace, ...BUILTIN_SIGMA_TYPES.filter((def) => !known.has(`${def.name}@${def.version}`))]);
}

function derivedOf(state: AppState, id: string): { derived?: ReturnType<typeof evaluateDerived> } {
  const derived = evaluateDerived(state, sigmaContextOf(state), id);
  return Object.keys(derived).length ? { derived } : {};
}
function refFor(mapId: string, state: AppState, nodeId: string, kind?: Ref["kind"], withAncestors = true): Ref {
  const node = state.nodes[nodeId];
  if (!node) fail("TARGET_NOT_FOUND", "The requested node no longer exists.");
  const type = kind ?? (nodeId === state.rootId ? "map" : node.nodeType === "folder" ? "scope" : "node");
  const ancestors: string[] = [];
  let parent = withAncestors ? node.parentId : null;
  while (parent && state.nodes[parent] && !ancestors.includes(parent)) {
    ancestors.push(parent); parent = state.nodes[parent]!.parentId;
  }
  return { mapId, nodeId, kind: type, name: name(node), uri: type === "map" ? mapUri(mapId) : `${mapUri(mapId)}/${type === "scope" ? "scopes" : "nodes"}/${encodeURIComponent(nodeId)}`, ancestors };
}
function saved(db: string, mapId: string): SavedMap {
  try { return RapidMvpModel.loadSavedMapFromSqlite(db, mapId); }
  catch { return fail("MAP_NOT_FOUND", "The requested map is unavailable."); }
}
const savedRevisions = new WeakMap<SavedMap, string>();
function revision(doc: SavedMap): string {
  let value = savedRevisions.get(doc);
  if (value === undefined) { value = RapidMvpModel.savedRevision(doc); savedRevisions.set(doc, value); }
  return value;
}
function rawModel(state: AppState): RapidMvpModel {
  const model = new RapidMvpModel();
  model.state = copy(state);
  // The model lives for one call and nothing undoes it: no copy of the map before each change.
  model._pushHistory = () => {};
  return model;
}
function descendants(state: AppState, root: string): string[] {
  const model = rawModel(state);
  // Core validates stored data before callers traverse it.
  if (model.validate().length) fail("INVALID_STATE", "The saved map does not satisfy the Core invariants.");
  return model.queryNodeIds(root);
}
function bounded<T>(items: T[], offset: number, limit: number): { items: T[]; next: number | null } {
  const result: T[] = [];
  let bytes = 0;
  for (const item of items.slice(offset, offset + limit)) {
    const size = Buffer.byteLength(JSON.stringify(item));
    if (bytes + size > 240_000) break;
    result.push(item); bytes += size;
  }
  return { items: result, next: offset + result.length < items.length ? offset + result.length : null };
}

const FORMATS = ["MF-T", "MF-L", "MF-MM", "MF-ME", "MF-MS", "MF-M", "json"];
const STATE_OPTIONS = ["depth", "scope_depth", "stop_at_collapsed", "format", "properties"];

type WalkEntry = { id: string; depth: number; scopeDepth: number; scopeRoot: string; incomingScope: string; order: number };

function walkState(state: AppState, ref: Ref, depth: number, scopeDepth: number, stopAtCollapsed: boolean): WalkEntry[] {
  const incoming = edgeScopeRootOf(state.nodes, state.rootId, ref.nodeId);
  const scopeRoot = ref.kind === "node" ? incoming : ref.nodeId;
  if (!scopeRoot) fail("INVALID_STATE", "The target has no valid scope.");
  const stack: WalkEntry[] = [{ id: ref.nodeId, depth: 0, scopeDepth: 0, scopeRoot, incomingScope: incoming, order: 0 }];
  const entries: WalkEntry[] = [];
  const visited = new Set<string>();
  for (let entry = stack.pop(); entry; entry = stack.pop()) {
    const node = state.nodes[entry.id];
    if (!node || visited.has(entry.id)) fail("INVALID_STATE", "The selected parent edges do not form a tree.");
    entries.push(entry);
    visited.add(entry.id);
    if (entry.depth >= depth || (stopAtCollapsed && node.collapsed === true)) continue;
    const opensScope = isScopeRootNode(state.rootId, node);
    for (let order = node.children.length - 1; order >= 0; order--) {
      const childId = node.children[order]!;
      const child = state.nodes[childId];
      if (!child || child.parentId !== node.id) fail("INVALID_STATE", "The selected parent edges do not form a tree.");
      const onOutside = child.edgeOutsideScope === true && node.id !== state.rootId;
      const childScope = opensScope && !onOutside ? node.id : entry.incomingScope;
      const crossings = entry.scopeDepth + (entry.scopeRoot === childScope ? 0 : 1);
      if (crossings <= scopeDepth) {
        stack.push({ id: childId, depth: entry.depth + 1, scopeDepth: crossings, scopeRoot: childScope, incomingScope: childScope, order });
      }
    }
  }
  return entries;
}

// Page before constructing detailed records. If a single item exhausts the byte
// budget, return an error instead of a cursor which will keep returning itself.
function readPage<T, R>(items: T[], offset: number, limit: number, project: (item: T) => R, exact = false) {
  const slice = items.slice(offset, offset + limit).map(project);
  const { items: pageItems } = bounded(slice, 0, limit);
  if ((slice.length && !pageItems.length) || (exact && pageItems.length !== slice.length)) {
    fail("RESPONSE_TOO_LARGE", "This page exceeds the response budget. Lower limit or request fewer properties.");
  }
  const paid = offset + pageItems.length;
  return { items: pageItems, next: paid < items.length ? paid : null };
}

type ScopePayloadEntry = { kind: "linear_note" | "annotation" | "scope" | "surface"; key: string; value: unknown };
/** Read only records owned by the selected scope nodes; surfaces may contain unrelated view entries. */
function scopePayload(state: AppState | undefined, selected: Set<string>): ScopePayloadEntry[] {
  if (!state) return [];
  const entries: ScopePayloadEntry[] = [];
  const scopeIds = new Set<string>();
  for (const id of selected) {
    if (id === state.rootId || state.nodes[id]?.nodeType === "folder") { scopeIds.add(id); scopeIds.add(`scope:${id}`); }
  }
  for (const [key, value] of Object.entries(state.scopes ?? {})) {
    if (!scopeIds.has(key) && !scopeIds.has(value.id) && !(Array.isArray(value.rootNodeIds) && value.rootNodeIds.some((id) => selected.has(id)))) continue;
    scopeIds.add(key); scopeIds.add(value.id);
    entries.push({ kind: "scope", key, value });
  }
  for (const [key, value] of Object.entries(state.linearNotesByScope ?? {})) {
    if (selected.has(key) || scopeIds.has(key)) entries.push({ kind: "linear_note", key, value });
  }
  for (const [key, value] of Object.entries(state.annotations ?? {})) {
    if ((value.scopeId && (selected.has(value.scopeId) || scopeIds.has(value.scopeId))) || (!value.scopeId && selected.has(state.rootId))) entries.push({ kind: "annotation", key, value });
  }
  for (const [key, value] of Object.entries(state.surfaces ?? {})) {
    if (!scopeIds.has(value.scopeId)) continue;
    entries.push({ kind: "surface", key, value: { ...value, ...(value.nodeViews ? { nodeViews: Object.fromEntries(Object.entries(value.nodeViews).filter(([id]) => selected.has(id))) } : {}) } });
  }
  return entries;
}

/** Session-local participation around the existing Rapid Core and SQLite storage. */
export class M3eMcpService {
  private readonly focusListeners = new Set<(actorId: string, contextId: string, focus: OrreryActorFocus | null) => void>();
  private readonly contexts = new Map<string, Context>();
  private readonly exports = new McpExports();
  /** Set only for the synchronous `call` that follows a Neo4j prefetch. Absent means "not prefetched". */
  private prefetchedCommands: PrefetchedCommand | null = null;
  /** The image that an entry of a call names, as this server's own store has it. */
  private readonly images = new WeakMap<object, ImageMeta>();
  private pendingAnnouncements: (() => void)[] | null = null;
  private publishedStore: RecordWorkspaceStore | null = null;
  private readonly publishedRevisions = new Map<string, string>();
  constructor(private readonly options: M3eMcpServiceOptions) {}

  private commandKey(mapId: string, commandId: string): string {
    return `${mapId}\0${commandId}`;
  }

  /** `undefined` when this call did not prefetch. `null` when Neo4j has no such Command. */
  private prefetchedCommand(mapId: string, commandId: string): StoredCommand | null | undefined {
    const cache = this.prefetchedCommands;
    if (!cache) return undefined;
    return cache.get(this.commandKey(mapId, commandId)) ?? null;
  }

  subscribeFocus(listener: (actorId: string, contextId: string, focus: OrreryActorFocus | null) => void): () => void {
    this.focusListeners.add(listener);
    return () => { this.focusListeners.delete(listener); };
  }
  private emitFocus(context: Context, focus: Ref | null): void {
    if (!context.binding || context.auxiliary) return;
    const target = focus && { mapId: focus.mapId, nodeId: focus.nodeId };
    for (const listener of this.focusListeners) {
      try { listener(context.binding.actorId, context.id, target); } catch { /* observation does not own participation */ }
    }
  }
  private removeContext(context: Context): void {
    this.contexts.delete(context.id);
    clearTimeout(context.expiration);
    this.emitFocus(context, null);
  }
  private scheduleExpiry(context: Context): void {
    context.expiration = setTimeout(() => {
      if (context.dbPath !== this.options.dbPath() || Date.now() - context.touched >= CONTEXT_TTL) this.removeContext(context);
      else this.scheduleExpiry(context);
    }, Math.max(1, context.touched + CONTEXT_TTL - Date.now()));
    context.expiration.unref();
  }
  private context(id: unknown, caller?: McpFocusCaller): Context {
    const key = str(id, "context_id", 100);
    const context = this.contexts.get(key);
    if (!context || context.dbPath !== this.options.dbPath() || Date.now() - context.touched >= CONTEXT_TTL) {
      if (context) this.removeContext(context);
      fail("CONTEXT_EXPIRED", "Participation has ended or expired. Enter the map again.");
    }
    if (context.binding !== caller?.binding) fail("CONTEXT_SESSION_MISMATCH", "This participation belongs to another connection.");
    context.touched = Date.now();
    return context;
  }
  private checkBindingMap(binding: McpFocusBinding | undefined, mapId: string): void {
    if (binding && binding.mapId !== mapId) fail("BINDING_MAP_MISMATCH", "This connection is bound to a different map.");
  }
  private resolve(target: unknown, existing?: ReadMap): { ref: Ref; doc: SavedMap } {
    const value = str(target, "target", 4096).trim();
    const uri = /^m3e:\/\/maps\/([^/?#]+)(?:\/(scopes|nodes)\/([^/?#]+))?$/.exec(value);
    if (uri) {
      let mapId: string; let nodeId: string | undefined;
      try { mapId = decodeURIComponent(uri[1]!); nodeId = uri[3] ? decodeURIComponent(uri[3]) : undefined; }
      catch { return fail("INVALID_TARGET", "The resource URI has invalid escaping."); }
      const doc = existing?.mapId === mapId ? existing.doc : saved(this.options.dbPath(), mapId);
      const id = nodeId ?? doc.state.rootId;
      const ref = refFor(mapId, doc.state, id);
      if (uri[2] === "scopes" && id !== doc.state.rootId && doc.state.nodes[id]!.nodeType !== "folder") fail("SCOPE_NOT_FOUND", "The requested scope boundary no longer exists.");
      return { ref, doc };
    }
    const match = /^M:\(([^)]*)\)(?:\s*>?\s*(.*))?$/i.exec(value);
    if (!match) fail("INVALID_TARGET", "Use an M3E resource URI or a canonical M:(map name)> path.");
    const maps = RapidMvpModel.listMaps(this.options.dbPath(), { includeArchived: true }).filter((map) => map.label === match[1]);
    if (maps.length !== 1) fail(maps.length ? "PATH_AMBIGUOUS" : "MAP_NOT_FOUND", maps.length ? "More than one map has that name. Select its resource URI." : "No map has that name.");
    const doc = existing?.mapId === maps[0]!.id ? existing.doc : saved(this.options.dbPath(), maps[0]!.id);
    if (!match[2]?.trim()) return { ref: refFor(maps[0]!.id, doc.state, doc.state.rootId), doc };
    const parsed = parseMapPath(value);
    if (!parsed) fail("INVALID_TARGET", "The node path is empty.");
    const result = resolveNodePath(doc.state, parsed.segments);
    if (!result.ok) fail(result.error.code, result.error.message);
    return { ref: refFor(maps[0]!.id, doc.state, result.nodeId), doc };
  }
  private emit(context: Context, type: string, message: string, data: Args = {}): void {
    const event: Event = { cursor: ++context.cursor, type, message, ...data, focus: publicRef(context.focus), requires_refocus: context.invalidated };
    const bytes = Buffer.byteLength(JSON.stringify(event));
    context.events.push({ event, bytes });
    context.eventBytes += bytes;
    while (context.events.length > MAX_EVENTS || (context.events.length > 1 && context.eventBytes > 240_000)) {
      context.eventBytes -= context.events.shift()!.bytes;
    }
    for (const listener of context.listeners) { try { listener(event); } catch { context.listeners.delete(listener); } }
  }
  private reconcile(context: Context, mapId: string, doc: SavedMap | null, ownChange = false,
    delta?: { before: string; touched: Set<string> | null }): void {
    const nextRevision = doc ? revision(doc) : "deleted";
    const lastObserved = context.observed.get(mapId);
    const observed = lastObserved ? revision(lastObserved) : lastObserved === null ? "deleted" : undefined;
    if (observed === nextRevision) return;
    context.observed.set(mapId, doc);
    const previous = context.baseline.get(mapId);
    const watched = new Map([...context.subscriptions.values(), ...(context.focus ? [context.focus] : [])]
      .filter(ref => ref.mapId === mapId).map(ref => [ref.uri, ref]));
    const touched = delta && observed === delta.before ? delta.touched : null;
    const affected = ownChange ? [] : [...watched.values()]
      .filter(ref => touched ? touched.has(ref.nodeId) : this.scopeChanged(ref, lastObserved?.state, doc?.state)).map(ref => ref.uri);
    if (doc && previous && !ownChange && affected.length === 0 && observed === revision(previous)) {
      // Keep an unrelated change from invalidating this context's write revision.
      context.baseline.set(mapId, doc);
    }
    let invalidated = false;
    if (context.focus?.mapId === mapId) {
      const old = context.focus;
      const node = doc?.state.nodes[old.nodeId];
      if (!node || (old.kind === "scope" && old.nodeId !== doc?.state.rootId && node.nodeType !== "folder")) {
        const ancestor = old.ancestors.find((id) => doc?.state.nodes[id] && (old.kind !== "scope" || id === doc.state.rootId || doc.state.nodes[id]!.nodeType === "folder"));
        context.focus = ancestor && doc ? refFor(mapId, doc.state, ancestor) : null;
        context.invalidated = true; invalidated = true;
        this.emitFocus(context, null);
        this.emit(context, "focus_invalidated", "The focused boundary disappeared. Re-evaluate and explicitly focus a surviving target before writing.", { map_uri: mapUri(mapId), affected_uri: old.uri, revision: nextRevision, affected_resources: affected });
      } else if (doc) context.focus = refFor(mapId, doc.state, old.nodeId, old.kind);
    }
    for (const [uri, ref] of context.subscriptions) {
      if (ref.mapId !== mapId) continue;
      const node = doc?.state.nodes[ref.nodeId];
      if (!node || (ref.kind === "scope" && ref.nodeId !== doc?.state.rootId && node.nodeType !== "folder")) {
        context.subscriptions.delete(uri);
        this.emit(context, "subscription_invalidated", "A subscribed boundary disappeared.", { map_uri: mapUri(mapId), affected_uri: uri, revision: nextRevision });
      } else if (doc) context.subscriptions.set(uri, refFor(mapId, doc.state, ref.nodeId, ref.kind));
    }
    if (!invalidated && affected.length) {
      this.emit(context, "map_changed", "The subscribed scope changed. Read the relevant state before writing.", {
        map_uri: mapUri(mapId), revision: nextRevision, affected_resources: affected, requires_read: true,
      });
    }
  }

  private touchedAncestors(change: MapChange): Set<string> | null {
    const nodes = new Set<string>();
    const links = new Set<string>();
    for (const patch of change.changes) {
      if (patch.kind === "node" || patch.kind === "edge") nodes.add(patch.key[0]!);
      else if (patch.kind === "graph-link") links.add(patch.key[0]!);
      else if (patch.kind === "attribute") {
        (patch.key[0] === "node" ? nodes : links).add(patch.key[1]!);
      } else return null; // Scope payload has its own ownership rules.
    }
    const result = new Set<string>();
    for (const state of [change.before.state, change.after.state]) {
      const seen = new Set<string>();
      const include = (id: string) => {
        let cursor: string | null = id;
        while (cursor && !seen.has(cursor)) {
          seen.add(cursor);
          result.add(cursor);
          cursor = state.nodes[cursor]?.parentId ?? null;
        }
      };
      for (const id of nodes) include(id);
      for (const id of links) {
        const link = state.links?.[id];
        if (link) { include(link.sourceNodeId); include(link.targetNodeId); }
      }
    }
    return result;
  }

  private scopeChanged(ref: Ref, before?: AppState, after?: AppState): boolean {
    if (!before?.nodes[ref.nodeId] || !after?.nodes[ref.nodeId]) return true;
    const relevant = new Set<string>();
    for (const state of [before, after]) {
      const nodes = walkState(state, ref, Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER, false);
      for (const { id } of nodes) relevant.add(id);
    }
    for (const id of relevant) {
      if (JSON.stringify(before.nodes[id]) !== JSON.stringify(after.nodes[id])) return true;
    }
    const links = (state: AppState) => Object.values(state.links ?? {})
      .filter(link => relevant.has(link.sourceNodeId) || relevant.has(link.targetNodeId));
    return JSON.stringify(links(before)) !== JSON.stringify(links(after)) ||
      JSON.stringify(scopePayload(before, relevant)) !== JSON.stringify(scopePayload(after, relevant));
  }
  /** Called by the server's real change broadcast, never by a polling timer. */
  notifyMapChanged(mapId: string, change?: MapChange): void {
    const store = activeRecordStore();
    if (store !== this.publishedStore) { this.publishedStore = store; this.publishedRevisions.clear(); }
    const publishedRevision = store?.mapChanges.cursor(mapId, store.seq()).revision;
    if (publishedRevision !== undefined && this.publishedRevisions.get(mapId) === publishedRevision) return;
    if (change && store && (!store.hasMap(mapId) || store.revisionOf(mapId) !== String(change.seq))) change = undefined;
    const dbPath = this.options.dbPath();
    let doc: SavedMap | null = change?.after ?? null;
    let loaded = change !== undefined;
    const delta = change && { before: revision(change.before), touched: this.touchedAncestors(change) };
    for (const context of this.contexts.values()) {
      if (context.dbPath !== dbPath) continue;
      if (context.focus?.mapId !== mapId && ![...context.subscriptions.values()].some((ref) => ref.mapId === mapId)) continue;
      if (!loaded) {
        loaded = true;
        try { doc = saved(dbPath, mapId); } catch { /* map deletion */ }
      }
      this.reconcile(context, mapId, doc, false, delta);
    }
    if (publishedRevision !== undefined) this.publishedRevisions.set(mapId, publishedRevision);
  }
  async notifyDurableMapChanged(mapId: string): Promise<void> {
    const store = activeRecordStore();
    const held = await awaitDurableCommit(store);
    if (held.ok && store === activeRecordStore()) this.notifyMapChanged(mapId);
  }

  private announce(mapId: string, doc: SavedMap, change?: MapChange): void {
    const publish = () => {
      this.notifyMapChanged(mapId, change);
      this.options.onSaved?.(mapId, doc.savedAt);
    };
    if (this.pendingAnnouncements) this.pendingAnnouncements.push(publish);
    else publish();
  }
  events(contextId: string, after = 0, caller?: McpFocusCaller): any {
    try {
      const context = this.context(contextId, caller);
      if (!Number.isSafeInteger(after) || after < 0 || after > context.cursor) fail("INVALID_CURSOR", "The event cursor is invalid.");
      const overflow = after < (context.events[0]?.event.cursor ?? 1) - 1;
      return { ok: true, events: context.events.filter(({ event }) => event.cursor > after).map(({ event }) => event), event_cursor: context.cursor, expires_at: this.expires(context), resync_required: overflow, requires_refocus: context.invalidated, focus: publicRef(context.focus) };
    } catch (err) { return this.error(err); }
  }
  listen(contextId: string, listener: (event: Event) => void, caller?: McpFocusCaller): () => void {
    const context = this.context(contextId, caller);
    if (context.listeners.size >= 8) fail("LISTENER_LIMIT", "This participation already has the maximum number of listeners.");
    context.listeners.add(listener);
    return () => context.listeners.delete(listener);
  }
  /** Adds the records shown for these nodes and relation edges to the read set at their current rev. */
  private observe(context: Context, mapId: string, ids: { nodes?: string[]; links?: string[] }): void {
    const store = activeRecordStore();
    if (!store) return;
    for (const { rk, rev } of store.shownRecords(mapId, ids)) {
      context.readSet.delete(rk);
      context.readSet.set(rk, rev);
    }
    for (const rk of context.readSet.keys()) {
      if (context.readSet.size <= READ_SET_LIMIT) break;
      context.readSet.delete(rk);
    }
  }
  /**
   * Provenance of the commit about to be made: the declared sources first, then the read set,
   * newest read first. A record another issuer changed after it was read is left out (what was read
   * is no longer what is there); one this participation rewrote itself stays at the rev it read.
   */
  private provenanceOf(context: Context, declared: Array<{ rk: string; rev: number }>): Provenance {
    const store = activeRecordStore();
    if (!store) return { items: [] };
    const items: ProvenanceItem[] = [];
    const seen = new Set<string>();
    let truncated = false;
    const push = (item: ProvenanceItem): void => {
      if (seen.has(item.rk)) return;
      if (items.length === PROVENANCE_LIMIT) { truncated = true; return; }
      seen.add(item.rk);
      items.push(item);
    };
    for (const { rk, rev } of declared) push({ mode: "declared", rk, rev });
    const current = store.revsOf(context.readSet.keys());
    for (const [rk, rev] of [...context.readSet].reverse()) {
      const now = current.get(rk);
      if (now === undefined || (now !== rev && !context.ownSeqs.has(now))) continue;
      push({ mode: "observed", rk, rev });
    }
    return truncated ? { items, truncated: true } : { items };
  }
  private summary(context: Context): Args {
    const focus = context.focus;
    const doc = focus ? context.baseline.get(focus.mapId) : null;
    return {
      context_id: context.id, revision: doc ? revision(doc) : null, focus: publicRef(focus),
      subscriptions: [...context.subscriptions.values()].map(publicRef), event_cursor: context.cursor, expires_at: this.expires(context),
      requires_refocus: context.invalidated,
    };
  }
  private expires(context: Context): string { return new Date(context.touched + CONTEXT_TTL).toISOString(); }
  private error(err: unknown): Args {
    const recovery: Record<string, string> = {
      REVISION_CONFLICT: "read_state", CONFLICT: "read_state",
      FOCUS_INVALIDATED: "refocus", CONTEXT_EXPIRED: "enter", CONTEXT_REQUIRED: "enter",
      TARGET_NOT_FOUND: "resolve_target", SCOPE_NOT_FOUND: "resolve_target", DATABASE_UNAVAILABLE: "restore_connection",
    };
    const code = err instanceof McpError ? err.code :
      (err as Error)?.message === "REVISION_CONFLICT" ? "REVISION_CONFLICT" : "INVALID_OPERATION";
    const message = err instanceof McpError ? err.message :
      code === "REVISION_CONFLICT" ? "The map changed before commit. Read the focused scope with m3e_get before retrying." :
        "The Core rejected this operation. Review the operation and its target before retrying.";
    return { ok: false, error: { code, message, ...(recovery[code] ? { recovery: recovery[code] } : {}) } };
  }
  /**
   * `m3e_get` may name `minSeq`. The read waits until the journal and, when an engine is
   * attached, the engine have applied it. `call` stays synchronous and does not wait.
   */
  async callAsync(tool: string, input: unknown, caller?: McpFocusCaller): Promise<any> {
    if (tool === "m3e_cypher") {
      if (caller) return this.error(new McpError("BINDING_MAP_REQUIRED", "Workspace-wide queries are unavailable on a map-bound connection."));
      return readMcpCypher(input);
    }
    const store = activeRecordStore();
    if (tool === "m3e_get" && store && recordKind(input, "created")) {
      try {
        const args = object(input);
        if (args.context_id !== undefined) this.context(args.context_id);
        const { mapId, commandId } = this.createdQuery(args);
        const line = await store.readCommittedCommand(mapId, commandId);
        if (activeRecordStore() !== store) fail("STALE_WORKSPACE", "The active workspace changed. Retry the request.");
        return this.createdResult(mapId, line ? storedCommandFromLine(mapId, line) : null, args);
      } catch (error) { return this.error(error); }
    }
    if (tool === "m3e_get" && input !== null && typeof input === "object") {
      const minSeq = (input as Args).minSeq;
      if (minSeq !== undefined) {
        if (typeof minSeq !== "number" || !Number.isInteger(minSeq) || minSeq < 0) {
          return { ok: false, error: { code: "INVALID_ARGUMENT", message: "minSeq must be a non-negative integer." } };
        }
        if (minSeq > 0) {
          if (!store) {
            return { ok: false, error: { code: MIN_SEQ_TIMEOUT_CODE, message: "minSeq waits on the record store, which is not open." } };
          }
          const held = await awaitDurableCommit(store);
          if (!held.ok) return { ok: false, error: { code: held.code, message: held.error } };
          const waited = await waitForAppliedSeq(store, minSeq, minSeqTimeoutMs());
          if (!waited.ok) {
            return { ok: false, error: { code: MIN_SEQ_TIMEOUT_CODE, message: "Applied sequence has not reached minSeq." } };
          }
        }
      }
    }
    if (tool === "m3e_get" && recordKind(input, "changes")) {
      try { return await this.readChanges(object(input), store); }
      catch (error) { return this.error(error); }
    }
    if (tool === "m3e_context" && input !== null && typeof input === "object" && (input as Args).after !== undefined) {
      try {
        const args = object(input);
        fields(args, ["action", "target", "after"]);
        if (args.action !== "enter") fail("INVALID_ARGUMENT", "after applies when entering a new participation.");
        const target = this.resolve(args.target);
        const changes = await this.readChanges({ kind: "changes", target: target.ref.uri, after: args.after }, store);
        if (changes.ok !== true) return changes;
        if (changes.resync_required || changes.has_more || (changes.journal_position as JournalPosition).seq !== store?.seq()) {
          return { ok: true, catch_up: changes, requires_enter: true };
        }
        const entered = this.call(tool, { action: "enter", target: target.ref.uri });
        return entered.ok ? { ...entered, catch_up: changes } : entered;
      } catch (error) { return this.error(error); }
    }
    if (tool === "m3e_get" && recordKind(input, "state") && (input as Args).include_journal_position === true) {
      try {
        if (!store) fail("DATABASE_UNAVAILABLE", "Journal resumption requires the Neo4j record store.");
        const held = await awaitDurableCommit(store);
        if (!held.ok) fail(held.code, held.error);
        const seq = store.seq();
        const result = this.call(tool, input);
        if (!result.ok) return result;
        const map = String(result.target.uri).split("/").slice(0, 4).join("/");
        const position = await this.journalPosition(store, map, seq);
        return { ...result, journal_position: position };
      } catch (error) { return this.error(error); }
    }
    if (tool === "m3e_create") await this.readImages(input);
    const writes = WRITE_TOOLS.has(tool);
    this.prefetchedCommands = null;
    if (writes && store && input !== null && typeof input === "object") {
      const args = input as Args;
      const commandId = typeof args.command_id === "string" ? args.command_id : undefined;
      const contextId = typeof args.context_id === "string" ? args.context_id : undefined;
      const context = contextId ? this.contexts.get(contextId) : undefined;
      const focus = context?.binding === caller?.binding ? context?.focus : undefined;
      const cache: PrefetchedCommand = new Map();
      if (commandId && focus) {
        let line: Awaited<ReturnType<typeof store.readCommittedCommand>>;
        try {
          line = await store.readCommittedCommand(focus.mapId, commandId);
        } catch (error) {
          if ((error as { code?: string }).code === "DATABASE_UNAVAILABLE") {
            return { ok: false, error: { code: "DATABASE_UNAVAILABLE", message: (error as Error).message } };
          }
          throw error;
        }
        cache.set(this.commandKey(focus.mapId, commandId), storedCommandFromLine(focus.mapId, line));
      }
      this.prefetchedCommands = cache;
    }
    const announcements: (() => void)[] = [];
    this.pendingAnnouncements = writes && store ? announcements : null;
    let result: ReturnType<M3eMcpService["call"]>;
    try {
      result = this.call(tool, input, caller);
    } finally {
      this.prefetchedCommands = null;
      this.pendingAnnouncements = null;
    }
    if (writes && store && result?.ok) {
      const held = await awaitDurableCommit(store);
      if (!held.ok) return this.error(new McpError(held.code, held.error));
      try { for (const announce of announcements) announce(); }
      catch { return { ...result, warning: "The write was committed. Change notification failed. Read current state if a listener missed it." }; }
    }
    return result;
  }
  /** Read before the write begins, because the write itself never waits. Unusable entries stay out. */
  private async readImages(input: unknown): Promise<void> {
    const entries = imageEntries(input);
    if (entries.length === 0) return;
    const store = this.options.blobs?.() ?? blobStoreFor(currentDataDir());
    const read = new Map<BlobRef, ReturnType<typeof imageMetaOf>>();
    const imageAt = (ref: unknown): ReturnType<typeof imageMetaOf> => {
      if (!isBlobRef(ref)) return Promise.resolve(null);
      if (!read.has(ref)) read.set(ref, imageMetaOf(store, ref));
      return read.get(ref)!;
    };
    await inParallel(entries, 4, async (entry) => {
      const image = await imageAt(entry.blob);
      if (!image || entry.thumb === undefined) { if (image) this.images.set(entry, image); return; }
      const thumb = await imageAt(entry.thumb);
      if (thumb && Math.max(thumb.width, thumb.height) <= THUMB_SIDE) this.images.set(entry, { ...image, thumb: thumb.blob });
    });
  }
  private imageOf(entry: Args): ImageMeta {
    return this.images.get(entry)
      ?? fail("IMAGE_MISSING", "This M3E server does not hold the image. Create image nodes through the M3E MCP connection, which reads the file at the path and sends it first.");
  }
  private async journalPosition(store: RecordWorkspaceStore, map: string, seq: number): Promise<JournalPosition | null> {
    const line = seq ? (await store.readJournalAfter(seq - 1, seq))?.[0] : undefined;
    if (activeRecordStore() !== store) fail("STALE_WORKSPACE", "The active workspace changed. Retry the request.");
    if (seq && !line) return null;
    return { seq, history: journalHash(store.syncIdentity()), anchor: line ? journalAnchor(line) : "", map };
  }
  private async readChanges(args: Args, store: RecordWorkspaceStore | null): Promise<Args> {
    fields(args, ["kind", "target", "context_id", "after"]);
    const context = args.context_id === undefined ? undefined : this.context(args.context_id);
    const { ref, doc } = this.resolve(args.target ?? context?.focus?.uri);
    const after = object(args.after);
    fields(after, ["seq", "history", "anchor", "map"]);
    if (after.seq === undefined) fail("INVALID_ARGUMENT", "after must be a journal position returned by state or changes.");
    const seq = page(after, "seq"), map = mapUri(ref.mapId);
    const resync = (reason: string) => ({ ok: true, resync_required: true, reason, target: publicRef(ref), revision: revision(doc) });
    if (!store) return resync("Journal resumption requires the Neo4j record store.");
    if (after.history !== journalHash(store.syncIdentity()) || after.map !== map || seq > store.seq()) {
      return resync("The supplied position belongs to another map or journal history.");
    }
    const previous = await this.journalPosition(store, map, seq);
    if (!previous || after.anchor !== previous.anchor) return resync("The supplied position is unavailable in the retained journal.");
    const latest = store.seq();
    const lines = await store.readJournalAfter(seq, Math.min(seq + JOURNAL_PAGE_SIZE, latest));
    if (activeRecordStore() !== store) fail("STALE_WORKSPACE", "The active workspace changed. Retry the request.");
    if (lines === null) return resync("The journal cannot supply a continuous range from the supplied position.");
    let position = previous, bytes = 0;
    const commits: Args[] = [];
    const publicKinds = new Set(["node", "attribute", "edge", "graph-link", "scope-setting", "linear-text", "surface", "surface-node-view", "annotation"]);
    for (const line of lines) {
      if (line.mapId === ref.mapId || line.newMapId === ref.mapId) {
        const changes = (line.changes ?? []).filter(change => publicKinds.has(change.kind));
        const commit = { seq: line.seq, committed_at: line.committedAt, ...(line.mapOp ? { map_operation: line.mapOp } : {}), changes,
          requires_read: !!line.mapOp || !line.changes?.length || changes.length < line.changes.length };
        const size = Buffer.byteLength(JSON.stringify(commit));
        if (size > JOURNAL_PAGE_BYTES && position.seq === seq) return resync("A single commit exceeds the MCP change response limit.");
        if (size + bytes > JOURNAL_PAGE_BYTES) break;
        bytes += size;
        commits.push(commit);
      }
      position = { ...previous, seq: line.seq, anchor: journalAnchor(line) };
    }
    return { ok: true, resync_required: false, target: publicRef(ref), changes: commits,
      journal_position: position, has_more: position.seq < latest };
  }
  call(tool: string, input: unknown, caller?: McpFocusCaller): any {
    let context: Context | undefined;
    try {
      const args = object(input);
      if (!TOOLS.includes(tool)) fail("UNKNOWN_TOOL", "This operation is not available.");
      if (tool === "m3e_cypher") fail("ASYNC_REQUIRED", "Cypher requires the asynchronous Neo4j read path.");
      if (args.context_id !== undefined) context = this.context(args.context_id, caller);
      if (tool === "m3e_context") return this.participate(args, context, caller);
      if (tool === "m3e_get") return this.get(args, context, caller?.binding);
      if (tool === "m3e_feedback") return this.feedback(args, context);
      if (!context) fail("CONTEXT_REQUIRED", "Enter a map or scope before writing.");
      return this.mutate(tool, args, context);
    } catch (err) {
      return { ...this.error(err), ...(context ? { context_id: context.id, focus: publicRef(context.focus), requires_refocus: context.invalidated, event_cursor: context.cursor } : {}) };
    }
  }
  private participate(args: Args, context?: Context, caller?: McpFocusCaller): Args {
    fields(args, ["action", "target", "context_id"]);
    const action = str(args.action, "action", 30);
    if (action === "enter") {
      if (context) fail("INVALID_ARGUMENT", "Enter creates a new participation; omit context_id.");
      const { ref, doc } = this.resolve(args.target);
      this.checkBindingMap(caller?.binding, ref.mapId);
      for (const old of this.contexts.values()) if (Date.now() - old.touched >= CONTEXT_TTL) this.removeContext(old);
      if (this.contexts.size >= MAX_CONTEXTS) fail("CONTEXT_LIMIT", "Too many active participations. Leave unused contexts first.");
      context = { id: randomUUID(), dbPath: this.options.dbPath(), focus: ref, subscriptions: new Map([[ref.uri, ref]]), baseline: new Map([[ref.mapId, doc]]), observed: new Map([[ref.mapId, doc]]), invalidated: false, events: [], eventBytes: 0, cursor: 0, touched: Date.now(), listeners: new Set(), readSet: new Map(), ownSeqs: new Set() };
      context.binding = caller?.binding;
      context.auxiliary = caller?.auxiliary;
      this.contexts.set(context.id, context);
      if (context.binding && !context.auxiliary) this.scheduleExpiry(context);
    } else {
      if (!context) fail("CONTEXT_REQUIRED", "Enter a map or scope first.");
      if (action === "leave") {
        this.emit(context, "context_left", "Participation ended.");
        this.removeContext(context);
        return { ok: true, left: true, context_id: context.id };
      }
      if (!["focus", "subscribe", "unsubscribe"].includes(action)) fail("INVALID_ARGUMENT", "Unknown context action.");
      if (action === "unsubscribe") {
        const target = str(args.target, "target", 4096);
        // A deleted subscription may still be explicitly removed by URI.
        const uri = context.subscriptions.has(target) ? target : this.resolve(target).ref.uri;
        context.subscriptions.delete(uri);
      } else {
        const { ref, doc } = this.resolve(args.target);
        this.checkBindingMap(context.binding, ref.mapId);
        if (action === "subscribe" && context.baseline.has(ref.mapId)) this.reconcile(context, ref.mapId, doc);
        if (context.subscriptions.size >= 32 && !context.subscriptions.has(ref.uri)) fail("SUBSCRIPTION_LIMIT", "Use at most 32 subscriptions per participation.");
        if (action === "focus") { context.focus = ref; context.invalidated = false; }
        context.subscriptions.set(ref.uri, ref);
        // Subscribing is not an acknowledgement of stale focus state.
        if (action === "focus" || !context.baseline.has(ref.mapId)) context.baseline.set(ref.mapId, doc);
        context.observed.set(ref.mapId, doc);
      }
    }
    const summary = this.summary(context);
    if (action === "enter" || action === "focus") this.emitFocus(context, context.focus);
    return { ok: true, ...summary, ...(action === "enter" ? { operations: TOOLS, documents: DOCUMENTS } : {}) };
  }
  private get(args: Args, context?: Context, binding?: McpFocusBinding): Args {
    if (args.kind === "export") return this.exportScope(args, context, binding);
    if (args.kind === "tasks") return this.readTasks(args, context, binding);
    if (args.kind === "export_file") {
      fields(args, ["kind", "target"]);
      const exported = this.exports.read(this.exportWorkspace(), str(args.target, "target", 100));
      if (!exported) fail("TARGET_NOT_FOUND", "The export expired or is unavailable in this workspace.");
      return { ok: true, ...exported };
    }
    if (args.kind === "created") {
      const { mapId, commandId } = this.createdQuery(args);
      this.checkBindingMap(binding, mapId);
      return this.createdResult(mapId, readCommittedCommand(this.options.dbPath(), mapId, commandId), args);
    }
    fields(args, ["kind", "target", "context_id", "query", "offset", "limit", "link_offset", "payload_offset", "minSeq", "include_journal_position", ...STATE_OPTIONS]);
    const kind = str(args.kind, "kind", 20);
    const offset = page(args), limit = page(args, "limit", 50, 100);
    if (!limit) fail("INVALID_ARGUMENT", "limit must be positive.");
    if (kind === "maps" || kind === "search") {
      if (args.include_journal_position !== undefined || STATE_OPTIONS.some((key) => args[key] !== undefined)) fail("INVALID_ARGUMENT", "Traversal and format options are supported only when reading state.");
      const query = args.query === undefined ? "" : str(args.query, "query", 200).toLocaleLowerCase();
      const items: Args[] = [];
      const scope = kind === "search" && (args.target || context?.focus) ? this.resolve(args.target ?? context!.focus!.uri) : null;
      if (scope) this.checkBindingMap(binding, scope.ref.mapId);
      for (const map of RapidMvpModel.listMaps(this.options.dbPath())) {
        if (binding && binding.mapId !== map.id) continue;
        if (scope && scope.ref.mapId !== map.id) continue;
        const doc = kind === "search" ? saved(this.options.dbPath(), map.id) : null;
        const selected = scope && doc ? new Set(descendants(doc.state, scope.ref.nodeId)) : null;
        if ((!scope || scope.ref.kind === "map") && (!query || map.label.toLocaleLowerCase().includes(query))) items.push({ uri: mapUri(map.id), name: map.label.slice(0, 240), kind: "map", map_name: map.label.slice(0, 240), node_count: map.nodeCount });
        if (doc) for (const node of Object.values(doc.state.nodes)) {
          if (node.id === doc.state.rootId || (selected && !selected.has(node.id))) continue;
          if (!query || node.text.toLocaleLowerCase().includes(query)) items.push({ ...publicRef(refFor(map.id, doc.state, node.id)), map_name: map.label.slice(0, 240) });
        }
      }
      const result = bounded(items, offset, limit);
      return { ok: true, items: result.items, total: items.length, offset, limit, next_offset: result.next };
    }
    if (kind !== "state") fail("INVALID_ARGUMENT", "Unknown read kind.");
    if (args.include_journal_position !== undefined && typeof args.include_journal_position !== "boolean") {
      fail("INVALID_ARGUMENT", "include_journal_position must be a boolean.");
    }
    if (args.stop_at_collapsed !== undefined && typeof args.stop_at_collapsed !== "boolean") {
      fail("INVALID_ARGUMENT", "stop_at_collapsed must be a boolean.");
    }
    const stopAtCollapsed = args.stop_at_collapsed === true;
    const edgeTarget = parseLinkUri(args.target);
    if (edgeTarget) {
      this.checkBindingMap(binding, edgeTarget.mapId);
      const doc = saved(this.options.dbPath(), edgeTarget.mapId);
      const link = doc.state.links?.[edgeTarget.linkId];
      if (!link) fail("TARGET_NOT_FOUND", "The requested relation edge no longer exists.");
      if (args.format !== undefined && args.format !== "json") fail("INVALID_ARGUMENT", "An individual edge is read as json.");
      const reified = reifiedNodeId(link, doc.state.nodes);
      if (context) {
        this.reconcile(context, edgeTarget.mapId, doc);
        if (!context.invalidated) context.baseline.set(edgeTarget.mapId, doc);
        this.observe(context, edgeTarget.mapId, { nodes: reified ? [reified] : [], links: [link.id] });
      }
      const selected = args.properties;
      const all = selected === undefined || selected === "all";
      if (!all && (!Array.isArray(selected) || selected.some(key => !MINDMAP_PROPERTIES.includes(key as MindmapProperty)))) fail("INVALID_ARGUMENT", "Choose supported property names.");
      const wants = (key: string) => all || (selected as string[]).includes(key);
      const body = edgeDetailsBody(link, doc.state.nodes);
      const extra = reified ? { reified_uri: nodeUri(edgeTarget.mapId, reified) } : {};
      const value = { uri: linkUri(edgeTarget.mapId, link.id), source_uri: nodeUri(edgeTarget.mapId, link.sourceNodeId), target_uri: nodeUri(edgeTarget.mapId, link.targetNodeId),
        ...(all ? link : {}), ...extra,
        ...(wants("details") ? { details: body } : {}),
        ...(wants("attributes") ? { attributes: link.attributes ?? {} } : {}),
        ...(wants("relation_label") ? { label: link.label ?? "" } : {}),
        ...(wants("relation_type") ? { relation_type: link.relationType ?? "" } : {}),
        ...(wants("direction") ? { direction: link.direction ?? "none" } : {}) };
      return { ok: true, target: this.linkRef(edgeTarget.mapId, doc.state, link.id), revision: revision(doc), ...extra, links: [value], nodes: [], total: 0, link_total: 1, ...(context ? { context_id: context.id } : {}) };
    }
    const { ref, doc } = this.resolve(args.target ?? context?.focus?.uri);
    this.checkBindingMap(binding, ref.mapId);
    if (context) {
      this.reconcile(context, ref.mapId, doc);
      if (!context.invalidated) context.baseline.set(ref.mapId, doc);
    }
    const requestedFormat = args.format === undefined ? "json" : str(args.format, "format", 20);
    if (!FORMATS.includes(requestedFormat)) fail("INVALID_ARGUMENT", "Choose MF-T, MF-L, MF-M, MF-MM, MF-ME, MF-MS or json.");
    const format = requestedFormat === "MF-M" ? "MF-MM" : requestedFormat;
    const formatted = format !== "json";
    const selection = args.properties;
    if (selection !== undefined && selection !== "all" &&
      (!Array.isArray(selection) || selection.some((key) => !MINDMAP_PROPERTIES.includes(key as MindmapProperty)))) {
      fail("INVALID_ARGUMENT", "Choose supported property names or the explicit json compatibility option all.");
    }
    if (formatted && selection === "all") fail("INVALID_ARGUMENT", "Use json format with properties all.");
    const detailed = !formatted && (selection === "all" || (selection === undefined && args.format === undefined));
    if (!detailed && args.payload_offset !== undefined) fail("INVALID_ARGUMENT", "Use json format with properties all to read scope payload.");
    const properties = new Set<MindmapProperty>((Array.isArray(selection) ? selection : ["text"]) as MindmapProperty[]);
    const graphical = format === "MF-ME" || format === "MF-MS";
    if (formatted && format !== "MF-T" && [...properties].some((property) =>
      property !== "text" && !(graphical && ["edge_label", "relation_label", "direction"].includes(property)))) {
      fail("INVALID_ARGUMENT", "Use MF-T or json for properties that this diagram format cannot represent.");
    }
    const withName = (reference: ReturnType<typeof publicRef>) => (
      !reference || detailed || properties.has("text") ? reference : { uri: reference.uri, kind: reference.kind }
    );
    const depth = page(args, "depth", Number.MAX_SAFE_INTEGER);
    const scopeDepth = args.scope_depth === "all" ? Number.MAX_SAFE_INTEGER : page(args, "scope_depth");
    const state = doc.state;
    const walk = walkState(state, ref, depth, scopeDepth, stopAtCollapsed);
    const selected = new Set(walk.map((entry) => entry.id));
    const refs = new Map<string, ReturnType<typeof publicRef>>();
    const readRef = (id: string) => {
      if (!refs.has(id)) refs.set(id, publicRef(refFor(ref.mapId, state, id, undefined, false)));
      return refs.get(id)!;
    };
    const clip = (value: string | undefined) => (value ?? "").slice(0, 4000);
    const nodes = readPage(walk, offset, limit, ({ id, scopeRoot, order }) => {
      const node = state.nodes[id]!;
      const parentUri = node.parentId && (!formatted || selected.has(node.parentId)) ? readRef(node.parentId)?.uri ?? null : null;
      const edgeLabel = node.attributes?.[EDGE_LABEL_ATTRIBUTE];
      const children = formatted ? [] : node.children.filter((child) => selected.has(child));
      if (!detailed) {
        const scopeUri = readRef(scopeRoot)?.uri;
        const fields: Partial<Record<MindmapProperty, unknown>> = {};
        for (const property of properties) {
          let value: unknown;
          switch (property) {
            case "text": value = node.text; break;
            case "node_type": value = node.nodeType ?? "text"; break;
            case "certainty": value = certaintyRead(state.nodes, node); break;
            case "scope": value = scopeUri; break;
            case "edge_label": value = parentUri ? edgeLabel : undefined; break;
            case "target_uri": value = node.targetNodeId
              ? `${mapUri(ref.mapId)}/nodes/${encodeURIComponent(node.targetNodeId)}` : undefined; break;
            case "alias_access": value = node.targetNodeId ? node.access ?? "read" : undefined; break;
            case "is_broken": value = node.targetNodeId ? Boolean(node.isBroken) : undefined; break;
            case "details": case "note": case "link": value = node[property] ?? ""; break;
            case "collapsed": value = node.collapsed ?? false; break;
            case "attributes": value = node.attributes ?? {}; break;
            case "extensions": value = node.extensions; break;
            case "derived": { const derived = evaluateDerived(state, sigmaContextOf(state), id); value = Object.keys(derived).length ? derived : undefined; break; }
          }
          if (value !== undefined) fields[property] = value;
        }
        const identity = readRef(id)!;
        const basic = { uri: identity.uri, kind: identity.kind, parent_uri: parentUri, ...fields };
        if (formatted) return { ...basic, scope_uri: scopeUri, order };
        return { ...basic, children: children.slice(0, 100).map((child) => readRef(child)?.uri), child_count: children.length };
      }
      const basic = {
        ...readRef(id), text: clip(node.text), node_type: node.nodeType ?? "text", parent_uri: parentUri,
        ...(edgeLabel === undefined ? {} : { edge_label: clip(edgeLabel) }),
      };
      const attributes = Object.fromEntries(Object.entries(node.attributes ?? {}).slice(0, 32)
        .map(([key, value]) => [key.slice(0, 100), clip(String(value))]));
      return {
        ...basic, details: clip(node.details), note: clip(node.note), link: clip(node.link), attributes,
        certainty: certaintyRead(state.nodes, node),
        content_truncated: node.text !== basic.text || (node.details ?? "") !== clip(node.details) ||
          (node.note ?? "") !== clip(node.note) || (node.link ?? "") !== clip(node.link) ||
          JSON.stringify(node.attributes ?? {}) !== JSON.stringify(attributes),
        children: children.slice(0, 100).map((child) => readRef(child)?.uri), child_count: children.length,
        ...(node.targetNodeId ? { target_uri: `${mapUri(ref.mapId)}/nodes/${encodeURIComponent(node.targetNodeId)}`, alias_access: node.access ?? "read", is_broken: Boolean(node.isBroken) } : {}),
        ...(node.extensions?.length ? { extensions: node.extensions } : {}),
        ...derivedOf(state, id),
      };
    }, !detailed);
    const links = Object.values(state.links ?? {}).filter((link) => (!detailed || stopAtCollapsed)
      ? selected.has(link.sourceNodeId) && selected.has(link.targetNodeId)
      : selected.has(link.sourceNodeId) || selected.has(link.targetNodeId));
    const linkOffset = page(args, "link_offset");
    const linkPage = readPage(links, linkOffset, limit, (link) => {
      const uri = linkUri(ref.mapId, link.id);
      const reified = reifiedNodeId(link, state.nodes);
      const extra = { ...(reified ? { reified_uri: nodeUri(ref.mapId, reified) } : {}) };
      if (!detailed) return {
        uri, ...extra, source_uri: readRef(link.sourceNodeId)?.uri, target_uri: readRef(link.targetNodeId)?.uri,
        ...(properties.has("relation_label") && link.label !== undefined ? { label: link.label } : {}),
        ...(properties.has("relation_type") && link.relationType !== undefined ? { relation_type: link.relationType } : {}),
        ...(properties.has("direction") ? { direction: link.direction ?? "none" } : {}),
        ...(properties.has("details") ? { details: edgeDetailsBody(link, state.nodes) } : {}),
        ...(properties.has("attributes") ? { attributes: link.attributes ?? {} } : {}),
      };
      return { uri, ...link, ...extra, details: clip(edgeDetailsBody(link, state.nodes)), ...(link.label ? { label: clip(link.label) } : {}), ...(link.relationType ? { relationType: clip(link.relationType) } : {}) };
    }, !detailed);
    const payload = detailed ? scopePayload(state, selected) : [];
    const payloadPage = readPage(payload, page(args, "payload_offset"), limit, (entry) => {
      const text = JSON.stringify(entry.value);
      return text.length > 24_000 ? { kind: entry.kind, key: entry.key, value_preview: text.slice(0, 24_000), content_truncated: true } : { ...entry, content_truncated: false };
    });
    if (context) {
      this.observe(context, ref.mapId, {
        nodes: [...walk.slice(offset, offset + nodes.items.length).map((entry) => entry.id), ...links.slice(linkOffset, linkOffset + linkPage.items.length).flatMap(link => { const id = reifiedNodeId(link, state.nodes); return id ? [id] : []; })],
        links: links.slice(linkOffset, linkOffset + linkPage.items.length).map((link) => link.id),
      });
    }
    const metadata = {
      ok: true, target: withName(publicRef(ref)), revision: revision(doc), total: walk.length, link_total: links.length,
      offset, limit, next_offset: nodes.next, next_link_offset: linkPage.next,
      ...(context ? { context_id: context.id, requires_refocus: context.invalidated, event_cursor: context.cursor, expires_at: this.expires(context) } : {}),
    };
    if (formatted) {
      const nodeUris = new Set(nodes.items.map((node) => node.uri));
      const needed = new Set([
        ...nodes.items.flatMap((node) => "scope_uri" in node ? [node.parent_uri, node.scope_uri] : []),
        ...linkPage.items.flatMap((link) => "source_uri" in link ? [link.source_uri, link.target_uri] : []),
      ]);
      const references = [...refs.values()].filter((entry) => entry && !nodeUris.has(entry.uri) && needed.has(entry.uri)).map(withName);
      return { ...metadata, format, mindmap: { root: metadata.target, nodes: nodes.items, references, relations: linkPage.items, properties: [...properties] } };
    }
    if (!detailed) return { ...metadata, nodes: nodes.items, links: linkPage.items };
    return { ...metadata, nodes: nodes.items, links: linkPage.items, scope_payload: payloadPage.items, payload_total: payload.length, next_payload_offset: payloadPage.next };
  }
  /** Tasks below a node in one order, by the rule that the list on the screen follows (docs/03_Spec/Task_Node.md 3, 6). */
  private readTasks(args: Args, context?: Context, binding?: McpFocusBinding): Args {
    fields(args, ["kind", "target", "context_id", "order", "include_finished", "scope_depth", "offset", "limit", "minSeq"]);
    const offset = page(args), limit = page(args, "limit", 50, 100);
    if (!limit) fail("INVALID_ARGUMENT", "limit must be positive.");
    const order = args.order ?? "due";
    if (!isTaskOrder(order)) fail("INVALID_ARGUMENT", "order must be due or priority.");
    if (args.include_finished !== undefined && typeof args.include_finished !== "boolean") fail("INVALID_ARGUMENT", "include_finished must be a boolean.");
    const scopeDepth = args.scope_depth === "all" ? Number.MAX_SAFE_INTEGER : page(args, "scope_depth");
    const { ref, doc } = this.resolve(args.target ?? context?.focus?.uri);
    this.checkBindingMap(binding, ref.mapId);
    if (context) {
      this.reconcile(context, ref.mapId, doc);
      if (!context.invalidated) context.baseline.set(ref.mapId, doc);
    }
    const { state } = doc;
    const now = Date.now();
    const { tasks, closedScopes } = tasksBelow(state, ref.nodeId, { scopeDepth });
    const unfinished = tasks.filter(({ rank }) => !isTaskOver(rank.status));
    const listed = orderTasks(args.include_finished === true ? tasks : unfinished, order);
    const sigma = sigmaContextOf(state);
    const reference = (id: string) => publicRef(refFor(ref.mapId, state, id, undefined, false))!;
    const known = (id: string) => state.nodes[id] !== undefined;
    const items = readPage(listed, offset, limit, ({ node, rank, path }) => {
      const due = node.attributes?.[TASK_ATTR.due];
      const waitingOn = sigmaRange(state, sigma, node, TASK_WAITING_SIGMA);
      const assignee = parseAssignee(node.attributes?.[TASK_ATTR.assignee]).filter(known);
      const doneCondition = node.attributes?.[TASK_ATTR.doneCondition];
      return {
        ...reference(node.id), status: rank.status,
        ...(rank.due !== undefined ? { due, due_date: localDateFromDue(due), overdue: isTaskOverdue(due, rank.status, now) } : {}),
        ...(rank.priority !== undefined ? { priority: rank.priority } : {}),
        ...(assignee.length ? { assignee: assignee.map(reference) } : {}),
        ...(waitingOn.length ? { waiting_on: waitingOn.map(({ id }) => reference(id)) } : {}),
        ...(doneCondition ? { done_condition: doneCondition.slice(0, 4000) } : {}),
        place: path.map((id) => name(state.nodes[id]!)),
      };
    });
    if (context) this.observe(context, ref.mapId, { nodes: listed.slice(offset, offset + items.items.length).map(({ node }) => node.id) });
    return {
      ok: true, target: publicRef(ref), revision: revision(doc), order, items: items.items, total: listed.length,
      unfinished_total: unfinished.length, finished_total: tasks.length - unfinished.length,
      overdue_total: unfinished.filter(({ node, rank }) => isTaskOverdue(node.attributes?.[TASK_ATTR.due], rank.status, now)).length,
      unread_scopes: closedScopes, offset, limit, next_offset: items.next,
      ...(context ? { context_id: context.id, requires_refocus: context.invalidated, event_cursor: context.cursor, expires_at: this.expires(context) } : {}),
    };
  }
  private exportScope(args: Args, context?: Context, binding?: McpFocusBinding): Args {
    fields(args, ["kind", "target", "context_id", "format", "scope_depth", "minSeq"]);
    const { ref, doc } = this.resolve(args.target ?? context?.focus?.uri);
    this.checkBindingMap(binding, ref.mapId);
    if (ref.kind === "node") fail("INVALID_TARGET", "Select a scope or map to export.");
    if (args.format !== "json" && args.format !== "MF-H") fail("INVALID_ARGUMENT", "Choose json or MF-H for a scope export.");
    const state = doc.state;
    const scopeDepth = args.scope_depth === "all" ? Number.MAX_SAFE_INTEGER : page(args, "scope_depth");
    const walk = walkState(state, ref, Number.MAX_SAFE_INTEGER, scopeDepth, false);
    const selected = new Set(walk.map(entry => entry.id));
    const links = Object.values(state.links ?? {}).filter(link => selected.has(link.sourceNodeId) && selected.has(link.targetNodeId));
    const exportedRevision = revision(doc);
    let text: string;
    if (args.format === "json") {
      const nodes = Object.fromEntries(walk.map(({ id }) => {
        const node = state.nodes[id]!;
        return [id, { ...node, parentId: id === ref.nodeId ? null : node.parentId, children: node.children.filter(child => selected.has(child)) }];
      }));
      text = JSON.stringify({ format: "m3e.scope-export.v1", revision: exportedRevision, savedAt: doc.savedAt,
        rootId: ref.nodeId, nodes, links, scope_payload: scopePayload(state, selected) });
    } else {
      const lines: string[] = [];
      for (const { id, depth } of walk) {
        if (depth >= 6) fail("FORMAT_DEPTH_UNSUPPORTED", "MF-H supports six heading levels. Select JSON for this scope.");
        const node = state.nodes[id]!;
        const heading = node.text.replace(/[\r\n\u2028\u2029]+/g, " ").trim() || "Untitled";
        lines.push(`${"#".repeat(depth + 1)} ${heading}`);
        if (node.details) for (const detail of node.details.split(/\r?\n/)) lines.push(`details: ${detail}`);
        if (Object.keys(node.attributes ?? {}).length) lines.push(`attributes: ${JSON.stringify(node.attributes)}`);
      }
      text = lines.join("\n") + "\n";
    }
    const size = Buffer.byteLength(text);
    if (size > MAX_EXPORT_BYTES) {
      return { ok: false, error: { code: "RESPONSE_TOO_LARGE", message: "The scope export exceeds the file limit." }, bytes: size, max_bytes: MAX_EXPORT_BYTES, total: walk.length };
    }
    const extension = args.format === "json" ? "json" : "md";
    const filename = ref.name.replace(/[\\/\x00-\x1f\x7f]/g, "_").slice(0, 100) || "scope";
    const file = this.exports.write(this.exportWorkspace(), `${filename}.${extension}`, args.format === "json" ? "application/json" : "text/markdown", text);
    return { ok: true, target: publicRef(ref), revision: exportedRevision, total: walk.length, link_total: links.length, file };
  }
  private exportWorkspace(): string {
    return JSON.stringify([this.options.dbPath(), activeRecordStore()?.syncIdentity()]);
  }
  private mutate(tool: string, args: Args, context: Context): Args {
    const allowed = tool === "m3e_create" ? ["kind", "context_id", "target", "parent", "details", "text", "attributes", "certainty", "source", "mfh", "structure", "import_key", "images", "label", "relation_type", "direction", "deep", "extensions", "expected_revision", "command_id"] : tool === "m3e_update" ? ["kind", "context_id", "target", ...CONTENT_FIELDS, "updates", "targets", "parent", "outside_scope", "expected_revision", "command_id", "mode", "relation_type", "label", "direction", "surface_view", "forbid_relation_types", "depth", "entities", "reason", "band", "name", "confirm", "snapshot_id", "nodes", "retention_ms", "retention_bytes", "scope_key", "entity", "unlink"] : ["context_id", "target", "expected_revision", "command_id", "operation", "parent", "at"];
    fields(args, allowed);
    if (context.invalidated || !context.focus) fail("FOCUS_INVALIDATED", "The focused boundary disappeared. Explicitly focus a surviving target before writing.");
    const mapId = context.focus.mapId;
    const commandId = optionalCommandId(args.command_id);
    if (commandId) {
      const cached = this.prefetchedCommand(mapId, commandId);
      const prior = cached !== undefined ? cached : readCommittedCommand(this.options.dbPath(), mapId, commandId);
      if (prior) {
        const replay = this.replayedMutation(context, mapId, prior);
        if (tool === "m3e_create" && args.kind === "reify") {
          const edge = parseLinkUri(args.target), doc = saved(this.options.dbPath(), mapId);
          const link = edge?.mapId === mapId ? doc.state.links?.[edge.linkId] : undefined;
          const node = link && reifiedNodeId(link, doc.state.nodes);
          if (node) replay.reified_uri = nodeUri(mapId, node);
        }
        return replay;
      }
    }
    let current: SavedMap;
    try { current = saved(this.options.dbPath(), mapId); }
    catch { this.reconcile(context, mapId, null); return fail("FOCUS_INVALIDATED", "The focused map disappeared. Enter or focus a surviving map."); }
    this.reconcile(context, mapId, current);
    if (context.invalidated) fail("FOCUS_INVALIDATED", "The focused boundary disappeared. Explicitly focus a surviving target before writing.");
    const expected = args.expected_revision === undefined ? revision(context.baseline.get(mapId)!) : str(args.expected_revision, "expected_revision", 100);
    if (expected !== revision(current)) fail("REVISION_CONFLICT", "The map changed since the retained context. Read the affected scope with m3e_get and the same context_id before reconsidering the write.");
    const blocked = this.options.canWrite?.(mapId);
    if (blocked) fail("WRITE_UNAVAILABLE", blocked);
    if (tool === "m3e_update" && args.kind === "batch_content") {
      return this.updateBatch(args, context, mapId, current, expected, commandId);
    }
    if (tool === "m3e_update" && args.kind === "batch_move") {
      return this.moveBatch(args, context, mapId, current, expected, commandId);
    }
    if (tool === "m3e_create" && args.kind === "reify") {
      fields(args, ["kind", "context_id", "target", "parent", "expected_revision", "command_id"]);
      const edge = parseLinkUri(args.target);
      if (!edge) fail("INVALID_TARGET", "Supply a relation edge URI to reify.");
      if (edge.mapId !== mapId) fail("FOCUS_MAP_MISMATCH", "Focus the destination map before editing it.");
      const parent = args.parent === undefined ? undefined : this.resolve(args.parent, { mapId, doc: current });
      if (parent && parent.ref.mapId !== mapId) fail("FOCUS_MAP_MISMATCH", "The reified node parent must be in the same map.");
      let plan;
      try { plan = reifyEdge(current.state, edge.linkId, { node: randomUUID(), folder: randomUUID() }, parent?.ref.nodeId); }
      catch (error) { return fail("INVALID_OPERATION", error instanceof ReifyEdgeError ? ({ "missing-edge": "The relation edge does not exist.", "duplicate-id": "The new node identifier already exists.", "invalid-parent": "The parent must be an existing non-alias node.", "missing-scope": "The edge scope cannot be resolved." })[error.reason] : (error as Error).message); }
      const reified_uri = nodeUri(mapId, plan.nodeId);
      if (!plan.link) return { ok: true, committed: false, ...this.summary(context), reified_uri, node: publicRef(refFor(mapId, current.state, plan.nodeId)), created: [], changed: { created: 0, updated: 0, deleted: 0 } };
      const previous = Object.fromEntries(Object.keys(plan.nodes).flatMap(id => current.state.nodes[id] ? [[id, current.state.nodes[id]!]] : []));
      const changes = diffState({ nodes: previous, links: { [edge.linkId]: current.state.links![edge.linkId] } },
        { nodes: plan.nodes, links: { [edge.linkId]: plan.link } });
      const created = Object.keys(plan.nodes).filter(id => !current.state.nodes[id]);
      return { ...this.commitMutation({ context, mapId, before: current, changes, expected, commandId, intent: "assert", created, updated: 1, deleted: 0 }), reified_uri };
    }
    const model = rawModel(current.state);
    const read: ReadMap = { mapId, doc: current };
    const created: string[] = [];
    const createdLinks: string[] = [];
    let deletedLinks = 0;
    let declared: Array<{ rk: string; rev: number }> = [];
    const before = Object.keys(current.state.nodes).length;
    let updated = 0;
    let intent = commandIntent(tool, args);
    const deletedLink = tool === "m3e_delete" ? parseLinkUri(args.target) : null;
    const updatedLink = tool === "m3e_update" && args.kind === "link" ? parseLinkUri(args.target) : null;
    if (tool === "m3e_update" && args.kind === "link" && !updatedLink) fail("INVALID_TARGET", "Select a relation edge by its URI.");
    if (tool === "m3e_create" && args.kind === "link" && args.target === undefined) fail("INVALID_ARGUMENT", "A relation edge needs both source and target nodes.");
    const resolved = deletedLink || updatedLink ? null : this.resolve(args.target ?? context.focus!.uri, read);
    if ((deletedLink?.mapId ?? updatedLink?.mapId ?? resolved!.ref.mapId) !== mapId) fail("FOCUS_MAP_MISMATCH", "Focus the destination map before editing it.");
    const target = resolved?.ref.nodeId ?? "";
    if (deletedLink) {
      if (args.operation !== undefined || args.parent !== undefined || args.at !== undefined) {
        fail("INVALID_ARGUMENT", "operation applies to a node. A relation edge URI deletes only that relation edge.");
      }
      if (!model.state.links?.[deletedLink.linkId]) fail("TARGET_NOT_FOUND", "The requested relation edge no longer exists.");
      model.removeLink(deletedLink.linkId); deletedLinks = 1;
    } else if (updatedLink) {
      fields(args, ["kind", "context_id", "target", "expected_revision", "command_id", "label", "relation_type", "direction", "details", "attributes"]);
      const link = model.state.links?.[updatedLink.linkId];
      if (!link) fail("TARGET_NOT_FOUND", "The requested relation edge no longer exists.");
      if (args.label === undefined && args.relation_type === undefined && args.direction === undefined && args.details === undefined && args.attributes === undefined) {
        fail("INVALID_ARGUMENT", "Supply a relation edge label, relation type, direction, details or attributes.");
      }
      this.patchLink(link, args, model.state);
      updated = 1;
    } else if (tool === "m3e_create") {
      const kind = str(args.kind, "kind", 30);
      const common = ["kind", "context_id", "target", "expected_revision", "command_id"];
      fields(args, [...common, ...(kind === "node" ? ["text", "details", "extensions", "attributes", "certainty", "deep"] : kind === "copy" ? ["source"] : kind === "import_mfh" ? ["mfh"] : kind === "import_structure" ? ["structure", "import_key"] : kind === "images" ? ["images"] : kind === "link" ? ["source", "label", "relation_type", "direction", "details", "attributes"] : [])]);
      if (kind !== "link" && model.state.nodes[target]!.nodeType === "alias") fail("INVALID_OPERATION", "Alias nodes cannot own children.");
      if (kind === "link") {
        // A GraphLink is a non-tree relation from source to target; it never changes ownership.
        const source = this.resolve(args.source);
        if (source.ref.mapId !== mapId) fail("FOCUS_MAP_MISMATCH", "Both relation edge endpoints must be in the focused map.");
        const options: Pick<GraphLink, "label" | "relationType" | "direction" | "attributes" | "extensions"> = {};
        this.patchLink(options, args);
        try {
          createdLinks.push(model.addLink(source.ref.nodeId, target, options));
        } catch (error) {
          fail("INVALID_OPERATION", (error as Error).message);
        }
      } else if (kind === "node") {
        const id = model.addNode(target, str(args.text, "text")); created.push(id);
        if (args.details !== undefined) this.patchDetails(model.state.nodes[id]!, args.details);
        if (args.attributes !== undefined) this.patchAttributes(model.state.nodes[id]!, args.attributes, read);
        if (args.certainty !== undefined) setCertainty(model.state.nodes[id]!, args.certainty);
        if (args.deep !== undefined) {
          if (args.deep === "new") intent = "create-deep";
          else if (args.deep && typeof args.deep === "object" && !Array.isArray(args.deep) && typeof (args.deep as { target?: unknown }).target === "string") {
            const entity = this.resolve((args.deep as { target: string }).target);
            if (entity.ref.mapId !== mapId) fail("FOCUS_MAP_MISMATCH", "The existing Deep entity is in another map.");
            if (args.details !== undefined) fail("INVALID_OPERATION", "Alias details belong to its target. Update the target node.");
            const createdNode = model.state.nodes[id]!;
            createdNode.nodeType = "alias";
            createdNode.targetNodeId = entity.ref.nodeId;
            createdNode.access = "write";
          } else fail("INVALID_ARGUMENT", "deep is \"new\" or {target}.");
        }
        if (args.extensions !== undefined) this.patchExtensions(model.state.nodes[id]!, { add: args.extensions });
      }
      else if (kind === "copy") {
        const source = this.resolve(args.source);
        this.checkBindingMap(context.binding, source.ref.mapId);
        if (descendants(source.doc.state, source.ref.nodeId).length > MAX_BATCH) fail("BATCH_LIMIT", "The subtree exceeds the atomic copy limit of 1000 nodes.");
        // A cross-map external alias needs an explicit policy, never accidental rebinding.
        if (source.ref.mapId !== mapId) {
          const ids = new Set(descendants(source.doc.state, source.ref.nodeId));
          if ([...ids].some((id) => { const node = source.doc.state.nodes[id]!; return node.nodeType === "alias" && node.targetNodeId && !ids.has(node.targetNodeId); })) fail("CROSS_MAP_ALIAS", "The subtree contains an external alias. Resolve its cross-map meaning before copying.");
        }
        // The copied subtree is the Command's declared source.
        declared = activeRecordStore()?.shownRecords(source.ref.mapId, { nodes: descendants(source.doc.state, source.ref.nodeId) }) ?? [];
        created.push(...model.copySubtree(source.doc.state, source.ref.nodeId, target));
      } else if (kind === "import_structure") {
        const graph = object(args.structure);
        const key = str(args.import_key, "import_key", 200);
        // The marker and whole scope commit together; a lost HTTP response is replay-safe.
        const prior = Object.values(model.state.nodes).find(n => n.attributes?.["m3e:flashImportKey"] === key);
        if (prior) {
          if (prior.parentId !== target) fail("IMPORT_CONFLICT", "The imported scope was moved; do not append it again.");
          return { ok: true, committed: true, ...this.summary(context), changed: { created: 0, updated: 0, deleted: 0 }, created: [publicRef(refFor(mapId, model.state, prior.id))], replayed: true };
        }
        if (!Array.isArray(graph.nodes) || !graph.nodes.length || graph.nodes.length > MAX_BATCH || !Array.isArray(graph.roots) || graph.roots.length !== 1) fail("INVALID_STRUCTURE", "Use one rooted tree with at most 1000 nodes.");
        const byId = new Map<string, Args>();
        for (const raw of graph.nodes) {
          const n = object(raw), id = str(n.id, "node id", 200);
          str(n.title, "node title");
          // TreeNode text supports multiline content; preserve source text verbatim.
          if (!Array.isArray(n.children) || byId.has(id)) fail("INVALID_STRUCTURE", "Invalid children or duplicate id.");
          byId.set(id, n);
        }
        const visited = new Set<string>();
        const imported = new Map<string, string>();
        const add = (id: string, parent: string, sourceParent: string | null): string => {
          const n = byId.get(id);
          if (!n || visited.has(id) || n.parent !== sourceParent) fail("INVALID_STRUCTURE", "The tree has missing, repeated or inconsistent ownership.");
          visited.add(id);
          const real = model.addNode(parent, n.title as string); created.push(real);
          imported.set(id, real);
          const node = model.state.nodes[real]!;
          if (n.node_type !== undefined) {
            if (n.node_type !== "meeting-card" && n.node_type !== "text") fail("INVALID_STRUCTURE", "Unsupported imported node type.");
            if (sourceParent === null && n.node_type !== "text") fail("INVALID_STRUCTURE", "The import root becomes a scope.");
            node.nodeType = n.node_type;
          }
          if (n.extensions !== undefined) {
            const problem = extensionsListError(n.extensions);
            if (problem) fail("INVALID_STRUCTURE", problem);
            this.setExtensions(node, (n.extensions as string[]).slice());
          }
          if (n.collapsed !== undefined) {
            if (typeof n.collapsed !== "boolean") fail("INVALID_STRUCTURE", "collapsed must be a boolean.");
            node.collapsed = n.collapsed;
          }
          // Reuse native attributes, including incoming tree-edge labels and provenance.
          if (n.attributes !== undefined) this.patchAttributes(model.state.nodes[real]!, n.attributes, read);
          if (n.image !== undefined) {
            if (sourceParent === null) fail("INVALID_STRUCTURE", "The import root becomes a scope and shows no image.");
            if (n.node_type !== undefined) fail("INVALID_STRUCTURE", "A node takes either an image or a node_type.");
            writeImage(node, this.imageOf(object(n.image)));
          }
          for (const child of n.children as unknown[]) add(str(child, "child", 200), real, id);
          return real;
        };
        const root = add(str(graph.roots[0], "root", 200), target, null);
        if (visited.size !== byId.size) fail("INVALID_STRUCTURE", "The tree contains unreachable nodes.");
        if (graph.links !== undefined) {
          if (!Array.isArray(graph.links) || graph.links.length > MAX_BATCH) fail("INVALID_STRUCTURE", "Supply up to 1000 relation edges.");
          const seen = new Set<string>();
          for (const item of graph.links) {
            const input = object(item);
            fields(input, ["source", "target", "label", "relation_type", "direction", "details", "attributes"]);
            const source = imported.get(str(input.source, "source id", 200));
            const target = imported.get(str(input.target, "target id", 200));
            if (!source || !target || source === target) fail("INVALID_STRUCTURE", "A relation edge needs two distinct nodes in the import.");
            const edge: Pick<GraphLink, "label" | "relationType" | "direction" | "attributes" | "extensions"> = {};
            this.patchLink(edge, input);
            const key = JSON.stringify([source, target, edge.relationType]);
            if (seen.has(key)) fail("INVALID_STRUCTURE", "The import contains a duplicate relation edge.");
            seen.add(key);
            createdLinks.push(model.addLink(source, target, edge));
          }
        }
        model.setScopeBoundary(root, true);
        model.state.nodes[root]!.attributes = { ...model.state.nodes[root]!.attributes, "m3e:flashImportKey": key, "m3e:band": "flash", "m3e:status": "unverified" };
      } else if (kind === "images") {
        if (!Array.isArray(args.images) || !args.images.length || args.images.length > MAX_IMAGES) fail("INVALID_ARGUMENT", `Supply 1 to ${MAX_IMAGES} images.`);
        for (const item of args.images) {
          const entry = object(item);
          fields(entry, ["blob", "thumb", "text", "attributes"]);
          const id = model.addNode(target, str(entry.text, "text")); created.push(id);
          const node = model.state.nodes[id]!;
          if (entry.attributes !== undefined) this.patchAttributes(node, entry.attributes, read);
          writeImage(node, this.imageOf(entry));
        }
      } else if (kind === "import_mfh") {
        const text = str(args.mfh, "mfh", 300_000);
        let depth = 0, count = 0;
        const headings: string[] = [];
        const attributesByHeading = new Map<number, Args>();
        for (const line of text.split(/\r?\n/)) {
          if (!line.trim()) continue;
          if (/^details:\s*/i.test(line.trim()) && count) { headings.push(line); continue; }
          const attributes = /^attributes:\s*(.*)$/i.exec(line.trim());
          if (attributes && count) {
            if (attributesByHeading.has(count - 1)) fail("INVALID_MFH", "Use one attributes line per heading.");
            try { attributesByHeading.set(count - 1, object(JSON.parse(attributes[1]!))); }
            catch { fail("INVALID_MFH", "An attributes line must contain a JSON object."); }
            continue;
          }
          const heading = /^(#{1,6})\s+(.+)$/.exec(line);
          if (!heading || heading[2]!.length > MAX_TEXT || heading[1]!.length > depth + 1) fail("INVALID_MFH", "MF-H requires headings starting at # without skipped levels. Use details or attributes lines beneath a heading.");
          headings.push(line);
          depth = heading[1]!.length;
          if (++count > MAX_BATCH) fail("BATCH_LIMIT", "Use at most 1000 headings per atomic import.");
        }
        if (!count) fail("INVALID_MFH", "MF-H contains no headings.");
        const parsed = parseIndentedTextToNodes(headings.join("\n"), target, () => model._newId());
        for (const [index, attrs] of attributesByHeading) this.patchAttributes(parsed[index]!, attrs, read);
        model._pushHistory();
        for (const node of parsed) { model.state.nodes[node.id] = node; created.push(node.id); if (node.parentId === target) model.state.nodes[target]!.children.push(node.id); }
      } else fail("INVALID_ARGUMENT", "Unknown create kind.");
    } else if (tool === "m3e_update") {
      const kind = str(args.kind, "kind", 40);
      const storeKinds = new Set(["project", "write-back", "link-entity", "set-band", "promote", "named-snapshot", "delete-named-snapshot"]);
      if (storeKinds.has(kind)) return this.storeUpdate(context, mapId, kind, args, target, commandId);
      fields(args, ["kind", "context_id", "target", "expected_revision", "command_id", ...(kind === "content" ? CONTENT_FIELDS : kind === "move" ? ["parent", "outside_scope"] : kind === "surface" ? ["surface_view"] : kind === "scope_constraint" ? ["forbid_relation_types"] : [])]);
      if (kind === "content") {
        this.patchContent(model.state.nodes[target]!, args, read);
      } else if (kind === "surface") {
        const node = model.state.nodes[target]!;
        if (!isScopeRootNode(model.state.rootId, node)) {
          fail("SCOPE_NOT_FOUND", "Select an existing scope whose Surface View can be changed.");
        }
        const view = args.surface_view as SurfaceKind;
        if (!(MCP_SURFACE_VIEWS as readonly SurfaceKind[]).includes(view)) fail("INVALID_ARGUMENT", "Choose a supported surface_view.");
        const scopeId = `scope:${target}`;
        model.state.scopes ??= {};
        const scope = model.state.scopes[scopeId] ??= { id: scopeId, label: name(node), rootNodeIds: [target], relationIds: [] };
        if (view === "lane") selectLaneSurface(model.state, target);
        else {
          const id = `surface:${target}:${view}`;
          model.state.surfaces ??= {};
          model.state.surfaces[id] ??= { id, scopeId, kind: view, layout: surfaceLayoutForKind(view), nodeViews: {} };
          scope.primarySurfaceId = id;
        }
      } else if (kind === "scope_constraint") {
        const types = args.forbid_relation_types;
        if (!Array.isArray(types) || types.length > 32 || new Set(types).size !== types.length ||
          types.some(type => typeof type !== "string" || type.length > 200 || !hasNamePrefix(type))) {
          fail("INVALID_ARGUMENT", "Supply up to 32 distinct prefix-qualified relation types.");
        }
        this.patchAttributes(model.state.nodes[target]!, {
          [FORBIDDEN_RELATION_TYPES]: types.length ? JSON.stringify(types) : null,
        }, read);
      } else if (kind === "move") {
        const parent = this.resolve(args.parent);
        if (parent.ref.mapId !== mapId) fail("CROSS_MAP_MOVE", "Cross-map moves are not supported. Copy into the other map explicitly.");
        if (model.state.nodes[parent.ref.nodeId]!.nodeType === "alias") fail("INVALID_OPERATION", "Alias nodes cannot own children.");
        if (args.outside_scope !== undefined && typeof args.outside_scope !== "boolean") fail("INVALID_ARGUMENT", "outside_scope must be true or false.");
        try { model.reparentNode(target, parent.ref.nodeId, null, args.outside_scope === true); }
        catch (err) { if (args.outside_scope === true) fail("INVALID_OPERATION", (err as Error).message); throw err; }
      } else if (kind === "scopen" || kind === "unscopen") model.setScopeBoundary(target, kind === "scopen");
      else fail("INVALID_ARGUMENT", "Unknown update kind.");
      updated = 1;
    } else {
      const operation = resolvedDeleteOperation(args.operation, model.state.nodes[target]);
      let parentId: string | undefined;
      if (operation === "oc2" && args.parent !== undefined) {
        const parent = this.resolve(args.parent);
        if (parent.ref.mapId !== mapId) fail("CROSS_MAP_MOVE", "Cross-map moves are not supported. Copy into the other map explicitly.");
        parentId = parent.ref.nodeId;
      }
      const at = operation === "oc3" && args.at !== undefined ? str(args.at, "at", 100) : undefined;
      const applied = applyDelete(model.state, operation, target, { parentId, at });
      if (!applied.ok) fail("INVALID_OPERATION", applied.message);
      intent = operation;
    }
    // Core normalization must not add defaults to unrelated existing content.
    for (const [id, old] of Object.entries(current.state.nodes)) {
      const node = model.state.nodes[id];
      if (node && old.nodeType === undefined && node.nodeType === "text" && !(tool === "m3e_update" && args.kind === "unscopen" && id === target)) delete node.nodeType;
    }
    // A work plane stores an alias per parent, so those aliases have children. The record store
    // accepts that at commit; the same two messages must not block OC2 or a later edit of the plane.
    const workPlane = Object.values(model.state.scopes ?? {}).some((scope) => scope.projection?.mode === "work");
    const errors = model.validate().filter((error) => {
      if (!workPlane) return true;
      return !/cannot have children\./.test(error) && !/cannot target alias node /.test(error);
    });
    if (errors.length) fail("INVALID_STATE", "The requested operation violates the Core invariants.");
    const changes = diffState(current.state, model.state);
    return this.commitMutation({ context, mapId, before: current, changes, expected, commandId, intent, declared,
      created, createdLinks, updated, deleted: Math.max(0, before - Object.keys(model.state.nodes).length) + deletedLinks });
  }
  private updateBatch(args: Args, context: Context, mapId: string, current: SavedMap, expected: string, commandId: string | undefined): Args {
    fields(args, ["kind", "context_id", "target", "expected_revision", "command_id", "updates"]);
    if (!commandId) fail("INVALID_ARGUMENT", "An atomic batch needs a command_id for safe retry.");
    if (args.target !== undefined && this.resolve(args.target, { mapId, doc: current }).ref.mapId !== mapId) {
      fail("FOCUS_MAP_MISMATCH", "Focus the destination map before editing it.");
    }
    if (!Array.isArray(args.updates) || !args.updates.length || args.updates.length > MAX_BATCH) {
      fail("BATCH_LIMIT", "Supply between 1 and 1000 node updates.");
    }
    const read: ReadMap = { mapId, doc: current };
    const previous = new Map<string, TreeNode>(), revised = new Map<string, TreeNode>();
    for (const raw of args.updates) {
      const patch = object(raw);
      fields(patch, ["target", ...CONTENT_FIELDS]);
      const ref = this.resolve(patch.target, read).ref;
      if (ref.mapId !== mapId) fail("FOCUS_MAP_MISMATCH", "Every batch target must be in the focused map.");
      if (previous.has(ref.nodeId)) fail("INVALID_ARGUMENT", "The batch contains the same node more than once.");
      const before = current.state.nodes[ref.nodeId]!;
      const after = { ...before };
      this.patchContent(after, patch, read);
      previous.set(ref.nodeId, before);
      revised.set(ref.nodeId, after);
    }
    const changes = diffState({ nodes: Object.fromEntries(previous) }, { nodes: Object.fromEntries(revised) },
      new Map([["nodes", new Set(previous.keys())]]));
    const updated = changedContentNodes(changes).size;
    return this.commitMutation({ context, mapId, before: current, changes, expected, commandId, intent: "set-attribute", updated, deleted: 0 });
  }
  private moveBatch(args: Args, context: Context, mapId: string, current: SavedMap, expected: string, commandId: string | undefined): Args {
    fields(args, ["kind", "context_id", "target", "targets", "outside_scope", "expected_revision", "command_id"]);
    if (!commandId) fail("INVALID_ARGUMENT", "An atomic batch needs a command_id for safe retry.");
    if (!Array.isArray(args.targets) || !args.targets.length || args.targets.length > MAX_BATCH) {
      fail("BATCH_LIMIT", "Supply between 1 and 1000 nodes to move.");
    }
    if (args.outside_scope !== undefined && typeof args.outside_scope !== "boolean") {
      fail("INVALID_ARGUMENT", "outside_scope must be true or false.");
    }
    const { nodes, rootId } = current.state;
    const existing = { mapId, doc: current };
    const destination = this.resolve(args.target, existing).ref;
    if (destination.mapId !== mapId) fail("CROSS_MAP_MOVE", "Cross-map moves are not supported.");
    const parent = nodes[destination.nodeId]!;
    if (parent.nodeType === "alias") fail("INVALID_OPERATION", "Alias nodes cannot own children.");
    if (args.outside_scope === true && (parent.id === rootId || parent.nodeType !== "folder")) {
      fail("INVALID_OPERATION", "Only a child of a scope below the map root can stay outside that scope.");
    }
    const forbidden = new Set([parent.id, ...destination.ancestors]);
    const selected = new Set<string>();
    for (const target of args.targets) {
      const ref = this.resolve(target, existing).ref;
      if (ref.mapId !== mapId) fail("CROSS_MAP_MOVE", "Cross-map moves are not supported.");
      if (ref.nodeId === rootId || forbidden.has(ref.nodeId)) {
        fail("INVALID_OPERATION", "The root cannot be moved, and a node cannot be moved under itself or its descendant.");
      }
      if (selected.has(ref.nodeId)) fail("INVALID_ARGUMENT", "The batch contains the same node more than once.");
      selected.add(ref.nodeId);
    }

    // Legacy snapshots may omit order keys. Recover those only for the siblings that need them.
    const legacyOrders = new Map<string, string>();
    const orderOf = (id: string): string => {
      const node = nodes[id]!;
      if (isOrderKey(node.edgeOrder)) return node.edgeOrder;
      if (!legacyOrders.has(id)) {
        const siblings = nodes[node.parentId!]!.children;
        const keys = assignOrderKeys(siblings.map(sibling => nodes[sibling]!.edgeOrder));
        siblings.forEach((sibling, i) => legacyOrders.set(sibling, keys[i]!));
      }
      return legacyOrders.get(id)!;
    };
    let end = parent.children.length;
    while (end > 0 && selected.has(parent.children[end - 1]!)) end--;
    const keys = keysBetween(end > 0 ? orderOf(parent.children[end - 1]!) : undefined, undefined, selected.size);
    const previous = new Map<string, TreeNode>(), revised = new Map<string, TreeNode>();
    let i = 0;
    for (const id of selected) {
      const before = { ...nodes[id]!, edgeOrder: orderOf(id) };
      const after = { ...before, parentId: parent.id, edgeOrder: keys[i++]! };
      if (args.outside_scope === true) after.edgeOutsideScope = true;
      else delete after.edgeOutsideScope;
      previous.set(id, before);
      revised.set(id, after);
    }
    const changes = diffState({ nodes: Object.fromEntries(previous) }, { nodes: Object.fromEntries(revised) },
      new Map([["$edges", selected]]));
    return this.commitMutation({ context, mapId, before: current, changes, expected, commandId, intent: "reparent",
      updated: reparentedNodes(changes).size, deleted: 0 });
  }
  private commitMutation(input: {
    context: Context; mapId: string; before: SavedMap; changes: RecordChange[]; expected: string; commandId?: string; intent: string;
    declared?: Array<{ rk: string; rev: number }>; created?: string[]; createdLinks?: string[]; updated: number; deleted: number;
  }): Args {
    const { context, mapId, changes, expected, commandId, intent, declared = [], created = [], createdLinks = [], updated, deleted } = input;
    if (changes.length === 0) return { ok: true, committed: false, ...this.summary(context), changed: { created: 0, updated: 0, deleted: 0 }, created: [], created_truncated: false };
    const sentCommandId = commandId ?? randomUUID();
    const committed = commitMapCommand(this.options.dbPath(), mapId, {
      commandId: sentCommandId,
      actor: { kind: "ai-agent", id: context.id },
      intent,
      provenance: this.provenanceOf(context, declared),
      changes,
    }, expected, this.issuerAccount(context));
    if (!committed.ok) {
      if (committed.code === "CONFLICT" || committed.code === "NOT_FOUND") {
        fail("REVISION_CONFLICT", "The map changed before commit. Read the affected scope with m3e_get and the same context_id before reconsidering the write.");
      }
      fail("INVALID_STATE", (committed as { message?: string }).message ?? "The requested operation violates the Core invariants.");
    }
    if (committed.replayed) {
      const cached = this.prefetchedCommand(mapId, sentCommandId);
      const prior = cached !== undefined ? cached : readCommittedCommand(this.options.dbPath(), mapId, sentCommandId);
      if (prior) return this.replayedMutation(context, mapId, prior);
    }
    context.ownSeqs.add(committed.seq);
    if (context.ownSeqs.size > READ_SET_LIMIT) context.ownSeqs.delete(context.ownSeqs.values().next().value!);
    const result = saved(this.options.dbPath(), mapId);
    context.baseline.set(mapId, result);
    const changed = { created: created.length + createdLinks.length, updated, deleted };
    const createdRefs = [...created.slice(0, 100).map((id) => publicRef(refFor(mapId, result.state, id))), ...createdLinks.map((id) => this.linkRef(mapId, result.state, id))].slice(0, 100);
    const createdTruncated = created.length + createdLinks.length > 100;
    const receipt = changed.created ? { target: mapUri(mapId), command_id: sentCommandId, offset: 0, total: changed.created } : undefined;
    try {
      this.reconcile(context, mapId, result, true);
      // The shared server broadcast reaches other participants; this path also supports embedded consumers.
      this.announce(mapId, result, { before: input.before, after: result, changes, seq: committed.seq });
      return { ok: true, committed: true, ...this.summary(context), changed, created: createdRefs, created_truncated: createdTruncated, ...(receipt ? { created_receipt: receipt } : {}) };
    } catch {
      // Commit succeeded; downstream delivery must never invite a duplicate mutation retry.
      return { ok: true, committed: true, context_id: context.id, revision: revision(result), focus: publicRef(context.focus), requires_refocus: context.invalidated, event_cursor: context.cursor, changed, created: createdRefs, created_truncated: createdTruncated, ...(receipt ? { created_receipt: receipt } : {}), warning: "The map was committed, but downstream notification failed. Read current state if a listener missed it." };
    }
  }
  private storeUpdate(context: Context, mapId: string, kind: string, args: Args, target: string, commandId: string | undefined): Args {
    const store = activeRecordStore();
    if (!store) fail("INVALID_STATE", "Projection, write-back, band, promotion and namedSnapshot run on the record store.");
    const scopeKey = args.scope_key === undefined ? `scope:${target}` : str(args.scope_key, "scope_key", 200);
    const reason = args.reason === undefined ? undefined : str(args.reason, "reason", 4000);
    const name = args.name === undefined ? undefined : str(args.name, "name", 400);
    const confirm = args.confirm === undefined ? undefined : args.confirm === true ? true : args.confirm === false ? false : fail("INVALID_ARGUMENT", "confirm must be true or false.");
    const sent = commandId ?? randomUUID();
    const issuer = this.issuerAccount(context);
    let seq = 0;
    const done = (result: { ok: boolean; code?: string; message?: string; seq?: number }): void => {
      if (result.ok && typeof result.seq === "number") { seq = result.seq; return; }
      const message = result.message ?? result.code ?? "The command was refused.";
      if (result.code === "CONFLICT") fail("CONFLICT", message);
      if (result.code === "NOT_FOUND") fail("TARGET_NOT_FOUND", message);
      fail("INVALID_OPERATION", message);
    };
    if (kind === "project") {
      if (args.mode !== "observe" && args.mode !== "work") fail("INVALID_ARGUMENT", "mode is observe or work.");
      const relationType = args.relation_type === undefined ? undefined : str(args.relation_type, "relation_type", 200);
      const depth = this.wholeNumber(args.depth, "depth");
      const entities = this.entityIds(args.entities);
      const parentId = args.parent === undefined ? undefined : this.resolve(args.parent).ref.nodeId;
      done(store.project(mapId, issuer, {
        commandId: sent, mode: args.mode, scopeKey: args.scope_key === undefined ? undefined : scopeKey,
        relationType, root: entities ? undefined : target, entities, depth, parentId,
        label: args.text === undefined ? undefined : str(args.text, "text"),
      }));
    } else if (kind === "write-back") {
      done(store.writeBack(mapId, issuer, { commandId: sent, scopeKey, reason: reason ?? "", name, nodes: args.nodes === undefined ? undefined : this.nodeChoices(args.nodes) }));
    } else if (kind === "link-entity") {
      const entity = args.unlink === true ? undefined : this.resolve(args.entity).ref.nodeId;
      done(store.linkToEntity(mapId, issuer, { commandId: sent, nodeId: target, targetId: entity, unlink: args.unlink === true }));
    } else if (kind === "set-band") {
      const band = args.band === undefined ? undefined : args.band === "rapid" || args.band === "deep" ? args.band : fail("INVALID_ARGUMENT", "band is rapid or deep.");
      done(store.setBand(mapId, issuer, {
        commandId: sent, scopeKey, band, confirm,
        retentionMs: this.wholeNumber(args.retention_ms, "retention_ms"),
        retentionBytes: this.wholeNumber(args.retention_bytes, "retention_bytes"),
      }));
    } else if (kind === "promote") {
      done(store.promote(mapId, issuer, { commandId: sent, scopeKey, reason, nodes: this.nodeChoices(args.nodes) }));
    } else if (kind === "named-snapshot") {
      done(store.createNamedSnapshot(mapId, issuer, { commandId: sent, scopeKey, name: name ?? "", reason: reason ?? "" }));
    } else {
      done(store.deleteNamedSnapshot(mapId, issuer, { commandId: sent, id: str(args.snapshot_id, "snapshot_id", 200), confirm }));
    }
    context.ownSeqs.add(seq);
    if (context.ownSeqs.size > READ_SET_LIMIT) context.ownSeqs.delete(context.ownSeqs.values().next().value!);
    const result = saved(this.options.dbPath(), mapId);
    context.baseline.set(mapId, result);
    const changed = { created: 0, updated: 1, deleted: 0 };
    try {
      this.reconcile(context, mapId, result, true);
      this.announce(mapId, result);
      return { ok: true, committed: true, ...this.summary(context), changed, created: [], created_truncated: false };
    } catch {
      return { ok: true, committed: true, context_id: context.id, revision: revision(result), focus: publicRef(context.focus), requires_refocus: context.invalidated, event_cursor: context.cursor, changed, created: [], created_truncated: false, warning: "The map was committed, but downstream notification failed. Read current state if a listener missed it." };
    }
  }
  /** The account id for this participation. The Command's actor is not the issuer. */
  private issuerAccount(context: Context): string {
    const choice = accountForConnection({ kind: "mcp", instanceId: context.id });
    return choice.accountId;
  }
  private wholeNumber(value: unknown, label: string): number | undefined {
    if (value === undefined) return undefined;
    if (typeof value !== "number" || !Number.isInteger(value) || value < 0) fail("INVALID_ARGUMENT", `${label} is a non-negative integer.`);
    return value;
  }
  private entityIds(value: unknown): string[] | undefined {
    if (value === undefined) return undefined;
    if (!Array.isArray(value)) fail("INVALID_ARGUMENT", "entities must be a list of ids.");
    return value.map((item) => str(item, "entity", 500));
  }
  private nodeChoices(value: unknown): Record<string, NodeChoice> {
    if (!value || typeof value !== "object" || Array.isArray(value)) fail("INVALID_ARGUMENT", "nodes must be an object.");
    const out: Record<string, NodeChoice> = {};
    for (const [id, choice] of Object.entries(value as Record<string, unknown>)) {
      if (!id) fail("INVALID_ARGUMENT", "A node choice needs a node id.");
      if (choice === "new" || choice === "hold") out[id] = choice;
      else if (choice && typeof choice === "object" && !Array.isArray(choice) && typeof (choice as { target?: unknown }).target === "string") {
        const raw = str((choice as { target: string }).target, "target", 500);
        out[id] = { target: raw.startsWith("m3e://") ? this.resolve(raw).ref.nodeId : raw };
      } else fail("INVALID_ARGUMENT", "A node choice is new, hold, or {target}.");
    }
    return out;
  }
  private replayedMutation(context: Context, mapId: string, prior: StoredCommand): Args {
    const doc = saved(this.options.dbPath(), mapId);
    context.baseline.set(mapId, doc);
    const refs: Args[] = [];
    for (const change of prior.changes) {
      if (change.op !== "create") continue;
      const id = change.key[0];
      if (!id) continue;
      if (change.kind === "node" && doc.state.nodes[id]) refs.push(publicRef(refFor(mapId, doc.state, id)) as Args);
      if (change.kind === "graph-link" && doc.state.links?.[id]) refs.push(this.linkRef(mapId, doc.state, id));
    }
    const changed = {
      created: prior.changes.filter((change) => change.op === "create" && (change.kind === "node" || change.kind === "graph-link")).length,
      updated: (prior.intent === "reparent" ? reparentedNodes(prior.changes).size :
        prior.intent === "set-attribute" ? changedContentNodes(prior.changes).size : 0) ||
        (prior.changes.some(change => change.op === "update") ? 1 : 0),
      deleted: prior.changes.filter((change) => change.op === "delete" && (change.kind === "node" || change.kind === "graph-link")).length,
    };
    const created = refs.slice(0, 100);
    const createdTruncated = refs.length > 100;
    const receipt = changed.created ? { target: mapUri(mapId), command_id: prior.commandId, offset: 0, total: changed.created } : undefined;
    try {
      this.reconcile(context, mapId, doc, true);
      return { ok: true, committed: true, replayed: true, ...this.summary(context), changed, created, created_truncated: createdTruncated, ...(receipt ? { created_receipt: receipt } : {}) };
    } catch {
      return { ok: true, replayed: true, committed: true, context_id: context.id, revision: revision(doc), focus: publicRef(context.focus), requires_refocus: context.invalidated, event_cursor: context.cursor, changed, created, created_truncated: createdTruncated, warning: "The map was committed, but downstream notification failed. Read current state if a listener missed it." };
    }
  }
  private createdQuery(args: Args): { mapId: string; commandId: string } {
    fields(args, ["kind", "target", "command_id", "offset", "limit", "context_id", "minSeq"]);
    const commandId = str(args.command_id, "command_id", 200);
    const ref = this.resolve(args.target).ref;
    return { mapId: ref.mapId, commandId };
  }
  private createdResult(mapId: string, command: StoredCommand | null, args: Args): Args {
    if (!command) fail("TARGET_NOT_FOUND", "The creation receipt is unavailable.");
    const offset = page(args), limit = page(args, "limit", 50, 100);
    if (!limit) fail("INVALID_ARGUMENT", "limit must be positive.");
    const all = command.changes.filter(change => change.op === "create" && (change.kind === "node" || change.kind === "graph-link"));
    const result = readPage(all, offset, limit, change => {
      const id = encodeURIComponent(change.key[0]!);
      const kind = change.kind === "graph-link" ? "link" : change.after?.nodeType === "folder" ? "scope" : "node";
      const uri = `${mapUri(mapId)}/${kind}s/${id}`;
      const label = change.kind === "graph-link" ? change.after?.label : change.after?.text;
      return { uri, kind, name: typeof label === "string" ? label.slice(0, 240) : kind };
    });
    return { ok: true, items: result.items, total: all.length, offset, next_offset: result.next, command_id: command.commandId, commit_seq: command.seq };
  }
  private linkRef(mapId: string, state: AppState, linkId: string): { uri: string; name: string; kind: string } {
    const link = state.links![linkId]!;
    return { uri: linkUri(mapId, linkId), name: (link.label || edgeDetailsTitle(link, state.nodes)).slice(0, 240), kind: "link" };
  }
  private patchLink(link: Pick<GraphLink, "label" | "relationType" | "direction" | "attributes" | "extensions">, input: Args, state?: AppState): void {
    const entity = state && reifiedNodeId(link, state.nodes);
    if (input.attributes !== undefined) {
      const patch = object(input.attributes);
      if (Object.keys(patch).length > 100) fail("INVALID_ARGUMENT", "Use at most 100 attribute changes.");
      link.attributes = { ...link.attributes };
      for (const [key, value] of Object.entries(patch)) {
        if (key.startsWith(`${REIFIED_EXTENSION}/`)) fail("INVALID_OPERATION", "Reification references cannot be patched directly. Use m3e_create(kind=reify).");
        if (entity && key === LINK_DETAILS_ATTRIBUTE) fail("INVALID_OPERATION", "Reified details belong to the referenced node. Use the details argument.");
        if (!key || key.length > 200 || ["__proto__", "prototype", "constructor"].includes(key)) fail("INVALID_ARGUMENT", "Unsupported attribute name.");
        if (value === null) delete link.attributes[key];
        else {
          if (!hasNamePrefix(key) && !Object.prototype.hasOwnProperty.call(link.attributes, key)) fail("INVALID_ARGUMENT", "A new attribute name needs a prefix.");
          if (typeof value !== "string" || value.length > MAX_TEXT) fail("INVALID_ARGUMENT", "Attribute values must be text or null.");
          link.attributes[key] = value;
        }
      }
    }
    if (input.details !== undefined) {
      const details = this.detailsText(input.details);
      if (entity) state!.nodes[entity]!.details = details;
      else {
        link.attributes = { ...link.attributes };
        if (details) link.attributes[LINK_DETAILS_ATTRIBUTE] = details;
        else delete link.attributes[LINK_DETAILS_ATTRIBUTE];
      }
    }
    if (input.label === null) delete link.label;
    else if (input.label !== undefined) link.label = str(input.label, "label", 4000);
    if (input.relation_type === null) delete link.relationType;
    else if (input.relation_type !== undefined) {
      const type = str(input.relation_type, "relation_type", 200);
      if (!hasNamePrefix(type)) fail("INVALID_ARGUMENT", `relation_type needs a prefix, such as misc:${type} or m3e: for a built-in one.`);
      link.relationType = type;
    }
    if (input.direction !== undefined) {
      const direction = str(input.direction, "direction", 20);
      if (!LINK_DIRECTIONS.includes(direction)) fail("INVALID_ARGUMENT", "direction must be none, forward, backward or both.");
      link.direction = direction as GraphLink["direction"];
    }
  }
  private detailsText(value: unknown): string {
    if (value === null) return "";
    if (typeof value !== "string" || value.length > MAX_TEXT) return fail("INVALID_ARGUMENT", "details must be text (at most 32000 characters) or null.");
    return value;
  }
  private patchDetails(node: TreeNode, value: unknown): void {
    if (node.nodeType === "alias") fail("INVALID_OPERATION", "Alias details belong to its target. Update the target node.");
    node.details = this.detailsText(value);
  }
  private patchContent(node: TreeNode, input: Args, map: ReadMap): void {
    if (!CONTENT_FIELDS.some(field => input[field] !== undefined)) fail("INVALID_ARGUMENT", "Supply at least one content, Style or parent edge property.");
    if (input.details !== undefined) this.patchDetails(node, input.details);
    if (input.text !== undefined) {
      const text = str(input.text, "text");
      if (node.nodeType === "alias") {
        node.aliasLabel = text.trim();
        if (!node.isBroken) node.text = node.aliasLabel;
      } else node.text = text;
    }
    if (input.extensions !== undefined) this.patchExtensions(node, input.extensions);
    if (input.attributes !== undefined) this.patchAttributes(node, input.attributes, map);
    if (input.certainty !== undefined) setCertainty(node, input.certainty);
    if (input.edge_label !== undefined) {
      if (!node.parentId) fail("INVALID_TARGET", "The root node has no parent edge.");
      const label = input.edge_label === null ? null : str(input.edge_label, "edge_label", 4000);
      this.patchAttributes(node, { [EDGE_LABEL_ATTRIBUTE]: label }, map);
    }
    if (input.style === undefined) return;
    if (input.attributes && Object.prototype.hasOwnProperty.call(input.attributes, "m3e:style")) fail("INVALID_ARGUMENT", "Supply the Style patch once.");
    const patch = object(input.style);
    const existing = node.attributes?.["m3e:style"];
    let style: Args = {};
    if (existing !== undefined) {
      try { style = object(JSON.parse(existing)); }
      catch { fail("INVALID_STATE", "The existing node Style is invalid."); }
    }
    fields(patch, ["fill", "border", "text", "urgency", "importance", "status"]);
    for (const [key, value] of Object.entries(patch)) {
      if (value === null) delete style[key];
      else if (key === "urgency" || key === "importance") {
        if (!Number.isInteger(value) || Number(value) < 0 || Number(value) > 3) fail("INVALID_ARGUMENT", `${key} must be an integer from 0 to 3.`);
        style[key] = value;
      } else style[key] = str(value, key, 250);
    }
    this.patchAttributes(node, { "m3e:style": Object.keys(style).length ? JSON.stringify(style) : null }, map);
  }
  /** Attaches and detaches node types (Database_Spec 10.4). Detaching one keeps its values. */
  private patchExtensions(node: TreeNode, input: unknown): void {
    const patch = object(input);
    fields(patch, ["add", "remove"]);
    const listed = (key: "add" | "remove"): string[] => {
      const list = patch[key] ?? [];
      if (!Array.isArray(list) || list.length > 32) fail("INVALID_ARGUMENT", `extensions.${key} is a list of up to 32 extension names.`);
      return list.map((entry) => str(entry, `extensions.${key}`, 200));
    };
    const add = listed("add"), remove = listed("remove");
    if (!add.length && !remove.length) fail("INVALID_ARGUMENT", "Name at least one extension to add or remove.");
    const names = [...add, ...remove].map((entry) => parseExtensionRef(entry)?.name ?? entry);
    if (names.includes(IMAGE_EXTENSION)) fail("INVALID_OPERATION", "An image node is made from its file with m3e_create kind images.");
    const wrong = add.find((entry) => parseExtensionRef(entry)?.target !== "node");
    if (wrong !== undefined) fail("INVALID_ARGUMENT", `${wrong} is not a node type with its version, such as m3e:nodeType:task@1.`);
    this.setExtensions(node, extensionsAfter(node.extensions, { add, remove: names.slice(add.length) }));
  }
  private setExtensions(node: TreeNode, extensions: string[] | undefined): void {
    const problem = extensionsListError(extensions);
    if (problem) fail("INVALID_ARGUMENT", problem);
    if (node.nodeType === "alias") fail("INVALID_OPERATION", "An alias shows the node it points at. Attach the node type to that node.");
    if (carriesTask({ extensions }) && carriesTaskList({ extensions })) fail("INVALID_OPERATION", "A node is either a task or a list of tasks. Remove one of the two in the same call.");
    const attributes = fillRequiredDefaults(node.extensions, extensions, node.attributes, TEXT_FIELD_DEFS);
    if (attributes) node.attributes = attributes as TreeNode["attributes"];
    if (extensions) node.extensions = extensions;
    else delete node.extensions;
  }
  /** The id of the person or AI agent that an assignee reference names. */
  private assigneeId(reference: string, map: ReadMap): string {
    const { nodes } = map.doc.state;
    const ref = nodes[reference] ? refFor(map.mapId, map.doc.state, reference) : this.resolve(reference, map).ref;
    if (ref.mapId !== map.mapId) fail("INVALID_ARGUMENT", "An assignee must be a node of the same map.");
    if (!TASK_ASSIGNEE_EXTENSIONS.some((type) => carriesExtensionName(nodes[ref.nodeId]?.extensions, type))) {
      fail("INVALID_ARGUMENT", `${ref.name} does not stand for a person or an AI agent yet. Attach ${TASK_ASSIGNEE_EXTENSIONS[0]}@1 to that node first.`);
    }
    return ref.nodeId;
  }
  private patchAttributes(node: TreeNode, input: unknown, map: ReadMap): void {
    const patch = object(input);
    if (Object.keys(patch).length > 100) fail("INVALID_ARGUMENT", "Use at most 100 attribute changes at once.");
    node.attributes = { ...node.attributes };
    for (const [key, value] of Object.entries(patch)) {
      if (!key || key.length > 200 || ["__proto__", "prototype", "constructor"].includes(key)) fail("INVALID_ARGUMENT", "An attribute name is unsupported.");
      if (value !== null && !hasNamePrefix(key) && !Object.prototype.hasOwnProperty.call(node.attributes, key)) fail("INVALID_ARGUMENT", `A new attribute name needs a prefix, such as misc:${key} for a name made up on the spot or m3e: for a built-in one.`);
      const field = textField(key);
      if (value === null) {
        if (field?.required && carriesExtensionName(node.extensions, key.slice(0, key.lastIndexOf("/")))) fail("INVALID_ARGUMENT", `${key} is required while the node has that type.`);
        delete node.attributes[key];
        continue;
      }
      if (typeof value !== "string" || value.length > MAX_TEXT) fail("INVALID_ARGUMENT", "Attribute values must be text or null to remove a key.");
      const result = field ? fieldText(field, value, (reference) => this.assigneeId(reference, map)) : { text: value };
      if ("takes" in result) fail("INVALID_ARGUMENT", `${key} takes ${result.takes}.`);
      if (result.text === undefined) delete node.attributes[key];
      else node.attributes[key] = result.text;
    }
  }
  private feedback(args: Args, context?: Context): Args {
    fields(args, ["context_id", "what", "why", "where", "when", "who", "how"]);
    const entry: Args = { recorded_at: new Date().toISOString(), what: str(args.what, "what", 8192) };
    for (const key of ["why", "where", "when", "who", "how"]) entry[key] = args[key] === undefined ? null : str(args[key], key, 8192);
    entry.context = context ? { focus: publicRef(context.focus), revision: context.focus ? revision(context.baseline.get(context.focus.mapId)!) : null } : null;
    const dir = this.options.feedbackDir();
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    fs.appendFileSync(path.join(dir, "feedback.jsonl"), `${JSON.stringify(entry)}\n`, { encoding: "utf8", mode: 0o600 });
    return { ok: true, recorded_at: entry.recorded_at, message: "Feedback was appended to the local durable log." };
  }
}

export function mcpRequestAllowed(req: http.IncomingMessage, tailscaleAuthenticated = false): boolean {
  const address = req.socket.remoteAddress;
  // A unix-socket peer has no address: it is a process on this machine, like loopback
  // (the remote listens on a socket that only tailscale serve and the owner can reach).
  const unixPeer = address === undefined && !req.socket.destroyed;
  if (address && address !== "127.0.0.1" && address !== "::1" && address !== "::ffff:127.0.0.1") return false;
  try {
    if (tailscaleAuthenticated && (address || unixPeer) && req.headers.host && !/[\s/@\\?#]/.test(req.headers.host)) {
      const serve = new URL(`https://${req.headers.host}`);
      if (isTailscaleHttpsOrigin(serve)) return !req.headers.origin || req.headers.origin === serve.origin;
    }
    const host = new URL(`http://${req.headers.host || "localhost"}`).hostname;
    if (!["localhost", "127.0.0.1", "[::1]"].includes(host)) return false;
    if (req.headers.origin) {
      const origin = new URL(req.headers.origin);
      if (!["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname) || origin.host !== req.headers.host) return false;
    }
    return true;
  } catch { return false; }
}
