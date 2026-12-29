import { describe, expect, test } from "vitest";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { detailsIndicatorSvg } from "../../src/rendering/details_indicator";
import { placeEdgeDetailsIndicators, edgeDetailsIndicatorBox, indicatorRect, detailsIndicatorPaint, detailsIndicatorVisible, syncDetailsIndicatorNodes } from "../../src/rendering/details_indicator";
import { commonNodePaint } from "../../src/rendering/common_scene_paint";
import { edgeCommands, nodePaintCommands } from "../../src/rendering/direct_scene";
import { DEFAULT_THEME, DIRECT_THEMES } from "../../src/rendering/paint_factory";
import type { DirectNode } from "../../src/rendering/direct_types";
import { renderNode } from "../../src/shared/node_draw_svg";
import type { NodeDrawInput } from "../../src/shared/node_draw_port";

const node: DirectNode = {
  id: "details", text: "Name", body: "Details", hasDetails: true, nodeType: "text", extensions: [],
  attributes: {}, labelLines: ["Name"], fontSize: 16,
  visual: { x: 100, y: 60, w: 120, h: 40 }, hit: { shape: "rect", x: 92, y: 60, w: 156, h: 40 },
  surface: "tree", isRoot: false, selected: false, primary: false, relationEndpoint: false,
  alias: "none", lock: "none", dropTarget: false, zoom: 1, theme: DEFAULT_THEME,
};

test("SVG hit rect belongs to the mark and hides with it at small zoom", () => {
  const dom = new JSDOM(`<style>${readFileSync(new URL("../../viewer.css", import.meta.url), "utf8")}</style><svg id="canvas">${detailsIndicatorSvg(node.visual, { kind: "node", id: node.id })}</svg>`);
  try {
    const canvas = dom.window.document.querySelector("#canvas")!;
    const mark = canvas.querySelector(".node-details-indicator")!;
    const hit = mark.querySelector(".details-indicator-hit")!;
    expect(hit.parentElement).toBe(mark);
    expect(mark.getAttribute("pointer-events")).toBe("none");
    expect(hit.getAttribute("pointer-events")).toBe("all");
    canvas.setAttribute("data-details-indicators", detailsIndicatorVisible(.3) ? "visible" : "hidden");
    expect(dom.window.getComputedStyle(mark).display).toBe("none");
    expect(dom.window.getComputedStyle(hit).display).toBe("none");
    mark.remove();
    expect(canvas.querySelector(".details-indicator-hit")).toBeNull();
  } finally {
    dom.window.close();
  }
});

