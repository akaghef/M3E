import { resolveBasePath, stripBasePath, parseViewerLocation, buildLegacyRedirectLocation, buildHomePath, buildViewerPath } from "../shared/m3e_url";
"use strict";

import { authorize, cohortRequest } from "./sync/cohort";
import { deviceStatus } from "./sync/device_status";
import { handleMapRecordsHttp, mapRecordChangeFrame } from "./record_store/map_changes_http";
import { FlashJobs, InstalledFlashProvider, flashPublicError } from "./flash_jobs";

import "dotenv/config";
import fs from "fs";
import os from "os";
import path from "path";
import http from "http";
import { gzip } from "zlib";
import { createOrreryRuntime } from "./orrery_runtime";
import { createViewerActions } from "./viewer_actions";
import { createOrreryApi } from "./orrery_api";
import { spawnSync, spawn, exec } from "child_process";
import Database from "better-sqlite3";
import { RapidMvpModel } from "./rapid_mvp";
import { awaitDurableCommit, commitMapCommand } from "./map_commit";
import { nodeAttribution } from "./attribution";
import { activeRemoteRetired, activeRecordStore, closeActiveRecordStoreOnSignal, localModeStore, openActiveRecordStore } from "./record_store/active";
import { handleBlobSyncHttp } from "./sync/blob_sync_http";
import { connectionFromRequest, handleRecordSyncHttp } from "./sync/http";
import { handleLocalSyncHttp } from "./sync/local_http";
import { accountForConnection, withVerifiedLogin } from "./sync/issuer";
import { enforceMinSeq } from "./sync/min_seq";
import { allowedLogin, movedToRemote, listenViewer } from "./remote_access";
import { currentDataDir } from "./data_dir";
import { blobStoreFor } from "./blob/blob_store";
import { handleBlobHttp } from "./blob/blob_http";
import type { MapCommand } from "../shared/map_changes";
import { extractScopeView, ScopeViewError, SCOPE_VIEW_HEADER, type ScopeViewInfo } from "../shared/scope_view";
import { M3eMcpService, mcpRequestAllowed } from "./mcp_service";
import { loadMcpFocusBindings, mcpFocusCaller } from "./mcp_focus";
import { loadCloudSyncConfig, pushWithConflictBackup, startAutoSync, type AutoSyncHandle } from "./cloud_sync";
import { parseIndentedTextToNodes } from "./indented_text_parser";
import { parseMdContent } from "./md_reader";
import type { CloudSyncTransport } from "../shared/types";
import { parseMapPath, resolveNodePath } from "../shared/path_resolve";
import { createBackup, pruneOldBackups, startAutoBackup } from "./backup";
import {
  createConflictBackup,
  listConflictBackups,
  getConflictBackup,
  deleteConflictBackup,
} from "./conflict_backup";
import { getAiStatus, runAiSubagent } from "./ai_subagent";
import {
  generateProgressiveChildrenWithCodex,
} from "./codex_app_server";
import { getLinearTransformStatus, runLinearTransform } from "./linear_agent";
import {
  COLLAB_ENABLED,
  registerEntity,
  unregisterEntity,
  authenticateRequest,
  heartbeat,
  getActiveEntities,
  acquireScopeLock,
  releaseScopeLock,
  addSseClient,
  broadcastSseEvent,
  incrementMapVersion,
  getMapVersion,
  mergeScopePush,
  resetCollab,
  setMapVersion,
  type CollabRole,
} from "./collab";
import {
  layout as layoutPortLayout,
  type LayoutDirection,
  type LayoutNodeMetric,
  type LayoutOptions,
  type LayoutResult,
  type VisibleLayoutGraph,
} from "../shared/layout_port";
import { routeParentChildEdge } from "../shared/parent_child_edge_adapter";
import { initAuditFile, recordAudit, getRecentAuditEntries } from "./audit_log";
import {
  appendPerfLog,
  normalizeRoute,
  extractMapId,
  isSseRoute,
  buildClientTag,
} from "./perf_log";
import { getPresenceList, touchPresence, removePresence } from "./presence";
import {
  ingestSingle,
  ingestBatch,
  listDrafts,
  getDraft,
  deleteDraft,
  approveDraft,
} from "./flash_ingest";
import { importBlueprintToSqlite } from "./blueprint_importer";
import { exportVaultFromSqlite } from "./vault_exporter";
import { importVaultToSqlite } from "./vault_importer";
import { listLocalFsDirectory, readLocalFsFile } from "./local_fs";
import { validateVaultPath } from "./vault_path";
import {
  configureVaultWatchEmitter,
  configureVaultWatchMapUpdateEmitter,
  getVaultWatchStatus,
  handleMapSavedForVaultWatch,
  listVaultWatchStatuses,
  startVaultWatch,
  stopVaultWatch,
  writeMapToVaultNow,
} from "./vault_watch";
import type {
  AiSubagentRequest,
  AppState,
  BlueprintImportRequest,
  LinearTransformRequest,
  SavedMap,
  FlashIngestRequest,
  FlashIngestBatchRequest,
  FlashApproveRequest,
  FlashDraftStatus,
  LinkDirection,
  LinkPort,
  LinkStyle,
  VaultExportRequest,
  VaultImportRequest,
  VaultWatchEvent,
  VaultWatchStartRequest,
  VaultWatchStopRequest,
  TreeNode,
} from "../shared/types";
import type {
  MapErrorCode,
  MapSummary,
} from "../shared/home_types";

// After compilation, this file lives at dist/node/start_viewer.js.
// ROOT must point two levels up to the mvp/ directory.
const ROOT = path.resolve(__dirname, "..", "..");
const REPO_ROOT = path.resolve(ROOT, "..");
const PORT = Number(process.env.M3E_PORT || "4173");
const DEFAULT_PAGE = "home.html";
const DATA_DIR = path.join(ROOT, "data");
const DEFAULT_DB_FILE = "data.sqlite";
const DB_FILE = DEFAULT_DB_FILE;
const SQLITE_DB_PATH = path.join(DATA_DIR, DB_FILE);
const FIRST_RUN_MARKER = path.join(DATA_DIR, ".m3e-launched");
const DEFAULT_WORKSPACE_ID = "ws_REMH1Z5TFA7S93R3HA0XK58JNR";
const DEFAULT_WORKSPACE_LABEL = "Akaghef-personal";
const DEFAULT_MAP_ID = "map_BG9BZP6NRDTEH1JYNDFGS6S3T5";
const DEFAULT_MAP_LABEL = "開発";
const DEFAULT_MAP_SLUG = "beta-dev";
const SECONDARY_MAP_ID = "map_10226A7F0MEKDVNMEXC7HH4GNV";
const SECONDARY_MAP_LABEL = "研究";
const WORKSPACE_ID = process.env.M3E_WORKSPACE_ID || DEFAULT_WORKSPACE_ID;
const WORKSPACE_LABEL = process.env.M3E_WORKSPACE_LABEL || DEFAULT_WORKSPACE_LABEL;
const ACTIVE_MAP_ID = process.env.M3E_MAP_ID || DEFAULT_MAP_ID;
const ACTIVE_MAP_LABEL = process.env.M3E_MAP_LABEL || DEFAULT_MAP_LABEL;
const ACTIVE_MAP_SLUG = process.env.M3E_MAP_SLUG || DEFAULT_MAP_SLUG;
const COLLAB_JOIN_TOKEN = (process.env.M3E_COLLAB_JOIN_TOKEN || "").trim();
const ARTIFACT_SCAN_ROOTS = [
  path.join(REPO_ROOT, "projects"),
  path.join(REPO_ROOT, "docs", "for-akaghef"),
];
const ARTIFACT_EXTENSIONS = new Set([".html", ".htm", ".md", ".json", ".png", ".jpg", ".jpeg", ".svg", ".pdf", ".pptx"]);
const ARTIFACT_IGNORE_DIRS = new Set([".git", ".cache", ".next", "node_modules", "dist", "data", "backups", "tmp"]);

interface ArtifactItem {
  id: string;
  title: string;
  project: string;
  kind: string;
  href: string;
  path: string;
  sizeBytes: number;
  modifiedAt: string;
}

// Startup diagnostics — log resolved data paths so misconfigurations are visible
console.log(`[M3E] DATA_DIR = ${currentDataDir()}${process.env.M3E_DATA_DIR ? " (from M3E_DATA_DIR env)" : " (default)"}`);
console.log(`[M3E] DB_FILE  = ${currentSqliteDbPath()}`);
console.log(`[M3E] WORKSPACE = ${WORKSPACE_LABEL} (${WORKSPACE_ID})`);
console.log(`[M3E] MAP = ${ACTIVE_MAP_LABEL} (${ACTIVE_MAP_ID}, slug=${ACTIVE_MAP_SLUG})`);
const TUTORIAL_SCOPE_ID = "n_1775650869381_rns0cp";
let cloudSyncConfig = loadCloudSyncConfig();
const SYNC_STATUS_TIMEOUT_MS = Number(process.env.M3E_SYNC_STATUS_TIMEOUT_MS || "1500");
let cloudTransport: CloudSyncTransport | null = cloudSyncConfig.transport;
let autoSyncHandle: AutoSyncHandle | null = null;

function currentSqliteDbPath(): string {
  const dbFile = process.env.M3E_DB_FILE || DEFAULT_DB_FILE;
  return path.join(currentDataDir(), dbFile);
}

const activeMapSaves = new Set<string>();
const mcpService = new M3eMcpService({
  dbPath: currentSqliteDbPath,
  feedbackDir: () => path.join(currentDataDir(), "mcp"),
  canWrite: (mapId) => activeMapSaves.has(mapId)
    ? "A map save is in progress. Retry after its change notification."
    : getVaultWatchStatus(mapId)?.running
      ? "This map uses live Obsidian storage. Atomic MCP writes to that storage are not available yet."
      : null,
  onSaved: (mapId, savedAt) => {
    broadcastMapUpdate(mapId, savedAt, null);
    handleMapSavedForVaultWatch(currentSqliteDbPath(), mapId);
  },
});

const flashJobsByWorkspace = new Map<string, FlashJobs>();
function currentFlashJobs(): FlashJobs {
  const db = currentSqliteDbPath();
  let jobs = flashJobsByWorkspace.get(db);
  if (!jobs) {
    const manager = new M3eMcpService({ dbPath: () => db, feedbackDir: () => path.join(path.dirname(db), "mcp"),
      canWrite: mapId => activeMapSaves.has(mapId) || getVaultWatchStatus(mapId)?.running ? "Map has an active writer" : null,
      onSaved: (mapId, savedAt) => { broadcastMapUpdate(mapId, savedAt, null); handleMapSavedForVaultWatch(db, mapId); } });
    jobs = new FlashJobs(path.join(path.dirname(db), "flash-jobs", path.basename(db)), manager, new InstalledFlashProvider());
    flashJobsByWorkspace.set(db, jobs); jobs.resume();
  }
  return jobs;
}
async function handleFlashJobsApi(req: http.IncomingMessage, res: http.ServerResponse): Promise<boolean> {
  const pathname = new URL(req.url ?? "/", "http://localhost").pathname;
  if (pathname !== "/api/flash/jobs" && !pathname.startsWith("/api/flash/jobs/")) return false;
  if (!mcpRequestAllowed(req)) { sendJson(res, 403, { ok: false, error: "LOCAL_ONLY" }); return true; }
  try {
    if (pathname === "/api/flash/jobs" && req.method === "POST") {
      if (!(req.headers["content-type"] || "").startsWith("application/json")) throw new Error("Use application/json");
      const result = currentFlashJobs().submit(JSON.parse(await readRequestBody(req, res, 64 * 1024 * 1024)));
      sendJson(res, result.state === "processing" ? 202 : 200, result);
    } else if (req.method === "POST" && /^\/api\/flash\/jobs\/[a-f0-9]{64}\/retry-import$/.test(pathname)) {
      const result = await currentFlashJobs().retryImport(pathname.split("/")[4]!);
      sendJson(res, result.state === "processing" ? 202 : 200, result);
    } else if (req.method === "GET" && /^\/api\/flash\/jobs\/[a-f0-9]{64}$/.test(pathname)) {
      sendJson(res, 200, currentFlashJobs().get(pathname.split("/").pop()!));
    } else sendJson(res, 405, { ok: false, error: "Unsupported job operation" });
  } catch (error) { sendJson(res, 400, { ok: false, error: flashPublicError(error) }); }
  return true;
}

async function handleMcpApi(req: http.IncomingMessage, res: http.ServerResponse, tailscaleAuthenticated: boolean, focusBindings: ReturnType<typeof loadMcpFocusBindings>): Promise<boolean> {
  const url = new URL(req.url ?? "/", "http://localhost");
  if (!url.pathname.startsWith("/api/mcp/")) return false;
  if (!mcpRequestAllowed(req, tailscaleAuthenticated)) {
    const message = tailscaleAuthenticated
      ? "MCP access requires a local or Tailscale Serve origin."
      : "MCP access is limited to the local application.";
    sendJson(res, 403, { ok: false, error: { code: "LOCAL_ONLY", message } });
    return true;
  }
  const caller = mcpFocusCaller(req, focusBindings, !tailscaleAuthenticated && mcpRequestAllowed(req));
  if (caller === null) {
    sendJson(res, 403, { ok: false, error: { code: "BINDING_UNAUTHORIZED", message: "This M3E focus credential is not valid for this connection." } });
    return true;
  }
  try {
    if (url.pathname === "/api/mcp/call" && req.method === "POST") {
      if (!(req.headers["content-type"] || "").startsWith("application/json")) {
        sendJson(res, 415, { ok: false, error: { code: "INVALID_CONTENT_TYPE", message: "Use application/json." } });
        return true;
      }
      const body = JSON.parse(await readRequestBody(req, res, 1_000_000));
      if (!body || typeof body.name !== "string" || Object.keys(body).some((key) => !["name", "arguments"].includes(key))) {
        sendJson(res, 400, { ok: false, error: { code: "INVALID_REQUEST", message: "Provide name and arguments." } });
        return true;
      }
      const result = await mcpService.callAsync(body.name, body.arguments, caller);
      const unavailable = !result.ok && result.error?.code === "DATABASE_UNAVAILABLE";
      sendJson(res, result.ok ? 200 : unavailable ? 503 : 400, result);
      return true;
    }
    if ((url.pathname === "/api/mcp/events" || url.pathname === "/api/mcp/events/stream") && req.method === "GET") {
      const contextId = url.searchParams.get("context_id") ?? "";
      const after = Number(url.searchParams.get("after") ?? 0);
      const result = mcpService.events(contextId, after, caller);
      if (!result.ok || url.pathname === "/api/mcp/events") { sendJson(res, result.ok ? 200 : 400, result); return true; }
      // Listener and replay are installed in the same synchronous turn: no event gap.
      const remove = mcpService.listen(contextId, (event) => {
        if (!res.write(`event: change\nid: ${event.cursor}\ndata: ${JSON.stringify(event)}\n\n`)) res.end();
      }, caller);
      res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
      res.write("retry: 1500\n: connected\n\n");
      if (result.resync_required) res.write(`event: change\ndata: ${JSON.stringify({ type: "resync_required", cursor: after, requires_refocus: result.requires_refocus, message: "Event history was truncated. Read current state before continuing." })}\n\n`);
      for (const event of result.events) res.write(`event: change\nid: ${event.cursor}\ndata: ${JSON.stringify(event)}\n\n`);
      const heartbeat = setInterval(() => res.write(": keepalive\n\n"), 25_000);
      res.on("close", () => { clearInterval(heartbeat); remove(); });
      return true;
    }
    if (url.pathname === "/api/mcp/docs" && req.method === "GET") {
      const name = url.searchParams.get("name") ?? "";
      const files: Record<string, string> = { glossary: "docs/00_Home/Glossary.md", "data-model": "docs/03_Spec/Data_Model.md", "map-manager": "docs/protocols/map-manager/README.md", operations: "docs/protocols/mcp-map-operations.md", "mindmap-format": "docs/03_Spec/Mindmap_Format.md" };
      if (!files[name]) { sendJson(res, 404, { ok: false, error: { code: "DOCUMENT_NOT_FOUND", message: "Choose a published M3E document." } }); return true; }
      const sources = name === "map-manager" ? [
        "docs/protocols/map-manager/README.md",
        "docs/protocols/map-manager/gates.md",
        "docs/protocols/map-manager/projection-rule.md",
        "docs/protocols/contracts/map_manager_contract.yaml",
        "docs/protocols/contracts/scope_contract.yaml",
        "docs/protocols/contracts/write_contract.yaml",
      ] : [files[name]!];
      const text = sources.map((file) => `${sources.length > 1 ? `# ${file}\n\n` : ""}${fs.readFileSync(path.join(REPO_ROOT, file), "utf8")}`).join("\n\n");
      sendJson(res, 200, { ok: true, name, text });
      return true;
    }
    sendJson(res, 404, { ok: false, error: { code: "ROUTE_NOT_FOUND", message: "This MCP endpoint is unavailable." } });
  } catch {
    if (!res.headersSent) sendJson(res, 400, { ok: false, error: { code: "INVALID_REQUEST", message: "The MCP request could not be processed." } });
    else res.end();
  }
  return true;
}

function currentFirstRunMarker(): string {
  return path.join(currentDataDir(), ".m3e-launched");
}

function refreshCloudSyncConfigFromEnv(): void {
  cloudSyncConfig = loadCloudSyncConfig();
  cloudTransport = cloudSyncConfig.transport;
}

function renameMapId(dbPath: string, sourceId: string, targetId: string): boolean {
  if (sourceId === targetId) return false;
  if (activeRecordStore()) return false; // Record store: no legacy map ids to migrate.
  const db = new Database(dbPath);
  try {
    const source = db.prepare(`SELECT 1 AS hit FROM maps WHERE id = ?`).get(sourceId) as { hit: number } | undefined;
    if (!source) return false;
    const target = db.prepare(`SELECT 1 AS hit FROM maps WHERE id = ?`).get(targetId) as { hit: number } | undefined;
    if (target) return false;
    db.prepare(`UPDATE maps SET id = ?, saved_at = ? WHERE id = ?`).run(targetId, new Date().toISOString(), sourceId);
    return true;
  } finally {
    db.close();
  }
}

function deleteMapId(dbPath: string, mapId: string): void {
  if (activeRecordStore()) return; // Record store: no legacy map ids to migrate.
  const db = new Database(dbPath);
  try {
    db.prepare(`DELETE FROM maps WHERE id = ?`).run(mapId);
  } finally {
    db.close();
  }
}

// Initial generation only: an existing map keeps its stored state (mapLabel is user-editable).
export function ensureMap(dbPath: string, mapId: string, mapLabel: string, legacyIds: string[] = []): void {
  if (RapidMvpModel.mapExists(dbPath, mapId)) {
    for (const legacyId of legacyIds) {
      if (legacyId !== mapId && RapidMvpModel.mapExists(dbPath, legacyId)) {
        deleteMapId(dbPath, legacyId);
      }
    }
    return;
  }
  for (const legacyId of legacyIds) {
    if (renameMapId(dbPath, legacyId, mapId)) {
      RapidMvpModel.renameMap(dbPath, mapId, mapLabel);
      for (const staleLegacyId of legacyIds) {
        if (staleLegacyId !== mapId && RapidMvpModel.mapExists(dbPath, staleLegacyId)) {
          deleteMapId(dbPath, staleLegacyId);
        }
      }
      return;
    }
  }
  RapidMvpModel.createMap(dbPath, mapId, mapLabel);
}

// ---------------------------------------------------------------------------
// Map-watch SSE (standalone, independent of collab SSE)
// ---------------------------------------------------------------------------

interface MapWatchClient {
  mapId: string;
  res: http.ServerResponse;
}

const mapWatchClients: MapWatchClient[] = [];
const MAX_MAP_WATCH_CLIENTS = Number(process.env.M3E_MAX_MAP_WATCH_CLIENTS || "4");

interface VaultWatchClient {
  mapId: string | null;
  res: http.ServerResponse;
}

const vaultWatchClients: VaultWatchClient[] = [];
const MAX_VAULT_WATCH_CLIENTS = Number(process.env.M3E_MAX_VAULT_WATCH_CLIENTS || "2");
const SSE_RETRY_MS = Number(process.env.M3E_SSE_RETRY_MS || "60000");

interface AgentActiveNodeState {
  workspaceId: string;
  mapId: string;
  agentId: string;
  nodeId: string;
  updatedAt: string;
}

const agentActiveNodes = new Map<string, AgentActiveNodeState>();

function agentActiveNodeKey(workspaceId: string, mapId: string, agentId: string): string {
  return `${workspaceId}:${mapId}:${agentId}`;
}

function pruneSseClients<T extends { res: http.ServerResponse }>(clients: T[], maxClients: number): void {
  while (clients.length > maxClients) {
    const client = clients.shift();
    try {
      client?.res.end();
    } catch {
      // ignore stale SSE close failures
    }
  }
}

let watchedRecordStore: ReturnType<typeof activeRecordStore> = null;
let unsubscribeRecordChanges: (() => void) | undefined;
const broadcastRevisions = new Map<string, string>();
function bindMapRecordWatchStore() {
  const store = activeRecordStore();
  if (store !== watchedRecordStore) {
    unsubscribeRecordChanges?.();
    watchedRecordStore = store;
    broadcastRevisions.clear();
    unsubscribeRecordChanges = store?.mapChanges.subscribe(event => {
      broadcastMapUpdate(event.mapId, event.savedAt, null, localModeStore() !== null);
    });
  }
  return store;
}

function addMapWatchClient(mapId: string, res: http.ServerResponse): void {
  const store = bindMapRecordWatchStore();
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });
  res.write(`retry: ${SSE_RETRY_MS}\n: connected\n\n`);
  const ready = { mapId, ...(store?.mapChanges.cursor(mapId, store.seq()) ?? {}), fullReadRequired: true };
  res.write(`event: map_watch_ready\ndata: ${JSON.stringify(ready)}\n\n`);
  mapWatchClients.push({ mapId, res });
  pruneSseClients(mapWatchClients, MAX_MAP_WATCH_CLIENTS);
  res.on("close", () => {
    const idx = mapWatchClients.findIndex((c) => c.res === res);
    if (idx !== -1) mapWatchClients.splice(idx, 1);
  });
}

function broadcastMapUpdate(mapId: string, savedAt: string, sourceTabId: string | null, synchronized = false): void {
  const store = bindMapRecordWatchStore();
  const change = store?.mapChanges.latest(mapId, store.seq());
  if (change && broadcastRevisions.get(mapId) === change.revision) return;
  if (change) broadcastRevisions.set(mapId, change.revision);
  void mcpService.notifyDurableMapChanged(mapId).catch(() => {
    // A failed database commit must not be advertised by the MCP event stream.
  });
  const frame = mapRecordChangeFrame({ mapId, savedAt, sourceTabId, ...change, ...(synchronized ? { synchronized } : {}) });
  for (let i = mapWatchClients.length - 1; i >= 0; i--) {
    if (mapWatchClients[i].mapId === mapId) {
      try {
        mapWatchClients[i].res.write(frame);
      } catch {
        mapWatchClients.splice(i, 1);
      }
    }
  }
}

