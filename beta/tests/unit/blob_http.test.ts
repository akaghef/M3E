import fs from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";
import sharp from "sharp";
import { MAX_BLOB_BYTES, blobHex, type BlobRef } from "../../src/shared/blob_ref";
import { handleBlobHttp, type FetchMissing } from "../../src/node/blob/blob_http";
import { blobStoreFor, type BlobStore } from "../../src/node/blob/blob_store";
import { createAppServer } from "../../src/node/start_viewer";

let server: http.Server | undefined;
let base: string;
let tempDir: string;

function expectPlain(body: unknown, code: string, extra: Record<string, unknown> = {}): void {
  expect(body).toMatchObject({ ok: false, code, error: expect.any(String), ...extra });
  expect((body as { error: string }).error).not.toMatch(/[/\\]|Vips|libpng|ENOENT|sharp/i);
}

function request(options: {
  path: string;
  method?: string;
  headers?: Record<string, string | number>;
  body?: Buffer;
  host?: string;
}): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: Buffer; error?: string }> {
  const url = new URL(options.path, base);
  return new Promise((resolve) => {
    const req = http.request({
      hostname: url.hostname,
      port: url.port,
      path: `${url.pathname}${url.search}`,
      method: options.method ?? "GET",
      headers: { host: options.host ?? url.host, ...options.headers },
    }, (res) => {
      const parts: Buffer[] = [];
      res.on("data", (part: Buffer) => parts.push(part));
      res.on("end", () => resolve({
        status: res.statusCode ?? 0,
        headers: res.headers,
        body: Buffer.concat(parts),
      }));
    });
    req.on("error", (error) => resolve({ status: 0, headers: {}, body: Buffer.alloc(0), error: error.message }));
    if (options.body) req.end(options.body);
    else req.end();
  });
}

async function json(options: Parameters<typeof request>[0]) {
  const response = await request(options);
  expect(response.error).toBeUndefined();
  return { ...response, json: JSON.parse(response.body.toString("utf8")) as unknown };
}

async function png(width = 24, height = 16): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background: { r: 10, g: 20, b: 30 } } }).png().toBuffer();
}

beforeAll(async () => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "m3e-blob-http-"));
  vi.stubEnv("M3E_DATA_DIR", tempDir);
  vi.stubEnv("M3E_RECORD_STORE", "");
  vi.stubEnv("M3E_NEO4J_BOLT", "");
  vi.stubEnv("M3E_SYNC_REMOTE", "");
  vi.stubEnv("M3E_STORE_DIR", "");
  vi.stubEnv("M3E_CLOUD_SYNC", "0");
  vi.stubEnv("M3E_ORRERY_SOURCES", "");
  vi.stubEnv("M3E_TAILSCALE_USERS", undefined);
  server = createAppServer();
  await new Promise<void>((resolve, reject) => {
    server!.once("error", reject);
    server!.listen(0, "127.0.0.1", resolve);
  });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  if (server) {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server!.close(() => resolve()));
  }
  vi.unstubAllEnvs();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

it("stores a posted image and reads it back with the cache headers", async () => {
  const bytes = await png();
  const posted = await json({
    path: "/api/blobs",
    method: "POST",
    headers: { "Content-Type": "image/png", "Content-Length": bytes.length },
    body: bytes,
  });
  expect(posted.status).toBe(200);
  expect(posted.json).toMatchObject({
    ok: true,
    width: 24,
    height: 16,
    mime: "image/png",
    bytes: bytes.length,
    blob: expect.stringMatching(/^sha256:[0-9a-f]{64}$/),
  });
  expect(posted.json).not.toHaveProperty("thumb");
  const ref = (posted.json as { blob: string }).blob;
  const got = await request({ path: `/api/blobs/${ref.slice("sha256:".length)}` });
  expect(got.error).toBeUndefined();
  expect(got.status).toBe(200);
  expect(got.headers["content-type"]).toBe("image/png");
  expect(got.headers["content-length"]).toBe(String(bytes.length));
  expect(got.headers["cache-control"]).toBe("private, max-age=31536000, immutable");
  expect(got.headers["x-content-type-options"]).toBe("nosniff");
  expect(got.headers["cross-origin-resource-policy"]).toBe("same-origin");
  expect(got.body.equals(bytes)).toBe(true);
  const hex = ref.slice("sha256:".length);
  const file = path.join(tempDir, "blobs", "sha256", hex.slice(0, 2), hex.slice(2));
  expect(fs.readFileSync(file).equals(bytes)).toBe(true);
});

