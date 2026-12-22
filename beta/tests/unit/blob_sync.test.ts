// The blobs of a push and of a reader, between devices and a remote on a real HTTP server in this
// process. The judge image_blob_judge.mjs covers the same path with one process per machine.
import { createHash, randomBytes, randomUUID } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { handleBlobHttp } from "../../src/node/blob/blob_http";
import { blobStoreFor } from "../../src/node/blob/blob_store";
import { activeRecordStore, closeActiveRecordStore, openActiveRecordStore } from "../../src/node/record_store/active";
import { Neo4jDurability } from "../../src/node/record_store/neo4j_durability";
import { RecordWorkspaceStore } from "../../src/node/record_store/store";
import { handleBlobSyncHttp } from "../../src/node/sync/blob_sync_http";
import { handleRecordSyncHttp } from "../../src/node/sync/http";
import { dropDevicesUnder, LocalSync } from "../../src/node/sync/local";
import { blobHex, MAX_BLOB_BYTES, type BlobRef } from "../../src/shared/blob_ref";
import { writeImage } from "../../src/shared/image_node";
import { diffState } from "../../src/shared/map_changes";
import { toSnapshot } from "../../src/shared/record_model/to_snapshot";
import type { AppState } from "../../src/shared/types";
import { TEST_NEO4J } from "./neo4j_test_store";

interface Crossed { method: string; path: string; body: Buffer }

let temp: string;
let devices: LocalSync[];
let remoteName: string;
let server: http.Server;
let origin: string;
let crossed: Crossed[];
/** Answers in place of the remote when it returns true. */
let instead: (req: http.IncomingMessage, res: http.ServerResponse) => boolean | Promise<boolean>;

const quiet = (): void => {};
const remote = () => activeRecordStore()!;
const remoteBlobs = () => blobStoreFor(path.join(temp, "remote"));
const blobsOf = (name: string) => blobStoreFor(path.join(temp, name));
const asked = (entry = crossed.find(({ path: route }) => route.endsWith("/missing"))) => JSON.parse(String(entry!.body)).blobs as BlobRef[];
const requests = () => crossed.splice(0).map(({ method, path: route }) => `${method} ${route.replace(/[0-9a-f]{64}/, "<hex>")}`);
const mapOf = (store: RecordWorkspaceStore, map = "map") => store.getMapRow(map).state;

function state(): AppState {
  return { rootId: "root", nodes: { root: { id: "root", parentId: null, children: [], collapsed: false, nodeType: "text", text: "Root" } }, links: {} } as unknown as AppState;
}

/** Bytes that pass as a PNG here: the sync path looks at the first bytes and the hash only. */
function picture(size = 2_000): Buffer {
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), randomBytes(size)]);
}

const refOf = (bytes: Buffer) => `sha256:${createHash("sha256").update(bytes).digest("hex")}` as BlobRef;

function edit(store: RecordWorkspaceStore, change: (nodes: Record<string, any>) => void, map = "map"): void {
  const next = structuredClone(mapOf(store, map));
  change(next.nodes);
  expect(store.saveWholeMap(map, next, "human")).toMatchObject({ ok: true });
}

function addNode(nodes: Record<string, any>, id: string, parentId: string, ref?: BlobRef): void {
  nodes[id] = { id, parentId, children: [], collapsed: false, nodeType: "text", text: id, attributes: {} };
  nodes[parentId].children.push(id);
  if (ref) writeImage(nodes[id], { blob: ref, width: 10, height: 10, mime: "image/png" });
}

async function client(name: string): Promise<LocalSync> {
  const device = await LocalSync.open(path.join(temp, name), origin, TEST_NEO4J);
  devices.push(device);
  crossed.length = 0;
  return device;
}

