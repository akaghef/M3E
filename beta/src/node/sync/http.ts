/**
 * Remote sync HTTP.
 *   POST /api/sync/push   {commands:[{commandId, mapId, baseSeq, command}]}
 *                         -> {results:[{commandId, status, seq?, code?, message?}]}
 *   GET  /api/sync/pull?after=<seq>&scope=<id>
 *                         -> {lines, throughSeq} | {reclone:true, snapshotSeq}
 *   GET  /api/sync/clone  -> {snapshotSeq, records}
 *
 * Full replicas pull the workspace. Restricted readers use /api/sync/scopes
 * behind the roster gate. The issuer is taken from the connection headers, never from
 * the Command:
 *   x-m3e-connection: mcp | viewer   (default viewer)
 * The system account is server-internal; a request cannot name it.
 *   x-m3e-actor-instance: <Actor Instance id>  (mcp only)
 */
import type http from "http";
import { requireSyncTuple } from "./fence";
import { activeRemoteRetired, activeTupleRequired, activeRecordStore, localModeStore, recordStoreDir } from "../record_store/active";
import type { RecordWorkspaceStore } from "../record_store/store";
import { sameSyncIdentity, type SyncIdentity } from "../record_store/sync_types";
import type { ConnectionIdentity } from "./issuer";
import { awaitDurableCommit } from "../map_commit";
import { authorize, sealed } from "./cohort";
import { issuerForConnection, lookupResults, pushCommands } from "./push";
import { allowedLogin } from "../remote_access";

/** Ids named by the keys of the pushed Commands' changes: the records their checks read. */
function idsOfPushedCommands(commands: unknown, store: RecordWorkspaceStore, issuer: string): string[] {
  const ids = new Set<string>();
  if (!Array.isArray(commands)) return [];
  for (const item of commands) {
    const envelope = item as { mapId?: unknown; command?: { changes?: unknown; undoOf?: unknown } };
    const changes = envelope?.command?.changes;
    const target = envelope?.command?.undoOf;
    if (typeof target === "string" && typeof envelope.mapId === "string") {
      for (const id of store.undoIds(envelope.mapId, target, issuer)) ids.add(id);
    }
    if (!Array.isArray(changes)) continue;
    for (const change of changes) {
      const key = (change as { key?: unknown })?.key;
      if (Array.isArray(key)) for (const part of key) if (typeof part === "string") ids.add(part);
    }
  }
  return [...ids];
}

function header(req: http.IncomingMessage, name: string): string {
  const raw = req.headers[name];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return typeof value === "string" ? value.trim() : "";
}

export function connectionFromRequest(req: http.IncomingMessage): ConnectionIdentity {
  const kind = header(req, "x-m3e-connection");
  const users = process.env.M3E_TAILSCALE_USERS;
  const login = req.headers["tailscale-user-login"];
  const verifiedLogin = !process.env.M3E_SYNC_REMOTE && users !== undefined && allowedLogin(login, users)
    && typeof login === "string" ? login.trim() : undefined;
  const identity = verifiedLogin ? { verifiedLogin } : {};
  if (kind === "mcp") return { kind: "mcp", instanceId: header(req, "x-m3e-actor-instance") || "anonymous", ...identity };
  return { kind: "viewer", ...identity };
}

export function sendSyncJson(res: http.ServerResponse, status: number, body: unknown): void {
  if (res.writableEnded) return;
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(body));
}

// Transport bound, including the JSON envelope. Commands remain indivisible.
const PUSH_BODY_BYTES = 32_000_000;

class PushBodyTooLarge extends Error {
  constructor(readonly limitBytes: number) { super(`Push body exceeds ${limitBytes} bytes.`); }
}

function readBody(req: http.IncomingMessage, limit: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (chunk: Buffer) => {
      if (size > limit) return; // Drain without buffering; keep the connection for the 413 response.
      size += chunk.length;
      if (size > limit) {
        chunks.length = 0;
        reject(new PushBodyTooLarge(limit));
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
    req.on("aborted", () => reject(new Error("Push body was interrupted.")));
  });
}

function noStore(res: http.ServerResponse): void {
  sendSyncJson(res, 503, { ok: false, code: "NOT_FOUND", error: "Sync runs on the record store." });
}

export interface SyncSession {
  store: RecordWorkspaceStore;
  identity: SyncIdentity;
  /** Whether the request names a history. Undefined: another one, and the refusal is sent. */
  fence(provided: Partial<SyncIdentity>): boolean | undefined;
}

/** What every route between a device and its remote starts with. Null: the refusal is sent. */
export function openSyncSession(res: http.ServerResponse): SyncSession | null {
  if (activeRemoteRetired()) {
    sendSyncJson(res, 409, { ok: false, code: "FENCED", error: "This remote is retired." });
    return null;
  }
  if (localModeStore()) {
    sendSyncJson(res, 409, { ok: false, code: "LOCAL_MODE", error: "Only the remote confirms Commands." });
    return null;
  }
  const store = activeRecordStore();
  if (!store) {
    noStore(res);
    return null;
  }
  const identity = store.syncIdentity();
  const fence = (provided: Partial<SyncIdentity>): boolean | undefined => {
    if (!requireSyncTuple(activeTupleRequired(), provided).ok) {
      sendSyncJson(res, 409, { ok: false, code: "FENCED", error: "The promoted remote requires workspace, history and epoch." });
      return undefined;
    }
    const scoped = Object.keys(identity).some((key) => Object.prototype.hasOwnProperty.call(provided, key));
    if (!scoped || sameSyncIdentity(identity, provided)) return scoped;
    sendSyncJson(res, 409, { ...identity, ok: false, code: "FENCED", error: "Workspace or history does not match." });
    return undefined;
  };
  return { store, identity, fence };
}