it("answers the format and broken-image rows", async () => {
  const text = await json({
    path: "/api/blobs",
    method: "POST",
    headers: { "Content-Type": "text/plain" },
    body: Buffer.from("hello"),
  });
  expect(text.status).toBe(415);
  expectPlain(text.json, "UNSUPPORTED_FORMAT");

  const gif = await sharp({ create: { width: 8, height: 8, channels: 3, background: "red" } }).gif().toBuffer();
  const typed = await json({
    path: "/api/blobs",
    method: "POST",
    headers: { "Content-Type": "image/gif" },
    body: gif,
  });
  expect(typed.status).toBe(415);
  expectPlain(typed.json, "UNSUPPORTED_FORMAT");

  const jpeg = await sharp({ create: { width: 40, height: 30, channels: 3, background: "navy" } }).jpeg().toBuffer();
  const broken = await json({
    path: "/api/blobs",
    method: "POST",
    headers: { "Content-Type": "image/jpeg" },
    body: jpeg.subarray(0, Math.floor(jpeg.length * 0.7)),
  });
  expect(broken.status).toBe(422);
  expectPlain(broken.json, "BROKEN_IMAGE");
});

it("rejects a hash that is not 64 lower-case digits and rejects other methods", async () => {
  const bad = await json({ path: `/api/blobs/${"A".repeat(64)}` });
  expect(bad.status).toBe(400);
  expectPlain(bad.json, "BAD_BLOB_REF");
  const short = await json({ path: "/api/blobs/abcd" });
  expect(short.status).toBe(400);
  expectPlain(short.json, "BAD_BLOB_REF");

  const put = await json({ path: "/api/blobs", method: "PUT", body: Buffer.from("x") });
  expect(put.status).toBe(405);
  expect(put.headers.allow).toBe("POST");
  expectPlain(put.json, "METHOD_NOT_ALLOWED");

  const getCollection = await json({ path: "/api/blobs" });
  expect(getCollection.status).toBe(405);
  expect(getCollection.headers.allow).toBe("POST");

  const hex = "ab".repeat(32);
  const deleted = await json({ path: `/api/blobs/${hex}`, method: "DELETE" });
  expect(deleted.status).toBe(405);
  expect(deleted.headers.allow).toBe("GET");
  expectPlain(deleted.json, "METHOD_NOT_ALLOWED");

  const posted = await json({
    path: `/api/blobs/${hex}`,
    method: "POST",
    headers: { "Content-Type": "image/png" },
    body: await png(),
  });
  expect(posted.status).toBe(405);
  expect(posted.headers.allow).toBe("GET");
});

it("reports a missing blob with no-store and does not reset", async () => {
  const missing = await json({ path: `/api/blobs/${"cd".repeat(32)}` });
  expect(missing.status).toBe(404);
  expect(missing.headers["cache-control"]).toBe("no-store");
  expectPlain(missing.json, "BLOB_MISSING");
});