function parseMapWatchRoute(urlPath: string): string | null {
  const pathname = new URL(urlPath, "http://localhost").pathname;
  const match = pathname.match(/^\/api\/maps\/([^/]+)\/watch$/);
  if (!match) return null;
  return decodeURIComponent(match[1]);
}

function parseDocAuditRoute(urlPath: string): string | null {
  const pathname = new URL(urlPath, "http://localhost").pathname;
  const match = pathname.match(/^\/api\/maps\/([^/]+)\/audit$/);
  if (!match) return null;
  return decodeURIComponent(match[1]);
}

function parseDocPresenceRoute(urlPath: string): string | null {
  const pathname = new URL(urlPath, "http://localhost").pathname;
  const match = pathname.match(/^\/api\/maps\/([^/]+)\/presence$/);
  if (!match) return null;
  return decodeURIComponent(match[1]);
}

function isVaultWatchSseRoute(urlPath: string): boolean {
  const pathname = new URL(urlPath, "http://localhost").pathname;
  return pathname === "/api/vault/watch";
}

function parseMapResolveRoute(urlPath: string): string | null {
  const pathname = new URL(urlPath, "http://localhost").pathname;
  const match = pathname.match(/^\/api\/maps\/([^/]+)\/resolve$/);
  if (!match) return null;
  return decodeURIComponent(match[1]);
}

function parseLayoutSnapshotRoute(urlPath: string): string | null {
  const pathname = new URL(urlPath, "http://localhost").pathname;
  const match = pathname.match(/^\/api\/maps\/([^/]+)\/layout-snapshot$/);
  if (!match) return null;
  return decodeURIComponent(match[1]);
}

function parseEdgePortSnapshotRoute(urlPath: string): string | null {
  const pathname = new URL(urlPath, "http://localhost").pathname;
  const match = pathname.match(/^\/api\/maps\/([^/]+)\/edge-port-snapshot$/);
  if (!match) return null;
  return decodeURIComponent(match[1]);
}

const MIME_BY_EXT: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".mm": "application/xml; charset=utf-8",
  ".wasm": "application/wasm",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

function mimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_BY_EXT[ext] ?? "application/octet-stream";
}

function safeResolve(urlPath: string): string | null {
  const pathname = new URL(urlPath, "http://localhost").pathname;
  const clean = decodeURIComponent(pathname).replace(/^\/+/, "");
  const rel = clean === "" ? DEFAULT_PAGE : clean;
  const abs = path.resolve(ROOT, rel);

  const relative = path.relative(ROOT, abs);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    return null;
  }

  return abs;
}

function runSampleGeneration(): void {
  // Spawn the compiled rapid_mvp.js in the dist/node/ sibling directory.
  const rapidPath = path.join(ROOT, "dist", "node", "rapid_mvp.js");
  const run = spawnSync(process.execPath, [rapidPath], {
    cwd: ROOT,
    stdio: "inherit",
  });

  if (run.status !== 0) {
    process.exit(run.status ?? 1);
  }
}

function sendFile(res: http.ServerResponse, target: string): void {
  fs.stat(target, (statErr, stats) => {
    if (statErr || !stats.isFile()) {
      res.statusCode = 404;
      res.end("Not found");
      return;
    }

    res.setHeader("Content-Type", mimeType(target));
    fs.createReadStream(target).pipe(res);
  });
}

function openBrowser(url: string): void {
  if (process.env.M3E_OPEN_BROWSER === "0") {
    return;
  }
  // Open default browser on Windows.
  exec(`start "" "${url}"`);
}

/** The response of a store commit. 503 and no saved body when the database did not take it. */
async function answerAfterCommit(res: http.ServerResponse, status: number, payload: unknown): Promise<boolean> {
  const held = await awaitDurableCommit(activeRecordStore());
  if (!held.ok) {
    sendJson(res, 503, { ok: false, code: held.code, error: held.error });
    return false;
  }
  sendJson(res, status, payload);
  return true;
}

function sendJson(res: http.ServerResponse, statusCode: number, payload: unknown): void {
  if (res.writableEnded) return;
  res.statusCode = statusCode;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  const body = JSON.stringify(payload);
  // Small responses (errors, acknowledgements) are sent as before: compressing them saves
  // nothing worth the extra round through zlib.
  if (body.length < 32 * 1024) {
    res.end(body);
    return;
  }
  const vary = String(res.getHeader("Vary") ?? "").split(",").map((value) => value.trim()).filter(Boolean);
  if (!vary.some((value) => value === "*" || value.toLowerCase() === "accept-encoding")) vary.push("Accept-Encoding");
  res.setHeader("Vary", vary.join(", "));
  const encodings = String(res.req?.headers["accept-encoding"] ?? "").toLowerCase().split(",")
    .map((item) => item.trim().split(";").map((part) => part.trim()));
  const accepted = encodings.find(([name]) => name === "gzip") ?? encodings.find(([name]) => name === "*");
  const quality = accepted?.slice(1).find((part) => part.startsWith("q="))?.slice(2) ?? "1";
  if (!accepted || !(Number(quality) > 0 && Number(quality) <= 1)) {
    res.end(body);
    return;
  }
  // Compression runs off the event loop and touches only this response's bytes.
  // Level 1: about half the CPU of the default for nearly the same size on map JSON,
  // so a loopback read through the local server barely slows down.
  gzip(body, { level: 1 }, (error, compressed) => {
    if (res.destroyed || res.writableEnded) return;
    if (error) { res.end(body); return; }
    res.setHeader("Content-Encoding", "gzip");
    res.end(compressed);
  });
}

function isArtifactApiRoute(urlPath: string): boolean {
  const pathname = new URL(urlPath, "http://localhost").pathname;
  return pathname === "/api/artifacts";
}

function parseArtifactFileRoute(urlPath: string): string | null {
  const pathname = new URL(urlPath, "http://localhost").pathname;
  if (!pathname.startsWith("/artifact-files/")) return null;
  return decodeURIComponent(pathname.slice("/artifact-files/".length));
}

function firstReadableTitle(filePath: string, ext: string): string | null {
  if (ext !== ".html" && ext !== ".htm" && ext !== ".md") {
    return null;
  }
  try {
    const raw = fs.readFileSync(filePath, "utf8").slice(0, 12000);
    if (ext === ".md") {
      return raw.match(/^#\s+(.+)$/m)?.[1]?.trim() || null;
    }
    const title = raw.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1]?.trim();
    if (title) return title.replace(/\s+/g, " ");
    const h1 = raw.match(/<h1[^>]*>(.*?)<\/h1>/is)?.[1]?.replace(/<[^>]+>/g, "").trim();
    return h1 ? h1.replace(/\s+/g, " ") : null;
  } catch {
    return null;
  }
}

function artifactProjectLabel(relPath: string): string {
  const parts = relPath.split("/");
  if (parts[0] === "projects" && parts[1]) return parts[1];
  if (parts[0] === "docs" && parts[1]) return parts.slice(0, 2).join("/");
  return parts[0] || "root";
}

function isArtifactCandidate(relPath: string, ext: string): boolean {
  if (!ARTIFACT_EXTENSIONS.has(ext)) return false;
  const normalized = relPath.replace(/\\/g, "/");
  if (normalized.includes("/artifacts/")) return true;
  if (normalized.startsWith("docs/for-akaghef/")) return ext === ".html" || ext === ".pdf" || ext === ".pptx";
  return ext === ".html" && normalized.startsWith("projects/");
}

function collectArtifactsFrom(root: string, out: ArtifactItem[]): void {
  if (!fs.existsSync(root)) return;
  const stack = [root];
  while (stack.length > 0) {
    const dir = stack.pop();
    if (!dir) continue;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const abs = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!ARTIFACT_IGNORE_DIRS.has(entry.name)) stack.push(abs);
        continue;
      }
      if (!entry.isFile()) continue;
      const ext = path.extname(entry.name).toLowerCase();
      const relPath = path.relative(REPO_ROOT, abs).replace(/\\/g, "/");
      if (!isArtifactCandidate(relPath, ext)) continue;
      let stat: fs.Stats;
      try {
        stat = fs.statSync(abs);
      } catch {
        continue;
      }
      const title = firstReadableTitle(abs, ext) || path.basename(entry.name, ext).replace(/[_-]+/g, " ");
      out.push({
        id: relPath,
        title,
        project: artifactProjectLabel(relPath),
        kind: ext.replace(/^\./, "") || "file",
        href: `${resolveBasePath(process.env)}/artifact-files/${relPath.split("/").map(encodeURIComponent).join("/")}`,
        path: relPath,
        sizeBytes: stat.size,
        modifiedAt: stat.mtime.toISOString(),
      });
    }
  }
}

function collectArtifactIndex(): ArtifactItem[] {
  const artifacts: ArtifactItem[] = [];
  for (const root of ARTIFACT_SCAN_ROOTS) {
    collectArtifactsFrom(root, artifacts);
  }
  artifacts.sort((a, b) => {
    const tb = Date.parse(b.modifiedAt) || 0;
    const ta = Date.parse(a.modifiedAt) || 0;
    return tb - ta || a.path.localeCompare(b.path);
  });
  return artifacts;
}

function resolveArtifactFile(urlPath: string): string | null {
  const rel = parseArtifactFileRoute(urlPath);
  if (!rel) return null;
  const normalized = rel.replace(/\\/g, "/").replace(/^\/+/, "");
  const abs = path.resolve(REPO_ROOT, normalized);
  const relative = path.relative(REPO_ROOT, abs);
  if (relative.startsWith("..") || path.isAbsolute(relative)) return null;
  const ext = path.extname(abs).toLowerCase();
  if (!isArtifactCandidate(relative.replace(/\\/g, "/"), ext)) return null;
  return abs;
}

function handleArtifactsApi(req: http.IncomingMessage, res: http.ServerResponse): boolean {
  if (!isArtifactApiRoute(req.url ?? "/")) return false;
  if (req.method !== "GET") {
    sendJson(res, 405, { ok: false, error: "Method not allowed." });
    return true;
  }
  sendJson(res, 200, {
    ok: true,
    generatedAt: new Date().toISOString(),
    roots: ARTIFACT_SCAN_ROOTS.map((root) => path.relative(REPO_ROOT, root).replace(/\\/g, "/")),
    artifacts: collectArtifactIndex(),
  });
  return true;
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, onTimeout: () => T): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve(onTimeout()), timeoutMs);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

function redirectLoopbackHost(req: http.IncomingMessage, res: http.ServerResponse, basePath: string): boolean {
  const method = req.method ?? "GET";
  if (method !== "GET" && method !== "HEAD") {
    return false;
  }
  const host = String(req.headers.host || "");
  if (!host.startsWith("127.0.0.1:")) {
    return false;
  }
  const url = new URL(req.url ?? "/", `http://${host}`);
  if ((stripBasePath(url.pathname, basePath) ?? url.pathname).startsWith("/api/")) {
    return false;
  }
  url.hostname = "localhost";
  res.statusCode = 302;
  res.setHeader("Location", url.toString());
  res.end();
  return true;
}

function writeSystemClipboard(text: string): { ok: true; method: string } | { ok: false; error: string } {
  const input = Buffer.from(text, "utf8");
  const run = (command: string, args: string[], method: string) => {
    const env = process.platform === "darwin"
      ? { ...process.env, LANG: "en_US.UTF-8", LC_ALL: "en_US.UTF-8", LC_CTYPE: "UTF-8" }
      : process.env;
    const result = spawnSync(command, args, { input, encoding: "utf8", env });
    if (result.status === 0) {
      return { ok: true as const, method };
    }
    const detail = result.stderr || result.error?.message || `${command} exited with status ${result.status}`;
    return { ok: false as const, error: detail };
  };

  if (process.platform === "darwin") {
    return run("pbcopy", [], "pbcopy");
  }
  if (process.platform === "win32") {
    return run("clip.exe", [], "clip.exe");
  }

  const wlCopy = run("wl-copy", [], "wl-copy");
  if (wlCopy.ok) return wlCopy;
  const xclip = run("xclip", ["-selection", "clipboard"], "xclip");
  if (xclip.ok) return xclip;
  const xsel = run("xsel", ["--clipboard", "--input"], "xsel");
  if (xsel.ok) return xsel;
  return { ok: false, error: xsel.error || xclip.error || wlCopy.error || "No clipboard command available." };
}

function readSystemClipboard(): { ok: true; method: string; text: string } | { ok: false; error: string } {
  const run = (command: string, args: string[], method: string) => {
    const env = process.platform === "darwin"
      ? { ...process.env, LANG: "en_US.UTF-8", LC_ALL: "en_US.UTF-8", LC_CTYPE: "UTF-8" }
      : process.env;
    const result = spawnSync(command, args, { encoding: "utf8", env });
    if (result.status === 0) {
      return { ok: true as const, method, text: result.stdout || "" };
    }
    const detail = result.stderr || result.error?.message || `${command} exited with status ${result.status}`;
    return { ok: false as const, error: detail };
  };

  if (process.platform === "darwin") {
    return run("pbpaste", [], "pbpaste");
  }
  if (process.platform === "win32") {
    return run("powershell.exe", ["-NoProfile", "-Command", "Get-Clipboard -Raw"], "powershell.exe");
  }

  const wlPaste = run("wl-paste", [], "wl-paste");
  if (wlPaste.ok) return wlPaste;
  const xclip = run("xclip", ["-selection", "clipboard", "-out"], "xclip");
  if (xclip.ok) return xclip;
  const xsel = run("xsel", ["--clipboard", "--output"], "xsel");
  if (xsel.ok) return xsel;
  return { ok: false, error: xsel.error || xclip.error || wlPaste.error || "No clipboard command available." };
}

/**
 * Opening a path and the system clipboard act on the machine this server runs on. Only a page or
 * process on that machine may ask for them: a Tailscale Serve login or another host never does.
 */
function localMachineRequest(req: http.IncomingMessage): boolean {
  const site = req.headers["sec-fetch-site"];
  return mcpRequestAllowed(req) && (site === undefined || site === "same-origin" || site === "none");
}

function refuseOtherMachine(res: http.ServerResponse): void {
  sendJson(res, 403, { ok: false, code: "LOCAL_ONLY", error: "Only the computer that runs M3E can do this." });
}

async function handleOpenLocalPathApi(req: http.IncomingMessage, res: http.ServerResponse): Promise<boolean> {
  const pathname = new URL(req.url ?? "/", "http://localhost").pathname;
  if (pathname !== "/api/open-local-path") {
    return false;
  }
  if (!localMachineRequest(req)) {
    refuseOtherMachine(res);
    return true;
  }
  if (req.method !== "POST") {
    sendJson(res, 405, { ok: false, error: "Method not allowed." });
    return true;
  }
  try {
    const rawBody = await readRequestBody(req, res, 1_000_000);
    const body = JSON.parse(rawBody) as { path?: unknown };
    const requested = typeof body.path === "string" ? body.path.trim() : "";
    if (!requested) {
      sendJson(res, 400, { ok: false, error: "Field 'path' must be a non-empty string." });
      return true;
    }
    // Reject control chars and URL schemes. Windows drive-letter paths (C:\\...) are local paths.
    const isWindowsDrivePath = /^[A-Za-z]:[\\/]/.test(requested);
    if (/[\u0000-\u001f\u007f]/.test(requested) || (!isWindowsDrivePath && /^[A-Za-z][A-Za-z0-9+.-]*:/.test(requested))) {
      sendJson(res, 400, { ok: false, error: "Path is not a safe local filesystem path." });
      return true;
    }
    const expanded = requested.startsWith("~/")
      ? path.join(os.homedir(), requested.slice(2))
      : requested;
    const isAbsolute = path.isAbsolute(expanded) || /^[A-Za-z]:[\\/]/.test(expanded);
    if (!isAbsolute) {
      sendJson(res, 400, { ok: false, error: "Path must be absolute." });
      return true;
    }
    if (!fs.existsSync(expanded)) {
      sendJson(res, 404, { ok: false, error: "Path does not exist." });
      return true;
    }
    const platform = process.platform;
    const command = platform === "darwin" ? "open" : platform === "win32" ? "cmd" : "xdg-open";
    const args = platform === "win32" ? ["/c", "start", "", expanded] : [expanded];
    const child = spawn(command, args, { stdio: "ignore", detached: true });
    child.on("error", () => {
      /* swallow — response already sent */
    });
    child.unref();
    sendJson(res, 200, { ok: true, path: expanded });
  } catch (err) {
    sendJson(res, 400, { ok: false, error: (err as Error).message || "Invalid open-local-path request." });
  }
  return true;
}

async function handleSystemClipboardApi(req: http.IncomingMessage, res: http.ServerResponse): Promise<boolean> {
  const pathname = new URL(req.url ?? "/", "http://localhost").pathname;
  if (pathname !== "/api/system-clipboard/write" && pathname !== "/api/system-clipboard/read") {
    return false;
  }
  if (!localMachineRequest(req)) {
    refuseOtherMachine(res);
    return true;
  }
  if (pathname === "/api/system-clipboard/read") {
    if (req.method !== "GET") {
      sendJson(res, 405, { ok: false, error: "Method not allowed." });
      return true;
    }
    const result = readSystemClipboard();
    sendJson(res, result.ok ? 200 : 500, result);
    return true;
  }
  if (req.method !== "POST") {
    sendJson(res, 405, { ok: false, error: "Method not allowed." });
    return true;
  }
  try {
    const rawBody = await readRequestBody(req, res, 5_000_000);
    const body = JSON.parse(rawBody) as { text?: unknown };
    if (typeof body.text !== "string" || body.text.length === 0) {
      sendJson(res, 400, { ok: false, error: "Field 'text' must be a non-empty string." });
      return true;
    }
    const result = writeSystemClipboard(body.text);
    sendJson(res, result.ok ? 200 : 500, result);
  } catch (err) {
    sendJson(res, 400, { ok: false, error: (err as Error).message || "Invalid clipboard request." });
  }
  return true;
}

function instrumentRequestForPerfLog(req: http.IncomingMessage, res: http.ServerResponse): void {
  const started = process.hrtime.bigint();
  const startedWallMs = Date.now();
  const urlRaw = req.url ?? "/";
  const parsed = new URL(urlRaw, "http://localhost");
  const pathname = parsed.pathname;
  const method = req.method ?? "GET";
  const route = normalizeRoute(method, pathname);
  const sse = isSseRoute(route);

  let ttfbMs: number | null = null;
  let resBytes = 0;
  let written = false;

  const elapsedMs = (): number => {
    const diffNs = Number(process.hrtime.bigint() - started);
    return Math.round(diffNs / 1_000_000);
  };

  const origWrite = typeof res.write === "function"
    ? res.write.bind(res) as typeof res.write
    : (() => true) as typeof res.write;
  const origEnd = typeof res.end === "function"
    ? res.end.bind(res) as typeof res.end
    : (() => res) as typeof res.end;

  res.write = function patchedWrite(this: http.ServerResponse, chunk: unknown, ...rest: unknown[]): boolean {
    if (ttfbMs === null) ttfbMs = elapsedMs();
    if (chunk !== null && chunk !== undefined) {
      try {
        resBytes += Buffer.byteLength(chunk as Buffer | string);
      } catch {
        // ignore size accounting errors
      }
    }
    return (origWrite as (...args: unknown[]) => boolean)(chunk, ...rest);
  } as typeof res.write;

  res.end = function patchedEnd(this: http.ServerResponse, chunk?: unknown, ...rest: unknown[]): http.ServerResponse {
    if (ttfbMs === null) ttfbMs = elapsedMs();
    if (chunk !== null && chunk !== undefined) {
      try {
        resBytes += Buffer.byteLength(chunk as Buffer | string);
      } catch {
        // ignore
      }
    }
    return (origEnd as (...args: unknown[]) => http.ServerResponse)(chunk, ...rest);
  } as typeof res.end;

  const writeLog = (): void => {
    if (written) return;
    written = true;
    try {
      appendPerfLog({
        ts: new Date(startedWallMs).toISOString(),
        method,
        path: pathname,
        route,
        status: res.statusCode || 0,
        duration_ms: elapsedMs(),
        ttfb_ms: ttfbMs,
        req_bytes: req.headers["content-length"] ? Number(req.headers["content-length"]) || null : null,
        res_bytes: resBytes,
        map_id: extractMapId(pathname),
        scope: parsed.searchParams.get("scope"),
        client: buildClientTag(req.headers),
        sse,
        error_code: null,
      });
    } catch {
      // never let perf logging break requests
    }
  };

  if (typeof res.on === "function") {
    res.on("finish", writeLog);
    res.on("close", writeLog);
  }
}

function beginSse(res: http.ServerResponse): void {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });
  res.write(": connected\n\n");
}

function sendSseEvent(res: http.ServerResponse, event: string, payload: unknown): void {
  res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
}

function sendSyncError(
  res: http.ServerResponse,
  statusCode: number,
  code: string,
  message: string,
  mapId: string,
  extra: Record<string, unknown> = {},
): void {
  sendJson(res, statusCode, {
    ok: false,
    code,
    error: message,
    mapId,
    ...extra,
  });
}

function parseNodeAttributionRoute(urlPath: string): { mapId: string; nodeId: string } | null {
  const pathname = new URL(urlPath, "http://localhost").pathname;
  const match = pathname.match(/^\/api\/maps\/([^/]+)\/nodes\/([^/]+)\/attribution$/);
  if (!match) return null;
  return { mapId: decodeURIComponent(match[1]!), nodeId: decodeURIComponent(match[2]!) };
}

/** Display name and commit time for the selected node. No record ids in the body. */
async function handleNodeAttributionApi(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  route: { mapId: string; nodeId: string },
): Promise<void> {
  if (req.method !== "GET") {
    sendJson(res, 405, { ok: false, error: "Method not allowed." });
    return;
  }
  const store = activeRecordStore();
  if (store === null || route.mapId === "" || route.nodeId === "") {
    sendJson(res, 200, { ok: true, lastEdit: null, created: null });
    return;
  }
  try {
    const attribution = await nodeAttribution(store, route.mapId, route.nodeId);
    if (activeRecordStore() !== store) {
      sendJson(res, 409, { ok: false, error: "The active workspace changed." });
      return;
    }
    sendJson(res, 200, { ok: true, lastEdit: attribution.lastEdit, created: attribution.created });
  } catch {
    sendJson(res, 500, { ok: false, error: "Attribution is unavailable." });
  }
}

function parseMapId(urlPath: string): string | null {
  const pathname = new URL(urlPath, "http://localhost").pathname;
  if (!pathname.startsWith("/api/maps/")) {
    return null;
  }
  const raw = pathname.slice("/api/maps/".length).trim();
  if (!raw || raw.includes("/")) {
    return "";
  }
  return decodeURIComponent(raw);
}

type HomeRouteAction =
  | { kind: "list" }
  | { kind: "new" }
  | { kind: "import-file" }
  | { kind: "import-vault" }
  | { kind: "duplicate"; mapId: string }
  | { kind: "rename"; mapId: string }
  | { kind: "archive"; mapId: string }
  | { kind: "restore"; mapId: string }
  | { kind: "tags"; mapId: string }
  | { kind: "pin"; mapId: string }
  | { kind: "bind-vault"; mapId: string }
  | { kind: "unbind-vault"; mapId: string }
  | { kind: "delete"; mapId: string };

