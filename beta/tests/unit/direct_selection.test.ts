import { expect, test } from "vitest";
import { DirectSelection } from "../../src/rendering/direct_selection";
import type { DirectSceneRequest } from "../../src/rendering/direct_types";

test("only displayed lines count, including an explicit parent guide", () => {
  const request = {
    nodes: ["p", "child", "peer", "hidden", "other"].map(id => ({ id })),
    edges: [
      { sourceNodeId: "peer", targetNodeId: "p" },
      { sourceNodeId: "p", targetNodeId: "hidden", visible: false },
    ],
    guide: { parentNodeId: "p", childNodeId: "child" },
  } as DirectSceneRequest;
  const selection = new DirectSelection(request, true);
  selection.update("p", "peer", new Set());
  expect([...selection.candidates("p")].map(n => n.id).sort()).toEqual(["child", "peer"]);
  expect(request.guide?.emphasized).toBe(true);
  expect(request.nodes.filter(n => n.neighbour).map(n => n.id)).toEqual(["child", "peer"]);
  const changed = new Set<string>();
  selection.update("other", null, changed);
  expect([...changed].sort()).toEqual(["child", "peer"]);
  expect(request.nodes.some(n => n.neighbour || n.navigationTarget)).toBe(false);
  expect(request.edges.some(e => e.emphasized)).toBe(false);
  expect(request.guide?.emphasized).toBe(false);
});
