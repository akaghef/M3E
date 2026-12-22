import type { PaintCommand } from "./webgl_scene_tiles";
import type { DirectTheme } from "./paint_factory";
import { DEFAULT_THEME } from "./paint_factory";
import type { AgentPaintPayload, FolderPreviewPayload, TablePaintModel } from "./paint_payloads";

export type DirectSurface = "tree" | "scatter";

/** One Σ value of a node (Database_Spec 9.1), computed before the painter runs. */
export interface NodeDerivedValue {
  value?: number | Record<string, number>;
  /** Nodes the Σ value gathered. */
  n: number;
  /** Of those, nodes that held no number. */
  missing: number;
}

/**
 * Everything a node painter may read. No DOM, no other nodes.
 * `width` and `height` are the rectangle the painter draws inside.
 */
export interface NodePaintInput {
  id: string;
  text: string;
  body: string;
  nodeType: string;
  extensions: string[];
  attributes: Record<string, string | undefined>;
  labelLines: string[];
  width: number;
  height: number;
  fontSize: number;
  surface: DirectSurface;
  isRoot: boolean;
  selected: boolean;
  primary: boolean;
  relationEndpoint: boolean;
  /** Disperse collapsed group. The label already carries the count. */
  collapsedGroup?: boolean;
  /** Hidden children. The folder scope word steps past the count pill when this is set. */
  collapsedCount?: number;
  /** Layout box height before the visual box grew to the hit height. Table placement uses it. */
  layoutHeight?: number;
  /** Camera zoom. Agent level of detail reads it. Layout measure does not. */
  zoom?: number;
  table?: TablePaintModel;
  agent?: AgentPaintPayload;
  preview?: FolderPreviewPayload;
  /** Σ values of this node, keyed by Σ name. Absent when its types define none. */
  derived?: Record<string, NodeDerivedValue>;
  theme: DirectTheme;
}

/** Circle in the painter's box, origin at the visual top-left. The common side uses it for edge ends. */
export interface ConnectionCircle {
  kind: "circle";
  cx: number;
  cy: number;
  r: number;
}

export interface LabelBox {
  x: number;
  y: number;
  w: number;
  fontSize: number;
  lineHeight: number;
}

export interface NodePainter {
  key: string;
  /** Attribute keys this painter reads, including extension field keys. */
  attributes: string[];
  /**
   * "own" replaces the shared text measure and gives the node a box of its own. "own-on-tree" does so
   * on Tree and leaves Disperse its shared disc. Everything else keeps the existing layout measure.
   */
  layout?: "default" | "own" | "own-on-tree";
  /** Surfaces that still draw SVG do not know this painter: they measure and draw the node as plain text. */
  directOnly?: boolean;
  /** Where the centred label stands in a box of its own. The label editor is laid over it. */
  labelBox?(input: NodePaintInput): LabelBox;
  /** Where edges meet this node. Absent means the shared scatter disc. */
  connection?(input: NodePaintInput): ConnectionCircle | null;
  /** When true, this painter replaces the node body. Checked after extension painters. */
  select?(input: NodePaintInput): boolean;
  /** Extra local hit rectangles, for example table rows. They do not replace the node painter. */
  hits?(input: NodePaintInput): Array<{ nodeId: string; x: number; y: number; w: number; h: number }>;
  measure(input: NodePaintInput): { w: number; h: number };
  draw(input: NodePaintInput): PaintCommand[];
}

const painters = new Map<string, NodePainter>();
const contentPainters: NodePainter[] = [];

export function registerNodePainter(painter: NodePainter): void {
  painters.set(painter.key, painter);
}

/** Content matchers run after extension painters. A repeat registration moves the painter to the end. */
export function registerContentPainter(painter: NodePainter): void {
  const index = contentPainters.findIndex((item) => item.key === painter.key);
  if (index >= 0) contentPainters.splice(index, 1);
  contentPainters.push(painter);
}

export function unregisterNodePainter(key: string): void {
  painters.delete(key);
}

export function painterFor(key: string): NodePainter | undefined {
  return painters.get(key);
}

function extensionName(entry: string): string {
  return entry.replace(/@[1-9]\d*$/, "");
}

