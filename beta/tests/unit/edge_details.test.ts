import { describe, test, expect } from "vitest";
import { edgeDetailsTitle, resolveEdgeDetailsPreview, reifyEdge, reifiedNodeId, REIFIED_NODE_ATTRIBUTE as REF, REIFIED_EXTENSION as EXT } from "../../src/shared/edge_details";
import { builtinExtensionDef } from "../../src/shared/record_model/builtin_defs";
import { extensionValueErrors } from "../../src/shared/record_model/extensions";
import { RapidMvpModel } from "../../src/node/rapid_mvp";
import { extractScopeView } from "../../src/shared/scope_view";
import { edgeScopeRootOf } from "../../src/shared/scope_plane";
import { captureClipboard, pasteClipboard } from "../../src/shared/clipboard_subtree";
import { edgeCommands } from "../../src/rendering/direct_scene";
import { placeEdgeDetailsIndicators, edgeDetailsIndicatorBox, edgeLabelBox } from "../../src/rendering/details_indicator";
import { hitTestDirect } from "../../src/rendering/scene_hit";
import { DEFAULT_THEME, setLabelMeasurer } from "../../src/rendering/paint_factory";
import type { DirectEdge, DirectNode } from "../../src/rendering/direct_types";

function fixture(nested = false) {
  const model = new RapidMvpModel("Map");
  const root = model.state.rootId;
  const scope = nested ? model.addNode(root, "面") : root;
  if (nested) model.setScopeBoundary(scope, true);
  const a = model.addNode(scope, "始点"), b = model.addNode(scope, "終点");
  const edge = model.addLink(a, b, { label: "関係", direction: "backward", style: "dashed", sourcePort: "left", attributes: { "m3e:details": "# 詳細\n本文", "misc:keep": "yes" } });
  return { model, root, scope, a, b, edge };
}
function apply(f: ReturnType<typeof fixture>, node = "reified", folder = "folder") {
  const plan = reifyEdge(f.model.state, f.edge, { node, folder });
  Object.assign(f.model.state.nodes, plan.nodes);
  if (plan.link) f.model.state.links![f.edge] = plan.link;
  return plan;
}

