import { describe, expect, it } from "vitest";
import { computeDagRank } from "../../src/shared/dag_rank";

function link(id: string, source: string, target: string, direction: "forward" | "backward" | "none" | "both" = "forward") {
  return { id, sourceNodeId: source, targetNodeId: target, direction };
}

describe("dag rank", () => {
  it("ranks a chain, a branch that joins, and a backward edge", () => {
    const chain = computeDagRank({ nodeIds: ["a", "b", "c"], links: [link("ab", "a", "b"), link("bc", "b", "c")] });
    expect([...chain.rank]).toEqual([
      ["a", 0],
      ["b", 1],
      ["c", 2],
    ]);
    expect(chain.maxRank).toBe(2);
    expect(chain.successorCount.get("a")).toBe(2);
    expect(chain.role.get("a")).toBe("source");
    expect(chain.role.get("b")).toBe("middle");
    expect(chain.role.get("c")).toBe("sink");
    const join = computeDagRank({
      nodeIds: ["a", "b", "c", "d"],
      links: [link("ab", "a", "b"), link("ac", "a", "c"), link("bd", "b", "d"), link("cd", "c", "d")],
    });
    expect(join.rank.get("a")).toBe(0);
    expect(join.rank.get("b")).toBe(1);
    expect(join.rank.get("c")).toBe(1);
    expect(join.rank.get("d")).toBe(2);
    expect(join.successorCount.get("a")).toBe(3);
    const back = computeDagRank({ nodeIds: ["a", "b"], links: [link("ab", "a", "b", "backward")] });
    expect(back.rank.get("b")).toBe(0);
    expect(back.rank.get("a")).toBe(1);
  });

  it("ignores none, both, and an endpoint outside the set, and keeps going through a cycle", () => {
    const mixed = computeDagRank({
      nodeIds: ["a", "b", "c"],
      links: [
        link("none", "a", "b", "none"),
        link("both", "b", "c", "both"),
        link("out", "a", "z"),
        link("forward", "a", "c"),
      ],
    });
    expect(mixed.rank.get("a")).toBe(0);
    expect(mixed.rank.get("c")).toBe(1);
    expect(mixed.rank.get("b")).toBe(0);
    expect(mixed.cyclicLinkIds.size).toBe(0);
    expect(mixed.role.get("b")).toBe("source");
    const cycle = computeDagRank({
      nodeIds: ["a", "b", "c"],
      links: [link("ab", "a", "b"), link("ba", "b", "a"), link("bc", "b", "c")],
    });
    expect(cycle.rank.get("a")).toBe(cycle.rank.get("b"));
    expect(cycle.rank.get("c")).toBe((cycle.rank.get("a") ?? 0) + 1);
    expect([...cycle.cyclicLinkIds].sort()).toEqual(["ab", "ba"]);
    expect(cycle.successorCount.get("a")).toBe(1);
    expect(cycle.role.get("c")).toBe("sink");
    expect(computeDagRank({ nodeIds: [], links: [] })).toMatchObject({ maxRank: 0 });
  });
});

it("ranks 20,000 dependent declarations without recursion or a quadratic closure", () => {
  const ids = Array.from({ length: 20000 }, (_, i) => String(i));
  const { rank, successorCount } = computeDagRank({
    nodeIds: ids,
    links: ids.slice(1).map((id, i) => link(id, ids[i], id)),
  });
  expect(rank.get("19999")).toBe(19999);
  expect(successorCount.get("0")).toBe(19999);
});
