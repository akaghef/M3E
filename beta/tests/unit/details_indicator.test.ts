import { describe, expect, test } from "vitest";
import { detailsIndicatorPaint, detailsIndicatorVisible, syncDetailsIndicatorNodes } from "../../src/rendering/details_indicator";
import { commonNodePaint } from "../../src/rendering/common_scene_paint";
import { nodePaintCommands } from "../../src/rendering/direct_scene";
import { DEFAULT_THEME } from "../../src/rendering/paint_factory";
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

  test.each([
    ["light", "#7a35ff", "#ffffff"], ["dark", "#a78bfa", "#0f172a"], ["neon", "#2efcff", "#ffffff"],
  ])("uses supplied theme colours for %s", (_name, accent, nodeFill) => {
    const mark = detailsIndicatorPaint(node.visual, { accent: accent!, nodeFill: nodeFill! })[0]!;
    expect(mark.style).toMatchObject({ fill: accent, stroke: nodeFill });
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
    expect(extra).not.toContain("data-node-id");
  });
});