export function identityFromQuery(params: URLSearchParams): Partial<SyncIdentity> {
  const provided: Partial<SyncIdentity> = {};
  if (params.has("workspaceId")) provided.workspaceId = params.get("workspaceId")!;
  if (params.has("historyId")) provided.historyId = params.get("historyId")!;
  if (params.has("epoch")) provided.epoch = Number(params.get("epoch"));
  return provided;
}

export async function handleRecordSyncHttp(req: http.IncomingMessage, res: http.ServerResponse): Promise<boolean> {
  const url = new URL(req.url ?? "/", "http://localhost");
  const lookup = url.pathname === "/api/sync/results";
  if (!lookup && url.pathname !== "/api/sync/push" && url.pathname !== "/api/sync/pull" && url.pathname !== "/api/sync/clone") return false;
  try {
    const session = openSyncSession(res);
    if (!session) return true;
    const { store, identity, fence } = session;
    const storeDir = recordStoreDir() ?? "";
    const current = () => process.env.M3E_SYNC_ROSTER_FILE ? authorize(req, identity).member : undefined;
    const publish = (payload: object) => sendSyncJson(res, 200, current() ? sealed(payload) : payload);
    if (lookup || url.pathname === "/api/sync/push") {
      if (req.method !== "POST") {
        sendSyncJson(res, 405, { ok: false, error: "Method not allowed." });
        return true;
      }
      if (!(req.headers["content-type"] || "").startsWith("application/json")) {
        sendSyncJson(res, 415, { ok: false, code: "INVALID_COMMAND", error: "Use application/json." });
        return true;
      }
      const encoding = header(req, "content-encoding").toLowerCase();
      if (encoding && encoding !== "identity") {
        sendSyncJson(res, 415, { ok: false, code: "UNSUPPORTED_CONTENT_ENCODING", error: "Use an uncompressed JSON body." });
        return true;
      }
      const body = JSON.parse(await readBody(req, PUSH_BODY_BYTES)) as ({ commands?: unknown } & Partial<SyncIdentity>) | null;
      const fenced = fence(body ?? {});
      if (fenced === undefined) return true;
      const issuer = issuerForConnection(connectionFromRequest(req), store);
      if (lookup) {
        if (!fenced) return sendSyncJson(res, 409, { ok: false, code: "FENCED" }), true;
        const held = await awaitDurableCommit(store);
        if (!held.ok) return sendSyncJson(res, 503, { ok: false, code: held.code }), true;
        current();
        sendSyncJson(res, 200, { ...identity, ...lookupResults(store, body?.commands, issuer) });
        return true;
      }
      // The checks compare with what Neo4j holds now for the records these Commands touch.
      await store.reconcileIds(idsOfPushedCommands(body?.commands, store, issuer));
      const sender = current();
      if (sender && !fenced) return sendSyncJson(res, 409, { ok: false, code: "FENCED" }), true;
      const pushed = pushCommands(store, storeDir, body?.commands, issuer, fenced);
      const held = await awaitDurableCommit(store);
      if (!held.ok) {
        sendSyncJson(res, 503, { ok: false, code: held.code, error: held.error });
        return true;
      }
      current();
      sendSyncJson(res, 200, { ...identity, ...pushed, ...(sender ? { sender: sender.device, issuer } : {}) });
      return true;
    }
    const params = url.searchParams;
    if (fence(identityFromQuery(params)) === undefined) return true;
    if (url.pathname === "/api/sync/clone") {
      if (req.method !== "GET") {
        sendSyncJson(res, 405, { ok: false, error: "Method not allowed." });
        return true;
      }
      // A clone is what Neo4j holds now.
      await store.reconcileAll();
      const records = store.records();
      const headerRecord = records.find((record) => record.kind === "snapshot");
      const snapshotSeq = headerRecord && headerRecord.kind === "snapshot" ? headerRecord.seq : store.seq();
      publish({ ...identity, snapshotSeq, records, ...(url.searchParams.has("index") ? { index: store.snapshotIndex(records) } : {}) });
      return true;
    }
    if (req.method !== "GET") {
      sendSyncJson(res, 405, { ok: false, error: "Method not allowed." });
      return true;
    }
    const afterRaw = params.get("after");
    if (afterRaw === null || !/^\d+$/.test(afterRaw)) {
      sendSyncJson(res, 400, { ok: false, code: "INVALID_COMMAND", error: "after must be a non-negative integer." });
      return true;
    }
    const after = Number(afterRaw);
    if (!Number.isSafeInteger(after)) {
      sendSyncJson(res, 400, { ok: false, code: "INVALID_COMMAND", error: "after must be a non-negative integer." });
      return true;
    }
    // `scope` selects nothing yet: disclosure rights are not modelled.
    const currentSeq = store.seq();
    const lines = after > currentSeq ? null : await store.readJournalAfter(after);
    publish({ ...identity, ...(lines === null
      ? { reclone: true, snapshotSeq: currentSeq }
      : { lines, throughSeq: currentSeq }) });
  } catch (error) {
    if (!res.headersSent) {
      if (error instanceof PushBodyTooLarge) {
        sendSyncJson(res, 413, { ok: false, code: "PUSH_BODY_TOO_LARGE", error: error.message, limitBytes: error.limitBytes });
        return true;
      }
      if ((error as { code?: string }).code === "DATABASE_UNAVAILABLE") {
        sendSyncJson(res, 503, { ok: false, code: "DATABASE_UNAVAILABLE", error: (error as Error).message });
        return true;
      }
      const message = error instanceof SyntaxError ? "Invalid JSON body." : (error as Error).message || "Sync request failed.";
      sendSyncJson(res, 400, { ok: false, code: "INVALID_COMMAND", error: message });
    } else {
      res.end();
    }
  }
  return true;
}
