import { THEMES } from "../../src/shared/design_tokens";
import { describe, expect, it } from "vitest";
import "../../src/rendering/direct_scene";
import { emptyPaintInput, ownNodeMeasure, painterFor, resolvePainter } from "../../src/rendering/node_draw_registry";
import { pathsFromMathJaxSvg } from "../../src/rendering/latex_paint";
import { MEETING_CARD_SIZE } from "../../src/rendering/meeting_card_paint";
import { pointOnPath } from "../../src/rendering/paint_factory";
import { agentNodeMetric } from "../../src/shared/agent_node_data";
import type { AgentCardData, AgentCardSprite } from "../../src/shared/agent_node";

const MEETING = JSON.stringify({ version: 1, kind: "meeting-card" });
const TABLE = JSON.stringify({ version: 1, kind: "tabular", props: { density: "compact", maxHeight: "small" } });

const card: AgentCardData = {
  id: "agent-1",
  agentKind: "ai",
  icon: "cat",
  realm: "lab",
  team: "paint",
  name: "Ada",
  title: "Review the map",
  message: "Edges land on the circle",
  model: "grok",
  lifecycleState: "idle",
  semanticColor: "normal",
  lastActiveAt: "2026-12-20T00:00:00.000Z",
  attention: false,
  actorCount: 1,
};

const sprite: AgentCardSprite = {
  petId: "cat",
  imageUrl: "/pets/cat.webp",
  sheetWidth: 128,
  sheetHeight: 64,
  frameWidth: 32,
  frameHeight: 32,
  row: 0,
  frames: 2,
  fps: 4,
  animate: true,
  gridStatus: "visually-verified-regions",
  frameCountStatus: "visually-verified-regions",
  sourceFrames: [
    { x: 0, y: 0, width: 32, height: 32, offsetX: 0, offsetY: 0 },
    { x: 32, y: 0, width: 32, height: 32, offsetX: 0, offsetY: 0 },
  ],
};