it("answers 413 for 16 MiB and 40 MiB, with and without Content-Length, and keeps the connection", async () => {
  const chunk = Buffer.alloc(256 * 1024, 7);
  async function post(total: number, withLength: boolean) {
    return new Promise<{ status: number; headers: http.IncomingHttpHeaders; body: Buffer; error?: string }>((resolve) => {
      const url = new URL("/api/blobs", base);
      let settled = false;
      let requestFinished = false;
      let failure: string | undefined;
      let response: { status: number; headers: http.IncomingHttpHeaders; body: Buffer } | undefined;
      const finish = (result: { status: number; headers: http.IncomingHttpHeaders; body: Buffer; error?: string }) => {
        if (!settled) {
          settled = true;
          resolve(result);
        }
      };
      const maybe = () => {
        if (failure) finish({ status: 0, headers: {}, body: Buffer.alloc(0), error: failure });
        else if (response && requestFinished) finish(response);
      };
      const req = http.request({
        hostname: url.hostname,
        port: url.port,
        path: "/api/blobs",
        method: "POST",
        headers: {
          "Content-Type": "image/png",
          ...(withLength ? { "Content-Length": total } : {}),
        },
      }, (res) => {
        const parts: Buffer[] = [];
        res.on("data", (part: Buffer) => parts.push(part));
        res.on("end", () => {
          response = { status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(parts) };
          maybe();
        });
      });
      req.on("error", (error) => {
        failure = error.message;
        maybe();
      });
      let sent = 0;
      const write = () => {
        while (sent < total) {
          const size = Math.min(chunk.length, total - sent);
          sent += size;
          const ok = req.write(size === chunk.length ? chunk : chunk.subarray(0, size));
          if (!ok) {
            req.once("drain", write);
            return;
          }
        }
        req.end(() => {
          requestFinished = true;
          maybe();
        });
      };
      write();
    });
  }

  for (const total of [16 * 1024 * 1024, 40 * 1024 * 1024]) {
    for (const withLength of [true, false]) {
      const response = await post(total, withLength);
      expect(response.error, `${total} withLength=${withLength}`).toBeUndefined();
      expect(response.status).toBe(413);
      expect(response.headers.connection).not.toBe("close");
      expectPlain(JSON.parse(response.body.toString("utf8")), "TOO_LARGE", { limitBytes: MAX_BLOB_BYTES });
    }
  }

  const again = await json({
    path: "/api/blobs",
    method: "POST",
    headers: { "Content-Type": "image/png" },
    body: await png(),
  });
  expect(again.status).toBe(200);
}, 120_000);

it("refuses /api/blobs at the login gate the same way it refuses /api/maps", async () => {
  vi.stubEnv("M3E_TAILSCALE_USERS", "beta@example.test");
  const gated = createAppServer();
  await new Promise<void>((resolve, reject) => {
    gated.once("error", reject);
    gated.listen(0, "127.0.0.1", resolve);
  });
  const url = `http://127.0.0.1:${(gated.address() as AddressInfo).port}`;
  try {
    const read = (target: string, login?: string) => new Promise<{ status: number; body: unknown }>((resolve, reject) => {
      http.get(target, { headers: login ? { "Tailscale-User-Login": login } : {} }, (res) => {
        let text = "";
        res.setEncoding("utf8");
        res.on("data", (part) => { text += part; });
        res.on("end", () => resolve({ status: res.statusCode ?? 0, body: JSON.parse(text) }));
      }).once("error", reject);
    });
    const blobs = await read(`${url}/api/blobs/${"ab".repeat(32)}`);
    const maps = await read(`${url}/api/maps/fixture/watch`);
    expect(blobs).toEqual(maps);
    expect(blobs.status).toBe(403);
    expectPlain(blobs.body, "FORBIDDEN");
    const wrong = await read(`${url}/api/blobs/${"ab".repeat(32)}`, "other@example.test");
    const wrongMaps = await read(`${url}/api/maps/fixture/watch`, "other@example.test");
    expect(wrong).toEqual(wrongMaps);
    expect(wrong.status).toBe(403);
  } finally {
    gated.closeAllConnections();
    await new Promise<void>((resolve) => gated.close(() => resolve()));
    vi.stubEnv("M3E_TAILSCALE_USERS", undefined);
  }
});

interface Small {
  url: string;
  close: () => Promise<void>;
  arrived: { count: number };
}

