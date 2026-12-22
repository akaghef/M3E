// Image files through the whole MCP path in one process: the connection on the AI agent's device,
// HTTP, the blob store and the service on a temporary map.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import fs from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { handleBlobHttp } from "../../src/node/blob/blob_http";
import { BlobStore } from "../../src/node/blob/blob_store";
import { createM3eMcpServer } from "../../src/node/mcp_server";
import { M3eMcpService } from "../../src/node/mcp_service";
import { RapidMvpModel } from "../../src/node/rapid_mvp";
import { MAX_BLOB_BYTES } from "../../src/shared/blob_ref";
import { readImage } from "../../src/shared/image_node";
import type { TreeNode } from "../../src/shared/types";

type Values = Record<string, any>;
const MAP = "images";
const SERVER_LACKS_IT = "IMAGE_MISSING";

let dir: string;
let blobs: BlobStore;
let service: M3eMcpService;
let onSaved: ReturnType<typeof vi.fn>;
let server: http.Server;
let app: ReturnType<typeof createM3eMcpServer>;
let client: Client;
let context: string;
let uploads: number;
let acceptsImages: boolean;
/** The arguments that reached the service. */
let calls: Values[];

const file = (name: string) => path.join(dir, "files", name);
const picture = (width: number, height: number, color = "#345") => sharp({ create: { width, height, channels: 3, background: color } });
const state = () => RapidMvpModel.loadFromSqlite(path.join(dir, "data.sqlite"), MAP).state;
const children = (): TreeNode[] => state().nodes[state().rootId]!.children.map((id) => state().nodes[id]!);
const uri = (node: TreeNode) => `m3e://maps/${MAP}/nodes/${node.id}`;

async function create(args: Values): Promise<{ failed: boolean; text: string; result: Values }> {
  const answer = await client.callTool({ name: "m3e_create", arguments: { context_id: context, ...args } });
  const text = (answer.content as Array<{ text: string }>).map((part) => part.text).join("\n");
  expect(text + JSON.stringify((answer.structuredContent as Values)?.error ?? "")).not.toMatch(/[0-9a-f]{64}|\bn_\d/);
  return { failed: answer.isError === true, text, result: answer.structuredContent as Values };
}

