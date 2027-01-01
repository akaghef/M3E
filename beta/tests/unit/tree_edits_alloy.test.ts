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
import { communicationTests } from "./communication_alloy";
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

// Selection and Undo are separate dimensions of the same Command. Read
// concrete states and actions from Alloy. Expected states are never inputs.
function example(model: string, scenario: string) {
  const xml = readFileSync(join(dir, model, scenario + "-solution-0.xml"), "utf8");
  const doc = new JSDOM(xml, { contentType: "text/xml" }).window.document;
  return (field: string) => Array.from(doc.querySelectorAll('field[label="' + field + '"] tuple'),
    tuple => Array.from(tuple.children, atom => atom.getAttribute("label")!.replace(/^.*\//, "").replace(/\$0$/, "")));
}

function properties(model: string, checks: string[], examples: string[], negativeControls: string[] = []) {
  const receipt = explore(model);
  expect(Object.keys(receipt).sort()).toEqual([...checks, ...examples, ...negativeControls].sort());
  // A weak rule must actually break. Keep these controls separate from the
  // guarantees, so a missing counterexample or a vacuous run fails the test.
  for (const name of negativeControls) {
    expect(receipt[name].type).toBe("check");
    expect(receipt[name].solution, name + ": expected a counterexample").toHaveLength(1);
  }
  for (const check of checks) {
    expect(receipt[check].type).toBe("check");
    expect(receipt[check].solution ?? [], check).toHaveLength(0);
  }
  for (const name of examples) {
    expect(receipt[name].type).toBe("run");
    expect(receipt[name].solution, name).toHaveLength(1);
  }
}

communicationTests(models, properties, example);

test("Alloy: lost receipts, ABA, independent prefixes and conditional convergence", () => {
  properties("multi_device", ["SafeReceipt", "SafeEcho", "SingleCommit", "Prefix", "CatchUp"],
    ["legacyWrite", "legacyNoOp", "retryAfterChange", "threeWriters", "disconnected", "safelyRefused", "safeNoOp", "restored"],
    ["LegacyReceipt", "LegacyEcho"]);
});

test("Alloy: a fixed set of devices with partial, stale and ambiguous observations", () => {
  properties("device_observation", ["SoundCoverage", "NoSubstitution"],
    ["missingPeer", "rotatedKey", "partialScope", "staleAndDenied", "sameNames"],
    ["VisibleIsEnough", "SameNameIsEnough"]);
});

test("Alloy: remote replacement across a partition and a restart", () => {
  properties("remote_fence", ["NoOldWriter", "Misrouted", "RetiredCannotReturn"],
    ["splitBrain", "restartAfterFence", "retireThenPromote"], ["MatchingTuple", "OneStop"]);
});

test("Alloy: closing a shared request and sending its reply are distinct effects", () => {
  properties("shared_action", ["ReservedEffect", "Finality"],
    ["twoReplies", "laggingDisplay", "lateSnapshot"], ["LedgerAlone"]);
});

test("Alloy: batches, delivery failures, revocation and remote replacement", () => {
  properties("batch_transport", ["SafeTransport"],
    ["partialBatch", "dependentReleased", "lostRevokedAndSwitched", "duplicateReply", "reordered",
      "lostAcrossSwitch", "otherDeviceProgress", "recoveredProof"],
    ["BatchAck", "WithoutDedup", "OldPacket", "OldPermission"]);
});

test("Alloy: distinct workspaces, missing and out-of-order viewer notices", () => {
  properties("workspace_view", ["ViewSafety"], ["missingNotice", "reverseNotices", "isolatedRefusal"],
    ["GlobalCache", "PullMeansDrawn", "OldNotice"]);
});

test("Alloy: membership, current grant and atomic publication of a scoped change", () => {
  properties("membership_sync", ["FrozenCohort", "OwnReport", "NoFalseCredit", "RevocationHolds",
    "LocalNotRemote", "AtomicPublish", "NoFalseProgress", "IdempotentFragment", "ReaderNotTarget", "CurrentProjection"],
    ["bothScopes", "rejoinSame", "sameNameReplacement", "revokedReconnect", "fragmentThenWhole",
      "staleReport", "readerJoined", "restrictedScope"],
    ["StaleBinding", "StalePermission", "PartialPublication", "CrossVersion"]);
});

test("Alloy: each gallery Command keeps its result on redelivery and Undo respects peer writes", () => {
  const examples = Object.keys(gallery).map(k => "reach" + (k === "set" ? "SetField" : k[0].toUpperCase() + k.slice(1)));
  properties("operation_sync", ["SafeReceipt", "SafeUndo", "WholeCommandConflict", "GroupedAtomicity"],
    [...examples, "validUndo", "competingMove", "undoAfterMove", "redeliverAfterDelete", "peerNoOp", "abaRefusesUndo"],
    ["NaiveReplay", "BlindUndo"]);
}, 90000);

test("Alloy: retained evidence, partial media recovery and crash boundaries", () => {
  properties("history_recovery", ["SafeCommand", "SafeCoverage"],
    ["keptAfterReclone", "reissuedUnknown", "crashBeforeDurable", "crashAfterDurable", "crashAfterCleanup",
      "earlyCleanup", "coveredUnion", "missingFragment", "gappedFragment", "maxSeqClaim", "unprovenHead", "missingAdmin"],
    ["AbsenceIsNotUnprocessed", "CleanupBeforeEvidence", "MaxSeqIsCoverage"]);
}, 90000);

const selections = ["nestedSelection", "twoRoots", "mixedParents", "wouldCycle", "selectAllFields", "multiScope"];
const undos = ["undoBoth", "undoOtherField", "undoPartialConflict", "undoABA", "undoNoEvidence",
  "undoSameValue", "undoPartialNoOp", "undoDeletion", "undoInvalidTree"];
beforeAll(() => {
  properties("selection", ["CoverExactlyOnce", "OneCommand", "StableBlock"], selections);
  properties("undo", ["ActualEffect", "AllOrNothing", "DisjointEditsSurvive"], undos);
});

test.each(selections)("selection in reverse click order: %s", async name => {
  const { structuralRoots, groupParent, canMoveSelection } = await import("../../src/browser/viewer_delta_selection");
  const read = example("selection", name);
  const parent = Object.fromEntries(read("parent"));
  const order = [read("First")[0][1], ...read("Next").map(t => t[2])];
  const nodes = Object.fromEntries(order.map(id => [id, { parentId: parent[id] ?? null,
      children: order.filter(x => parent[x] === id) }]));
  const picked = read("picked").map(t => t[1]).reverse();
  const kind = read("op")[0][1];
  const roots = structuralRoots(nodes, picked);
  const accepted = new Set(read("accepted").map(t => t[1]));
  if (kind === "SetField") {
    expect(accepted).toEqual(new Set(picked));
  } else if (kind === "Scopen") {
    expect(accepted.size).toBe(0);
  } else {
    expect(roots).toEqual(order.filter(x => read("roots").some(t => t[1] === x)));
    const valid = kind === "Group" ? !!groupParent(nodes, roots) : canMoveSelection(nodes, roots, read("dest")[0][1]);
    expect(valid ? roots : []).toEqual(order.filter(x => accepted.has(x)));
  }
});

function fixtureState() {
  return { rootId: "R", nodes: {
    R: node("R", null, ["A", "B", "C", "D"]), A: node("A", "R", [], { text: "Original", link: "Original" }),
    B: node("B", "R", [], { text: "Original" }), C: node("C", "R"), D: node("D", "R"),
  }, links: {} } as unknown as AppState;
}

async function openExample(state = fixtureState()) {
  const handle = await createTestStore(toSnapshot("undo", [{ id: "m", state }]));
  const read = () => handle.store.getMapRow("m").state;
  async function push(cmd: ReturnType<typeof command>, issuer = "human") {
    const store = handle.store;
    const item = { commandId: cmd.commandId, command: cmd, mapId: "m", baseSeq: store.seq() };
    const result = pushCommands(store, "", [item], issuer, true).results[0];
    await store.durable();
    return result;
  }
  function edit(change: (s: AppState) => void) {
    const before = read(), next = clone(before);
    change(next);
    return command(diffState(before, next), "edit");
  }
  const undo = (target: string) => ({ ...command([], "undo"), undoOf: target });
  return { handle, read, push, edit, undo };
}

test.each(undos)("Undo of a selection: %s", async name => {
  const f = example("undo", name);
  const { handle, read, push, edit, undo } = await openExample();
  const initial = read();
  const proposals = f("proposal");
  const apply = (actor: string) => edit(({ nodes }) => {
    if (name === "undoInvalidTree") {
      if (actor === "Human") {
        nodes.R.children = ["C", "D"];
        nodes.C.children = ["A", "B"];
        nodes.A.parentId = nodes.B.parentId = "C";
      }
      return;
    }
    for (const [, field, value] of proposals.filter(t => t[0] === actor)) {
      const id = field === "Second" ? "B" : "A";
      if (value === "Absent") {
        nodes.R.children = nodes.R.children.filter(x => x !== id);
        delete nodes[id];
      } else if (field === "Detail") nodes.A.link = value;
      else nodes[id].text = value;
    }
  });
  const human = apply("Human");
  if (name === "undoPartialNoOp") {
    human.changes.push({ kind: "node", key: ["A"], op: "update", before: { text: "older" }, after: { text: "Original" } });
  }
  expect(await push(human)).toMatchObject({ status: "committed" });
  for (const actor of ["AI","Again"]) {
    if (!proposals.some(t => t[0] === actor)) continue;
    const cmd = apply(actor);
    if (name === "undoSameValue") cmd.changes = [human.changes.find(c => c.key[0] === "A")!];
    expect((await push(cmd, "other")).status).toBe(name === "undoSameValue" ? "no-op" : "committed");
  }
  if (name === "undoInvalidTree") {
    // Another child now occupies the original position. An inverse MUST NOT
    // be rekeyed as if this were an ordinary concurrent insertion.
    const create = edit(({ nodes }) => {
      nodes.X = node("X", "R") as unknown as TreeNode;
      nodes.R.children.unshift("X");
    });
    create.changes.find(c => c.kind === "edge")!.after!.ord = initial.nodes.A.edgeOrder;
    expect(await push(create, "other")).toMatchObject({ status: "committed" });
  }
  if (f("lost").length) await handle.reopen();
  const before = read(), seq = handle.store.seq(), request = undo(human.commandId);
  const result = await push(request);
  const expected = Object.fromEntries(f("result").map(([, k,v]) => [k,v]));
  const shouldUndo = expected.Second === "Original";
  if (shouldUndo) {
    expect(result).toMatchObject({ status: "committed", seq: seq + 1 });
    expect(read().nodes.A.text).toBe(expected.First);
    expect(read().nodes.B.text).toBe(expected.Second);
    expect(read().nodes.A.link).toBe(expected.Detail);
    expect(read().nodes.R.children).toEqual(initial.nodes.R.children);
  } else {
    expect(["rejected","conflict"]).toContain(result.status);
    expect(read()).toEqual(before);
    expect(handle.store.seq()).toBe(seq);
  }
  const saved = read();
  await handle.reopen();
  expect(read()).toEqual(saved);
  expect((await push(request)).status).toBe(shouldUndo ? "duplicate" : result.status);
  expect(handle.store.seq()).toBe(seq + Number(shouldUndo));
});

function move(s: AppState, ids: string[], dest: string) {
  for (const id of ids) {
    const old = s.nodes[s.nodes[id].parentId!];
    old.children = old.children.filter(child => child !== id);
    s.nodes[id].parentId = dest;
    s.nodes[dest].children.push(id);
  }
}
function add(s: AppState, id: string, parent: string) {
  s.nodes[id] = node(id, parent) as unknown as TreeNode;
  s.nodes[parent].children.push(id);
}
function remove(s: AppState, ids: string[]) {
  for (const id of ids) {
    const parent = s.nodes[s.nodes[id].parentId!];
    parent.children = parent.children.filter(child => child !== id);
    delete s.nodes[id];
  }
}
function group(s: AppState) {
  add(s, "G", "R");
  move(s, ["A", "B"], "G");
  s.nodes.R.children = ["G", "C", "D"];
}
function split(s: AppState) {
  s.nodes.A.text = "A";
  for (const id of ["W", "X", "Y", "Z"]) { add(s, id, "A"); s.nodes[id].text = id; }
}
function link(s: AppState) {
  s.links ??= {};
  for (const id of ["A", "B"]) s.links["l"+id] = { id: "l"+id, sourceNodeId: id, targetNodeId: "C", label: id };
}
const gallery: Record<string, (s: AppState) => void> = {
  set(s) { s.nodes.A.text = s.nodes.B.text = "new"; },
  create(s) { add(s, "X", "A"); add(s, "Y", "B"); },
  delete(s) { remove(s, ["X","A","Y","B"]); },
  reorder(s) { s.nodes.R.children = ["B","D","A","C"]; },
  reparent(s) { move(s, ["B","D"], "A"); },
  group,
  dissolve(s) { move(s, ["A","B"], "R"); remove(s, ["G"]); s.nodes.R.children = ["A","B","C","D"]; },
  split,
  join(s) { remove(s, ["W","X","Y","Z"]); s.nodes.A.text = "A\n- W\n- X\n- Y\n- Z"; },
  scopen(s) { s.nodes.A.nodeType = "folder"; },
  unscopen(s) { s.nodes.A.nodeType = "text"; },
  link,
  unlink(s) { delete s.links!.lA; delete s.links!.lB; },
  relink(s) { s.links!.lA.targetNodeId = s.links!.lB.targetNodeId = "D"; },
};

function galleryState(name: string) {
  const state = fixtureState();
  if (name === "dissolve") group(state);
  if (name === "split") state.nodes.A.text = "A\n- W\n- X\n- Y\n- Z";
  if (name === "join") split(state);
  if (name === "delete") gallery.create(state);
  if (name === "unscopen" || name === "scopen") add(state, "X", "A");
  if (name === "unscopen") gallery.scopen(state);
  if (name === "unlink" || name === "relink") link(state);
  return state;
}

test.each(Object.keys(gallery))("committed delta and Undo of gallery operation: %s", async name => {
  const { handle, read, push, edit, undo } = await openExample(galleryState(name));
  const before = read(), seq = handle.store.seq();
  const cmd = edit(gallery[name]);
  expect(await push(cmd)).toMatchObject({ status: "committed", seq: seq+1 });
  const applied = read();
  expect(diffState(before, applied).length).toBeGreaterThan(0);
  const expected = clone(before);
  gallery[name](expected);
  // The store owns generated order keys and scope metadata. Compare the
  // intended tree, fields and links independently from its write set.
  function view(s: AppState) {
    return {
      nodes: Object.fromEntries(Object.entries(s.nodes).map(([id,n]) =>
        [id,[n.parentId,n.children,n.nodeType,n.text]])),
      links: Object.fromEntries(Object.entries(s.links ?? {}).map(([id,l]) =>
        [id,[l.sourceNodeId,l.targetNodeId,l.label]])),
    };
  }
  expect(view(applied)).toEqual(view(expected));
  const rollback = undo(cmd.commandId);
  expect(await push(rollback)).toMatchObject({ status: "committed", seq: seq+2 });
  expect(diffState(before, read())).toEqual([]);
  await handle.reopen();
  expect(diffState(before, read())).toEqual([]);
  expect(await push(rollback)).toMatchObject({ status: "duplicate", seq: seq+2 });
});

test("Undo cannot adopt another issuer's change, accept a supplied inverse or undo a no-op", async () => {
  const { read, push, edit, undo } = await openExample();
  const a = edit(gallery.set), b = edit(gallery.set);
  expect(await push(a)).toMatchObject({status:"committed"});
  expect(await push(b, "other")).toMatchObject({status:"no-op"});
  expect(await push(undo(a.commandId), "other")).toMatchObject({status:"conflict"});
  expect(await push(undo(b.commandId), "other")).toMatchObject({status:"conflict"});
  expect(await push({ ...undo(a.commandId), changes: b.changes })).toMatchObject({code:"INVALID_COMMAND"});
  expect(read().nodes.A.text).toBe("new");
  expect(await push(undo(a.commandId))).toMatchObject({status:"committed"});
});

test("Undo of the last valid move restores its real predecessor, even with stale before", async () => {
  const { read, push, edit, undo } = await openExample();
  const a = edit(s => move(s, ["A","B"], "C")), b = edit(s => move(s, ["A","B"], "D"));
  expect(await push(a)).toMatchObject({status:"committed"});
  const mid = read();
  expect(await push(b, "other")).toMatchObject({status:"committed"});
  expect(await push(undo(a.commandId))).toMatchObject({status:"conflict"});
  expect(await push(undo(b.commandId), "other")).toMatchObject({status:"committed"});
  expect(diffState(mid, read())).toEqual([]);
  expect(await push(undo(a.commandId))).toMatchObject({status:"conflict"});
});

test.each(Object.keys(gallery))("interference invalidates the entire gallery Undo: %s", async name => {
  const { handle, read, push, edit, undo } = await openExample(galleryState(name));
  const before = read(), cmd = edit(gallery[name]);
  expect(await push(cmd)).toMatchObject({status: "committed"});
  const interfering = edit(s => {
    switch (name) {
      case "create": case "split": s.nodes.X.text = "later"; break;
      case "delete":
        s.nodes.A = clone(before.nodes.A);
        s.nodes.X = clone(before.nodes.X);
        s.nodes.R.children.unshift("A");
        break;
      case "reorder": case "reparent": case "dissolve": {
        const id = cmd.changes.find(c => c.kind === "edge" && c.op === "update")!.key[0];
        move(s, [id], id === "C" ? "D" : "C");
        break;
      }
      case "group": s.nodes.G.text = "later"; break;
      case "scopen": case "unscopen": s.nodes.A.nodeType = before.nodes.A.nodeType; break;
      case "link": s.links!.lA.label = "later"; break;
      case "unlink": s.links ??= {}; s.links.lA = clone(before.links!.lA); break;
      case "relink": s.links!.lA.targetNodeId = "C"; break;
      default: s.nodes.A.text = "later";
    }
  });
  expect(await push(interfering, "other")).toMatchObject({status: "committed"});
  const current = read(), seq = handle.store.seq();
  expect(await push(undo(cmd.commandId))).toMatchObject({status: "conflict"});
  expect(handle.store.seq()).toBe(seq);
  expect(read()).toEqual(current);
  await handle.reopen();
  expect(diffState(current, read())).toEqual([]);
});

test("an explicit undoOf requires a fence, while legacy deltas keep their ordinary CAS", async () => {
  const { handle, read, push, edit, undo } = await openExample();
  const a = edit(s => { s.nodes.A.text = "changed"; });
  expect(await push(a)).toMatchObject({ status: "committed" });
  const explicit = undo(a.commandId);
  expect(handle.store.commitMapCommand("m", explicit, "human")).toMatchObject({ ok: false, code: "INVALID_COMMAND" });
  expect(await push({ ...undo(a.commandId), intent: "edit" })).toMatchObject({ code: "INVALID_COMMAND" });
  const legacy = { ...edit(s => { s.nodes.A.text = "Original"; }), intent: "undo" };
  const intervening = edit(s => { s.nodes.A.text = "other"; });
  expect(await push(intervening, "other")).toMatchObject({ status: "committed" });
  expect(await push(legacy)).toMatchObject({ status: "conflict" });
  expect(await push(explicit)).toMatchObject({ status: "conflict" });
  expect(read().nodes.A.text).toBe("other");
  expect(await push({ ...edit(s => { s.nodes.A.text = "Original"; }), intent: "undo" }))
    .toMatchObject({ status: "committed" });
  expect(read().nodes.A.text).toBe("Original");
});