async function smallServer(store: BlobStore, fetchMissing?: FetchMissing): Promise<Small> {
  const arrived = { count: 0 };
  const app = http.createServer(async (req, res) => {
    arrived.count += 1;
    const handled = await handleBlobHttp(req, res, { store, fetchMissing });
    if (!handled && !res.writableEnded) {
      res.statusCode = 404;
      res.end();
    }
  });
  await new Promise<void>((resolve, reject) => {
    app.once("error", reject);
    app.listen(0, "127.0.0.1", resolve);
  });
  return {
    url: `http://127.0.0.1:${(app.address() as AddressInfo).port}`,
    arrived,
    close: () => new Promise((resolve) => {
      app.closeAllConnections();
      app.close(() => resolve());
    }),
  };
}

const closers: Array<() => Promise<void>> = [];
const dirs: string[] = [];

afterEach(async () => {
  for (const close of closers.splice(0)) await close();
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

function freshStore(): BlobStore {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "m3e-blob-fetch-"));
  dirs.push(dir);
  return blobStoreFor(dir);
}

async function getBlob(url: string, ref: BlobRef) {
  return new Promise<{ status: number; headers: http.IncomingHttpHeaders; body: Buffer }>((resolve, reject) => {
    http.get(`${url}/api/blobs/${blobHex(ref)}`, (res) => {
      const parts: Buffer[] = [];
      res.on("data", (part: Buffer) => parts.push(part));
      res.on("end", () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(parts) }));
    }).once("error", reject);
  });
}

it("returns 404 when no fetch is supplied and 503 when the fetch cannot reach the remote", async () => {
  const store = freshStore();
  const bytes = await png();
  const ref = await store.write(bytes);
  fs.rmSync(path.join(dirs[0]!, "blobs"), { recursive: true });
  const absent = await smallServer(store);
  closers.push(absent.close);
  const missing = await getBlob(absent.url, ref);
  expect(missing.status).toBe(404);
  expect(missing.headers["cache-control"]).toBe("no-store");
  expectPlain(JSON.parse(missing.body.toString("utf8")), "BLOB_MISSING");

  const unreachable = await smallServer(store, async () => "unreachable");
  closers.push(unreachable.close);
  const remote = await getBlob(unreachable.url, ref);
  expect(remote.status).toBe(503);
  expect(remote.headers["cache-control"]).toBe("no-store");
  expectPlain(JSON.parse(remote.body.toString("utf8")), "REMOTE_UNREACHABLE");

  const throwing = await smallServer(store, async () => {
    throw new Error("connect ECONNREFUSED /tmp/secret");
  });
  closers.push(throwing.close);
  const failed = await getBlob(throwing.url, ref);
  expect(failed.status).toBe(503);
  expectPlain(JSON.parse(failed.body.toString("utf8")), "REMOTE_UNREACHABLE");
  expect(failed.body.toString("utf8")).not.toMatch(/secret|ECONNREFUSED/);
});

it("shares one fetch among readers of the same missing blob", async () => {
  const store = freshStore();
  const bytes = await png(12, 12);
  const ref = await store.write(bytes);
  fs.rmSync(path.join(dirs[0]!, "blobs"), { recursive: true });
  let calls = 0;
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => { release = resolve; });
  let seen: BlobRef | undefined;
  const app = await smallServer(store, async (asked) => {
    calls += 1;
    seen = asked;
    await gate;
    await store.write(bytes);
    return "stored";
  });
  closers.push(app.close);
  const pending = Promise.all([getBlob(app.url, ref), getBlob(app.url, ref)]);
  await vi.waitFor(() => {
    if (app.arrived.count < 2) throw new Error(`arrived ${app.arrived.count}`);
  });
  await vi.waitFor(() => {
    if (calls < 1) throw new Error("fetch has not started");
  });
  for (let i = 0; i < 5; i += 1) await new Promise((resolve) => setImmediate(resolve));
  expect(calls).toBe(1);
  expect(seen).toBe(ref);
  release();
  const [first, second] = await pending;
  expect(first.status).toBe(200);
  expect(second.status).toBe(200);
  expect(first.body.equals(bytes)).toBe(true);
  expect(second.body.equals(bytes)).toBe(true);
  expect(first.headers["content-type"]).toBe("image/png");
  expect(calls).toBe(1);
});