beforeEach(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "m3e-mcp-images-"));
  fs.mkdirSync(path.join(dir, "files", "folder.png"), { recursive: true });
  await picture(1000, 500).png().toFile(file("ハブ.png"));
  await picture(60, 90, "#a53").jpeg().toFile(file("nose.jpg"));
  fs.writeFileSync(file("notes.png"), "not a picture");
  fs.writeFileSync(file("cut.png"), fs.readFileSync(file("ハブ.png")).subarray(0, 200));
  fs.writeFileSync(file("huge.png"), "");
  fs.truncateSync(file("huge.png"), MAX_BLOB_BYTES + 1);

  const dbPath = path.join(dir, "data.sqlite");
  new RapidMvpModel("Glider").saveToSqlite(dbPath, MAP);
  blobs = new BlobStore(path.join(dir, "blobs"));
  onSaved = vi.fn();
  service = new M3eMcpService({ dbPath: () => dbPath, feedbackDir: () => path.join(dir, "feedback"), onSaved, blobs: () => blobs });
  uploads = 0;
  acceptsImages = true;
  calls = [];
  server = http.createServer(async (req, res) => {
    if (acceptsImages && req.url === "/api/blobs") uploads += 1;
    if (acceptsImages && await handleBlobHttp(req, res, { store: blobs })) return;
    if (req.url !== "/api/mcp/call") { req.resume(); res.writeHead(404).end("Not found"); return; }
    let body = "";
    for await (const chunk of req) body += chunk;
    const call = JSON.parse(body) as { name: string; arguments: Values };
    if (call.name === "m3e_create") calls.push(call.arguments);
    const result = await service.callAsync(call.name, call.arguments);
    res.writeHead(result.ok ? 200 : 400, { "content-type": "application/json" }).end(JSON.stringify(result));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  app = createM3eMcpServer({ apiUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}` });
  client = new Client({ name: "image files test", version: "1" });
  const [near, far] = InMemoryTransport.createLinkedPair();
  await app.server.connect(far);
  await client.connect(near);
  const entered = await client.callTool({ name: "m3e_context", arguments: { action: "enter", target: `m3e://maps/${MAP}` } });
  context = (entered.structuredContent as Values).context_id;
});

afterEach(async () => {
  await app.close();
  await client.close();
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  fs.rmSync(dir, { recursive: true, force: true });
});

test("files become image nodes in the order given, in one commit, and each file is sent once", async () => {
  const made = await create({ kind: "images", command_id: "three", images: [
    { path: file("nose.jpg"), text: "先端", attributes: { "misc:maker": "team", "m3e:nodeType:image/width": "7" } },
    { path: file("ハブ.png") },
    { path: file("nose.jpg") },
  ] });
  expect(made).toMatchObject({ failed: false, result: { committed: true, changed: { created: 3 } } });
  expect(children().map((node) => node.text)).toEqual(["先端", "ハブ", "nose"]);
  const [nose, hub, again] = children().map((node) => readImage(node)!);
  expect(nose).toMatchObject({ width: 60, height: 90, mime: "image/jpeg" });
  expect(nose!.thumb).toBeUndefined();
  expect(hub).toMatchObject({ width: 1000, height: 500, mime: "image/png", thumb: expect.stringMatching(/^sha256:/) });
  expect(again!.blob).toBe(nose!.blob);
  expect(await blobs.read(hub!.blob)).toEqual(fs.readFileSync(file("ハブ.png")));
  expect(children()[0]!.attributes!["misc:maker"]).toBe("team");
  expect(uploads).toBe(2);
  expect(onSaved).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(calls)).not.toContain(dir); // No path reaches the server.

  const resent = await create({ kind: "images", command_id: "three", images: [{ path: file("nose.jpg") }] });
  expect(resent).toMatchObject({ failed: false, result: { replayed: true } });
  expect(children()).toHaveLength(3);
});

test("one file that cannot be used fails the call, by name and reason, and nothing is created", async () => {
  const bad = await create({ kind: "images", images: ["nose.jpg", "folder.png", "absent.png", "huge.png", "notes.png"].map((name) => ({ path: file(name) })).concat({ path: "ハブ.png" }) });
  expect(bad.failed).toBe(true);
  expect(bad.result.error.code).toBe("IMAGE_REFUSED");
  expect(bad.text.split("\n")).toEqual([
    "Nothing was created.",
    expect.stringMatching(/folder\.png: This is not a file/),
    expect.stringMatching(/absent\.png: There is no such file/),
    expect.stringMatching(/huge\.png: The file is larger than 15 MB/),
    expect.stringMatching(/notes\.png: Only PNG, JPEG, and WebP/),
    expect.stringMatching(/^ハブ\.png: Give an absolute path/),
  ]);
  expect(uploads).toBe(0);

  const cut = await create({ kind: "images", images: [{ path: file("cut.png") }, { path: file("nose.jpg") }] });
  expect(cut.text).toBe(`Nothing was created.\n${file("cut.png")}: The image is incomplete or damaged.`);
  expect(calls).toEqual([]);
  expect(children()).toEqual([]);
});

