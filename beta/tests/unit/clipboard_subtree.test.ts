import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, test } from "vitest";
import {
  captureClipboard,
  copiedNodeValues,
  COPIED_GRAPH_LINK_FIELDS,
  COPIED_TREE_NODE_FIELDS,
  OMITTED_GRAPH_LINK_FIELDS,
  OMITTED_TREE_NODE_FIELDS,
  pasteClipboard,
  type ClipboardJsonRecord,
  type ClipboardNodeSource,
  type ClipboardRelationEdge,
  type ClipboardSnapshotNode,
  type PastedSnapshotNode,
} from "../../src/shared/clipboard_subtree";

function source(partial: ClipboardNodeSource): ClipboardNodeSource {
  return partial;
}

function findPasted(roots: readonly PastedSnapshotNode[], sourceId: string): PastedSnapshotNode | undefined {
  for (const root of roots) {
    if (root.sourceId === sourceId) return root;
    const child = findPasted(root.children, sourceId);
    if (child) return child;
  }
  return undefined;
}

function fixture(): { nodes: Record<string, ClipboardNodeSource>; links: ClipboardRelationEdge[] } {
  const nodes: Record<string, ClipboardNodeSource> = {
    entity: source({ id: "entity", nodeType: "text", text: "Aさん", children: [] }),
    via: source({ id: "via", nodeType: "alias", text: "Aさん", targetNodeId: "entity", children: [] }),
    alias: source({
      id: "alias",
      nodeType: "alias",
      text: "Aさん",
      collapsed: true,
      children: ["task"],
      targetNodeId: "via",
      aliasLabel: "窓",
      access: "write",
      targetSnapshotLabel: "Aさん",
      isBroken: false,
      attributes: { role: "owner" },
    }),
    task: source({ id: "task", nodeType: "text", text: "課題", collapsed: false, children: [] }),
    left: source({ id: "left", nodeType: "text", text: "左", collapsed: true, children: ["right", "inner"] }),
    right: source({ id: "right", nodeType: "text", text: "右", collapsed: false, children: [] }),
    inner: source({
      id: "inner",
      nodeType: "alias",
      text: "Aさん",
      targetNodeId: "entity",
      aliasLabel: "内",
      access: "read",
      children: [],
    }),
    outside: source({ id: "outside", nodeType: "text", text: "外", children: [] }),
  };
  const links: ClipboardRelationEdge[] = [
    {
      id: "closed",
      sourceNodeId: "left",
      targetNodeId: "right",
      relationType: "m3e:relates",
      label: "内側",
      direction: "forward",
      style: "dashed",
      attributes: { weight: "1" },
    },
    {
      id: "leaving",
      sourceNodeId: "left",
      targetNodeId: "outside",
      relationType: "m3e:out",
      label: "外向き",
      direction: "backward",
      style: "emphasis",
      attributes: { keep: "no" },
    },
  ];
  return { nodes, links };
}

function copied() {
  const { nodes, links } = fixture();
  return captureClipboard(["alias", "left"], nodes, links, nodes);
}

