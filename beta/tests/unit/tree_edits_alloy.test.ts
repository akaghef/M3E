import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { JSDOM } from "jsdom";
import { afterAll, afterEach, beforeAll, expect, test } from "vitest";
import { alloyJar } from "../../../scripts/ops/pstack-alloy.mjs";
import { pushCommands } from "../../src/node/sync/push";
import type { AppState, TreeNode } from "../../src/shared/types";
import { diffState } from "../../src/shared/map_changes";
import { toSnapshot } from "../../src/shared/record_model/to_snapshot";
import { createTestStore, dropTestStores } from "./neo4j_test_store";
import { clone, command, node } from "./record_store_helpers";

const models = resolve("../.kiro/specs/rapid-persistence-redesign");
const dir = mkdtempSync(join(tmpdir(), "m3e-alloy-"));
const checks = ["TreePreserved", "LastValidMoveWins", "TextProtected"];
const scenarios = [
  "directCycle", "indirectCycle", "lastMove", "parallelMoves", "editConflict", "moveAndEdit",
  "deleteThenInsert", "insertThenDelete", "moveThenDelete", "editThenDelete", "twoDeletes",
  "twoInserts", "insertAndMove", "insertAndEdit", "deleteThenMove", "deleteThenEdit",
  "editThenMove", "moveThenInsert", "editThenInsert", "sharedParent",
];
type Receipt = { type: string; overall: number; solution?: unknown[] };
let results: Record<string, Receipt>;

function explore(model: string): Record<string, Receipt> {
  const output = join(dir, model);
  execFileSync("java", ["-jar", alloyJar(), "exec", "-q", "-c", "*", "-t", "xml", "-o", output, join(models, model + ".als")]);
  return JSON.parse(readFileSync(join(output, "receipt.json"), "utf8")).commands;
}

test("Alloy: the gallery covers 14 molecules, 7 atoms and their inverse expansions", () => {
  const catalogue = explore("operation_molecules");
  expect(catalogue.galleryExamples.solution).toHaveLength(1);
  for (const check of ["TotalInverses", "ReverseExpansion"]) {
    expect(catalogue[check].type).toBe("check");
    expect(catalogue[check].solution ?? [], check).toHaveLength(0);
  }
  const xml = readFileSync(join(dir, "operation_molecules", "galleryExamples-solution-0.xml"), "utf8");
  const doc = new JSDOM(xml, { contentType: "text/xml" }).window.document;
  function members(name: string) {
    const parent = doc.querySelector('sig[label="this/' + name + '"]')!.getAttribute("ID");
    return Array.from(doc.querySelectorAll('sig[parentID="' + parent + '"]'), sig => sig.getAttribute("label")!.split("/").pop()).sort();
  }
  expect(members("Molecule")).toEqual(["SetField", "Create", "Delete", "Reorder", "Reparent", "Group",
    "Dissolve", "Split", "Join", "Scopen", "Unscopen", "Link", "Unlink", "Relink"].sort());
  expect(members("Atom")).toEqual(["Write", "AddNode", "DropLeaf", "OpenScope", "CloseScope", "AddLink", "DropLink"].sort());
});

test("Alloy: before/after, atomic steps, write footprint and restoration in the gallery", () => {
  const examples = explore("molecule_examples");
  expect(examples.allExamples.solution).toHaveLength(1);
  expect(examples.GalleryTransitions.type).toBe("check");
  expect(examples.GalleryTransitions.solution ?? []).toHaveLength(0);
});

beforeAll(() => {
  results = explore("tree_edits");
  expect(Object.keys(results).sort()).toEqual([...checks, ...scenarios].sort());
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));
afterEach(dropTestStores);

test.each(checks)("Alloy checks %s through five nodes", name => {
  expect(results[name]).toMatchObject({ type: "check", overall: 5 });
  if (results[name].solution?.length) {
    throw new Error("Alloy counterexample: " + JSON.stringify(witness(name)));
  }
});

type Edit = { op: string; target: string; dest?: string };
type Tree = Record<string, { parentId: string | null; text: string }>;