describe("edge details and reification", () => {
  test("the built-in extension requires a node reference on relation edges", () => {
    const key = `${EXT}@1`, def = builtinExtensionDef(key)!;
    expect(def).toMatchObject({ target: "relationEdge", fields: [{ name: "node", type: "nodeRef", required: true }] });
    const defs = new Map([[key, def]]);
    expect(extensionValueErrors([key], {}, "relationEdge", defs)).toHaveLength(1);
    expect(extensionValueErrors([key], { [REF]: "target" }, "node", defs)).toHaveLength(1);
    expect(extensionValueErrors([key], { [REF]: "target" }, "relationEdge", defs)).toEqual([]);
  });
  test.each([["forward", "→"], ["backward", "←"], ["both", "↔"], ["none", "—"]] as const)("title direction %s", (direction, arrow) => {
    const f = fixture();
    const link = { ...f.model.state.links![f.edge]!, direction };
    expect(edgeDetailsTitle(link, f.model.state.nodes)).toBe(`始点 ${arrow} 終点（関係）`);
    expect(edgeDetailsTitle({ ...link, label: "字".repeat(41) }, f.model.state.nodes)).toBe(`始点 ${arrow} 終点`);
    expect(edgeDetailsTitle({ ...link, label: "字".repeat(40) }, f.model.state.nodes)).toContain("（");
  });
  test.each([false, true])("pure atomic plan on root/nested plane: %s", nested => {
    const f = fixture(nested), before = structuredClone(f.model.state);
    const plan = reifyEdge(f.model.state, f.edge, { node: "reified", folder: "folder" });
    expect(f.model.state).toEqual(before);
    expect(plan.nodes.folder).toMatchObject({ parentId: f.scope, nodeType: "folder", text: `${before.nodes[f.scope]!.text}のエッジ`, attributes: { "m3e:reified-edges": "1" } });
    expect(plan.nodes.folder!.edgeOutsideScope).toBe(nested ? true : undefined);
    expect(plan.nodes.reified).toMatchObject({ parentId: "folder", text: "始点 ← 終点（関係）", details: "# 詳細\n本文" });
    expect(plan.link!.attributes).toEqual({ "misc:keep": "yes", [REF]: "reified" });
    expect(plan.link).toMatchObject({ style: "dashed", sourcePort: "left", direction: "backward", label: "関係", extensions: [`${EXT}@1`] });
    apply(f);
    expect(edgeScopeRootOf(f.model.state.nodes, f.root, "folder")).toBe(f.root);
    expect(edgeScopeRootOf(f.model.state.nodes, f.root, "reified")).toBe("folder");
    expect(reifyEdge(f.model.state, f.edge, { node: "unused", folder: "unused-folder" })).toEqual({ nodeId: "reified", nodes: {} });
    f.model.state.nodes.reified!.text = "独立の名前";
    expect(resolveEdgeDetailsPreview(f.model.state.links![f.edge], f.model.state.nodes)).toEqual({ title: "独立の名前", body: "# 詳細\n本文" });
    f.model.deleteNode("reified");
    expect(reifiedNodeId(f.model.state.links![f.edge]!, f.model.state.nodes)).toBeUndefined();
    const replacement = reifyEdge(f.model.state, f.edge, { node: "again", folder: "unused-folder" });
    expect(replacement.nodes.again!.parentId).toBe("folder");
    expect(replacement.nodes["unused-folder"]).toBeUndefined();
  });
  test("a reified reference does not resolve to an alias", () => {
    const f = fixture(); apply(f);
    f.model.state.nodes.reified!.nodeType = "alias";
    expect(reifiedNodeId(f.model.state.links![f.edge]!, f.model.state.nodes)).toBeUndefined();
  });
  test("explicit parent, reuse folder, empty details, and independent deletion", () => {
    const f = fixture();
    const plan = reifyEdge(f.model.state, f.edge, { node: "r", folder: "unused" }, f.a);
    expect(plan.nodes.r!.parentId).toBe(f.a);
    expect(plan.nodes.unused).toBeUndefined();
    expect(() => reifyEdge(f.model.state, f.edge, { node: "r", folder: "f" }, "missing")).toThrow();
    apply(f);
    const second = f.model.addLink(f.b, f.a);
    const next = reifyEdge(f.model.state, second, { node: "second", folder: "unused" });
    expect(next.nodes.second!.parentId).toBe("folder");
    f.model.state.nodes.reified!.details = "  \n";
    expect(resolveEdgeDetailsPreview(f.model.state.links![f.edge], f.model.state.nodes)).toBeNull();
    f.model.removeLink(f.edge);
    expect(f.model.state.nodes.reified).toBeDefined();
  });
  test("partial view carries external name/details without adding nodes; reverse menu retains outside references", () => {
    const f = fixture(true); apply(f);
    const { state, view } = extractScopeView(f.model.state, f.scope);
    expect(state.nodes.reified).toBeUndefined();
    expect(view.externalReifiedTargets?.reified).toEqual({ text: "始点 ← 終点（関係）", details: "# 詳細\n本文" });
    const reverse = extractScopeView(f.model.state, "folder");
    expect(reverse.view.externalReifyingEdges?.reified).toEqual([{ id: f.edge, title: "始点 ← 終点（関係）" }]);
  });
  test("JA4 for clipboard and model copy: internal references follow copies, external ones are shared", () => {
    const f = fixture(true); apply(f);
    for (const root of [f.scope, f.a]) {
      // A copied scope carries the special folder; a pair-only subtree deliberately leaves it outside.
      if (root === f.a) { f.model.reparentNode(f.b, f.a); }
      const captured = captureClipboard([root], f.model.state.nodes, Object.values(f.model.state.links!));
      let seq = 0;
      const pasted = pasteClipboard(captured.snapshots, captured.links, () => `copy${++seq}`);
      expect(pasted.links[0]!.attributes?.[REF]).toBe(pasted.idMap.get("reified") ?? "reified");
      const ids = f.model.copySubtree(f.model.state, root, f.root);
      const copiedEdge = Object.values(f.model.state.links!).find(l => ids.includes(l.sourceNodeId) && ids.includes(l.targetNodeId))!;
      expect(copiedEdge.attributes?.[REF]).toBe(root === f.a ? "reified" : ids.find(id => f.model.state.nodes[id]!.text === "始点 ← 終点（関係）"));
    }
  });
});

