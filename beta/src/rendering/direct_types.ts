import type { PaintCommand } from "./webgl_scene_tiles";
import type { DirectTheme } from "./paint_factory";
import type { DirectSurface, NodeDerivedValues, PaintAct, PaintRows } from "./node_draw_registry";
import type { AgentPaintPayload, FolderPreviewPayload, TablePaintModel } from "./paint_payloads";

export interface DirectBox { x: number; y: number; w: number; h: number }

export interface DirectNode {
  id: string;
  text: string;
  /** Original text when the displayed label has decorations. */
  rawText?: string;
  body: string;
  hasDetails?: boolean;
  nodeType: string;
  extensions: string[];
  attributes: Record<string, string | undefined>;
  labelLines: string[];
  fontSize: number;
  visual: DirectBox;
  hit: DirectBox & { shape: "rect" | "circle" };
  surface: DirectSurface;
  isRoot: boolean;
  selected: boolean;
  primary: boolean;
  relationEndpoint: boolean;
  neighbour?: boolean;
  navigationTarget?: boolean;
  alias: "none" | "read" | "write" | "broken";
  lock: "none" | "self" | "other";
  dropTarget: boolean;
  collapsedCount?: number;
  /** 1 is fully shown. A view filter uses 0.18 for a dimmed node. */
  opacity?: number;
  layoutHeight?: number;
  zoom?: number;
  overview?: boolean;
  diagram?: string;
  table?: TablePaintModel;
  agent?: AgentPaintPayload;
  preview?: FolderPreviewPayload;
  derived?: NodeDerivedValues;
  theme: DirectTheme;
  /** Present only when this node's painter asked for field context. */
  refLabels?: Record<string, string>;
  now?: number;
  fieldsOpen?: boolean;
  readOnly?: boolean;
  picture?: boolean;
  /** Present only when this node's painter gathers rows. */
  rows?: PaintRows;
  view?: Readonly<Record<string, string>>;
}

export interface DirectEdge {
  indicator?: import("./details_indicator").EdgeIndicatorPlacement | null;
  hasDetails?: boolean;
  zoom?: number;
  progress?: number;
  labelBackground?: boolean;
  labelCaption?: string;
  markerWidth?: number;
  id: string;
  kind: "edge" | "graph-link";
  relationType?: string;
  d: string;
  sourceNodeId: string;
  targetNodeId: string;
  color: string;
  width: number;
  label?: string;
  labelX?: number;
  labelY?: number;
  direction?: "none" | "forward" | "backward" | "both";
  dash?: number[];
  opacity?: number;
  selected?: boolean;
  visible?: boolean;
  emphasized?: boolean;
  /** Parent-child port sides. The same facts the SVG path attributes carried. */
  sourceSide?: string;
  targetSide?: string;
}

export interface DirectGroup {
  id: string;
  memberIds: string[];
  x: number;
  y: number;
  w: number;
  h: number;
  selected?: boolean;
}

export interface DirectAnnotation {
  id: string;
  kind: "pen" | "text";
  d?: string;
  text?: string;
  x?: number;
  y?: number;
  stroke?: string;
  strokeWidth?: number;
  opacity?: number;
  fill?: string;
  fontSize?: number;
}

export interface DirectGuide {
  emphasized?: boolean;
  x1: number; y1: number; x2: number; y2: number;
  parentNodeId?: string;
  childNodeId?: string;
}

/** A dashed field box. It is paint, not a node. */
export interface DirectFieldBox extends DirectBox {
  nodeId: string;
  key: string;
  label: string;
  value: string;
  /** Where the value starts, from the left edge of the box. */
  valueX: number;
  fontSize: number;
}

/** The mark at the right end of a card that switches the field form. */
export interface DirectToggleBox extends DirectBox {
  nodeId: string;
  open: boolean;
}

/** A pressable part of a node's box, where it stands on the map. */
export interface DirectPart extends DirectBox {
  /** The node whose box this is a part of. */
  owner: string;
  act: PaintAct;
}

export interface DirectSceneRequest {
  surface: DirectSurface;
  nodes: DirectNode[];
  edges: DirectEdge[];
  groups: DirectGroup[];
  annotations: DirectAnnotation[];
  guide: DirectGuide | null;
  theme: DirectTheme;
  /** World size used when the layout has no nodes. */
  width: number;
  height: number;
  /** Omitted when the surface has no field boxes. */
  fields?: DirectFieldBox[];
  toggles?: DirectToggleBox[];
  /** World-space commands that are not owned by one node, such as NETWORK device chrome. */
  extraCommands?: PaintCommand[];
}
