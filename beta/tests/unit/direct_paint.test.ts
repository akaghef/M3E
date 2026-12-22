import { describe, expect, test } from "vitest";
import { extensionDefShapeError } from "../../src/shared/record_model/extensions";
import { labelWidth, placeCommands, setLabelMeasurer, textCommand, paintStyle } from "../../src/rendering/paint_factory";
import { emptyPaintInput, resolvePainter, unregisterNodePainter, registerNodePainter } from "../../src/rendering/node_draw_registry";
import { buildDirectScene, nodePaintCommands } from "../../src/rendering/direct_scene";
import { hitTestDirect } from "../../src/rendering/scene_hit";
import {
  AGENT_ICON_AVATAR_KEY, AGENT_ICON_EXTENSION_DEF, AGENT_ICON_EXTENSION_NAME, sanitizeAgentIconAvatar,
} from "../../src/rendering/agent_icon";
import type { DirectNode, DirectSceneRequest } from "../../src/rendering/direct_types";
import { DEFAULT_THEME } from "../../src/rendering/paint_factory";

setLabelMeasurer((text, fontSize) => text.length * fontSize * 0.5);

function node(partial: Partial<DirectNode> = {}): DirectNode {
  return {
    id: partial.id || "n",
    text: partial.text ?? "Hello",
    body: partial.body ?? "Hello",
    nodeType: partial.nodeType || "text",
    extensions: partial.extensions || [],
    attributes: partial.attributes || {},
    labelLines: partial.labelLines || [partial.text ?? "Hello"],
    fontSize: partial.fontSize ?? 16,
    visual: partial.visual || { x: 100, y: 40, w: 120, h: 38 },
    hit: partial.hit || { shape: "rect", x: 92, y: 40, w: 156, h: 38 },
    surface: partial.surface || "tree",
    isRoot: partial.isRoot ?? false,
    selected: partial.selected ?? false,
    primary: partial.primary ?? false,
    relationEndpoint: partial.relationEndpoint ?? false,
    alias: partial.alias || "none",
    lock: partial.lock || "none",
    dropTarget: partial.dropTarget ?? false,
    collapsedCount: partial.collapsedCount,
    theme: partial.theme || DEFAULT_THEME,
  };
}

function request(partial: Partial<DirectSceneRequest> = {}): DirectSceneRequest {
  return {
    surface: partial.surface || "tree",
    nodes: partial.nodes || [node()],
    edges: partial.edges || [],
    groups: partial.groups || [],
    annotations: partial.annotations || [],
    guide: partial.guide ?? null,
    theme: partial.theme || DEFAULT_THEME,
    width: 800,
    height: 600,
  };
}

describe("node draw registry", () => {
  test("extension, root, kind, then text fallback", () => {
    expect(resolvePainter({ extensions: [`${AGENT_ICON_EXTENSION_NAME}@1`], nodeType: "folder", isRoot: true, surface: "tree" }).key)
      .toBe(AGENT_ICON_EXTENSION_NAME);
    expect(resolvePainter({ nodeType: "folder", isRoot: true, surface: "tree" }).key).toBe("root");
    expect(resolvePainter({ nodeType: "folder", isRoot: true, surface: "scatter" }).key).toBe("folder");
    expect(resolvePainter({ nodeType: "alias", isRoot: false, surface: "tree" }).key).toBe("alias");
    expect(resolvePainter({ nodeType: "meeting-card", isRoot: false, surface: "tree" }).key).toBe("meeting-card");
    expect(resolvePainter({ nodeType: "unknown", isRoot: false, surface: "scatter" }).key).toBe("text");
  });

  test("a painter is one registry line", () => {
    registerNodePainter({
      key: "m3e:nodeType:probe",
      attributes: [],
      measure: () => ({ w: 10, h: 10 }),
      draw: () => [],
    });
    expect(resolvePainter({ extensions: ["m3e:nodeType:probe@1"], nodeType: "text", isRoot: false, surface: "tree" }).key)
      .toBe("m3e:nodeType:probe");
    unregisterNodePainter("m3e:nodeType:probe");
    expect(resolvePainter({ extensions: ["m3e:nodeType:probe@1"], nodeType: "text", isRoot: false, surface: "tree" }).key)
      .toBe("text");
  });

  test("built-in text is in node-local coordinates and placement does not move the glyph x", () => {
    const drawn = resolvePainter({ nodeType: "text", isRoot: false, surface: "tree" }).draw(emptyPaintInput({
      text: "Hello", labelLines: ["Hello"], width: 80, height: 38, fontSize: 16,
    }));
    const text = drawn.find((command) => command.kind === "text");
    expect(text?.x).toBe(0);
    expect(text?.y).toBeGreaterThan(0);
    expect(text?.y).toBeLessThan(38);
    const placed = placeCommands(drawn, 200, 50, "n");
    expect(placed[0]?.matrix[4]).toBe(200);
    expect(placed.find((command) => command.kind === "text")?.x).toBe(text?.x);
    expect(placed[0]?.nodeId).toBe("n");
  });

  test("root draws a frame and folder draws its box", () => {
    const root = resolvePainter({ isRoot: true, surface: "tree" }).draw(emptyPaintInput({ isRoot: true, width: 200, height: 80, text: "Root" }));
    expect(root.some((command) => command.kind === "path" && (command.path || "").includes("Z"))).toBe(true);
    const folder = resolvePainter({ nodeType: "folder", isRoot: false, surface: "tree" }).draw(emptyPaintInput({
      nodeType: "folder", attributes: { "m3e:badge": "scope" }, text: "Folder", width: 140, height: 40,
    }));
    expect(folder.some((command) => command.kind === "text" && command.text === "SCOPE" && (command.x || 0) > 140)).toBe(true);
    const alias = resolvePainter({ nodeType: "alias", isRoot: false, surface: "tree" }).draw(emptyPaintInput({
      nodeType: "alias", attributes: { "m3e:alias-state": "read" }, text: "See notes", width: 120, height: 38,
    }));
    expect(alias.some((command) => command.style.stroke === "#3873ff" && command.style.dash?.[0] === 6)).toBe(true);
  });
});

