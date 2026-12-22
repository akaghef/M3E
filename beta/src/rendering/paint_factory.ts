import type { PaintBounds, PaintCommand, PaintMatrix, PaintStyle } from "./webgl_scene_tiles";

/** Colors the screen painters share. The viewer reads them from CSS once per scene. */
export interface DirectTheme {
  accent: string;
  accentSoft: string;
  danger: string;
  ink: string;
  label: string;
  muted: string;
  scatterFill: string;
  scatterStroke: string;
  groupFill: string;
  groupStroke: string;
  guideStroke: string;
  fontFamily: string;
  /** Same colours as `.edge-label`, `.graph-link-label`, `.annotation-text` and the link pill. */
  edgeLabel: string;
  linkLabel: string;
  annotationText: string;
  linkPill: string;
  linkPillStroke: string;
  /** Fill and default outline of root, folder, alias and styled boxes, and the halo behind Disperse labels. */
  nodeFill: string;
  nodeStroke: string;
  folderStroke: string;
  labelHalo: string;
  labelHaloWidth: number;
  /** The dark colour scheme is active. */
  dark: boolean;
  /** Replaces the palette colour of parent edges and relation links, as the dark scheme's `.edge, .graph-link` rule does. */
  edgeOverride: string | null;
}

export const DEFAULT_THEME: DirectTheme = {
  accent: "#7a35ff",
  accentSoft: "#efe7ff",
  danger: "#d64b4b",
  ink: "#262626",
  label: "#232323",
  muted: "#666666",
  scatterFill: "#ffffff",
  scatterStroke: "#969696",
  groupFill: "rgba(95,127,173,0.06)",
  groupStroke: "#5f7fad",
  guideStroke: "rgba(70,105,150,0.3)",
  fontFamily: "\"Segoe UI\", \"Yu Gothic UI\", sans-serif",
  edgeLabel: "#666666",
  linkLabel: "#555555",
  annotationText: "#242424",
  linkPill: "rgba(255,255,255,0.9)",
  linkPillStroke: "rgba(122,53,255,0.22)",
  nodeFill: "#ffffff",
  nodeStroke: "#666666",
  folderStroke: "#9a6b1f",
  labelHalo: "#ffffff",
  labelHaloWidth: 4,
  dark: false,
  edgeOverride: null,
};

const IDENTITY: PaintMatrix = [1, 0, 0, 1, 0, 0];

export function paintStyle(partial: Partial<PaintStyle> & { fill?: string; stroke?: string } = {}): PaintStyle {
  return {
    fill: partial.fill ?? "none",
    stroke: partial.stroke ?? "none",
    width: partial.width ?? 0,
    opacity: partial.opacity ?? 1,
    fillOpacity: partial.fillOpacity ?? 1,
    strokeOpacity: partial.strokeOpacity ?? 1,
    cap: partial.cap ?? "round",
    join: partial.join ?? "round",
    dash: partial.dash ?? [],
    dashOffset: partial.dashOffset ?? 0,
    fillRule: partial.fillRule ?? "nonzero",
    strokeFirst: partial.strokeFirst ?? false,
  };
}

export function fontCss(fontSize: number, weight: number, italic = false, family = DEFAULT_THEME.fontFamily): string {
  return `${italic ? "italic " : ""}${weight} ${fontSize}px ${family}`;
}

type LabelMeasurer = (text: string, fontSize: number, weight: number) => number;
let measureLabel: LabelMeasurer = (text, fontSize) => text.length * fontSize * 0.5;

/** Installed by the viewer with the same canvas measure the layout already uses. */
export function setLabelMeasurer(measure: LabelMeasurer): void {
  measureLabel = measure;
}

export function labelWidth(text: string, fontSize: number, weight = 450): number {
  return measureLabel(text || "", fontSize, weight);
}

/** Lines of at most this width, broken between any two characters. The last one ends in an ellipsis when text is left. */
export function wrapText(text: string, maxWidth: number, fontSize: number, maxLines: number): string[] {
  const lines: string[] = [];
  for (const source of (text || "").split(/\n/)) {
    let line = "";
    let width = 0;
    for (const char of source) {
      const charWidth = Math.max(1, labelWidth(char, fontSize));
      if (line && width + charWidth > maxWidth) {
        lines.push(line);
        line = "";
        width = 0;
      }
      line += char;
      width += charWidth;
    }
    lines.push(line);
  }
  const visible = lines.filter((line, index) => line.length > 0 || index === 0).slice(0, maxLines);
  if (lines.length > visible.length && visible.length) visible[visible.length - 1] = `${[...visible[visible.length - 1]!].slice(0, -1).join("")}…`;
  return visible.length ? visible : [""];
}

