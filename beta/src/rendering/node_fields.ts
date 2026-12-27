// Generic field regions, the decomposed field column, and the control-value rules.
// A node type supplies the regions. Nothing here knows which type that is.
// Field boxes are layout and paint items. They are never nodes.

import { labelWidth } from "./paint_factory";

export type FieldEditorKind = "enum" | "time" | "nodeRef" | "nodeRefList" | "int" | "float" | "string";

export interface FieldRegion {
  key: string;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  editor: FieldEditorKind;
  /** Value the editor shows and returns. Empty means the field is clear. */
  control: string;
  /** Value drawn in the field box. Empty is drawn as 未記入. Never a raw node id. */
  display: string;
  /** Size of the text that the card draws here. The editor laid over it uses the same. */
  fontSize?: number;
  options?: string[];
  optionLabels?: Record<string, string>;
  optional?: boolean;
  /** Extension names a nodeRef choice may carry, at any version. */
  refExtensions?: readonly string[];
  /** What the editor says when the map holds no such node. */
  noChoice?: string;
  /** The card draws nothing for this field now, so a click there must not open it. The field tree ignores this. */
  unpainted?: boolean;
}

/** A field of another node that this node's painter draws in its own box. */
export interface RowFieldRegion extends FieldRegion {
  nodeId: string;
}

/** Field boxes for a 12px text. They grow with the text of the node they belong to. */
const BOX_FONT = 12;
const BOX_W = 192;
const BOX_H = 26;
const BOX_GAP = 6;
/** Between a card and its column, for the lines that join them. */
const COLUMN_GAP = 14;
const TOGGLE = 12;
/** The layout adds this to the gap, at any size. */
export const FIELD_COLUMN_PAD = 8;
export const EMPTY_FIELD_TEXT = "未記入";
export const NAMELESS = "（名前なし）";

/** Text size of the field boxes beside a node whose label has this size. */
export function fieldFontSize(nodeFont = 0): number {
  return Math.max(BOX_FONT, nodeFont * 0.64);
}

/** Width at the right end of a card that belongs to the mark which switches the forms. */
export function fieldToggleSpace(nodeFont = 0): number {
  return TOGGLE * 1.5 * fieldFontSize(nodeFont) / BOX_FONT;
}

export interface FieldLeadMetric {
  breadth: number;
  depth: number;
}

/**
 * Room for the stacked boxes. `beside` is a tree that grows sideways: breadth is the stack and depth is
 * one box. A tree that grows down or up has them the other way round. Zero fields reserve nothing.
 */
export function fieldLeadMetric(count: number, nodeFont = 0, beside = true): FieldLeadMetric | undefined {
  if (count <= 0) return undefined;
  const scale = fieldFontSize(nodeFont) / BOX_FONT;
  const stack = (count * BOX_H + (count - 1) * BOX_GAP) * scale;
  const width = BOX_W * scale;
  const gap = FIELD_COLUMN_PAD + COLUMN_GAP * scale;
  return beside ? { breadth: stack, depth: gap + width } : { breadth: width, depth: gap + stack };
}

export interface FieldLeadSlot {
  nodeId: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Even boxes, one under the other, at the side of the slot away from the card.
 * `y` of the slot is its center, matching a layout node.
 */
export function splitFieldLead(
  slot: FieldLeadSlot, count: number, nodeFont = 0, card?: { x: number; y: number; w: number; h: number },
): Array<{ x: number; y: number; w: number; h: number }> {
  const scale = fieldFontSize(nodeFont) / BOX_FONT;
  const w = Math.min(BOX_W * scale, slot.w), h = BOX_H * scale, step = h + BOX_GAP * scale;
  const right = card && slot.x >= card.x + card.w;
  const below = card && slot.y - slot.h / 2 >= card.y + card.h;
  const left = right ? slot.x + slot.w - w : slot.x;
  const top = below ? slot.y + slot.h / 2 - (count * step - BOX_GAP * scale) : slot.y - slot.h / 2;
  return Array.from({ length: Math.max(0, count) }, (_, index) => ({ x: left, y: top + index * step, w, h }));
}

export function ellipsize(text: string, fontSize: number, maxWidth: number): string {
  if (maxWidth <= 0) return "";
  if (labelWidth(text, fontSize) <= maxWidth) return text;
  const mark = "…";
  const chars = [...text];
  let low = 0;
  let high = chars.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (labelWidth(`${chars.slice(0, mid).join("")}${mark}`, fontSize) <= maxWidth) low = mid;
    else high = mid - 1;
  }
  return `${chars.slice(0, low).join("")}${mark}`;
}

/** Enter confirms except while an IME composition is open (isComposing or keyCode 229). */
export function enterConfirms(event: { key: string; isComposing?: boolean; keyCode?: number }): boolean {
  if (event.key !== "Enter") return false;
  if (event.isComposing) return false;
  if (event.keyCode === 229) return false;
  return true;
}

