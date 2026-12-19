import { describe, expect, it } from "vitest";
import { SigmaContext, evaluateDerived, evaluateSigma, sigmaDefError, type SigmaDef } from "../../src/shared/derived_values";
import type { AppState, TreeNode } from "../../src/shared/types";

function node(id: string, parentId: string | null, children: string[], attributes: Record<string, string> = {}, more: Partial<TreeNode> = {}): TreeNode {
  return { id, parentId, children, text: id, collapsed: false, details: "", note: "", attributes, link: "", nodeType: "text", ...more } as TreeNode;
}

const EXT = "ex:nodeType:item";
const typeDef = {
  name: EXT, version: 1,
  fields: [{ name: "kind", default: "leaf" }, { name: "flow", default: "out" }],
};
const ctx = new SigmaContext([typeDef]);
const item = (id: string, parentId: string, attrs: Record<string, string>, children: string[] = []) =>
  node(id, parentId, children, attrs, { extensions: [`${EXT}@1`] });

// root ─ group(out) ─ a(10, 月) ─ a1(99: a note below an item)
//                  ├ b(20, 年)
//                  ├ c(no amount)
//                  ├ d(in, 7)            different flow
//                  ├ alias → a           never counted
//                  └ scope(folder) ─ e(1000)   beyond the plane
function state(): AppState {
  const nodes: Record<string, TreeNode> = {
    root: node("root", null, ["group", "src"]),
    group: item("group", "root", { [`${EXT}/kind`]: "group" }, ["a", "b", "c", "d", "al", "scope"]),
    a: item("a", "group", { "ex:amount": "10", "ex:freq": "月" }, ["a1"]),
    a1: item("a1", "a", { "ex:amount": "99" }),
    b: item("b", "group", { "ex:amount": "20", "ex:freq": "年" }),
    c: item("c", "group", {}),
    d: item("d", "group", { "ex:amount": "7", [`${EXT}/flow`]: "in" }),
    al: node("al", "group", [], {}, { nodeType: "alias", targetNodeId: "a" }),
    scope: node("scope", "group", ["e"], {}, { nodeType: "folder" }),
    e: item("e", "scope", { "ex:amount": "1000" }),
    src: item("src", "root", { "ex:amount": "5" }),
  };
  return {
    rootId: "root", nodes,
    links: { l1: { id: "l1", sourceNodeId: "src", targetNodeId: "a", relationType: "ex:funds" } },
  } as AppState;
}

const base = {
  over: "descendants" as const,
  where: { $extension: EXT, [`${EXT}/kind`]: "leaf", [`${EXT}/flow`]: { $this: `${EXT}/flow` } },
  field: "ex:amount",
};

describe("Σ values", () => {
  it("sums the range on the origin's plane, skips aliases, and counts missing values apart from 0", () => {
    const def: SigmaDef = { name: "ex:derived:total", fn: "sum", ...base };
    expect(evaluateSigma(state(), ctx, "group", def)).toEqual({ value: 30, n: 3, missing: 1 });
  });

  it("stops below a matched node unless nested is all", () => {
    const def: SigmaDef = { name: "ex:derived:total", fn: "sum", ...base, nested: "all" };
    expect(evaluateSigma(state(), ctx, "group", def)).toEqual({ value: 129, n: 4, missing: 1 });
  });

  it("groups by a field and omits groups without a number", () => {
    const def: SigmaDef = { name: "ex:derived:byFreq", fn: "sum", ...base, by: "ex:freq" };
    expect(evaluateSigma(state(), ctx, "group", def)).toEqual({ value: { 月: 10, 年: 20 }, n: 3, missing: 1 });
    const count: SigmaDef = { name: "ex:derived:count", fn: "count", ...base, by: "ex:freq" };
    expect(evaluateSigma(state(), ctx, "group", count)?.value).toEqual({ 月: 1, 年: 1, "": 1 });
  });

  it("reads children only one level down and supports min and max", () => {
    const min: SigmaDef = { name: "ex:derived:min", fn: "min", over: "children", field: "ex:amount" };
    const max: SigmaDef = { name: "ex:derived:max", fn: "max", over: "children", field: "ex:amount" };
    expect(evaluateSigma(state(), ctx, "group", min)?.value).toBe(7);
    expect(evaluateSigma(state(), ctx, "group", max)?.value).toBe(20);
    expect(evaluateSigma(state(), ctx, "c", max)).toEqual({ n: 0, missing: 0 });
  });

  it("follows one relation edge in either direction", () => {
    const into: SigmaDef = { name: "ex:derived:funded", fn: "sum", over: { relation: "ex:funds", direction: "in" }, field: "ex:amount" };
    expect(evaluateSigma(state(), ctx, "a", into)).toEqual({ value: 5, n: 1, missing: 0 });
    const out: SigmaDef = { name: "ex:derived:funds", fn: "sum", over: { relation: "ex:funds", direction: "out" }, field: "ex:amount" };
    expect(evaluateSigma(state(), ctx, "src", out)?.value).toBe(10);
  });

  it("takes the first number among field keys and evaluates on only when the origin meets it", () => {
    const def: SigmaDef = { name: "ex:derived:x", fn: "sum", over: "children", field: ["ex:missing", "ex:amount"], on: { [`${EXT}/kind`]: "group" } };
    expect(evaluateSigma(state(), ctx, "group", def)?.value).toBe(37);
    expect(evaluateSigma(state(), ctx, "a", def)).toBeUndefined();
  });

  it("uses type definitions, lets a node's own definition win by name, and rejects bad shapes", () => {
    const typed = new SigmaContext([{ ...typeDef, derived: [{ name: "ex:derived:total", fn: "count", ...base }] }]);
    const s = state();
    expect(evaluateDerived(s, typed, "group")["ex:derived:total"]?.value).toBe(3);
    s.nodes.group!.attributes["m3e:derivedDefs"] = JSON.stringify([{ name: "ex:derived:total", fn: "sum", ...base }]);
    expect(evaluateDerived(s, typed, "group")["ex:derived:total"]?.value).toBe(30);
    expect(sigmaDefError({ name: "total", over: "children", fn: "sum", field: "x" })).toMatch(/prefix:derived:name/);
    expect(sigmaDefError({ name: "ex:derived:t", over: "children", fn: "sum" })).toMatch(/needs field/);
  });
});
