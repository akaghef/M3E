import { expect, test } from "vitest";
import { layout, type GraphLinkLike } from "../../src/shared/layout_port";

test("Radial spreads branches around the root and responds to a relation spring", () => {
  const children: Record<string, string[]> = { root: ["a", "b", "c", "d"], a: ["a1", "a2"] };
  const ids = ["root", "a", "b", "c", "d", "a1", "a2"];
  const metrics = Object.fromEntries(ids.map(id => [id, { w: 80, h: 36 }]));
  const graph = { nodeIds: ids, childrenOf: (id: string) => children[id] || [], graphLinks: [] as GraphLinkLike[] };
  const before = layout(graph, metrics, "radial");
  const nodes = before.order.map(id => before.pos[id]);
  for (const [i, n] of nodes.entries()) {
    for (const m of nodes.slice(i + 1)) {
      expect(Math.abs(n.x - m.x) >= 80 || Math.abs(n.y - m.y) >= 36).toBe(true);
    }
  }
  const root = before.pos.root;
  const quadrants = children.root.map(id => [Math.sign(before.pos[id].x - root.x), Math.sign(before.pos[id].y - root.y)].join(","));
  expect(new Set(quadrants).size).toBe(4);
  expect(before.groups ?? []).toHaveLength(0);
  const withLink = layout({ ...graph, graphLinks: [{ id: "bc", sourceNodeId: "b", targetNodeId: "d" } as GraphLinkLike] }, metrics, "Radial");
  const distance = (r: typeof before) => Math.hypot(r.pos.b.x - r.pos.d.x, r.pos.b.y - r.pos.d.y);
  expect(distance(withLink)).toBeLessThan(distance(before));
});
