import { nodeStatusColor, type NodeStatus } from "../shared/design_tokens";
import type { PaintCommand } from "./webgl_scene_tiles";
import { fontCss, paintStyle, pathCommand, roundRectPath, textCommand } from "./paint_factory";
import { registerNodePainter, type NodePaintInput, type NodePainter } from "./node_draw_registry";
import { componentKind, tabularProps } from "./component_kind";
import type { TablePaintModel } from "./paint_payloads";
import { buildTableViewModel, normalizeTableStatus, type TableViewChild } from "../shared/table_view_model";

export type { TablePaintModel, TablePaintRow } from "./paint_payloads";

/** CSS content box of `.m3e-table-view`. The foreignObject's extra 16px is not painted. */
function rowBox(density: TablePaintModel["density"]): { header: number; body: number; padX: number; padY: number } {
  const compact = density === "compact";
  const padY = compact ? 4 : 6;
  const headerFont = 11;
  const cellFont = 13;
  const line = (font: number) => Math.ceil(font * 1.2);
  return {
    header: padY + line(headerFont) + padY + 2,
    body: padY + line(cellFont) + padY + 1,
    padX: compact ? 8 : 10,
    padY,
  };
}

export function tableMetrics(model: Pick<TablePaintModel, "columns" | "includeDetails" | "rows" | "density" | "maxHeight">): {
  width: number; height: number; rowHeight: number; headerHeight: number; padX: number; widths: number[];
} {
  const box = rowBox(model.density);
  const base = [200, ...model.columns.map(() => 150), ...(model.includeDetails ? [150] : [])];
  const sum = base.reduce((total, width) => total + width, 0);
  const width = Math.max(sum, 600);
  const widths = base.map((column) => column * width / sum);
  const maxHeight = model.maxHeight === "small" ? 360 : model.maxHeight === "large" ? 960 : 720;
  const room = Math.max(0, Math.floor((maxHeight - box.header) / box.body));
  const visible = model.rows.length === 0 ? 1 : Math.min(model.rows.length, Math.max(1, room));
  const height = Math.min(box.header + visible * box.body, maxHeight);
  return { width, height, rowHeight: box.body, headerHeight: box.header, padX: box.padX, widths };
}

export function tableModelFromChildren(
  children: readonly TableViewChild[],
  density: TablePaintModel["density"],
  maxHeight: TablePaintModel["maxHeight"],
  localX: number,
  localY: number,
): TablePaintModel {
  const built = buildTableViewModel(children);
  return {
    density, maxHeight, localX, localY,
    columns: [...built.attributeColumns],
    includeDetails: built.includeDetails,
    rows: built.children.map((child) => ({
      id: child.id,
      text: child.text,
      details: child.details,
      attributes: { ...child.attributes },
    })),
  };
}

function cellText(value: string, maxWidth: number): string {
  return value.length > maxWidth / 7 ? `${value.slice(0, Math.max(1, Math.floor(maxWidth / 7) - 1))}…` : value;
}

function headerBand(x: number, y: number, width: number, height: number, radius: number): string {
  const r = Math.min(radius, width / 2, height);
  return `M ${x + r} ${y} H ${x + width - r} A ${r} ${r} 0 0 1 ${x + width} ${y + r} V ${y + height} H ${x} V ${y + r} A ${r} ${r} 0 0 1 ${x + r} ${y} Z`;
}

