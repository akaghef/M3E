import type { Lineage } from "./agent_appearance";
import type { PaintCommand } from "./webgl_scene_tiles";
import type { DirectTheme } from "./paint_factory";
import { DEFAULT_THEME } from "./paint_factory";
import type { FieldRegion, RowFieldRegion } from "./node_fields";
import type { AgentPaintPayload, FolderPreviewPayload, TablePaintModel } from "./paint_payloads";
import type { TreeNode } from "../shared/types";

export type DirectSurface = "tree" | "scatter";

/** One Σ value of a node (Database_Spec 9.1), computed before the painter runs. */
export interface NodeDerivedValue {
  value?: number | Record<string, number>;
  /** Nodes the Σ value gathered. */
  n: number;
  /** Of those, nodes that held no number. */
  missing: number;
}

export interface NodeDerivedValues {
  [name: `${string}:derived:${string}`]: NodeDerivedValue;
  lineage?: Lineage;
  labelOffsetY?: number;
}

/** Another node as one row in the box of the node that draws it. The common side fills it in; no painter looks one up. */
export interface PaintRow {
  nodeId: string;
  text: string;
  attributes: Record<string, string | undefined>;
  /** Names of the nodes between the drawing node and this one, from the top. */
  place: string[];
  refLabels?: Record<string, string>;
  derived?: NodeDerivedValues;
  selected?: boolean;
  /** A view filter leaves this node out. */
  dimmed?: boolean;
}

export interface PaintRows {
  rows: PaintRow[];
  /** Finished counts, under the names the node type gave them. */
  counts: Record<string, number>;
}

/** What gathering rows may read: the map, and how this page shows the node. */
export interface RowSource {
  state: { nodes: Record<string, TreeNode>; rootId: string };
  nodeId: string;
  view: Readonly<Record<string, string>>;
  now: number;
  /** True for a scope whose inside this page has not loaded. */
  unloaded(scopeRootId: string): boolean;
}

export interface GatheredRows {
  rows: Array<{ nodeId: string; path: string[] }>;
  counts: Record<string, number>;
}

/** What pressing a part of a node's box does. The common side carries it out. */
export type PaintAct =
  /** Select the node of a row. A double click edits its text in `label`. */
  | { kind: "select"; nodeId: string; label: LabelBox }
  /** Go to a node in the tree. */
  | { kind: "reveal"; nodeId: string }
  /** Write a field of this node. */
  | { kind: "set"; key: string; value: string }
  /** Change how this page shows this node. Nothing is saved. */
  | { kind: "view"; name: string; value: string };

export interface PaintPart {
  x: number;
  y: number;
  w: number;
  h: number;
  act: PaintAct;
}

/**
 * Everything a node painter may read. No DOM, no other nodes: `rows` holds finished values.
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
  /** Σ values by name and facts derived from the visible scene. */
  derived?: NodeDerivedValues;
  theme: DirectTheme;
  /** Display names for node ids named by `references`. Never the id itself. */
  refLabels?: Record<string, string>;
  /** Clock in milliseconds, for comparisons the painter does not store. */
  now?: number;
  /** The decomposed field column is open on the Tree surface. */
  fieldsOpen?: boolean;
  readOnly?: boolean;
  /** The surface only shows the box. Nothing in it can be pressed, so the painter draws no button. */
  picture?: boolean;
  /** Present when the painter gathers rows. */
  rows?: PaintRows;
  /** How this page shows the node, by switch name. Set by the acts of `parts`. */
  view?: Readonly<Record<string, string>>;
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
  /** Absent is centred. */
  align?: "left";
  /** Font weight. Absent is that of plain text. */
  weight?: number;
}

export interface NodePainter {
  key: string;
  /** Attribute keys this painter reads, including extension field keys. */
  attributes: string[];
  /**
   * "own" replaces the shared text measure and gives the node a box of its own. "own-in-box" does so
   * wherever nodes are boxes and leaves the discs of Disperse as they are. Everything else keeps the
   * existing layout measure.
   */
  layout?: "default" | "own" | "own-in-box";
  /** Surfaces that still draw SVG measure and draw this content in their own way. */
  directOnly?: boolean;
  /** Where the label stands in a box of its own. The label editor is laid over it. */
  labelBox?(input: NodePaintInput): LabelBox;
  /** Ask the common side for reference names, the clock, and the open flag. */
  fieldContext?: boolean;
  /** Attribute keys whose values are node ids: a JSON array, or one id. */
  references?: readonly string[];
  /** Node-local hit boxes and the editor kind for each definition field. */
  fields?(input: NodePaintInput): FieldRegion[];
  /**
   * Other nodes this node draws in its own box. Pure. The common side calls it before measure and draw,
   * and hands them the finished rows (Database_Spec 10.6).
   */
  rows?(source: RowSource): GatheredRows;
  /** Hit boxes of the fields of those rows. A change is written to the node of the row. */
  rowFields?(input: NodePaintInput): RowFieldRegion[];
  /** Pressable parts of the box. A later part lies over an earlier one. Tree only, like the fields. */
  parts?(input: NodePaintInput): PaintPart[];
  /**
   * Control text from the editor to the stored attribute.
   * Null deletes an optional field. The caller skips the write when nothing changed.
   */
  writeField?(key: string, control: string, current: string | undefined): string | null;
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

/** Those of them that name other nodes. */
export function extensionReferenceKeys(extensions: readonly string[] | undefined): string[] {
  return (extensions || []).flatMap((entry) => painters.get(extensionName(entry))?.references ?? []);
}

/**
 * The painter of the extension that owns a field: a key is `<name>/<field>` (Database_Spec 10.3). A node with
 * several extensions is drawn by one of them, and its other fields can still be written, in the row of a list.
 */
export function fieldPainter(key: string): NodePainter | undefined {
  return painters.get(key.slice(0, key.lastIndexOf("/")));
}

/**
 * The painter that an extension brings: the first registered one in string order.
 * An alias is a core kind and is always drawn as an alias (Database_Spec 10.1).
 */
function extensionPainter(args: { extensions?: readonly string[]; nodeType?: string }): NodePainter | undefined {
  if (!args.extensions?.length || args.nodeType === "alias") return undefined;
  const name = [...args.extensions].sort().map(extensionName).find((entry) => painters.has(entry));
  return name === undefined ? undefined : painters.get(name);
}

/**
 * One painter draws the interior. That of an extension wins, then the tree display root,
 * then the built-in kind, then plain text.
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
  const byExtension = extensionPainter(args);
  if (byExtension) return byExtension;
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
  return painter.layout === "own" || (painter.layout === "own-in-box" && surface === "tree");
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

/**
 * What an extension draws in the box it owns, for the surfaces whose scene is still SVG.
 * Null when no extension does: those surfaces draw the node themselves.
 */
export function ownDrawing(input: NodePaintInput): PaintCommand[] | null {
  const painter = extensionPainter(input);
  return painter && ownsBox(painter, input.surface) ? painter.draw(input) : null;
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
    ...(partial.refLabels !== undefined ? { refLabels: partial.refLabels } : {}),
    ...(partial.now !== undefined ? { now: partial.now } : {}),
    ...(partial.fieldsOpen !== undefined ? { fieldsOpen: partial.fieldsOpen } : {}),
    ...(partial.readOnly !== undefined ? { readOnly: partial.readOnly } : {}),
    ...(partial.picture !== undefined ? { picture: partial.picture } : {}),
    ...(partial.rows !== undefined ? { rows: partial.rows } : {}),
    ...(partial.view !== undefined ? { view: partial.view } : {}),
  };
}