export function pathCommand(path: string, style: PaintStyle, bounds: PaintBounds, extra: Partial<PaintCommand> = {}): PaintCommand {
  return { kind: "path", path, style, bounds, matrix: IDENTITY, ...extra };
}

export function textCommand(
  text: string, x: number, y: number, fontSize: number, style: PaintStyle,
  extra: Partial<PaintCommand> = {},
): PaintCommand {
  const width = Math.max(1, labelWidth(text, fontSize));
  const height = fontSize * 1.2;
  return {
    kind: "text", text, x, y, fontSize,
    font: extra.font || fontCss(fontSize, 450),
    style, matrix: IDENTITY,
    bounds: { x, y: y - fontSize * 0.8, width, height },
    ...extra,
  };
}

export function imageCommand(
  imageKey: string, x: number, y: number, imageW: number, imageH: number,
  clip: "rect" | "circle",
  source?: { x: number; y: number; w: number; h: number },
): PaintCommand {
  return {
    kind: "image", imageKey, clip, x, y, imageW, imageH,
    sourceX: source?.x, sourceY: source?.y, sourceW: source?.w, sourceH: source?.h,
    style: paintStyle({ fill: "none", stroke: "none", opacity: 1 }),
    matrix: IDENTITY,
    bounds: { x, y, width: imageW, height: imageH },
  };
}

/** Move a node-local command into the world. Text and image x/y stay local; the matrix carries the origin. */
export function placeCommands(commands: PaintCommand[], originX: number, originY: number, nodeId?: string): PaintCommand[] {
  return commands.map((command) => ({
    ...command,
    nodeId: command.nodeId || nodeId,
    matrix: [
      command.matrix[0], command.matrix[1], command.matrix[2], command.matrix[3],
      command.matrix[4] + originX, command.matrix[5] + originY,
    ] as PaintMatrix,
    bounds: {
      x: command.bounds.x + originX,
      y: command.bounds.y + originY,
      width: command.bounds.width,
      height: command.bounds.height,
    },
  }));
}

export function roundRectPath(x: number, y: number, w: number, h: number, rx: number): string {
  const r = Math.max(0, Math.min(rx, w / 2, h / 2));
  if (r <= 0) return `M ${x} ${y} H ${x + w} V ${y + h} H ${x} Z`;
  return [
    `M ${x + r} ${y}`,
    `H ${x + w - r}`,
    `Q ${x + w} ${y} ${x + w} ${y + r}`,
    `V ${y + h - r}`,
    `Q ${x + w} ${y + h} ${x + w - r} ${y + h}`,
    `H ${x + r}`,
    `Q ${x} ${y + h} ${x} ${y + h - r}`,
    `V ${y + r}`,
    `Q ${x} ${y} ${x + r} ${y}`,
    "Z",
  ].join(" ");
}

export function circlePath(cx: number, cy: number, r: number): string {
  return `M ${cx - r} ${cy} A ${r} ${r} 0 1 0 ${cx + r} ${cy} A ${r} ${r} 0 1 0 ${cx - r} ${cy} Z`;
}

export function diamondPath(x: number, y: number, w: number, h: number): string {
  const cx = x + w / 2;
  const cy = y + h / 2;
  return `M ${cx} ${y} L ${x + w} ${cy} L ${cx} ${y + h} L ${x} ${cy} Z`;
}

export interface PathPoint { x: number; y: number }

