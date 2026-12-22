// POST /api/blobs stores an image. GET /api/blobs/<hex> reads one blob back.
import http from "http";
import { blobRefOfHex, MAX_BLOB_BYTES, type BlobRef } from "../../shared/blob_ref";
import { imageMimeOf } from "../../shared/image_node";
import { acceptImage, ImageRefused } from "./accept_image";
import type { BlobStore } from "./blob_store";

export type FetchMissingResult = "stored" | "missing" | "unreachable";
export type FetchMissing = (ref: BlobRef) => Promise<FetchMissingResult>;

const inflight = new WeakMap<BlobStore, Map<string, Promise<FetchMissingResult>>>();

export class BodyTooLarge extends Error {
  constructor(readonly limitBytes: number) {
    super("The image is too large.");
    this.name = "BodyTooLarge";
  }
}

function sendJson(res: http.ServerResponse, status: number, body: unknown): void {
  if (res.writableEnded) return;
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(body));
}

function pathnameOf(req: http.IncomingMessage): string {
  return new URL(req.url ?? "/", "http://localhost").pathname;
}

function isImageContentType(req: http.IncomingMessage): boolean {
  const raw = req.headers["content-type"];
  const value = (Array.isArray(raw) ? raw[0] : raw) ?? "";
  return value.trim().toLowerCase().startsWith("image/");
}

/** Drain the body without keeping it, so the answer can be sent on the same connection. */
function discardBody(req: http.IncomingMessage): void {
  req.on("data", () => {});
  req.on("error", () => {});
  req.on("aborted", () => {});
}

/**
 * Buffer at most `limit` bytes. Past that, discard the rest and reject when the
 * body ends. Rejecting earlier would send the 413 while Node still owed the
 * client a read, and the upload would stall. The socket is not closed.
 */
export function readBody(req: http.IncomingMessage, limit: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    let tooBig = false;
    req.on("data", (chunk: Buffer) => {
      if (tooBig) return;
      size += chunk.length;
      if (size > limit) {
        tooBig = true;
        chunks.length = 0;
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (tooBig) reject(new BodyTooLarge(limit));
      else resolve(chunks.length === 0 ? Buffer.alloc(0) : Buffer.concat(chunks));
    });
    req.on("error", reject);
    req.on("aborted", () => reject(new Error("The upload was interrupted.")));
  });
}

function methodNotAllowed(res: http.ServerResponse, allow: string): void {
  if (res.writableEnded) return;
  res.setHeader("Allow", allow);
  sendJson(res, 405, { ok: false, code: "METHOD_NOT_ALLOWED", error: "This method is not allowed." });
}

function sharedFetch(store: BlobStore, ref: BlobRef, fetchMissing: FetchMissing): Promise<FetchMissingResult> {
  let pending = inflight.get(store);
  if (!pending) {
    pending = new Map();
    inflight.set(store, pending);
  }
  const existing = pending.get(ref);
  if (existing) return existing;
  const job = Promise.resolve()
    .then(() => fetchMissing(ref))
    .then((result): FetchMissingResult =>
      result === "stored" || result === "missing" || result === "unreachable" ? result : "missing")
    .catch(() => "unreachable" as const)
    .finally(() => { pending!.delete(ref); });
  pending.set(ref, job);
  return job;
}

async function readOrFetch(store: BlobStore, ref: BlobRef, fetchMissing?: FetchMissing): Promise<Buffer | "missing" | "unreachable"> {
  const found = await store.read(ref);
  if (found) return found;
  if (!fetchMissing) return "missing";
  const result = await sharedFetch(store, ref, fetchMissing);
  if (result === "unreachable") return "unreachable";
  if (result !== "stored") return "missing";
  return await store.read(ref) ?? "missing";
}

function sendBytes(res: http.ServerResponse, bytes: Buffer): void {
  if (res.writableEnded) return;
  res.statusCode = 200;
  res.setHeader("Content-Type", imageMimeOf(bytes) ?? "application/octet-stream");
  res.setHeader("Content-Length", String(bytes.length));
  res.setHeader("Cache-Control", "private, max-age=31536000, immutable");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
  res.end(bytes);
}

