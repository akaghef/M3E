import type { PaintCommand, PaintMatrix } from "./webgl_scene_tiles";
import { fontCss, labelWidth, paintStyle, pathCommand, textCommand } from "./paint_factory";
import { registerContentPainter, registerNodePainter, type NodePaintInput, type NodePainter } from "./node_draw_registry";
import { convertLatexToSvg } from "./mathjax_svg";

const DISPLAY = /^\$\$([\s\S]+)\$\$$/;
const INLINE = /^\$([^$]+)\$$/;
const IDENTITY: PaintMatrix = [1, 0, 0, 1, 0, 0];

export interface LatexSource { latex: string; display: boolean }

export function latexOf(text: string): LatexSource | null {
  const trimmed = (text || "").trim();
  const display = DISPLAY.exec(trimmed);
  if (display) return { latex: display[1]!, display: true };
  const inline = INLINE.exec(trimmed);
  if (inline) return { latex: inline[1]!, display: false };
  return null;
}

type Matrix = PaintMatrix;

interface FormulaPath {
  d: string;
  matrix: Matrix;
  fill: string;
  stroke: string;
  strokeWidth: number;
}

interface CachedFormula {
  widthEx: number;
  heightEx: number;
  viewBox: [number, number, number, number];
  paths: FormulaPath[];
}

interface PaintStyleState {
  fill: string;
  stroke: string;
  strokeWidth: number;
}

const cache = new Map<string, CachedFormula>();
const pending = new Set<string>();
const failed = new Set<string>();
const listeners = new Set<(text: string) => void>();

