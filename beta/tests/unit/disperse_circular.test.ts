import { test, expect } from "vitest";
import { circularCentres, disperseOptions } from "../../src/shared/disperse_layout";
import { layout } from "../../src/shared/layout_port";
import { migrateSurfaceViewFromMapRead } from "../../src/shared/surface_view_migration";

test("Disperse options survive map read without adding defaults to old documents", () => {
  const state = { rootId: "r", nodes: { r: {} } };
  const view = { direction: "up", space: "loose", disperse: { placement: "circular", neighbourEmphasis: true } };
  expect(migrateSurfaceViewFromMapRead(state, "scope:r", view)).toEqual(view);
  expect(migrateSurfaceViewFromMapRead(state, "scope:r", {})).toEqual({ direction: "right", space: "normal" });
  expect(disperseOptions({ placement: "cluster", neighbourEmphasis: "true" })).toEqual({ placement: "force", neighbourEmphasis: false });
});

test("Circular handles zero, one and two vertices", () => {
  const nodes = ["a","b"].map(id => ({ id, w: 100, h: 60 }));
  expect(circularCentres([], []).size).toBe(0);
  expect(Number.isFinite(circularCentres(nodes.slice(0,1), []).get("a")!.x)).toBe(true);
  const pair = [...circularCentres(nodes, []).values()];
  expect(pair[0]!.x).toBeCloseTo(pair[1]!.x);
  expect(Math.abs(pair[0]!.y - pair[1]!.y)).toBeGreaterThan(60);
});

test.each(["scatter", "force"] as const)("Circular is independent of %s and groups collapsed relation endpoints", subtype => {
  const nodeIds = ["r", "a", "hidden", "b", "c", "d"];
  const graph = { nodeIds, childrenOf: (id: string) => id === "r" ? ["a", "b", "c", "d"] : id === "a" ? ["hidden"] : [],
    graphLinks: [{ id: "link", sourceNodeId: "c", targetNodeId: "hidden" }] };
  const metrics = Object.fromEntries(nodeIds.map(id => [id, { w: 30, h: 60 }]));
  const saved = { r: { x: -1, y: -2 } };
  const { pos } = layout(graph, metrics, "Disperse", { disperse: { placement: "circular", subtype, collapsedNodeIds: ["a"] }, surfaceNodeViews: saved });
  expect(pos.hidden).toBeUndefined();
  expect(saved.r).toEqual({ x: -1, y: -2 });
  const centre = (id: string) => [pos[id]!.x + pos[id]!.w / 2, pos[id]!.y] as const;
  const distance = (a: string, b: string) => Math.hypot(centre(a)[0] - centre(b)[0], centre(a)[1] - centre(b)[1]);
  expect(distance("collapse:a", "c")).toBeCloseTo(distance("r", "collapse:a"), 2);
  expect(distance("r", "c")).toBeGreaterThan(distance("r", "collapse:a"));
});