/** Attribute keys that the painters of these extensions declare. Layout passes them to `measure`. */
export function extensionAttributeKeys(extensions: readonly string[] | undefined): string[] {
  return (extensions || []).flatMap((entry) => painters.get(extensionName(entry))?.attributes ?? []);
}

/**
 * One painter draws the interior. The first registered extension in string order wins,
 * then the tree display root, then the built-in kind, then plain text.
 * An alias is a core kind and is always drawn as an alias (Database_Spec 10.1).
 */
export function resolvePainter(args: {
  extensions?: readonly string[];
  nodeType?: string;
  isRoot: boolean;
  surface: DirectSurface;
  id?: string;
  text?: string;
  body?: string;
  attributes?: Record<string, string | undefined>;
  fontSize?: number;
  width?: number;
  height?: number;
  agent?: AgentPaintPayload;
}): NodePainter {
  const extensions = args.nodeType === "alias" ? [] : [...(args.extensions || [])].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  for (const entry of extensions) {
    const painter = painters.get(extensionName(entry));
    if (painter) return painter;
  }
  if (contentPainters.length) {
    const probe = emptyPaintInput({
      id: args.id,
      text: args.text,
      body: args.body,
      nodeType: args.nodeType,
      extensions: args.extensions ? [...args.extensions] : [],
      attributes: args.attributes,
      fontSize: args.fontSize,
      width: args.width,
      height: args.height,
      surface: args.surface,
      isRoot: args.isRoot,
      agent: args.agent,
    });
    for (const painter of contentPainters) {
      if (painter.select?.(probe)) return painter;
    }
  }
  if (args.isRoot && args.surface === "tree") {
    const root = painters.get("root");
    if (root) return root;
  }
  const byType = args.nodeType ? painters.get(args.nodeType) : undefined;
  if (byType) return byType;
  const text = painters.get("text");
  if (!text) throw new Error("The text node painter is not registered.");
  return text;
}

export function ownsBox(painter: NodePainter, surface: DirectSurface): boolean {
  return painter.layout === "own" || (painter.layout === "own-on-tree" && surface === "tree");
}

/**
 * Size from a painter that owns its measure. Null when layout should keep the shared text measure.
 * `direct` is true on the surfaces that paint commands, Tree and Disperse.
 */
export function ownNodeMeasure(input: NodePaintInput, options?: { direct?: boolean }): { w: number; h: number } | null {
  const painter = resolvePainter(input);
  if (!ownsBox(painter, input.surface) || (painter.directOnly && !options?.direct)) return null;
  return painter.measure(input);
}

/** Where the label stands in the node's own box, or null when it is laid out like plain text. */
export function ownLabelBox(input: NodePaintInput): LabelBox | null {
  const painter = resolvePainter(input);
  return ownsBox(painter, input.surface) ? painter.labelBox?.(input) ?? null : null;
}

/** Connection circle declared by the painter, or null when the shared disc rule applies. */
export function connectionOf(input: NodePaintInput): ConnectionCircle | null {
  return resolvePainter(input).connection?.(input) ?? null;
}

export function emptyPaintInput(partial: Partial<NodePaintInput> = {}): NodePaintInput {
  return {
    id: partial.id || "n",
    text: partial.text || "",
    body: partial.body || "",
    nodeType: partial.nodeType || "text",
    extensions: partial.extensions || [],
    attributes: partial.attributes || {},
    labelLines: partial.labelLines || [partial.text || ""],
    width: partial.width ?? 120,
    height: partial.height ?? 38,
    fontSize: partial.fontSize ?? 16,
    surface: partial.surface || "tree",
    isRoot: partial.isRoot ?? false,
    selected: partial.selected ?? false,
    primary: partial.primary ?? false,
    relationEndpoint: partial.relationEndpoint ?? false,
    collapsedGroup: partial.collapsedGroup ?? false,
    collapsedCount: partial.collapsedCount,
    layoutHeight: partial.layoutHeight,
    zoom: partial.zoom,
    table: partial.table,
    agent: partial.agent,
    preview: partial.preview,
    derived: partial.derived,
    theme: partial.theme || DEFAULT_THEME,
  };
}
