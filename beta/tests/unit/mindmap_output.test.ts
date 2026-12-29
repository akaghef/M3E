import { describe, expect, it } from "vitest";
import { formatMindmap, type MindmapPage } from "../../src/node/mindmap_output";

const { decode } = require("@toon-format/toon") as { decode: (source: string) => unknown };
const root = { uri: "m3e://maps/map", name: "Root", kind: "map" };
const parent = { uri: `${root.uri}/scopes/n_parent`, name: "Parent", kind: "scope" };
const label = 'A, "quoted"\nnext\ttab';
const nodeA = `${root.uri}/nodes/n_a`;
const nodeB = `${root.uri}/nodes/n_b`;
const edge = `${root.uri}/links/e`;
const page: MindmapPage = {
  root, references: [parent], properties: ["text", "edge_label", "relation_label", "direction"],
  nodes: [
    { uri: nodeA, name: label, kind: "node", node_type: "text", text: label, parent_uri: parent.uri, order: 2, scope_uri: parent.uri, edge_label: '入る, "scope"' },
    { uri: nodeB, name: "", kind: "node", node_type: "text", text: "", parent_uri: parent.uri, order: 3, scope_uri: parent.uri, content_truncated: true },
  ],
  relations: [{ uri: edge, source_uri: nodeA, target_uri: nodeB, label: '見る | "版"', relation_type: "misc:examines", direction: "forward" }],
};

describe("Mindmap Format", () => {
  it("preserves values, order and resolvable references in TOON even on a continuation page", () => {
    expect(decode(formatMindmap("MF-T", page))).toEqual({
      format: "M3E.TOON.v1", map: "map", root: "m",
      ids: { n1: "n_parent", n2: "n_a", n3: "n_b", r1: "e" },
      anchors: ["m", "n1"], scopes: ["n1"], tree: ["n1->n2", "n1->n3"],
      relations: ["r1:n2->n3"],
      text: { m: "Root", n1: "Parent", n2: label, n3: "" },
      edge_label: { n2: '入る, "scope"' },
      relation_label: { r1: '見る | "版"' },
      direction: { r1: "forward" },
    });
  });

  it("writes a core tree with each persistent ID once and only the requested properties", () => {
    const ids = ["n_1000000000001_core", "n_1000000000002_db", "n_1000000000003_script"];
    const nodes = ids.map((id, index) => ({
      uri: `${root.uri}/nodes/${id}`, kind: "node", node_type: "text",
      text: ["core", "DB", "script"][index]!, parent_uri: index ? `${root.uri}/nodes/${ids[0]}` : null,
      order: Math.max(0, index - 1), scope_uri: root.uri, details: "", collapsed: false,
    }));
    const tree = { root: nodes[0]!, references: [], nodes, relations: [] };
    const output = formatMindmap("MF-T", tree);
    for (const id of ids) expect(output.split(id)).toHaveLength(2);
    expect(output).toContain("tree[2]: n1->n2,n1->n3");
    const topology = {
      format: "M3E.TOON.v1", map: "map", root: "n1",
      ids: { n1: ids[0], n2: ids[1], n3: ids[2] },
      tree: ["n1->n2", "n1->n3"],
    };
    expect(decode(output)).toEqual({ ...topology, text: { n1: "core", n2: "DB", n3: "script" } });
    expect(decode(formatMindmap("MF-T", { ...tree, properties: [] }))).toEqual(topology);
    expect(decode(formatMindmap("MF-T", { ...tree, properties: ["node_type", "details"] }))).toEqual({
      ...topology, node_type: { n1: "text", n2: "text", n3: "text" }, details: { n1: "", n2: "", n3: "" },
    });
  });

  it("renders the hierarchy, edge label and scope group with the selected syntax", () => {
    expect(formatMindmap("MF-L", page)).toBe('Parent\n├─ A, "quoted" next tab\n└─ ');
    expect(formatMindmap("MF-MM", page)).toContain('    n3[" "]');
    expect(formatMindmap("MF-ME", page)).toContain("n2 -.->|見る #124; #34;版#34;| n3");
    expect(formatMindmap("MF-MS", page)).toContain('subgraph s0["Parent"]');
  });
});

it("MF-T returns edge details/attributes only when requested, and reified references unconditionally", () => {
  const relation = { ...page.relations[0]!, details: "Line one\nLine two", attributes: { "misc:key": "value" }, reified_uri: `${root.uri}/nodes/n_reified` };
  const selected = { ...page, properties: ["details", "attributes"] as const, relations: [relation, { ...relation, uri: `${root.uri}/links/empty`, details: "", attributes: {}, reified_uri: undefined }] };
  expect(decode(formatMindmap("MF-T", selected))).toMatchObject({ details: { r1: relation.details }, attributes: { r1: relation.attributes }, reified: { r1: "n_reified" } });
  const encoded = decode(formatMindmap("MF-T", selected)) as Record<string, any>;
  expect(encoded.details).not.toHaveProperty("r2"); expect(encoded.attributes).not.toHaveProperty("r2");
  const bare = decode(formatMindmap("MF-T", { ...selected, properties: [] })) as Record<string, unknown>;
  expect(bare.reified).toEqual({ r1: "n_reified" }); expect(bare).not.toHaveProperty("details"); expect(bare).not.toHaveProperty("attributes");
  expect(decode(formatMindmap("MF-T", page))).not.toHaveProperty("reified");
});