type AgentMapRoute =
  | { kind: "agent-active-node"; mapId: string }
  | { kind: "append-mf-h"; mapId: string }
  | { kind: "cas-pn-generate"; mapId: string }
  | { kind: "rapid-mapify-oracle"; mapId: string };

function parseAgentMapRoute(urlPath: string): AgentMapRoute | null {
  const pathname = new URL(urlPath, "http://localhost").pathname;
  const activeMatch = pathname.match(/^\/api\/maps\/([^/]+)\/agent\/active-node$/);
  if (activeMatch) {
    return { kind: "agent-active-node", mapId: decodeURIComponent(activeMatch[1]!) };
  }
  const appendMatch = pathname.match(/^\/api\/maps\/([^/]+)\/subtree\/append-mf-h$/);
  if (appendMatch) {
    return { kind: "append-mf-h", mapId: decodeURIComponent(appendMatch[1]!) };
  }
  const casPnGenerateMatch = pathname.match(/^\/api\/maps\/([^/]+)\/cas\/pn-generate$/);
  if (casPnGenerateMatch) {
    return { kind: "cas-pn-generate", mapId: decodeURIComponent(casPnGenerateMatch[1]!) };
  }
  const rapidMapifyMatch = pathname.match(/^\/api\/maps\/([^/]+)\/rapid\/mapify-oracle$/);
  if (rapidMapifyMatch) {
    return { kind: "rapid-mapify-oracle", mapId: decodeURIComponent(rapidMapifyMatch[1]!) };
  }
  return null;
}

function parseHomeRoute(urlPath: string, method: string): HomeRouteAction | null {
  const pathname = new URL(urlPath, "http://localhost").pathname;

  if (pathname === "/api/maps" && method === "GET") {
    return { kind: "list" };
  }
  if (pathname === "/api/maps/new" && method === "POST") {
    return { kind: "new" };
  }
  if (pathname === "/api/maps/import-file" && method === "POST") {
    return { kind: "import-file" };
  }
  if (pathname === "/api/maps/import-vault" && method === "POST") {
    return { kind: "import-vault" };
  }

  const subMatch = pathname.match(/^\/api\/maps\/([^/]+)\/(duplicate|rename|archive|restore|tags)$/);
  if (subMatch && method === "POST") {
    const id = decodeURIComponent(subMatch[1]);
    const action = subMatch[2] as "duplicate" | "rename" | "archive" | "restore" | "tags";
    return { kind: action, mapId: id };
  }

  const pinMatch = pathname.match(/^\/api\/maps\/([^/]+)\/pin$/);
  if (pinMatch && (method === "PATCH" || method === "POST")) {
    return { kind: "pin", mapId: decodeURIComponent(pinMatch[1]) };
  }

  const bindMatch = pathname.match(/^\/api\/maps\/([^/]+)\/bind-vault$/);
  if (bindMatch && method === "POST") {
    return { kind: "bind-vault", mapId: decodeURIComponent(bindMatch[1]) };
  }
  const unbindMatch = pathname.match(/^\/api\/maps\/([^/]+)\/unbind-vault$/);
  if (unbindMatch && method === "POST") {
    return { kind: "unbind-vault", mapId: decodeURIComponent(unbindMatch[1]) };
  }

  // DELETE /api/maps/:id  (single segment, no sub-path)
  const idMatch = pathname.match(/^\/api\/maps\/([^/]+)$/);
  if (idMatch && method === "DELETE") {
    return { kind: "delete", mapId: decodeURIComponent(idMatch[1]) };
  }

  return null;
}

function sendHomeError(
  res: http.ServerResponse,
  status: number,
  code: MapErrorCode | string,
  message: string,
  details?: unknown,
): void {
  const payload: { ok: false; error: { code: string; message: string; details?: unknown } } = {
    ok: false,
    error: { code, message },
  };
  if (details !== undefined) payload.error.details = details;
  sendJson(res, status, payload);
}

function newDocId(): string {
  return `map_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function newNodeId(): string {
  return `n_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function buildAppStateFromMd(filename: string, content: string): AppState {
  const baseName = filename.replace(/\.[^.]+$/, "") || "Imported";
  const parsed = parseMdContent(content, { id: newNodeId(), text: baseName });
  const rootId = newNodeId();
  const node = parsed.node;
  return {
    rootId,
    nodes: {
      [rootId]: {
        id: rootId,
        parentId: null,
        children: [],
        text: node.text || baseName,
        collapsed: false,
        details: typeof node.details === "string" ? node.details : "",
        note: typeof node.note === "string" ? node.note : "",
        attributes: { ...(node.attributes ?? {}) },
        link: typeof node.link === "string" ? node.link : "",
      },
    },
  };
}

function buildAppStateFromJson(content: string): AppState {
  const parsed = JSON.parse(content) as unknown;
  const candidate =
    parsed && typeof parsed === "object" && "state" in (parsed as Record<string, unknown>)
      ? ((parsed as { state: unknown }).state as AppState)
      : (parsed as AppState);
  if (!candidate || typeof candidate !== "object" || !candidate.nodes || !candidate.rootId) {
    throw new Error("Invalid M3E JSON: missing rootId/nodes.");
  }
  return candidate;
}

function buildAppStateFromVault(vaultPath: string, rootLabel: string): AppState {
  const rootId = newNodeId();
  const nodes: Record<string, TreeNode> = {
    [rootId]: {
      id: rootId,
      parentId: null,
      children: [],
      text: rootLabel,
      collapsed: false,
      details: `Bound to Obsidian vault: ${vaultPath}`,
      note: "",
      attributes: { vault: vaultPath },
      link: "",
    },
  };

  const entries = fs.readdirSync(vaultPath, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const lower = entry.name.toLowerCase();
    if (!lower.endsWith(".md") && !lower.endsWith(".markdown")) continue;
    const childId = newNodeId();
    const fullPath = path.join(vaultPath, entry.name);
    let parsedNode: ReturnType<typeof parseMdContent>["node"];
    try {
      const content = fs.readFileSync(fullPath, "utf8");
      parsedNode = parseMdContent(content, {
        id: childId,
        text: entry.name.replace(/\.[^.]+$/, ""),
      }).node;
    } catch {
      continue;
    }
    nodes[childId] = {
      id: childId,
      parentId: rootId,
      children: [],
      text: parsedNode.text || entry.name,
      collapsed: false,
      details: typeof parsedNode.details === "string" ? parsedNode.details : "",
      note: typeof parsedNode.note === "string" ? parsedNode.note : "",
      attributes: {
        ...(parsedNode.attributes ?? {}),
        "obsidian-file": entry.name,
      },
      link: typeof parsedNode.link === "string" ? parsedNode.link : "",
    };
    nodes[rootId]!.children.push(childId);
  }

  return { rootId, nodes };
}

async function handleHomeApi(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  route: HomeRouteAction,
): Promise<boolean> {
  try {
    if (route.kind === "list") {
      const url = new URL(req.url ?? "/", "http://localhost");
      const includeArchived = url.searchParams.get("includeArchived") === "true";
      const maps = RapidMvpModel.listMaps(currentSqliteDbPath(), { includeArchived }) as MapSummary[];
      sendJson(res, 200, { maps });
      return true;
    }

    if (route.kind === "new") {
      let label: string | undefined;
      try {
        const raw = await readRequestBody(req, res);
        if (raw.trim().length > 0) {
          const parsed = JSON.parse(raw) as { label?: unknown };
          if (parsed && typeof parsed.label === "string") {
            label = parsed.label.trim();
          }
        }
      } catch (err) {
        if (err instanceof SyntaxError) {
          sendHomeError(res, 400, "INVALID_BODY", "Invalid JSON body.");
          return true;
        }
        throw err;
      }
      if (label !== undefined && label.length === 0) {
        sendHomeError(res, 400, "INVALID_LABEL", "Label cannot be empty.");
        return true;
      }
      const id = newDocId();
      RapidMvpModel.createMap(currentSqliteDbPath(), id, label && label.length > 0 ? label : "Untitled");
      await answerAfterCommit(res, 200, { ok: true, id });
      return true;
    }

    if (route.kind === "duplicate") {
      if (!RapidMvpModel.mapExists(currentSqliteDbPath(), route.mapId)) {
        sendHomeError(res, 404, "MAP_NOT_FOUND", `Map not found: ${route.mapId}`);
        return true;
      }
      const newId = newDocId();
      RapidMvpModel.duplicateMap(currentSqliteDbPath(), route.mapId, newId);
      await answerAfterCommit(res, 200, { ok: true, id: newId });
      return true;
    }

    if (route.kind === "rename") {
      let label: string;
      try {
        const raw = await readRequestBody(req, res);
        const parsed = JSON.parse(raw) as { label?: unknown };
        if (!parsed || typeof parsed.label !== "string") {
          sendHomeError(res, 400, "INVALID_LABEL", "label (string) is required.");
          return true;
        }
        label = parsed.label;
      } catch (err) {
        if (err instanceof SyntaxError) {
          sendHomeError(res, 400, "INVALID_BODY", "Invalid JSON body.");
          return true;
        }
        throw err;
      }
      if (label.trim().length === 0) {
        sendHomeError(res, 400, "INVALID_LABEL", "Label cannot be empty.");
        return true;
      }
      try {
        RapidMvpModel.renameMap(currentSqliteDbPath(), route.mapId, label);
      } catch (err) {
        const msg = (err as Error).message;
        if (msg === "Map not found.") {
          sendHomeError(res, 404, "MAP_NOT_FOUND", `Map not found: ${route.mapId}`);
          return true;
        }
        throw err;
      }
      await answerAfterCommit(res, 200, { ok: true });
      return true;
    }

    if (route.kind === "archive" || route.kind === "restore") {
      try {
        RapidMvpModel.setArchived(currentSqliteDbPath(), route.mapId, route.kind === "archive");
      } catch (err) {
        if ((err as Error).message === "Map not found.") {
          sendHomeError(res, 404, "MAP_NOT_FOUND", `Map not found: ${route.mapId}`);
          return true;
        }
        throw err;
      }
      await answerAfterCommit(res, 200, { ok: true });
      return true;
    }

    if (route.kind === "tags") {
      let tags: string[];
      try {
        const raw = await readRequestBody(req, res);
        const parsed = JSON.parse(raw) as { tags?: unknown };
        if (!parsed || !Array.isArray(parsed.tags) || !parsed.tags.every((t) => typeof t === "string")) {
          sendHomeError(res, 400, "INVALID_TAGS", "tags must be a string[].");
          return true;
        }
        tags = parsed.tags as string[];
      } catch (err) {
        if (err instanceof SyntaxError) {
          sendHomeError(res, 400, "INVALID_BODY", "Invalid JSON body.");
          return true;
        }
        throw err;
      }
      try {
        RapidMvpModel.setMapTags(currentSqliteDbPath(), route.mapId, tags);
      } catch (err) {
        const msg = (err as Error).message;
        if (msg === "Map not found.") {
          sendHomeError(res, 404, "MAP_NOT_FOUND", `Map not found: ${route.mapId}`);
          return true;
        }
        if (msg === "Invalid tags.") {
          sendHomeError(res, 400, "INVALID_TAGS", msg);
          return true;
        }
        throw err;
      }
      await answerAfterCommit(res, 200, { ok: true });
      return true;
    }

    if (route.kind === "pin") {
      let pinned: boolean;
      try {
        const raw = await readRequestBody(req, res);
        const parsed = JSON.parse(raw) as { pinned?: unknown };
        if (typeof parsed?.pinned !== "boolean") {
          sendHomeError(res, 400, "INVALID_BODY", "pinned (boolean) is required.");
          return true;
        }
        pinned = parsed.pinned;
      } catch (err) {
        if (err instanceof SyntaxError) {
          sendHomeError(res, 400, "INVALID_BODY", "Invalid JSON body.");
          return true;
        }
        throw err;
      }
      try {
        RapidMvpModel.setPinned(currentSqliteDbPath(), route.mapId, pinned);
      } catch (err) {
        if ((err as Error).message === "Map not found.") {
          sendHomeError(res, 404, "MAP_NOT_FOUND", `Map not found: ${route.mapId}`);
          return true;
        }
        throw err;
      }
      await answerAfterCommit(res, 200, { ok: true, pinned });
      return true;
    }

    if (route.kind === "bind-vault" || route.kind === "unbind-vault") {
      if (route.kind === "unbind-vault") {
        try {
          RapidMvpModel.setMapSource(currentSqliteDbPath(), route.mapId, null);
        } catch (err) {
          if ((err as Error).message === "Map not found.") {
            sendHomeError(res, 404, "MAP_NOT_FOUND", `Map not found: ${route.mapId}`);
            return true;
          }
          throw err;
        }
        await answerAfterCommit(res, 200, { ok: true });
        return true;
      }

      let vaultPath = "";
      try {
        const raw = await readRequestBody(req, res);
        const parsed = JSON.parse(raw) as { vaultPath?: unknown };
        if (typeof parsed?.vaultPath !== "string" || parsed.vaultPath.trim().length === 0) {
          sendHomeError(res, 400, "INVALID_BODY", "vaultPath (string) is required.");
          return true;
        }
        vaultPath = parsed.vaultPath.trim();
      } catch (err) {
        if (err instanceof SyntaxError) {
          sendHomeError(res, 400, "INVALID_BODY", "Invalid JSON body.");
          return true;
        }
        throw err;
      }

      try {
        const resolvedVaultPath = validateVaultPath(vaultPath, { mustExist: true });
        RapidMvpModel.setMapSource(currentSqliteDbPath(), route.mapId, { kind: "obsidian", path: resolvedVaultPath });
      } catch (err) {
        if ((err as Error).message === "Map not found.") {
          sendHomeError(res, 404, "MAP_NOT_FOUND", `Map not found: ${route.mapId}`);
          return true;
        }
        sendHomeError(res, 400, "INVALID_BODY", (err as Error).message || "Invalid vaultPath.");
        return true;
      }
      await answerAfterCommit(res, 200, { ok: true });
      return true;
    }

    if (route.kind === "import-file") {
      let filename = "";
      let content = "";
      try {
        const raw = await readRequestBody(req, res, MAP_STATE_BODY_LIMIT_BYTES);
        const parsed = JSON.parse(raw) as { filename?: unknown; content?: unknown };
        if (typeof parsed?.filename !== "string" || typeof parsed?.content !== "string") {
          sendHomeError(res, 400, "INVALID_BODY", "filename and content (string) are required.");
          return true;
        }
        filename = parsed.filename.trim();
        content = parsed.content;
      } catch (err) {
        if (err instanceof SyntaxError) {
          sendHomeError(res, 400, "INVALID_BODY", "Invalid JSON body.");
          return true;
        }
        throw err;
      }

      if (!filename || content.length === 0) {
        sendHomeError(res, 400, "INVALID_BODY", "filename and content are required.");
        return true;
      }

      let state: AppState;
      const lower = filename.toLowerCase();
      try {
        if (lower.endsWith(".md") || lower.endsWith(".markdown")) {
          state = buildAppStateFromMd(filename, content);
        } else if (lower.endsWith(".json")) {
          state = buildAppStateFromJson(content);
        } else {
          sendHomeError(res, 400, "INVALID_BODY", "Unsupported file type. Use .md, .markdown, or .json.");
          return true;
        }
      } catch (err) {
        sendHomeError(res, 400, "INVALID_BODY", (err as Error).message || "Import parse failed.");
        return true;
      }

      const id = newDocId();
      const model = RapidMvpModel.fromJSON(state);
      model.saveToSqlite(currentSqliteDbPath(), id);
      await answerAfterCommit(res, 200, { ok: true, id });
      return true;
    }

    if (route.kind === "import-vault") {
      let vaultPath = "";
      let label = "";
      try {
        const raw = await readRequestBody(req, res);
        const parsed = JSON.parse(raw) as { vaultPath?: unknown; label?: unknown };
        if (typeof parsed?.vaultPath !== "string" || parsed.vaultPath.trim().length === 0) {
          sendHomeError(res, 400, "INVALID_BODY", "vaultPath (string) is required.");
          return true;
        }
        vaultPath = parsed.vaultPath.trim();
        label = typeof parsed.label === "string" ? parsed.label.trim() : "";
      } catch (err) {
        if (err instanceof SyntaxError) {
          sendHomeError(res, 400, "INVALID_BODY", "Invalid JSON body.");
          return true;
        }
        throw err;
      }

      if (!fs.existsSync(vaultPath)) {
        sendHomeError(res, 400, "INVALID_BODY", `Vault path does not exist: ${vaultPath}`);
        return true;
      }
      let stat: fs.Stats;
      try {
        stat = fs.statSync(vaultPath);
      } catch (err) {
        sendHomeError(res, 400, "INVALID_BODY", (err as Error).message || "Could not stat vault path.");
        return true;
      }
      if (!stat.isDirectory()) {
        sendHomeError(res, 400, "INVALID_BODY", "vaultPath must point to a directory.");
        return true;
      }

      const rootLabel = label || path.basename(vaultPath) || "Vault";
      const state = buildAppStateFromVault(vaultPath, rootLabel);
      const id = newDocId();
      const model = RapidMvpModel.fromJSON(state);
      model.saveToSqlite(currentSqliteDbPath(), id);
      RapidMvpModel.setMapSource(currentSqliteDbPath(), id, { kind: "obsidian", path: vaultPath });
      await answerAfterCommit(res, 200, { ok: true, id });
      return true;
    }

    if (route.kind === "delete") {
      try {
        RapidMvpModel.deleteMap(currentSqliteDbPath(), route.mapId);
        broadcastMapUpdate(route.mapId, new Date().toISOString(), null);
      } catch (err) {
        const msg = (err as Error).message;
        if (msg === "Map not found.") {
          sendHomeError(res, 404, "MAP_NOT_FOUND", `Map not found: ${route.mapId}`);
          return true;
        }
        if (msg === "Map is not archived.") {
          sendHomeError(res, 409, "NOT_ARCHIVED", "Map must be archived before delete. Call /archive first.");
          return true;
        }
        throw err;
      }
      await answerAfterCommit(res, 200, { ok: true });
      return true;
    }

    sendHomeError(res, 405, "METHOD_NOT_ALLOWED", "Method not allowed.");
    return true;
  } catch (err) {
    sendHomeError(res, 500, "INTERNAL_ERROR", (err as Error).message || "Unknown error.");
    return true;
  }
}

function parseSyncRoute(urlPath: string): { action: "status" | "push" | "pull"; mapId: string } | null {
  const pathname = new URL(urlPath, "http://localhost").pathname;
  const match = pathname.match(/^\/api\/sync\/(status|push|pull)\/([^/]+)$/);
  if (!match) {
    return null;
  }
  return {
    action: match[1] as "status" | "push" | "pull",
    mapId: decodeURIComponent(match[2] || ""),
  };
}

function parseBackupRoute(urlPath: string): { mapId: string; backupId?: string; action?: "restore" } | null {
  const pathname = new URL(urlPath, "http://localhost").pathname;
  // /api/sync/backups/{mapId}/restore/{backupId}
  const restoreMatch = pathname.match(/^\/api\/sync\/backups\/([^/]+)\/restore\/([^/]+)$/);
  if (restoreMatch) {
    return { mapId: decodeURIComponent(restoreMatch[1]), backupId: decodeURIComponent(restoreMatch[2]), action: "restore" };
  }
  // /api/sync/backups/{mapId}/{backupId}
  const singleMatch = pathname.match(/^\/api\/sync\/backups\/([^/]+)\/([^/]+)$/);
  if (singleMatch) {
    return { mapId: decodeURIComponent(singleMatch[1]), backupId: decodeURIComponent(singleMatch[2]) };
  }
  // /api/sync/backups/{mapId}
  const listMatch = pathname.match(/^\/api\/sync\/backups\/([^/]+)$/);
  if (listMatch) {
    return { mapId: decodeURIComponent(listMatch[1]) };
  }
  return null;
}

async function handleBackupApi(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  route: { mapId: string; backupId?: string; action?: "restore" },
): Promise<void> {
  // Restore endpoint
  if (route.action === "restore" && route.backupId) {
    if (req.method !== "POST") {
      sendJson(res, 405, { ok: false, error: "Method not allowed." });
      return;
    }
    const backup = getConflictBackup(currentDataDir(), route.mapId, route.backupId);
    if (!backup) {
      sendJson(res, 404, { ok: false, error: "Backup not found." });
      return;
    }
    // Save the backup state to SQLite
    const model = RapidMvpModel.fromJSON(backup.state as never);
    const errors = model.validate();
    if (errors.length > 0) {
      sendJson(res, 400, { ok: false, error: `Invalid backup state: ${errors.join(" | ")}` });
      return;
    }
    model.saveToSqlite(currentSqliteDbPath(), route.mapId);
    const savedAt = new Date().toISOString();
    await answerAfterCommit(res, 200, { ok: true, restored: true, backupId: route.backupId, mapId: route.mapId, savedAt });
    return;
  }

  // Single backup get/delete
  if (route.backupId) {
    if (req.method === "GET") {
      const backup = getConflictBackup(currentDataDir(), route.mapId, route.backupId);
      if (!backup) {
        sendJson(res, 404, { ok: false, error: "Backup not found." });
        return;
      }
      sendJson(res, 200, { ok: true, backup });
      return;
    }
    if (req.method === "DELETE") {
      const deleted = deleteConflictBackup(currentDataDir(), route.mapId, route.backupId);
      sendJson(res, deleted ? 200 : 404, { ok: deleted, deleted, ...(deleted ? {} : { error: "Backup not found." }) });
      return;
    }
    sendJson(res, 405, { ok: false, error: "Method not allowed." });
    return;
  }

  // List backups
  if (req.method !== "GET") {
    sendJson(res, 405, { ok: false, error: "Method not allowed." });
    return;
  }
  const backups = listConflictBackups(currentDataDir(), route.mapId);
  sendJson(res, 200, { ok: true, mapId: route.mapId, backups });
}

// ---------------------------------------------------------------------------
// Linear-note-box API (per-scope text editor backing store)
// ---------------------------------------------------------------------------

function parseLinearNoteRoute(urlPath: string): { mapId: string; scopeId: string } | null {
  const pathname = new URL(urlPath, "http://localhost").pathname;
  const match = pathname.match(/^\/api\/maps\/([^/]+)\/linear\/([^/]+)$/);
  if (!match) return null;
  return {
    mapId: decodeURIComponent(match[1]),
    scopeId: decodeURIComponent(match[2]),
  };
}

async function handleLinearNoteApi(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  route: { mapId: string; scopeId: string },
): Promise<void> {
  const { mapId, scopeId } = route;
  if (!mapId || !scopeId) {
    sendJson(res, 400, { ok: false, error: "Map id and scope id are required." });
    return;
  }

  let model: RapidMvpModel;
  try {
    model = RapidMvpModel.loadFromSqlite(currentSqliteDbPath(), mapId);
  } catch (err) {
    const message = (err as Error).message || "Unknown error";
    if (message === "Map not found.") {
      sendJson(res, 404, { ok: false, error: message });
    } else {
      sendJson(res, 500, { ok: false, error: message });
    }
    return;
  }

  const state = model.toJSON();
  // Validate scopeId is an existing nodeId.
  if (!state.nodes || !state.nodes[scopeId]) {
    sendJson(res, 404, { ok: false, error: `Scope node not found: ${scopeId}` });
    return;
  }

  if (req.method === "GET") {
    const map = state.linearNotesByScope ?? {};
    const text = typeof map[scopeId] === "string" ? map[scopeId] : "";
    sendJson(res, 200, { ok: true, scopeId, text });
    return;
  }

  if (req.method === "PUT") {
    let text: string;
    try {
      const rawBody = await readRequestBody(req, res);
      const parsed = JSON.parse(rawBody) as { text?: unknown };
      if (typeof parsed.text !== "string") {
        sendJson(res, 400, { ok: false, error: "Field 'text' (string) is required." });
        return;
      }
      text = parsed.text;
    } catch (err) {
      if (err instanceof SyntaxError) {
        sendJson(res, 400, { ok: false, error: "Invalid JSON body." });
        return;
      }
      sendJson(res, 400, { ok: false, error: (err as Error).message || "Invalid body." });
      return;
    }

    // Mutate in place: lazy-init the map, write the entry, persist.
    const nextState: AppState = { ...state };
    const nextMap: Record<string, string> = { ...(nextState.linearNotesByScope ?? {}) };
    nextMap[scopeId] = text;
    nextState.linearNotesByScope = nextMap;

    const nextModel = RapidMvpModel.fromJSON(nextState);
    const errors = nextModel.validate();
    if (errors.length > 0) {
      sendJson(res, 400, { ok: false, error: `Invalid model before save: ${errors.join(" | ")}` });
      return;
    }
    nextModel.saveToSqlite(currentSqliteDbPath(), mapId);
    const savedAt = new Date().toISOString();
    const sourceTabId = (req.headers["x-m3e-tab-id"] as string) || null;
    incrementMapVersion();
    broadcastMapUpdate(mapId, savedAt, sourceTabId);
    await answerAfterCommit(res, 200, { ok: true, scopeId, savedAt });
    return;
  }

  if (req.method === "DELETE") {
    const nextState: AppState = { ...state };
    const currentMap = nextState.linearNotesByScope ?? {};
    if (!(scopeId in currentMap)) {
      // Idempotent: still report ok with savedAt of now but note unchanged.
      sendJson(res, 200, { ok: true, scopeId, savedAt: new Date().toISOString(), removed: false });
      return;
    }
    const nextMap: Record<string, string> = { ...currentMap };
    delete nextMap[scopeId];
    nextState.linearNotesByScope = nextMap;

    const nextModel = RapidMvpModel.fromJSON(nextState);
    const errors = nextModel.validate();
    if (errors.length > 0) {
      sendJson(res, 400, { ok: false, error: `Invalid model before save: ${errors.join(" | ")}` });
      return;
    }
    nextModel.saveToSqlite(currentSqliteDbPath(), mapId);
    const savedAt = new Date().toISOString();
    const sourceTabId = (req.headers["x-m3e-tab-id"] as string) || null;
    incrementMapVersion();
    broadcastMapUpdate(mapId, savedAt, sourceTabId);
    await answerAfterCommit(res, 200, { ok: true, scopeId, savedAt, removed: true });
    return;
  }

  sendJson(res, 405, { ok: false, error: "Method not allowed." });
}

function isLinearTransformRoute(urlPath: string): boolean {
  const pathname = new URL(urlPath, "http://localhost").pathname;
  return pathname === "/api/linear-transform/status" || pathname === "/api/linear-transform/convert";
}

function parseAiSubagentRoute(urlPath: string): { subagent: string } | null {
  const pathname = new URL(urlPath, "http://localhost").pathname;
  const match = pathname.match(/^\/api\/ai\/subagent\/([^/]+)$/);
  if (!match) {
    return null;
  }
  return {
    subagent: decodeURIComponent(match[1] || ""),
  };
}

function isAiStatusRoute(urlPath: string): boolean {
  const pathname = new URL(urlPath, "http://localhost").pathname;
  return pathname === "/api/ai/status";
}

// ---------------------------------------------------------------------------
// Flash API route parsing
// ---------------------------------------------------------------------------

type FlashRoute =
  | { action: "ingest" }
  | { action: "drafts" }
  | { action: "draft"; draftId: string }
  | { action: "approve"; draftId: string }
  | { action: "delete"; draftId: string }
  | null;

function parseFlashRoute(urlPath: string, method: string): FlashRoute {
  const pathname = new URL(urlPath, "http://localhost").pathname;
  if (!pathname.startsWith("/api/flash/")) return null;

  if (pathname === "/api/flash/ingest" && method === "POST") {
    return { action: "ingest" };
  }

  if (pathname === "/api/flash/drafts" && method === "GET") {
    return { action: "drafts" };
  }

  const draftMatch = pathname.match(/^\/api\/flash\/draft\/([^/]+)$/);
  if (draftMatch) {
    const draftId = decodeURIComponent(draftMatch[1]);
    if (method === "GET") return { action: "draft", draftId };
    if (method === "DELETE") return { action: "delete", draftId };
  }

  const approveMatch = pathname.match(/^\/api\/flash\/draft\/([^/]+)\/approve$/);
  if (approveMatch && method === "POST") {
    return { action: "approve", draftId: decodeURIComponent(approveMatch[1]) };
  }

  return null;
}

type VaultRoute =
  | { action: "import" }
  | { action: "export" }
  | { action: "watch-start" }
  | { action: "watch-stop" }
  | { action: "status" }
  | null;

type LocalFsRoute =
  | { action: "list" }
  | { action: "read" }
  | null;

type BlueprintRoute =
  | { action: "import" }
  | null;

function parseVaultRoute(urlPath: string, method: string): VaultRoute {
  const pathname = new URL(urlPath, "http://localhost").pathname;
  if (pathname === "/api/vault/import" && method === "POST") {
    return { action: "import" };
  }
  if (pathname === "/api/vault/export" && method === "POST") {
    return { action: "export" };
  }
  if (pathname === "/api/vault/watch/start" && method === "POST") {
    return { action: "watch-start" };
  }
  if (pathname === "/api/vault/watch" && method === "DELETE") {
    return { action: "watch-stop" };
  }
  if (pathname === "/api/vault/status" && method === "GET") {
    return { action: "status" };
  }
  return null;
}

function parseLocalFsRoute(urlPath: string, method: string): LocalFsRoute {
  const pathname = new URL(urlPath, "http://localhost").pathname;
  if (pathname === "/api/local-fs/list" && method === "GET") {
    return { action: "list" };
  }
  if (pathname === "/api/local-fs/read" && method === "GET") {
    return { action: "read" };
  }
  return null;
}

function parseBlueprintRoute(urlPath: string, method: string): BlueprintRoute {
  const pathname = new URL(urlPath, "http://localhost").pathname;
  if (pathname === "/api/blueprint/import" && method === "POST") {
    return { action: "import" };
  }
  return null;
}

async function handleLocalFsApi(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  route: Exclude<LocalFsRoute, null>,
): Promise<void> {
  try {
    const url = new URL(req.url ?? "/", "http://localhost");
    const rootPath = url.searchParams.get("rootPath") ?? "";
    const relativePath = url.searchParams.get("relativePath") ?? "";
    const maxEntries = Number(url.searchParams.get("maxEntries") ?? NaN);
    const maxBytes = Number(url.searchParams.get("maxBytes") ?? NaN);

    if (route.action === "list") {
      const payload = listLocalFsDirectory({ rootPath, relativePath, maxEntries });
      sendJson(res, 200, payload);
      return;
    }

    const payload = readLocalFsFile({ rootPath, relativePath, maxBytes });
    sendJson(res, 200, payload);
  } catch (err) {
    sendJson(res, 400, {
      ok: false,
      error: {
        code: "LOCAL_FS_INVALID_REQUEST",
        message: (err as Error).message || "Local filesystem request failed.",
      },
    });
  }
}

async function handleFlashApi(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  route: Exclude<FlashRoute, null>,
): Promise<void> {
  try {
    switch (route.action) {
      case "ingest": {
        const rawBody = await readRequestBody(req, res);
        const parsed = JSON.parse(rawBody);

        // Support batch: { items: [...] }
        if (parsed && Array.isArray(parsed.items)) {
          const results = ingestBatch(parsed.items as FlashIngestRequest[]);
          sendJson(res, 202, {
            ok: true,
            drafts: results.map((d) => ({
              draftId: d.id,
              status: d.status,
              title: d.title,
              nodeCount: d.structured.nodes.length,
            })),
            message: `${results.length} draft(s) created.`,
          });
          return;
        }

        // Single ingest
        const request = parsed as FlashIngestRequest;
        const draft = ingestSingle(request);
        sendJson(res, 202, {
          ok: true,
          draftId: draft.id,
          status: draft.status,
          title: draft.title,
          nodeCount: draft.structured.nodes.length,
          message: "Draft created.",
        });
        return;
      }

      case "drafts": {
        const url = new URL(req.url ?? "/", "http://localhost");
        const mapId = url.searchParams.get("mapId") ?? undefined;
        const status = url.searchParams.get("status") as FlashDraftStatus | undefined;
        const results = listDrafts({ mapId, status: status || undefined });
        sendJson(res, 200, {
          ok: true,
          drafts: results.map((d) => ({
            id: d.id,
            mapId: d.mapId,
            sourceType: d.sourceType,
            sourceRef: d.sourceRef,
            title: d.title,
            nodeCount: d.structured.nodes.length,
            status: d.status,
            createdAt: d.createdAt,
          })),
        });
        return;
      }

      case "draft": {
        const draft = getDraft(route.draftId);
        if (!draft) {
          sendJson(res, 404, { ok: false, error: `Draft not found: ${route.draftId}` });
          return;
        }
        sendJson(res, 200, { ok: true, draft });
        return;
      }

      case "approve": {
        const rawBody = await readRequestBody(req, res);
        const request = JSON.parse(rawBody) as FlashApproveRequest;
        const draft = getDraft(route.draftId);
        if (!draft) {
          sendJson(res, 404, { ok: false, error: `Draft not found: ${route.draftId}` });
          return;
        }

        // Load model to commit nodes
        const model = RapidMvpModel.loadFromSqlite(currentSqliteDbPath(), draft.mapId);
        const result = approveDraft(route.draftId, request, model);

        // Save updated model
        model.saveToSqlite(currentSqliteDbPath(), draft.mapId);

        await answerAfterCommit(res, 200, {
          ok: true,
          committedNodeIds: result.committedNodeIds,
          parentId: result.parentId,
          message: `${result.committedNodeIds.length} nodes committed to ${draft.mapId}`,
        });
        return;
      }

      case "delete": {
        const deleted = deleteDraft(route.draftId);
        if (!deleted) {
          sendJson(res, 404, { ok: false, error: `Draft not found: ${route.draftId}` });
          return;
        }
        sendJson(res, 200, { ok: true, message: `Draft ${route.draftId} deleted` });
        return;
      }
    }
  } catch (err) {
    if (err instanceof SyntaxError) {
      sendJson(res, 400, { ok: false, error: "Invalid JSON body." });
      return;
    }
    const message = (err as Error).message || "Flash API error.";
    sendJson(res, 400, { ok: false, error: message });
  }
}

function addVaultWatchClient(mapId: string | null, res: http.ServerResponse): void {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });
  res.write(`retry: ${SSE_RETRY_MS}\n: connected\n\n`);
  vaultWatchClients.push({ mapId, res });
  pruneSseClients(vaultWatchClients, MAX_VAULT_WATCH_CLIENTS);
  res.on("close", () => {
    const idx = vaultWatchClients.findIndex((client) => client.res === res);
    if (idx !== -1) {
      vaultWatchClients.splice(idx, 1);
    }
  });
}

