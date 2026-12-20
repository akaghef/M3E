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
    expect(commands.some((command) => command.style.fill === "#edf0ff")).toBe(true);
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
    expect(hits).toEqual([{ nodeId: "child-1", x: -20, y: 58 + 28, w: 600, h: 28 }]);
    const drawn = table?.draw(input) || [];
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
    expect(commands.some((command) => command.text === "Review the map")).toBe(true);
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
    expect(ownNodeMeasure(input, { latex: true })?.w).toBeGreaterThan(0);
  });

  it("samples a point along a paint path", () => {
    expect(pointOnPath("M 0 0 L 100 0", 0.25)).toEqual({ x: 25, y: 0 });
  });
});