export function drawTable(input: NodePaintInput): PaintCommand[] {
  const model = input.table;
  if (!model) return [];
  const { width, height, rowHeight, headerHeight, padX, widths } = tableMetrics(model);
  const x = model.localX;
  const y = model.localY;
  const family = input.theme.fontFamily;
  const { theme } = input;
  const commands: PaintCommand[] = [
    pathCommand(roundRectPath(x, y, width, height, 8), paintStyle({
      fill: theme.surface, stroke: theme.rule, width: 1,
    }), { x, y, width, height }),
    pathCommand(headerBand(x, y, width, headerHeight, 8), paintStyle({
      fill: theme.tint, stroke: "none",
    }), { x, y, width, height: headerHeight }),
    pathCommand(`M ${x} ${y + headerHeight} H ${x + width}`, paintStyle({
      fill: "none", stroke: theme.rule, width: 2,
    }), { x, y: y + headerHeight - 1, width, height: 2 }),
  ];
  const headers = ["Name", ...model.columns, ...(model.includeDetails ? ["Details"] : [])];
  let cursor = x + padX;
  headers.forEach((header, index) => {
    commands.push(textCommand(header.toUpperCase(), cursor, y + headerHeight - 8, 11, paintStyle({ fill: theme.inkSoft }), {
      font: fontCss(11, 600, false, family),
      letterSpacing: "0.04em",
    }));
    cursor += widths[index] || 150;
  });
  if (model.rows.length === 0) {
    commands.push(textCommand("No rows", x + width / 2 - 28, y + headerHeight + rowHeight * 0.68, 13, paintStyle({ fill: theme.muted }), {
      font: fontCss(13, 450, true, family),
    }));
    return commands;
  }
  const visibleRows = Math.max(0, Math.round((height - headerHeight) / rowHeight));
  model.rows.slice(0, visibleRows).forEach((row, index) => {
    const rowY = y + headerHeight + rowHeight * index;
    const status = normalizeTableStatus(row.attributes["m3e:status"]);
    const opacity = status === "placeholder" ? 0.5 : status === "frozen" ? 0.7 : 1;
    const edge = status && opacity === 1 ? nodeStatusColor(theme, status as NodeStatus).line : undefined;
    if (edge) {
      commands.push(pathCommand(`M ${x} ${rowY} H ${x + 3} V ${rowY + rowHeight} H ${x} Z`, paintStyle({
        fill: edge, stroke: "none",
      }), { x, y: rowY, width: 3, height: rowHeight }));
    }
    const values = [
      row.text || "(empty)",
      ...model.columns.map((key) => row.attributes[key] || ""),
      ...(model.includeDetails ? [row.details] : []),
    ];
    let cellX = x + padX;
    values.forEach((value, cell) => {
      commands.push(textCommand(cellText(value, (widths[cell] || 150) - 16), cellX, rowY + rowHeight - 8, 13, paintStyle({
        fill: cell === 0 ? theme.ink : theme.inkSoft, opacity,
      }), {
        font: fontCss(13, cell === 0 ? 500 : 450, false, family),
      }));
      cellX += widths[cell] || 150;
    });
    commands.push(pathCommand(`M ${x} ${rowY + rowHeight} H ${x + width}`, paintStyle({
      fill: "none", stroke: theme.rule, width: 1, opacity,
    }), { x, y: rowY + rowHeight - 1, width, height: 1 }));
  });
  return commands;
}

function tableHits(input: NodePaintInput): Array<{ nodeId: string; x: number; y: number; w: number; h: number }> {
  const model = input.table;
  if (!model?.rows.length) return [];
  const { width, height, rowHeight, headerHeight } = tableMetrics(model);
  const visibleRows = Math.max(0, Math.round((height - headerHeight) / rowHeight));
  return model.rows.slice(0, visibleRows).map((row, index) => ({
    nodeId: row.id,
    x: model.localX,
    y: model.localY + headerHeight + rowHeight * index,
    w: width,
    h: rowHeight,
  }));
}

/** Extra paint under the parent. It does not replace the parent's own painter. */
const tabularPainter: NodePainter = {
  key: "tabular",
  attributes: ["m3e:component", "m3e:view-type"],
  measure: (input) => ({ w: Math.max(80, input.width || 120), h: Math.max(38, input.height || 38) }),
  draw: (input) => drawTable(input),
  hits: tableHits,
};

registerNodePainter(tabularPainter);

export function tabularSpec(input: NodePaintInput): { density: TablePaintModel["density"]; maxHeight: TablePaintModel["maxHeight"] } | null {
  if (componentKind(input.attributes, input.nodeType) !== "tabular") return null;
  return tabularProps(input.attributes);
}