function witness(name: string) {
  const xml = readFileSync(join(dir, "tree_edits", name + "-solution-0.xml"), "utf8");
  const doc = new JSDOM(xml, { contentType: "text/xml" }).window.document;
  // Alloy atom names contain "$", which the snapshot importer remaps to generated IDs.
  const id = (label: string) => label.replace(/^(Root|Node)\$/, "$1_");
  function tuples(field: string, owner: string) {
    return Array.from(doc.querySelectorAll('field[label="' + field + '"] tuple'),
      tuple => Array.from(tuple.children, atom => id(atom.getAttribute("label")!)))
      .filter(([id]) => id === owner + "$0").map(row => row.slice(1));
  }
  function tree(state: string): Tree {
    const parent = Object.fromEntries(tuples("parent", state));
    const text = Object.fromEntries(tuples("text", state));
    return Object.fromEntries(tuples("live", state).map(([id]) =>
      [id, { parentId: parent[id] ?? null, text: text[id] ?? id }]));
  }
  function edit(actor: string): Edit {
    return {
      op: tuples("op", actor)[0][0].replace(/^operation_molecules\//, "").split("$")[0],
      target: tuples("target", actor)[0][0],
      dest: tuples("dest", actor)[0]?.[0],
    };
  }
  return { base: tree("Base"), mid: tree("Mid"), end: tree("End"), human: edit("Human"), ai: edit("AI") };
}

function initialState(tree: Tree) {
  const nodes = Object.fromEntries(Object.entries(tree).map(([id, { parentId, text }]) =>
    [id, node(id, parentId, Object.keys(tree).filter(k => tree[k].parentId === id), { text })]));
  return { rootId: "Root_0", nodes };
}

// Build both Commands from the same pre-edit read. Never use Alloy's Mid or End as input.
function makeCommand(base: AppState, { op, target, dest }: Edit, actor: "Human" | "AI") {
  const next = clone(base);
  const nodes = next.nodes;
  if (op === "Reparent" || op === "Delete") {
    const old = nodes[nodes[target].parentId!];
    old.children = old.children.filter((id: string) => id !== target);
  }
  switch (op) {
    case "Reparent": nodes[target].parentId = dest!; break;
    case "Create": nodes[target] = node(target, dest!, [], { text: target }) as unknown as TreeNode; break;
    case "Delete": delete nodes[target]; break;
    case "SetField": nodes[target].text = actor + "$0"; break;
    default: throw new Error("Unknown edit: " + op);
  }
  if (dest) nodes[dest].children.push(target);
  const cmd = command(diffState(base, next), "edit");
  cmd.actor = { kind: actor === "AI" ? "ai-agent" : "human", id: actor };
  return cmd;
}

function inspect(state: AppState): Tree {
  return Object.fromEntries(Object.keys(state.nodes).map(id => {
    const { parentId, text } = state.nodes[id];
    return [id, { parentId, text }];
  }));
}

test.each(scenarios)("Alloy → push → Neo4j: %s", async name => {
  expect(results[name].type).toBe("run");
  expect(results[name].solution, name + ": no witness").toHaveLength(1);
  const w = witness(name);
  const handle = await createTestStore(toSnapshot("alloy", [{ id: "m", state: initialState(w.base) }]));
  const store = handle.store;
  const base = store.getMapRow("m").state;
  expect(inspect(base)).toEqual(w.base);
  const baseSeq = store.seq();
  const human = makeCommand(base, w.human, "Human");
  const ai = makeCommand(base, w.ai, "AI");
  async function push(cmd: typeof human) {
    await store.reconcileIds(cmd.changes.flatMap(change => change.key));
    const response = pushCommands(store, "", [{
      commandId: cmd.commandId, command: cmd, mapId: "m", baseSeq,
    }], cmd.actor.id, true).results[0];
    await store.durable();
    return response;
  }
  expect(await push(human)).toMatchObject({ status: "committed", seq: baseSeq + 1 });
  expect(inspect(store.getMapRow("m").state)).toEqual(w.mid);
  const last = await push(ai);
  if (process.env.M3E_ALLOY_TRACE) {
    const label = (e: Edit) => [e.op, e.target, e.dest].filter(Boolean).join(" ");
    console.log(name, label(w.human), "→", label(w.ai), "→", last.code ?? last.status, last.message ?? "");
  }
  const rejected = isDeepStrictEqual(w.mid, w.end);
  const seq = baseSeq + (rejected ? 1 : 2);
  if (rejected) {
    expect(["rejected", "conflict"], JSON.stringify({ w, last })).toContain(last.status);
    if (name.endsWith("Cycle")) expect(last.code).toBe("INVALID_STATE");
    if (name === "editConflict") expect(last.code).toBe("CONFLICT");
  } else {
    expect(last, JSON.stringify(w)).toMatchObject({ status: "committed", seq });
  }
  expect(store.seq()).toBe(seq);
  expect(inspect(store.getMapRow("m").state)).toEqual(w.end);
  if (name === "sharedParent") {
    const parent = w.ai.dest!;
    expect(store.getMapRow("m").state.nodes[parent].children).toEqual([w.human.target, w.ai.target]);
    const written = await store.readCommittedCommand("m", ai.commandId);
    const key = written?.changes.find(change => change.kind === "edge")?.after?.ord;
    expect(key).toBe(store.getMapRow("m").state.nodes[w.ai.target].edgeOrder);
    expect(key).not.toBe(ai.changes.find(change => change.kind === "edge")?.after?.ord);
  }
  const reopened = await handle.reopen();
  if (name === "sharedParent") {
    const retry = pushCommands(reopened, "", [{ commandId: ai.commandId, command: ai, mapId: "m", baseSeq }], ai.actor.id, true);
    expect(retry.results[0]).toMatchObject({ status: "duplicate", seq });
  }
  expect(reopened.seq()).toBe(seq);
  expect(inspect(reopened.getMapRow("m").state)).toEqual(w.end);
});