describe("direct kind painters", () => {
  it("reads MathJax svg paths without loading MathJax", () => {
    const parsed = pathsFromMathJaxSvg(`<svg width="2ex" height="1ex" viewBox="0 -10 100 50"><g transform="scale(1,-1)"><path d="M 0 0 L 10 10"></path><g transform="translate(5,0)"><path d="M 0 0 L 1 1"></path></g></g></svg>`);
    expect(parsed?.widthEx).toBe(2);
    expect(parsed?.heightEx).toBe(1);
    expect(parsed?.paths).toHaveLength(2);
    expect(parsed?.paths[0]?.matrix[3]).toBe(-1);
    expect(parsed?.paths[1]?.matrix[3]).toBe(-1);
    expect(parsed?.paths[1]?.matrix[4]).toBe(5);
  });

  it("selects a meeting card from the component attribute and keeps its size", () => {
    const input = emptyPaintInput({
      nodeType: "text",
      text: "Standup",
      attributes: { "m3e:component": MEETING, "m3e:meeting-kind": "判断", "m3e:meeting-summary": "Ship the paint path" },
    });
    expect(resolvePainter(input).key).toBe("meeting-card");
    expect(ownNodeMeasure(input)).toEqual(MEETING_CARD_SIZE);
    const commands = resolvePainter(input).draw({ ...input, width: 356, height: 200 });
    expect(commands.some((command) => command.text === "Standup")).toBe(true);
    expect(commands.some((command) => command.style.fill === THEMES.light.states.normal.soft)).toBe(true);
    expect(commands.some((command) => command.text === "Ship the paint path")).toBe(true);
  });

  it("keeps the parent painter for a table and reports row hits", () => {
    const input = emptyPaintInput({
      nodeType: "text",
      text: "Rows",
      attributes: { "m3e:component": TABLE },
      table: {
        density: "compact",
        maxHeight: "small",
        columns: ["owner"],
        includeDetails: false,
        localX: -20,
        localY: 58,
        rows: [{ id: "child-1", text: "Alpha", details: "", attributes: { owner: "Ada" } }],
      },
    });
    expect(resolvePainter(input).key).toBe("text");
    const table = painterFor("tabular");
    const hits = table?.hits?.(input) || [];
    const drawn = table?.draw(input) || [];
    expect(hits).toEqual([{ nodeId: "child-1", x: -20, y: 58 + 24, w: 600, h: 25 }]);
    expect(drawn.some((command) => command.style.stroke === THEMES.light.rule && command.style.width === 2)).toBe(true);
    expect(drawn.some((command) => String(command.style.fill).includes("106,53,255"))).toBe(false);
    expect(drawn.some((command) => command.text === "Alpha")).toBe(true);
    expect(drawn.some((command) => command.text === "OWNER")).toBe(true);
  });

  it("paints an agent title and the current sprite frame", () => {
    const input = emptyPaintInput({
      id: "agent-1",
      text: card.title,
      nodeType: "text",
      attributes: { "m3e:agent": "{}" },
      width: 320,
      height: 128,
      agent: { card, sprite, displayAt: "2026-12-20T00:05:00.000Z", frameTime: 0, zoom: 1, network: false },
    });
    expect(resolvePainter(input).key).toBe("agent-card");
    expect(ownNodeMeasure(input)).toEqual(agentNodeMetric(card));
    const commands = resolvePainter(input).draw(input);
    const title = commands.find((command) => command.text === "Review the map");
    expect(title?.fontSize).toBe(17);
    expect(commands.some((command) => command.style.stroke === THEMES.light.states.normal.line && command.style.strokeOpacity === 0.38)).toBe(true);
    const image = commands.find((command) => command.kind === "image");
    expect(image?.imageKey).toBe("/pets/cat.webp");
    expect(image?.sourceX).toBe(0);
    expect(image?.sourceW).toBe(32);
  });

  it("paints a folder preview child from the supplied payload", () => {
    const input = emptyPaintInput({
      nodeType: "folder",
      text: "Scope",
      surface: "tree",
      preview: {
        children: [{ id: "c", label: "Child note", x: 10, y: 40, w: 120, h: 34 }],
        links: [],
      },
    });
    const commands = resolvePainter(input).draw(input);
    expect(commands.some((command) => command.text === "Child note")).toBe(true);
  });

  it("does not let LaTeX own the measure off Tree and Disperse", () => {
    const input = emptyPaintInput({ text: "$E=mc^2$", nodeType: "text" });
    expect(resolvePainter(input).key).toBe("latex");
    expect(ownNodeMeasure(input)).toBeNull();
    expect(ownNodeMeasure(input, { direct: true })?.w).toBeGreaterThan(0);
  });

  it("samples a point along a paint path", () => {
    expect(pointOnPath("M 0 0 L 100 0", 0.25)).toEqual({ x: 25, y: 0 });
  });

  it("draws the scatter disc and keeps the formula for the label", () => {
    const input = emptyPaintInput({ text: "$E=mc^2$", nodeType: "text", surface: "scatter", width: 48, height: 48 });
    expect(resolvePainter(input).key).toBe("text");
    const drawn = resolvePainter(input).draw(input);
    expect(drawn.some((command) => command.kind === "path")).toBe(true);
    expect(drawn.some((command) => command.text === "$E=mc^2$")).toBe(true);
  });

  it("paints the scope badge in capitals inside the wider folder frame", () => {
    const input = emptyPaintInput({
      nodeType: "folder", text: "Folder", width: 80, height: 40,
      attributes: { "m3e:badge": "scope" },
    });
    const drawn = resolvePainter(input).draw(input);
    expect(drawn.some((command) => command.text === "SCOPE" && command.letterSpacing === "0.04em")).toBe(true);
    const box = drawn.find((command) => command.kind === "path" && command.style.stroke === THEMES.light.scopeLine);
    expect(box?.bounds.width).toBe(108);
    expect(box?.bounds.x).toBe(-14);
  });

  it("turns MathJax rules, nested stretchy svg, and accents into paths", async () => {
    const { createConverter } = await import("../../src/rendering/mathjax_loader.js");
    const convert = await createConverter() as (latex: string, display: boolean) => string;
    const parsed = (latex: string) => {
      const formula = pathsFromMathJaxSvg(convert(latex, false));
      expect(formula, latex).toBeTruthy();
      return formula!;
    };
    expect(parsed(String.raw`\frac{a}{b}`).paths.some((path) => isRule(path.d))).toBe(true);
    expect(parsed(String.raw`\sqrt{1+x}`).paths.some((path) => isRule(path.d))).toBe(true);
    expect(parsed(String.raw`\overline{xy}`).paths.some((path) => isRule(path.d))).toBe(true);
    expect(parsed(String.raw`\hat{x}`).paths.length).toBeGreaterThan(1);
    const matrix = parsed(String.raw`\left(\begin{matrix}a\\b\\c\\d\\e\end{matrix}\right)`);
    expect(matrix.paths.length).toBeGreaterThan(4);
    expect(parsed(String.raw`\begin{pmatrix}a&b\\c&d\end{pmatrix}`).paths.length).toBeGreaterThan(4);
  });

  it("raises when MathJax emits an element the painter cannot draw", () => {
    expect(() => pathsFromMathJaxSvg(`<svg width="1ex" height="1ex" viewBox="0 0 10 10"><use href="#a"/></svg>`)).toThrow(/<use>/);
  });
});

function isRule(d: string): boolean {
  if (/[QqCcAaSsTt]/.test(d)) return false;
  const tokens = d.match(/[MLHVZ]|-?\d+(?:\.\d+)?/g);
  if (!tokens) return false;
  let index = 0;
  let x = 0;
  let y = 0;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const touch = (px: number, py: number) => {
    minX = Math.min(minX, px); minY = Math.min(minY, py);
    maxX = Math.max(maxX, px); maxY = Math.max(maxY, py);
  };
  while (index < tokens.length) {
    const token = tokens[index]!;
    if (!/[MLHVZ]/.test(token)) return false;
    index += 1;
    if (token === "M" || token === "L") {
      x = Number(tokens[index++]); y = Number(tokens[index++]); touch(x, y);
    } else if (token === "H") {
      x = Number(tokens[index++]); touch(x, y);
    } else if (token === "V") {
      y = Number(tokens[index++]); touch(x, y);
    }
  }
  const width = maxX - minX;
  const height = maxY - minY;
  return width > 40 && height > 0 && height / width < 0.35;
}
