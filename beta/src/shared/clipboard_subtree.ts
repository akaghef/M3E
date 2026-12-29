import { remapReifiedAttributes } from "./edge_details";
/** Pure copy/paste of a subtree: alias targets, closed relation edges, and the values a node or relation edge holds. */

export type ClipboardNodeType = "text" | "meeting-card" | "image" | "folder" | "alias";
export type ClipboardAliasAccess = "read" | "write";
export type ClipboardLinkDirection = "none" | "forward" | "backward" | "both";
export type ClipboardLinkStyle = "default" | "dashed" | "soft" | "emphasis";
export type ClipboardLinkPort = "auto" | "left" | "right" | "top" | "bottom";

/** A JSON value. Attribute entries are copied in this shape, including numbers and lists. */
export type ClipboardJson =
  | null
  | boolean
  | number
  | string
  | ClipboardJson[]
  | { [key: string]: ClipboardJson };

export type ClipboardJsonRecord = { [key: string]: ClipboardJson };

export interface ClipboardNodeSource {
  id: string;
  nodeType?: string;
  text?: string;
  collapsed?: boolean;
  details?: string;
  note?: string;
  attributes?: object;
  link?: string;
  children?: readonly string[];
  targetNodeId?: string;
  aliasLabel?: string;
  access?: string;
  targetSnapshotLabel?: string;
  isBroken?: boolean;
  extensions?: readonly string[];
  certainty?: number;
  valid?: object;
  edgeRelationType?: string;
  edgeAttributes?: object;
  edgeExtensions?: readonly string[];
}

export interface ClipboardAlias {
  /** Id of the non-alias entity. Paste keeps this id. */
  target: string;
  label?: string;
  access: ClipboardAliasAccess;
  snapshotLabel?: string;
  broken: boolean;
}

/** Values copied for every node. Absent optional fields stay absent. */
export interface ClipboardNodeValues {
  nodeType: ClipboardNodeType;
  text: string;
  collapsed: boolean;
  details: string;
  note: string;
  attributes: ClipboardJsonRecord;
  link: string;
  extensions?: string[];
  certainty?: number;
  valid?: ClipboardJsonRecord;
  edgeRelationType?: string;
  edgeAttributes?: ClipboardJsonRecord;
  edgeExtensions?: string[];
}

export interface ClipboardSnapshotNode extends ClipboardNodeValues {
  /** Source node id. Paste allocates a different id. */
  id: string;
  alias?: ClipboardAlias;
  children: ClipboardSnapshotNode[];
}

export interface ClipboardRelationEdgeValues {
  relationType?: string;
  label?: string;
  direction?: ClipboardLinkDirection;
  style?: ClipboardLinkStyle;
  color?: string;
  sourcePort?: ClipboardLinkPort;
  targetPort?: ClipboardLinkPort;
  attributes?: object;
  extensions?: readonly string[];
}

export interface ClipboardRelationEdge extends ClipboardRelationEdgeValues {
  id?: string;
  sourceNodeId: string;
  targetNodeId: string;
}

export interface PastedSnapshotNode extends ClipboardNodeValues {
  id: string;
  sourceId: string;
  alias?: ClipboardAlias;
  children: PastedSnapshotNode[];
}

export interface PastedRelationEdge extends ClipboardRelationEdge {
  id: string;
}

export interface ClipboardPastePlan {
  idMap: Map<string, string>;
  roots: PastedSnapshotNode[];
  links: PastedRelationEdge[];
}

type FieldKind =
  | "node-type"
  | "string"
  | "boolean"
  | "json-record"
  | "string-list"
  | "finite-number"
  | "optional-string"
  | "link-direction"
  | "link-style"
  | "link-port";

interface CopiedField {
  key: string;
  kind: FieldKind;
  /** Written even when the source omits it. Optional fields stay absent instead. */
  always?: boolean;
}

/**
 * The values copy carries for a node. Capture, paste, the viewer conversions,
 * and clipboard-text reading all go through this list.
 * `attributes` is always present (an empty object when the source has none).
 * The other optional fields are omitted when the source omits them or the value has the wrong shape.
 */
export const NODE_VALUE_FIELDS = [
  { key: "nodeType", kind: "node-type", always: true },
  { key: "text", kind: "string", always: true },
  { key: "collapsed", kind: "boolean", always: true },
  { key: "details", kind: "string", always: true },
  { key: "note", kind: "string", always: true },
  { key: "attributes", kind: "json-record", always: true },
  { key: "link", kind: "string", always: true },
  { key: "extensions", kind: "string-list" },
  { key: "certainty", kind: "finite-number" },
  { key: "valid", kind: "json-record" },
  { key: "edgeRelationType", kind: "optional-string" },
  { key: "edgeAttributes", kind: "json-record" },
  { key: "edgeExtensions", kind: "string-list" },
] as const satisfies readonly CopiedField[];