beforeEach(async () => {
  temp = fs.mkdtempSync(path.join(os.tmpdir(), "m3e-blob-sync-"));
  devices = [];
  crossed = [];
  instead = () => false;
  remoteName = `remote:${randomUUID()}`;
  vi.stubEnv("M3E_SYNC_REMOTE", "");
  vi.stubEnv("M3E_DATA_DIR", path.join(temp, "remote"));
  vi.stubEnv("M3E_RECORD_STORE", remoteName);
  vi.stubEnv("M3E_NEO4J_BOLT", TEST_NEO4J.uri);
  vi.stubEnv("M3E_NEO4J_USER", TEST_NEO4J.user ?? "");
  vi.stubEnv("M3E_NEO4J_PASSWORD", TEST_NEO4J.password ?? "");
  vi.stubEnv("M3E_NEO4J_PASSWORD_FILE", "");
  vi.stubEnv("M3E_NEO4J_DATABASE", TEST_NEO4J.database ?? "");
  await RecordWorkspaceStore.createInNeo4j(TEST_NEO4J, remoteName, toSnapshot("workspace", [{ id: "map", state: state() }]));
  await openActiveRecordStore();
  // "other" is a second map: Commands of two maps are never squashed into one.
  const second = state();
  second.rootId = "root2";
  second.nodes = { root2: { ...second.nodes.root, id: "root2" } } as AppState["nodes"];
  expect(remote().saveWholeMap("other", second, "human")).toMatchObject({ ok: true });
  server = http.createServer(async (req, res) => {
    const entry: Crossed = { method: req.method!, path: req.url!.split("?")[0]!, body: Buffer.alloc(0) };
    crossed.push(entry);
    // Recorded as the parser hands it over: a second "data" listener would take it from the handler.
    const push = req.push.bind(req);
    req.push = (chunk, encoding) => { if (chunk) entry.body = Buffer.concat([entry.body, chunk]); return push(chunk, encoding); };
    if (await instead(req, res) || await handleRecordSyncHttp(req, res) || await handleBlobSyncHttp(req, res)) return;
    res.writeHead(404, { "content-type": "application/json" }).end('{"error":"Not found."}');
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(devices.map((device) => device.close()));
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  await closeActiveRecordStore();
  await Neo4jDurability.drop(TEST_NEO4J, remoteName);
  await dropDevicesUnder(TEST_NEO4J, temp);
  vi.unstubAllEnvs();
  fs.rmSync(temp, { recursive: true, force: true });
}, 300_000);

test("a push asks about the blobs of its Commands, sends the lacking ones first, and asks no more once they are there", async () => {
  const a = await client("a");
  await blobsOf("a").write(picture()); // Held, but no Command refers to it.
  const replaced = await blobsOf("a").write(picture());
  const shown = await blobsOf("a").write(picture());
  edit(a.store(), (nodes) => addNode(nodes, "n", "root", replaced));
  edit(a.store(), (nodes) => writeImage(nodes.n, { blob: shown, width: 10, height: 10, mime: "image/png" }));
  expect(await a.push(quiet)).toMatchObject({ sent: 1, committed: 1, conflicts: 0 });
  expect(asked()).toEqual([shown]);
  expect(requests()).toEqual(["POST /api/sync/blobs/missing", "PUT /api/sync/blobs/<hex>", "GET /api/sync/pull", "POST /api/sync/push", "GET /api/sync/pull"]);
  expect(remoteBlobs().has(shown)).toBe(true);
  expect(remoteBlobs().has(replaced)).toBe(false);

  // Known to be on the remote: a second node with the same picture asks nothing. Text never does.
  edit(a.store(), (nodes) => addNode(nodes, "same", "root", shown));
  await a.push(quiet);
  edit(a.store(), (nodes) => { nodes.root.text = "No picture"; });
  await a.push(quiet);
  expect(requests()).toEqual([..."12"].flatMap(() => ["GET /api/sync/pull", "POST /api/sync/push", "GET /api/sync/pull"]));
});

test("one new picture costs the same with none and with 300 blobs on both sides", async () => {
  const a = await client("a");
  const cost = async (id: string) => {
    const bytes = picture(5_000);
    const ref = await blobsOf("a").write(bytes);
    edit(a.store(), (nodes) => addNode(nodes, id, "root", ref));
    crossed.length = 0;
    await a.push(quiet);
    return { requests: crossed.length, sent: crossed.reduce((sum, entry) => sum + entry.body.length, 0), asked: asked().length };
  };
  const first = await cost("n0");
  for (let i = 0; i < 300; i += 1) {
    const bytes = picture(100);
    await blobsOf("a").write(bytes);
    await remoteBlobs().write(bytes);
  }
  const second = await cost("n1");
  expect(second.requests).toBe(first.requests);
  expect(second.asked).toBe(1);
  expect(Math.abs(second.sent - first.sent)).toBeLessThan(64);
});

test("a remote refuses a Command whose blob it lacks, forgets the refusal, and leaves the Commands behind it", async () => {
  const bytes = picture();
  const ref = refOf(bytes);
  const base = mapOf(remote());
  const withImage = structuredClone(base);
  addNode(withImage.nodes, "n", "root", ref);
  const withChild = structuredClone(withImage);
  addNode(withChild.nodes, "child", "n");
  const command = (commandId: string, before: object, after: object) => ({
    commandId, mapId: "map", baseSeq: 0,
    command: { commandId, actor: { kind: "human", id: "tester" }, intent: "assert", changes: diffState(before, after) },
  });
  const commands = [command("image", base, withImage), command("child", withImage, withChild)];
  const push = async () => (await (await fetch(`${origin}/api/sync/push`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...remote().syncIdentity(), commands }),
  })).json() as { results: unknown[] }).results;
  expect(await push()).toEqual([{ commandId: "image", status: "rejected", code: "BLOB_MISSING", message: "画像の実体が見つかりません。" }]);
  await remoteBlobs().write(bytes);
  expect(await push()).toMatchObject([{ commandId: "image", status: "committed" }, { commandId: "child", status: "committed" }]);

  const lookup = vi.fn(() => true);
  remote().setBlobCheck(lookup);
  edit(remote(), (nodes) => { nodes.n.text = "Renamed"; });
  expect(lookup).not.toHaveBeenCalled();
});

