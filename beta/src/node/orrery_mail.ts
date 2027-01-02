import fs from "node:fs";
import { emptyOrrerySnapshot, orreryActorId, validateOrrerySnapshot } from "../shared/orrery_observation";
import type { OrreryActor, OrreryRelation, OrrerySnapshot, OrrerySourceConfig } from "../shared/orrery_seam_interface";

type MailSource = Extract<OrrerySourceConfig, { format: "orrery-mail" }>;

/** The local Dashboard returns a project-scoped, oldest-first window, one row per recipient. */
export function mailObservation(config: MailSource, payload: unknown, observedAt: string, roles = new Map<string, string>()): OrrerySnapshot {
  const { id: sourceId, hostId } = config;
  const data = payload as { ok: boolean; messages: Record<string, unknown>[] };
  if (data?.ok !== true || !Array.isArray(data.messages) || data.messages.length > 200) throw new Error("invalid_mail_window");
  const result = emptyOrrerySnapshot(observedAt);
  const actors = new Map<string, OrreryActor>();
  const links = new Map<string, OrreryRelation>();
  const provenance = (sourceRecordId: string) => ({ sourceId, hostId, sourceRecordId, observedAt, revision: observedAt });
  function participant(value: unknown, sentAt: string): string {
    if (typeof value !== "string" || !value.trim() || value.length > 256) throw new Error("invalid_mail_participant");
    const id = orreryActorId(sourceId, hostId, value);
    actors.set(id, {
      id, externalId: value, name: roles.get(value) || value, backend: "ORRERY Mail", kind: "ai", mailPrincipalRef: value,
      rawState: "mail", observationState: "observed", lastActiveAt: sentAt, capabilities: [], provenance: provenance(value),
    });
    return id;
  }
  for (const row of data.messages) {
    if (typeof row.id !== "number" || !Number.isSafeInteger(row.id) || typeof row.ts !== "number") throw new Error("invalid_mail_record");
    const sentAt = new Date(row.ts * 1000).toISOString();
    const sourceActorId = participant(row.sender, sentAt);
    const targetActorId = participant(row.recipient, sentAt);
    const pair = JSON.stringify([sourceActorId, targetActorId]);
    const id = JSON.stringify([pair, row.id]);
    const link: OrreryRelation = links.get(pair) ?? {
      id: pair, sourceActorId, targetActorId, type: "conversation", evidenceIds: [], provenance: provenance(pair),
    };
    link.evidenceIds.push(id);
    links.set(pair, link);
    result.evidence.push({
      id, sourceActorId, targetActorId, sentAt, deliveryState: "sent", provenance: provenance(String(row.id)),
      ...(typeof row.subject === "string" && row.subject ? { subject: row.subject.slice(0, 90) } : {}),
      ...(typeof row.excerpt === "string" && row.excerpt ? { body: row.excerpt.length >= 120 ? row.excerpt.slice(0, 119) + "…" : row.excerpt } : {}),
    });
  }
  result.revision = observedAt;
  result.sources.push({ id: sourceId, hostId, state: "connected", observedAt, revision: observedAt });
  result.actors = [...actors.values()];
  result.relations = [...links.values()];
  return validateOrrerySnapshot(result);
}

/** Watch only notification names. Never open Mail storage or read a signal's content. */
export function watchOrreryMail(config: MailSource, publish: (next: OrrerySnapshot | null) => void): () => void {
  const controller = new AbortController();
  let watcher: fs.FSWatcher | undefined;
  let pending = false;
  let reading = false;
  let timer: NodeJS.Timeout | undefined;
  let cursor = 0;
  let healthy = false;
  const rows = new Map<string, Record<string, unknown>>();
  async function readWindow(): Promise<void> {
    if (reading) { pending = true; return; }
    reading = true;
    try {
      // Dashboard's cursor is exclusive, with second precision. Re-read the last
      // second and deduplicate by (message, recipient), including fan-out.
      const since = Math.max(0, cursor - 1);
      const response = await fetch(`http://127.0.0.1:${config.port}/api/messages-since?since=${since}&limit=200`, {
        redirect: "error", signal: AbortSignal.any([controller.signal, AbortSignal.timeout(4000)]),
      });
      if (!response.ok) throw new Error("mail_unavailable");
      const data = await response.json();
      if (controller.signal.aborted) return;
      if (data?.ok !== true || !Array.isArray(data.messages) || data.messages.length > 200) throw new Error("invalid_mail_window");
      const additions = data.messages.filter((row: Record<string, unknown>) => !rows.has(JSON.stringify([row.id, row.recipient])));
      if (!additions.length && healthy) return;
      const held = [...rows.values(), ...additions].slice(-200);
      // Read the dashboard's own role labels. These are display text only.
      // Older dashboards can still deliver messages without annotations.
      const roles = new Map<string, string>();
      if (config.roles && held.length) {
        try {
          const r = await fetch(`http://127.0.0.1:${config.port}/api/annotations`, {
            redirect: "error", signal: AbortSignal.any([controller.signal, AbortSignal.timeout(1500)]),
          });
          const doc = r.ok && await r.json();
          if (doc?.ok) for (const [name, item] of Object.entries(doc.annotations ?? {})) {
            const role = (item as {role?: unknown})?.role;
            if (typeof role === "string" && role.trim() && role.length <= 48) roles.set(name, role.trim());
          }
        } catch { /* Role labels are optional. */ }
        if (controller.signal.aborted) return;
      }
      const next = mailObservation(config, { ok: true, messages: held }, new Date().toISOString(), roles);
      publish(next);
      rows.clear();
      for (const row of held) {
        rows.set(JSON.stringify([row.id, row.recipient]), row);
        cursor = Math.max(cursor, row.ts);
      }
      healthy = true;
    } catch {
      if (!controller.signal.aborted) { healthy = false; publish(null); }
    } finally {
      reading = false;
      if (pending && !controller.signal.aborted) { pending = false; void readWindow(); }
    }
  }
  const close = () => { clearTimeout(timer); controller.abort(); watcher?.close(); };
  try {
    if (!fs.statSync(config.path).isDirectory()) throw new Error("invalid_signal_directory");
    watcher = fs.watch(config.path, { recursive: true, persistent: false }, () => {
      // A commit may create a directory and atomically rename several signals.
      if (!timer) timer = setTimeout(() => { timer = undefined; void readWindow(); }, 40);
    });
    watcher.on("error", () => { close(); publish(null); });
    void readWindow();
  } catch { close(); publish(null); }
  return close;
}
