import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { importGraph } from "../shared/graph_input";
import { analyse, slice } from "../shared/graph_reading";

const [, , file, focus] = process.argv;
if (!file) throw new Error("graph_reading_cli <graph.json | file.canvas | reading.json> [node]");
const input = importGraph(JSON.parse(readFileSync(file, "utf8")), basename(file));
const graph = analyse(input);
if (focus && !graph.nodes.has(focus)) throw new Error("Unknown node");
const view = focus ? slice(input, graph.around(focus, 1)) : input;
process.stdout.write(
  JSON.stringify({
    ...view,
    rank: Object.fromEntries(view.nodes.map((n) => [n.id, graph.dag.rank.get(n.id)])),
    cycles: view.edges.filter((e) => graph.dag.cyclicLinkIds.has(e.id)).map((e) => e.id),
    ...(focus ? { derived: graph.infer(focus), successors: graph.dag.successorCount.get(focus) } : {}),
  }) + "\n",
);