test("a slow upload holds up neither the status nor a pull, and two pushes share it", async () => {
  const a = await client("a");
  const ref = await blobsOf("a").write(picture());
  edit(a.store(), (nodes) => addNode(nodes, "n", "root", ref));
  let release = quiet;
  const held = new Promise<void>((resolve) => { release = resolve; });
  let started = quiet;
  const uploading = new Promise<void>((resolve) => { started = resolve; });
  instead = async (req) => {
    if (req.method === "PUT") { started(); await held; }
    return false;
  };
  const pushes = [a.push(quiet), a.push(quiet)];
  await uploading;
  expect(await a.status()).toMatchObject({ unsent: 1, remote: { state: "ok" } });
  expect(await a.pull(quiet)).toMatchObject({ pulled: 0 });
  expect(mapOf(remote()).nodes.n).toBeUndefined();
  release();
  const answers = await Promise.all(pushes);
  expect(answers.map((answer) => answer.committed).sort()).toEqual([0, 1]);
  expect(requests().filter((request) => request.startsWith("PUT"))).toHaveLength(1);
});

test("an upload that breaks off keeps the Commands, lets the ones before it go, and is not repeated for what arrived", async () => {
  const a = await client("a");
  edit(a.store(), (nodes) => { nodes.root2.text = "Before the pictures"; }, "other");
  const refs = [await blobsOf("a").write(picture()), await blobsOf("a").write(picture())];
  edit(a.store(), (nodes) => refs.forEach((ref, i) => addNode(nodes, `n${i}`, "root", ref)));
  instead = (req, res) => {
    if (req.method !== "PUT" || !req.url!.includes(blobHex(refs[1]!))) return false;
    req.once("data", () => res.destroy());
    return true;
  };
  await expect(a.push(quiet)).rejects.toMatchObject({ code: "REMOTE_UNREACHABLE" });
  expect(mapOf(remote(), "other").nodes.root2!.text).toBe("Before the pictures");
  expect(await a.status()).toMatchObject({ unsent: 1, conflicts: 0 });

  instead = () => false;
  crossed.length = 0;
  expect(await a.push(quiet)).toMatchObject({ committed: 1, conflicts: 0 });
  expect(asked()).toEqual([refs[1]]);
  expect(crossed.filter((entry) => entry.method === "PUT")).toHaveLength(1);
  expect(Object.keys(mapOf(remote()).nodes)).toEqual(expect.arrayContaining(["n0", "n1"]));
});