describe("edge indicator and hits", () => {
  const edge: DirectEdge = { id: "e", kind: "graph-link", d: "M 0 0 L 300 0", sourceNodeId: "a", targetNodeId: "b", color: DEFAULT_THEME.line, width: 2, label: "Label", labelX: 150, labelY: -24, hasDetails: true, zoom: 1 };
  test.each([undefined, "Caption"])("label bounds and inclusive hits stay unchanged with caption %s", labelCaption => {
    const labeled = { ...edge, hasDetails: false, labelCaption };
    const expected = labelCaption
      ? { x: 123.5, y: -53, w: 53, h: 34 }
      : { x: 126, y: -38, w: 48, h: 19 };
    expect(edgeLabelBox(labeled)).toEqual(expected);
    const { x, y, w, h } = expected;
    for (const point of [{ x: 150, y: y + h / 2 }, { x: 150, y }, { x: 150, y: y + h }, { x, y }, { x: x + w, y: y + h }]) {
      expect(hitTestDirect([], [labeled], [], point)).toEqual({ kind: "graph-link", edgeId: "e" });
    }
    for (const point of [{ x: 150, y: y - .01 }, { x: 150, y: y + h + .01 }, { x: x - .01, y }, { x: x + w + .01, y }]) {
      expect(hitTestDirect([], [labeled], [], point)).toBeNull();
    }
    const later = { ...labeled, id: "later" };
    expect(hitTestDirect([], [labeled, later], [], { x: 150, y })).toEqual({ kind: "graph-link", edgeId: "later" });
  });
  test.each([undefined, "Caption"])("only measures labels in the current vertical range with caption %s", labelCaption => {
    let calls = 0;
    const measure = (text: string, fontSize: number) => text.length * fontSize * .5;
    setLabelMeasurer((text, fontSize) => { calls++; return measure(text, fontSize); });
    try {
      const edges = Array.from({ length: 2000 }, (_, i) => ({ ...edge, id: String(i), hasDetails: false, labelCaption, labelY: 100 + i * 100 }));
      for (const y of [70, 106]) {
        expect(hitTestDirect([], edges, [], { x: 150, y })).toBeNull();
        expect(calls).toBe(0);
      }
      expect(hitTestDirect([], edges, [], { x: 150, y: 90 })).toEqual({ kind: "graph-link", edgeId: "0" });
      expect(calls).toBe(labelCaption ? 2 : 1);
      // Disperse position frames update the existing edge's label coordinates.
      edges[0]!.labelX = 350;
      edges[0]!.labelY = -100;
      calls = 0;
      expect(hitTestDirect([], edges, [], { x: 150, y: 90 })).toBeNull();
      expect(calls).toBe(0);
      expect(hitTestDirect([], edges, [], { x: 350, y: -110 })).toEqual({ kind: "graph-link", edgeId: "0" });
      expect(calls).toBe(labelCaption ? 2 : 1);
    } finally {
      setLabelMeasurer(measure);
    }
  });
  test("label is hittable, mark clears label, uses text roles, and hides below five px", () => {
    expect(hitTestDirect([], [edge], [], { x: 150, y: -30 })).toEqual({ kind: "graph-link", edgeId: "e" });
    const overlapping = { id: "node", hit: { x: 130, y: -50, w: 40, h: 40, shape: "rect" } } as DirectNode;
    expect(hitTestDirect([overlapping], [edge], [], { x: 150, y: -30 })).toEqual({ kind: "node", nodeId: "node" });
    edge.indicator = placeEdgeDetailsIndicators([edge], []).get(edge.id);
    const commands = edgeCommands(edge, "tree", DEFAULT_THEME);
    const mark = commands.at(-1)!;
    const label = edgeLabelBox(edge)!;
    expect(mark.bounds.x + mark.bounds.width).toBeLessThan(label.x);
    expect(mark.style).toMatchObject({ fill: DEFAULT_THEME.inkSoft, stroke: DEFAULT_THEME.halo });
    expect(edgeCommands({ ...edge, zoom: 0.3 }, "tree", DEFAULT_THEME)).toHaveLength(commands.length - 1);
    const noLabel = edgeDetailsIndicatorBox({ ...edge, label: "" })!;
    expect(noLabel.x - 26).toBe(150);
    const scatterMark = edgeCommands(edge, "scatter", DEFAULT_THEME).at(-1)!;
    expect(scatterMark.scatterLinkId).toBe("e");
    expect(scatterMark.sourceNodeId).toBeUndefined();
  });
});

