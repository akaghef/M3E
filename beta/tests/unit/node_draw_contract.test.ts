import { describe, expect, test } from "vitest";
import type { LayoutNodePosition } from "../../src/shared/layout_port";
import {
  canonicalSurfaceViewName,
  normalizeNodeDrawStyle,
  type NodeDrawInput,
  type NodeDrawOutput,
  type NodeDrawStyle,
  type NodeDrawSurface,
  type NodeDrawViewState,
} from "../../src/shared/node_draw_port";
import { renderNode } from "../../src/shared/node_draw_svg";

describe("NodeDrawPort contract", () => {
  test("renders a positioned plain node through the public renderer", () => {
    const position: LayoutNodePosition = { x: 100, y: 80, w: 160, h: 40, depth: 1, labelLines: ["Plain"], fontSize: 14 };
    const style: NodeDrawStyle = { fill: "#ffffff", border: "#333333" };
    const view: NodeDrawViewState = {
      selected: false,
      primarySelected: false,
      multiSelected: false,
      linkSource: false,
      cutPending: false,
      reparentSource: false,
      dragSource: false,
      dropTarget: false,
      lockedBy: "none",
    };
    const surface: NodeDrawSurface = { view: "Tree", structuredMode: "Tree", displayRootId: "root" };
    const input: NodeDrawInput = {
      node: {
        id: "plain",
        type: "text",
        kind: "plain",
        label: "Plain",
        text: "Plain",
        alias: "none",
        isFolder: false,
        isScopePortal: false,
        isRoot: false,
        isLatex: false,
      },
      position,
      style,
      view,
      surface,
      content: { kind: "plainLabel", labelLines: ["Plain"], fontSize: 14 },
    };

    const output: NodeDrawOutput = renderNode(input);

    expect(output.bounds).toMatchObject({ x: 100, y: 60, w: 160, h: 40 });
    expect(output.svg).toContain('class="node-hit');
    expect(output.svg).toContain('data-node-id="plain"');
    expect(output.svg).not.toContain("edge-");
    expect(output.svg).not.toContain("markdown");
  });

  test("puts what an extension draws into the box of the node, over the frame that shows a state", () => {
    const view = { selected: false, primarySelected: false, multiSelected: false, linkSource: false, cutPending: false,
      reparentSource: false, dragSource: false, dropTarget: false, lockedBy: "none" as const };
    const input: NodeDrawInput = {
      node: { id: 'a"b', type: "image", kind: "plain", label: "主翼", text: "主翼", alias: "none", isFolder: false, isScopePortal: false, isRoot: false, isLatex: false },
      position: { x: 100, y: 80, w: 128, h: 124, depth: 1 },
      // The painter has drawn these already.
      style: { fill: "#fff3c4", border: "#c60", status: "review", confidence: 0.6 },
      view, surface: { view: "Axial", structuredMode: "timeline", displayRootId: "root" },
      content: { kind: "paint", svg: '<path d="M 0 0 H 128" />' },
    };
    const plain = renderNode(input), selected = renderNode({ ...input, view: { ...view, selected: true, primarySelected: true } });
    expect(plain.svg).toContain('<svg data-painted-node="a&quot;b" x="100" y="18" width="128" height="124" overflow="visible" pointer-events="none"><path d="M 0 0 H 128" /></svg>');
    expect(plain.svg).toContain('class="node-hit');
    expect(plain.svg).not.toMatch(/node-visual-box|review|#c60/);
    expect(selected.svg.indexOf("node-visual-box")).toBeGreaterThan(-1);
    expect(selected.svg.indexOf("node-visual-box")).toBeLessThan(selected.svg.indexOf("data-painted-node"));
    expect(selected.svg).toContain('x="92" y="18" width="144" height="124"');
    expect(plain.bounds).toMatchObject({ x: 100, y: 18, w: 128, h: 124 });
  });

  test("normalizes style JSON, legacy attrs, and legacy surface names", () => {
    expect(normalizeNodeDrawStyle({
      styleJson: JSON.stringify({ fill: "#abcdef", text: "#111111", urgency: 2, importance: 3, status: "review" }),
      legacy: { "m3e:bg": "#ffffff", "m3e:border": "#222222", "m3e:confidence": "0.5" },
      certainty: 100,
    })).toMatchObject({
      fill: "#abcdef",
      text: "#111111",
      border: "#222222",
      confidence: 1,
      status: "review",
    });
    // The badge reads the node's certainty only; -1 (unset) and the old attribute draw none.
    expect(normalizeNodeDrawStyle({ legacy: { "m3e:confidence": "0.5" }, certainty: -1 }).confidence).toBeUndefined();
    expect(normalizeNodeDrawStyle({ certainty: 35 }).confidence).toBe(0.35);
    expect(canonicalSurfaceViewName("scatter")).toBe("Disperse");
    expect(canonicalSurfaceViewName("timeline")).toBe("Axial");
  });
});
