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

interface CachedFormula {
  widthEx: number;
  heightEx: number;
  viewBox: [number, number, number, number];
  paths: Array<{ d: string; matrix: Matrix; fill: string }>;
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
    pending.delete(key);
    const parsed = pathsFromMathJaxSvg(svg);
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

/** MathJax SVG, with glyph paths and no shared font cache, becomes paint paths. */
export function pathsFromMathJaxSvg(svg: string): CachedFormula | null {
  const open = /<svg\b([^>]*)>/i.exec(svg);
  if (!open) return null;
  const attributes = tagAttributes(open[1] || "");
  const widthEx = parseEx(attributes.width);
  const heightEx = parseEx(attributes.height);
  const viewBox = (attributes.viewBox || "0 0 1 1").trim().split(/[\s,]+/).map(Number);
  if (widthEx <= 0 || heightEx <= 0 || viewBox.length !== 4 || viewBox.some((value) => !Number.isFinite(value))) return null;
  const body = svg.slice(open.index + open[0].length).replace(/<\/svg>[\s\S]*$/i, "");
  const paths: CachedFormula["paths"] = [];
  const stack: Matrix[] = [IDENTITY];
  const tokens = body.match(/<\/?[\w:-]+\b[^>]*>/g) || [];
  for (const token of tokens) {
    if (token.startsWith("</")) {
      if (token.startsWith("</g") && stack.length > 1) stack.pop();
      continue;
    }
    const parsed = tagAttributes(token);
    const transform = parsed.transform ? parseTransform(parsed.transform) : IDENTITY;
    const current = multiply(stack[stack.length - 1]!, transform);
    if (token.startsWith("<g") && !token.endsWith("/>")) stack.push(current);
    if (!token.startsWith("<path")) continue;
    const d = parsed.d;
    if (!d) continue;
    paths.push({ d, matrix: current, fill: parsed.fill || "currentColor" });
  }
  if (!paths.length) return null;
  return { widthEx, heightEx, viewBox: viewBox as [number, number, number, number], paths };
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
  const ex = latexEx(input.fontSize);
  const pixelW = cached.widthEx * ex;
  const pixelH = cached.heightEx * ex;
  const offsetX = 4;
  const offsetY = Math.max(0, (input.height - pixelH) / 2);
  const [minX, minY, boxW, boxH] = cached.viewBox;
  const scaleX = pixelW / boxW;
  const scaleY = pixelH / boxH;
  const view: Matrix = [scaleX, 0, 0, scaleY, offsetX - minX * scaleX, offsetY - minY * scaleY];
  const fill = input.attributes["m3e:color"] || input.theme.label;
  const bounds = { x: offsetX, y: offsetY, width: Math.max(1, pixelW), height: Math.max(1, pixelH) };
  return cached.paths.map((path) => {
    const matrix = multiply(view, path.matrix);
    return pathCommand(path.d, paintStyle({
      fill: path.fill === "none" ? "none" : fill,
      stroke: "none",
    }), bounds, { matrix });
  });
}

const latexPainter: NodePainter = {
  key: "latex",
  attributes: ["m3e:color"],
  layout: "own",
  select: (input) => Boolean(latexOf(input.text || input.body)),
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


