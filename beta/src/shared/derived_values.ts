// Σ values (Database_Spec 9.1, 10.8): values a node gathers from the nodes in its range.
// A Σ value is a pure function of the canonical state. It is never written to a record or an
// attribute, and it never reads another Σ value, so there are no cycles. The server and the
// viewer call the same function and get the same value for the same state.

import type { AppState, TreeNode } from "./types";
import { childrenOnScope, edgeScopeRootOf, isOnScope, isScopeRootNode } from "./scope_plane";

export type SigmaScalar = string | number | boolean;
export type SigmaConditionValue = SigmaScalar | SigmaScalar[] | { $this: string };
/** Attribute key -> expected value. `$extension` tests membership in `extensions`. */
export type SigmaCondition = Record<string, SigmaConditionValue>;

export interface SigmaDef {
  name: string;
  over: "children" | "descendants" | { relation: string; direction: "in" | "out" };
  on?: SigmaCondition;
  where?: SigmaCondition;
  fn: "sum" | "count" | "min" | "max";
  field?: string | string[];
  by?: string;
  nested?: "stop" | "all";
}

export interface SigmaValue {
  /** Absent for min/max when no number was found. A map when the definition has `by`. */
  value?: number | Record<string, number>;
  /** Nodes that met `where`. */
  n: number;
  /** Of those, nodes whose `field` held no number. */
  missing: number;
}

/** The part of an extensionDef record the evaluator reads (10.2 plus `derived` from 10.8). */
export interface SigmaTypeDef {
  name: string;
  version: number;
  fields?: Array<{ name: string; default?: unknown; [key: string]: unknown }>;
  derived?: SigmaDef[];
}

/** Attribute that holds a node's own Σ definitions (10.8). */
export const NODE_DERIVED_DEFS_ATTR = "m3e:derivedDefs";

const SIGMA_NAME = /^[^:@\s]+:derived:[^:@\s]+$/;

/** Why `raw` is not a usable Σ definition; undefined when it is. */
export function sigmaDefError(raw: unknown): string | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return "Σ definition is not an object.";
  const def = raw as Record<string, unknown>;
  if (typeof def.name !== "string" || !SIGMA_NAME.test(def.name)) return "Σ definition name is not prefix:derived:name.";
  const over = def.over;
  const overOk = over === "children" || over === "descendants" || (Boolean(over) && typeof over === "object"
    && typeof (over as Record<string, unknown>).relation === "string"
    && ((over as Record<string, unknown>).direction === "in" || (over as Record<string, unknown>).direction === "out"));
  if (!overOk) return `Σ ${def.name} has an unknown over.`;
  if (def.fn !== "sum" && def.fn !== "count" && def.fn !== "min" && def.fn !== "max") return `Σ ${def.name} has an unknown fn.`;
  const fieldOk = typeof def.field === "string" || (Array.isArray(def.field) && def.field.length > 0 && def.field.every((f) => typeof f === "string"));
  if (def.fn !== "count" && !fieldOk) return `Σ ${def.name} needs field.`;
  if (def.by !== undefined && typeof def.by !== "string") return `Σ ${def.name} has a by that is not a key.`;
  if (def.nested !== undefined && def.nested !== "stop" && def.nested !== "all") return `Σ ${def.name} has an unknown nested.`;
  for (const key of ["on", "where"] as const) {
    const cond = def[key];
    if (cond !== undefined && (!cond || typeof cond !== "object" || Array.isArray(cond))) return `Σ ${def.name} ${key} is not a condition.`;
  }
  return undefined;
}

function isAlias(node: TreeNode): boolean {
  return node.nodeType === "alias";
}

/** The origin's plane (9.1 rule 4): the scope it roots, or else the scope its parent edge lies on. */
function originPlane(state: AppState, origin: TreeNode): string {
  return isScopeRootNode(state.rootId, origin) ? origin.id : edgeScopeRootOf(state.nodes, state.rootId, origin.id);
}

function carries(node: TreeNode, name: string): boolean {
  return (node.extensions ?? []).some((entry) => entry === name || entry.startsWith(`${name}@`));
}

export class SigmaContext {
  private readonly defaults = new Map<string, unknown>();
  private readonly typeDefs: SigmaTypeDef[];

  constructor(typeDefs: readonly SigmaTypeDef[]) {
    this.typeDefs = [...typeDefs];
    for (const def of typeDefs) {
      for (const field of def.fields ?? []) {
        if (field.default !== undefined) this.defaults.set(`${def.name}/${field.name}`, field.default);
      }
    }
  }

  /** The attribute value, or the extension field default when the node carries that extension (10.3, 10.2). */
  read(node: TreeNode, key: string): unknown {
    const value = node.attributes?.[key];
    if (value !== undefined) return value;
    const slash = key.lastIndexOf("/");
    if (slash > 0 && carries(node, key.slice(0, slash))) return this.defaults.get(key);
    return undefined;
  }

  /** Σ definitions that apply to a node: its types' `derived`, then its own, the node winning by name. */
  defsFor(node: TreeNode): SigmaDef[] {
    const byName = new Map<string, SigmaDef>();
    for (const type of this.typeDefs) {
      if (!(node.extensions ?? []).includes(`${type.name}@${type.version}`)) continue;
      for (const def of type.derived ?? []) byName.set(def.name, def);
    }
    const own = node.attributes?.[NODE_DERIVED_DEFS_ATTR];
    if (own) {
      try {
        const parsed = JSON.parse(own) as unknown;
        if (Array.isArray(parsed)) for (const def of parsed) if (sigmaDefError(def) === undefined) byName.set((def as SigmaDef).name, def as SigmaDef);
      } catch {
        // An unreadable list is kept as the user wrote it and contributes nothing.
      }
    }
    return [...byName.values()];
  }
}