function broadcastVaultWatchEvent(event: VaultWatchEvent): void {
  const frame = `event: vault-watch\ndata: ${JSON.stringify(event)}\n\n`;
  for (let i = vaultWatchClients.length - 1; i >= 0; i -= 1) {
    const client = vaultWatchClients[i]!;
    if (client.mapId && client.mapId !== event.mapId) {
      continue;
    }
    try {
      client.res.write(frame);
    } catch {
      vaultWatchClients.splice(i, 1);
    }
  }
}

configureVaultWatchEmitter(broadcastVaultWatchEvent);
configureVaultWatchMapUpdateEmitter((mapId, savedAt) => {
  broadcastMapUpdate(mapId, savedAt, null);
});

async function handleVaultApi(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  route: Exclude<VaultRoute, null>,
): Promise<void> {
  try {
    if (route.action === "import") {
      const rawBody = await readRequestBody(req, res);
      const request = JSON.parse(rawBody) as VaultImportRequest;
      if (!request || typeof request.vaultPath !== "string" || request.vaultPath.trim().length === 0) {
        sendJson(res, 400, { ok: false, error: "vaultPath is required." });
        return;
      }
      validateVaultPath(request.vaultPath, { mustExist: true });

      beginSse(res);
      const result = await importVaultToSqlite(currentSqliteDbPath(), request, {
        onProgress(progress) {
          sendSseEvent(res, "vault-import-progress", progress);
        },
      });
      const held = await awaitDurableCommit(activeRecordStore());
      if (!held.ok) {
        sendSseEvent(res, "vault-import-error", { ok: false, code: held.code, error: held.error });
        res.end();
        return;
      }
      broadcastMapUpdate(result.mapId, result.savedAt, null);
      sendSseEvent(res, "vault-import-complete", {
        mapId: result.mapId,
        savedAt: result.savedAt,
        fileCount: result.fileCount,
        folderCount: result.folderCount,
        nodeCount: result.nodeCount,
        truncatedFiles: result.truncatedFiles,
        warnings: result.warnings,
      });
      res.end();
      return;
    }

    if (route.action === "export") {
      const rawBody = await readRequestBody(req, res);
      const request = JSON.parse(rawBody) as VaultExportRequest;
      if (!request?.mapId?.trim()) {
        sendJson(res, 400, { ok: false, error: "mapId is required." });
        return;
      }
      if (!request.vaultPath?.trim()) {
        sendJson(res, 400, { ok: false, error: "vaultPath is required." });
        return;
      }
      validateVaultPath(request.vaultPath, { mustExist: false, allowCreate: true });

      beginSse(res);
      const result = await exportVaultFromSqlite(currentSqliteDbPath(), request, {
        onProgress(progress) {
          sendSseEvent(res, "vault-export-progress", progress);
        },
      });
      sendSseEvent(res, "vault-export-complete", result);
      res.end();
      return;
    }

    if (route.action === "watch-start") {
      const rawBody = await readRequestBody(req, res);
      const request = JSON.parse(rawBody) as VaultWatchStartRequest;
      validateVaultPath(request.vaultPath, { mustExist: true });
      const status = startVaultWatch(currentSqliteDbPath(), request);
      sendJson(res, 200, status);
      return;
    }

    if (route.action === "watch-stop") {
      const rawBody = await readRequestBody(req, res);
      const request = JSON.parse(rawBody) as VaultWatchStopRequest;
      if (!request?.mapId?.trim()) {
        sendJson(res, 400, { ok: false, error: "mapId is required." });
        return;
      }
      const status = stopVaultWatch(request.mapId);
      if (!status) {
        sendJson(res, 404, { ok: false, error: "Watch session not found." });
        return;
      }
      sendJson(res, 200, status);
      return;
    }

    if (route.action === "status") {
      const url = new URL(req.url ?? "/", "http://localhost");
      const mapId = url.searchParams.get("mapId");
      if (mapId) {
        const status = getVaultWatchStatus(mapId);
        if (!status) {
          sendJson(res, 200, {
            ok: true,
            running: false,
            mapId,
            vaultPath: "",
            integrationMode: "off",
            sourceOfTruth: mapSourceOfTruth(),
            lastInboundAt: null,
            lastOutboundAt: null,
            lastError: null,
          });
          return;
        }
        sendJson(res, 200, status);
        return;
      }
      sendJson(res, 200, { ok: true, sessions: listVaultWatchStatuses() });
      return;
    }

    sendJson(res, 404, { ok: false, error: "Unknown vault endpoint." });
  } catch (err) {
    const message = err instanceof SyntaxError
      ? "Invalid JSON body."
      : ((err as Error).message || "Vault request failed.");
    if (!res.headersSent) {
      sendJson(res, err instanceof SyntaxError ? 400 : 400, { ok: false, error: message });
      return;
    }
    const eventName = route.action === "export" ? "vault-export-error" : "vault-import-error";
    sendSseEvent(res, eventName, { ok: false, error: message });
    res.end();
  }
}

async function handleBlueprintApi(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  route: Exclude<BlueprintRoute, null>,
): Promise<void> {
  try {
    if (route.action === "import") {
      const rawBody = await readRequestBody(req, res);
      const request = JSON.parse(rawBody) as BlueprintImportRequest;
      if (!request || typeof request.blueprintPath !== "string" || request.blueprintPath.trim().length === 0) {
        sendJson(res, 400, { ok: false, error: "blueprintPath is required." });
        return;
      }

      beginSse(res);
      const result = await importBlueprintToSqlite(currentSqliteDbPath(), request, {
        onProgress(progress) {
          sendSseEvent(res, "blueprint-import-progress", progress);
        },
      });
      const held = await awaitDurableCommit(activeRecordStore());
      if (!held.ok) {
        sendSseEvent(res, "blueprint-import-error", { ok: false, code: held.code, error: held.error });
        res.end();
        return;
      }
      broadcastMapUpdate(result.mapId, result.savedAt, null);
      sendSseEvent(res, "blueprint-import-complete", {
        mapId: result.mapId,
        savedAt: result.savedAt,
        chapterCount: result.chapterCount,
        statementCount: result.statementCount,
        nodeCount: result.nodeCount,
        linkCount: result.linkCount,
        warnings: result.warnings,
      });
      res.end();
      return;
    }
  } catch (err) {
    sendJson(res, 400, { ok: false, error: (err as Error).message || "Blueprint import failed." });
  }
}

// Cloud sync helpers removed — now handled by CloudSyncTransport implementations

const MAP_STATE_BODY_LIMIT_BYTES = 64 * 1024 * 1024;

function readRequestBody(req: http.IncomingMessage, res: http.ServerResponse, maxBytes = 10_000_000): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    let tooLarge = false;
    req.on("data", (chunk: Buffer) => {
      if (tooLarge) return;
      totalBytes += chunk.length;
      if (totalBytes > maxBytes) {
        tooLarge = true;
        chunks.length = 0;
        res.setHeader("Connection", "close");
        sendJson(res, 413, { error: "Request body too large.", limitBytes: maxBytes });
        reject(new Error("Request body too large."));
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (!tooLarge) resolve(Buffer.concat(chunks).toString("utf8"));
    });
    req.on("error", (err) => {
      reject(err);
    });
  });
}

type LinkRouteAction =
  | { kind: "create"; mapId: string }
  | { kind: "delete"; mapId: string; linkId: string };

function parseLinkRoute(urlPath: string, method: string): LinkRouteAction | null {
  const pathname = new URL(urlPath, "http://localhost").pathname;
  const createMatch = pathname.match(/^\/api\/maps\/([^/]+)\/links\/?$/);
  if (createMatch && method === "POST") {
    return { kind: "create", mapId: decodeURIComponent(createMatch[1]) };
  }
  const deleteMatch = pathname.match(/^\/api\/maps\/([^/]+)\/links\/([^/]+)\/?$/);
  if (deleteMatch && method === "DELETE") {
    return {
      kind: "delete",
      mapId: decodeURIComponent(deleteMatch[1]),
      linkId: decodeURIComponent(deleteMatch[2]),
    };
  }
  return null;
}

async function handleLinkApi(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  route: LinkRouteAction,
): Promise<void> {
  if (!route.mapId) {
    sendJson(res, 400, { ok: false, error: "Map id is required." });
    return;
  }

  let model: RapidMvpModel;
  try {
    model = RapidMvpModel.loadFromSqlite(currentSqliteDbPath(), route.mapId);
  } catch (err) {
    const message = (err as Error).message || "Unknown error";
    if (message === "Map not found.") {
      sendJson(res, 404, { ok: false, error: message });
    } else {
      sendJson(res, 500, { ok: false, error: message });
    }
    return;
  }

  try {
    if (route.kind === "create") {
      let body: {
        sourceNodeId?: unknown;
        targetNodeId?: unknown;
        relationType?: unknown;
        label?: unknown;
        direction?: unknown;
        style?: unknown;
        sourcePort?: unknown;
        targetPort?: unknown;
        attributes?: unknown;
      };
      try {
        const raw = await readRequestBody(req, res);
        body = raw.trim().length > 0 ? JSON.parse(raw) : {};
      } catch (err) {
        if (err instanceof SyntaxError) {
          sendJson(res, 400, { ok: false, error: "Invalid JSON body." });
          return;
        }
        throw err;
      }
      if (typeof body.sourceNodeId !== "string" || typeof body.targetNodeId !== "string") {
        sendJson(res, 400, { ok: false, error: "sourceNodeId and targetNodeId are required strings." });
        return;
      }
      const options: {
        relationType?: string;
        label?: string;
        direction?: LinkDirection;
        style?: LinkStyle;
        sourcePort?: LinkPort;
        targetPort?: LinkPort;
        attributes?: Record<string, string>;
      } = {};
      if (typeof body.relationType === "string") options.relationType = body.relationType;
      if (typeof body.label === "string") options.label = body.label;
      if (typeof body.direction === "string") options.direction = body.direction as LinkDirection;
      if (typeof body.style === "string") options.style = body.style as LinkStyle;
      if (typeof body.sourcePort === "string") options.sourcePort = body.sourcePort as LinkPort;
      if (typeof body.targetPort === "string") options.targetPort = body.targetPort as LinkPort;
      // addLink validates before mutating state; do not sanitize invalid writes.
      options.attributes = body.attributes as Record<string, string> | undefined;

      let linkId: string;
      try {
        linkId = model.addLink(body.sourceNodeId, body.targetNodeId, options);
      } catch (err) {
        sendJson(res, 400, { ok: false, error: (err as Error).message });
        return;
      }
      model.saveToSqlite(currentSqliteDbPath(), route.mapId);
      const savedAt = new Date().toISOString();
      const sourceTabId = (req.headers["x-m3e-tab-id"] as string) || null;
      broadcastMapUpdate(route.mapId, savedAt, sourceTabId);
      const link = model.state.links?.[linkId];
      await answerAfterCommit(res, 200, { ok: true, link });
      return;
    }

    if (route.kind === "delete") {
      try {
        model.removeLink(route.linkId);
      } catch (err) {
        const message = (err as Error).message || "Unknown error";
        if (message.startsWith("Link not found")) {
          sendJson(res, 404, { ok: false, error: message });
          return;
        }
        sendJson(res, 400, { ok: false, error: message });
        return;
      }
      model.saveToSqlite(currentSqliteDbPath(), route.mapId);
      const savedAt = new Date().toISOString();
      const sourceTabId = (req.headers["x-m3e-tab-id"] as string) || null;
      broadcastMapUpdate(route.mapId, savedAt, sourceTabId);
      await answerAfterCommit(res, 200, { ok: true });
      return;
    }
  } catch (err) {
    sendJson(res, 500, { ok: false, error: (err as Error).message || "Unknown error." });
  }
}

