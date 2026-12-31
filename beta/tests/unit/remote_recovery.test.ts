import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import neo4j from "neo4j-driver";
import { afterEach, expect, it, vi } from "vitest";
import { applyCommit } from "../../src/node/neo4j_store/apply";
import { deleteAllRecords, load } from "../../src/node/neo4j_store/store";
import { activeRecordStore, activeTupleRequired, closeActiveRecordStore, openActiveRecordStore } from "../../src/node/record_store/active";
import { RecordWorkspaceStore } from "../../src/node/record_store/store";
import { promoteRemote, remoteTupleRequired, requireSyncTuple, retireRemote, UncertainCut } from "../../src/node/sync/fence";
import { assessRecovery } from "../../src/node/sync/recovery";
import { reportRecoveryFile } from "../../src/node/sync/remote_recovery_cli";
import type { SnapshotRecord } from "../../src/shared/record_model/types";
import { richState, snapshotOf } from "./record_store_helpers";
import { dropTestStores, openTestStore, testStoreName, TEST_NEO4J } from "./neo4j_test_store";

const names: string[] = [];

function testDriver() {
  return neo4j.driver(TEST_NEO4J.uri, undefined, {
    connectionTimeout: 3000,
    connectionAcquisitionTimeout: 5000,
    maxTransactionRetryTime: 5000,
  });
}

async function query(store: string, text: string): Promise<unknown> {
  const driver = testDriver();
  const session = driver.session({ database: TEST_NEO4J.database, defaultAccessMode: neo4j.session.READ });
  try {
    const result = await session.run(text, { store });
    return result.records[0]?.get("value") ?? null;
  } finally {
    await session.close();
    await driver.close();
  }
}

function asNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  return neo4j.isInt(value) ? value.toNumber() : Number(value);
}

async function journalMax(store: string): Promise<number | null> {
  return asNumber(await query(store, "MATCH (j:JournalEntry {store: $store}) RETURN max(j.seq) AS value"));
}

async function recordCount(store: string): Promise<number> {
  return asNumber(await query(store, "MATCH (r:Rec {store: $store}) RETURN count(r) AS value")) ?? 0;
}

async function eraseAdmin(store: string): Promise<void> {
  const driver = testDriver();
  const session = driver.session({ database: TEST_NEO4J.database, defaultAccessMode: neo4j.session.WRITE });
  try {
    await session.run(
      `MATCH (n) WHERE n.store = $store AND (n:WriteFence OR n:RemotePromotion OR n:WriterLease) DETACH DELETE n`,
      { store },
    );
  } finally {
    await session.close();
    await driver.close();
  }
}

afterEach(async () => {
  await closeActiveRecordStore();
  await dropTestStores();
  for (const name of names.splice(0)) await eraseAdmin(name);
  vi.unstubAllEnvs();
});

async function makeStore(historyId?: string): Promise<{ name: string; store: RecordWorkspaceStore }> {
  const name = testStoreName();
  names.push(name);
  const records = snapshotOf([{ id: "map_a", state: richState() }]);
  const header = records[0];
  if (historyId && header?.kind === "snapshot") header.historyId = historyId;
  await RecordWorkspaceStore.createInNeo4j(TEST_NEO4J, name, records);
  return { name, store: await openTestStore(name) };
}

function changeText(store: RecordWorkspaceStore, text: string): void {
  const next = structuredClone(store.getMapRow("map_a").state);
  next.nodes[next.rootId]!.text = text;
  expect(store.saveWholeMap("map_a", next, "human")).toMatchObject({ ok: true });
}

async function openActive(name: string): Promise<RecordWorkspaceStore> {
  vi.stubEnv("M3E_RECORD_STORE", name);
  vi.stubEnv("M3E_SYNC_REMOTE", "");
  vi.stubEnv("M3E_NEO4J_BOLT", TEST_NEO4J.uri);
  vi.stubEnv("M3E_NEO4J_USER", "");
  vi.stubEnv("M3E_NEO4J_PASSWORD", "");
  vi.stubEnv("M3E_NEO4J_PASSWORD_FILE", "");
  vi.stubEnv("M3E_NEO4J_DATABASE", TEST_NEO4J.database ?? "");
  await openActiveRecordStore();
  const store = activeRecordStore();
  if (!store) throw new Error("The active record store did not open.");
  return store;
}