/** Alias fields. They travel inside `ClipboardAlias`, not as a second copy of the node. */
export const ALIAS_VALUE_FIELDS = [
  "targetNodeId",
  "aliasLabel",
  "access",
  "targetSnapshotLabel",
  "isBroken",
] as const;

/** Relation-edge values. Endpoints and the edge id are assigned by paste, not copied. */
export const RELATION_VALUE_FIELDS = [
  { key: "relationType", kind: "optional-string" },
  { key: "label", kind: "optional-string" },
  { key: "direction", kind: "link-direction" },
  { key: "style", kind: "link-style" },
  { key: "color", kind: "optional-string" },
  { key: "sourcePort", kind: "link-port" },
  { key: "targetPort", kind: "link-port" },
  { key: "attributes", kind: "json-record" },
  { key: "extensions", kind: "string-list" },
] as const satisfies readonly CopiedField[];

/** TreeNode members whose values paste keeps. */
export const COPIED_TREE_NODE_FIELDS = [
  ...NODE_VALUE_FIELDS.map((field) => field.key),
  ...ALIAS_VALUE_FIELDS,
] as const;

/**
 * TreeNode members paste does not carry.
 * `id` is new. `children` is the subtree with new ids. The rest is the place or the history of the original.
 */
export const OMITTED_TREE_NODE_FIELDS = [
  "id",
  "parentId",
  "children",
  "scopeId",
  "edgeOutsideScope",
  "edgeOrder",
  "copyOf",
] as const;

/** GraphLink members whose values paste keeps. */
export const COPIED_GRAPH_LINK_FIELDS = RELATION_VALUE_FIELDS.map((field) => field.key);

/** GraphLink members paste rewrites: a new id, and endpoints on the pasted nodes. */
export const OMITTED_GRAPH_LINK_FIELDS = ["id", "sourceNodeId", "targetNodeId"] as const;