test("an imported structure shows an Assembly that two parents use as one image node", async () => {
  const node = (id: string, parent: string | null, childIds: string[], extra: Values = {}) => ({ id, title: id, parent, children: childIds, ...extra });
  const structure = (extra: Values = {}, root: Values = {}) => ({
    roots: ["構成"],
    nodes: [
      node("構成", null, ["胴体", "尾翼", "共用ハブ"], root),
      node("胴体", "構成", [], { image: { path: file("nose.jpg") } }),
      node("尾翼", "構成", []),
      node("共用ハブ", "構成", [], { image: { path: file("ハブ.png") }, ...extra }),
    ],
    links: ["胴体", "尾翼"].map((source) => ({ source, target: "共用ハブ", relation_type: "m3e:consist-of", direction: "forward" })),
  });
  for (const refused of [structure({ node_type: "text" }), structure({}, { image: { path: file("nose.jpg") } })]) {
    expect(await create({ kind: "import_structure", import_key: "refused", structure: refused })).toMatchObject({ failed: true, result: { error: { code: "INVALID_STRUCTURE" } } });
  }
  expect(children()).toEqual([]);

  const made = await create({ kind: "import_structure", import_key: "glider", structure: structure({ extensions: ["m3e:nodeType:money@1"] }) });
  expect(made.failed).toBe(false);
  const nodes = Object.values(state().nodes);
  const hubs = nodes.filter((item) => item.text === "共用ハブ");
  expect(hubs).toHaveLength(1);
  expect(hubs[0]!.extensions).toEqual(["m3e:nodeType:image@1", "m3e:nodeType:money@1"]);
  expect(readImage(hubs[0]!)).toMatchObject({ width: 1000 });
  // The order of the relation edges is not part of the result.
  expect(new Set(Object.values(state().links!).map((link) => `${state().nodes[link.sourceNodeId]!.text} ${link.targetNodeId} ${link.relationType}`)))
    .toEqual(new Set(["胴体", "尾翼"].map((parent) => `${parent} ${hubs[0]!.id} m3e:consist-of`)));
});

test("an image goes beneath an image node, and beneath an alias it is refused", async () => {
  await create({ kind: "images", images: [{ path: file("ハブ.png") }] });
  const hub = children()[0]!;
  expect((await create({ kind: "images", target: uri(hub), images: [{ path: file("nose.jpg") }] })).failed).toBe(false);
  expect(state().nodes[hub.id]!.children).toHaveLength(1);
  const model = RapidMvpModel.loadFromSqlite(path.join(dir, "data.sqlite"), MAP);
  const alias = model.addAlias(model.state.rootId, hub.id);
  model.saveToSqlite(path.join(dir, "data.sqlite"), MAP);
  service.notifyMapChanged(MAP);
  await client.callTool({ name: "m3e_get", arguments: { kind: "state", context_id: context } });
  expect(await create({ kind: "images", target: `m3e://maps/${MAP}/nodes/${alias}`, images: [{ path: file("nose.jpg") }] })).toMatchObject({ failed: true });
});

test("the server takes only images it holds, whatever the caller says about them", async () => {
  const large = await blobs.write(await picture(1000, 500).png().toBuffer());
  const small = await blobs.write(await picture(100, 50).webp().toBuffer());
  const text = await blobs.write(Buffer.from("not an image"));
  const absent = `sha256:${"0".repeat(64)}`;
  const direct = (images: unknown[]) => service.callAsync("m3e_create", { kind: "images", context_id: context, images });
  for (const [image, code] of [
    [{ text: "a", path: file("nose.jpg") }, "INVALID_ARGUMENT"],
    [{ text: "a", blob: large, width: 1 }, "INVALID_ARGUMENT"],
    [{ text: "a", blob: absent }, SERVER_LACKS_IT],
    [{ text: "a", blob: text }, SERVER_LACKS_IT],
    [{ text: "a", blob: "large" }, SERVER_LACKS_IT],
    [{ text: "a", blob: large, thumb: absent }, SERVER_LACKS_IT],
    [{ text: "a", blob: large, thumb: large }, SERVER_LACKS_IT], // A thumbnail is at most 480 pixels.
  ] as const) {
    expect(await direct([{ text: "good", blob: small }, image])).toMatchObject({ ok: false, error: { code } });
  }
  for (const images of [[], Array.from({ length: 101 }, () => ({ text: "a", blob: small })), undefined]) {
    expect((await direct(images as unknown[])).ok).toBe(false);
  }
  expect(children()).toEqual([]);
  expect((await direct([{ text: "a", blob: large, thumb: small }])).ok).toBe(true);
  expect(readImage(children()[0]!)).toMatchObject({ blob: large, thumb: small, width: 1000, height: 500 });
});

test("an M3E app without the image routes says what to do", async () => {
  acceptsImages = false;
  const old = await create({ kind: "images", images: [{ path: file("nose.jpg") }] });
  expect(old).toMatchObject({ failed: true, text: "The local M3E app does not accept images yet. Update M3E, then retry." });
  expect(children()).toEqual([]);
});