function labelForLayoutSnapshot(node: TreeNode | undefined): string {
  if (!node) return "Untitled";
  return node.aliasLabel?.trim() || node.text?.trim() || "Untitled";
}

function measureLayoutSnapshotNode(node: TreeNode | undefined, nodeId: string, displayRootId: string): LayoutNodeMetric {
  const label = labelForLayoutSnapshot(node);
  const fontSize = nodeId === displayRootId ? 18 : 14;
  const minWidth = nodeId === displayRootId ? 180 : 110;
  const width = Math.max(minWidth, Math.min(280, label.length * fontSize * 0.62 + 36));
  const height = nodeId === displayRootId ? 58 : 38;
  return { w: Math.round(width), h: height, fontSize, labelLines: [label.slice(0, 48)] };
}

function parseLayoutSnapshotDirection(rawDirection: string | null): LayoutDirection | null {
  switch (rawDirection) {
    case "right":
    case "left":
    case "down":
    case "up":
    case "left/right":
    case "up/down":
      return rawDirection;
    default:
      return null;
  }
}

function buildLayoutSnapshot(state: AppState, scopeId: string | null, direction: LayoutDirection = "right"): {
  input: {
    graph: { nodeIds: string[]; children: Record<string, string[]>; graphLinks: NonNullable<AppState["links"]>[string][] };
    boxSizes: Record<string, LayoutNodeMetric>;
    mode: "Tree";
    options: LayoutOptions;
  };
  result: LayoutResult;
} {
  const displayRootId = scopeId && state.nodes[scopeId] ? scopeId : state.rootId;
  const nodeIds: string[] = [];
  const children: Record<string, string[]> = {};
  const collect = (nodeId: string): void => {
    const node = state.nodes[nodeId];
    if (!node || nodeIds.includes(nodeId)) return;
    nodeIds.push(nodeId);
    children[nodeId] = (node.children || []).filter((childId) => Boolean(state.nodes[childId]));
    children[nodeId]!.forEach(collect);
  };
  collect(displayRootId);
  const boxSizes: Record<string, LayoutNodeMetric> = {};
  nodeIds.forEach((nodeId) => {
    boxSizes[nodeId] = measureLayoutSnapshotNode(state.nodes[nodeId], nodeId, displayRootId);
  });
  const graphLinks = Object.values(state.links || {});
  const graph: VisibleLayoutGraph = {
    nodeIds,
    childrenOf: (nodeId) => children[nodeId] || [],
    graphLinks,
  };
  const options: LayoutOptions = {
    displayRootId,
    structuredMode: "Tree",
    space: "normal",
    direction,
  };
  return {
    input: {
      graph: { nodeIds, children, graphLinks },
      boxSizes,
      mode: "Tree",
      options,
    },
    result: layoutPortLayout(graph, boxSizes, "Tree", options),
  };
}

async function handleLayoutSnapshotApi(req: http.IncomingMessage, res: http.ServerResponse, mapId: string): Promise<boolean> {
  if (req.method !== "GET") {
    sendJson(res, 405, { ok: false, error: "Method not allowed." });
    return true;
  }
  const url = new URL(req.url ?? "/", "http://localhost");
  const rawDirection = url.searchParams.get("direction");
  const direction = rawDirection === null ? "right" : parseLayoutSnapshotDirection(rawDirection);
  if (!direction) {
    sendJson(res, 400, { ok: false, error: "Invalid layout direction." });
    return true;
  }
  try {
    const savedDoc = await RapidMvpModel.loadSavedMapForDisplay(currentSqliteDbPath(), mapId);
    const snapshot = buildLayoutSnapshot(savedDoc.state, url.searchParams.get("scope"), direction);
    sendJson(res, 200, {
      ok: true,
      mapId,
      savedAt: savedDoc.savedAt,
      source: "createAppServer",
      ...snapshot,
    });
  } catch (err) {
    const message = (err as Error).message || "Unknown error";
    sendJson(res, message === "Map not found." ? 404 : 500, { ok: false, error: message });
  }
  return true;
}

function rectFromLayoutPosition(pos: { x: number; y: number; w: number; h: number }): { x: number; y: number; w: number; h: number } {
  return { x: pos.x, y: pos.y - pos.h / 2, w: pos.w, h: pos.h };
}

function buildEdgePortSnapshot(state: AppState, scopeId: string | null): {
  source: "createAppServer";
  snapshots: Array<{
    relation: { kind: "parent-child"; parentNodeId: string; childNodeId: string };
    branchSide?: "left" | "right";
    ports: unknown;
    path: unknown;
  }>;
} {
  const layoutSnapshot = buildLayoutSnapshot(state, scopeId);
  const snapshots: Array<{
    relation: { kind: "parent-child"; parentNodeId: string; childNodeId: string };
    branchSide?: "left" | "right";
    ports: unknown;
    path: unknown;
  }> = [];
  layoutSnapshot.input.graph.nodeIds.forEach((parentNodeId) => {
    const parentPos = layoutSnapshot.result.pos[parentNodeId];
    if (!parentPos) return;
    (layoutSnapshot.input.graph.children[parentNodeId] || []).forEach((childNodeId) => {
      const childPos = layoutSnapshot.result.pos[childNodeId];
      if (!childPos) return;
      const relation = { kind: "parent-child" as const, parentNodeId, childNodeId };
      const routed = routeParentChildEdge({
        relation,
        parentRect: rectFromLayoutPosition(parentPos),
        childRect: rectFromLayoutPosition(childPos),
        childPosition: childPos,
        surfaceMode: "tree",
        direction: "right",
        routeStyle: "orthogonal",
      });
      snapshots.push({ relation, branchSide: childPos.branchSide, ports: routed.ports, path: routed.path });
    });
  });
  return { source: "createAppServer", snapshots };
}

async function handleEdgePortSnapshotApi(req: http.IncomingMessage, res: http.ServerResponse, mapId: string): Promise<boolean> {
  if (req.method !== "GET") {
    sendJson(res, 405, { ok: false, error: "Method not allowed." });
    return true;
  }
  const url = new URL(req.url ?? "/", "http://localhost");
  try {
    const savedDoc = await RapidMvpModel.loadSavedMapForDisplay(currentSqliteDbPath(), mapId);
    sendJson(res, 200, {
      ok: true,
      mapId,
      ...buildEdgePortSnapshot(savedDoc.state, url.searchParams.get("scope")),
    });
  } catch (err) {
    const message = (err as Error).message || "Unknown error";
    sendJson(res, message === "Map not found." ? 404 : 500, { ok: false, error: message });
  }
  return true;
}

/** The scope root a viewer in scope view names on its writes, or null. */
function scopeViewHeader(req: http.IncomingMessage): string | null {
  const raw = req.headers[SCOPE_VIEW_HEADER.toLowerCase()];
  const value = (Array.isArray(raw) ? raw[0] : raw)?.trim();
  return value ? decodeURIComponent(value) : null;
}

/** GET /api/maps/<id>?scope=<nodeId>&view=scope: only the nodes that belong to that scope. */
async function sendScopeView(res: http.ServerResponse, mapId: string, scopeId: string): Promise<void> {
  try {
    const savedDoc = await RapidMvpModel.loadSavedMapForDisplay(currentSqliteDbPath(), mapId);
    const { state, view } = extractScopeView(savedDoc.state, scopeId);
    sendJson(res, 200, { version: savedDoc.version, savedAt: savedDoc.savedAt, state, scopeView: view });
  } catch (err) {
    if (!(err instanceof ScopeViewError)) throw err;
    sendJson(res, err.code === "NODE_NOT_FOUND" ? 404 : 400, {
      ok: false,
      error: { code: err.code === "NODE_NOT_FOUND" ? "SCOPE_NOT_FOUND" : "SCOPE_INVALID", message: err.message },
    });
  }
}

/** The current state for a conflict answer. A viewer in scope view gets the scope view of it, not the whole map. */
function conflictCurrentState(req: http.IncomingMessage, state: object | null): { state: object | null; scopeView?: ScopeViewInfo } {
  const scopeId = scopeViewHeader(req);
  if (scopeId === null || state === null) return { state };
  try {
    const extracted = extractScopeView(state as AppState, scopeId);
    return { state: extracted.state, scopeView: extracted.view };
  } catch {
    return { state: null };
  }
}

function parseMapCommandRoute(urlPath: string): string | null {
  const match = new URL(urlPath, "http://localhost").pathname.match(/^\/api\/maps\/([^/]+)\/commands$/);
  return match ? decodeURIComponent(match[1]!) : null;
}

async function handleMapCommandApi(req: http.IncomingMessage, res: http.ServerResponse, mapId: string): Promise<void> {
  if (req.method !== "POST") {
    sendJson(res, 405, { error: "Method not allowed." });
    return;
  }
  let saveAcquired = false;
  try {
    const rawBody = await readRequestBody(req, res, MAP_STATE_BODY_LIMIT_BYTES);
    if (activeMapSaves.has(mapId)) {
      sendJson(res, 409, { ok: false, code: "DOC_CONFLICT", error: "A map save is already in progress." });
      return;
    }
    // A map bound to a live vault writes the Markdown first. That order lives in
    // the whole-map save, so such a map is answered as "not here" and the viewer
    // falls back to it.
    if (getVaultWatchStatus(mapId)) {
      sendJson(res, 404, { error: "Live vault maps are saved through the whole-map route.", code: "LIVE_VAULT_WHOLE_SAVE" });
      return;
    }
    activeMapSaves.add(mapId);
    saveAcquired = true;
    const command = JSON.parse(rawBody) as MapCommand;
    const viewer = accountForConnection({ kind: "viewer" });
    const result = commitMapCommand(currentSqliteDbPath(), mapId, command, undefined, viewer.accountId);
    if (!result.ok) {
      if (result.code === "NOT_FOUND") {
        sendJson(res, 404, { error: "Map not found." });
        return;
      }
      if (result.code === "ENGINE_BEHIND") {
        sendJson(res, 503, { ok: false, code: "ENGINE_BEHIND", error: "The storage engine is behind. Retry later." });
        return;
      }
      if (result.code === "BLOB_MISSING") {
        sendJson(res, 400, { ok: false, code: "BLOB_MISSING", error: result.message });
        return;
      }
      if (result.code === "CONFLICT") {
        sendJson(res, 409, {
          ok: false,
          code: "DOC_NODE_CONFLICT_Q",
          conflictKind: "Q",
          error: "Concurrent edits changed the same node differently.",
          mapId,
          savedAt: result.current?.savedAt ?? null,
          ...conflictCurrentState(req, result.current?.state ?? null),
          conflicts: result.conflicts,
        });
        return;
      }
      sendJson(res, 400, { error: result.code === "INVALID_STATE" ? "Invalid model before save." : "Invalid Command." });
      return;
    }
    const sourceTabId = (req.headers["x-m3e-tab-id"] as string) || null;
    broadcastMapUpdate(mapId, result.savedAt, sourceTabId);
    if (!result.replayed) handleMapSavedForVaultWatch(currentSqliteDbPath(), mapId);
    await answerAfterCommit(res, 200, {
      ok: true,
      savedAt: result.savedAt,
      seq: result.seq,
      mapId,
      integrationMode: "off",
      sourceOfTruth: mapSourceOfTruth(),
    });
  } catch (err) {
    if (res.headersSent) return;
    const message = (err as Error).message || "Unknown error";
    if (err instanceof SyntaxError) sendJson(res, 400, { error: "Invalid JSON body." });
    else sendJson(res, 400, { error: message });
  } finally {
    if (saveAcquired) activeMapSaves.delete(mapId);
  }
}

async function handleApi(req: http.IncomingMessage, res: http.ServerResponse, mapId: string): Promise<boolean> {
  if (!mapId) {
    sendJson(res, 400, { error: "Map id is required." });
    return true;
  }

  const url = new URL(req.url ?? "/", "http://localhost");
  const scopeParam = url.searchParams.get("scope");
  const depthParam = url.searchParams.get("depth");

  if (req.method === "GET") {
    const waited = await enforceMinSeq(url.searchParams.get("minSeq"));
    if (!waited.ok) {
      sendJson(res, waited.status, waited.body);
      return true;
    }
    try {
      if (scopeParam && scopeParam.trim().length > 0 && url.searchParams.get("view") === "scope") {
        await sendScopeView(res, mapId, scopeParam.trim());
        return true;
      }
      if (scopeParam && scopeParam.trim().length > 0) {
        const scopeId = scopeParam.trim();
        let depth: number | undefined;
        if (depthParam !== null) {
          const n = Number(depthParam);
          if (!Number.isFinite(n) || n < 0) {
            sendJson(res, 400, {
              ok: false,
              error: { code: "SCOPE_INVALID", message: `Invalid depth parameter: ${depthParam}` },
            });
            return true;
          }
          depth = Math.floor(n);
        }
        const displayed = await RapidMvpModel.loadSavedMapForDisplay(currentSqliteDbPath(), mapId);
        const displayedModel = RapidMvpModel.fromJSON(displayed.state);
        const displayedErrors = displayedModel.validate();
        if (displayedErrors.length > 0) throw new Error(`Invalid model after load: ${displayedErrors.join(" | ")}`);
        const result = RapidMvpModel.scopedRead(displayedModel.toJSON(), mapId, scopeId, depth);
        if (!result.ok) {
          sendJson(res, 404, { ok: false, error: result.error });
          return true;
        }
        sendJson(res, 200, {
          version: result.map.version,
          savedAt: result.map.savedAt,
          state: result.map.state,
          scope: {
            rootId: scopeId,
            depth: depth === undefined ? null : depth,
            nodeCount: result.nodeCount,
          },
        });
        return true;
      }
      const savedDoc = await RapidMvpModel.loadSavedMapForDisplay(currentSqliteDbPath(), mapId);
      sendJson(res, 200, savedDoc);
    } catch (err) {
      const message = (err as Error).message || "Unknown error";
      if (message === "Map not found.") {
        sendJson(res, 404, { error: message });
      } else if (message === "Unsupported or invalid save format." || message.startsWith("Invalid model after load:")) {
        sendJson(res, 400, { error: message });
      } else {
        sendJson(res, 500, { error: message });
      }
    }
    return true;
  }

  if (req.method === "POST") {
    let saveAcquired = false;
    try {
      const rawBody = await readRequestBody(req, res, MAP_STATE_BODY_LIMIT_BYTES);
      // A viewer in scope view holds only part of the map: its state must never replace the map or a subtree.
      if (scopeViewHeader(req) !== null) {
        sendJson(res, 409, {
          ok: false,
          code: "SCOPE_VIEW_WHOLE_SAVE",
          error: "A viewer in scope view (partial load) cannot save the whole map. Its edits are saved as Commands.",
        });
        return true;
      }
      if (activeMapSaves.has(mapId)) {
        sendJson(res, 409, { ok: false, code: "DOC_CONFLICT", error: "A map save is already in progress." });
        return true;
      }
      activeMapSaves.add(mapId);
      saveAcquired = true;
      const parsed = JSON.parse(rawBody) as { state?: unknown; baseSavedAt?: unknown; baseState?: unknown; force?: unknown };
      const candidate = parsed && parsed.state ? parsed : { state: parsed };
      if (!candidate.state || typeof candidate.state !== "object") {
        sendJson(res, 400, { error: "Invalid JSON format." });
        return true;
      }
      if (!(candidate.state as Record<string, unknown>).nodes) {
        sendJson(res, 400, { error: "Missing required field: nodes." });
        return true;
      }
      const nodesObj = (candidate.state as Record<string, unknown>).nodes;
      if (typeof nodesObj === "object" && nodesObj !== null && Object.keys(nodesObj).length === 0) {
        sendJson(res, 400, { error: "State contains no nodes — refusing to save empty map." });
        return true;
      }

      // Scoped write: only replace the subtree rooted at scope.
      if (scopeParam && scopeParam.trim().length > 0) {
        const scopeId = scopeParam.trim();
        const result = RapidMvpModel.writeScopedState(
          currentSqliteDbPath(),
          mapId,
          scopeId,
          candidate.state as never,
        );
        if (!result.ok) {
          const status = result.error.code === "SCOPE_NOT_FOUND" ? 404 : 400;
          sendJson(res, status, { ok: false, error: result.error });
          return true;
        }
        const sourceTabId = (req.headers["x-m3e-tab-id"] as string) || null;
        broadcastMapUpdate(mapId, result.savedAt, sourceTabId);
        await answerAfterCommit(res, 200, {
          ok: true,
          savedAt: result.savedAt,
          mapId: mapId,
          scope: { rootId: scopeId, replacedNodeCount: result.replacedNodeCount },
        });
        return true;
      }

      const model = RapidMvpModel.fromJSON(candidate.state as never);
      const errors = model.validate();
      if (errors.length > 0) {
        sendJson(res, 400, { error: `Invalid model before save: ${errors.join(" | ")}` });
        return true;
      }

      const commitRevision = RapidMvpModel.mapExists(currentSqliteDbPath(), mapId)
        ? RapidMvpModel.savedRevision(RapidMvpModel.loadSavedMapFromSqlite(currentSqliteDbPath(), mapId)) : null;
      const force = Boolean(parsed?.force);
      const baseSavedAt = typeof parsed?.baseSavedAt === "string" ? parsed.baseSavedAt : null;
      const baseState = parsed?.baseState && typeof parsed.baseState === "object"
        ? parsed.baseState as AppState
        : null;
      if (!force) {
        try {
          const currentDoc = RapidMvpModel.loadSavedMapFromSqlite(currentSqliteDbPath(), mapId);
          if (baseSavedAt && currentDoc.savedAt !== baseSavedAt) {
            if (baseState) {
              const merge = mergeLocalNodeChanges(baseState, currentDoc.state, model.toJSON());
              if (!merge.ok) {
                sendJson(res, 409, {
                  ok: false,
                  code: "DOC_NODE_CONFLICT_Q",
                  conflictKind: "Q",
                  error: "Concurrent edits changed the same node differently.",
                  mapId: mapId,
                  savedAt: currentDoc.savedAt,
                  state: currentDoc.state,
                  conflicts: merge.conflicts,
                });
                return true;
              }
              const mergedModel = RapidMvpModel.fromJSON(merge.state);
              const mergeErrors = mergedModel.validate();
              if (mergeErrors.length > 0) {
                sendJson(res, 400, { error: `Invalid merged model before save: ${mergeErrors.join(" | ")}` });
                return true;
              }
              const liveWrite = await writeMapToVaultNow(currentSqliteDbPath(), mapId, mergedModel.toJSON());
              // Preserve the existing live-vault commit protocol. MCP currently declines that storage owner.
              if (liveWrite) mergedModel.saveToSqlite(currentSqliteDbPath(), mapId);
              else mergedModel.saveToSqliteIfUnchanged(currentSqliteDbPath(), mapId, RapidMvpModel.savedRevision(currentDoc));
              const savedAt = RapidMvpModel.loadSavedMapFromSqlite(currentSqliteDbPath(), mapId).savedAt;
              const sourceTabId = (req.headers["x-m3e-tab-id"] as string) || null;
              broadcastMapUpdate(mapId, savedAt, sourceTabId);
              if (!liveWrite) {
                handleMapSavedForVaultWatch(currentSqliteDbPath(), mapId);
              }
              await answerAfterCommit(res, 200, {
                ok: true,
                savedAt,
                mapId: mapId,
                merged: true,
                mergedNodeIds: merge.mergedNodeIds,
                integrationMode: liveWrite?.integrationMode ?? "off",
                sourceOfTruth: liveWrite?.sourceOfTruth ?? mapSourceOfTruth(),
                ...(liveWrite ? { vaultPath: liveWrite.vaultPath } : {}),
              });
              return true;
            }
            sendJson(res, 409, {
              ok: false,
              code: "DOC_CONFLICT",
              error: "Map changed externally. Choose which version to keep.",
              mapId: mapId,
              savedAt: currentDoc.savedAt,
              state: currentDoc.state,
            });
            return true;
          }
        } catch (err) {
          if ((err as Error).message !== "Map not found.") {
            throw err;
          }
        }
      }

      const liveWrite = await writeMapToVaultNow(currentSqliteDbPath(), mapId, model.toJSON());
      if (commitRevision && !liveWrite) model.saveToSqliteIfUnchanged(currentSqliteDbPath(), mapId, commitRevision);
      else model.saveToSqlite(currentSqliteDbPath(), mapId);
      const savedAt = RapidMvpModel.loadSavedMapFromSqlite(currentSqliteDbPath(), mapId).savedAt;
      const sourceTabId = (req.headers["x-m3e-tab-id"] as string) || null;
      broadcastMapUpdate(mapId, savedAt, sourceTabId);
      if (!liveWrite) {
        handleMapSavedForVaultWatch(currentSqliteDbPath(), mapId);
      }
      await answerAfterCommit(res, 200, {
        ok: true,
        savedAt,
        mapId: mapId,
        integrationMode: liveWrite?.integrationMode ?? "off",
        sourceOfTruth: liveWrite?.sourceOfTruth ?? mapSourceOfTruth(),
        ...(liveWrite ? { vaultPath: liveWrite.vaultPath } : {}),
      });
    } catch (err) {
      const message = (err as Error).message || "Unknown error";
      if (message === "REVISION_CONFLICT") {
        sendJson(res, 409, { ok: false, code: "DOC_CONFLICT", error: "The map changed during save. Refresh before retrying." });
      } else if (err instanceof SyntaxError) {
        sendJson(res, 400, { error: "Invalid JSON body." });
      } else {
        sendJson(res, 400, { error: message });
      }
    } finally {
      if (saveAcquired) activeMapSaves.delete(mapId);
    }
    return true;
  }

  sendJson(res, 405, { error: "Method not allowed." });
  return true;
}

function requestWorkspaceId(url: URL, body: Record<string, unknown>): string {
  const fromBody = typeof body.workspaceId === "string" ? body.workspaceId.trim() : "";
  const fromQuery = url.searchParams.get("ws")?.trim() || url.searchParams.get("workspaceId")?.trim() || "";
  return fromBody || fromQuery || WORKSPACE_ID;
}

function requestAgentId(url: URL, body: Record<string, unknown>): string {
  const fromBody = typeof body.agentId === "string" ? body.agentId.trim() : "";
  const fromQuery = url.searchParams.get("agentId")?.trim() || "";
  return fromBody || fromQuery || "default";
}

interface LocalNodeConflict {
  nodeId: string;
  baseText: string | null;
  localText: string | null;
  currentText: string | null;
}

type LocalMergeResult =
  | { ok: true; state: AppState; mergedNodeIds: string[] }
  | { ok: false; conflicts: LocalNodeConflict[] };

