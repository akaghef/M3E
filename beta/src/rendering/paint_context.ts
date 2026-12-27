// What the common side hands a node painter besides the node itself: names, Σ values, the clock, and the
// finished rows of the nodes it draws in its own box (Database_Spec 10.6). A painter looks nothing up.

import {
  extensionAttributeKeys, resolvePainter, type DirectSurface, type NodeDerivedValues, type NodePainter, type PaintRow, type PaintRows,
} from "./node_draw_registry";
import { NAMELESS, referenceIds } from "./node_fields";
import type { TreeNode } from "../shared/types";

export interface PaintContext {
  now: number;
  refLabels?: Record<string, string>;
  derived?: NodeDerivedValues;
  fieldsOpen?: boolean;
  readOnly?: boolean;
  picture?: boolean;
  view?: Readonly<Record<string, string>>;
  rows?: PaintRows;
}

export interface PaintContextSource {
  state: { nodes: Record<string, TreeNode>; rootId: string };
  surface: DirectSurface;
  now: number;
  readOnly: boolean;
  /** This surface takes no presses inside a box. */
  picture: boolean;
  label(node: TreeNode): string;
  derived(node: TreeNode): NodeDerivedValues | undefined;
  fieldsOpen(nodeId: string): boolean;
  /** How this page shows a node, by switch name. */
  view(nodeId: string): Readonly<Record<string, string>> | undefined;
  /** True for a scope whose inside this page has not loaded. */
  unloaded(scopeRootId: string): boolean;
}

/** The contexts of one drawing. Layout, painting and hit boxes all read the same one, so they cannot disagree. */
export class PaintContexts {
  private readonly contexts = new Map<string, PaintContext | undefined>();
  private readonly keys = new Map<string, string>();

  constructor(private readonly source: PaintContextSource) {}

  /** Undefined for a node whose painter asks for nothing. */
  of(node: TreeNode): PaintContext | undefined {
    if (!node.extensions?.length) return undefined;
    if (!this.contexts.has(node.id)) this.contexts.set(node.id, this.build(node));
    return this.contexts.get(node.id);
  }

  /** Changes when the context can change what the painter measures. The clock counts in minutes. */
  key(node: TreeNode): string {
    const context = this.of(node);
    if (!context) return "";
    let key = this.keys.get(node.id);
    if (key === undefined) this.keys.set(node.id, key = JSON.stringify({ ...context, now: Math.floor(context.now / 60_000) }));
    return key;
  }

  private painter(node: TreeNode): NodePainter {
    // Only an extension brings a painter that asks, and that one wins over the root's.
    return resolvePainter({ extensions: node.extensions, nodeType: node.nodeType || "text", isRoot: false, surface: this.source.surface });
  }

  private build(node: TreeNode): PaintContext | undefined {
    const { source } = this;
    const painter = this.painter(node);
    if (!painter.fieldContext) return undefined;
    const view = source.view(node.id);
    const gathered = painter.rows?.({ state: source.state, nodeId: node.id, view: view ?? {}, now: source.now, unloaded: source.unloaded });
    return {
      now: source.now,
      ...this.values(node, painter),
      ...(source.fieldsOpen(node.id) ? { fieldsOpen: true } : {}),
      ...(source.readOnly ? { readOnly: true } : {}),
      ...(source.picture ? { picture: true } : {}),
      ...(view ? { view } : {}),
      ...(gathered ? { rows: { counts: gathered.counts, rows: gathered.rows.flatMap(({ nodeId, path }) => this.row(nodeId, path)) } } : {}),
    };
  }

  private row(nodeId: string, path: readonly string[]): PaintRow[] {
    const { nodes } = this.source.state;
    const node = nodes[nodeId];
    if (!node) return [];
    return [{
      nodeId,
      text: this.source.label(node),
      attributes: Object.fromEntries(extensionAttributeKeys(node.extensions).map((key) => [key, node.attributes?.[key]])),
      place: path.map((id) => this.name(id)),
      ...this.values(node, this.painter(node)),
    }];
  }

  private values(node: TreeNode, painter: NodePainter): Pick<PaintContext, "refLabels" | "derived"> {
    const { nodes } = this.source.state;
    const refLabels: Record<string, string> = {};
    for (const key of painter.references ?? []) {
      for (const id of referenceIds(node.attributes?.[key], (candidate) => Boolean(nodes[candidate]))) {
        if (nodes[id]) refLabels[id] = this.name(id);
      }
    }
    const derived = this.source.derived(node);
    return { ...(Object.keys(refLabels).length ? { refLabels } : {}), ...(derived ? { derived } : {}) };
  }

  /** A name for the screen, never the id. */
  private name(id: string): string {
    const node = this.source.state.nodes[id];
    const label = node ? this.source.label(node).trim() : "";
    return !label || label === id ? NAMELESS : label;
  }
}

/** Rows as they look now: which are selected, and which a view filter leaves out. */
export function markRows(rows: PaintRows, selected: (id: string) => boolean, dimmed: (id: string) => boolean): PaintRows {
  return { ...rows, rows: rows.rows.map((row) => ({ ...row, selected: selected(row.nodeId), dimmed: dimmed(row.nodeId) })) };
}
