// Acceptance judge for the data path of image nodes (design: .kiro/specs/image-node/design.md, sections 1 to 8 and 12).
// Owned by the orchestrator. One remote and two devices run as separate processes on temp dirs and the
// disposable Neo4j; a proxy between each device and the remote counts what crosses it.
// Usage: M3E_TEST_NEO4J_BOLT=bolt://127.0.0.1:7688 node image_blob_judge.mjs <beta dir>
import { execFile, spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { promisify } from "node:util";

const BETA = path.resolve(process.argv[2] ?? ".");
const require = createRequire(path.join(BETA, "package.json"));
const dist = (file) => require(path.join(BETA, "dist", file));
const sharp = require("sharp");
const { diffState } = dist("shared/map_changes.js");
const { toSnapshot } = dist("shared/record_model/to_snapshot.js");
const { RecordWorkspaceStore } = dist("node/record_store/store.js");
const { Neo4jDurability, neo4jConnectionFromEnv } = dist("node/record_store/neo4j_durability.js");
const { Client } = require("@modelcontextprotocol/sdk/client/index.js");
const { StdioClientTransport } = require("@modelcontextprotocol/sdk/client/stdio.js");

const WS = "ws_image_judge";
const EXT = "m3e:nodeType:image";
const LIMIT = 15 * 1024 * 1024;
const root = fs.mkdtempSync(path.join(os.tmpdir(), "m3e-image-judge-"));
const results = [];
const servers = new Set();
const proxies = new Set();
const storeNames = [];
process.env.M3E_LOCAL_STORE_SUFFIX = "data-dir";

function check(id, ok, detail = "") {
  results.push({ id, ok: !!ok });
  console.log(`${ok ? "PASS" : "FAIL"} ${id} ${detail}`);
}
const brief = (value) => JSON.stringify(value)?.slice(0, 240);
const sha = (bytes) => `sha256:${createHash("sha256").update(bytes).digest("hex")}`;
const hex = (ref) => String(ref).slice(7);
const noise = (width, height, format, seed = 1) => {
  // Noise does not compress, so the file is large enough to tell a reference from the bytes.
  const raw = Buffer.alloc(width * height * 3);
  let x = seed * 2654435761 >>> 0;
  for (let i = 0; i < raw.length; i += 1) { x = (x * 1664525 + 1013904223) >>> 0; raw[i] = x >>> 24; }
  return sharp(raw, { raw: { width, height, channels: 3 } })[format]().toBuffer();
};

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once("error", reject);
    probe.listen(0, () => { const { port } = probe.address(); probe.close(() => resolve(port)); });
  });
}

