import type http from "node:http";
import { readBody } from "../blob/blob_http";
import type { LocalSync } from "./local";
import { LocalSyncError, request } from "./remote_request";
import { sameSyncIdentity, type SyncIdentity } from "../record_store/sync_types";
import { sendSyncJson } from "./http";

type Draw = { map: string; savedAt: string; at: number };
const displayed = new WeakMap<LocalSync, Draw>();
const history = (id: SyncIdentity): SyncIdentity => ({ workspaceId: id.workspaceId, historyId: id.historyId, epoch: id.epoch });

export async function deviceStatus(req: http.IncomingMessage, res: http.ServerResponse, local: LocalSync): Promise<void> {
  try {
    const path = new URL(req.url!, "http://localhost").pathname;
    const draw = path === "/api/sync/local/display";
    const begin = path === "/api/sync/local/assessment";
    if (req.method !== (draw || begin ? "POST" : "GET")) return sendSyncJson(res, 405, { ok: false });
    if (draw) {
      const body = JSON.parse(String(await readBody(req, 2048)));
      if (typeof body?.map !== "string" || !body.map || typeof body.savedAt !== "string" || !body.savedAt)
        return sendSyncJson(res, 400, { ok: false });
      const current = local.store().readState(body.map, (_, savedAt) => savedAt) ?? local.store().getMapRow(body.map).savedAt;
      const match = current === body.savedAt;
      if (match) displayed.set(local, { map: body.map, savedAt: current, at: Date.now() });
      return sendSyncJson(res, 200, { match });
    }
    const status = await local.status();
    const origin = status.remote.origin;
    const identity = history(local.store().syncIdentity());
    const call = async (route: string, payload?: unknown) => {
      const result = await request<SyncIdentity & { nonce: string; assessment: string; required: string[] }>(new URL("/api/sync/" + route, origin),
        payload ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) } : undefined);
      if (!sameSyncIdentity(identity, result)) throw new LocalSyncError(409, "FENCED", "Assessment belongs to another history");
      return result;
    };
    if (begin) return sendSyncJson(res, 200, await call("assessment", identity));
    if (status.remote.state !== "ok") return sendSyncJson(res, 200, status);
    try {
      const { nonce, assessment, required } = await call("report");
      // The full clone and append path verifies contiguous, complete workspace
      // commits. That prefix is a lower bound for each of its required scopes.
      const through = Object.fromEntries(required.map(scope => [scope, status.confirmedSeq]));
      const last = displayed.get(local);
      let viewer;
      if (last && Date.now() - last.at < 12_000) {
        const store = local.store();
        try {
          const current = store.readState(last.map, (_, at) => at) ?? store.getMapRow(last.map).savedAt;
          if (current === last.savedAt) viewer = { map: last.map, through: status.confirmedSeq };
        } catch { /* map removed */ }
      }
      const coverage = await call("report", { ...identity, nonce, assessment, through, confirmedSeq: status.confirmedSeq,
        unsent: status.unsent, conflicts: status.conflicts, outcomeUnknown: status.outcomeUnknown, viewer });
      sendSyncJson(res, 200, { ...status, coverage });
    } catch {
      sendSyncJson(res, 200, { ...status, coverage: null });
    }
  } catch (error) {
    sendSyncJson(res, error instanceof LocalSyncError ? error.status : 400, { ok: false, code: "DEVICE_REPORT_FAILED" });
  }
}