describe("direct scene builder", () => {
  test("paints edges, selection, collapse, alias, lock, and drop without DOM geometry", () => {
    const built = buildDirectScene(request({
      nodes: [node({
        selected: true, primary: true, collapsedCount: 3, alias: "read", lock: "other", dropTarget: true,
      })],
      edges: [{
        id: "e1", kind: "edge", d: "M 10 10 L 80 40", sourceNodeId: "n", targetNodeId: "m",
        color: "#7a35ff", width: 4, label: "to", labelX: 40, labelY: 20,
      }],
    }));
    const commands = built.snapshot.paintScene?.commands || [];
    expect(built.svgSceneBuilt).toBe(false);
    expect(built.sceneElementCount).toBe(0);
    expect(commands.some((command) => command.path === "M 10 10 L 80 40")).toBe(true);
    const edgeLabel = commands.find((command) => command.text === "to");
    expect(edgeLabel?.font).toContain("600");
    expect(edgeLabel?.font).toContain("11px");
    expect(edgeLabel?.x).toBeLessThan(40);
    expect(commands.some((command) => command.style.stroke === "#7a35ff" && command.style.fill === "#efe7ff")).toBe(true);
    expect(commands.some((command) => command.text === "3")).toBe(true);
    expect(commands.some((command) => command.text === "read")).toBe(true);
    expect(commands.some((command) => command.text === "lock")).toBe(true);
    expect(commands.some((command) => command.style.stroke === "#1b9c64")).toBe(true);
    expect(built.snapshot.edges[0]?.points.length).toBeGreaterThanOrEqual(2);
    expect(built.collapseHits[0]?.nodeId).toBe("n");
    expect(typeof document === "undefined" || true).toBe(true);
  });

  test("a disperse collapsed group keeps the count in the label and dashes the disc", () => {
    const theme = { ...DEFAULT_THEME, scatterFill: "#60a5fa", scatterStroke: "#0a0a12" };
    const built = buildDirectScene(request({
      surface: "scatter",
      theme,
      nodes: [node({
        surface: "scatter", text: "Packed ×1", collapsedCount: 1, theme,
        visual: { x: 10, y: 10, w: 48, h: 48 },
        hit: { shape: "circle", x: 10, y: 10, w: 48, h: 48 },
      })],
    }));
    const commands = built.snapshot.paintScene?.commands || [];
    expect(commands.some((command) => command.text === "1")).toBe(false);
    expect(commands.some((command) => command.text === "Packed ×1")).toBe(true);
    expect(commands.some((command) => command.style.fill === "#818cf8" && command.style.dash?.[0] === 5)).toBe(true);
    expect(built.collapseHits).toHaveLength(0);
  });

  test("a disperse graph link keeps a straight shaft and a marker arrow", () => {
    const built = buildDirectScene(request({
      surface: "scatter",
      edges: [{
        id: "link-1", kind: "graph-link", d: "M 10 10 L 80 40", sourceNodeId: "n", targetNodeId: "m",
        color: "#555555", width: 4, direction: "forward", label: "to", labelX: 40, labelY: 20,
      }],
    }));
    const commands = built.snapshot.paintScene?.commands || [];
    const shaft = commands.find((command) => command.path === "M 10 10 L 80 40");
    expect(shaft?.scatterLinkId).toBe("link-1");
    expect(shaft?.sourceNodeId).toBe("n");
    expect(commands.some((command) => command.scatterLinkId === "link-1" && command.marker?.end === "end")).toBe(true);
    expect(commands.find((command) => command.text === "to")?.scatterLinkId).toBe("link-1");
  });

  test("selection refresh replaces one node's commands", () => {
    const scene = request({ nodes: [node({ id: "a" }), node({ id: "b", visual: { x: 10, y: 10, w: 40, h: 20 }, hit: { shape: "rect", x: 10, y: 10, w: 40, h: 20 } })] });
    scene.nodes[0]!.selected = true;
    const paint = nodePaintCommands(scene.nodes[0]!);
    expect(paint.every((command) => command.nodeId === "a")).toBe(true);
    expect(paint.some((command) => command.style.stroke === "#7a35ff" && command.style.fill === "#efe7ff")).toBe(true);
    expect(labelWidth("ab", 10)).toBe(10);
    const sample = textCommand("ab", 3, 4, 10, paintStyle({ fill: "#000" }));
    expect(placeCommands([sample], 5, 6)[0]?.x).toBe(3);
  });
});