function sendAbsent(res: http.ServerResponse, kind: "missing" | "unreachable"): void {
  const missing = kind === "missing";
  res.setHeader("Cache-Control", "no-store");
  sendJson(res, missing ? 404 : 503, {
    ok: false,
    code: missing ? "BLOB_MISSING" : "REMOTE_UNREACHABLE",
    error: missing ? "The blob is not in the store." : "The remote that holds the blob cannot be reached.",
  });
}

async function handlePost(req: http.IncomingMessage, res: http.ServerResponse, store: BlobStore): Promise<void> {
  if (!isImageContentType(req)) {
    discardBody(req);
    sendJson(res, 415, {
      ok: false,
      code: "UNSUPPORTED_FORMAT",
      error: "Only PNG, JPEG, and WebP images are accepted.",
    });
    return;
  }
  let bytes: Buffer;
  try {
    bytes = await readBody(req, MAX_BLOB_BYTES);
  } catch (error) {
    if (error instanceof BodyTooLarge) {
      sendJson(res, 413, {
        ok: false,
        code: "TOO_LARGE",
        error: "The image is too large.",
        limitBytes: error.limitBytes,
      });
      return;
    }
    sendJson(res, 400, { ok: false, code: "INTERRUPTED", error: "The upload was interrupted." });
    return;
  }
  const accepted = await acceptImage(store, bytes);
  const body: {
    ok: true;
    blob: BlobRef;
    width: number;
    height: number;
    mime: string;
    bytes: number;
    thumb?: BlobRef;
  } = {
    ok: true,
    blob: accepted.blob,
    width: accepted.width,
    height: accepted.height,
    mime: accepted.mime,
    bytes: accepted.bytes,
  };
  if (accepted.thumb) body.thumb = accepted.thumb;
  sendJson(res, 200, body);
}

function refusedStatus(error: ImageRefused): number {
  if (error.code === "UNSUPPORTED_FORMAT") return 415;
  if (error.code === "BROKEN_IMAGE") return 422;
  return 413;
}

export async function handleBlobHttp(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  options: { store: BlobStore; fetchMissing?: FetchMissing },
): Promise<boolean> {
  let pathname: string;
  try {
    pathname = pathnameOf(req);
  } catch {
    return false;
  }
  const collection = pathname === "/api/blobs";
  const item = pathname.startsWith("/api/blobs/");
  if (!collection && !item) return false;
  try {
    if (collection) {
      if (req.method !== "POST") {
        discardBody(req);
        methodNotAllowed(res, "POST");
        return true;
      }
      await handlePost(req, res, options.store);
      return true;
    }
    if (req.method !== "GET") {
      discardBody(req);
      methodNotAllowed(res, "GET");
      return true;
    }
    const ref = blobRefOfHex(pathname.slice("/api/blobs/".length));
    if (!ref) {
      sendJson(res, 400, {
        ok: false,
        code: "BAD_BLOB_REF",
        error: "The blob name must be 64 lower-case hexadecimal digits.",
      });
      return true;
    }
    const loaded = await readOrFetch(options.store, ref, options.fetchMissing);
    if (typeof loaded === "string") {
      sendAbsent(res, loaded);
      return true;
    }
    sendBytes(res, loaded);
    return true;
  } catch (error) {
    if (error instanceof ImageRefused) {
      const payload: { ok: false; code: string; error: string; limitBytes?: number } = {
        ok: false,
        code: error.code,
        error: error.message,
      };
      if (error.code === "TOO_LARGE") payload.limitBytes = MAX_BLOB_BYTES;
      sendJson(res, refusedStatus(error), payload);
      return true;
    }
    console.error(`blob request failed: ${error instanceof Error ? error.name : "Error"}`);
    sendJson(res, 500, { ok: false, code: "INTERNAL", error: "The blob request failed." });
    return true;
  }
}
