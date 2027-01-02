import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { emptyOrrerySnapshot, orreryActorId, validateOrrerySnapshot } from "../shared/orrery_observation";
import type { OrreryMessageQuery, OrreryOp } from "../shared/orrery_fold";
import type { OrreryActor, OrrerySource, OrrerySourceConfig, OrreryTransportEvidence } from "../shared/orrery_seam_interface";

export const ORRERY_LOG_SCHEMA = "m3e.orrery.log.v1";
/**
 * The contract a connector writes. `entries` is append-only and `seq` is its order on one host and source.
 * The newest entry of an (kind, id) is its current value; `current` is the materialized index of those.
 * A connector may remove superseded actor entries, and then raises `floor` to the highest seq it removed.
 * After each commit it writes `<log>.wake`. That is a hint only: a reader continues from its own position.
 */
export const ORRERY_LOG_DDL = `
CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS entries(seq INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, id TEXT NOT NULL,
  at INTEGER NOT NULL, a TEXT, b TEXT, item TEXT);
CREATE TABLE IF NOT EXISTS current(kind TEXT NOT NULL, id TEXT NOT NULL, seq INTEGER NOT NULL, PRIMARY KEY(kind, id)) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS entries_at ON entries(kind, at);
CREATE INDEX IF NOT EXISTS entries_a ON entries(a, at) WHERE kind = 'message';
CREATE INDEX IF NOT EXISTS entries_b ON entries(b, at) WHERE kind = 'message';`;

interface Entry { seq: number; kind: string; id: string; at: number; item: string | null }
interface ActorItem {
  name: string; backend: string; kind?: "ai" | "human"; model?: string; title?: string; message?: string;
  rawState: string; lifecycleState?: OrreryActor["lifecycleState"];
}
interface MessageItem {
  from: string; to: string; subject?: string; body?: string; arrivedAt?: string; deliveryState?: string;
}
export interface OrreryLogOptions {
  staleMs: number;
  now?: () => number;
}
const BATCH = 500;
/** How far back the live state reaches. Older entries stay in the log for queries. */
const WINDOW_MS: Record<string, number> = { actor: 86_400_000, message: 7 * 86_400_000 };
const WINDOW_ENTRIES = 500;
const EXCERPT = 280;
const RECHECK_MS = 30_000;
/** Leaving the window is not an entry, so it is swept apart from the change that is being read. */
const EXPIRE_MS = 60_000;

function excerpt(body: string): Pick<OrreryTransportEvidence, "body" | "truncated"> {
  const text = Array.from(body.slice(0, EXCERPT * 2));
  return body.length <= EXCERPT ? { body } : { body: text.slice(0, EXCERPT).join("") + "…", truncated: true };
}

