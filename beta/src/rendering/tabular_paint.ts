import type { PaintCommand } from "./webgl_scene_tiles";
import { fontCss, paintStyle, pathCommand, roundRectPath, textCommand } from "./paint_factory";
import { registerNodePainter, type NodePaintInput, type NodePainter } from "./node_draw_registry";
import { componentKind, tabularProps } from "./component_kind";
import type { TablePaintModel } from "./paint_payloads";
import { buildTableViewModel, normalizeTableStatus, type TableViewChild } from "../browser/table_view";

export type { TablePaintModel, TablePaintRow } from "./paint_payloads";

const STATUS_EDGE: Record<string, string> = {
  confirmed: "#2d8c4e",
  contested: "#d94040",
  active: "#e89b1a",
  review: "#9b59b6",
};

export function tableMetrics(model: Pick<TablePaintModel, "columns" | "includeDetails" | "rows" | "density" | "maxHeight">): {
  width: number; height: number; rowHeight: number;
} {
  const width = Math.max(model.columns.length * 150 + (model.includeDetails ? 150 : 0) + 200, 600);
  const maxHeight = model.maxHeight === "small" ? 360 : model.maxHeight === "large" ? 960 : 720;
  const rowHeight = model.density === "compact" ? 28 : 32;
  const height = Math.min((Math.max(1, model.rows.length) + 1) * rowHeight + 16, maxHeight);
  return { width, height, rowHeight };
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

function drawTable(input: NodePaintInput): PaintCommand[] {
  const model = input.table;
  if (!model) return [];
  const { width, height, rowHeight } = tableMetrics(model);
  const x = model.localX;
  const y = model.localY;
  const family = input.theme.fontFamily;
  const nameWidth = 200;
  const commands: PaintCommand[] = [
    pathCommand(roundRectPath(x, y, width, height, 8), paintStyle({
      fill: "#ffffff", stroke: "#e0e0e0", width: 1,
    }), { x, y, width, height }),
    pathCommand(roundRectPath(x, y, width, rowHeight, 8), paintStyle({
      fill: "#f5f5f7", stroke: "none",
    }), { x, y, width, height: rowHeight }),
  ];
  const headers = ["Name", ...model.columns, ...(model.includeDetails ? ["Details"] : [])];
  const widths = [nameWidth, ...model.columns.map(() => 150), ...(model.includeDetails ? [150] : [])];
  let cursor = x + 10;
  headers.forEach((header, index) => {
    commands.push(textCommand(header.toUpperCase(), cursor, y + rowHeight * 0.68, 11, paintStyle({ fill: "#555555" }), {
      font: fontCss(11, 600, false, family),
    }));
    cursor += widths[index] || 150;
  });
  if (model.rows.length === 0) {
    commands.push(textCommand("No rows", x + width / 2 - 28, y + rowHeight + rowHeight * 0.68, 13, paintStyle({ fill: "#777777" }), {
      font: fontCss(13, 450, true, family),
    }));
    return commands;
  }
  const visibleRows = Math.max(0, Math.floor((height - 16) / rowHeight) - 1);
  model.rows.slice(0, visibleRows).forEach((row, index) => {
    const rowY = y + rowHeight * (index + 1);
    const status = normalizeTableStatus(row.attributes["m3e:status"]);
    const opacity = status === "placeholder" ? 0.5 : status === "frozen" ? 0.7 : 1;
    if (index % 2 === 1) {
      commands.push(pathCommand(`M ${x} ${rowY} H ${x + width} V ${rowY + rowHeight} H ${x} Z`, paintStyle({
        fill: "rgba(106,53,255,0.04)", stroke: "none", opacity,
      }), { x, y: rowY, width, height: rowHeight }));
    }
    const edge = status ? STATUS_EDGE[status] : undefined;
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
    let cellX = x + 10;
    values.forEach((value, cell) => {
      commands.push(textCommand(cellText(value, (widths[cell] || 150) - 16), cellX, rowY + rowHeight * 0.68, 13, paintStyle({
        fill: cell === 0 ? "#232323" : "#333333", opacity,
      }), {
        font: fontCss(13, cell === 0 ? 500 : 450, false, family),
      }));
      cellX += widths[cell] || 150;
    });
    commands.push(pathCommand(`M ${x} ${rowY + rowHeight} H ${x + width}`, paintStyle({
      fill: "none", stroke: "#eeeeee", width: 1, opacity,
    }), { x, y: rowY + rowHeight - 1, width, height: 1 }));
  });
  return commands;
}

function tableHits(input: NodePaintInput): Array<{ nodeId: string; x: number; y: number; w: number; h: number }> {
  const model = input.table;
  if (!model?.rows.length) return [];
  const { width, height, rowHeight } = tableMetrics(model);
  const visibleRows = Math.max(0, Math.floor((height - 16) / rowHeight) - 1);
  return model.rows.slice(0, visibleRows).map((row, index) => ({
    nodeId: row.id,
    x: model.localX,
    y: model.localY + rowHeight * (index + 1),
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