const LINK_DIRECTIONS = new Set<string>(["none", "forward", "backward", "both"]);
const LINK_STYLES = new Set<string>(["default", "dashed", "soft", "emphasis"]);
const LINK_PORTS = new Set<string>(["auto", "left", "right", "top", "bottom"]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function copyJsonValue(value: unknown): ClipboardJson | undefined {
  if (value === null || typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
  if (Array.isArray(value)) {
    const copy: ClipboardJson[] = [];
    for (const entry of value) {
      const item = copyJsonValue(entry);
      if (item === undefined) return undefined;
      copy.push(item);
    }
    return copy;
  }
  if (!isPlainObject(value)) return undefined;
  const copy: ClipboardJsonRecord = {};
  for (const [key, entry] of Object.entries(value)) {
    if (entry === undefined) continue;
    const item = copyJsonValue(entry);
    if (item === undefined) continue;
    copy[key] = item;
  }
  return copy;
}

function copyJsonRecord(value: unknown): ClipboardJsonRecord | undefined {
  const copy = copyJsonValue(value);
  if (!copy || typeof copy !== "object" || Array.isArray(copy)) return undefined;
  return copy;
}

function copyStringList(value: unknown): string[] | undefined {
  if (!Array.isArray(value) || !value.every((entry) => typeof entry === "string")) return undefined;
  return value.slice();
}

function nodeTypeOf(value: string | undefined): ClipboardNodeType {
  return value === "meeting-card" || value === "image" || value === "folder" || value === "alias" ? value : "text";
}

function readKind(kind: FieldKind, value: unknown): unknown {
  switch (kind) {
    case "node-type":
      return nodeTypeOf(typeof value === "string" ? value : undefined);
    case "string":
      return typeof value === "string" ? value : "";
    case "boolean":
      return value === true;
    case "optional-string":
      return typeof value === "string" ? value : undefined;
    case "string-list":
      return copyStringList(value);
    case "finite-number":
      return typeof value === "number" && Number.isFinite(value) ? value : undefined;
    case "json-record":
      return copyJsonRecord(value);
    case "link-direction":
      return typeof value === "string" && LINK_DIRECTIONS.has(value) ? value : undefined;
    case "link-style":
      return typeof value === "string" && LINK_STYLES.has(value) ? value : undefined;
    case "link-port":
      return typeof value === "string" && LINK_PORTS.has(value) ? value : undefined;
    default:
      return undefined;
  }
}

function defaultFor(kind: FieldKind): unknown {
  if (kind === "boolean") return false;
  if (kind === "node-type") return "text";
  if (kind === "json-record") return {};
  return "";
}

function readCopied(fields: readonly CopiedField[], source: object): Record<string, unknown> {
  const record = source as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const field of fields) {
    const value = readKind(field.kind, record[field.key]);
    if (value === undefined) {
      if (field.always) out[field.key] = defaultFor(field.kind);
      continue;
    }
    out[field.key] = value;
  }
  return out;
}

/** Deep copy of the node values. A missing optional field stays missing; a wrong shape is dropped. */
export function copiedNodeValues(source: object): ClipboardNodeValues {
  return readCopied(NODE_VALUE_FIELDS, source) as unknown as ClipboardNodeValues;
}

/** Deep copy of the relation-edge values. Endpoints are not part of this copy. */
export function copiedRelationEdgeValues(source: object): ClipboardRelationEdgeValues {
  return readCopied(RELATION_VALUE_FIELDS, source) as unknown as ClipboardRelationEdgeValues;
}

function nonEmpty(value: string | undefined): string | undefined {
  return value ? value : undefined;
}

/** Walk alias targets until a non-alias node. A missing id stays, and is broken. */
export function resolveAliasEntityTarget(
  targetId: string | undefined,
  lookup: Readonly<Record<string, ClipboardNodeSource | undefined>>,
): { target: string; broken: boolean } | undefined {
  if (!targetId) return undefined;
  const seen = new Set<string>();
  let id = targetId;
  while (!seen.has(id)) {
    seen.add(id);
    const node = lookup[id];
    if (!node || node.nodeType !== "alias") {
      return { target: id, broken: !node };
    }
    if (!node.targetNodeId) return { target: id, broken: true };
    id = node.targetNodeId;
  }
  return { target: targetId, broken: true };
}

function aliasFromSource(
  node: ClipboardNodeSource,
  lookup: Readonly<Record<string, ClipboardNodeSource | undefined>>,
): ClipboardAlias | undefined {
  if (node.nodeType !== "alias") return undefined;
  const resolved = resolveAliasEntityTarget(node.targetNodeId, lookup);
  const target = resolved?.target || node.targetNodeId || "";
  const live = Boolean(target && lookup[target] && lookup[target]?.nodeType !== "alias");
  const retargeted = Boolean(resolved && node.targetNodeId && resolved.target !== node.targetNodeId);
  return {
    target,
    label: nonEmpty(node.aliasLabel),
    access: node.access === "write" ? "write" : "read",
    snapshotLabel: nonEmpty(node.targetSnapshotLabel),
    broken: live ? (retargeted ? false : Boolean(node.isBroken)) : true,
  };
}

function captureNode(
  nodeId: string,
  rangeNodes: Readonly<Record<string, ClipboardNodeSource | undefined>>,
  lookup: Readonly<Record<string, ClipboardNodeSource | undefined>>,
  seen: Set<string>,
): ClipboardSnapshotNode | null {
  if (seen.has(nodeId)) return null;
  const node = rangeNodes[nodeId];
  if (!node) return null;
  seen.add(nodeId);
  const children: ClipboardSnapshotNode[] = [];
  for (const childId of node.children || []) {
    const child = captureNode(childId, rangeNodes, lookup, seen);
    if (child) children.push(child);
  }
  const values = copiedNodeValues(node);
  const alias = aliasFromSource(node, lookup);
  return {
    id: node.id || nodeId,
    ...values,
    nodeType: alias ? "alias" : values.nodeType === "alias" ? "text" : values.nodeType,
    ...(alias ? { alias } : {}),
    children,
  };
}

export function collectClipboardNodeIds(snapshots: readonly ClipboardSnapshotNode[], ids = new Set<string>()): Set<string> {
  for (const snapshot of snapshots) {
    if (snapshot.id) ids.add(snapshot.id);
    collectClipboardNodeIds(snapshot.children, ids);
  }
  return ids;
}

function presentRelationEdge(link: ClipboardRelationEdge): ClipboardRelationEdge {
  return {
    ...(link.id ? { id: link.id } : {}),
    sourceNodeId: link.sourceNodeId,
    targetNodeId: link.targetNodeId,
    ...copiedRelationEdgeValues(link),
  };
}

/** Relation edges whose source and target are both inside `nodeIds`. */
export function closedRelationEdges<T extends ClipboardRelationEdge>(
  links: readonly T[],
  nodeIds: ReadonlySet<string>,
): T[] {
  const closed: T[] = [];
  for (const link of links) {
    if (!nodeIds.has(link.sourceNodeId) || !nodeIds.has(link.targetNodeId)) continue;
    closed.push(presentRelationEdge(link) as T);
  }
  return closed;
}

export function captureClipboard(
  rootIds: readonly string[],
  rangeNodes: Readonly<Record<string, ClipboardNodeSource | undefined>>,
  links: readonly ClipboardRelationEdge[],
  aliasLookup?: Readonly<Record<string, ClipboardNodeSource | undefined>>,
): { snapshots: ClipboardSnapshotNode[]; links: ClipboardRelationEdge[] } {
  const lookup = aliasLookup ?? rangeNodes;
  const seen = new Set<string>();
  const snapshots: ClipboardSnapshotNode[] = [];
  for (const rootId of rootIds) {
    const snapshot = captureNode(rootId, rangeNodes, lookup, seen);
    if (snapshot) snapshots.push(snapshot);
  }
  return {
    snapshots,
    links: closedRelationEdges(links, collectClipboardNodeIds(snapshots)),
  };
}

function indexSnapshots(snapshots: readonly ClipboardSnapshotNode[], byId: Map<string, ClipboardSnapshotNode>): void {
  for (const snapshot of snapshots) {
    byId.set(snapshot.id, snapshot);
    indexSnapshots(snapshot.children, byId);
  }
}

/** Keep the entity id. Do not point the pasted alias at another alias or at a new id. */
function aliasForPaste(alias: ClipboardAlias, byId: ReadonlyMap<string, ClipboardSnapshotNode>): ClipboardAlias {
  const seen = new Set<string>();
  let target = alias.target;
  while (target && !seen.has(target)) {
    seen.add(target);
    const node = byId.get(target);
    if (!node || node.nodeType !== "alias" || !node.alias?.target) break;
    target = node.alias.target;
  }
  const node = target ? byId.get(target) : undefined;
  return {
    target,
    label: alias.label,
    access: alias.access === "write" ? "write" : "read",
    snapshotLabel: alias.snapshotLabel,
    broken: node ? node.nodeType === "alias" : alias.broken,
  };
}

function pasteNode(
  snapshot: ClipboardSnapshotNode,
  allocateId: () => string,
  idMap: Map<string, string>,
  byId: ReadonlyMap<string, ClipboardSnapshotNode>,
): PastedSnapshotNode {
  const id = allocateId();
  idMap.set(snapshot.id, id);
  const values = copiedNodeValues(snapshot);
  const alias = snapshot.alias ? aliasForPaste(snapshot.alias, byId) : undefined;
  return {
    id,
    sourceId: snapshot.id,
    ...values,
    nodeType: alias ? "alias" : values.nodeType === "alias" ? "text" : values.nodeType,
    ...(alias ? { alias } : {}),
    children: snapshot.children.map((child) => pasteNode(child, allocateId, idMap, byId)),
  };
}

export function pasteClipboard(
  snapshots: readonly ClipboardSnapshotNode[],
  links: readonly ClipboardRelationEdge[],
  allocateId: () => string,
): ClipboardPastePlan {
  const byId = new Map<string, ClipboardSnapshotNode>();
  indexSnapshots(snapshots, byId);
  const idMap = new Map<string, string>();
  const roots = snapshots.map((snapshot) => pasteNode(snapshot, allocateId, idMap, byId));
  // Database_Spec 12.8 JA4: a reference between two nodes inside the range goes to the pasted copy.
  // An alias whose entity was copied with it points at that copy; one whose entity is outside keeps the shared target.
  const retarget = (node: PastedSnapshotNode): void => {
    const target = node.alias?.target;
    const copied = target ? idMap.get(target) : undefined;
    const entity = target ? byId.get(target) : undefined;
    if (node.alias && copied && entity && entity.nodeType !== "alias") {
      node.alias = { ...node.alias, target: copied, broken: false };
    }
    node.children.forEach(retarget);
  };
  roots.forEach(retarget);
  const pastedLinks: PastedRelationEdge[] = [];
  for (const link of links) {
    const sourceNodeId = idMap.get(link.sourceNodeId);
    const targetNodeId = idMap.get(link.targetNodeId);
    if (!sourceNodeId || !targetNodeId || sourceNodeId === targetNodeId) continue;
    const values = copiedRelationEdgeValues(link);
    pastedLinks.push({
      id: allocateId(),
      sourceNodeId,
      targetNodeId,
      ...values,
      attributes: remapReifiedAttributes(values.attributes as ClipboardJsonRecord | undefined, idMap),
    });
  }
  return { idMap, roots, links: pastedLinks };
}