describe("common details indicator", () => {
  test("initial and replaced requests converge to the current camera band", () => {
    const nodes = [{ ...node, zoom: 1 }];
    expect(syncDetailsIndicatorNodes(nodes, 0.3)).toEqual(new Set([node.id]));
    expect(commonNodePaint(nodes[0]!).commands).toEqual([]);
    expect(syncDetailsIndicatorNodes(nodes, 0.35)).toEqual(new Set([node.id]));
    const mark = commonNodePaint(nodes[0]!).commands[0]!;
    expect((mark.bounds.width - 2) * 0.35).toBeGreaterThanOrEqual(5);
    expect(syncDetailsIndicatorNodes(nodes, 0.37).size).toBe(0);
    expect(nodes[0]!.zoom).toBe(0.37);
    // A replacement scene can be painted at 1 even when the DOM still says hidden.
    expect(syncDetailsIndicatorNodes([{ ...node, zoom: 1 }], 0.3).size).toBe(1);
  });
  test("disappears below five screen pixels", () => {
    expect(detailsIndicatorVisible(0.3124)).toBe(false);
    expect(detailsIndicatorVisible(0.3125)).toBe(true);
    expect(commonNodePaint({ ...node, zoom: 0.3 }).commands).toEqual([]);
    expect(commonNodePaint({ ...node, hasDetails: false }).commands).toEqual([]);
  });

  test.each(["text", "folder", "alias", "image", "custom-extension"])("adds a mark without changing %s body, hit or existing badges", (nodeType) => {
    const input = { ...node, nodeType, alias: "read" as const, lock: "self" as const, collapsedCount: 12,
      attributes: { "m3e:badge": "scope", "m3e:certainty": "80", "m3e:status": "active" } };
    const before = structuredClone(input);
    const without = nodePaintCommands({ ...input, hasDetails: false });
    const withMark = nodePaintCommands(input);
    const common = commonNodePaint(input);
    const mark = common.commands[0]!;
    expect(withMark.filter(command => JSON.stringify(command) !== JSON.stringify(mark))).toEqual(without);
    expect(input).toEqual(before);
    expect(mark.bounds.x + mark.bounds.width).toBeLessThan(input.visual.x - 14);
    expect(mark.bounds.y + mark.bounds.height).toBeLessThan(input.visual.y + input.visual.h / 2 - 3);
    expect(mark.bounds.y).toBeGreaterThanOrEqual(input.visual.y - 5);
    expect(mark.bounds.x + mark.bounds.width).toBeLessThan(common.collapse!.x);
    expect(mark.editorBody).toBe(false);
  });

  test.each(Object.entries(DIRECT_THEMES))("takes a text role, not the accent of the current operation, in %s", (_name, theme) => {
    const mark = detailsIndicatorPaint(node.visual, theme)[0]!;
    expect(mark.style).toMatchObject({ fill: theme.inkSoft, stroke: theme.halo });
    expect(theme.inkSoft).not.toBe(theme.accent);
  });

  test.each(["Tree", "Disperse", "Lane", "System", "Axial", "Radial"] as const)("SVG %s adds the same mark and leaves bounds and body untouched", (view) => {
    const input: NodeDrawInput = {
      node: { id: "n", type: "text", kind: "plain", label: "Name", alias: "none", isRoot: false,
        isFolder: false, isScopePortal: false, isLatex: false, hasDetails: true },
      position: { x: 100, y: 80, w: 120, h: 40, depth: 1 }, style: {},
      view: { selected: false, primarySelected: false, multiSelected: false, linkSource: false,
        cutPending: false, reparentSource: false, dragSource: false, dropTarget: false, lockedBy: "none", collapsedCount: 2 },
      surface: { view }, content: { kind: "plainLabel", labelLines: ["Name"] },
    };
    const plain = renderNode({ ...input, node: { ...input.node, hasDetails: false } });
    const marked = renderNode(input);
    expect(marked.bounds).toEqual(plain.bounds);
    expect(marked.svg.startsWith(plain.svg)).toBe(true);
    const extra = marked.svg.slice(plain.svg.length);
    expect(extra).toContain('class="node-details-indicator"');
    expect(extra).toContain('pointer-events="none"');
    expect(extra).toContain('data-node-id="n"');
    expect(extra).toContain('class="details-indicator-hit"');
    expect(extra).toContain('pointer-events="all"');
  });
});

test("edge placement keeps clear preferred positions, searches the line, and suppresses blocked marks", () => {
  const edge = { id: "e", d: "M 0 0 L 400 0", hasDetails: true, label: "Label", labelX: 200, labelY: -30 };
  const preferred = edgeDetailsIndicatorBox(edge)!;
  expect(placeEdgeDetailsIndicators([edge], []).get("e")).toEqual(preferred);
  const moved = placeEdgeDetailsIndicators([edge], [indicatorRect(preferred)]).get("e")!;
  expect(moved.fraction).toBe(.5);
  expect(placeEdgeDetailsIndicators([edge], [{ x: -100, y: -100, w: 600, h: 200 }]).get("e")).toBeNull();
  const other = { ...edge, id: "other" };
  const placements = placeEdgeDetailsIndicators([edge, other], []);
  expect(placements.get("e")).toEqual(preferred);
  expect(placements.get("other")!.fraction).toBe(.5);
  const a = indicatorRect(placements.get("e")!), b = indicatorRect(placements.get("other")!);
  expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true);
  const blockedLabel = { ...other, id: "label", hasDetails: false, label: "Blocking label", labelX: preferred.x - 26, labelY: preferred.y + 10 };
  expect(placeEdgeDetailsIndicators([edge, blockedLabel], []).get("e")).not.toEqual(preferred);
});


test("edge marks clear the entire painted label including its caption", () => {
  const edge = { id:"caption", kind:"graph-link" as const, sourceNodeId:"a", targetNodeId:"b", d:"M 0 100 L 600 100", width:2, color:DEFAULT_THEME.line,
    hasDetails:true, label:"Name", labelCaption:"A longer caption above the label", labelX:300, labelY:70 };
  const placement = placeEdgeDetailsIndicators([edge], []).get(edge.id)!;
  const label = edgeCommands(edge, "tree", DEFAULT_THEME).find(c => c.kind === "path" && c.bounds.height === 34)!.bounds;
  const mark = indicatorRect(placement);
  expect(mark.x + mark.w).toBeLessThanOrEqual(label.x);
});