function cloneAppState(state: AppState): AppState {
  return JSON.parse(JSON.stringify(state)) as AppState;
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(stableJson).join(",")}]`;
  }
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record).sort().map((key) => `${JSON.stringify(key)}:${stableJson(record[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function nodeFingerprint(node: TreeNode | undefined): string {
  return node ? stableJson(node) : "__missing__";
}

function nodeTextForConflict(node: TreeNode | undefined): string | null {
  return node ? node.text : null;
}

function mergeLocalNodeChanges(baseState: AppState, currentState: AppState, localState: AppState): LocalMergeResult {
  const merged = cloneAppState(currentState);
  const nodeIds = new Set<string>([
    ...Object.keys(baseState.nodes || {}),
    ...Object.keys(currentState.nodes || {}),
    ...Object.keys(localState.nodes || {}),
  ]);
  const conflicts: LocalNodeConflict[] = [];
  const mergedNodeIds: string[] = [];

  for (const nodeId of nodeIds) {
    const baseNode = baseState.nodes?.[nodeId];
    const currentNode = currentState.nodes?.[nodeId];
    const localNode = localState.nodes?.[nodeId];
    const baseFingerprint = nodeFingerprint(baseNode);
    const currentFingerprint = nodeFingerprint(currentNode);
    const localFingerprint = nodeFingerprint(localNode);
    const currentChanged = currentFingerprint !== baseFingerprint;
    const localChanged = localFingerprint !== baseFingerprint;

    if (!localChanged) {
      continue;
    }
    if (currentChanged && currentFingerprint !== localFingerprint) {
      conflicts.push({
        nodeId,
        baseText: nodeTextForConflict(baseNode),
        localText: nodeTextForConflict(localNode),
        currentText: nodeTextForConflict(currentNode),
      });
      continue;
    }

    if (localNode) {
      merged.nodes[nodeId] = JSON.parse(JSON.stringify(localNode)) as TreeNode;
    } else {
      delete merged.nodes[nodeId];
      for (const node of Object.values(merged.nodes)) {
        node.children = (node.children || []).filter((childId) => childId !== nodeId);
      }
    }
    mergedNodeIds.push(nodeId);
  }

  if (conflicts.length > 0) {
    return { ok: false, conflicts };
  }
  return { ok: true, state: merged, mergedNodeIds };
}

type RapidMapifyAction = "detail" | "examples" | "classify" | "related";

interface RapidMapifyFragment {
  opId: string;
  action: RapidMapifyAction;
  source: "mapify_teacher_fixture" | "m3e_local_mf_h_fallback";
  fragment: string;
  diagnostics: string[];
  teacherLabels: string[];
}

interface MapifyTeacherDeltaNode {
  text?: unknown;
  children?: MapifyTeacherDeltaNode[];
}

interface MapifyTeacherDeltaAction {
  type?: unknown;
  parentId?: unknown;
  nodes?: MapifyTeacherDeltaNode[];
}

interface MapifyTeacherDelta {
  opId?: unknown;
  actions?: MapifyTeacherDeltaAction[];
}

const RAPID_MAPIFY_ORACLE_AGENT_ID = "rapid-mapify-oracle";
const CAS_PN_GENERATE_AGENT_ID = "cas-pn-generate";
const CAS_PN_OPERATION = "pn-generate";
const RAPID_MAPIFY_ORACLE_ROOT = path.join(REPO_ROOT, "tools", "rapid_mapify_oracle");
const BIOLOGY_RF1_TEACHER_DELTA = path.join(
  RAPID_MAPIFY_ORACLE_ROOT,
  "fixtures",
  "biology",
  "mapify_teacher_delta.json",
);

function normalizeRapidMapifyAction(raw: unknown): RapidMapifyAction {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (value === "examples" || value === "classify" || value === "related" || value === "detail") {
    return value;
  }
  return "detail";
}

function progressiveOperationId(action: RapidMapifyAction, requested: unknown): string {
  if (typeof requested === "string" && requested.trim()) return requested.trim();
  if (action === "examples") return "RF2.addExamples";
  if (action === "classify") return "RF3.addSubtypes";
  if (action === "related") return "RF6.addRelatedTopics";
  return "RF1.expandSelectedNode";
}

function readJsonFile<T>(filePath: string): T {
  return JSON.parse(fs.readFileSync(filePath, "utf8")) as T;
}

function teacherDeltaLabels(delta: MapifyTeacherDelta): string[] {
  const labels: string[] = [];
  for (const action of delta.actions || []) {
    if (action.type !== "appendChildren" || !Array.isArray(action.nodes)) {
      continue;
    }
    for (const node of action.nodes) {
      const label = typeof node.text === "string" ? node.text.trim() : "";
      if (label) labels.push(label);
    }
  }
  return labels;
}

function labelsToMfH(labels: string[]): string {
  return labels.map((label) => `# ${label}`).join("\n");
}

function resolveLocalRapidMfHLabels(selectedLabel: string, action: RapidMapifyAction): string[] {
  const biologyExamples: Record<string, string[]> = {
    "動物": ["哺乳類", "鳥類", "魚類"],
    "哺乳類": ["ヒト", "イヌ", "クジラ"],
    "鳥類": ["スズメ", "ペンギン"],
    "魚類": ["サケ", "マグロ", "タイ", "フグ"],
    "植物": ["サクラ", "イネ", "スギ"],
    "被子植物": ["サクラ", "イネ"],
    "裸子植物": ["スギ"],
    "菌類": ["シイタケ", "酵母", "カビ"],
  };
  const biologyClassifications: Record<string, string[]> = {
    "動物": ["哺乳類", "鳥類", "魚類"],
    "植物": ["被子植物", "裸子植物"],
    "菌類": ["担子菌類", "子嚢菌類", "接合菌類"],
    "魚類": ["硬骨魚類", "軟骨魚類"],
  };
  const biologyRelated: Record<string, string[]> = {
    "菌類": ["胞子", "菌糸", "分解者"],
    "魚類": ["水中生活", "鰓呼吸", "変温動物"],
    "動物": ["脊椎動物", "無脊椎動物", "生態系"],
  };
  const biologyDetails: Record<string, string[]> = {
    "菌類": ["光合成をしない", "胞子で増える", "菌糸を伸ばす"],
    "魚類": ["水中で生活する", "鰓で呼吸する", "ひれで泳ぐ"],
    "動物": ["自分で動ける", "他の生物を食べる", "感覚器官を持つ"],
  };
  const byAction: Record<RapidMapifyAction, Record<string, string[]>> = {
    detail: biologyDetails,
    examples: biologyExamples,
    classify: biologyClassifications,
    related: biologyRelated,
  };
  return byAction[action][selectedLabel] || [];
}

function hasChildLabels(state: AppState, nodeId: string, labels: string[]): boolean {
  const node = state.nodes[nodeId];
  if (!node) return false;
  const childLabels = new Set(
    (node.children || [])
      .map((childId) => state.nodes[childId]?.text?.trim())
      .filter((value): value is string => Boolean(value)),
  );
  return labels.every((label) => childLabels.has(label));
}

function ancestorLabels(state: AppState, nodeId: string): string[] {
  const labels: string[] = [];
  let currentId = state.nodes[nodeId]?.parentId ?? null;
  while (currentId) {
    const current: TreeNode | undefined = state.nodes[currentId];
    if (!current) break;
    labels.unshift(current.text);
    currentId = current.parentId;
  }
  return labels;
}

function progressiveNodeAddress(state: AppState, mapId: string, nodeId: string): string {
  const labels: string[] = [];
  let currentId: string | null = nodeId;
  while (currentId) {
    const current: TreeNode | undefined = state.nodes[currentId];
    if (!current) break;
    labels.unshift(current.text);
    currentId = current.parentId;
  }
  return `M:(${mapId})> ${labels.join(" > ")}`;
}

function isDescendantOf(state: AppState, nodeId: string, ancestorId: string): boolean {
  let currentId: string | null = nodeId;
  while (currentId) {
    if (currentId === ancestorId) return true;
    currentId = state.nodes[currentId]?.parentId ?? null;
  }
  return false;
}

function progressiveScopeMfH(state: AppState, scopeId: string, maxNodes = 120): string {
  const lines: string[] = [];
  const visit = (nodeId: string, depth: number): void => {
    if (lines.length >= maxNodes) return;
    const node = state.nodes[nodeId];
    if (!node) return;
    const label = node.text.replace(/[\r\n]+/g, " ").trim() || "(untitled)";
    lines.push(`${"#".repeat(depth + 1)} ${label}`);
    for (const childId of node.children || []) visit(childId, depth + 1);
  };
  visit(scopeId, 0);
  if (lines.length >= maxNodes) lines.push("<!-- scope truncated at 120 nodes -->");
  return lines.join("\n");
}

function progressiveScopeContext(
  state: AppState,
  mapId: string,
  selectedNodeId: string,
  requestedScopeId: string,
): { scopeAddress: string; selectedAddress: string; scopeMfH: string } {
  const selected = state.nodes[selectedNodeId];
  if (!selected) throw new Error(`Selected node not found: ${selectedNodeId}`);
  const scopeId = requestedScopeId && state.nodes[requestedScopeId] && isDescendantOf(state, selectedNodeId, requestedScopeId)
    ? requestedScopeId
    : state.rootId;
  return {
    scopeAddress: progressiveNodeAddress(state, mapId, scopeId),
    selectedAddress: progressiveNodeAddress(state, mapId, selectedNodeId),
    scopeMfH: progressiveScopeMfH(state, scopeId),
  };
}

function resolveRapidMapifyFragment(
  state: AppState,
  selectedNodeId: string,
  action: RapidMapifyAction,
  requestedOpId: string,
): RapidMapifyFragment {
  const selected = state.nodes[selectedNodeId];
  if (!selected) {
    throw new Error(`Selected node not found: ${selectedNodeId}`);
  }
  const opId = requestedOpId.trim() || (
    action === "examples" ? "RF2.addExamples"
      : action === "classify" ? "RF3.addSubtypes"
        : action === "related" ? "RF6.addRelatedTopics"
          : "RF1.expandSelectedNode"
  );
  const diagnostics: string[] = [];

  const shouldUseBiologyRf1 =
    selected.text.trim() === "動物" &&
    (action === "classify" || opId === "RF1.expandSelectedNode" || opId === "RF3.addSubtypes") &&
    hasChildLabels(state, selectedNodeId, ["哺乳類", "鳥類", "魚類"]) &&
    fs.existsSync(BIOLOGY_RF1_TEACHER_DELTA);

  if (shouldUseBiologyRf1) {
    const teacher = readJsonFile<MapifyTeacherDelta>(BIOLOGY_RF1_TEACHER_DELTA);
    const labels = teacherDeltaLabels(teacher);
    if (labels.length > 0) {
      diagnostics.push("Mapify teacher fixture BIO-RF1-ANIMALS-EXPAND-001 matched selected node 動物.");
      return {
        opId: String(teacher.opId || "RF1.expandSelectedNode"),
        action,
        source: "mapify_teacher_fixture",
        fragment: labelsToMfH(labels),
        diagnostics,
        teacherLabels: labels,
      };
    }
    throw new Error("Mapify teacher fixture BIO-RF1-ANIMALS-EXPAND-001 produced no labels.");
  }

  diagnostics.push("No Mapify teacher fixture matched this Rapid context.");
  const localLabels = resolveLocalRapidMfHLabels(selected.text.trim(), action);
  if (localLabels.length > 0) {
    diagnostics.push(`Local MF-H fallback matched selected node ${selected.text.trim()} for ${opId}.`);
    return {
      opId,
      action,
      source: "m3e_local_mf_h_fallback",
      fragment: labelsToMfH(localLabels),
      diagnostics,
      teacherLabels: localLabels,
    };
  }
  throw new Error(
    `Unsupported Rapid Mapify Oracle benchmark: selected="${selected.text.trim()}", opId="${opId}", action="${action}". `
      + "No fallback generation is allowed for this experiment.",
  );
}

function sameNodeLabel(a: string, b: string): boolean {
  return a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();
}

function isAliasNodeRecord(node: TreeNode): boolean {
  return node.nodeType === "alias";
}

function findExistingChildByLabel(state: AppState, parentId: string, label: string): TreeNode | null {
  const parent = state.nodes[parentId];
  if (!parent) return null;
  for (const childId of parent.children || []) {
    const child = state.nodes[childId];
    if (child && !isAliasNodeRecord(child) && sameNodeLabel(child.text, label)) {
      return child;
    }
  }
  return null;
}

function appendMfHNodesToParent(
  state: AppState,
  parentNodeId: string,
  fragment: string,
): { added: Array<{ id: string; parentId: string; label: string }>; merged: Array<{ id: string; parentId: string; label: string }> } {
  const parent = state.nodes[parentNodeId];
  if (!parent) {
    throw new Error(`Parent node not found: ${parentNodeId}`);
  }
  if (isAliasNodeRecord(parent)) {
    throw new Error("Alias nodes cannot own appended subtrees.");
  }

  const parsed = parseIndentedTextToNodes(fragment, parentNodeId, newNodeId);
  if (parsed.length === 0) {
    throw new Error("MF-H fragment produced no nodes.");
  }
  const parsedById = new Map(parsed.map((node) => [node.id, node]));
  const added: Array<{ id: string; parentId: string; label: string }> = [];
  const merged: Array<{ id: string; parentId: string; label: string }> = [];

  const applyNode = (fragmentNode: TreeNode, targetParentId: string): void => {
    const existing = findExistingChildByLabel(state, targetParentId, fragmentNode.text);
    let targetId: string;
    if (existing) {
      targetId = existing.id;
      merged.push({ id: existing.id, parentId: targetParentId, label: existing.text });
    } else {
      targetId = fragmentNode.id;
      state.nodes[targetId] = {
        ...fragmentNode,
        parentId: targetParentId,
        children: [],
      };
      state.nodes[targetParentId]!.children.push(targetId);
      added.push({ id: targetId, parentId: targetParentId, label: fragmentNode.text });
    }

    for (const childId of fragmentNode.children || []) {
      const child = parsedById.get(childId);
      if (child) applyNode(child, targetId);
    }
  };

  for (const root of parsed.filter((node) => node.parentId === parentNodeId)) {
    applyNode(root, parentNodeId);
  }
  return { added, merged };
}

async function handleAgentMapApi(req: http.IncomingMessage, res: http.ServerResponse, route: AgentMapRoute): Promise<boolean> {
  const url = new URL(req.url ?? "/", "http://localhost");
  const sourceTabId = (req.headers["x-m3e-tab-id"] as string) || null;

  if (route.kind === "agent-active-node") {
    if (req.method === "GET") {
      const workspaceId = requestWorkspaceId(url, {});
      const agentId = requestAgentId(url, {});
      const activeNode = agentActiveNodes.get(agentActiveNodeKey(workspaceId, route.mapId, agentId)) || null;
      sendJson(res, 200, { ok: true, activeNode });
      return true;
    }
    if (req.method !== "POST") {
      sendJson(res, 405, { ok: false, error: "Method not allowed." });
      return true;
    }
    try {
      const body = JSON.parse(await readRequestBody(req, res)) as Record<string, unknown>;
      const nodeId = typeof body.nodeId === "string" ? body.nodeId.trim() : "";
      if (!nodeId) {
        sendJson(res, 400, { ok: false, error: "nodeId is required." });
        return true;
      }
      const savedDoc = RapidMvpModel.loadSavedMapFromSqlite(currentSqliteDbPath(), route.mapId);
      if (!savedDoc.state.nodes[nodeId]) {
        sendJson(res, 404, { ok: false, error: `Node not found: ${nodeId}` });
        return true;
      }
      const workspaceId = requestWorkspaceId(url, body);
      const agentId = requestAgentId(url, body);
      const activeNode: AgentActiveNodeState = {
        workspaceId,
        mapId: route.mapId,
        agentId,
        nodeId,
        updatedAt: new Date().toISOString(),
      };
      agentActiveNodes.set(agentActiveNodeKey(workspaceId, route.mapId, agentId), activeNode);
      sendJson(res, 200, { ok: true, activeNode });
      return true;
    } catch (err) {
      sendJson(res, err instanceof SyntaxError ? 400 : 500, {
        ok: false,
        error: err instanceof SyntaxError ? "Invalid JSON body." : ((err as Error).message || "Active node update failed."),
      });
      return true;
    }
  }

  if (route.kind === "append-mf-h") {
    if (req.method !== "POST") {
      sendJson(res, 405, { ok: false, error: "Method not allowed." });
      return true;
    }
    try {
      const body = JSON.parse(await readRequestBody(req, res)) as Record<string, unknown>;
      const fragment = typeof body.fragment === "string" ? body.fragment.trim() : "";
      if (!fragment) {
        sendJson(res, 400, { ok: false, error: "fragment is required." });
        return true;
      }
      if (fragment.length > 100_000) {
        sendJson(res, 413, { ok: false, error: "MF-H fragment is too large." });
        return true;
      }

      const workspaceId = requestWorkspaceId(url, body);
      const agentId = requestAgentId(url, body);
      const explicitParentNodeId = typeof body.parentNodeId === "string" ? body.parentNodeId.trim() : "";
      const active = agentActiveNodes.get(agentActiveNodeKey(workspaceId, route.mapId, agentId));
      const parentNodeId = explicitParentNodeId || active?.nodeId || "";
      if (!parentNodeId) {
        sendJson(res, 400, { ok: false, error: "parentNodeId is required when no agent active node is set." });
        return true;
      }

      const savedDoc = RapidMvpModel.loadSavedMapFromSqlite(currentSqliteDbPath(), route.mapId);
      const baseSavedAt = typeof body.baseSavedAt === "string" ? body.baseSavedAt : null;
      if (baseSavedAt && savedDoc.savedAt !== baseSavedAt) {
        sendJson(res, 409, {
          ok: false,
          code: "DOC_CONFLICT",
          error: "Map changed externally. Refresh before applying MF-H fragment.",
          mapId: route.mapId,
          savedAt: savedDoc.savedAt,
        });
        return true;
      }

      const state = savedDoc.state;
      if (!state.nodes[parentNodeId]) {
        sendJson(res, 404, { ok: false, error: `Parent node not found: ${parentNodeId}` });
        return true;
      }
      const result = appendMfHNodesToParent(state, parentNodeId, fragment);
      if (Boolean(body.dryRun)) {
        sendJson(res, 200, {
          ok: true,
          dryRun: true,
          mapId: route.mapId,
          parentNodeId,
          added: result.added,
          merged: result.merged,
        });
        return true;
      }

      const model = RapidMvpModel.fromJSON(state);
      const errors = model.validate();
      if (errors.length > 0) {
        sendJson(res, 400, { ok: false, error: `Invalid model before save: ${errors.join(" | ")}` });
        return true;
      }
      model.saveToSqlite(currentSqliteDbPath(), route.mapId);
      const savedAt = RapidMvpModel.loadSavedMapFromSqlite(currentSqliteDbPath(), route.mapId).savedAt;
      broadcastMapUpdate(route.mapId, savedAt, sourceTabId);
      handleMapSavedForVaultWatch(currentSqliteDbPath(), route.mapId);
      await answerAfterCommit(res, 200, {
        ok: true,
        mapId: route.mapId,
        parentNodeId,
        savedAt,
        added: result.added,
        merged: result.merged,
      });
      return true;
    } catch (err) {
      sendJson(res, err instanceof SyntaxError ? 400 : 400, {
        ok: false,
        error: err instanceof SyntaxError ? "Invalid JSON body." : ((err as Error).message || "MF-H append failed."),
      });
      return true;
    }
  }

  if (route.kind === "rapid-mapify-oracle") {
    if (req.method !== "POST") {
      sendJson(res, 405, { ok: false, error: "Method not allowed." });
      return true;
    }
    try {
      const body = JSON.parse(await readRequestBody(req, res)) as Record<string, unknown>;
      const workspaceId = requestWorkspaceId(url, body);
      const agentId = requestAgentId(url, body) || RAPID_MAPIFY_ORACLE_AGENT_ID;
      const requestedOpId = typeof body.opId === "string" ? body.opId.trim() : "";
      const action = normalizeRapidMapifyAction(body.action);
      const explicitSelectedNodeId = typeof body.selectedNodeId === "string" ? body.selectedNodeId.trim() : "";
      const active = agentActiveNodes.get(agentActiveNodeKey(workspaceId, route.mapId, agentId));
      const selectedNodeId = explicitSelectedNodeId || active?.nodeId || "";
      if (!selectedNodeId) {
        sendJson(res, 400, { ok: false, error: "selectedNodeId is required when no agent active node is set." });
        return true;
      }

      const savedDoc = RapidMvpModel.loadSavedMapFromSqlite(currentSqliteDbPath(), route.mapId);
      const baseSavedAt = typeof body.baseSavedAt === "string" ? body.baseSavedAt : null;
      if (baseSavedAt && savedDoc.savedAt !== baseSavedAt) {
        sendJson(res, 409, {
          ok: false,
          code: "DOC_CONFLICT",
          error: "Map changed externally. Refresh before running Rapid Mapify Oracle.",
          mapId: route.mapId,
          savedAt: savedDoc.savedAt,
        });
        return true;
      }
      if (!savedDoc.state.nodes[selectedNodeId]) {
        sendJson(res, 404, { ok: false, error: `Selected node not found: ${selectedNodeId}` });
        return true;
      }

      const activeNode: AgentActiveNodeState = {
        workspaceId,
        mapId: route.mapId,
        agentId,
        nodeId: selectedNodeId,
        updatedAt: new Date().toISOString(),
      };
      agentActiveNodes.set(agentActiveNodeKey(workspaceId, route.mapId, agentId), activeNode);

      const fragment = resolveRapidMapifyFragment(savedDoc.state, selectedNodeId, action, requestedOpId);
      const result = appendMfHNodesToParent(savedDoc.state, selectedNodeId, fragment.fragment);
      const allResultLabels = [...result.added, ...result.merged].map((node) => node.label);
      const teacherLabelSet = new Set(fragment.teacherLabels);
      const teacherProximity = fragment.teacherLabels.length === 0
        ? null
        : allResultLabels.filter((label) => teacherLabelSet.has(label)).length / fragment.teacherLabels.length;

      if (Boolean(body.dryRun)) {
        sendJson(res, 200, {
          ok: true,
          dryRun: true,
          mapId: route.mapId,
          workspaceId,
          activeNode,
          opId: fragment.opId,
          action: fragment.action,
          source: fragment.source,
          fragment: fragment.fragment,
          added: result.added,
          merged: result.merged,
          diagnostics: fragment.diagnostics,
          oracle: {
            teacherLabels: fragment.teacherLabels,
            teacherProximity,
          },
        });
        return true;
      }

      const model = RapidMvpModel.fromJSON(savedDoc.state);
      const errors = model.validate();
      if (errors.length > 0) {
        sendJson(res, 400, { ok: false, error: `Invalid model before save: ${errors.join(" | ")}` });
        return true;
      }
      model.saveToSqlite(currentSqliteDbPath(), route.mapId);
      const savedAt = RapidMvpModel.loadSavedMapFromSqlite(currentSqliteDbPath(), route.mapId).savedAt;
      broadcastMapUpdate(route.mapId, savedAt, sourceTabId);
      handleMapSavedForVaultWatch(currentSqliteDbPath(), route.mapId);
      await answerAfterCommit(res, 200, {
        ok: true,
        mapId: route.mapId,
        workspaceId,
        activeNode,
        savedAt,
        opId: fragment.opId,
        action: fragment.action,
        source: fragment.source,
        fragment: fragment.fragment,
        added: result.added,
        merged: result.merged,
        diagnostics: fragment.diagnostics,
        oracle: {
          teacherLabels: fragment.teacherLabels,
          teacherProximity,
        },
      });
      return true;
    } catch (err) {
      sendJson(res, err instanceof SyntaxError ? 400 : 400, {
        ok: false,
        error: err instanceof SyntaxError ? "Invalid JSON body." : ((err as Error).message || "Rapid Mapify Oracle failed."),
      });
      return true;
    }
  }

  if (route.kind === "cas-pn-generate") {
    if (req.method !== "POST") {
      sendJson(res, 405, { ok: false, error: "Method not allowed." });
      return true;
    }
    try {
      const body = JSON.parse(await readRequestBody(req, res)) as Record<string, unknown>;
      const workspaceId = requestWorkspaceId(url, body);
      // Prefer explicit body/query agentId when provided; otherwise default to CAS PN agent.
      const fromBodyAgentId = typeof body.agentId === "string" ? body.agentId.trim() : "";
      const fromQueryAgentId = url.searchParams.get("agentId")?.trim() || "";
      const agentId = fromBodyAgentId || fromQueryAgentId || CAS_PN_GENERATE_AGENT_ID;
      const requestedOpId = typeof body.opId === "string" ? body.opId.trim() : "";
      const action = normalizeRapidMapifyAction(body.action);
      const opId = progressiveOperationId(action, requestedOpId);
      const requestedScopeId = typeof body.scopeId === "string" ? body.scopeId.trim() : "";
      const explicitSelectedNodeId = typeof body.selectedNodeId === "string" ? body.selectedNodeId.trim() : "";
      const active = agentActiveNodes.get(agentActiveNodeKey(workspaceId, route.mapId, agentId));
      const selectedNodeId = explicitSelectedNodeId || active?.nodeId || "";
      if (!selectedNodeId) {
        sendJson(res, 400, { ok: false, error: "selectedNodeId is required when no agent active node is set." });
        return true;
      }

      const savedDoc = RapidMvpModel.loadSavedMapFromSqlite(currentSqliteDbPath(), route.mapId);
      const baseSavedAt = typeof body.baseSavedAt === "string" ? body.baseSavedAt : null;
      if (baseSavedAt && savedDoc.savedAt !== baseSavedAt) {
        sendJson(res, 409, {
          ok: false,
          code: "DOC_CONFLICT",
          error: "Map changed externally. Refresh before running CAS PN generation.",
          mapId: route.mapId,
          savedAt: savedDoc.savedAt,
        });
        return true;
      }
      if (!savedDoc.state.nodes[selectedNodeId]) {
        sendJson(res, 404, { ok: false, error: `Selected node not found: ${selectedNodeId}` });
        return true;
      }

      const activeNode: AgentActiveNodeState = {
        workspaceId,
        mapId: route.mapId,
        agentId,
        nodeId: selectedNodeId,
        updatedAt: new Date().toISOString(),
      };
      agentActiveNodes.set(agentActiveNodeKey(workspaceId, route.mapId, agentId), activeNode);

      const selected = savedDoc.state.nodes[selectedNodeId]!;
      const scopeContext = progressiveScopeContext(savedDoc.state, route.mapId, selectedNodeId, requestedScopeId);
      const generation = await generateProgressiveChildrenWithCodex({
        action,
        nodeText: selected.text,
        nodeDetails: selected.details || "",
        ancestorLabels: ancestorLabels(savedDoc.state, selectedNodeId),
        existingChildLabels: (selected.children || [])
          .map((childId) => savedDoc.state.nodes[childId]?.text)
          .filter((label): label is string => Boolean(label)),
        ...scopeContext,
        cwd: REPO_ROOT,
      });
      const fragment = labelsToMfH(generation.children);
      const result = appendMfHNodesToParent(savedDoc.state, selectedNodeId, fragment);
      const generatedAt = new Date().toISOString();
      for (const added of result.added) {
        const node = savedDoc.state.nodes[added.id];
        if (!node) continue;
        node.attributes = {
          ...(node.attributes ?? {}),
          "m3e:generated_by": "codex-app-server",
          "m3e:cas.operation": CAS_PN_OPERATION,
          "m3e:cas.thread_id": generation.threadId,
          "m3e:cas.turn_id": generation.turnId,
          "m3e:cas.model": generation.model,
          "m3e:pn.action": action,
          "m3e:pn.op_id": opId,
          "m3e:pn.source": "codex_app_server",
          "m3e:generated_at": generatedAt,
        };
      }

      if (Boolean(body.dryRun)) {
        sendJson(res, 200, {
          ok: true,
          dryRun: true,
          kind: "cas-pn-generate",
          mapId: route.mapId,
          workspaceId,
          activeNode,
          opId,
          action,
          source: "codex_app_server",
          fragment,
          added: result.added,
          merged: result.merged,
          diagnostics: ["Generated by Codex App Server in read-only proposal mode."],
          cas: {
            service: "codex-app-server",
            operation: CAS_PN_OPERATION,
            threadId: generation.threadId,
            turnId: generation.turnId,
            model: generation.model,
            committed: false,
          },
        });
        return true;
      }

      const model = RapidMvpModel.fromJSON(savedDoc.state);
      const errors = model.validate();
      if (errors.length > 0) {
        sendJson(res, 400, { ok: false, error: `Invalid model before save: ${errors.join(" | ")}` });
        return true;
      }
      model.saveToSqlite(currentSqliteDbPath(), route.mapId);
      const savedAt = RapidMvpModel.loadSavedMapFromSqlite(currentSqliteDbPath(), route.mapId).savedAt;
      broadcastMapUpdate(route.mapId, savedAt, sourceTabId);
      handleMapSavedForVaultWatch(currentSqliteDbPath(), route.mapId);
      await answerAfterCommit(res, 200, {
        ok: true,
        kind: "cas-pn-generate",
        mapId: route.mapId,
        workspaceId,
        activeNode,
        savedAt,
        opId,
        action,
        source: "codex_app_server",
        fragment,
        added: result.added,
        merged: result.merged,
        diagnostics: ["Generated by Codex App Server in read-only proposal mode."],
        cas: {
          service: "codex-app-server",
          operation: CAS_PN_OPERATION,
          threadId: generation.threadId,
          turnId: generation.turnId,
          model: generation.model,
          committed: true,
        },
      });
      return true;
    } catch (err) {
      sendJson(res, err instanceof SyntaxError ? 400 : 400, {
        ok: false,
        error: err instanceof SyntaxError ? "Invalid JSON body." : ((err as Error).message || "CAS PN generation failed."),
      });
      return true;
    }
  }

  return false;
}

async function handleSyncApi(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  route: { action: "status" | "push" | "pull"; mapId: string },
): Promise<boolean> {
  if (!route.mapId) {
    sendSyncError(res, 400, "SYNC_MAP_ID_REQUIRED", "Map id is required.", route.mapId);
    return true;
  }

  const syncConfig = loadCloudSyncConfig();
  const transport = syncConfig.transport;

  if (localModeStore() || !syncConfig.enabled || !transport) {
    if (route.action === "status") {
      // Status endpoint: return 200 with enabled:false so browser can update UI
      sendJson(res, 200, {
        ok: true,
        enabled: false,
        mode: "disabled",
        mapId: route.mapId,
      });
    } else {
      // Push/pull endpoints: return 503 so browser knows sync is unavailable
      sendSyncError(res, 503, "SYNC_DISABLED", "Cloud sync is not enabled on this server.", route.mapId);
    }
    return true;
  }

  const modeLabel = transport.mode === "file" ? "file-mirror" : transport.mode;

  if (route.action === "status" && req.method === "GET") {
    try {
      const result = await withTimeout(
        transport.status(route.mapId),
        SYNC_STATUS_TIMEOUT_MS,
        () => ({
          ok: false,
          enabled: true,
          mode: modeLabel,
          mapId: route.mapId,
          exists: false,
          cloudSavedAt: null,
          lastSyncedAt: null,
          error: `Sync status timed out after ${SYNC_STATUS_TIMEOUT_MS}ms.`,
        }),
      );
      sendJson(res, 200, { ...result, mode: modeLabel });
    } catch (err) {
      sendSyncError(res, 500, "SYNC_STATUS_FAILED", (err as Error).message, route.mapId);
    }
    return true;
  }

  if (route.action === "pull" && req.method === "POST") {
    try {
      // Parse body to check for localState (for conflict backup)
      let localState: AppState | null = null;
      try {
        const rawBody = await readRequestBody(req, res, MAP_STATE_BODY_LIMIT_BYTES);
        const body = JSON.parse(rawBody) as { localState?: AppState };
        if (body.localState && typeof body.localState === "object") {
          localState = body.localState;
        }
      } catch {
        if (res.writableEnded) return true;
        // Empty or invalid body is fine for pull
      }

      const result = await transport.pull(route.mapId);
      if (!result.ok) {
        const isUnsupported = result.error?.includes("unsupported");
        const statusCode = isUnsupported ? 400 : 404;
        const code = isUnsupported ? "SYNC_CLOUD_UNSUPPORTED_FORMAT" : "SYNC_CLOUD_NOT_FOUND";
        sendSyncError(res, statusCode, code, result.error || "Cloud map not found.", route.mapId);
        return true;
      }
      const model = RapidMvpModel.fromJSON(result.state);
      const errors = model.validate();
      if (errors.length > 0) {
        sendSyncError(res, 400, "SYNC_CLOUD_INVALID_MODEL", `Cloud map is invalid: ${errors.join(" | ")}`, route.mapId);
        return true;
      }

      // Create conflict backup of local state if provided
      let backup: { backupId: string; reason: string; createdAt: string } | undefined;
      if (localState) {
        const entry = createConflictBackup(currentDataDir(), route.mapId, localState, "cloud-sync-pull");
        backup = { backupId: entry.backupId, reason: entry.reason, createdAt: entry.createdAt };
      }

      sendJson(res, 200, {
        ok: true,
        mode: modeLabel,
        version: 1,
        savedAt: result.savedAt,
        state: model.toJSON(),
        mapId: route.mapId,
        mapVersion: result.mapVersion ?? undefined,
        ...(backup ? { backup } : {}),
      });
    } catch (err) {
      sendSyncError(res, 500, "SYNC_PULL_FAILED", (err as Error).message || "Cloud pull failed.", route.mapId);
    }
    return true;
  }

  if (route.action === "push" && req.method === "POST") {
    try {
      const rawBody = await readRequestBody(req, res, MAP_STATE_BODY_LIMIT_BYTES);
      const parsed = JSON.parse(rawBody) as { state?: unknown; savedAt?: string; baseSavedAt?: string | null; baseMapVersion?: number | null; force?: boolean };
      const candidate = parsed && parsed.state ? parsed : { state: parsed, savedAt: new Date().toISOString() };
      if (!candidate.state || typeof candidate.state !== "object") {
        sendSyncError(res, 400, "SYNC_INVALID_JSON_FORMAT", "Invalid JSON format.", route.mapId);
        return true;
      }
      if (!(candidate.state as Record<string, unknown>).nodes) {
        sendSyncError(res, 400, "SYNC_PUSH_INVALID_MODEL", "Missing required field: nodes.", route.mapId);
        return true;
      }

      const model = RapidMvpModel.fromJSON(candidate.state as never);
      const errors = model.validate();
      if (errors.length > 0) {
        sendSyncError(res, 400, "SYNC_PUSH_INVALID_MODEL", `Invalid model before cloud push: ${errors.join(" | ")}`, route.mapId);
        return true;
      }

      const payload: SavedMap = {
        version: 1,
        savedAt: String(candidate.savedAt || new Date().toISOString()),
        state: model.toJSON(),
      };
      // Use pushWithConflictBackup for automatic conflict backup creation
      const result = await pushWithConflictBackup(
        transport,
        route.mapId,
        payload,
        parsed.baseSavedAt ?? null,
        Boolean(parsed.force),
        currentDataDir(),
        parsed.baseMapVersion ?? null,
      );
      if (!result.ok) {
        const statusCode = result.conflict ? 409 : 500;
        const code = result.conflict ? "CLOUD_CONFLICT" : "SYNC_PUSH_FAILED";
        const extra: Record<string, unknown> = {};
        if (result.conflict) {
          extra.cloudSavedAt = result.cloudSavedAt ?? null;
          extra.cloudMapVersion = result.cloudMapVersion ?? null;
          if (result.remoteState) {
            extra.remoteState = result.remoteState;
          }
          // pushWithConflictBackup already created a backup; list the latest one
          const backups = listConflictBackups(currentDataDir(), route.mapId);
          if (backups.length > 0) {
            extra.backup = {
              backupId: backups[0].backupId,
              reason: backups[0].reason,
              createdAt: backups[0].createdAt,
            };
          }
        }
        sendSyncError(res, statusCode, code, result.error || "Cloud push failed.", route.mapId, extra);
        return true;
      }
      sendJson(res, 200, {
        ok: true,
        mode: modeLabel,
        savedAt: result.savedAt,
        mapId: route.mapId,
        forced: result.forced,
        mapVersion: result.cloudMapVersion ?? undefined,
      });
    } catch (err) {
      if (err instanceof SyntaxError) {
        sendSyncError(res, 400, "SYNC_INVALID_JSON_BODY", "Invalid JSON body.", route.mapId);
        return true;
      }
      sendSyncError(res, 500, "SYNC_PUSH_FAILED", (err as Error).message || "Cloud push failed.", route.mapId);
    }
    return true;
  }

  sendSyncError(res, 405, "SYNC_METHOD_NOT_ALLOWED", "Method not allowed.", route.mapId);
  return true;
}

async function handleLinearTransformApi(req: http.IncomingMessage, res: http.ServerResponse): Promise<boolean> {
  const pathname = new URL(req.url ?? "/", "http://localhost").pathname;

  if (pathname === "/api/linear-transform/status") {
    if (req.method !== "GET") {
      sendJson(res, 405, {
        ok: false,
        code: "LINEAR_TRANSFORM_METHOD_NOT_ALLOWED",
        error: "Method not allowed.",
      });
      return true;
    }

    sendJson(res, 200, getLinearTransformStatus());
    return true;
  }

  if (pathname === "/api/linear-transform/convert") {
    if (req.method !== "POST") {
      sendJson(res, 405, {
        ok: false,
        code: "LINEAR_TRANSFORM_METHOD_NOT_ALLOWED",
        error: "Method not allowed.",
      });
      return true;
    }

    try {
      const rawBody = await readRequestBody(req, res);
      const parsed = JSON.parse(rawBody) as LinearTransformRequest;
      if (!parsed || (parsed.direction !== "tree-to-linear" && parsed.direction !== "linear-to-tree")) {
        sendJson(res, 400, {
          ok: false,
          code: "LINEAR_TRANSFORM_INVALID_DIRECTION",
          error: "Direction must be tree-to-linear or linear-to-tree.",
        });
        return true;
      }
      if (typeof parsed.sourceText !== "string" || parsed.sourceText.trim().length === 0) {
        sendJson(res, 400, {
          ok: false,
          code: "LINEAR_TRANSFORM_SOURCE_REQUIRED",
          error: "sourceText is required.",
        });
        return true;
      }

      const result = await runLinearTransform(parsed);
      sendJson(res, 200, result);
      return true;
    } catch (err) {
      const status = (err as Error).message.includes("not implemented") || (err as Error).message.includes("disabled")
        || (err as Error).message.includes("not fully configured")
        ? 503
        : err instanceof SyntaxError
          ? 400
          : 502;
      sendJson(res, status, {
        ok: false,
        code: err instanceof SyntaxError
          ? "LINEAR_TRANSFORM_INVALID_JSON_BODY"
          : "LINEAR_TRANSFORM_FAILED",
        error: err instanceof SyntaxError
          ? "Invalid JSON body."
          : ((err as Error).message || "Linear transform failed."),
      });
      return true;
    }
  }

  return false;
}

function mapAiErrorToResponse(err: unknown): { status: number; code: string; message: string } {
  const message = (err as Error)?.message || "AI request failed.";
  switch (message) {
    case "AI_DOCUMENT_ID_REQUIRED":
      return { status: 400, code: message, message: "mapId is required." };
    case "AI_SCOPE_ID_REQUIRED":
      return { status: 400, code: message, message: "scopeId is required." };
    case "AI_INPUT_REQUIRED":
      return { status: 400, code: message, message: "input is required." };
    case "AI_INPUT_DIRECTION_REQUIRED":
      return { status: 400, code: message, message: "input.direction is required." };
    case "AI_INPUT_DIRECTION_INVALID":
      return { status: 400, code: message, message: "input.direction must be tree-to-linear or linear-to-tree." };
    case "AI_INPUT_SOURCE_TEXT_REQUIRED":
      return { status: 400, code: message, message: "input.sourceText is required." };
    case "AI_INPUT_NODE_TEXT_REQUIRED":
      return { status: 400, code: message, message: "input.nodeText is required." };
    case "AI_UNSUPPORTED_SUBAGENT":
      return { status: 404, code: message, message: "Unsupported subagent." };
    default:
      if (message.includes("disabled")) {
        return { status: 503, code: "AI_DISABLED", message };
      }
      if (message.includes("not fully configured")) {
        return { status: 503, code: "AI_NOT_CONFIGURED", message };
      }
      if (message.includes("not implemented")) {
        return { status: 503, code: "AI_TRANSPORT_NOT_IMPLEMENTED", message };
      }
      return { status: 502, code: "AI_PROVIDER_UNAVAILABLE", message };
  }
}

async function handleAiApi(req: http.IncomingMessage, res: http.ServerResponse): Promise<boolean> {
  if (isAiStatusRoute(req.url ?? "/")) {
    if (req.method !== "GET") {
      sendJson(res, 405, {
        ok: false,
        code: "AI_METHOD_NOT_ALLOWED",
        error: "Method not allowed.",
      });
      return true;
    }
    sendJson(res, 200, getAiStatus());
    return true;
  }

  const subagentRoute = parseAiSubagentRoute(req.url ?? "/");
  if (!subagentRoute) {
    return false;
  }

  if (req.method !== "POST") {
    sendJson(res, 405, {
      ok: false,
      code: "AI_METHOD_NOT_ALLOWED",
      error: "Method not allowed.",
      subagent: subagentRoute.subagent,
    });
    return true;
  }

  try {
    const rawBody = await readRequestBody(req, res);
    const parsed = JSON.parse(rawBody) as AiSubagentRequest;
    const result = await runAiSubagent(subagentRoute.subagent, parsed);
    sendJson(res, 200, result);
    return true;
  } catch (err) {
    if (err instanceof SyntaxError) {
      sendJson(res, 400, {
        ok: false,
        code: "AI_INVALID_REQUEST",
        error: "Invalid JSON body.",
        subagent: subagentRoute.subagent,
      });
      return true;
    }
    const mapped = mapAiErrorToResponse(err);
    sendJson(res, mapped.status, {
      ok: false,
      code: mapped.code,
      error: mapped.message,
      subagent: subagentRoute.subagent,
      provider: getAiStatus().provider,
      retryable: mapped.status >= 500,
    });
    return true;
  }
}

/** Where the maps of this server are kept: the store in Neo4j when the workspace lives there, SQLite otherwise. */
function mapSourceOfTruth(): "records" | "sqlite" {
  return activeRecordStore() ? "records" : "sqlite";
}

function startServer(): void {
  // The store was opened from Neo4j before the server listens (openActiveRecordStore).
  if (activeRecordStore()) closeActiveRecordStoreOnSignal();
  if (!localModeStore()) {
    ensureMap(currentSqliteDbPath(), ACTIVE_MAP_ID, ACTIVE_MAP_LABEL, ["akaghef-beta", "Akaghef-Beta", "main-workspace", "rapid-main"]);
    ensureMap(currentSqliteDbPath(), SECONDARY_MAP_ID, SECONDARY_MAP_LABEL);
    initAuditFile(currentDataDir(), ACTIVE_MAP_ID);
  }

  const server = createAppServer();

  void listenViewer(server, PORT, () => {
    currentFlashJobs();
    const isFirstRun = !fs.existsSync(currentFirstRunMarker());
    const basePath = resolveBasePath(process.env);
    const page = DEFAULT_PAGE === "home.html" ? buildHomePath(basePath, WORKSPACE_ID)
      : buildViewerPath(basePath, { workspaceId: WORKSPACE_ID, mapId: ACTIVE_MAP_ID, scopeId: isFirstRun ? TUTORIAL_SCOPE_ID : undefined });
    const address = server.address();
    const port = typeof address === "object" && address ? address.port : PORT;
    const url = `http://localhost:${port}${page}`;
    console.log(`Viewer ready: ${typeof address === "string" ? "unix:" + address : url}`);
    if (typeof address !== "string") openBrowser(url);
    if (isFirstRun) {
      try { fs.writeFileSync(currentFirstRunMarker(), new Date().toISOString()); } catch { /* ignore */ }
    }
    // Startup backup + periodic auto-backup
    const BACKUP_DIR = path.join(currentDataDir(), "backups");
    // A workspace on Neo4j is backed up outside its data directory (the remote's hourly export, the
    // database's own backup); the server writes no copy of it here. The SQLite backup is for
    // workspaces still on SQLite.
    if (!activeRecordStore() && fs.existsSync(currentSqliteDbPath())) {
      const maxGen = Number(process.env.M3E_BACKUP_MAX_GENERATIONS) || 10;
      createBackup(currentSqliteDbPath(), BACKUP_DIR)
        .then(() => { pruneOldBackups(BACKUP_DIR, maxGen); })
        .catch((err) => { console.error(`[backup] Startup backup failed: ${(err as Error).message}`); });
      startAutoBackup(currentSqliteDbPath(), BACKUP_DIR);
    }
    // Auto sync setup
    if (!localModeStore() && cloudSyncConfig.autoSync && cloudTransport) {
      autoSyncHandle = startAutoSync(cloudTransport, cloudSyncConfig.autoSyncIntervalMs, {
        getLocalState: async () => {
          try {
            const model = RapidMvpModel.loadFromSqlite(currentSqliteDbPath(), ACTIVE_MAP_ID);
            return {
              version: 1,
              savedAt: new Date().toISOString(),
              state: model.toJSON(),
            };
          } catch {
            return null;
          }
        },
        getDocId: () => ACTIVE_MAP_ID,
        getBaseSavedAt: () => null,
        getBaseDocVersion: () => null,
        onPushSuccess: (result) => {
          console.log(`[auto-sync] Push succeeded: mapVersion=${result.cloudMapVersion ?? "?"}`);
        },
        onConflict: (result) => {
          console.warn(`[auto-sync] Conflict detected: cloudMapVersion=${result.cloudMapVersion ?? "?"}`);
        },
        onError: (error) => {
          console.error(`[auto-sync] Error: ${error}`);
        },
        onPullSuccess: (result) => {
          console.log(`[auto-sync] Initial pull succeeded: mapVersion=${result.mapVersion ?? "?"}`);
        },
        dataDir: currentDataDir(),
      });
      console.log(`[auto-sync] Started with interval ${cloudSyncConfig.autoSyncIntervalMs}ms`);
    }

    console.log("Press Ctrl+C to stop the server.");

    // Keep SSE connections alive through proxies
    setInterval(() => {
      const ping = ": heartbeat\n\n";
      for (let i = mapWatchClients.length - 1; i >= 0; i--) {
        try {
          mapWatchClients[i].res.write(ping);
        } catch {
          mapWatchClients.splice(i, 1);
        }
      }
    }, 15_000);
  });
}

// ---------------------------------------------------------------------------
// Collab API
// ---------------------------------------------------------------------------

function parseCollabRoute(
  urlPath: string,
): { action: string; param?: string } | null {
  const pathname = new URL(urlPath, "http://localhost").pathname;
  if (!pathname.startsWith("/api/collab/")) return null;
  const rest = pathname.slice("/api/collab/".length);

  if (rest === "register") return { action: "register" };
  if (rest === "config") return { action: "config" };
  if (rest === "heartbeat") return { action: "heartbeat" };
  if (rest === "unregister") return { action: "unregister" };

  const entitiesMatch = rest.match(/^entities\/([^/]+)$/);
  if (entitiesMatch) return { action: "entities", param: decodeURIComponent(entitiesMatch[1]) };

  const lockMatch = rest.match(/^scope\/([^/]+)\/lock$/);
  if (lockMatch) return { action: "scope-lock", param: decodeURIComponent(lockMatch[1]) };

  const eventsMatch = rest.match(/^events\/([^/]+)$/);
  if (eventsMatch) return { action: "events", param: decodeURIComponent(eventsMatch[1]) };

  const pushMatch = rest.match(/^push\/([^/]+)$/);
  if (pushMatch) return { action: "push", param: decodeURIComponent(pushMatch[1]) };

  return null;
}

async function handleCollabApi(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  route: { action: string; param?: string },
): Promise<void> {
  if (route.action === "config" && req.method === "GET") {
    if (!COLLAB_ENABLED) {
      sendJson(res, 200, {
        ok: true,
        enabled: false,
        requiresJoinToken: false,
        workspaceId: WORKSPACE_ID,
        workspaceLabel: WORKSPACE_LABEL,
        mapId: ACTIVE_MAP_ID,
        mapLabel: ACTIVE_MAP_LABEL,
      });
      return;
    }

    sendJson(res, 200, {
      ok: true,
      enabled: true,
      requiresJoinToken: Boolean(COLLAB_JOIN_TOKEN),
      workspaceId: WORKSPACE_ID,
      workspaceLabel: WORKSPACE_LABEL,
      mapId: ACTIVE_MAP_ID,
      mapLabel: ACTIVE_MAP_LABEL,
    });
    return;
  }

  if (!COLLAB_ENABLED) {
    sendJson(res, 404, { ok: false, error: "Collaboration not enabled. Set M3E_COLLAB=1." });
    return;
  }

  if (route.action === "register" && req.method === "POST") {
    const rawBody = await readRequestBody(req, res);
    const body = JSON.parse(rawBody) as {
      displayName?: string;
      role?: CollabRole;
      capabilities?: ("read" | "write")[];
      joinToken?: string;
    };
    if (!body.displayName || !body.role) {
      sendJson(res, 400, { ok: false, error: "displayName and role are required." });
      return;
    }
    if (COLLAB_JOIN_TOKEN) {
      const submitted = (body.joinToken || "").trim();
      if (submitted !== COLLAB_JOIN_TOKEN) {
        sendJson(res, 403, { ok: false, error: "Invalid join token." });
        return;
      }
    }
    const validRoles: CollabRole[] = ["owner", "human", "ai-supervised", "ai", "ai-readonly"];
    if (!validRoles.includes(body.role)) {
      sendJson(res, 400, { ok: false, error: `Invalid role. Must be one of: ${validRoles.join(", ")}` });
      return;
    }
    const entity = registerEntity(body.displayName, body.role, body.capabilities ?? ["read", "write"]);
    // Track presence for default map on register
    touchPresence(ACTIVE_MAP_ID, entity.entityId, body.displayName, body.role);
    sendJson(res, 200, { ok: true, entityId: entity.entityId, token: entity.token, priority: entity.priority });
    return;
  }

  const entity = authenticateRequest(req);
  if (!entity) {
    sendJson(res, 401, { ok: false, error: "Unauthorized. Provide Authorization: Bearer {token}." });
    return;
  }

  switch (route.action) {
    case "heartbeat": {
      if (req.method !== "POST") { sendJson(res, 405, { ok: false, error: "Method not allowed." }); return; }
      const rawBody = await readRequestBody(req, res);
      const body = JSON.parse(rawBody) as { lockIds?: string[]; mapId?: string };
      heartbeat(entity.entityId, body.lockIds ?? []);
      // Refresh presence on heartbeat
      touchPresence(body.mapId ?? ACTIVE_MAP_ID, entity.entityId, entity.displayName, entity.role);
      sendJson(res, 200, { ok: true });
      return;
    }
    case "unregister": {
      if (req.method !== "DELETE") { sendJson(res, 405, { ok: false, error: "Method not allowed." }); return; }
      // Remove from all map presence (use default map for now)
      removePresence(ACTIVE_MAP_ID, entity.entityId);
      unregisterEntity(entity.entityId);
      sendJson(res, 200, { ok: true });
      return;
    }
    case "entities": {
      if (req.method !== "GET") { sendJson(res, 405, { ok: false, error: "Method not allowed." }); return; }
      const active = getActiveEntities();
      sendJson(res, 200, {
        ok: true,
        entities: active.map((e) => ({ entityId: e.entityId, displayName: e.displayName, role: e.role, priority: e.priority })),
        mapVersion: getMapVersion(),
      });
      return;
    }
    case "scope-lock": {
      const scopeId = route.param!;
      if (req.method === "POST") {
        if (!entity.capabilities.includes("write")) { sendJson(res, 403, { ok: false, error: "Write capability required." }); return; }
        const result = acquireScopeLock(scopeId, entity);
        if (!result.ok) { sendJson(res, result.status, { ok: false, error: result.error }); return; }
        sendJson(res, 200, { ok: true, lockId: result.lock.lockId, expiresAt: new Date(result.lock.expiresAt).toISOString(), leaseDuration: result.lock.leaseDuration });
        return;
      }
      if (req.method === "DELETE") {
        const released = releaseScopeLock(scopeId, entity);
        sendJson(res, released ? 200 : 404, { ok: released, ...(released ? {} : { error: "Lock not found or not owned by you." }) });
        return;
      }
      sendJson(res, 405, { ok: false, error: "Method not allowed." });
      return;
    }
    case "events": {
      if (req.method !== "GET") { sendJson(res, 405, { ok: false, error: "Method not allowed." }); return; }
      addSseClient(entity.entityId, res);
      return;
    }
    case "push": {
      if (req.method !== "POST") { sendJson(res, 405, { ok: false, error: "Method not allowed." }); return; }
      if (!entity.capabilities.includes("write")) { sendJson(res, 403, { ok: false, error: "Write capability required." }); return; }
      const mapId = route.param;
      if (!mapId) { sendJson(res, 400, { ok: false, error: "Map ID required." }); return; }
      try {
        const rawBody = await readRequestBody(req, res, MAP_STATE_BODY_LIMIT_BYTES);
        const body = JSON.parse(rawBody) as { scopeId?: string; lockId?: string; baseVersion?: number; changes?: { nodes?: Record<string, unknown> } };
        if (!body.scopeId || !body.lockId || body.baseVersion === undefined || !body.changes?.nodes) {
          sendJson(res, 400, { ok: false, error: "scopeId, lockId, baseVersion, and changes.nodes are required." });
          return;
        }
        const result = mergeScopePush(mapId, body.scopeId, entity, body.lockId, body.baseVersion, body.changes.nodes as never, currentSqliteDbPath());
        // Update presence on push
        touchPresence(mapId, entity.entityId, entity.displayName, entity.role);
        if (!result.ok && result.error === "Scope lock not held.") {
          sendJson(res, 403, result);
        } else {
          if (result.ok) {
            const savedAt = RapidMvpModel.loadSavedMapFromSqlite(currentSqliteDbPath(), mapId).savedAt;
            const sourceTabId = (req.headers["x-m3e-tab-id"] as string) || null;
            broadcastMapUpdate(mapId, savedAt, sourceTabId);
            await answerAfterCommit(res, 200, result);
          } else {
            sendJson(res, 200, result);
          }
        }
      } catch (err) {
        sendJson(res, 500, { ok: false, error: (err as Error).message || "Push failed." });
      }
      return;
    }
    default:
      sendJson(res, 404, { ok: false, error: "Unknown collab endpoint." });
  }
}

export function createAppServer(): http.Server {
  refreshCloudSyncConfigFromEnv();

  const tailscaleUsers = process.env.M3E_TAILSCALE_USERS;
  const tailscaleGateEnabled = tailscaleUsers !== undefined;
  const focusBindings = loadMcpFocusBindings();
  const orreryRuntime = createOrreryRuntime();
  const orreryApi = createOrreryApi(orreryRuntime);
  const viewerActions = createViewerActions();
  const unsubscribeFocus = mcpService.subscribeFocus(orreryRuntime.setMcpFocus);
  const server = http.createServer(async (req: http.IncomingMessage, res: http.ServerResponse) => {
    if (!allowedLogin(req.headers["tailscale-user-login"], tailscaleUsers)) {
      sendJson(res, 403, { ok: false, code: "FORBIDDEN", error: "Tailscale login is not allowed." });
      return;
    }
    // A request that changes state comes from this machine, or through Tailscale Serve with an
    // allowed login: the same check as the MCP endpoint, for every route.
    if ((!["GET", "HEAD", "OPTIONS"].includes(req.method ?? "GET") || req.headers.origin || req.headers["sec-fetch-site"] === "cross-site") && !mcpRequestAllowed(req, tailscaleGateEnabled)) {
      sendJson(res, 403, { ok: false, code: "LOCAL_ONLY", error: "Changes are accepted from this computer or through Tailscale Serve." });
      return;
    }
    return withVerifiedLogin(connectionFromRequest(req).verifiedLogin, async () => {
    instrumentRequestForPerfLog(req, res);
    let basePath: string;
    try { basePath = resolveBasePath(process.env); }
    catch {
      sendJson(res, 500, { ok: false, error: "Invalid M3E_BASE_PATH configuration." });
      return;
    }
    if (!tailscaleGateEnabled && redirectLoopbackHost(req, res, basePath)) {
      return;
    }
    const incoming = new URL(req.url ?? "/", "http://localhost");
    // A server with a device roster is a dedicated sync origin. An omitted
    // credential must not reopen direct map/MCP/legacy writes or blob reads.
    if (process.env.M3E_SYNC_ROSTER_FILE) {
      try {
        const store = activeRecordStore();
        if (!store || localModeStore()) throw new Error();
        authorize(req, store.syncIdentity());
      } catch { return sendJson(res, 403, { ok: false, code: "FORBIDDEN" }); }
    }
    const relative = stripBasePath(incoming.pathname, basePath);
    if (["GET", "HEAD"].includes(req.method ?? "GET")) {
      const redirect = buildLegacyRedirectLocation(incoming, basePath);
      if (redirect) {
        res.writeHead(302, { Location: redirect });
        res.end();
        return;
      }
      const page = relative === "/" || /^\/ws\/[^/]+\/?$/.test(relative ?? "") ? "home.html"
        : parseViewerLocation(incoming, basePath) ? "viewer.html"
        : relative === "/artifacts" || relative === "/artifacts/" ? "artifacts.html" : null;
      if (page) {
        const html = fs.readFileSync(path.join(ROOT, page), "utf8")
          .replace(/(href|src)=(['"])\.\/([^'"]*)\2/g, (_match, attr: string, quote: string, asset: string) => {
            const target = asset === "home.html" ? `${basePath}/`
              : asset === "artifacts.html" ? `${basePath}/artifacts` : `${basePath}/${asset}`;
            return `${attr}=${quote}${target}${quote}`;
          })
          .replace(/<head>/i, `<head><meta name="m3e-base-path" content="${basePath}">`);
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
        res.end(req.method === "HEAD" ? undefined : html);
        return;
      }
    }
    // Every existing handler sees its original route, including SSE and blob/sync handlers.
    if (relative !== null) req.url = (relative || "/") + incoming.search;
    // On Neo4j nothing is served or accepted while the database does not answer: one round trip first.
    if (activeRemoteRetired() && (req.url ?? "").startsWith("/api/")) {
      return sendJson(res, 409, { ok: false, code: "FENCED" });
    }
    const databaseStore = activeRecordStore();
    if (databaseStore && (req.url ?? "").startsWith("/api/")) {
      try {
        await databaseStore.reachable();
      } catch (error) {
        sendJson(res, 503, { ok: false, code: "DATABASE_UNAVAILABLE", error: (error as Error).message });
        return;
      }
    }
    // A device brings the blobs it lacks from its remote when they are read.
    const device = localModeStore();
    if (device && process.env.M3E_SYNC_DEVICE_TOKEN && /^\/api\/sync\/local\/(display|status|assessment)$/.test(relative ?? incoming.pathname)) {
      return deviceStatus(req, res, device);
    }
    if (databaseStore && process.env.M3E_SYNC_ROSTER_FILE && /^\/api\/sync\/(report|assessment|scopes)$/.test(relative ?? incoming.pathname)) {
      try {
        const result = await cohortRequest(req, databaseStore);
        authorize(req, databaseStore.syncIdentity());
        res.setHeader("Cache-Control", "no-store");
        return sendJson(res, 200, result);
      } catch { return sendJson(res, 409, { ok: false, code: "REPORT_REFUSED" }); }
    }
    if (await handleBlobHttp(req, res, { store: blobStoreFor(currentDataDir()), fetchMissing: device ? (ref) => device.fetchBlob(ref) : undefined })) return;
    if (await handleMcpApi(req, res, tailscaleGateEnabled, focusBindings)) return;
    if (await handleLocalSyncHttp(req, res, (mapIds) => {
      for (const mapId of mapIds) broadcastMapUpdate(mapId, "", null, true);
    })) return;
    if (await handleRecordSyncHttp(req, res)) return;
    if (await handleBlobSyncHttp(req, res)) return;
    if (handleMapRecordsHttp(req, res, bindMapRecordWatchStore())) return;
    if ((relative ?? incoming.pathname) === "/api/viewer-actions") {
      res.setHeader("Cache-Control", "no-store");
      await viewerActions(req, () => readRequestBody(req, res, 20000), (code, data) => {
        if (!res.headersSent) sendJson(res, code, data);
      });
      return;
    }
    if (orreryApi.handle(req, res)) return;
    if (await handleOpenLocalPathApi(req, res)) {
      return;
    }
    if (await handleSystemClipboardApi(req, res)) {
      return;
    }
    if (handleArtifactsApi(req, res)) {
      return;
    }

    const collabRoute = parseCollabRoute(req.url ?? "/");
    if (collabRoute) {
      try {
        await handleCollabApi(req, res, collabRoute);
      } catch (err) {
        if (!res.writableEnded) throw err;
      }
      return;
    }

    if (isAiStatusRoute(req.url ?? "/") || parseAiSubagentRoute(req.url ?? "/")) {
      await handleAiApi(req, res);
      return;
    }

    if (isLinearTransformRoute(req.url ?? "/")) {
      await handleLinearTransformApi(req, res);
      return;
    }

    if (await handleFlashJobsApi(req, res)) return;
    const flashRoute = parseFlashRoute(req.url ?? "/", req.method ?? "GET");
    if (flashRoute) {
      await handleFlashApi(req, res, flashRoute);
      return;
    }

    const localFsRoute = parseLocalFsRoute(req.url ?? "/", req.method ?? "GET");
    if (localFsRoute) {
      await handleLocalFsApi(req, res, localFsRoute);
      return;
    }

    const vaultRoute = parseVaultRoute(req.url ?? "/", req.method ?? "GET");
    if (vaultRoute) {
      await handleVaultApi(req, res, vaultRoute);
      return;
    }

    const blueprintRoute = parseBlueprintRoute(req.url ?? "/", req.method ?? "GET");
    if (blueprintRoute) {
      await handleBlueprintApi(req, res, blueprintRoute);
      return;
    }

    if (isVaultWatchSseRoute(req.url ?? "/") && req.method === "GET") {
      const url = new URL(req.url ?? "/", "http://localhost");
      addVaultWatchClient(url.searchParams.get("mapId"), res);
      return;
    }

    const backupRoute = parseBackupRoute(req.url ?? "/");
    if (backupRoute) {
      await handleBackupApi(req, res, backupRoute);
      return;
    }

    const syncRoute = parseSyncRoute(req.url ?? "/");
    if (syncRoute) {
      await handleSyncApi(req, res, syncRoute);
      return;
    }

    const watchDocId = parseMapWatchRoute(req.url ?? "/");
    if (watchDocId !== null) {
      if (req.method !== "GET") {
        sendJson(res, 405, { error: "Method not allowed." });
        return;
      }
      addMapWatchClient(watchDocId, res);
      return;
    }

    // Audit log endpoint
    const auditDocId = parseDocAuditRoute(req.url ?? "/");
    if (auditDocId !== null) {
      if (req.method !== "GET") {
        sendJson(res, 405, { error: "Method not allowed." });
        return;
      }
      const url = new URL(req.url ?? "/", "http://localhost");
      const limitParam = url.searchParams.get("limit");
      const limit = limitParam ? Math.max(1, Math.min(1000, Number(limitParam) || 100)) : 100;
      const entries = getRecentAuditEntries(limit);
      sendJson(res, 200, { ok: true, mapId: auditDocId, count: entries.length, entries });
      return;
    }

    // Path resolve endpoint: /api/maps/{mapId}/resolve?path=Map:Root > ...
    const resolveDocId = parseMapResolveRoute(req.url ?? "/");
    if (resolveDocId !== null) {
      if (req.method !== "GET") {
        sendJson(res, 405, { error: "Method not allowed." });
        return;
      }
      const url = new URL(req.url ?? "/", "http://localhost");
      const rawPath = url.searchParams.get("path");
      const sep = url.searchParams.get("sep") || ">";
      if (!rawPath) {
        sendJson(res, 400, { ok: false, error: { code: "PATH_INVALID", message: "Missing `path` query parameter." } });
        return;
      }
      const parsed = parseMapPath(rawPath, sep);
      if (!parsed) {
        sendJson(res, 400, { ok: false, error: { code: "PATH_INVALID", message: "Path is empty after parsing." } });
        return;
      }
      try {
        const model = RapidMvpModel.loadFromSqlite(currentSqliteDbPath(), resolveDocId);
        const state = model.toJSON();
        const result = resolveNodePath(state, parsed.segments);
        if (!result.ok) {
          const status = result.error.code === "PATH_AMBIGUOUS" ? 409 : 404;
          sendJson(res, status, { ok: false, error: result.error });
          return;
        }
        sendJson(res, 200, {
          ok: true,
          mapId: resolveDocId,
          nodeId: result.nodeId,
          matched: result.matched,
        });
      } catch (err) {
        const message = (err as Error).message || "Unknown error";
        const status = message === "Map not found." ? 404 : 500;
        sendJson(res, status, { ok: false, error: { code: "DOC_ERROR", message } });
      }
      return;
    }

    // Presence endpoint
    const presenceDocId = parseDocPresenceRoute(req.url ?? "/");
    if (presenceDocId !== null) {
      if (req.method !== "GET") {
        sendJson(res, 405, { error: "Method not allowed." });
        return;
      }
      const list = getPresenceList(presenceDocId);
      sendJson(res, 200, { ok: true, mapId: presenceDocId, count: list.length, users: list });
      return;
    }

    const linearNoteRoute = parseLinearNoteRoute(req.url ?? "/");
    if (linearNoteRoute) {
      await handleLinearNoteApi(req, res, linearNoteRoute);
      return;
    }

    const homeRoute = parseHomeRoute(req.url ?? "/", req.method ?? "GET");
    if (homeRoute) {
      await handleHomeApi(req, res, homeRoute);
      return;
    }

    const agentMapRoute = parseAgentMapRoute(req.url ?? "/");
    if (agentMapRoute) {
      await handleAgentMapApi(req, res, agentMapRoute);
      return;
    }

    const layoutSnapshotMapId = parseLayoutSnapshotRoute(req.url ?? "/");
    if (layoutSnapshotMapId !== null) {
      await handleLayoutSnapshotApi(req, res, layoutSnapshotMapId);
      return;
    }

    const edgePortSnapshotMapId = parseEdgePortSnapshotRoute(req.url ?? "/");
    if (edgePortSnapshotMapId !== null) {
      await handleEdgePortSnapshotApi(req, res, edgePortSnapshotMapId);
      return;
    }

    const linkRoute = parseLinkRoute(req.url ?? "/", req.method ?? "GET");
    if (linkRoute) {
      await handleLinkApi(req, res, linkRoute);
      return;
    }

    const attributionRoute = parseNodeAttributionRoute(req.url ?? "/");
    if (attributionRoute) {
      await handleNodeAttributionApi(req, res, attributionRoute);
      return;
    }

    const commandMapId = parseMapCommandRoute(req.url ?? "/");
    if (commandMapId !== null) {
      await handleMapCommandApi(req, res, commandMapId);
      return;
    }

    const mapId = parseMapId(req.url ?? "/");
    if (mapId !== null) {
      await handleApi(req, res, mapId);
      return;
    }

    const artifactFile = resolveArtifactFile(req.url ?? "/");
    if (artifactFile) {
      sendFile(res, artifactFile);
      return;
    }

    // The optional local Agent fixture has the same absent-state contract as Vite.
    if (new URL(req.url ?? "/", "http://localhost").pathname === "/agent-node-session.local.json"
      && !fs.existsSync(path.join(ROOT, "agent-node-session.local.json"))) {
      sendJson(res, 200, null);
      return;
    }
    // Daily Beta serves compiled Lab pages; source TS/TSX requires Vite.
    const labPath = new URL(req.url ?? "/", "http://localhost").pathname;
    if (labPath.startsWith("/src/labs/") && labPath.endsWith(".html")) {
      const builtUrl = `/dist/browser${labPath}`;
      const built = safeResolve(builtUrl);
      if (built && fs.existsSync(built)) {
        res.writeHead(302, { Location: `${basePath}${builtUrl}` });
        res.end();
        return;
      }
    }
    const target = safeResolve(req.url ?? "/");
    if (!target) {
      res.statusCode = 403;
      res.end("Forbidden");
      return;
    }

    sendFile(res, target);
    });
  });
  orreryApi.attach(server);
  server.once("close", unsubscribeFocus);
  return server;
}

if (require.main === module) {
  const remote = movedToRemote(currentDataDir());
  if (remote) {
    console.error(`[M3E] This workspace lives on a remote M3E now: ${remote}. Not starting on the local copy in ${currentDataDir()}.`);
    process.exit(1);
  }
  // The store opens from Neo4j before the server listens; while Neo4j does not answer this waits.
  void openActiveRecordStore().then(() => {
    if (!activeRecordStore() && process.env.M3E_SKIP_SAMPLE_GENERATION !== "1") runSampleGeneration();
    startServer();
  }).catch((error) => {
    console.error("[M3E] Store startup failed:", error);
    process.exitCode = 1;
  });
}