describe("clipboard subtree paste", () => {
  test("an alias in range pastes as an alias of the same non-alias entity", () => {
    const captured = copied();
    const alias = captured.snapshots.find((snapshot) => snapshot.id === "alias");
    expect(alias?.nodeType).toBe("alias");
    expect(alias?.alias).toEqual({
      target: "entity",
      label: "窓",
      access: "write",
      snapshotLabel: "Aさん",
      broken: false,
    });
    expect(alias?.alias?.target).not.toBe("via");

    let n = 0;
    const plan = pasteClipboard(captured.snapshots, captured.links, () => `new-${n++}`);
    const pasted = findPasted(plan.roots, "alias");
    const pastedEntity = findPasted(plan.roots, "entity");
    expect(pasted?.nodeType).toBe("alias");
    expect(pasted?.alias?.target).toBe("entity");
    expect(pasted?.alias?.target).not.toBe("via");
    expect(pasted?.alias?.target).not.toBe(pasted?.id);
    expect(pastedEntity).toBeUndefined();
    expect(plan.idMap.get("alias")).not.toBe("entity");
  });

  test("an alias whose entity is also copied points at the pasted copy of that entity (Database_Spec 12.8 JA4)", () => {
    const { nodes } = fixture();
    nodes.bundle = source({
      id: "bundle",
      nodeType: "text",
      text: "束",
      collapsed: false,
      children: ["entity", "inner"],
    });
    const captured = captureClipboard(["bundle"], nodes, [], nodes);
    let n = 0;
    const plan = pasteClipboard(captured.snapshots, captured.links, () => `new-${n++}`);
    const inner = findPasted(plan.roots, "inner");
    const entityCopy = findPasted(plan.roots, "entity");
    expect(inner?.nodeType).toBe("alias");
    expect(entityCopy?.nodeType).not.toBe("alias");
    expect(entityCopy?.id).not.toBe("entity");
    expect(inner?.alias?.target).toBe(entityCopy?.id);
    expect(inner?.alias?.broken).toBe(false);
    expect(inner?.alias?.target).not.toBe(inner?.id);
  });

  test("a relation edge closed in the range is pasted between the new nodes with its attributes", () => {
    const captured = copied();
    let n = 0;
    const plan = pasteClipboard(captured.snapshots, captured.links, () => `new-${n++}`);
    expect(plan.links).toHaveLength(1);
    expect(plan.links[0]).toMatchObject({
      sourceNodeId: plan.idMap.get("left"),
      targetNodeId: plan.idMap.get("right"),
      relationType: "m3e:relates",
      label: "内側",
      direction: "forward",
      style: "dashed",
      attributes: { weight: "1" },
    });
    expect(plan.links[0]?.id).not.toBe("closed");
    expect(plan.links[0]?.sourceNodeId).not.toBe("left");
    expect(plan.links[0]?.targetNodeId).not.toBe("right");
  });

  test("a relation edge that leaves the range is not pasted", () => {
    const captured = copied();
    expect(captured.links.map((link) => link.id)).toEqual(["closed"]);
    let n = 0;
    const plan = pasteClipboard(
      captured.snapshots,
      [...captured.links, fixture().links[1]!],
      () => `new-${n++}`,
    );
    expect(plan.links.map((link) => link.label)).toEqual(["内側"]);
    expect(plan.links.some((link) => link.targetNodeId === "outside" || link.label === "外向き")).toBe(false);
  });

  test("collapsed survives paste and every id is new", () => {
    const captured = copied();
    const sourceIds = new Set<string>();
    const walk = (snapshot: ClipboardSnapshotNode): void => {
      sourceIds.add(snapshot.id);
      snapshot.children.forEach(walk);
    };
    captured.snapshots.forEach(walk);
    let n = 0;
    const allocated: string[] = [];
    const plan = pasteClipboard(captured.snapshots, captured.links, () => {
      const id = `new-${n++}`;
      allocated.push(id);
      return id;
    });
    expect(findPasted(plan.roots, "alias")?.collapsed).toBe(true);
    expect(findPasted(plan.roots, "task")?.collapsed).toBe(false);
    expect(findPasted(plan.roots, "left")?.collapsed).toBe(true);
    expect(findPasted(plan.roots, "right")?.collapsed).toBe(false);
    const pastedIds = [...plan.idMap.values(), ...plan.links.map((link) => link.id)];
    expect(pastedIds.length).toBe(new Set(pastedIds).size);
    for (const id of pastedIds) {
      expect(sourceIds.has(id)).toBe(false);
      expect(allocated).toContain(id);
    }
    expect(plan.idMap.size).toBe(sourceIds.size);
  });
});

const typesSource = ts.createSourceFile(
  "types.ts",
  fs.readFileSync(path.resolve(import.meta.dirname, "../../src/shared/types.ts"), "utf8"),
  ts.ScriptTarget.Latest,
  true,
);

function interfaceFields(name: string): string[] {
  const declaration = typesSource.statements.find(
    (statement) => ts.isInterfaceDeclaration(statement) && statement.name.text === name,
  );
  if (!declaration || !ts.isInterfaceDeclaration(declaration)) {
    throw new Error(`missing interface ${name}`);
  }
  return declaration.members.flatMap((member) => {
    if (!ts.isPropertySignature(member) || !member.name) return [];
    return [member.name.getText(typesSource)];
  });
}

function absent(value: object, key: string): void {
  expect(Object.prototype.hasOwnProperty.call(value, key)).toBe(false);
}