/** Absolute M/L/H/V/C/Q only. Null for anything else. */
export function samplePath(d: string): PathPoint[] | null {
  const tokens = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g);
  if (!tokens || tokens[0] !== "M") return null;
  const points: PathPoint[] = [];
  let i = 0;
  let command = "";
  let x = 0;
  let y = 0;
  const next = (): number => Number(tokens[i++]);
  const curve = (px: number[], py: number[]): void => {
    let polygon = 0;
    for (let k = 1; k < px.length; k++) polygon += Math.hypot(px[k]! - px[k - 1]!, py[k]! - py[k - 1]!);
    const steps = Math.max(1, Math.min(24, Math.ceil(polygon / 24)));
    for (let step = 1; step <= steps; step++) {
      const t = step / steps;
      const u = 1 - t;
      if (px.length === 4) {
        points.push({
          x: u * u * u * px[0]! + 3 * u * u * t * px[1]! + 3 * u * t * t * px[2]! + t * t * t * px[3]!,
          y: u * u * u * py[0]! + 3 * u * u * t * py[1]! + 3 * u * t * t * py[2]! + t * t * t * py[3]!,
        });
      } else {
        points.push({
          x: u * u * px[0]! + 2 * u * t * px[1]! + t * t * px[2]!,
          y: u * u * py[0]! + 2 * u * t * py[1]! + t * t * py[2]!,
        });
      }
    }
  };
  while (i < tokens.length) {
    if (/[a-zA-Z]/.test(tokens[i]!)) command = tokens[i++]!;
    if (command === "M" || command === "L") {
      if (command === "M" && points.length > 0) return null;
      x = next(); y = next(); points.push({ x, y });
      if (command === "M") command = "L";
    } else if (command === "H") { x = next(); points.push({ x, y }); }
    else if (command === "V") { y = next(); points.push({ x, y }); }
    else if (command === "C") {
      const x1 = next(), y1 = next(), x2 = next(), y2 = next(), x3 = next(), y3 = next();
      curve([x, x1, x2, x3], [y, y1, y2, y3]); x = x3; y = y3;
    } else if (command === "Q") {
      const x1 = next(), y1 = next(), x2 = next(), y2 = next();
      curve([x, x1, x2], [y, y1, y2]); x = x2; y = y2;
    } else return null;
    if (!Number.isFinite(x + y)) return null;
  }
  return points.length >= 2 ? points : null;
}

/** Point at fraction `t` along a sampled path. `t` is clamped to 0..1. */
export function pointOnPath(d: string, t: number): PathPoint | null {
  const points = samplePath(d);
  if (!points || points.length < 2) return null;
  const clamped = Math.max(0, Math.min(1, t));
  const lengths = [0];
  let total = 0;
  for (let index = 1; index < points.length; index += 1) {
    total += Math.hypot(points[index]!.x - points[index - 1]!.x, points[index]!.y - points[index - 1]!.y);
    lengths.push(total);
  }
  if (total === 0) return points[0]!;
  const target = total * clamped;
  for (let index = 1; index < points.length; index += 1) {
    if (lengths[index]! + 1e-6 >= target) {
      const span = lengths[index]! - lengths[index - 1]! || 1;
      const u = (target - lengths[index - 1]!) / span;
      const a = points[index - 1]!;
      const b = points[index]!;
      return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
    }
  }
  return points[points.length - 1]!;
}

export function boundsOfPoints(points: PathPoint[], pad: number): PaintBounds {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const point of points) {
    minX = Math.min(minX, point.x); minY = Math.min(minY, point.y);
    maxX = Math.max(maxX, point.x); maxY = Math.max(maxY, point.y);
  }
  return { x: minX - pad, y: minY - pad, width: Math.max(1, maxX - minX) + pad * 2, height: Math.max(1, maxY - minY) + pad * 2 };
}

/** Triangle at a path end, in world coordinates, from the sampled tangent. */
export function arrowHeadPath(points: PathPoint[], end: "start" | "end", length = 11, spread = 6): string | null {
  if (points.length < 2) return null;
  const tip = end === "end" ? points[points.length - 1]! : points[0]!;
  const prev = end === "end" ? points[points.length - 2]! : points[1]!;
  const dx = tip.x - prev.x;
  const dy = tip.y - prev.y;
  const hypot = Math.hypot(dx, dy) || 1;
  const ux = dx / hypot;
  const uy = dy / hypot;
  const baseX = tip.x - ux * length;
  const baseY = tip.y - uy * length;
  const px = -uy * spread;
  const py = ux * spread;
  return `M ${tip.x} ${tip.y} L ${baseX + px} ${baseY + py} L ${baseX - px} ${baseY - py} Z`;
}
