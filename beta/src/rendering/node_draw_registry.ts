import type { PaintCommand } from "./webgl_scene_tiles";
import type { DirectTheme } from "./paint_factory";
import { DEFAULT_THEME } from "./paint_factory";

export type DirectSurface = "tree" | "scatter";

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
  theme: DirectTheme;
}

/** Circle in the painter's box, origin at the visual top-left. The common side uses it for edge ends. */
export interface ConnectionCircle {
  kind: "circle";
  cx: number;
  cy: number;
  r: number;
}

export interface NodePainter {
  key: string;
  /** Attribute keys this painter reads, including extension field keys. */
  attributes: string[];
  /** "own" replaces the shared text measure. Everything else keeps the existing layout measure. */
  layout?: "default" | "own";
  /** Where edges meet this node. Absent means the shared scatter disc. */
  connection?(input: NodePaintInput): ConnectionCircle | null;
  measure(input: NodePaintInput): { w: number; h: number };
  draw(input: NodePaintInput): PaintCommand[];
}

const painters = new Map<string, NodePainter>();

export function registerNodePainter(painter: NodePainter): void {
  painters.set(painter.key, painter);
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

/**
 * One painter draws the interior. The first registered extension in string order wins,
 * then the tree display root, then the built-in kind, then plain text.
 */
export function resolvePainter(args: {
  extensions?: readonly string[];
  nodeType?: string;
  isRoot: boolean;
  surface: DirectSurface;
}): NodePainter {
  const extensions = [...(args.extensions || [])].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  for (const entry of extensions) {
    const painter = painters.get(extensionName(entry));
    if (painter) return painter;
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

/** Size from a painter that owns its measure. Null when layout should keep the shared text measure. */
export function ownNodeMeasure(input: NodePaintInput): { w: number; h: number } | null {
  const painter = resolvePainter(input);
  if (painter.layout !== "own") return null;
  return painter.measure(input);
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
    theme: partial.theme || DEFAULT_THEME,
  };
}
