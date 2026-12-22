import { execFile } from "node:child_process";
import fs from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { blobStoreFor } from "../../src/node/blob/blob_store";
import { activeRecordStore, closeActiveRecordStore, openActiveRecordStore } from "../../src/node/record_store/active";
import { RecordWorkspaceStore } from "../../src/node/record_store/store";
import { main as recordStoreCli } from "../../src/node/record_store_cli";
import { handleBlobSyncHttp } from "../../src/node/sync/blob_sync_http";
import { handleRecordSyncHttp } from "../../src/node/sync/http";
import { backupRemoteClone } from "../../src/node/sync/remote_backup_cli";
import type { BlobRef } from "../../src/shared/blob_ref";
import { writeImage } from "../../src/shared/image_node";
import { serializeSnapshot } from "../../src/shared/record_model/jsonl";
import { richState, snapshotOf } from "./record_store_helpers";
import { dropTestStores, testStoreName, TEST_NEO4J } from "./neo4j_test_store";

let root: string;
let backupDir: string;
let server: Server;
let url: string;
let override: { body: unknown; status?: number } | undefined;
let requested: string[];

beforeEach(async () => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "m3e-remote-backup-"));
  backupDir = path.join(root, "backups");
  const name = testStoreName();
  vi.stubEnv("M3E_RECORD_STORE", name);
  vi.stubEnv("M3E_SYNC_REMOTE", "");
  vi.stubEnv("M3E_DATA_DIR", root);
  vi.stubEnv("M3E_NEO4J_BOLT", TEST_NEO4J.uri);
  vi.stubEnv("M3E_NEO4J_USER", TEST_NEO4J.user ?? "");
  vi.stubEnv("M3E_NEO4J_PASSWORD", TEST_NEO4J.password ?? "");
  vi.stubEnv("M3E_NEO4J_PASSWORD_FILE", "");
  vi.stubEnv("M3E_NEO4J_DATABASE", TEST_NEO4J.database ?? "");
  await RecordWorkspaceStore.createInNeo4j(TEST_NEO4J, name, snapshotOf([{ id: "map_a", state: richState() }]));
  await openActiveRecordStore();
  override = undefined;
  requested = [];
  server = createServer(async (req, res) => {
    requested.push(req.url!);
    if (override && req.url === "/api/sync/clone") {
      res.writeHead(override.status ?? 200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(override.body));
    } else if (!await handleRecordSyncHttp(req, res) && !await handleBlobSyncHttp(req, res)) {
      res.writeHead(404).end();
    }
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterEach(async () => {
  if (server) {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  await closeActiveRecordStore();
  await dropTestStores();
  vi.unstubAllEnvs();
  fs.rmSync(root, { recursive: true, force: true });
});

it("writes a restorable clone using the built CLI and prunes to the newest K generations", async () => {
  fs.mkdirSync(backupDir);
  const old = "remote-clone-20000101T000000.000Z-seq3.jsonl";
  const newer = "remote-clone-20010101T000000.000Z-seq2.jsonl";
  const unrelated = "remote-clone-unrelated.jsonl";
  for (const file of [old, newer, unrelated]) fs.writeFileSync(path.join(backupDir, file), "keep or prune\n");

  const cli = path.resolve(__dirname, "../../dist/node/sync/remote_backup_cli.js");
  const { stdout } = await promisify(execFile)(process.execPath, [cli, url, backupDir, "2"]);
  const file = stdout.trim().replace(/^Saved remote clone: /, "");
  expect(path.basename(file)).toMatch(/^remote-clone-\d{8}T\d{6}\.\d{3}Z-seq0\.jsonl$/);
  expect(fs.readFileSync(file, "utf8")).toBe(serializeSnapshot(activeRecordStore()!.records()));
  expect(fs.statSync(file).mode & 0o777).toBe(0o600);
  expect(fs.readdirSync(backupDir).sort()).toEqual([newer, path.basename(file), unrelated].sort());

  if (!process.env.M3E_TEST_NEO4J_BOLT || /:7687\b/.test(TEST_NEO4J.uri)) {
    throw new Error("M3E_TEST_NEO4J_BOLT must name the disposable test Neo4j.");
  }
  vi.stubEnv("M3E_NEO4J_BOLT", TEST_NEO4J.uri);
  delete process.env.M3E_NEO4J_USER;
  delete process.env.M3E_NEO4J_PASSWORD;
  delete process.env.M3E_NEO4J_DATABASE;
  const restored = testStoreName();
  expect(await recordStoreCli(["--create", restored, "--from-export", file])).toBe(0);
  expect(await recordStoreCli(["--inspect", restored])).toBe(0);
});

it("keeps 48 generations by default", async () => {
  fs.mkdirSync(backupDir);
  for (let index = 0; index < 50; index++) {
    const seq = String(index).padStart(3, "0");
    fs.writeFileSync(path.join(backupDir, `remote-clone-20000101T000000.${seq}Z-seq0.jsonl`), "older\n");
  }
  await backupRemoteClone(url, backupDir);
  expect(fs.readdirSync(backupDir)).toHaveLength(48);
  expect(fs.readdirSync(backupDir).sort()[0]).toBe("remote-clone-20000101T000000.003Z-seq0.jsonl");
});

it("rejects failed or invalid clone responses without writing or pruning", async () => {
  const existing = await backupRemoteClone(url, backupDir);
  const records = activeRecordStore()!.records();
  const invalidRecords = records.filter((record) => !(record.kind === "node" && record.id === "inner"));
  for (const [reply, error] of [
    [{ status: 403, body: { ok: false } }, /HTTP 403/],
    [{ body: { records } }, /snapshotSeq/],
    [{ body: { snapshotSeq: 0, records: [] } }, /no records/],
    [{ body: { snapshotSeq: 1, records } }, /mismatched sequence/],
    [{ body: { snapshotSeq: 0, records: invalidRecords } }, /invariant problem/],
  ] as const) {
    override = reply;
    await expect(backupRemoteClone(url, backupDir, 1)).rejects.toThrow(error);
  }
  expect(fs.readdirSync(backupDir)).toEqual([path.basename(existing)]);
});

it("copies the images of the records beside them, each once, and keeps them when it prunes", async () => {
  const remote = blobStoreFor(root);
  const copied = blobStoreFor(backupDir);
  const image = (seed: string) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.from(seed.repeat(500))]);
  const show = (id: string, blob: BlobRef, thumb?: BlobRef) => {
    const store = activeRecordStore()!;
    const next = structuredClone(store.getMapRow("map_a").state);
    next.nodes[id]!.attributes ??= {};
    writeImage(next.nodes[id] as Parameters<typeof writeImage>[0], { blob, width: 9, height: 9, mime: "image/jpeg", ...(thumb ? { thumb } : {}) });
    expect(store.saveWholeMap("map_a", next, "human")).toMatchObject({ ok: true });
  };
  const blobRequests = () => requested.splice(0).filter((url) => url.startsWith("/api/sync/blobs/")).length;

  await remote.write(image("unused"));
  const first = await remote.write(image("a"));
  const thumb = await remote.write(image("t"));
  show("leaf", first, thumb);
  await backupRemoteClone(url, backupDir, 1);
  expect([first, thumb].every((ref) => copied.has(ref))).toBe(true);
  expect(blobRequests()).toBe(2);

  const second = await remote.write(image("b"));
  show("inner", second);
  await backupRemoteClone(url, backupDir, 1);
  expect(blobRequests()).toBe(1);
  expect(await copied.read(second)).toEqual(image("b"));
  expect(await copied.read(first)).toEqual(image("a"));
  expect(fs.readdirSync(backupDir)).toHaveLength(2); // One generation and the images.

  // An image that is gone from the remote is reported; the records are saved all the same.
  const lost = await remote.write(image("c"));
  show("inner", lost);
  fs.rmSync(path.join(root, "blobs"), { recursive: true });
  const cli = path.resolve(__dirname, "../../dist/node/sync/remote_backup_cli.js");
  const failure = await promisify(execFile)(process.execPath, [cli, url, backupDir, "5"]).catch((error) => error);
  expect(failure).toMatchObject({ code: 1, stderr: expect.stringContaining("the remote does not hold 1 of the images") });
  expect(fs.readdirSync(backupDir)).toHaveLength(3);
});
