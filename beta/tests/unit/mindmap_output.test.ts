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
  root, references: [parent],
  nodes: [
    { uri: nodeA, name: label, kind: "node", node_type: "text", text: label, parent_uri: parent.uri, order: 2, scope_uri: parent.uri, edge_label: '入る, "scope"' },
    { uri: nodeB, name: "", kind: "node", node_type: "text", text: "", parent_uri: parent.uri, order: 3, scope_uri: parent.uri, content_truncated: true },
  ],
  relations: [{ uri: edge, source_uri: nodeA, target_uri: nodeB, label: '見る | "版"', relation_type: "misc:examines", direction: "forward" }],
};

describe("Mindmap Format", () => {
  it("preserves values, order and resolvable references in TOON even on a continuation page", () => {
    expect(decode(formatMindmap("MF-T", page))).toEqual({
      format: "M3E.TOON.v1", root: "n0",
      refs: [{ id: "n0", uri: root.uri }, { id: "n1", uri: parent.uri }, { id: "n2", uri: nodeA }, { id: "n3", uri: nodeB }],
      anchors: [{ id: "n0", label: "Root" }, { id: "n1", label: "Parent" }],
      nodes: [{ id: "n2", type: "text", label, scope: "n1" }, { id: "n3", type: "text", label: "", scope: "n1" }],
      edges: [{ parent: "n1", child: "n2", order: 2, label: '入る, "scope"' }, { parent: "n1", child: "n3", order: 3, label: "" }],
      links: [{ uri: edge, source: "n2", target: "n3", label: '見る | "版"', type: "misc:examines", direction: "forward" }],
      truncated: ["n3"],
    });
  });

  it("renders the hierarchy, edge label and scope group with the selected syntax", () => {
    expect(formatMindmap("MF-L", page)).toBe('Parent\n├─ A, "quoted" next tab\n└─ ');
    expect(formatMindmap("MF-MM", page)).toContain('    n3[" "]');
    expect(formatMindmap("MF-ME", page)).toContain("n2 -.->|見る #124; #34;版#34;| n3");
    expect(formatMindmap("MF-MS", page)).toContain('subgraph s0["Parent"]');
  });
});