/** JSON array of ids, or one id when `raw` itself is a node id. Anything else is empty. */
export function referenceIds(raw: string | undefined, isNodeId: (id: string) => boolean): string[] {
  if (!raw) return [];
  const trimmed = raw.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((item): item is string => typeof item === "string" && item.length > 0);
    } catch {
      return [];
    }
  }
  return isNodeId(trimmed) ? [trimmed] : [];
}

export function genericStoredValue(editor: FieldEditorKind, control: string, optional: boolean): string | null {
  const trimmed = control.trim();
  if (!trimmed || trimmed === "[]") return optional ? null : trimmed;
  if (editor === "nodeRef" || editor === "nodeRefList") {
    const ids = referenceIds(trimmed, () => true);
    return ids.length ? JSON.stringify(ids) : null;
  }
  return trimmed;
}

/** A field where it stands on the map. */
export interface DecoratedField {
  nodeId: string;
  key: string;
  label: string;
  /** What the box shows for the value, cut to the room that is left. */
  value: string;
  /** Where the value starts, from the left edge of the box. Every box of one column has the same. */
  valueX: number;
  fontSize: number;
  x: number;
  y: number;
  w: number;
  h: number;
  editor: FieldEditorKind;
  control: string;
  options?: string[];
  optionLabels?: Record<string, string>;
  optional?: boolean;
  refExtensions?: readonly string[];
  noChoice?: string;
  /** In the card form with nothing drawn: reachable by switching forms, not by a click. */
  unpainted?: boolean;
  /** The node whose box draws this field, when that is not the node the value belongs to. */
  owner?: string;
}

export interface DecoratedToggle {
  nodeId: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** The fields stand beside the card now. */
  open: boolean;
}

interface FieldNode {
  id: string;
  surface: "tree" | "scatter";
  fontSize: number;
  visual: { x: number; y: number; w: number; h: number };
}

/**
 * Tree only. Open nodes use the lead slot (one dashed box per field, above the children).
 * Closed nodes use the painter's node-local boxes. The mark stays at the right end of the card.
 * A node that draws other nodes as rows adds the fields of those rows.
 */
export function layoutFieldHits(args: {
  nodes: ReadonlyArray<FieldNode>;
  leads: readonly FieldLeadSlot[] | undefined;
  regionsFor: (id: string) => FieldRegion[] | null;
  rowRegionsFor?: (id: string) => RowFieldRegion[] | null;
  fieldsOpen: (id: string) => boolean;
}): { fields: DecoratedField[]; toggles: DecoratedToggle[] } {
  const fields: DecoratedField[] = [];
  const toggles: DecoratedToggle[] = [];
  const leadOf = new Map((args.leads ?? []).map((slot) => [slot.nodeId, slot]));
  const onCard = (node: FieldNode, region: FieldRegion) => ({
    x: node.visual.x + region.x, y: node.visual.y + region.y, w: region.w, h: region.h,
  });
  for (const node of args.nodes) {
    if (node.surface !== "tree") continue;
    for (const region of args.rowRegionsFor?.(node.id) ?? []) {
      fields.push({ ...decorate(region.nodeId, region, onCard(node, region)), owner: node.id });
    }
    const regions = args.regionsFor(node.id);
    if (!regions || regions.length === 0) continue;
    const open = args.fieldsOpen(node.id);
    const font = fieldFontSize(node.fontSize);
    const space = fieldToggleSpace(node.fontSize);
    const size = TOGGLE * font / BOX_FONT;
    toggles.push({
      nodeId: node.id,
      x: node.visual.x + node.visual.w - space,
      y: node.visual.y + (node.visual.h - size) / 2,
      w: size,
      h: size,
      open,
    });
    if (!open) {
      for (const region of regions) fields.push(decorate(node.id, region, onCard(node, region)));
      continue;
    }
    const slot = leadOf.get(node.id);
    if (!slot) continue;
    const boxes = splitFieldLead(slot, regions.length, node.fontSize, node.visual);
    const valueX = font * 1.3 + Math.max(...regions.map((region) => labelWidth(region.label, font)));
    regions.forEach((region, index) => {
      const { unpainted: _drawnHere, ...field } = decorate(node.id, region, boxes[index]!, font, valueX);
      fields.push(field);
    });
  }
  return { fields, toggles };
}

function decorate(
  nodeId: string, region: FieldRegion, box: { x: number; y: number; w: number; h: number }, fontSize = region.fontSize ?? BOX_FONT, valueX = 0,
): DecoratedField {
  return {
    nodeId,
    key: region.key,
    label: region.label,
    value: ellipsize(region.display.trim() || EMPTY_FIELD_TEXT, fontSize, box.w - valueX - fontSize * 0.5),
    valueX,
    fontSize,
    ...box,
    editor: region.editor,
    control: region.control,
    options: region.options,
    optionLabels: region.optionLabels,
    optional: region.optional,
    refExtensions: region.refExtensions,
    noChoice: region.noChoice,
    ...(region.unpainted ? { unpainted: true } : {}),
  };
}