describe("clipboard values", () => {
  test("every TreeNode and GraphLink field is copied or named as not copied", () => {
    const nodeFields = interfaceFields("TreeNode");
    const linkFields = interfaceFields("GraphLink");
    const nodeListed = [...COPIED_TREE_NODE_FIELDS, ...OMITTED_TREE_NODE_FIELDS];
    const linkListed = [...COPIED_GRAPH_LINK_FIELDS, ...OMITTED_GRAPH_LINK_FIELDS];
    expect(new Set(nodeListed)).toEqual(new Set(nodeFields));
    expect(nodeListed.length).toBe(new Set(nodeListed).size);
    expect(new Set(linkListed)).toEqual(new Set(linkFields));
    expect(linkListed.length).toBe(new Set(linkListed).size);
  });

  test("node and relation-edge values survive copy and paste, including every JSON attribute shape", () => {
    const attributes: ClipboardJsonRecord = {
      role: "owner",
      width: 640,
      active: false,
      tags: ["a", "b"],
      box: { w: 1, h: null },
      empty: null,
    };
    const edgeAttributes: ClipboardJsonRecord = {
      weight: 2,
      flag: true,
      path: ["x"],
      meta: { k: "v" },
    };
    const linkAttributes: ClipboardJsonRecord = {
      weight: 3,
      on: false,
      via: ["edge"],
      box: { n: 1 },
    };
    const nodes: Record<string, ClipboardNodeSource> = {
      card: source({
        id: "card",
        nodeType: "image",
        text: "card",
        collapsed: true,
        details: "body",
        note: "note",
        attributes,
        link: "https://example.test",
        children: ["child"],
        extensions: ["m3e:nodeType:money@1"],
        certainty: 80,
        valid: { from: "2024-01-01", to: "2024-12-31" },
        edgeRelationType: "m3e:detail",
        edgeAttributes,
        edgeExtensions: ["m3e:parentEdge:polarity@1"],
        scopeId: "scope:card",
        edgeOutsideScope: true,
        edgeOrder: "a0",
        copyOf: { source: "origin", seq: 4, mode: "deep", ids: { card: "card" } },
        parentId: "root",
      } as ClipboardNodeSource),
      child: source({
        id: "child",
        nodeType: "text",
        text: "child",
        collapsed: false,
        children: [],
        extensions: ["m3e:nodeType:task@1"],
        certainty: 0,
        edgeRelationType: "m3e:child",
        edgeAttributes: { n: 1 },
        edgeExtensions: ["m3e:parentEdge:mark@1"],
        valid: { from: "2020-01-01" },
      }),
      alias: source({
        id: "alias",
        nodeType: "alias",
        text: "card",
        collapsed: false,
        children: [],
        targetNodeId: "card",
        aliasLabel: "窓",
        access: "write",
        targetSnapshotLabel: "card",
        isBroken: false,
        attributes: { width: 640 },
        extensions: ["m3e:nodeType:money@1"],
        certainty: 40,
        edgeRelationType: "m3e:alias-edge",
        edgeExtensions: ["m3e:parentEdge:alias@1"],
      }),
      outside: source({ id: "outside", text: "out", children: [] }),
    };
    const links: ClipboardRelationEdge[] = [
      {
        id: "closed",
        sourceNodeId: "card",
        targetNodeId: "child",
        relationType: "m3e:relates",
        label: "内側",
        direction: "forward",
        style: "dashed",
        color: "#123456",
        sourcePort: "left",
        targetPort: "right",
        attributes: linkAttributes,
        extensions: ["m3e:relationEdge:cites@1"],
      },
      {
        id: "leaving",
        sourceNodeId: "card",
        targetNodeId: "outside",
        relationType: "m3e:out",
        extensions: ["m3e:relationEdge:out@1"],
      },
    ];
    const captured = captureClipboard(["card", "alias"], nodes, links, nodes);
    let n = 0;
    const plan = pasteClipboard(captured.snapshots, captured.links, () => `new-${n++}`);
    const card = findPasted(plan.roots, "card");
    const child = findPasted(plan.roots, "child");
    const alias = findPasted(plan.roots, "alias");
    expect(card).toMatchObject({
      nodeType: "image",
      text: "card",
      collapsed: true,
      details: "body",
      note: "note",
      attributes,
      link: "https://example.test",
      extensions: ["m3e:nodeType:money@1"],
      certainty: 80,
      valid: { from: "2024-01-01", to: "2024-12-31" },
      edgeRelationType: "m3e:detail",
      edgeAttributes,
      edgeExtensions: ["m3e:parentEdge:polarity@1"],
    });
    expect(child).toMatchObject({
      text: "child",
      extensions: ["m3e:nodeType:task@1"],
      certainty: 0,
      edgeRelationType: "m3e:child",
      edgeAttributes: { n: 1 },
      edgeExtensions: ["m3e:parentEdge:mark@1"],
      valid: { from: "2020-01-01" },
    });
    expect(alias).toMatchObject({
      nodeType: "alias",
      attributes: { width: 640 },
      extensions: ["m3e:nodeType:money@1"],
      certainty: 40,
      edgeRelationType: "m3e:alias-edge",
      edgeExtensions: ["m3e:parentEdge:alias@1"],
      alias: { target: plan.idMap.get("card"), label: "窓", access: "write", snapshotLabel: "card", broken: false },
    });
    expect(plan.links).toHaveLength(1);
    expect(plan.links[0]).toMatchObject({
      sourceNodeId: plan.idMap.get("card"),
      targetNodeId: plan.idMap.get("child"),
      relationType: "m3e:relates",
      label: "内側",
      direction: "forward",
      style: "dashed",
      color: "#123456",
      sourcePort: "left",
      targetPort: "right",
      attributes: linkAttributes,
      extensions: ["m3e:relationEdge:cites@1"],
    });
    expect(plan.links[0]?.id).not.toBe("closed");
    expect(plan.links[0]?.sourceNodeId).not.toBe("card");
    expect(card?.id).not.toBe("card");
    absent(card!, "scopeId");
    absent(card!, "edgeOutsideScope");
    absent(card!, "edgeOrder");
    absent(card!, "copyOf");
    absent(card!, "parentId");

    const pastedAttributes = card!.attributes as ClipboardJsonRecord;
    const pastedBox = pastedAttributes.box as ClipboardJsonRecord;
    pastedBox.w = 9;
    card!.extensions!.push("extra@1");
    (card!.edgeAttributes as ClipboardJsonRecord).weight = 99;
    (plan.links[0]!.attributes as ClipboardJsonRecord).weight = 99;
    plan.links[0]!.extensions!.push("extra@1");
    expect(attributes.box).toEqual({ w: 1, h: null });
    expect(nodes.card?.extensions).toEqual(["m3e:nodeType:money@1"]);
    expect(edgeAttributes.weight).toBe(2);
    expect(linkAttributes.weight).toBe(3);
    expect(links[0]?.extensions).toEqual(["m3e:relationEdge:cites@1"]);
    expect(pastedAttributes).not.toBe(attributes);
  });

  test("an absent value stays absent and a wrong shape is dropped without dropping the node", () => {
    const nodes: Record<string, ClipboardNodeSource> = {
      plain: source({ id: "plain", nodeType: "text", text: "plain", collapsed: false, children: [] }),
    };
    const captured = captureClipboard(["plain"], nodes, [], nodes);
    const snapshot = captured.snapshots[0]!;
    for (const key of ["extensions", "certainty", "valid", "edgeRelationType", "edgeAttributes", "edgeExtensions"]) {
      absent(snapshot, key);
    }
    let n = 0;
    const pasted = pasteClipboard(captured.snapshots, [], () => `new-${n++}`).roots[0]!;
    for (const key of ["extensions", "certainty", "valid", "edgeRelationType", "edgeAttributes", "edgeExtensions"]) {
      absent(pasted, key);
    }
    expect(pasted.certainty).not.toBe(-1);
    expect(pasted.extensions).toBeUndefined();

    const dirty = copiedNodeValues({
      text: "keep",
      attributes: { width: 640, skip: undefined },
      extensions: ["ok", 1],
      certainty: "80",
      valid: [],
      edgeRelationType: 4,
      edgeAttributes: [],
      edgeExtensions: "nope",
    });
    expect(dirty.text).toBe("keep");
    expect(dirty.attributes).toEqual({ width: 640 });
    absent(dirty, "extensions");
    absent(dirty, "certainty");
    absent(dirty, "valid");
    absent(dirty, "edgeRelationType");
    absent(dirty, "edgeAttributes");
    absent(dirty, "edgeExtensions");
    expect(copiedNodeValues({ text: "keep", attributes: ["nope"] }).attributes).toEqual({});

    const legacy = pasteClipboard([{
      id: "old",
      nodeType: "text",
      text: "old",
      collapsed: false,
      details: "",
      note: "",
      attributes: { role: "owner" },
      link: "",
      children: [],
    }], [{
      id: "old-link",
      sourceNodeId: "old",
      targetNodeId: "missing",
      attributes: { weight: "1" },
    }], () => "new-old");
    expect(legacy.roots[0]?.attributes).toEqual({ role: "owner" });
    absent(legacy.roots[0]!, "extensions");
    expect(legacy.links).toEqual([]);
  });
});