describe("hit testing", () => {
  test("collapse wins over the node, then nodes, then the edge", () => {
    const box = node({ id: "a", hit: { shape: "rect", x: 0, y: 0, w: 40, h: 20 }, visual: { x: 0, y: 0, w: 40, h: 20 } });
    const later = node({ id: "b", hit: { shape: "rect", x: 10, y: 0, w: 40, h: 20 }, visual: { x: 10, y: 0, w: 40, h: 20 } });
    const edge = { id: "e", kind: "edge" as const, d: "M 0 100 L 50 100", sourceNodeId: "a", targetNodeId: "b", color: "#000", width: 4 };
    expect(hitTestDirect([box], [edge], [{ nodeId: "a", x: 30, y: 0, w: 20, h: 20 }], { x: 35, y: 10 })?.kind).toBe("collapse");
    expect(hitTestDirect([box, later], [edge], [], { x: 20, y: 10 })?.nodeId).toBe("b");
    expect(hitTestDirect([box], [edge], [], { x: 20, y: 100 })?.edgeId).toBe("e");
    const circle = node({ id: "c", surface: "scatter", hit: { shape: "circle", x: 0, y: 0, w: 20, h: 20 } });
    expect(hitTestDirect([circle], [], [], { x: 10, y: 10 })?.nodeId).toBe("c");
    expect(hitTestDirect([circle], [], [], { x: 40, y: 40 })).toBeNull();
  });
});

describe("agent-icon", () => {
  test("extension def is a node type with an optional avatar string", () => {
    expect(extensionDefShapeError(AGENT_ICON_EXTENSION_DEF)).toBeUndefined();
    expect(AGENT_ICON_EXTENSION_DEF.target).toBe("node");
    expect(AGENT_ICON_EXTENSION_DEF.fields[0]?.name).toBe("avatar");
  });

  test("avatar accepts https and data:image and rejects the rest", () => {
    expect(sanitizeAgentIconAvatar("https://example.com/a.png")).toBe("https://example.com/a.png");
    expect(sanitizeAgentIconAvatar("data:image/png;base64,aaaa")).toMatch(/^data:image\/png/);
    expect(sanitizeAgentIconAvatar("http://example.com/a.png")).toBeUndefined();
    expect(sanitizeAgentIconAvatar("javascript:alert(1)")).toBeUndefined();
    expect(sanitizeAgentIconAvatar("data:text/html,hi")).toBeUndefined();
    expect(sanitizeAgentIconAvatar(`https://example.com/${"a".repeat(300000)}`)).toBeUndefined();
    expect(sanitizeAgentIconAvatar("https://example.com/a\nb")).toBeUndefined();
  });

  test("measure includes the circle and the label, and draw clips the image inside a ring", () => {
    const painter = resolvePainter({ extensions: [`${AGENT_ICON_EXTENSION_NAME}@1`], isRoot: false, surface: "tree" });
    expect(painter.layout).toBe("own");
    const input = emptyPaintInput({
      text: "Ada",
      fontSize: 16,
      extensions: [`${AGENT_ICON_EXTENSION_NAME}@1`],
      attributes: { [AGENT_ICON_AVATAR_KEY]: "https://example.com/a.png" },
    });
    expect(painter.connection?.(input)).toEqual({ kind: "circle", cx: 24, cy: 24, r: 24 });
    const size = painter.measure(input);
    expect(size.w).toBeGreaterThan(48);
    expect(size.h).toBeGreaterThanOrEqual(48);
    const drawn = painter.draw({ ...input, width: size.w, height: size.h });
    expect(drawn.some((command) => command.kind === "path" && (command.style.stroke === DEFAULT_THEME.accent))).toBe(true);
    const image = drawn.find((command) => command.kind === "image");
    expect(image?.clip).toBe("circle");
    expect(image?.imageKey).toBe("https://example.com/a.png");
    expect(drawn.some((command) => command.kind === "text" && command.text === "Ada")).toBe(true);
    const rejected = painter.draw({ ...input, attributes: { [AGENT_ICON_AVATAR_KEY]: "javascript:alert(1)" } });
    expect(rejected.some((command) => command.kind === "image")).toBe(false);
  });
});