export function onLatexReady(listener: (text: string) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function latexEx(fontSize: number): number {
  return Math.max(1, fontSize) * 0.5;
}

export function latexBox(text: string, fontSize: number): { w: number; h: number } {
  const source = latexOf(text);
  const cached = source ? cache.get(cacheKey(source)) : undefined;
  if (cached) {
    const ex = latexEx(fontSize);
    return {
      w: Math.max(80, Math.ceil(cached.widthEx * ex) + 8),
      h: Math.max(38, Math.ceil(cached.heightEx * ex) + 12),
    };
  }
  if (source) void ensureLatex(text);
  return { w: Math.max(80, labelWidth(text, fontSize) + 20), h: Math.max(38, Math.ceil(fontSize * 1.2) + 12) };
}

function cacheKey(source: LatexSource): string {
  return `${source.display ? "d" : "i"}:${source.latex}`;
}

function ensureLatex(text: string): void {
  const source = latexOf(text);
  if (!source) return;
  const key = cacheKey(source);
  if (cache.has(key) || pending.has(key) || failed.has(key)) return;
  pending.add(key);
  convertLatexToSvg(source.latex, source.display).then((svg) => {
    const parsed = pathsFromMathJaxSvg(svg);
    pending.delete(key);
    if (parsed) cache.set(key, parsed);
    else failed.add(key);
    for (const listener of listeners) listener(text);
  }).catch((error: unknown) => {
    pending.delete(key);
    failed.add(key);
    const message = error instanceof Error ? error.message : String(error);
    for (const listener of listeners) listener(`mathjax:${message}`);
  });
}

const IGNORED_SVG = new Set(["title", "desc", "metadata", "defs"]);

/** MathJax SVG, with glyph paths and no shared font cache, becomes paint paths. */
export function pathsFromMathJaxSvg(svg: string): CachedFormula | null {
  const open = /<svg\b([^>]*)>/i.exec(svg);
  if (!open) return null;
  const attributes = tagAttributes(open[1] || "");
  const widthEx = parseEx(attributes.width);
  const heightEx = parseEx(attributes.height);
  const viewBox = (attributes.viewBox || "0 0 1 1").trim().split(/[\s,]+/).map(Number);
  if (widthEx <= 0 || heightEx <= 0 || viewBox.length !== 4 || viewBox.some((value) => !Number.isFinite(value))) return null;
  const unitsPerEx = viewBox[2]! / widthEx;
  const paths: FormulaPath[] = [];
  const stack: Array<{ matrix: Matrix; style: PaintStyleState; kind: "g" | "svg" }> = [{
    matrix: IDENTITY,
    style: { fill: "currentColor", stroke: "none", strokeWidth: 0 },
    kind: "svg",
  }];
  const rest = svg.slice(open.index + open[0].length);
  const tokens = rest.match(/<\/?[\w:-]+\b[^>]*>/g) || [];
  let depth = 1;
  for (const token of tokens) {
    const name = (/^<\/?([\w:-]+)/.exec(token)?.[1] || "").toLowerCase();
    if (!name) continue;
    if (token.startsWith("</")) {
      if (name === "svg") {
        depth -= 1;
        if (depth === 0) break;
        if (stack.length > 1 && stack[stack.length - 1]!.kind === "svg") stack.pop();
      } else if (name === "g" && stack.length > 1 && stack[stack.length - 1]!.kind === "g") stack.pop();
      continue;
    }
    if (IGNORED_SVG.has(name)) continue;
    const parsed = tagAttributes(token);
    const parent = stack[stack.length - 1]!;
    const transform = parsed.transform ? parseTransform(parsed.transform) : IDENTITY;
    const matrix = multiply(parent.matrix, transform);
    const style: PaintStyleState = {
      fill: parsed.fill || parent.style.fill,
      stroke: parsed.stroke || parent.style.stroke,
      strokeWidth: parsed["stroke-width"] !== undefined ? Number(parsed["stroke-width"]) : parent.style.strokeWidth,
    };
    const selfClosing = /\/>\s*$/.test(token);
    if (name === "g") {
      if (!selfClosing) stack.push({ matrix, style, kind: "g" });
      continue;
    }
    if (name === "svg") {
      const viewport = svgViewport(parsed, unitsPerEx);
      const next = multiply(matrix, viewport);
      if (!selfClosing) {
        stack.push({ matrix: next, style, kind: "svg" });
        depth += 1;
      }
      continue;
    }
    const d = name === "path" ? parsed.d || ""
      : name === "rect" ? rectPath(parsed)
      : name === "line" ? linePath(parsed)
      : name === "polygon" ? polygonPath(parsed, true)
      : name === "polyline" ? polygonPath(parsed, false)
      : null;
    if (d === null) throw new Error(`Unsupported MathJax SVG element <${name}>`);
    if (!d) continue;
    const stroked = name === "line";
    paths.push({
      d,
      matrix,
      fill: stroked ? "none" : style.fill,
      stroke: stroked ? (style.stroke !== "none" ? style.stroke : style.fill) : style.stroke,
      strokeWidth: stroked ? (style.strokeWidth > 0 ? style.strokeWidth : 1) : style.strokeWidth,
    });
  }
  if (!paths.length) return null;
  return { widthEx, heightEx, viewBox: viewBox as [number, number, number, number], paths };
}

/** Place a cached formula. Null until MathJax has produced paths; the caller keeps the source label. */
export function paintLatexAt(
  text: string,
  fontSize: number,
  fill: string,
  x: number,
  yCenter: number,
): PaintCommand[] | null {
  const source = latexOf(text);
  if (!source) return null;
  void ensureLatex(text);
  const cached = cache.get(cacheKey(source));
  if (!cached) return null;
  const pixelH = cached.heightEx * latexEx(fontSize);
  return formulaCommands(cached, fontSize, fill, x, yCenter - pixelH / 2);
}

function drawLatex(input: NodePaintInput): PaintCommand[] {
  const source = latexOf(input.text || input.body);
  const cached = source ? cache.get(cacheKey(source)) : undefined;
  if (!source || !cached) {
    const shown = source ? source.latex : input.text;
    return [textCommand(shown, 4, input.height / 2 + input.fontSize * 0.35, input.fontSize, paintStyle({ fill: input.theme.label }), {
      font: fontCss(input.fontSize, 450, false, input.theme.fontFamily),
    })];
  }
  const fill = input.attributes["m3e:color"] || input.theme.label;
  const pixelH = cached.heightEx * latexEx(input.fontSize);
  return formulaCommands(cached, input.fontSize, fill, 4, Math.max(0, (input.height - pixelH) / 2));
}

const latexPainter: NodePainter = {
  key: "latex",
  attributes: ["m3e:color"],
  layout: "own",
  directOnly: true,
  select: (input) => input.surface !== "scatter" && Boolean(latexOf(input.text || input.body)),
  measure: (input) => latexBox(input.text || input.body, input.fontSize),
  draw: drawLatex,
};

registerNodePainter(latexPainter);
registerContentPainter(latexPainter);

function tagAttributes(tag: string): Record<string, string> {
  const attributes: Record<string, string> = {};
  const pattern = /([\w:-]+)="([^"]*)"/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(tag))) attributes[match[1]!] = match[2]!;
  return attributes;
}

function formulaCommands(cached: CachedFormula, fontSize: number, fill: string, offsetX: number, offsetY: number): PaintCommand[] {
  const ex = latexEx(fontSize);
  const pixelW = cached.widthEx * ex;
  const pixelH = cached.heightEx * ex;
  const [minX, minY, boxW, boxH] = cached.viewBox;
  const scaleX = pixelW / boxW;
  const scaleY = pixelH / boxH;
  const view: Matrix = [scaleX, 0, 0, scaleY, offsetX - minX * scaleX, offsetY - minY * scaleY];
  const bounds = { x: offsetX, y: offsetY, width: Math.max(1, pixelW), height: Math.max(1, pixelH) };
  return cached.paths.map((path) => {
    const matrix = multiply(view, path.matrix);
    const paintFill = path.fill === "none" ? "none" : path.fill === "currentColor" ? fill : path.fill;
    const paintStroke = path.strokeWidth > 0 && path.stroke !== "none"
      ? (path.stroke === "currentColor" ? fill : path.stroke)
      : "none";
    return pathCommand(path.d, paintStyle({
      fill: paintFill,
      stroke: paintStroke,
      width: paintStroke === "none" ? 0 : path.strokeWidth,
    }), bounds, { matrix });
  });
}

