import { describe, expect, it } from "vitest";
import type { RecordChange } from "../../src/shared/map_changes";
import { blobRefsOfChanges } from "../../src/shared/record_model/blob_refs";
import type { ExtensionDefRecord } from "../../src/shared/record_model/types";

const ref = (digit: string) => `sha256:${digit.repeat(64)}` as const;
const A = ref("a");
const B = ref("b");
const C = ref("c");
const D = ref("d");
const E = ref("e");

function def(name: string, fields: { name: string; type: string }[], version = 1): ExtensionDefRecord {
  const target = name.includes(":parentEdge:") ? "parentEdge" : name.includes(":relationEdge:") ? "relationEdge" : "node";
  return { kind: "extensionDef", name, version, target, fields, rev: 0 };
}

const image = def("m3e:nodeType:image", [
  { name: "blob", type: "blobRef" },
  { name: "width", type: "int" },
  { name: "files", type: "list<blobRef>" },
]);
const edge = def("m3e:parentEdge:shot", [{ name: "blob", type: "blobRef" }]);
const link = def("m3e:relationEdge:shot", [{ name: "blob", type: "blobRef" }]);

function attribute(op: RecordChange["op"], owner: string, id: string, attributeKey: string, value?: unknown): RecordChange {
  const change: RecordChange = { kind: "attribute", key: [owner, id, attributeKey], op };
  if (op !== "delete") change.after = { value };
  else change.before = { value };
  return change;
}

describe("blobRefsOfChanges", () => {
  it("counts a created or updated attribute, once, and skips a delete or another type", () => {
    const changes: RecordChange[] = [
      attribute("create", "node", "n", "m3e:nodeType:image/blob", A),
      attribute("update", "node", "n", "m3e:nodeType:image/blob", A),
      attribute("update", "graph-link", "l", "m3e:relationEdge:shot/blob", B),
      attribute("delete", "node", "n", "m3e:nodeType:image/blob", C),
      attribute("update", "node", "n", "m3e:nodeType:image/width", A),
      attribute("update", "node", "n", "m3e:nodeType:image/blob", `sha256:${"a".repeat(63)}`),
      attribute("update", "node", "n", "m3e:nodeType:image/blob", `sha256:${"F".repeat(64)}`),
    ];
    expect(blobRefsOfChanges(changes, [image, link])).toEqual([A, B]);
  });

  it("reads a list and parent-edge attributes, in order, without asking whether the extension is attached", () => {
    const changes: RecordChange[] = [
      attribute("create", "node", "n", "m3e:nodeType:image/files", [C, A, "nope", B]),
      attribute("update", "node", "n", "m3e:nodeType:image/blob", B),
      {
        kind: "node",
        key: ["child"],
        op: "update",
        after: {
          edgeAttributes: {
            "m3e:parentEdge:shot/blob": D,
            "m3e:parentEdge:shot/title": A,
            "m3e:nodeType:image/files": [E, D],
          },
        },
      },
      { kind: "node", key: ["gone"], op: "delete", before: { edgeAttributes: { "m3e:parentEdge:shot/blob": ref("f") } } },
    ];
    expect(blobRefsOfChanges(changes, [image, edge])).toEqual([C, A, B, D, E]);
  });

  it("counts a reference from a definition the same changes add, whichever version declares the field", () => {
    const added = def("m3e:nodeType:fresh", [{ name: "blob", type: "blobRef" }]);
    const stringVersion = def("m3e:nodeType:image", [{ name: "blob", type: "string" }], 1);
    const scalarVersion = def("m3e:nodeType:image", [{ name: "blob", type: "blobRef" }], 3);
    const listVersion = def("m3e:nodeType:image", [{ name: "blob", type: "list<blobRef>" }], 2);
    const changes: RecordChange[] = [
      attribute("create", "node", "n", "m3e:nodeType:fresh/blob", A),
      attribute("create", "node", "n", "m3e:nodeType:image/blob", [B, C]),
      attribute("create", "node", "n", "m3e:nodeType:image/blob", D),
      { kind: "map-field", key: ["extensionDefs"], op: "create", after: { value: [added, listVersion] } },
    ];
    // The definition change is last. A scalar version already known and the list version in
    // these changes both apply, so the array and the later string are both references.
    expect(blobRefsOfChanges(changes, [scalarVersion])).toEqual([A, B, C, D]);
    expect(blobRefsOfChanges(changes, [stringVersion])).toEqual([A, B, C]);
    expect(blobRefsOfChanges(changes, [])).toEqual([A, B, C]);
    expect(blobRefsOfChanges([
      attribute("update", "node", "n", "m3e:nodeType:image/blob", [A]),
    ], [stringVersion])).toEqual([]);
    expect(blobRefsOfChanges([
      attribute("update", "node", "n", "m3e:nodeType:image/blob", [A]),
    ], [scalarVersion])).toEqual([]);
    expect(blobRefsOfChanges([
      { kind: "map-field", key: ["extensionDefs"], op: "delete", before: { value: [added] } },
      attribute("create", "node", "n", "m3e:nodeType:fresh/blob", A),
    ], [])).toEqual([]);
  });

  it("reads attributes that a Command carries inside the body of a node or a relation edge", () => {
    const changes: RecordChange[] = [
      { kind: "node", key: ["n"], op: "create", after: { attributes: { "m3e:nodeType:image/blob": A, plain: C } } },
      { kind: "node", key: ["n"], op: "update", after: { attributes: { "m3e:nodeType:image/files": [D] } } },
      { kind: "graph-link", key: ["l"], op: "create", after: { attributes: { "m3e:relationEdge:shot/blob": B } } },
      { kind: "node", key: ["gone"], op: "delete", before: { attributes: { "m3e:nodeType:image/blob": E } } },
      { kind: "node", key: ["empty"], op: "create", after: { attributes: {} } },
    ];
    expect(blobRefsOfChanges(changes, [image, link])).toEqual([A, D, B]);
  });
});