it("keeps a write fence across restart and rejects an ungated direct commit inside the Neo4j transaction", async () => {
  const { name, store } = await makeStore();
  changeText(store, "before fence");
  await store.durable();
  const seq = store.seq();
  const identity = store.syncIdentity();
  expect(await journalMax(name)).toBe(seq);
  await store.close();

  const evidence = await retireRemote(TEST_NEO4J, name);
  expect(evidence).toMatchObject({ store: name, proof: "stopped-process+restart-path", historyId: identity.historyId, workspaceId: identity.workspaceId });

  const driver = testDriver();
  try {
    await expect(applyCommit(driver, identity.workspaceId, { seq: seq + 1, ops: [] }, { store: name, database: TEST_NEO4J.database }))
      .rejects.toThrow(/Write fence/);
    await expect(deleteAllRecords(driver, { store: name, database: TEST_NEO4J.database })).rejects.toThrow(/Write fence/);
  } finally {
    await driver.close();
  }
  expect(await journalMax(name)).toBe(seq);
  expect(await recordCount(name)).toBeGreaterThan(0);

  const restarted = await openTestStore(name);
  changeText(restarted, "after fence");
  await expect(restarted.durable()).rejects.toThrow(/Write fence/);
  await restarted.close();

  const again = await openTestStore(name);
  expect(again.seq()).toBe(seq);
  expect(again.getMapRow("map_a").state.nodes[again.getMapRow("map_a").state.rootId]!.text).toBe("before fence");
  await again.close();
});

it("refuses an uncertain cut, then promotes only a verified retirement of the same history", async () => {
  const oldName = testStoreName();
  names.push(oldName);
  await RecordWorkspaceStore.createInNeo4j(TEST_NEO4J, oldName, snapshotOf([{ id: "map_a", state: richState() }]));
  const live = await openActive(oldName);
  const identity = live.syncIdentity();
  await expect(retireRemote(TEST_NEO4J, oldName)).rejects.toBeInstanceOf(UncertainCut);
  changeText(live, "still the writer");
  await live.durable();
  expect(await remoteTupleRequired(TEST_NEO4J, oldName)).toBe(false);
  await closeActiveRecordStore();

  const evidence = await retireRemote(TEST_NEO4J, oldName);
  expect(evidence.historyId).toBe(identity.historyId);
  const restarted = await openActive(oldName);
  expect(activeTupleRequired()).toBe(false);
  const againRecords = restarted.records();
  changeText(restarted, "restarted writer");
  await expect(restarted.durable()).rejects.toThrow(/Write fence/);
  await closeActiveRecordStore();

  const other = await makeStore();
  await other.store.close();
  await expect(promoteRemote(TEST_NEO4J, oldName, other.name)).rejects.toBeInstanceOf(UncertainCut);
  expect(await remoteTupleRequired(TEST_NEO4J, other.name)).toBe(false);

  const driver = testDriver();
  const session = driver.session({ database: TEST_NEO4J.database, defaultAccessMode: neo4j.session.WRITE });
  try {
    await session.run(`MATCH (f:WriteFence {store: $store}) SET f.proof = "stopped-once"`, { store: oldName });
  } finally {
    await session.close();
    await driver.close();
  }
  await expect(promoteRemote(TEST_NEO4J, oldName, other.name)).rejects.toBeInstanceOf(UncertainCut);

  const sameRecords = againRecords;
  const header = sameRecords[0];
  if (header?.kind === "snapshot") {
    header.historyId = identity.historyId;
    header.epoch = identity.epoch;
    header.workspaceId = identity.workspaceId;
  }
  const promotedName = testStoreName();
  names.push(promotedName);
  await RecordWorkspaceStore.createInNeo4j(TEST_NEO4J, promotedName, sameRecords);
  await expect(promoteRemote(TEST_NEO4J, oldName, promotedName)).rejects.toBeInstanceOf(UncertainCut);

  await retireRemote(TEST_NEO4J, oldName);
  const promotion = await promoteRemote(TEST_NEO4J, oldName, promotedName);
  expect(promotion).toMatchObject({ oldStore: oldName, newStore: promotedName, historyId: identity.historyId, workspaceId: identity.workspaceId });
  const promoted = await openTestStore(promotedName);
  expect(promoted.syncIdentity()).toMatchObject({ historyId: identity.historyId, epoch: identity.epoch + 1, workspaceId: identity.workspaceId });
  await promoted.close();
  const activePromoted = await openActive(promotedName);
  expect(activeTupleRequired()).toBe(true);
  expect(requireSyncTuple(activeTupleRequired(), {})).toEqual({ ok: false, code: "TUPLE_REQUIRED" });
  expect(requireSyncTuple(activeTupleRequired(), identity)).toEqual({ ok: true });
  expect(requireSyncTuple(false, {})).toEqual({ ok: true });
  changeText(activePromoted, "new remote");
  await activePromoted.durable();
  await closeActiveRecordStore();

  const empty = testStoreName();
  names.push(empty);
  const marker = testDriver();
  const write = marker.session({ database: TEST_NEO4J.database, defaultAccessMode: neo4j.session.WRITE });
  try {
    await write.run(`CREATE (:WriteFence {store: $store, proof: "stopped-process+restart-path"})`, { store: empty });
  } finally {
    await write.close();
  }
  await expect(load(marker, sameRecords, { store: empty, database: TEST_NEO4J.database })).rejects.toThrow(/Write fence/);
  await marker.close();
  expect(await recordCount(empty)).toBe(0);
});