function svgViewport(attributes: Record<string, string>, unitsPerEx: number): Matrix {
  const view = (attributes.viewBox || "0 0 1 1").trim().split(/[\s,]+/).map(Number);
  const vx = view[0] || 0;
  const vy = view[1] || 0;
  const vw = view[2] || 1;
  const vh = view[3] || 1;
  const width = lengthInParent(attributes.width, unitsPerEx) || vw;
  const height = lengthInParent(attributes.height, unitsPerEx) || vh;
  const x = lengthInParent(attributes.x, unitsPerEx);
  const y = lengthInParent(attributes.y, unitsPerEx);
  const scaleX = width / vw;
  const scaleY = height / vh;
  return [scaleX, 0, 0, scaleY, x - vx * scaleX, y - vy * scaleY];
}

function lengthInParent(value: string | undefined, unitsPerEx: number): number {
  const trimmed = (value || "").trim();
  if (!trimmed) return 0;
  const ex = /^(-?\d+(?:\.\d+)?)ex$/.exec(trimmed);
  if (ex) return Number(ex[1]) * unitsPerEx;
  const plain = /^(-?\d+(?:\.\d+)?)(?:px)?$/.exec(trimmed);
  return plain ? Number(plain[1]) : 0;
}

function rectPath(attributes: Record<string, string>): string {
  const x = numberAttr(attributes.x);
  const y = numberAttr(attributes.y);
  const w = numberAttr(attributes.width);
  const h = numberAttr(attributes.height);
  if (w === 0 || h === 0) return "";
  const rx = numberAttr(attributes.rx);
  const ry = numberAttr(attributes.ry || attributes.rx);
  if (rx <= 0 && ry <= 0) return `M ${x} ${y} H ${x + w} V ${y + h} H ${x} Z`;
  const radiusX = Math.min(rx, w / 2);
  const radiusY = Math.min(ry, h / 2);
  return [
    `M ${x + radiusX} ${y}`,
    `H ${x + w - radiusX}`,
    `A ${radiusX} ${radiusY} 0 0 1 ${x + w} ${y + radiusY}`,
    `V ${y + h - radiusY}`,
    `A ${radiusX} ${radiusY} 0 0 1 ${x + w - radiusX} ${y + h}`,
    `H ${x + radiusX}`,
    `A ${radiusX} ${radiusY} 0 0 1 ${x} ${y + h - radiusY}`,
    `V ${y + radiusY}`,
    `A ${radiusX} ${radiusY} 0 0 1 ${x + radiusX} ${y}`,
    "Z",
  ].join(" ");
}

function linePath(attributes: Record<string, string>): string {
  return `M ${numberAttr(attributes.x1)} ${numberAttr(attributes.y1)} L ${numberAttr(attributes.x2)} ${numberAttr(attributes.y2)}`;
}

function polygonPath(attributes: Record<string, string>, close: boolean): string {
  const values = (attributes.points || "").trim().split(/[\s,]+/).map(Number).filter((value) => Number.isFinite(value));
  if (values.length < 4) return "";
  let d = `M ${values[0]} ${values[1]}`;
  for (let index = 2; index + 1 < values.length; index += 2) d += ` L ${values[index]} ${values[index + 1]}`;
  return close ? `${d} Z` : d;
}

function numberAttr(value: string | undefined): number {
  const number = Number(value || 0);
  return Number.isFinite(number) ? number : 0;
}

function parseEx(value: string | undefined): number {
  const match = /^(-?\d+(?:\.\d+)?)ex$/.exec((value || "").trim());
  return match ? Number(match[1]) : 0;
}

function parseTransform(value: string): Matrix {
  let matrix: Matrix = IDENTITY;
  const pattern = /(matrix|translate|scale)\(([^)]*)\)/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(value))) {
    const numbers = match[2]!.split(/[\s,]+/).map(Number).filter((item) => Number.isFinite(item));
    let next: Matrix = IDENTITY;
    if (match[1] === "matrix" && numbers.length >= 6) next = numbers.slice(0, 6) as Matrix;
    else if (match[1] === "translate") next = [1, 0, 0, 1, numbers[0] || 0, numbers[1] || 0];
    else if (match[1] === "scale") next = [numbers[0] || 1, 0, 0, numbers[1] ?? numbers[0] ?? 1, 0, 0];
    matrix = multiply(matrix, next);
  }
  return matrix;
}

function multiply(left: Matrix, right: Matrix): Matrix {
  return [
    left[0] * right[0] + left[2] * right[1],
    left[1] * right[0] + left[3] * right[1],
    left[0] * right[2] + left[2] * right[3],
    left[1] * right[2] + left[3] * right[3],
    left[0] * right[4] + left[2] * right[5] + left[4],
    left[1] * right[4] + left[3] * right[5] + left[5],
  ];
}


