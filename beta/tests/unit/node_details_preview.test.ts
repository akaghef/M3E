import { describe, expect, test } from "vitest";
import { resolveNodeDetailsPreview } from "../../src/shared/node_details_preview";

describe("details preview projection", () => {
  test.each([undefined, "", " \t\r\n", "　"])("ignores empty details: %s", (details) => {
    expect(resolveNodeDetailsPreview({ text: "Name", details }, {})).toBeNull();
  });

  test("preserves Markdown and newlines without a markdown attribute", () => {
    const node = { text: "Mixed Case 名前", details: "  # Heading\r\nline\n\nparagraph\n" };
    expect(resolveNodeDetailsPreview(node, {})).toEqual({ title: node.text, body: node.details });
    expect(resolveNodeDetailsPreview(undefined, {})).toBeNull();
  });

  test.each(["file", "directory"])("excludes generated local-fs %s details and alias projections by source metadata", (kind) => {
    const entity = Object.freeze({ text: "Entry", details: "Arbitrary generated metadata", attributes: {
      "m3e:source-kind": "local-fs", "local-fs:kind": kind,
    } });
    const before = structuredClone(entity);
    expect(resolveNodeDetailsPreview(entity, {})).toBeNull();
    expect(resolveNodeDetailsPreview({ text: "Alias", nodeType: "alias", targetNodeId: "entry" }, { entry: entity })).toBeNull();
    expect(entity).toEqual(before);
    // Identical text remains authored content without the local-fs source marker.
    expect(resolveNodeDetailsPreview({ ...entity, attributes: {} }, {})).toEqual({ title: entity.text, body: entity.details });
  });

  test("reads only a loaded non-broken alias target; does not mutate or follow alias chains", () => {
    const target = Object.freeze({ text: "Entity", details: "**Canonical details**" });
    const alias = Object.freeze({ text: "Alias", details: "Stale copy", nodeType: "alias", targetNodeId: "target" });
    expect(resolveNodeDetailsPreview(alias, { target })).toEqual({ title: "Entity", body: target.details });
    expect(resolveNodeDetailsPreview(alias, {})).toBeNull();
    expect(resolveNodeDetailsPreview({ ...alias, isBroken: true }, { target })).toBeNull();
    expect(resolveNodeDetailsPreview(alias, { target: { ...target, details: " " } })).toBeNull();
    expect(resolveNodeDetailsPreview(alias, { target: alias })).toBeNull();
  });
});