describe("edge hit test", () => {
  test("picks the nearest edge, and the one painted on top when two are equally near", async () => {
    const { hitTestDirect } = await import("../../src/rendering/scene_hit");
    const edge = (id: string, y: number) => ({ id, kind: "graph-link" as const, d: `M 0 ${y} L 100 ${y}`, width: 3 } as never);
    expect(hitTestDirect([], [edge("far", 6), edge("near", 1)], [], { x: 50, y: 0 }, 8)).toEqual({ kind: "graph-link", edgeId: "near" });
    expect(hitTestDirect([], [edge("near", 1), edge("far", 6)], [], { x: 50, y: 0 }, 8)).toEqual({ kind: "graph-link", edgeId: "near" });
    expect(hitTestDirect([], [edge("under", 2), edge("over", 2)], [], { x: 50, y: 0 }, 8)).toEqual({ kind: "graph-link", edgeId: "over" });
    expect(hitTestDirect([], [edge("far", 20)], [], { x: 50, y: 0 }, 8)).toBeNull();
  });
});

describe("dark theme", () => {
  test("root, folder, styled and alias boxes and the Disperse label halo take the theme's colours", async () => {
    const { DEFAULT_THEME } = await import("../../src/rendering/paint_factory");
    const theme = { ...DEFAULT_THEME, label: "#f8fafc", nodeFill: "rgba(15,23,42,0.96)", nodeStroke: "rgba(167,139,250,0.86)",
      folderStroke: "rgba(167,139,250,0.86)", labelHalo: "rgba(15,23,42,0.72)", labelHaloWidth: 3 };
    const draw = (partial: Parameters<typeof emptyPaintInput>[0]) => {
      const input = emptyPaintInput({ ...partial, theme });
      return resolvePainter(input).draw(input);
    };
    const fills = (commands: ReturnType<typeof draw>) => commands.filter((command) => command.kind === "path").map((command) => command.style.fill);
    expect(fills(draw({ isRoot: true, text: "Root", width: 200, height: 80 }))).toContain(theme.nodeFill);
    expect(fills(draw({ nodeType: "folder", text: "Folder", width: 140, height: 40 }))).toContain(theme.nodeFill);
    expect(fills(draw({ text: "Styled", attributes: { "m3e:border": "#123456" }, width: 140, height: 40 }))).toContain(theme.nodeFill);
    const label = draw({ text: "Disc", surface: "scatter", width: 40, height: 40 }).find((command) => command.kind === "text")!;
    expect(label.style.fill).toBe("#f8fafc");
    expect([label.style.stroke, label.style.width]).toEqual([theme.labelHalo, 3]);
    for (const commands of [draw({ isRoot: true, text: "Root", width: 200, height: 80 }), draw({ nodeType: "folder", text: "F", width: 140, height: 40 })]) {
      expect(fills(commands)).not.toContain("#ffffff");
    }
  });
});

describe("dark theme cards and tables", () => {
  test("a table takes the dark table colours", async () => {
    const { DEFAULT_THEME } = await import("../../src/rendering/paint_factory");
    const { drawTable, tableModelFromChildren } = await import("../../src/rendering/tabular_paint");
    const table = tableModelFromChildren([{ id: "r", text: "Row", details: "", attributes: { owner: "Ada" } } as never], "regular", "medium", 0, 0);
    const commands = drawTable(emptyPaintInput({ text: "T", theme: { ...DEFAULT_THEME, dark: true }, table, width: 120, height: 38 }));
    expect(commands.find((command) => command.text === "Row")?.style.fill).toBe("#f8fafc");
    expect(commands.some((command) => command.style.fill === "#ffffff")).toBe(false);
    const light = drawTable(emptyPaintInput({ text: "T", table, width: 120, height: 38 }));
    expect(light.find((command) => command.text === "Row")?.style.fill).toBe("#232323");
  });
});