function same(actual: unknown, expected: SigmaScalar): boolean {
  return actual !== undefined && actual !== null && String(actual) === String(expected);
}

function meets(ctx: SigmaContext, node: TreeNode, cond: SigmaCondition | undefined, origin: TreeNode): boolean {
  if (!cond) return true;
  for (const [key, expected] of Object.entries(cond)) {
    if (key === "$extension") {
      const names = Array.isArray(expected) ? expected : [expected];
      if (!names.some((name) => typeof name === "string" && carries(node, name))) return false;
      continue;
    }
    const actual = ctx.read(node, key);
    if (expected && typeof expected === "object" && !Array.isArray(expected)) {
      const target = ctx.read(origin, expected.$this);
      if (target === undefined || !same(actual, target as SigmaScalar)) return false;
    } else if (Array.isArray(expected)) {
      if (!expected.some((item) => same(actual, item))) return false;
    } else if (!same(actual, expected)) {
      return false;
    }
  }
  return true;
}

function numberOf(ctx: SigmaContext, node: TreeNode, field: string | string[] | undefined): number | undefined {
  const keys = field === undefined ? [] : Array.isArray(field) ? field : [field];
  for (const key of keys) {
    const raw = ctx.read(node, key);
    if (typeof raw === "number" && Number.isFinite(raw)) return raw;
    if (typeof raw === "string" && raw.trim() !== "" && Number.isFinite(Number(raw))) return Number(raw);
  }
  return undefined;
}

/** The nodes of the range that meet `where`, in tree order (9.1 rules 4 and 5). */
export function sigmaRange(state: AppState, ctx: SigmaContext, origin: TreeNode, def: SigmaDef): TreeNode[] {
  const out: TreeNode[] = [];
  const take = (node: TreeNode): boolean => {
    const ok = meets(ctx, node, def.where, origin);
    if (ok) out.push(node);
    return ok;
  };
  const plane = originPlane(state, origin);
  if (def.over === "children" || def.over === "descendants") {
    const deep = def.over === "descendants";
    const visit = (parent: TreeNode) => {
      // Only parent edges that lie on the origin's plane are followed (rule 4).
      for (const childId of childrenOnScope(state.nodes, state.rootId, parent, plane)) {
        const child = state.nodes[childId];
        if (!child || isAlias(child)) continue;
        const matched = take(child);
        if (deep && (!matched || def.nested === "all")) visit(child);
      }
    };
    visit(origin);
    return out;
  }
  const { relation, direction } = def.over;
  for (const link of Object.values(state.links ?? {})) {
    if (link.relationType !== relation) continue;
    const otherId = direction === "out"
      ? (link.sourceNodeId === origin.id ? link.targetNodeId : undefined)
      : (link.targetNodeId === origin.id ? link.sourceNodeId : undefined);
    const other = otherId ? state.nodes[otherId] : undefined;
    if (!other || isAlias(other) || !isOnScope(state.nodes, state.rootId, other.id, plane)) continue;
    take(other);
  }
  return out;
}

/** One Σ value of `originId`, or undefined when the origin does not meet `on` (9.1). */
export function evaluateSigma(state: AppState, ctx: SigmaContext, originId: string, def: SigmaDef): SigmaValue | undefined {
  const origin = state.nodes[originId];
  if (!origin || isAlias(origin) || !meets(ctx, origin, def.on, origin)) return undefined;
  const range = sigmaRange(state, ctx, origin, def);
  const groups = new Map<string, number[]>();
  const counts = new Map<string, number>();
  let missing = 0;
  for (const node of range) {
    const group = def.by === undefined ? "" : String(ctx.read(node, def.by) ?? "");
    counts.set(group, (counts.get(group) ?? 0) + 1);
    if (def.fn === "count") continue;
    const value = numberOf(ctx, node, def.field);
    if (value === undefined) { missing += 1; continue; }
    const list = groups.get(group) ?? [];
    list.push(value);
    groups.set(group, list);
  }
  const reduce = (values: number[]): number => def.fn === "sum" ? values.reduce((a, b) => a + b, 0)
    : def.fn === "min" ? Math.min(...values) : Math.max(...values);
  const result: SigmaValue = { n: range.length, missing };
  if (def.by === undefined) {
    if (def.fn === "count") result.value = range.length;
    else if (def.fn === "sum") result.value = reduce(groups.get("") ?? []);
    else if (groups.has("")) result.value = reduce(groups.get("")!);
    return result;
  }
  const map: Record<string, number> = {};
  if (def.fn === "count") for (const [group, count] of counts) map[group] = count;
  else for (const [group, values] of groups) map[group] = reduce(values);
  result.value = map;
  return result;
}

/** Every Σ value of a node, keyed by Σ name. Empty when the node has no Σ definition. */
export function evaluateDerived(state: AppState, ctx: SigmaContext, nodeId: string): Record<string, SigmaValue> {
  const node = state.nodes[nodeId];
  if (!node) return {};
  const out: Record<string, SigmaValue> = {};
  for (const def of ctx.defsFor(node)) {
    const value = evaluateSigma(state, ctx, nodeId, def);
    if (value) out[def.name] = value;
  }
  return out;
}