test("an older remote gets the Commands before the first picture; the rest waits for its update", async () => {
  const a = await client("a");
  edit(a.store(), (nodes) => { nodes.root2.text = "Text only"; }, "other");
  const ref = await blobsOf("a").write(picture());
  edit(a.store(), (nodes) => addNode(nodes, "n", "root", ref));
  edit(a.store(), (nodes) => { nodes.root2.text = "Behind the picture"; }, "other");
  instead = (req, res) => {
    if (!req.url!.startsWith("/api/sync/blobs/")) return false;
    req.resume();
    res.writeHead(404, { "content-type": "application/json" }).end('{"error":"Not found."}');
    return true;
  };
  await expect(a.push(quiet)).rejects.toMatchObject({ status: 409, code: "REMOTE_NEEDS_UPDATE", message: expect.stringContaining("更新") });
  expect(mapOf(remote(), "other").nodes.root2!.text).toBe("Text only");
  expect(await a.status()).toMatchObject({ unsent: 2, conflicts: 0 });
  instead = () => false;
  expect(await a.push(quiet)).toMatchObject({ committed: 2, conflicts: 0 });
  expect(mapOf(remote(), "other").nodes.root2!.text).toBe("Behind the picture");
});

test("a blob the remote lost is sent again together with its Command and the ones that need the new node", async () => {
  const a = await client("a");
  const ref = await blobsOf("a").write(picture());
  edit(a.store(), (nodes) => addNode(nodes, "first", "root", ref));
  await a.push(quiet);
  fs.rmSync(path.join(temp, "remote", "blobs"), { recursive: true });
  const identity = a.store();
  edit(identity, (nodes) => addNode(nodes, "second", "root", ref));
  // Another issuer: this Command is not squashed into the one it depends on.
  const next = structuredClone(mapOf(identity));
  addNode(next.nodes, "child", "second");
  expect(identity.commitMapCommand("map", {
    commandId: "needs-second", actor: { kind: "ai-agent", id: "agent" }, intent: "assert", changes: diffState(mapOf(identity), next),
  } as Parameters<RecordWorkspaceStore["commitMapCommand"]>[1], "agent:agent")).toMatchObject({ ok: true });
  crossed.length = 0;
  expect(await a.push(quiet)).toMatchObject({ sent: 2, committed: 2, conflicts: 0 });
  expect(requests().filter((request) => request.includes("blobs"))).toEqual(["POST /api/sync/blobs/missing", "PUT /api/sync/blobs/<hex>"]);
  expect(remoteBlobs().has(ref)).toBe(true);
  expect(mapOf(remote()).nodes.child!.parentId).toBe("second");
});

test("a Command whose blob nobody holds becomes a conflict with that reason, and the ones behind it go on", async () => {
  const a = await client("a");
  const image = (blob: BlobRef) => ({ blob, width: 10, height: 10, mime: "image/png" as const });
  edit(a.store(), (nodes) => { addNode(nodes, "ghost", "root"); addNode(nodes, "n", "root"); });
  await a.push(quiet);
  edit(a.store(), (nodes) => writeImage(nodes.ghost, image(refOf(picture()))));
  edit(a.store(), (nodes) => { nodes.n.text = "Of the same map"; });
  edit(a.store(), (nodes) => { nodes.root2.text = "Of another map"; }, "other");
  expect(await a.push(quiet)).toMatchObject({ sent: 3, committed: 2, conflicts: 1 });
  expect(a.conflictList()).toMatchObject([{ code: "BLOB_MISSING", reason: "画像の実体が見つかりません。" }]);
  expect(mapOf(remote()).nodes).toMatchObject({ ghost: { nodeType: "text" }, n: { text: "Of the same map" } });
  expect(mapOf(remote(), "other").nodes.root2!.text).toBe("Of another map");
  expect(await a.status()).toMatchObject({ unsent: 0 });

  // Replaced before the push by a picture this device holds: nothing refers to the lost one.
  edit(a.store(), (nodes) => writeImage(nodes.n, image(refOf(picture()))));
  const held = await blobsOf("a").write(picture());
  edit(a.store(), (nodes) => writeImage(nodes.n, image(held)));
  expect(await a.push(quiet)).toMatchObject({ sent: 1, committed: 1, conflicts: 0 });
});