test("endpoint titles normalize whitespace and empty names", () => {
  const f = fixture(); f.model.state.nodes[f.a]!.text = "  A\n B  ";
  expect(edgeDetailsTitle(f.model.state.links![f.edge]!, f.model.state.nodes)).toBe("A B ← 終点（関係）");
  f.model.state.nodes[f.a]!.text = " ";
  expect(edgeDetailsTitle(f.model.state.links![f.edge]!, f.model.state.nodes)).toBe("無題 ← 終点（関係）");
});

test("direct marks share owner hits, hide at small zoom, and honor body/mark/label/shaft priority", () => {
  const node = { id: "n", visual: { x: 100, y: 100, w: 80, h: 40 }, hit: { x: 100, y: 100, w: 80, h: 40, shape: "rect" }, hasDetails: true, zoom: 1 } as DirectNode;
  const edge: DirectEdge = { id: "e", kind: "graph-link", d: "M 0 200 L 300 200", color: DEFAULT_THEME.line, width: 2, label: "Label", labelX: 150, labelY: 150, hasDetails: true, zoom: 1 };
  edge.indicator = placeEdgeDetailsIndicators([edge], []).get(edge.id);
  const box = edge.indicator!;
  const point = { x: box.x - 26, y: box.y + 4 };
  const crossing = { ...edge, id: "cross", d: `M 0 ${point.y} L 300 ${point.y}`, label: undefined, hasDetails: false };
  expect(hitTestDirect([], [edge, crossing], [], point)).toEqual({ kind: "graph-link", edgeId: "e" });
  expect(hitTestDirect([], [{ ...edge, zoom: .3 }], [], point)).toBeNull();
  const nodePoint = { x: 74, y: 104 };
  expect(hitTestDirect([node], [{ ...crossing, d: "M 0 104 L 300 104" }], [], nodePoint)).toEqual({ kind: "node", nodeId: "n" });
  expect(hitTestDirect([{ ...node, zoom: .3 }], [], [], nodePoint)).toBeNull();
  const body = { ...node, id: "body", hit: { ...node.hit, x: 60, y: 100 } };
  expect(hitTestDirect([body, node], [], [], nodePoint)).toEqual({ kind: "node", nodeId: "body" });
  expect(hitTestDirect([node], [], [{ ...node.visual, x: 60, nodeId: "collapse" }], nodePoint)).toEqual({ kind: "collapse", nodeId: "collapse" });
  expect(hitTestDirect([node], [], [], nodePoint, 8, [{ ...node.visual, x: 60, nodeId: "row" }])).toEqual({ kind: "node", nodeId: "row" });
  expect(hitTestDirect([], [edge, { ...crossing, d: "M 0 145 L 300 145" }], [], { x: 150, y: 145 })).toEqual({ kind: "graph-link", edgeId: "e" });
  expect(edgeCommands({ ...edge, hasDetails: false }, "tree", DEFAULT_THEME).every(c => !c.ownerId)).toBe(true);
  expect(edgeCommands({ ...edge, kind: "edge", hasDetails: false }, "scatter", DEFAULT_THEME).every(c => !c.ownerId)).toBe(true);
  expect(edgeCommands(edge, "tree", DEFAULT_THEME).every(c => c.ownerId)).toBe(true);
});

