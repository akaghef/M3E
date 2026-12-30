import { expect, it } from "vitest";
import { analyse, compareReadings, readMap, slice } from "../../src/shared/graph_reading";
import { importGraph, newGraphMap } from "../../src/shared/graph_input";
import { rankTargets } from "../../src/shared/dag_rank";
import { overviewBand } from "../../src/rendering/diagram_paint";
import { emptyOrrerySnapshot } from "../../src/shared/orrery_observation";

const raw = {
  nodes: ["caller", "service", "dependency", "other"].map((id) => ({ id, label: id })),
  links: [
    { relation: "calls", source: "service", target: "caller", _src: "caller", _tgt: "service", confidence: "EXTRACTED" },
    { relation: "imports_from", source: "service", target: "dependency", confidence: "EXTRACTED" },
    { relation: "calls", source: "dependency", target: "other", confidence: "INFERRED" },
  ],
};
it("prefers Graphify's original endpoints and keeps hypotheses out of persisted maps and ranks", () => {
  const view = importGraph(raw, "graph.json"),
    graph = analyse(view);
  expect([...graph.dag.rank.values()]).toEqual([2, 1, 0, 0]);
  expect(graph.infer("dependency")).toMatchObject([
    { to: "caller", inferred: true, evidence: expect.stringContaining("service") },
  ]);
  expect(graph.around("caller", 1)).toEqual(new Set(["caller", "service"]));
  expect(slice(view, graph.around("caller", 2), false).edges).toHaveLength(2);
  let i = 0;
  const state = newGraphMap(view, "example", () => String(i++));
  expect(Object.keys(state.links!)).toHaveLength(2);
  expect(state.links!["5"]).toMatchObject({ sourceNodeId: "1", targetNodeId: "2", direction: "backward" });
});
it("normalises all arrow combinations without turning a Canvas group into a parent", () => {
  const nodes = [
    { id: "g", type: "group", label: "Group", x: 0, y: 0, width: 500, height: 500 },
    { id: "a", type: "text", text: "A", x: 0, y: 0, width: 50, height: 20 },
    { id: "b", type: "text", text: "B", x: 80, y: 0, width: 50, height: 20 },
  ];
  const edges = [{}, { fromEnd: "arrow" }, { fromEnd: "arrow", toEnd: "none" }, { toEnd: "none" }].map((e, i) => ({
    ...e,
    fromNode: "a",
    toNode: "b",
    id: String(i),
  }));
  const view = importGraph({ nodes, edges }, "vault.canvas");
  expect(view.nodes[1].group).toBe("Group");
  expect(view.edges.map((e) => e.direction)).toEqual(["forward", "both", "backward", "none"]);
  expect(view.edges.some((e) => e.parent)).toBe(false);
  expect(() => importGraph({ nodes: nodes.slice(0, 2), edges }, "vault.canvas")).toThrow();
});
it("separates the dependency DAG from visual collapse, camera and coordinates", () => {
  const doc = importGraph(
    {
      nodes: [
        { name: "root", module: "M" },
        { name: "mid", module: "M", dependencies: ["root"] },
        { name: "end", module: "M", dependencies: ["mid"] },
      ],
    },
    "atlas.json",
  );
  const graph = analyse(doc);
  const targets = rankTargets(
    doc.nodes.map((n, i) => ({ id: n.id, parentId: i ? "root" : undefined, w: 80 })),
    graph.dag.rank,
    new Set(["root"]),
  );
  expect(targets.get("root")).toBe(targets.get("mid"));
  expect(graph.dag.rank.get("root")).toBe(0);
  const copy = importGraph(JSON.parse(JSON.stringify(doc)), "other.json");
  copy.nodes[0].x = 10;
  expect(compareReadings(doc, copy).size).toBe(0);
  copy.nodes[2].title = "new";
  expect([...compareReadings(doc, copy)]).toEqual([["end", "変更"]]);
  expect(() => compareReadings(doc, { ...copy, origin: "another map" })).toThrow();
  expect([overviewBand(0.24), overviewBand(0.28, true), overviewBand(0.28), overviewBand(0.34, true)]).toEqual([
    true,
    true,
    false,
    false,
  ]);
});
it("uses recorded arrivals and explicit attention only", () => {
  let i = 0;
  const state = newGraphMap(importGraph(raw, "graph.json"), "work", () => String(i++));
  const snapshot = emptyOrrerySnapshot();
  const provenance = {
    sourceId: "s",
    hostId: "h",
    sourceRecordId: "mail",
    revision: "v1",
    observedAt: "2026-01-01T00:00:00Z",
  };
  snapshot.attention.push({ id: "r", actorId: "1", text: "どちらに進むか", state: "open", provenance });
  const message = { id: "m", sourceActorId: "1", targetActorId: "2", sentAt: provenance.observedAt, provenance };
  snapshot.evidence.push(message, { ...message, id: "n", arrivedAt: "2026-01-01T00:00:04Z" });
  const result = readMap("tasks", state, {}, ["1", "2"], () => true, snapshot);
  expect(result.nodes.map((n) => n.attention)).toEqual(["どちらに進むか", undefined]);
  expect(result.transfers.map((t) => t.state)).toEqual(["観測不能", "受領"]);
});

it("preserves Lean Atlas declaration names, modules, locations and unfinished proofs", () => {
  const source = {
    metadata: { projectName: "Example", leanVersion: "4.28.0" },
    nodes: [
      { id: "A.p", shortName: "p", filePath: "A.lean", lineStart: 4, kind: "definition", dependencies: [] },
      { id: "B.p", shortName: "p", filePath: "B.lean", lineStart: 9, kind: "theorem", dependencies: ["A.p"],
        hasSorry: true, meta: {summary: "未完の例"} },
    ],
    edges: [{source: "B.p", target: "A.p", kind: "theorem_type_to_definition"}],
  };
  const view = importGraph(source, "graph.json");
  expect(view.nodes.map(n => n.title)).toEqual(["A.p","B.p"]);
  expect(view.nodes[1]).toMatchObject({ group: "B.lean", source: "B.lean · L9", state: "sorry あり" });
  expect(view.nodes[1].body).toContain("未完の例");
  expect(view.nodes[0].state).toBeUndefined();
  expect(view.edges[0].type).toBe("theorem_type_to_definition");
  expect(analyse(view).dag.rank.get("B.p")).toBe(1);
  const other = importGraph({...source,metadata:{projectName:"Other"}}, "graph.json");
  expect(() => compareReadings(view,other)).toThrow();
});

it("keeps namesakes and different relationship types distinguishable in the exported diagram", async () => {
  const { diagram, relationStyle } = await import("../../src/browser/reading_output");
  const { THEMES } = await import("../../src/shared/design_tokens");
  const view = importGraph({
    nodes: ["FirstNamespace", "SecondNamespace"].map(ns => ({
      id: ns + ".sameLongDeclaration", kind: "theorem", dependencies: [],
    })),
  }, "atlas.json");
  const svg = diagram(view, THEMES.light, "rank", analyse(view));
  expect(svg).toContain(">FirstNamespace</text>");
  expect(svg).toContain(">SecondNamespace</text>");
  const edge = importGraph(raw, "graph.json").edges[0];
  const colors = ["imports_from", "contains", "inherits"].map(type =>
    relationStyle({ ...edge, type }, THEMES.light).color);
  expect(new Set(colors).size).toBe(3);
});
