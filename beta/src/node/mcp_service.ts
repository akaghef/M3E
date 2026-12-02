"use strict";

import { isCertainty } from "../shared/record_model/certainty";
import fs from "fs";
import path from "path";
import { randomUUID } from "crypto";
import type http from "http";
import type { AppState, SavedMap, TreeNode } from "../shared/types";
import { parseMapPath, resolveNodePath } from "../shared/path_resolve";
import { parseIndentedTextToNodes } from "./indented_text_parser";
import { RapidMvpModel } from "./rapid_mvp";
import { awaitDurableCommit, commitMapCommand, readCommittedCommand, type StoredCommand } from "./map_commit";
import { storedCommandFromLine } from "./record_store/legacy_api";
import { diffState } from "../shared/map_changes";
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

const TOOLS = ["m3e_context", "m3e_get", "m3e_cypher", "m3e_create", "m3e_update", "m3e_delete", "m3e_feedback"];
const DOCUMENTS = ["glossary", "data-model", "map-manager", "operations", "mindmap-format"].map((name) => `m3e://docs/${name}`);
const MAX_CONTEXTS = 256;
const MAX_EVENTS = 256;
const MAX_BATCH = 1000;
const MAX_TEXT = 32_000;
const CONTEXT_TTL = 8 * 60 * 60 * 1000;
/** Records a participation remembers having been shown, newest kept (provenance, Database_Spec 6). */
const READ_SET_LIMIT = 10_000;
type Args = Record<string, unknown>;
type Ref = { mapId: string; nodeId: string; kind: "map" | "scope" | "node"; uri: string; name: string; ancestors: string[] };
type Event = { cursor: number; type: string; message: string; [key: string]: unknown };
type Context = {
  id: string; dbPath: string; focus: Ref | null; subscriptions: Map<string, Ref>;
  baseline: Map<string, SavedMap>; observed: Map<string, string>; invalidated: boolean;
  events: Event[]; cursor: number; touched: number; listeners: Set<(event: Event) => void>;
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

export interface M3eMcpServiceOptions {
  dbPath: () => string;
  feedbackDir: () => string;
  onSaved?: (mapId: string, savedAt: string) => void;
  canWrite?: (mapId: string) => string | null;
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
    if ((args.attributes !== undefined || args.certainty !== undefined) && args.text === undefined) return "set-attribute";
    return "rename";
  }
  if (args.kind === "copy") return "clone";
  return "assert";
}
function object(value: unknown): Args {
  if (!value || typeof value !== "object" || Array.isArray(value)) fail("INVALID_ARGUMENT", "Arguments must be an object.");
  return value as Args;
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
function linkUri(mapId: string, linkId: string): string { return `${mapUri(mapId)}/links/${encodeURIComponent(linkId)}`; }
/** GraphLinks are addressed by their own URI; they are never node targets. */
function parseLinkUri(value: unknown): { mapId: string; linkId: string } | null {
  const match = typeof value === "string" ? /^m3e:\/\/maps\/([^/?#]+)\/links\/([^/?#]+)$/.exec(value.trim()) : null;
  if (!match) return null;
  try { return { mapId: decodeURIComponent(match[1]!), linkId: decodeURIComponent(match[2]!) }; }
  catch { return fail("INVALID_TARGET", "The resource URI has invalid escaping."); }
}
const LINK_DIRECTIONS = ["none", "forward", "backward", "both"];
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
function revision(doc: SavedMap): string { return RapidMvpModel.savedRevision(doc); }
function rawModel(state: AppState): RapidMvpModel {
  const model = new RapidMvpModel();
  model.state = copy(state);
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
  private readonly contexts = new Map<string, Context>();
  /** Set only for the synchronous `call` that follows a Neo4j prefetch. Absent means "not prefetched". */
  private prefetchedCommands: PrefetchedCommand | null = null;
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

  private context(id: unknown): Context {
    const key = str(id, "context_id", 100);
    const context = this.contexts.get(key);
    if (!context || context.dbPath !== this.options.dbPath() || Date.now() - context.touched > CONTEXT_TTL) {
      this.contexts.delete(key);
      fail("CONTEXT_EXPIRED", "Participation has ended or expired. Enter the map again.");
    }
    context.touched = Date.now();
    return context;
  }
  private resolve(target: unknown): { ref: Ref; doc: SavedMap } {
    const value = str(target, "target", 4096).trim();
    const uri = /^m3e:\/\/maps\/([^/?#]+)(?:\/(scopes|nodes)\/([^/?#]+))?$/.exec(value);
    if (uri) {
      let mapId: string; let nodeId: string | undefined;
      try { mapId = decodeURIComponent(uri[1]!); nodeId = uri[3] ? decodeURIComponent(uri[3]) : undefined; }
      catch { return fail("INVALID_TARGET", "The resource URI has invalid escaping."); }
      const doc = saved(this.options.dbPath(), mapId);
      const id = nodeId ?? doc.state.rootId;
      const ref = refFor(mapId, doc.state, id);
      if (uri[2] === "scopes" && id !== doc.state.rootId && doc.state.nodes[id]!.nodeType !== "folder") fail("SCOPE_NOT_FOUND", "The requested scope boundary no longer exists.");
      return { ref, doc };
    }
    const match = /^M:\(([^)]*)\)(?:\s*>?\s*(.*))?$/i.exec(value);
    if (!match) fail("INVALID_TARGET", "Use an M3E resource URI or a canonical M:(map name)> path.");
    const maps = RapidMvpModel.listMaps(this.options.dbPath(), { includeArchived: true }).filter((map) => map.label === match[1]);
    if (maps.length !== 1) fail(maps.length ? "PATH_AMBIGUOUS" : "MAP_NOT_FOUND", maps.length ? "More than one map has that name. Select its resource URI." : "No map has that name.");
    const doc = saved(this.options.dbPath(), maps[0]!.id);
    if (!match[2]?.trim()) return { ref: refFor(maps[0]!.id, doc.state, doc.state.rootId), doc };
    const parsed = parseMapPath(value);
    if (!parsed) fail("INVALID_TARGET", "The node path is empty.");
    const result = resolveNodePath(doc.state, parsed.segments);
    if (!result.ok) fail(result.error.code, result.error.message);
    return { ref: refFor(maps[0]!.id, doc.state, result.nodeId), doc };
  }
  private emit(context: Context, type: string, message: string, data: Args = {}): void {
    const event: Event = { cursor: ++context.cursor, type, message, ...data, focus: publicRef(context.focus), requires_refocus: context.invalidated };
    // Bound both individual deltas and the aggregate replay response.
    if (Array.isArray(event.changed_nodes)) {
      while (event.changed_nodes.length && Buffer.byteLength(JSON.stringify(event)) > 24_000) { event.changed_nodes.pop(); event.requires_read = true; }
    }
    context.events.push(event);
    while (context.events.length > MAX_EVENTS || (context.events.length > 1 && Buffer.byteLength(JSON.stringify(context.events)) > 240_000)) context.events.shift();
    for (const listener of context.listeners) { try { listener(event); } catch { context.listeners.delete(listener); } }
  }
  private reconcile(context: Context, mapId: string, doc: SavedMap | null, ownChange = false): void {
    const nextRevision = doc ? revision(doc) : "deleted";
    if (context.observed.get(mapId) === nextRevision) return;
    context.observed.set(mapId, nextRevision);
    const previous = context.baseline.get(mapId);
    const watched = [...context.subscriptions.values(), ...(context.focus ? [context.focus] : [])].filter((ref) => ref.mapId === mapId);
    const relevantIds = new Set<string>();
    for (const ref of watched) {
      if (previous?.state.nodes[ref.nodeId]) for (const id of descendants(previous.state, ref.nodeId)) relevantIds.add(id);
      if (doc?.state.nodes[ref.nodeId]) for (const id of descendants(doc.state, ref.nodeId)) relevantIds.add(id);
    }
    const changedIds = [...relevantIds].filter((id) => JSON.stringify(previous?.state.nodes[id]) !== JSON.stringify(doc?.state.nodes[id]));
    const relevantLinks = (state?: AppState) => Object.values(state?.links ?? {}).filter((link) => relevantIds.has(link.sourceNodeId) || relevantIds.has(link.targetNodeId));
    const linksChanged = JSON.stringify(relevantLinks(previous?.state)) !== JSON.stringify(relevantLinks(doc?.state));
    const payloadChanged = JSON.stringify(scopePayload(previous?.state, relevantIds)) !== JSON.stringify(scopePayload(doc?.state, relevantIds));
    if (doc && previous && !ownChange && !changedIds.length && !linksChanged && !payloadChanged) {
      // Parent topology can change outside the subtree. Keep the retreat chain current.
      if (context.focus?.mapId === mapId && doc.state.nodes[context.focus.nodeId]) context.focus = refFor(mapId, doc.state, context.focus.nodeId, context.focus.kind);
      for (const [uri, ref] of context.subscriptions) {
        if (ref.mapId === mapId && doc.state.nodes[ref.nodeId]) context.subscriptions.set(uri, refFor(mapId, doc.state, ref.nodeId, ref.kind));
      }
      // Full-map CAS stays current without making unrelated scope changes interrupt this participant.
      context.baseline.set(mapId, doc);
      return;
    }
    const changes = changedIds.slice(0, 30).map((id) => {
      const old = previous?.state.nodes[id], node = doc?.state.nodes[id];
      const state = node ? doc!.state : previous!.state;
      const changedFields = [...new Set([...Object.keys(old ?? {}), ...Object.keys(node ?? {})])].filter((key) => JSON.stringify((old as unknown as Args)?.[key]) !== JSON.stringify((node as unknown as Args)?.[key]));
      return { ...publicRef(refFor(mapId, state, id)), change: !old ? "created" : !node ? "deleted" : "updated", changed_fields: changedFields, ...(node ? { text: node.text.slice(0, 2000), node_type: node.nodeType ?? "text", child_count: node.children.length, attributes: Object.fromEntries(Object.entries(node.attributes ?? {}).slice(0, 12).map(([key, value]) => [key.slice(0, 100), value.slice(0, 500)])) } : {}) };
    });
    // The nodes whose content the event shows (the first 30 that still exist).
    const shownIds = changedIds.slice(0, 30).filter((id) => doc?.state.nodes[id]);
    const attributesTruncated = changedIds.some((id) => {
      const entries = Object.entries(doc?.state.nodes[id]?.attributes ?? {});
      return entries.length > 12 || entries.some(([key, value]) => key.length > 100 || value.length > 500);
    });
    const delta = { changed_nodes: changes, changed_count: changedIds.length, links_changed: linksChanged, scope_payload_changed: payloadChanged, requires_read: changedIds.length > 30 || linksChanged || payloadChanged || attributesTruncated || changes.some((change) => change.changed_fields.some((field) => !["text", "attributes", "nodeType", "id"].includes(field)) || (change.text?.length ?? 0) >= 2000 || JSON.stringify(change.attributes ?? {}).length >= 6000), affected_resources: watched.slice(0, 10).map((ref) => ref.uri) };
    let invalidated = false;
    if (context.focus?.mapId === mapId) {
      const old = context.focus;
      const node = doc?.state.nodes[old.nodeId];
      if (!node || (old.kind === "scope" && old.nodeId !== doc?.state.rootId && node.nodeType !== "folder")) {
        const ancestor = old.ancestors.find((id) => doc?.state.nodes[id] && (old.kind !== "scope" || id === doc.state.rootId || doc.state.nodes[id]!.nodeType === "folder"));
        context.focus = ancestor && doc ? refFor(mapId, doc.state, ancestor) : null;
        context.invalidated = true; invalidated = true;
        this.observe(context, mapId, { nodes: shownIds });
        this.emit(context, "focus_invalidated", "The focused boundary disappeared. Re-evaluate and explicitly focus a surviving target before writing.", { map_uri: mapUri(mapId), affected_uri: old.uri, revision: nextRevision, ...delta });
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
    if (!invalidated && !ownChange) this.observe(context, mapId, { nodes: shownIds });
    if (!invalidated && !ownChange) this.emit(context, "map_changed", "The map changed. Review the change before applying further edits.", { map_uri: mapUri(mapId), revision: nextRevision, ...delta });
  }
  /** Called by the server's real change broadcast, never by a polling timer. */
  notifyMapChanged(mapId: string): void {
    const dbPath = this.options.dbPath();
    let doc: SavedMap | null = null;
    let loaded = false;
    for (const context of this.contexts.values()) {
      if (context.dbPath !== dbPath) continue;
      if (context.focus?.mapId !== mapId && ![...context.subscriptions.values()].some((ref) => ref.mapId === mapId)) continue;
      if (!loaded) {
        loaded = true;
        try { doc = saved(dbPath, mapId); } catch { /* map deletion */ }
      }
      this.reconcile(context, mapId, doc);
    }
  }
  events(contextId: string, after = 0): any {
    try {
      const context = this.context(contextId);
      if (!Number.isSafeInteger(after) || after < 0 || after > context.cursor) fail("INVALID_CURSOR", "The event cursor is invalid.");
      const overflow = after < (context.events[0]?.cursor ?? 1) - 1;
      return { ok: true, events: context.events.filter((event) => event.cursor > after), event_cursor: context.cursor, resync_required: overflow, requires_refocus: context.invalidated, focus: publicRef(context.focus) };
    } catch (err) { return this.error(err); }
  }
  listen(contextId: string, listener: (event: Event) => void): () => void {
    const context = this.context(contextId);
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
    const node = focus && doc?.state.nodes[focus.nodeId];
    return {
      context_id: context.id, revision: doc ? revision(doc) : null, focus: publicRef(focus),
      subscriptions: [...context.subscriptions.values()].map(publicRef), event_cursor: context.cursor,
      requires_refocus: context.invalidated, operations: TOOLS, documents: DOCUMENTS,
      snapshot: node && doc && focus ? { node_count: descendants(doc.state, node.id).length, child_count: node.children.length, children: node.children.slice(0, 40).map((id) => publicRef(refFor(focus.mapId, doc.state, id))), children_truncated: node.children.length > 40 } : null,
    };
  }
  private error(err: unknown): Args {
    if (err instanceof McpError) return { ok: false, error: { code: err.code, message: err.message } };
    if ((err as Error)?.message === "REVISION_CONFLICT") return { ok: false, error: { code: "REVISION_CONFLICT", message: "The saved map changed before commit. Refresh the context before retrying." } };
    return { ok: false, error: { code: "INVALID_OPERATION", message: "The Core rejected this operation. No partial batch was saved." } };
  }
  /**
   * `m3e_get` may name `minSeq`. The read waits until the journal and, when an engine is
   * attached, the engine have applied it. `call` stays synchronous and does not wait.
   */
  async callAsync(tool: string, input: unknown): Promise<any> {
    if (tool === "m3e_cypher") return readMcpCypher(input);
    const store = activeRecordStore();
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
    const writes = WRITE_TOOLS.has(tool);
    this.prefetchedCommands = null;
    if (writes && store && input !== null && typeof input === "object") {
      const args = input as Args;
      const commandId = typeof args.command_id === "string" ? args.command_id : undefined;
      const contextId = typeof args.context_id === "string" ? args.context_id : undefined;
      const focus = contextId ? this.contexts.get(contextId)?.focus : undefined;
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
    let result: ReturnType<M3eMcpService["call"]>;
    try {
      result = this.call(tool, input);
    } finally {
      this.prefetchedCommands = null;
    }
    if (writes && store && result?.ok) {
      const held = await awaitDurableCommit(store);
      if (!held.ok) return { ok: false, error: { code: held.code, message: held.error } };
    }
    return result;
  }
  call(tool: string, input: unknown): any {
    let context: Context | undefined;
    try {
      const args = object(input);
      if (!TOOLS.includes(tool)) fail("UNKNOWN_TOOL", "This operation is not available.");
      if (tool === "m3e_cypher") fail("ASYNC_REQUIRED", "Cypher requires the asynchronous Neo4j read path.");
      if (args.context_id !== undefined) context = this.context(args.context_id);
      if (tool === "m3e_context") return this.participate(args, context);
      if (tool === "m3e_get") return this.get(args, context);
      if (tool === "m3e_feedback") return this.feedback(args, context);
      if (!context) fail("CONTEXT_REQUIRED", "Enter a map or scope before writing.");
      return this.mutate(tool, args, context);
    } catch (err) {
      return { ...this.error(err), ...(context ? { context_id: context.id, focus: publicRef(context.focus), requires_refocus: context.invalidated, event_cursor: context.cursor } : {}) };
    }
  }
  private participate(args: Args, context?: Context): Args {
    fields(args, ["action", "target", "context_id"]);
    const action = str(args.action, "action", 30);
    if (action === "enter") {
      if (context) fail("INVALID_ARGUMENT", "Enter creates a new participation; omit context_id.");
      const { ref, doc } = this.resolve(args.target);
      for (const [id, old] of this.contexts) if (Date.now() - old.touched > CONTEXT_TTL) this.contexts.delete(id);
      if (this.contexts.size >= MAX_CONTEXTS) fail("CONTEXT_LIMIT", "Too many active participations. Leave unused contexts first.");
      context = { id: randomUUID(), dbPath: this.options.dbPath(), focus: ref, subscriptions: new Map([[ref.uri, ref]]), baseline: new Map([[ref.mapId, doc]]), observed: new Map([[ref.mapId, revision(doc)]]), invalidated: false, events: [], cursor: 0, touched: Date.now(), listeners: new Set(), readSet: new Map(), ownSeqs: new Set() };
      this.contexts.set(context.id, context);
    } else {
      if (!context) fail("CONTEXT_REQUIRED", "Enter a map or scope first.");
      if (action === "leave") {
        this.emit(context, "context_left", "Participation ended.");
        this.contexts.delete(context.id);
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
        if (action === "subscribe" && context.baseline.has(ref.mapId)) this.reconcile(context, ref.mapId, doc);
        if (context.subscriptions.size >= 32 && !context.subscriptions.has(ref.uri)) fail("SUBSCRIPTION_LIMIT", "Use at most 32 subscriptions per participation.");
        if (action === "focus") { context.focus = ref; context.invalidated = false; }
        context.subscriptions.set(ref.uri, ref);
        // Subscribing is not an acknowledgement of stale focus state.
        if (action === "focus" || !context.baseline.has(ref.mapId)) context.baseline.set(ref.mapId, doc);
        context.observed.set(ref.mapId, revision(doc));
      }
    }
    return { ok: true, ...this.summary(context) };
  }
  private get(args: Args, context?: Context): Args {
    fields(args, ["kind", "target", "context_id", "query", "offset", "limit", "link_offset", "payload_offset", "minSeq", ...STATE_OPTIONS]);
    const kind = str(args.kind, "kind", 20);
    const offset = page(args), limit = page(args, "limit", 50, 100);
    if (!limit) fail("INVALID_ARGUMENT", "limit must be positive.");
    if (kind === "maps" || kind === "search") {
      if (STATE_OPTIONS.some((key) => args[key] !== undefined)) fail("INVALID_ARGUMENT", "Traversal and format options are supported only when reading state.");
      const query = args.query === undefined ? "" : str(args.query, "query", 200).toLocaleLowerCase();
      const items: Args[] = [];
      const scope = kind === "search" && (args.target || context?.focus) ? this.resolve(args.target ?? context!.focus!.uri) : null;
      for (const map of RapidMvpModel.listMaps(this.options.dbPath())) {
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
    if (args.stop_at_collapsed !== undefined && typeof args.stop_at_collapsed !== "boolean") {
      fail("INVALID_ARGUMENT", "stop_at_collapsed must be a boolean.");
    }
    const stopAtCollapsed = args.stop_at_collapsed === true;
    const { ref, doc } = this.resolve(args.target ?? context?.focus?.uri);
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
            case "certainty": value = node.certainty ?? -1; break;
            case "scope": value = scopeUri; break;
            case "edge_label": value = parentUri ? edgeLabel : undefined; break;
            case "target_uri": value = node.targetNodeId
              ? `${mapUri(ref.mapId)}/nodes/${encodeURIComponent(node.targetNodeId)}` : undefined; break;
            case "alias_access": value = node.targetNodeId ? node.access ?? "read" : undefined; break;
            case "is_broken": value = node.targetNodeId ? Boolean(node.isBroken) : undefined; break;
            case "details": case "note": case "link": value = node[property] ?? ""; break;
            case "collapsed": value = node.collapsed ?? false; break;
            case "attributes": value = node.attributes ?? {}; break;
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
        certainty: node.certainty ?? -1,
        content_truncated: node.text !== basic.text || (node.details ?? "") !== clip(node.details) ||
          (node.note ?? "") !== clip(node.note) || (node.link ?? "") !== clip(node.link) ||
          JSON.stringify(node.attributes ?? {}) !== JSON.stringify(attributes),
        children: children.slice(0, 100).map((child) => readRef(child)?.uri), child_count: children.length,
        ...(node.targetNodeId ? { target_uri: `${mapUri(ref.mapId)}/nodes/${encodeURIComponent(node.targetNodeId)}`, alias_access: node.access ?? "read", is_broken: Boolean(node.isBroken) } : {}),
      };
    }, !detailed);
    const links = Object.values(state.links ?? {}).filter((link) => (!detailed || stopAtCollapsed)
      ? selected.has(link.sourceNodeId) && selected.has(link.targetNodeId)
      : selected.has(link.sourceNodeId) || selected.has(link.targetNodeId));
    const linkOffset = page(args, "link_offset");
    const linkPage = readPage(links, linkOffset, limit, (link) => {
      const uri = linkUri(ref.mapId, link.id);
      if (!detailed) return {
        uri, source_uri: readRef(link.sourceNodeId)?.uri, target_uri: readRef(link.targetNodeId)?.uri,
        ...(properties.has("relation_label") && link.label !== undefined ? { label: link.label } : {}),
        ...(properties.has("relation_type") && link.relationType !== undefined ? { relation_type: link.relationType } : {}),
        ...(properties.has("direction") ? { direction: link.direction ?? "none" } : {}),
      };
      return { uri, ...link, ...(link.label ? { label: clip(link.label) } : {}), ...(link.relationType ? { relationType: clip(link.relationType) } : {}) };
    }, !detailed);
    const payload = detailed ? scopePayload(state, selected) : [];
    const payloadPage = readPage(payload, page(args, "payload_offset"), limit, (entry) => {
      const text = JSON.stringify(entry.value);
      return text.length > 24_000 ? { kind: entry.kind, key: entry.key, value_preview: text.slice(0, 24_000), content_truncated: true } : { ...entry, content_truncated: false };
    });
    if (context) {
      this.observe(context, ref.mapId, {
        nodes: walk.slice(offset, offset + nodes.items.length).map((entry) => entry.id),
        links: links.slice(linkOffset, linkOffset + linkPage.items.length).map((link) => link.id),
      });
    }
    const metadata = {
      ok: true, target: withName(publicRef(ref)), revision: revision(doc), total: walk.length, link_total: links.length,
      offset, limit, next_offset: nodes.next, next_link_offset: linkPage.next,
      ...(context ? { context_id: context.id, requires_refocus: context.invalidated, event_cursor: context.cursor } : {}),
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
  private mutate(tool: string, args: Args, context: Context): Args {
    const allowed = tool === "m3e_create" ? ["kind", "context_id", "target", "text", "attributes", "certainty", "source", "mfh", "structure", "import_key", "label", "relation_type", "direction", "deep", "expected_revision", "command_id"] : tool === "m3e_update" ? ["kind", "context_id", "target", "text", "attributes", "certainty", "parent", "expected_revision", "command_id", "mode", "relation_type", "depth", "entities", "reason", "band", "name", "confirm", "snapshot_id", "nodes", "retention_ms", "retention_bytes", "scope_key", "entity", "unlink"] : ["context_id", "target", "expected_revision", "command_id", "operation", "parent", "at"];
    fields(args, allowed);
    if (context.invalidated || !context.focus) fail("FOCUS_INVALIDATED", "The focused boundary disappeared. Explicitly focus a surviving target before writing.");
    const mapId = context.focus.mapId;
    const commandId = optionalCommandId(args.command_id);
    if (commandId) {
      const cached = this.prefetchedCommand(mapId, commandId);
      const prior = cached !== undefined ? cached : readCommittedCommand(this.options.dbPath(), mapId, commandId);
      if (prior) return this.replayedMutation(context, mapId, prior);
    }
    let current: SavedMap;
    try { current = saved(this.options.dbPath(), mapId); }
    catch { this.reconcile(context, mapId, null); return fail("FOCUS_INVALIDATED", "The focused map disappeared. Enter or focus a surviving map."); }
    this.reconcile(context, mapId, current);
    if (context.invalidated) fail("FOCUS_INVALIDATED", "The focused boundary disappeared. Explicitly focus a surviving target before writing.");
    const expected = args.expected_revision === undefined ? revision(context.baseline.get(mapId)!) : str(args.expected_revision, "expected_revision", 100);
    if (expected !== revision(current)) fail("REVISION_CONFLICT", "The map changed since the retained context. Read the relevant state or explicitly refocus before retrying.");
    const blocked = this.options.canWrite?.(mapId);
    if (blocked) fail("WRITE_UNAVAILABLE", blocked);
    const model = rawModel(current.state);
    const created: string[] = [];
    const createdLinks: string[] = [];
    let deletedLinks = 0;
    let declared: Array<{ rk: string; rev: number }> = [];
    const before = Object.keys(current.state.nodes).length;
    let updated = 0;
    let intent = commandIntent(tool, args);
    const deletedLink = tool === "m3e_delete" ? parseLinkUri(args.target) : null;
    if (tool === "m3e_create" && args.kind === "link" && args.target === undefined) fail("INVALID_ARGUMENT", "A relation edge needs both source and target nodes.");
    const resolved = deletedLink ? null : this.resolve(args.target ?? context.focus!.uri);
    if ((deletedLink?.mapId ?? resolved!.ref.mapId) !== mapId) fail("FOCUS_MAP_MISMATCH", "Focus the destination map before editing it.");
    const target = resolved?.ref.nodeId ?? "";
    if (deletedLink) {
      if (args.operation !== undefined || args.parent !== undefined || args.at !== undefined) {
        fail("INVALID_ARGUMENT", "operation applies to a node. A relation edge URI deletes only that relation edge.");
      }
      if (!model.state.links?.[deletedLink.linkId]) fail("TARGET_NOT_FOUND", "The requested relation edge no longer exists.");
      model.removeLink(deletedLink.linkId); deletedLinks = 1;
    } else if (tool === "m3e_create") {
      const kind = str(args.kind, "kind", 30);
      const common = ["kind", "context_id", "target", "expected_revision", "command_id"];
      fields(args, [...common, ...(kind === "node" ? ["text", "attributes", "certainty", "deep"] : kind === "copy" ? ["source"] : kind === "import_mfh" ? ["mfh"] : kind === "import_structure" ? ["structure", "import_key"] : kind === "link" ? ["source", "label", "relation_type", "direction"] : [])]);
      if (kind !== "link" && model.state.nodes[target]!.nodeType === "alias") fail("INVALID_OPERATION", "Alias nodes cannot own children.");
      if (kind === "link") {
        // A GraphLink is a non-tree relation from source to target; it never changes ownership.
        const source = this.resolve(args.source);
        if (source.ref.mapId !== mapId) fail("FOCUS_MAP_MISMATCH", "Both relation edge endpoints must be in the focused map.");
        const direction = args.direction === undefined ? undefined : str(args.direction, "direction", 20);
        if (direction !== undefined && !LINK_DIRECTIONS.includes(direction)) fail("INVALID_ARGUMENT", "direction must be none, forward, backward or both.");
        const label = args.label === undefined ? undefined : str(args.label, "label", 4000);
        const relationType = args.relation_type === undefined ? undefined : str(args.relation_type, "relation_type", 200);
        if (relationType !== undefined && !hasNamePrefix(relationType)) fail("INVALID_ARGUMENT", `relation_type needs a prefix, such as misc:${relationType} for a name made up on the spot or m3e: for a built-in one.`);
        try {
          createdLinks.push(model.addLink(source.ref.nodeId, target, { label, relationType, direction: direction as "none" | "forward" | "backward" | "both" | undefined }));
        } catch (error) {
          fail("INVALID_OPERATION", (error as Error).message);
        }
      } else if (kind === "node") {
        const id = model.addNode(target, str(args.text, "text")); created.push(id);
        if (args.attributes !== undefined) this.patchAttributes(model.state.nodes[id]!, args.attributes);
        if (args.certainty !== undefined) setCertainty(model.state.nodes[id]!, args.certainty);
        if (args.deep !== undefined) {
          if (args.deep === "new") intent = "create-deep";
          else if (args.deep && typeof args.deep === "object" && !Array.isArray(args.deep) && typeof (args.deep as { target?: unknown }).target === "string") {
            const entity = this.resolve((args.deep as { target: string }).target);
            if (entity.ref.mapId !== mapId) fail("FOCUS_MAP_MISMATCH", "The existing Deep entity is in another map.");
            const createdNode = model.state.nodes[id]!;
            createdNode.nodeType = "alias";
            createdNode.targetNodeId = entity.ref.nodeId;
            createdNode.access = "write";
          } else fail("INVALID_ARGUMENT", "deep is \"new\" or {target}.");
        }
      }
      else if (kind === "copy") {
        const source = this.resolve(args.source);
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
          return { ok: true, ...this.summary(context), changed: { created: 0, updated: 0, deleted: 0 }, created: [publicRef(refFor(mapId, model.state, prior.id))], replayed: true };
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
        const add = (id: string, parent: string, sourceParent: string | null): string => {
          const n = byId.get(id);
          if (!n || visited.has(id) || n.parent !== sourceParent) fail("INVALID_STRUCTURE", "The tree has missing, repeated or inconsistent ownership.");
          visited.add(id);
          const real = model.addNode(parent, n.title as string); created.push(real);
          // Reuse native attributes, including incoming tree-edge labels and provenance.
          if (n.attributes !== undefined) this.patchAttributes(model.state.nodes[real]!, n.attributes);
          for (const child of n.children as unknown[]) add(str(child, "child", 200), real, id);
          return real;
        };
        const root = add(str(graph.roots[0], "root", 200), target, null);
        if (visited.size !== byId.size) fail("INVALID_STRUCTURE", "The tree contains unreachable nodes.");
        model.setScopeBoundary(root, true);
        model.state.nodes[root]!.attributes = { ...model.state.nodes[root]!.attributes, "m3e:flashImportKey": key, "m3e:band": "flash", "m3e:status": "unverified" };
      } else if (kind === "import_mfh") {
        const text = str(args.mfh, "mfh", 300_000);
        let depth = 0, count = 0;
        for (const line of text.split(/\r?\n/)) {
          if (!line.trim()) continue;
          if (/^details:\s*/i.test(line.trim()) && count) continue;
          const heading = /^(#{1,6})\s+(.+)$/.exec(line);
          if (!heading || heading[2]!.length > MAX_TEXT || heading[1]!.length > depth + 1) fail("INVALID_MFH", "MF-H requires headings starting at # without skipped levels; details: may follow a heading.");
          depth = heading[1]!.length;
          if (++count > MAX_BATCH) fail("BATCH_LIMIT", "Use at most 1000 headings per atomic import.");
        }
        if (!count) fail("INVALID_MFH", "MF-H contains no headings.");
        const parsed = parseIndentedTextToNodes(text, target, () => model._newId());
        model._pushHistory();
        for (const node of parsed) { model.state.nodes[node.id] = node; created.push(node.id); if (node.parentId === target) model.state.nodes[target]!.children.push(node.id); }
      } else fail("INVALID_ARGUMENT", "Unknown create kind.");
    } else if (tool === "m3e_update") {
      const kind = str(args.kind, "kind", 40);
      const storeKinds = new Set(["project", "write-back", "link-entity", "set-band", "promote", "named-snapshot", "delete-named-snapshot"]);
      if (storeKinds.has(kind)) return this.storeUpdate(context, mapId, kind, args, target, commandId);
      fields(args, ["kind", "context_id", "target", "expected_revision", "command_id", ...(kind === "content" ? ["text", "attributes", "certainty"] : kind === "move" ? ["parent", "outside_scope"] : [])]);
      if (kind === "content") {
        if (args.text === undefined && args.attributes === undefined && args.certainty === undefined) fail("INVALID_ARGUMENT", "Content update needs text, attributes or certainty.");
        if (args.text !== undefined) {
          const text = str(args.text, "text");
          if (model.state.nodes[target]!.nodeType === "alias") model.renameAlias(target, text); else model.editNode(target, text);
        }
        if (args.attributes !== undefined) this.patchAttributes(model.state.nodes[target]!, args.attributes);
        if (args.certainty !== undefined) setCertainty(model.state.nodes[target]!, args.certainty);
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
    if (changes.length === 0) return { ok: true, ...this.summary(context), changed: { created: 0, updated: 0, deleted: 0 }, created: [], created_truncated: false };
    const sentCommandId = commandId ?? randomUUID();
    const committed = commitMapCommand(this.options.dbPath(), mapId, {
      commandId: sentCommandId,
      actor: { kind: "ai-agent", id: context.id },
      intent,
      provenance: this.provenanceOf(context, declared),
      changes,
    }, expected, this.issuerAccount(context));
    if (!committed.ok) {
      if (committed.code === "CONFLICT" || committed.code === "NOT_FOUND") fail("REVISION_CONFLICT", "The map changed since the retained context. Read the relevant state or explicitly refocus before retrying.");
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
    const changed = { created: created.length + createdLinks.length, updated, deleted: Math.max(0, before - Object.keys(result.state.nodes).length) + deletedLinks };
    const createdRefs = [...created.slice(0, 100).map((id) => publicRef(refFor(mapId, result.state, id))), ...createdLinks.map((id) => this.linkRef(mapId, result.state, id))].slice(0, 100);
    const createdTruncated = created.length + createdLinks.length > 100;
    try {
      this.reconcile(context, mapId, result, true);
      // The shared server broadcast reaches other participants; this path also supports embedded consumers.
      this.notifyMapChanged(mapId);
      this.options.onSaved?.(mapId, result.savedAt);
      return { ok: true, ...this.summary(context), changed, created: createdRefs, created_truncated: createdTruncated };
    } catch {
      // Commit succeeded; downstream delivery must never invite a duplicate mutation retry.
      return { ok: true, committed: true, context_id: context.id, revision: revision(result), focus: publicRef(context.focus), requires_refocus: context.invalidated, event_cursor: context.cursor, changed, created: createdRefs, created_truncated: createdTruncated, warning: "The map was committed, but downstream notification failed. Read current state if a listener missed it." };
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
      this.notifyMapChanged(mapId);
      this.options.onSaved?.(mapId, result.savedAt);
      return { ok: true, ...this.summary(context), changed, created: [], created_truncated: false };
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
      updated: prior.changes.some((change) => change.op === "update") ? 1 : 0,
      deleted: prior.changes.filter((change) => change.op === "delete" && (change.kind === "node" || change.kind === "graph-link")).length,
    };
    const created = refs.slice(0, 100);
    const createdTruncated = refs.length > 100;
    try {
      this.reconcile(context, mapId, doc, true);
      this.notifyMapChanged(mapId);
      this.options.onSaved?.(mapId, prior.savedAt);
      return { ok: true, replayed: true, ...this.summary(context), changed, created, created_truncated: createdTruncated };
    } catch {
      return { ok: true, replayed: true, committed: true, context_id: context.id, revision: revision(doc), focus: publicRef(context.focus), requires_refocus: context.invalidated, event_cursor: context.cursor, changed, created, created_truncated: createdTruncated, warning: "The map was committed, but downstream notification failed. Read current state if a listener missed it." };
    }
  }
  private linkRef(mapId: string, state: AppState, linkId: string): { uri: string; name: string; kind: string } {
    const link = state.links![linkId]!;
    return { uri: linkUri(mapId, linkId), name: (link.label || `${name(state.nodes[link.sourceNodeId]!)} → ${name(state.nodes[link.targetNodeId]!)}`).slice(0, 240), kind: "link" };
  }
  private patchAttributes(node: TreeNode, input: unknown): void {
    const patch = object(input);
    if (Object.keys(patch).length > 100) fail("INVALID_ARGUMENT", "Use at most 100 attribute changes at once.");
    node.attributes = { ...node.attributes };
    for (const [key, value] of Object.entries(patch)) {
      if (!key || key.length > 200 || ["__proto__", "prototype", "constructor"].includes(key)) fail("INVALID_ARGUMENT", "An attribute name is unsupported.");
      if (value !== null && !hasNamePrefix(key) && !Object.prototype.hasOwnProperty.call(node.attributes, key)) fail("INVALID_ARGUMENT", `A new attribute name needs a prefix, such as misc:${key} for a name made up on the spot or m3e: for a built-in one.`);
      if (value === null) delete node.attributes[key];
      else if (typeof value === "string" && value.length <= MAX_TEXT) node.attributes[key] = value;
      else fail("INVALID_ARGUMENT", "Attribute values must be text or null to remove a key.");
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