it("reports the continuous prefix per required scope and does not treat a higher sequence as complete", () => {
  const covered = assessRecovery({
    requiredScopes: ["scope-a", "scope-b"],
    trustedHead: 1,
    copies: [
      { source: "local-a", scopes: { "scope-a": [0, 1] }, admin: [0], commands: [{ id: "cmd-kept", result: "retained" }, { id: "cmd-open", result: "unknown" }] },
      { source: "local-b", scopes: { "scope-b": [0, 1] }, admin: [0, 1], commands: [{ id: "cmd-open" }] },
    ],
  });
  expect(covered.point).toBe(1);
  expect(covered.complete).toBe(1);
  expect(covered.uncertainCommands).toEqual(["cmd-open"]);
  expect(covered.retainedCommands).toEqual(["cmd-kept"]);

  const missing = assessRecovery({
    requiredScopes: ["scope-a", "scope-b"],
    trustedHead: 1,
    copies: [
      { source: "local-a", scopes: { "scope-a": [0, 1] }, admin: [0, 1], snapshotSeq: 100 },
      { source: "backup", scopes: { "scope-b": [0] }, admin: [0] },
    ],
  });
  expect(missing.point).toBe(0);
  expect(missing.complete).toBeNull();
  expect(missing.rawMax).toBe(1);
  expect(missing.observedMax).toBe(100);
  expect(missing.gaps).toEqual([{ scope: "scope-b", prefix: 0, absent: 1 }]);

  const gapped = assessRecovery({
    requiredScopes: ["scope-a"],
    trustedHead: 2,
    copies: [{ source: "torn", scopes: { "scope-a": [2] }, admin: [0, 1, 2] }],
  });
  expect(gapped.point).toBeNull();
  expect(gapped.complete).toBeNull();
  expect(gapped.rawMax).toBe(2);
  expect(gapped.prefixByScope["scope-a"]).toBeNull();

  const missingAdmin = assessRecovery({
    requiredScopes: ["scope-a", "scope-b"],
    trustedHead: 1,
    copies: [
      { source: "locals", scopes: { "scope-a": [0, 1], "scope-b": [0, 1] }, admin: [0] },
    ],
  });
  expect(missingAdmin.point).toBe(0);
  expect(missingAdmin.complete).toBeNull();
  expect(missingAdmin.adminPrefix).toBe(0);
  expect(missingAdmin.adminAbsent).toBe(1);

  const unproven = assessRecovery({
    requiredScopes: ["scope-a", "scope-b"],
    copies: [
      { source: "locals", scopes: { "scope-a": [0, 1], "scope-b": [0, 1] }, admin: [0, 1] },
    ],
  });
  expect(unproven.point).toBe(1);
  expect(unproven.complete).toBeNull();
  expect(unproven.trustedHead).toBeNull();
});

it("reads an offline manifest, keeps a clone header out of the recovery point, and rejects a sequence past that header", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "m3e-recovery-"));
  try {
    const clone = path.join(root, "remote-clone-20000101T000000.000Z-seq0.jsonl");
    const header: SnapshotRecord = { kind: "snapshot", format: 3, workspaceId: "ws", historyId: "hist", epoch: 1, seq: 0 };
    fs.writeFileSync(clone, `${JSON.stringify(header)}\n`);
    const manifest = path.join(root, "manifest.json");
    fs.writeFileSync(manifest, JSON.stringify({
      requiredScopes: ["scope-a", "scope-b"],
      trustedHead: 1,
      copies: [
        { source: "backup", file: path.basename(clone), scopes: { "scope-a": [0] }, admin: [0] },
        { source: "local-b", scopes: { "scope-b": [0] }, admin: [0], commands: [{ id: "cmd-open", result: "unknown" }] },
      ],
    }));
    const report = reportRecoveryFile(manifest);
    expect(report.complete).toBeNull();
    expect(report.point).toBe(0);
    expect(report.observedMax).toBe(0);
    expect(report.uncertainCommands).toEqual(["cmd-open"]);

    const cli = path.resolve(__dirname, "../../dist/node/sync/remote_recovery_cli.js");
    const { stdout } = await promisify(execFile)(process.execPath, [cli, "report", manifest]);
    expect(JSON.parse(stdout)).toMatchObject({ point: 0, complete: null, observedMax: 0 });

    fs.writeFileSync(manifest, JSON.stringify({
      requiredScopes: ["scope-a"],
      copies: [{ source: "backup", file: path.basename(clone), scopes: { "scope-a": [0, 1] }, admin: [0] }],
    }));
    expect(() => reportRecoveryFile(manifest)).toThrow(/past its clone header/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