async function start(name, env, port) {
  port ??= await freePort();
  const full = {
    ...process.env, M3E_FORBID_LIVE_DATA: "1", M3E_PORT: String(port), M3E_WORKSPACE_ID: WS,
    M3E_OPEN_BROWSER: "0", M3E_CLOUD_SYNC: "0", M3E_AUTO_SYNC: "0", M3E_SKIP_SAMPLE_GENERATION: "1", M3E_DB_FILE: "data.sqlite",
  };
  for (const key of Object.keys(full)) if (/^M3E_(SYNC_REMOTE|NEO4J_|RECORD_STORE$)/.test(key)) delete full[key];
  Object.assign(full, env);
  fs.mkdirSync(full.M3E_DATA_DIR, { recursive: true });
  const child = spawn(process.execPath, [path.join(BETA, "dist/node/start_viewer.js")], { cwd: BETA, env: full, stdio: ["ignore", "pipe", "pipe"] });
  const log = [];
  child.stdout.on("data", (chunk) => log.push(String(chunk)));
  child.stderr.on("data", (chunk) => log.push(String(chunk)));
  const base = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 60_000;
  for (;;) {
    if (child.exitCode !== null) throw new Error(`${name} exited ${child.exitCode}: ${log.join("").slice(-2000)}`);
    try { if ((await fetch(`${base}/api/maps`)).status === 200) break; } catch { /* not listening yet */ }
    if (Date.now() > deadline) throw new Error(`${name} did not start: ${log.join("").slice(-2000)}`);
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  const server = { name, base, port, child, log, dir: full.M3E_DATA_DIR };
  servers.add(server);
  return server;
}

function stop(server) {
  servers.delete(server);
  if (server.child.exitCode !== null) return Promise.resolve();
  return new Promise((resolve) => { server.child.once("exit", resolve); server.child.kill("SIGTERM"); });
}

/** Forwards to the remote and records every request. `old` answers like a remote that lacks the blob routes. */
async function proxyTo(target) {
  const seen = [];
  const proxy = { seen, old: false, target };
  const server = http.createServer((req, res) => {
    const entry = { method: req.method, path: req.url.split("?")[0], sent: 0, received: 0, status: 0 };
    seen.push(entry);
    if (proxy.old && entry.path.startsWith("/api/sync/blobs")) {
      req.resume();
      req.on("end", () => { entry.status = 404; res.writeHead(404, { "Content-Type": "application/json" }); res.end('{"error":"Not found."}'); });
      return;
    }
    const upstream = http.request(new URL(req.url, proxy.target), { method: req.method, headers: { ...req.headers, host: new URL(proxy.target).host } }, (answer) => {
      entry.status = answer.statusCode;
      res.writeHead(answer.statusCode, answer.headers);
      answer.on("data", (chunk) => { entry.received += chunk.length; });
      answer.pipe(res);
    });
    upstream.on("error", () => { res.destroy(); });
    req.on("data", (chunk) => { entry.sent += chunk.length; });
    req.pipe(upstream);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  proxy.base = `http://127.0.0.1:${server.address().port}`;
  proxy.close = () => { server.closeAllConnections(); return new Promise((resolve) => server.close(resolve)); };
  proxy.take = () => seen.splice(0);
  proxies.add(proxy);
  return proxy;
}

async function call(base, method, route, body) {
  const response = await fetch(base + route, { method, headers: body === undefined ? {} : { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await response.text();
  let parsed = text;
  try { parsed = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
  return { status: response.status, body: parsed };
}
const upload = async (server, bytes, type = "image/png") => {
  const response = await fetch(`${server.base}/api/blobs`, { method: "POST", headers: { "Content-Type": type }, body: bytes });
  return { status: response.status, body: await response.json().catch(() => null) };
};
const blob = async (server, ref) => {
  const response = await fetch(`${server.base}/api/blobs/${hex(ref)}`);
  return { status: response.status, headers: response.headers, bytes: Buffer.from(await response.arrayBuffer()) };
};
const onDisk = (server, ref) => fs.existsSync(path.join(server.dir, "blobs", "sha256", hex(ref).slice(0, 2), hex(ref).slice(2)));
const status = async (server) => (await call(server.base, "GET", "/api/sync/local/status")).body;
const push = (server) => call(server.base, "POST", "/api/sync/local/push");
const pull = (server) => call(server.base, "POST", "/api/sync/local/pull");
const conflictsOf = async (server) => { const { body } = await call(server.base, "GET", "/api/sync/local/conflicts"); return Array.isArray(body) ? body : body?.conflicts ?? body?.items ?? []; };
const getMap = async (server, id) => (await call(server.base, "GET", `/api/maps/${id}`)).body;
const byText = (map, text) => Object.values(map?.state?.nodes ?? {}).find((node) => node.text === text);

const node = (id, parentId, children, text) => ({ id, parentId, children, nodeType: "text", text, collapsed: false, details: "", note: "", attributes: {}, link: "" });
/** The attributes of an image node from an upload answer; `change` overrides or, with undefined, removes a field. */
const imageAttributes = (meta, change = {}) => {
  const fields = { blob: meta.blob, width: meta.width, height: meta.height, mime: meta.mime, thumb: meta.thumb ?? undefined, ...change };
  return Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined).map(([key, value]) => [`${EXT}/${key}`, value]));
};
/** One Command that turns a node of map m1 into an image node, the way the viewer sends it. */
async function setImage(server, id, attributes, commandId = randomUUID()) {
  const before = (await getMap(server, "m1")).state;
  const after = structuredClone(before);
  Object.assign(after.nodes[id], { nodeType: "image", extensions: [`${EXT}@1`], attributes });
  return call(server.base, "POST", "/api/maps/m1/commands", { commandId, actor: { kind: "human", id: "judge" }, intent: "edit", changes: diffState(before, after) });
}

async function mcp(server, work) {
  const client = new Client({ name: "judge", version: "1" });
  await client.connect(new StdioClientTransport({
    command: process.execPath, args: [path.join(BETA, "dist/node/start_mcp.js")], cwd: root, stderr: "pipe",
    env: { PATH: process.env.PATH, HOME: root, M3E_API_URL: server.base },
  }));
  try {
    const tool = async (name, args) => {
      try {
        const answer = await client.callTool({ name, arguments: args });
        return { error: answer.isError === true || answer.structuredContent?.ok === false, body: answer.structuredContent, text: JSON.stringify(answer) };
      } catch (error) {
        return { error: true, body: null, text: String(error.message) };
      }
    };
    const entered = await tool("m3e_context", { action: "enter", target: "m3e://maps/m1" });
    await work(tool, entered.body?.context_id);
  } finally {
    await client.close();
  }
}

async function main() {
  const connection = neo4jConnectionFromEnv(process.env, "M3E_TEST_NEO4J");
  if (!connection || /:7687\b/.test(connection.uri)) throw new Error("needs M3E_TEST_NEO4J_BOLT on the disposable Neo4j (not port 7687).");
  const neo4j = {
    M3E_NEO4J_BOLT: connection.uri, M3E_LOCAL_STORE_SUFFIX: "data-dir",
    ...(connection.user ? { M3E_NEO4J_USER: connection.user, M3E_NEO4J_PASSWORD: connection.password ?? "" } : {}),
    ...(connection.database ? { M3E_NEO4J_DATABASE: connection.database } : {}),
  };
  const remoteStore = `remote-${randomUUID()}`;
  storeNames.push(remoteStore);
  await RecordWorkspaceStore.createInNeo4j(connection, remoteStore, toSnapshot(WS, [], { now: "2026-12-22T00:00:00.000Z" }));
  const remoteEnv = { M3E_DATA_DIR: path.join(root, "remote"), M3E_RECORD_STORE: remoteStore, ...neo4j };
  let remote = await start("remote", remoteEnv);
  const names = ["n0", "n1", "n2", "n3", "n4", "n5", "n6"];
  const seeded = await call(remote.base, "POST", "/api/maps/m1", { version: 1, savedAt: new Date().toISOString(), state: {
    rootId: "r", nodes: { r: node("r", null, names, "Judge"), ...Object.fromEntries(names.map((id) => [id, node(id, "r", [], id)])) }, links: {} } });
  if (seeded.status !== 200) throw new Error(`seed: ${seeded.status} ${brief(seeded.body)}`);
  const [toA, toB] = [await proxyTo(remote.base), await proxyTo(remote.base)];
  const [A, B] = await Promise.all([start("A", { M3E_DATA_DIR: path.join(root, "A"), M3E_SYNC_REMOTE: toA.base, ...neo4j }), start("B", { M3E_DATA_DIR: path.join(root, "B"), M3E_SYNC_REMOTE: toB.base, ...neo4j })]);
  const [large, second, small, offline] = await Promise.all([noise(1200, 800, "png"), noise(900, 1100, "png", 2), noise(300, 200, "png", 3), noise(640, 640, "png", 4)]);

  // Accepting and serving (5.1 to 5.4)
  const up = await upload(A, large);
  const meta = up.body ?? {};
  check("ACCEPT", up.status === 200 && meta.blob === sha(large) && meta.width === 1200 && meta.height === 800 && meta.mime === "image/png" && meta.bytes === large.length, brief(up));
  const original = await blob(A, meta.blob);
  check("SERVE", original.status === 200 && original.bytes.equals(large) && original.headers.get("content-type") === "image/png"
    && /immutable/.test(original.headers.get("cache-control")) && original.headers.get("x-content-type-options") === "nosniff"
    && original.headers.get("cross-origin-resource-policy") === "same-origin", brief(Object.fromEntries(original.headers)));
  const thumb = meta.thumb ? await blob(A, meta.thumb) : null;
  const thumbMeta = thumb?.status === 200 ? await sharp(thumb.bytes).metadata() : {};
  check("THUMB", thumbMeta.format === "webp" && thumbMeta.width === 480 && thumbMeta.height === 320 && sha(thumb.bytes) === meta.thumb, brief({ w: thumbMeta.width, h: thumbMeta.height, bytes: thumb?.bytes.length }));
  const plain = await upload(A, small);
  check("NO-THUMB", plain.status === 200 && plain.body.thumb === undefined, brief(plain));
  const refused = {
    svg: await upload(A, Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>'), "image/svg+xml"),
    gif: await upload(A, await noise(20, 20, "gif"), "image/gif"),
    disguised: await upload(A, Buffer.from("not an image")),
    cut: await upload(A, (await noise(400, 400, "jpeg")).subarray(0, 20_000), "image/jpeg"),
    big: await upload(A, Buffer.concat([large, Buffer.alloc(LIMIT)])),
    type: await upload(A, small, "text/plain"),
  };
  check("REFUSE", refused.svg.status === 415 && refused.gif.status === 415 && refused.disguised.status === 415 && refused.cut.status === 422
    && refused.big.status === 413 && refused.big.body?.limitBytes === LIMIT && refused.type.status === 415, brief(Object.fromEntries(Object.entries(refused).map(([key, value]) => [key, `${value.status} ${value.body?.code}`]))));

  // The record check (1.1, 1.2, 1.4)
  const wrong = [];
  for (const change of [{ blob: undefined }, { width: "1200" }, { mime: "image/gif" }, { blob: meta.blob.toUpperCase() }]) wrong.push((await setImage(A, "n0", imageAttributes(meta, change))).status);
  const right = await setImage(A, "n0", imageAttributes(meta));
  const stored = (await getMap(A, "m1")).state.nodes.n0;
  check("FIELDS", wrong.every((code) => code === 400) && right.status === 200 && stored.attributes[`${EXT}/width`] === 1200 && stored.attributes[`${EXT}/blob`] === meta.blob, `wrong=${wrong} right=${right.status} ${brief(right.status === 200 ? "" : right.body)}`);

  // Push: the blob goes first, the Command carries only the reference (6.1 to 6.3)
  const before = { node: (await getMap(remote, "m1")).state.nodes.n0.nodeType, blob: (await blob(remote, meta.blob)).status };
  check("BEFORE-PUSH", before.node === "text" && before.blob === 404, brief(before));
  toA.take();
  const pushed = await push(A);
  const crossed = toA.take();
  const puts = crossed.map((entry, index) => ({ ...entry, index })).filter((entry) => entry.method === "PUT" && entry.path.startsWith("/api/sync/blobs/"));
  const sent = crossed.map((entry, index) => ({ ...entry, index })).filter((entry) => entry.path === "/api/sync/push");
  check("PUSH", pushed.status === 200 && (await getMap(remote, "m1")).state.nodes.n0.nodeType === "image" && (await blob(remote, meta.blob)).bytes.equals(large) && (await blob(remote, meta.thumb)).status === 200, brief(pushed));
  check("ORDER", puts.length === 2 && sent.length === 1 && puts.every((entry) => entry.index < sent[0].index), brief(crossed.map((entry) => `${entry.method} ${entry.path.slice(0, 22)}`)));
  check("SMALL-COMMAND", sent[0]?.sent < 20_000 && large.length > 1_000_000, `command=${sent[0]?.sent} image=${large.length}`);

  // Pull and clone carry no bytes; a blob is fetched once, when it is asked for (5.5, 6.4, 6.6)
  toB.take();
  await pull(B);
  const pulled = toB.take();
  const clone = await fetch(`${remote.base}/api/sync/clone`).then((response) => response.arrayBuffer());
  check("PULL", (await getMap(B, "m1")).state.nodes.n0.nodeType === "image" && !pulled.some((entry) => entry.path.includes("blobs")) && !onDisk(B, meta.blob) && clone.byteLength < 200_000, `clone=${clone.byteLength} requests=${pulled.length}`);
  toB.take();
  const together = await Promise.all(Array.from({ length: 6 }, () => blob(B, meta.blob)));
  const again = await blob(B, meta.blob);
  const asked = toB.take().filter((entry) => entry.path.startsWith("/api/sync/blobs/"));
  check("LAZY", together.every((answer) => answer.status === 200 && answer.bytes.equals(large)) && again.status === 200 && asked.length === 1 && onDisk(B, meta.blob), `remote asked ${asked.length} time(s)`);

  // The remote does not confirm a Command whose blob it lacks, and a retry after the upload succeeds (6.2)
  const other = { blob: sha(second), width: 900, height: 1100, mime: "image/png" };
  const commandId = randomUUID();
  const early = await setImage(remote, "n1", imageAttributes(other), commandId);
  const after = await upload(remote, second);
  const retried = await setImage(remote, "n1", imageAttributes(other), commandId);
  check("REMOTE-CHECK", early.status >= 400 && early.status < 500 && after.status === 200 && retried.status === 200, `first=${early.status} ${brief(early.body?.error ?? early.body)} retry=${retried.status}`);

  // Neither side has the blob: that Command becomes a conflict with a reason, the others go through
  const ghost = await setImage(A, "n2", imageAttributes({ ...other, blob: sha(Buffer.from("nowhere")) }));
  const tiny = (await upload(A, small)).body;
  const normal = await setImage(A, "n3", imageAttributes(tiny));
  const mixed = await push(A);
  const listed = await conflictsOf(A);
  const there = (await getMap(remote, "m1")).state.nodes;
  check("MISSING", ghost.status === 200 && normal.status === 200 && mixed.status === 200 && there.n2.nodeType === "text" && there.n3.nodeType === "image" && listed.length === 1 && /画像/.test(JSON.stringify(listed)), brief({ mixed: mixed.body, listed }));

  // The routes between device and remote (fence, device refusal)
  const identity = (await call(remote.base, "GET", "/api/sync/clone")).body;
  const fence = { workspaceId: identity.workspaceId, historyId: identity.historyId, epoch: identity.epoch };
  const ask = (server, body) => call(server.base, "POST", "/api/sync/blobs/missing", body);
  const known = await ask(remote, { ...fence, blobs: [meta.blob, sha(Buffer.from("nowhere"))] });
  const fenced = await ask(remote, { ...fence, historyId: "another", blobs: [meta.blob] });
  const device = await ask(A, { ...fence, blobs: [meta.blob] });
  const lied = await fetch(`${remote.base}/api/sync/blobs/${"0".repeat(64)}?${new URLSearchParams({ ...fence, epoch: String(fence.epoch) })}`, { method: "PUT", headers: { "Content-Type": "image/png" }, body: small });
  check("SYNC-ROUTES", known.status === 200 && brief(known.body.missing) === brief([sha(Buffer.from("nowhere"))]) && fenced.status === 409 && fenced.body.code === "FENCED" && device.status === 409 && device.body.code === "LOCAL_MODE" && lied.status === 422,
    `missing=${brief(known.body)} fenced=${fenced.status} device=${device.status} lied=${lied.status}`);

  // A remote that lacks the routes: the Command stays, nothing is lost, the reason is readable
  const later = await upload(A, offline);
  await setImage(A, "n4", imageAttributes(later.body));
  const waiting = (await status(A)).unsent;
  toA.old = true;
  const toOld = await push(A);
  const kept = (await status(A)).unsent;
  toA.old = false;
  check("OLD-REMOTE", waiting >= 1 && toOld.status >= 400 && JSON.stringify(toOld.body).includes("REMOTE_NEEDS_UPDATE") && kept === waiting && (await conflictsOf(A)).length === 1, `${toOld.status} ${brief(toOld.body)} unsent ${waiting}->${kept}`);

  // Offline (6.6): what the device holds is shown, what it lacks is told apart, edits wait for the remote
  const [remotePort] = [remote.port];
  await stop(remote);
  const held = await blob(B, meta.blob);
  const lacking = await blob(B, sha(second));
  const quiet = await noise(700, 500, "jpeg", 5);
  const offlineUpload = await upload(A, quiet, "image/jpeg");
  const offlineCommand = await setImage(A, "n5", imageAttributes(offlineUpload.body ?? {}));
  const failed = await push(A);
  check("OFFLINE", held.status === 200 && lacking.status === 503 && offlineUpload.status === 200 && offlineCommand.status === 200 && failed.status >= 400 && (await status(A)).unsent >= 2, `held=${held.status} lacking=${lacking.status} push=${failed.status}`);
  remote = await start("remote", remoteEnv, remotePort);
  const resumed = await push(A);
  const back = (await getMap(remote, "m1")).state.nodes;
  check("RESUME", resumed.status === 200 && (await status(A)).unsent === 0 && back.n4.nodeType === "image" && back.n5.nodeType === "image" && (await blob(remote, sha(quiet))).status === 200 && (await blob(B, sha(second))).status === 200, brief(resumed));

  // The remote lost a blob the device still holds, as after a restore without it (design 7). The remote stops at the
  // refused Command: the next one needs the node it creates, and a remembered refusal would never be lifted.
  const gone = (await upload(A, await noise(420, 300, "png", 8))).body;
  await setImage(A, "n1", imageAttributes(gone));
  const first2 = await push(A);
  fs.rmSync(path.join(remote.dir, "blobs", "sha256", hex(gone.blob).slice(0, 2), hex(gone.blob).slice(2)));
  const ground = (await getMap(remote, "m1")).state;
  const withImage = structuredClone(ground);
  withImage.nodes.x1 = { ...node("x1", "r", [], "x1"), nodeType: "image", extensions: [`${EXT}@1`], attributes: imageAttributes(gone) };
  withImage.nodes.r.children.push("x1");
  const withChild = structuredClone(withImage);
  withChild.nodes.x2 = node("x2", "x1", [], "x2");
  withChild.nodes.x1.children.push("x2");
  const commands = [[ground, withImage], [withImage, withChild]].map(([before, after]) => {
    const id = randomUUID();
    return { commandId: id, mapId: "m1", baseSeq: 0, command: { commandId: id, actor: { kind: "human", id: "judge" }, intent: "edit", changes: diffState(before, after) } };
  });
  const send = () => call(remote.base, "POST", "/api/sync/push", { ...fence, commands });
  const halted = await send();
  await setImage(A, "n2", imageAttributes(gone));
  const resent = await push(A);
  const healed = (await getMap(remote, "m1")).state.nodes.n2.nodeType;
  const whole = await send();
  check("LOST", first2.status === 200 && halted.body?.results?.length === 1 && halted.body.results[0].code === "BLOB_MISSING" && resent.status === 200 && healed === "image" && (await blob(remote, gone.blob)).status === 200
    && (await conflictsOf(A)).length === 1 && whole.body?.results?.length === 2 && whole.body.results.every((item) => item.status === "committed"), brief({ halted: halted.body?.results, resent: resent.body, healed, whole: whole.body?.results }));

  // MCP on the device of the AI agent (7.2, 7.3): paths in, one Command out
  const files = path.join(root, "parts");
  fs.mkdirSync(files);
  const paths = { hub: path.join(files, "AS028 hub.png"), nose: path.join(files, "nose.jpeg"), text: path.join(files, "notes.png") };
  fs.writeFileSync(paths.hub, await noise(1000, 700, "png", 6));
  fs.writeFileSync(paths.nose, await noise(320, 240, "jpeg", 7));
  fs.writeFileSync(paths.text, "not an image");
  await mcp(A, async (tool, context_id) => {
    const count = async () => Object.keys((await getMap(A, "m1")).state.nodes).length;
    const [startCount, startUnsent] = [await count(), (await status(A)).unsent];
    const made = await tool("m3e_create", { kind: "images", context_id, images: [{ path: paths.hub }, { path: paths.nose, text: "ノーズコーン", attributes: { "judge:part": "yes" } }] });
    const now = await getMap(A, "m1");
    const [hub, nose] = [byText(now, "AS028 hub"), byText(now, "ノーズコーン")];
    const children = now.state.nodes.r.children;
    check("MCP-IMAGES", !made.error && hub?.nodeType === "image" && nose?.nodeType === "image" && hub.attributes[`${EXT}/width`] === 1000 && hub.attributes[`${EXT}/blob`] === sha(fs.readFileSync(paths.hub)) && !!hub.attributes[`${EXT}/thumb`]
      && nose.attributes[`${EXT}/mime`] === "image/jpeg" && nose.attributes["judge:part"] === "yes" && children.indexOf(nose.id) === children.indexOf(hub.id) + 1 && (await status(A)).unsent === startUnsent + 1, `${made.text.slice(0, 300)}`);
    const bad = await tool("m3e_create", { kind: "images", context_id, images: [{ path: paths.nose }, { path: paths.text }] });
    const relative = await tool("m3e_create", { kind: "images", context_id, images: [{ path: "parts/nose.jpeg" }] });
    const absent = await tool("m3e_create", { kind: "images", context_id, images: [{ path: path.join(files, "absent.png") }] });
    check("MCP-REFUSE", bad.error && bad.text.includes("notes.png") && relative.error && absent.error && absent.text.includes("absent.png") && (await count()) === startCount + 2 && (await status(A)).unsent === startUnsent + 1, `${bad.text.slice(0, 200)}`);
    const structure = { roots: ["top"], nodes: [
      { id: "top", title: "Assembly", parent: null, children: ["hub", "nose"] },
      { id: "hub", title: "共用ハブ", parent: "top", children: [], image: { path: paths.hub } },
      { id: "nose", title: "ノーズ", parent: "top", children: [], image: { path: paths.nose } },
    ], links: [{ source: "nose", target: "hub", relation_type: "m3e:consist-of", direction: "forward" }] };
    const graph = await tool("m3e_create", { kind: "import_structure", context_id, import_key: "judge-structure", structure });
    const built = await getMap(A, "m1");
    const shared = byText(built, "共用ハブ");
    check("MCP-STRUCTURE", !graph.error && shared?.nodeType === "image" && shared.attributes[`${EXT}/blob`] === hub?.attributes[`${EXT}/blob`] && Object.values(built.state.links).some((link) => link.targetNodeId === shared.id && link.relationType === "m3e:consist-of"), graph.text.slice(0, 300));
  });
  const fromMcp = await push(A);
  check("MCP-PUSH", fromMcp.status === 200 && byText(await getMap(remote, "m1"), "共用ハブ")?.nodeType === "image" && (await blob(remote, sha(fs.readFileSync(paths.hub)))).status === 200, brief(fromMcp));

  // The cost of one image does not depend on how many blobs there are (6.5, 8.5)
  const one = async (label, seed) => {
    const bytes = await noise(200, 150, "png", seed);
    const uploaded = await upload(A, bytes);
    await setImage(A, "n6", imageAttributes(uploaded.body));
    await status(A);
    toA.take();
    const answer = await push(A);
    const entries = toA.take().filter((entry) => entry.path.startsWith("/api/sync/"));
    return { label, ok: answer.status === 200, requests: entries.length, sent: entries.reduce((sum, entry) => sum + entry.sent, 0), received: entries.reduce((sum, entry) => sum + entry.received, 0), bytes: bytes.length };
  };
  const few = await one("few", 100);
  const crowd = await Promise.all(Array.from({ length: 500 }, (_, i) => sharp({ create: { width: 1 + (i % 25), height: 1 + Math.floor(i / 25), channels: 3, background: { r: i % 256, g: i >> 8, b: 7 } } }).png().toBuffer()));
  for (let i = 0; i < crowd.length; i += 25) await Promise.all(crowd.slice(i, i + 25).flatMap((bytes) => [upload(A, bytes), upload(remote, bytes)]));
  const many = await one("many", 101);
  check("COST", few.ok && many.ok && few.requests === many.requests && Math.abs((many.sent - many.bytes) - (few.sent - few.bytes)) < 512 && Math.abs(many.received - few.received) < 512, brief({ few, many }));

  // The periodic export copies each blob once (5.7)
  const run = promisify(execFile);
  const target = path.join(root, "export");
  const toExport = await proxyTo(remote.base);
  const copy = async () => { toExport.take(); await run(process.execPath, [path.join(BETA, "dist/node/sync/remote_backup_cli.js"), toExport.base, target]); return toExport.take().filter((entry) => /blobs\/[0-9a-f]{64}/.test(entry.path)).length; };
  const [first, repeat] = [await copy(), await copy()];
  const copied = path.join(target, "blobs", "sha256", hex(meta.blob).slice(0, 2), hex(meta.blob).slice(2));
  check("EXPORT", first > 0 && first < 100 && repeat === 0 && fs.existsSync(copied) && fs.readFileSync(copied).equals(large), `first=${first} repeat=${repeat}`);

  // A new device may already have a blob folder (3.4 of the tasks)
  const C = path.join(root, "C");
  fs.cpSync(path.join(root, "B", "blobs"), path.join(C, "blobs"), { recursive: true });
  const fresh = await start("C", { M3E_DATA_DIR: C, M3E_SYNC_REMOTE: remote.base, ...neo4j });
  check("CLONE", (await getMap(fresh, "m1")).state.nodes.n0.nodeType === "image" && (await blob(fresh, meta.blob)).status === 200);
}

const began = Date.now();
try {
  await main();
} catch (error) {
  check("RUN", false, error.stack);
} finally {
  const logs = [...servers].map((server) => [server.name, server.log.join("").slice(-1500)]);
  for (const server of [...servers]) await stop(server);
  for (const proxy of proxies) await proxy.close();
  const failed = results.filter((result) => !result.ok);
  try {
    const connection = neo4jConnectionFromEnv(process.env, "M3E_TEST_NEO4J");
    if (connection && !/:7687\b/.test(connection.uri)) {
      for (const name of storeNames) await Neo4jDurability.drop(connection, name);
      await dist("node/sync/local.js").dropDevicesUnder(connection, root);
    }
  } catch (error) {
    console.error(`cleanup: ${error instanceof Error ? error.message : error}`);
  }
  if (failed.length) for (const [name, log] of logs) console.log(`--- ${name}\n${log}`);
  else fs.rmSync(root, { recursive: true, force: true });
  console.log(`\n${results.length - failed.length}/${results.length} passed in ${Math.round((Date.now() - began) / 1000)} s${failed.length ? `; kept ${root}` : ""}`);
  process.exitCode = failed.length ? 1 : 0;
}
