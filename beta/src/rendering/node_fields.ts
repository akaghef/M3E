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
  options?: string[];
  optionLabels?: Record<string, string>;
  optional?: boolean;
  /** Extension name a nodeRef choice must carry. Any version matches. */
  refExtension?: string;
  /** The card draws nothing for this field now, so a click there must not open it. The field tree ignores this. */
  unpainted?: boolean;
}

export const FIELD_BOX_W = 168;
export const FIELD_BOX_H = 26;
export const FIELD_BOX_GAP = 6;
export const FIELD_COLUMN_PAD = 8;
export const EMPTY_FIELD_TEXT = "未記入";
export const NAMELESS = "（名前なし）";

export interface FieldLeadMetric {
  breadth: number;
  depth: number;
}

/** Breadth is the stacked boxes; depth is the gap plus one column. Zero fields reserve nothing. */
export function fieldLeadMetric(count: number): FieldLeadMetric | undefined {
  if (count <= 0) return undefined;
  return {
    breadth: count * FIELD_BOX_H + (count - 1) * FIELD_BOX_GAP,
    depth: FIELD_COLUMN_PAD + FIELD_BOX_W,
  };
}

export interface FieldLeadSlot {
  nodeId: string;
  x: number;
  y: number;
  w: number;
  h: number;
  stack: "x" | "y";
}

/** Even boxes along `stack`. `y` of the slot is its center, matching a layout node. */
export function splitFieldLead(slot: FieldLeadSlot, count: number): Array<{ x: number; y: number; w: number; h: number }> {
  if (count <= 0) return [];
  const boxes: Array<{ x: number; y: number; w: number; h: number }> = [];
  if (slot.stack === "x") {
    // Breadth is horizontal here: each box is short along x and as deep as the column.
    const boxW = Math.min(FIELD_BOX_H, slot.w);
    const boxH = Math.min(FIELD_BOX_W, slot.h);
    const y = slot.y - boxH / 2;
    let x = slot.x;
    for (let index = 0; index < count; index += 1) {
      boxes.push({ x, y, w: boxW, h: boxH });
      x += FIELD_BOX_H + FIELD_BOX_GAP;
    }
    return boxes;
  }
  let y = slot.y - slot.h / 2;
  const boxW = Math.min(FIELD_BOX_W, slot.w);
  for (let index = 0; index < count; index += 1) {
    boxes.push({ x: slot.x, y, w: boxW, h: FIELD_BOX_H });
    y += FIELD_BOX_H + FIELD_BOX_GAP;
  }
  return boxes;
}

export function fieldBoxText(label: string, display: string): string {
  const value = display.trim() ? display : EMPTY_FIELD_TEXT;
  return `${label}  ${value}`;
}

export function ellipsize(text: string, fontSize: number, maxWidth: number): string {
  if (maxWidth <= 0) return "";
  if (labelWidth(text, fontSize) <= maxWidth) return text;
  const mark = "…";
  let low = 0;
  let high = text.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (labelWidth(`${text.slice(0, mid)}${mark}`, fontSize) <= maxWidth) low = mid;
    else high = mid - 1;
  }
  return low <= 0 ? mark : `${text.slice(0, low)}${mark}`;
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

export interface DecoratedField {
  nodeId: string;
  key: string;
  label: string;
  text: string;
  x: number;
  y: number;
  w: number;
  h: number;
  editor: FieldEditorKind;
  control: string;
  options?: string[];
  optionLabels?: Record<string, string>;
  optional?: boolean;
  refExtension?: string;
  /** In the card form with nothing drawn: reachable by switching forms, not by a click. */
  unpainted?: boolean;
}

export interface DecoratedToggle {
  nodeId: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

const TOGGLE = 12;
const FIELD_FONT = 12;

/**
 * Tree only. Open nodes use the lead slot (one dashed box per field, above the children).
 * Closed nodes use the painter's node-local boxes. The mark stays at the right end of the card.
 */
export function layoutFieldHits(args: {
  nodes: ReadonlyArray<{ id: string; surface: "tree" | "scatter"; visual: { x: number; y: number; w: number; h: number } }>;
  leads: readonly FieldLeadSlot[] | undefined;
  regionsFor: (id: string) => FieldRegion[] | null;
  fieldsOpen: (id: string) => boolean;
}): { fields: DecoratedField[]; toggles: DecoratedToggle[] } {
  const fields: DecoratedField[] = [];
  const toggles: DecoratedToggle[] = [];
  const leadOf = new Map((args.leads ?? []).map((slot) => [slot.nodeId, slot]));
  for (const node of args.nodes) {
    if (node.surface !== "tree") continue;
    const regions = args.regionsFor(node.id);
    if (!regions || regions.length === 0) continue;
    toggles.push({
      nodeId: node.id,
      x: node.visual.x + node.visual.w - TOGGLE - 4,
      y: node.visual.y + (node.visual.h - TOGGLE) / 2,
      w: TOGGLE,
      h: TOGGLE,
    });
    const open = args.fieldsOpen(node.id);
    if (open) {
      const slot = leadOf.get(node.id);
      if (!slot) continue;
      const boxes = splitFieldLead(slot, regions.length);
      regions.forEach((region, index) => {
        const box = boxes[index];
        if (!box) return;
        fields.push(decorate(node.id, region, box));
      });
      continue;
    }
    for (const region of regions) {
      fields.push({
        ...decorate(node.id, region, {
          x: node.visual.x + region.x,
          y: node.visual.y + region.y,
          w: region.w,
          h: region.h,
        }),
        ...(region.unpainted ? { unpainted: true } : {}),
      });
    }
  }
  return { fields, toggles };
}

function decorate(nodeId: string, region: FieldRegion, box: { x: number; y: number; w: number; h: number }): DecoratedField {
  return {
    nodeId,
    key: region.key,
    label: region.label,
    text: ellipsize(fieldBoxText(region.label, region.display), FIELD_FONT, Math.max(8, box.w - 8)),
    x: box.x,
    y: box.y,
    w: box.w,
    h: box.h,
    editor: region.editor,
    control: region.control,
    options: region.options,
    optionLabels: region.optionLabels,
    optional: region.optional,
    refExtension: region.refExtension,
  };
}