/** One observation log. The position is the reader's own, so a lost or repeated wake-up changes nothing. */
export function followOrreryLog(config: OrrerySourceConfig, options: OrreryLogOptions, emit: (ops: OrreryOp[]) => void) {
  const now = options.now ?? Date.now;
  const provenance = (sourceRecordId: string, at: number, seq: number) => ({
    sourceId: config.id, hostId: config.hostId, sourceRecordId, observedAt: new Date(at).toISOString(), revision: String(seq),
  });
  const actorId = (externalId: string) => orreryActorId(config.id, config.hostId, externalId);
  const held = { actor: new Map<string, number>(), evidence: new Map<string, { at: number; ends: string[] }>() };
  let db: Database.Database | null = null;
  let inode = 0;
  let epoch = "";
  let seq = 0;
  let reported = "";
  let expiredAt = now();
  let closed = false;

  function actor(entry: Entry): OrreryActor {
    const item = JSON.parse(entry.item!) as ActorItem;
    return {
      id: actorId(entry.id), externalId: entry.id, kind: item.kind ?? "ai", name: item.name, backend: item.backend,
      ...(item.model ? { model: item.model } : {}), ...(item.title ? { title: item.title } : {}), ...(item.message ? { message: item.message } : {}),
      rawState: item.rawState, ...(item.lifecycleState ? { lifecycleState: item.lifecycleState } : {}),
      observationState: "observed", lastActiveAt: new Date(entry.at).toISOString(), capabilities: [],
      provenance: provenance(entry.id, entry.at, entry.seq),
    };
  }
  function message(entry: Entry): OrreryTransportEvidence {
    const item = JSON.parse(entry.item!) as MessageItem;
    return {
      id: `message:${config.id}:${config.hostId}:${entry.id}`, sourceActorId: actorId(item.from), targetActorId: actorId(item.to),
      sentAt: new Date(entry.at).toISOString(), ...(item.arrivedAt ? { arrivedAt: item.arrivedAt } : {}),
      ...(item.subject ? { subject: item.subject } : {}), ...(item.body ? { body: item.body } : {}),
      ...(item.deliveryState ? { deliveryState: item.deliveryState } : {}), provenance: provenance(entry.id, entry.at, entry.seq),
    };
  }
  const source = (state: OrrerySource["state"], problem?: string): OrrerySource => ({
    id: config.id, hostId: config.hostId, state, observedAt: db ? new Date(now()).toISOString() : null, revision: db ? `${epoch}:${seq}` : null,
    ...(problem ? { problem } : {}),
  });
  /** A malformed entry must not stop the log: reject it alone. */
  function valid(actors: OrreryActor[], evidence: OrreryTransportEvidence[]): boolean {
    try {
      validateOrrerySnapshot({ ...emptyOrrerySnapshot(), sources: [source("connected")], actors, evidence }, { allowFocus: false });
      return true;
    } catch { return false; }
  }
  const currentEntry = (kind: string, id: string) => db!.prepare(
    "SELECT e.seq, e.kind, e.id, e.at, e.item FROM current c JOIN entries e ON e.seq = c.seq WHERE c.kind = ? AND c.id = ?").get(kind, id) as Entry | undefined;

  function fold(entries: Entry[]): OrreryOp[] {
    const ops: OrreryOp[] = [];
    const putActor = (entry: Entry): boolean => {
      const value = actor(entry);
      if (!valid([value], [])) return false;
      held.actor.set(value.id, entry.at);
      ops.push({ op: "put", kind: "actor", item: value });
      return true;
    };
    for (const entry of entries) {
      try {
        if (entry.kind === "actor") {
          if (entry.item === null) { const id = actorId(entry.id); if (held.actor.delete(id)) ops.push({ op: "drop", kind: "actor", id }); }
          else if (entry.at >= now() - WINDOW_MS.actor!) putActor(entry);
        } else if (entry.kind === "message" && entry.item !== null) {
          const value = message(entry);
          if (value.sourceActorId === value.targetActorId) continue;
          const item = JSON.parse(entry.item) as MessageItem;
          // A participant can be quieter than the window, yet still receive a message in it.
          const ends = [[value.sourceActorId, item.from], [value.targetActorId, item.to]] as const;
          if (!ends.every(([id, externalId]) => {
            if (held.actor.has(id)) return true;
            const known = currentEntry("actor", externalId);
            return Boolean(known?.item && putActor(known));
          })) continue;
          const shown = { ...value, ...(value.body ? excerpt(value.body) : {}) };
          if (!valid(ends.map(([id, externalId]) => ({ ...actor({ seq: 0, kind: "actor", id: externalId, at: entry.at, item: '{"name":"-","backend":"-","rawState":"-"}' }), id })), [shown])) continue;
          held.evidence.set(value.id, { at: entry.at, ends: [value.sourceActorId, value.targetActorId] });
          ops.push({ op: "message", item: shown });
        }
      } catch { /* Unknown or malformed entries stay in the log and out of the view. */ }
    }
    return ops;
  }
  function expire(): OrreryOp[] {
    const ops: OrreryOp[] = [];
    for (const [id, item] of held.evidence) if (item.at < now() - WINDOW_MS.message!) { held.evidence.delete(id); ops.push({ op: "drop", kind: "evidence", id }); }
    const talking = new Set([...held.evidence.values()].flatMap(item => item.ends));
    for (const [id, at] of held.actor) if (at < now() - WINDOW_MS.actor! && !talking.has(id)) { held.actor.delete(id); ops.push({ op: "drop", kind: "actor", id }); }
    return ops;
  }
  function forget(): OrreryOp[] {
    const ops: OrreryOp[] = [...held.evidence.keys()].map(id => ({ op: "drop", kind: "evidence", id }));
    for (const id of held.actor.keys()) ops.push({ op: "drop", kind: "actor", id });
    held.evidence.clear(); held.actor.clear();
    return ops;
  }
  function release(): void { db?.close(); db = null; inode = 0; }
  function report(state: OrrerySource["state"], problem?: string): OrreryOp[] {
    const key = `${state}:${problem ?? ""}`;
    if (key === reported) return [];
    reported = key;
    return [{ op: "put", kind: "source", item: source(state, problem) }];
  }

  function sync(): void {
    if (closed) return;
    const ops: OrreryOp[] = [];
    try {
      const file = fs.statSync(config.path);
      if (db && file.ino !== inode) release();
      if (!db) {
        // A read-only handle cannot open a write-ahead log whose writer has stopped. This one never writes either.
        db = new Database(config.path, { fileMustExist: true });
        db.pragma("query_only = ON");
        inode = file.ino;
      }
      const meta = Object.fromEntries((db.prepare("SELECT key, value FROM meta").all() as { key: string; value: string }[]).map(row => [row.key, row.value]));
      if (meta.schema !== ORRERY_LOG_SCHEMA || meta.source !== config.id || meta.host !== config.hostId || !meta.epoch) throw new Error("source_invalid");
      if (meta.epoch !== epoch || Number(meta.floor ?? 0) > seq) {
        // First read, a rebuilt log, or a position older than what compaction kept: take the current state at one seq.
        ops.push(...forget());
        db.transaction(() => {
          epoch = meta.epoch!;
          seq = (db!.prepare("SELECT max(seq) AS seq FROM entries").get() as { seq: number | null }).seq ?? 0;
          const window = db!.prepare(`SELECT * FROM (SELECT e.seq, e.kind, e.id, e.at, e.item FROM entries e JOIN current c
            ON c.kind = e.kind AND c.id = e.id AND c.seq = e.seq WHERE e.kind = ? AND e.at >= ? ORDER BY e.at DESC, e.seq DESC LIMIT ${WINDOW_ENTRIES}) ORDER BY at, seq`);
          for (const kind of ["actor", "message"]) ops.push(...fold(window.all(kind, now() - WINDOW_MS[kind]!) as Entry[]));
        })();
      }
      const next = db.prepare(`SELECT seq, kind, id, at, item FROM entries WHERE seq > ? ORDER BY seq LIMIT ${BATCH}`);
      for (let entries = next.all(seq) as Entry[]; entries.length; entries = next.all(seq) as Entry[]) {
        ops.push(...fold(entries));
        seq = entries.at(-1)!.seq;
      }
      if (now() - expiredAt >= EXPIRE_MS) { expiredAt = now(); ops.push(...expire()); }
      const live = now() - Number(meta.heartbeat ?? 0) <= options.staleMs;
      ops.unshift(...report(live ? "connected" : "stale", live ? undefined : "source_stale"));
    } catch (error) {
      release();
      const code = (error as NodeJS.ErrnoException).code;
      ops.unshift(...report("unobservable", (error as Error).message === "source_invalid" ? "source_invalid" : code === "ENOENT" || code === "SQLITE_CANTOPEN" ? "source_missing" : "source_unavailable"));
    }
    if (ops.length) emit(ops);
  }

  // The system does not report writes to a database file that its writer keeps open. The recheck also notices a connector that went silent.
  let pending: NodeJS.Timeout | undefined;
  let watcher: fs.FSWatcher | undefined;
  const watch = () => {
    try {
      watcher = fs.watch(path.dirname(config.path), { persistent: false }, (_, name) => {
        if (name && !name.startsWith(path.basename(config.path))) return;
        pending ??= setTimeout(() => { pending = undefined; sync(); }, 20);
      });
      watcher.on("error", () => { watcher?.close(); watcher = undefined; });
    } catch { watcher = undefined; }
  };
  const recheck = setInterval(() => { if (!watcher) watch(); sync(); }, Math.min(RECHECK_MS, options.staleMs));
  recheck.unref();
  watch();
  sync();

  return {
    sync,
    /** Whole messages. Null when the log cannot be read, which is not the same as having none. */
    messages(query: OrreryMessageQuery): OrreryTransportEvidence[] | null {
      const external = (id: string) => {
        const [prefix, source, host, externalId] = id.split(":");
        return prefix === "orrery" && source && host && externalId && decodeURIComponent(source) === config.id && decodeURIComponent(host) === config.hostId
          ? decodeURIComponent(externalId) : null;
      };
      const self = external(query.actorId), peer = query.peerId ? external(query.peerId) : undefined;
      if (self === null || peer === null) return [];
      if (!db) return null;
      const before = query.before ? Date.parse(query.before) : Number.MAX_SAFE_INTEGER;
      const limit = Math.max(1, Math.min(200, query.limit ?? 50));
      const side = (mine: "a" | "b", other: "a" | "b") => db!.prepare(`SELECT e.seq, e.kind, e.id, e.at, e.item FROM entries e JOIN current c
        ON c.kind = 'message' AND c.id = e.id AND c.seq = e.seq WHERE e.kind = 'message' AND e.${mine} = ? ${peer === undefined ? "" : `AND e.${other} = ?`}
        AND e.at < ? ORDER BY e.at DESC LIMIT ?`).all(...[self, ...(peer === undefined ? [] : [peer]), before, limit]) as Entry[];
      try {
        return [...side("a", "b"), ...side("b", "a")].filter(entry => entry.item !== null)
          .sort((x, y) => y.at - x.at || y.seq - x.seq).slice(0, limit).map(message);
      } catch { return null; }
    },
    close(): void { closed = true; clearTimeout(pending); clearInterval(recheck); watcher?.close(); release(); },
  };
}
