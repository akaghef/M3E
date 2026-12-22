/**
 * The remote's side of blob transfer, behind the fence and the refusals of push, pull and clone.
 *   POST /api/sync/blobs/missing  {workspaceId, historyId, epoch, blobs}
 *                                 -> {workspaceId, historyId, epoch, ok, missing}
 *   PUT  /api/sync/blobs/<hex>?workspaceId&historyId&epoch, the bytes
 *                                 -> {workspaceId, historyId, epoch, ok}
 *   GET  /api/sync/blobs/<hex>?workspaceId&historyId&epoch
 *                                 -> the bytes, or 404 BLOB_MISSING
 */
import type http from "http";
import { blobRefOfHex, isBlobRef, MAX_BLOB_BYTES } from "../../shared/blob_ref";
import { imageMimeOf } from "../../shared/image_node";
import { BodyTooLarge, readBody } from "../blob/blob_http";
import { blobStoreFor } from "../blob/blob_store";
import { currentDataDir } from "../data_dir";
import type { SyncIdentity } from "../record_store/sync_types";
import { identityFromQuery, openSyncSession, sendSyncJson, type SyncSession } from "./http";

const PREFIX = "/api/sync/blobs/";
const QUESTION_LIMIT = 1000;
const QUESTION_BYTES = 1_000_000;

async function answer(req: http.IncomingMessage, res: http.ServerResponse, url: URL, { identity, fence }: SyncSession): Promise<void> {
  const refuse = (status: number, code: string, error: string): void =>
    sendSyncJson(res, status, { ...identity, ok: false, code, error });
  const store = blobStoreFor(currentDataDir());
  const name = url.pathname.slice(PREFIX.length);
  if (name === "missing") {
    if (req.method !== "POST") return refuse(405, "METHOD_NOT_ALLOWED", "Method not allowed.");
    const body = JSON.parse(String(await readBody(req, QUESTION_BYTES))) as (Partial<SyncIdentity> & { blobs?: unknown }) | null;
    if (fence(body ?? {}) === undefined) return;
    const asked = body?.blobs;
    if (!Array.isArray(asked) || asked.length > QUESTION_LIMIT || !asked.every(isBlobRef)) {
      return refuse(400, "BAD_BLOB_REF", `blobs must be a list of at most ${QUESTION_LIMIT} references.`);
    }
    return sendSyncJson(res, 200, { ...identity, ok: true, missing: [...new Set(asked)].filter((ref) => !store.has(ref)) });
  }
  const ref = blobRefOfHex(name);
  if (!ref) return refuse(400, "BAD_BLOB_REF", "The blob name must be 64 lower-case hexadecimal digits.");
  if (fence(identityFromQuery(url.searchParams)) === undefined) return;
  if (req.method === "GET") {
    const bytes = await store.read(ref);
    if (!bytes) return refuse(404, "BLOB_MISSING", "画像の実体が見つかりません。");
    res.statusCode = 200;
    res.setHeader("Content-Type", imageMimeOf(bytes) ?? "application/octet-stream");
    res.setHeader("Content-Length", String(bytes.length));
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.end(bytes);
    return;
  }
  if (req.method !== "PUT") return refuse(405, "METHOD_NOT_ALLOWED", "Method not allowed.");
  const bytes = await readBody(req, MAX_BLOB_BYTES);
  if (!imageMimeOf(bytes)) return refuse(415, "UNSUPPORTED_FORMAT", "Only PNG, JPEG, and WebP images are accepted.");
  try {
    await store.write(bytes, ref); // The exact bytes; a blob that is already there stays as it is.
  } catch (error) {
    if ((error as { code?: unknown }).code !== "HASH_MISMATCH") throw error;
    return refuse(422, "HASH_MISMATCH", "The bytes do not match the blob name.");
  }
  sendSyncJson(res, 200, { ...identity, ok: true });
}

export async function handleBlobSyncHttp(req: http.IncomingMessage, res: http.ServerResponse): Promise<boolean> {
  const url = new URL(req.url ?? "/", "http://localhost");
  if (!url.pathname.startsWith(PREFIX)) return false;
  try {
    const session = openSyncSession(res);
    if (session) await answer(req, res, url, session);
  } catch (error) {
    if (res.headersSent) res.end();
    else if (error instanceof BodyTooLarge) {
      sendSyncJson(res, 413, { ok: false, code: "TOO_LARGE", error: error.message, limitBytes: error.limitBytes });
    } else if (error instanceof SyntaxError) {
      sendSyncJson(res, 400, { ok: false, code: "BAD_BLOB_REF", error: "Invalid JSON body." });
    } else {
      console.error("[blob-sync]", error);
      sendSyncJson(res, 500, { ok: false, code: "INTERNAL", error: "The blob request failed." });
    }
  }
  // An answer given before the end of a body must not leave its sender waiting.
  req.resume();
  return true;
}