test("a reader brings a blob from the remote once, and only the right bytes are stored", async () => {
  const a = await client("a");
  const bytes = picture();
  const ref = await remoteBlobs().write(bytes);
  const reader = http.createServer((req, res) => void handleBlobHttp(req, res, { store: blobsOf("a"), fetchMissing: (wanted) => a.fetchBlob(wanted) }));
  await new Promise<void>((resolve) => reader.listen(0, "127.0.0.1", resolve));
  const read = async (wanted: BlobRef) => {
    const response = await fetch(`http://127.0.0.1:${(reader.address() as AddressInfo).port}/api/blobs/${blobHex(wanted)}`);
    return { status: response.status, bytes: Buffer.from(await response.arrayBuffer()) };
  };
  try {
    // Another body, a body that is too long, an older remote, and no remote at all: "try later".
    const refusals: Array<typeof instead> = [
      (_req, res) => { res.end(picture()); return true; },
      (_req, res) => { res.end(Buffer.alloc(MAX_BLOB_BYTES + 1)); return true; },
      (_req, res) => { res.writeHead(404, { "content-type": "application/json" }).end('{"error":"Not found."}'); return true; },
      (_req, res) => { res.destroy(); return true; },
    ];
    for (const refusal of refusals) {
      instead = refusal;
      expect((await read(ref)).status).toBe(503);
      expect(blobsOf("a").has(ref)).toBe(false);
    }
    instead = () => false;
    expect(await a.status()).toMatchObject({ remote: { state: "ok" } });
    crossed.length = 0;
    const answers = await Promise.all([read(ref), read(ref), read(ref)]);
    expect(answers.every((answer) => answer.status === 200 && answer.bytes.equals(bytes))).toBe(true);
    expect((await read(ref)).status).toBe(200);
    expect(requests()).toEqual(["GET /api/sync/blobs/<hex>"]);
    expect((await read(refOf(picture()))).status).toBe(404);
  } finally {
    reader.closeAllConnections();
    await new Promise((resolve) => reader.close(resolve));
  }
});

test("the remote's blob routes keep the fence and check what they are given", async () => {
  const bytes = picture();
  const ref = refOf(bytes);
  const identity = remote().syncIdentity();
  const query = `?${new URLSearchParams({ ...identity, epoch: String(identity.epoch) })}`;
  const send = async (method: string, route: string, body?: Buffer | string) => {
    const response = await fetch(`${origin}/api/sync/blobs/${route}`, { method, body: typeof body === "string" ? body : body && new Uint8Array(body) });
    return { status: response.status, body: await response.json().catch(() => null) as any };
  };
  const ask = (blobs: unknown, history = identity) => send("POST", "missing", JSON.stringify({ ...history, blobs }));
  const other = { ...identity, historyId: "another" };
  const fenced = `?${new URLSearchParams({ ...other, epoch: String(other.epoch) })}`;

  expect(await ask([ref, ref])).toEqual({ status: 200, body: { ...identity, ok: true, missing: [ref] } });
  expect((await ask([ref], other)).body.code).toBe("FENCED");
  expect((await ask(["sha256:short"])).status).toBe(400);
  expect((await ask(Array.from({ length: 1001 }, () => ref))).status).toBe(400);
  expect((await send("POST", "missing", "not json")).status).toBe(400);

  expect(await send("PUT", blobHex(ref) + fenced, bytes)).toMatchObject({ status: 409, body: { code: "FENCED" } });
  expect(await send("PUT", blobHex(refOf(picture())) + query, bytes)).toMatchObject({ status: 422, body: { code: "HASH_MISMATCH" } });
  const text = Buffer.from("not an image");
  expect(await send("PUT", blobHex(refOf(text)) + query, text)).toMatchObject({ status: 415 });
  expect(await send("PUT", blobHex(ref) + query, picture(MAX_BLOB_BYTES))).toMatchObject({ status: 413, body: { limitBytes: MAX_BLOB_BYTES } });
  expect(remoteBlobs().has(ref)).toBe(false);
  expect(await send("GET", blobHex(ref) + query)).toMatchObject({ status: 404, body: { code: "BLOB_MISSING" } });
  expect(await send("PUT", blobHex(ref) + query, bytes)).toEqual({ status: 200, body: { ...identity, ok: true } });
  expect(await send("PUT", blobHex(ref) + query, bytes)).toMatchObject({ status: 200 });
  expect((await ask([ref])).body.missing).toEqual([]);
  expect((await send("GET", blobHex(ref) + fenced)).status).toBe(409);
  expect(Buffer.from(await (await fetch(`${origin}/api/sync/blobs/${blobHex(ref)}`)).arrayBuffer()).equals(bytes)).toBe(true);
});

test("the first clone accepts a data directory that already holds blobs, and nothing else", async () => {
  await blobsOf("a").write(picture());
  await client("a");
  fs.mkdirSync(path.join(temp, "b", "backups"), { recursive: true });
  await expect(client("b")).rejects.toThrow(/empty data directory/);
});
