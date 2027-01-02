import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { followOrreryLog } from "./orrery_log";
import { watchOrreryMail } from "./orrery_mail";
import { diffOrrerySnapshots, ORRERY_DELTA_SCHEMA, OrreryFold, type OrreryDeltaFrame, type OrreryMessageQuery, type OrreryOp } from "../shared/orrery_fold";
import { emptyOrrerySnapshot, markOrrerySourceUnavailable, mergeOrrerySnapshots, normalizeCodexAppSnapshot, reconcileOrrerySnapshot, validateOrrerySnapshot } from "../shared/orrery_observation";
import type { OrreryActor, OrreryActorFocus, OrrerySnapshot, OrrerySnapshotReader, OrrerySourceConfig } from "../shared/orrery_seam_interface";

export interface OrreryRuntimeOptions {
  sources?: OrrerySourceConfig[];
  pollMs?: number;
  staleMs?: number;
  now?: () => number;
  configurationProblem?: string;
}
const MAX_BYTES = 8 * 1024 * 1024;
/** Frames a reconnecting reader can still continue from. Older positions start from a snapshot. */
const HELD_FRAMES = 1000;
function projectFocus(actor: OrreryActor, focus: OrreryActorFocus | undefined): OrreryActor {
  if (actor.kind !== "ai" || actor.observationState !== "observed") return actor;
  if (focus) return { ...actor, focus };
  if (!actor.focus) return actor;
  const { focus: _previousFocus, ...withoutFocus } = actor;
  return withoutFocus;
}
function bounded(value: unknown, fallback: number, min: number, max: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= min && parsed <= max ? parsed : fallback;
}
export function orreryRuntimeOptionsFromEnv(env: NodeJS.ProcessEnv = process.env): OrreryRuntimeOptions {
  const options: OrreryRuntimeOptions = {
    pollMs: bounded(env.M3E_ORRERY_POLL_MS, 2000, 1000, 60000),
    staleMs: bounded(env.M3E_ORRERY_STALE_MS, 120000, 1000, 86400000),
  };
  if (!env.M3E_ORRERY_SOURCES?.trim()) return options;
  try {
    const values = JSON.parse(env.M3E_ORRERY_SOURCES);
    if (!Array.isArray(values) || values.length > 32) throw new Error();
    const identities = new Set<string>();
    options.sources = values.map((value) => {
      if (!value || typeof value !== "object" || typeof value.id !== "string" || typeof value.hostId !== "string" || !/^[a-zA-Z0-9_.-]{1,100}$/.test(value.id) || !/^[a-zA-Z0-9_.-]{1,100}$/.test(value.hostId)
        || typeof value.path !== "string" || !path.isAbsolute(value.path) || !["codex-app-v1", "orrery-v1", "orrery-log-v1", "orrery-mail"].includes(value.format)) throw new Error();
      if (value.format === "orrery-mail" && (!Number.isInteger(value.port) || value.port < 1 || value.port > 65535)) throw new Error();
      if (value.watch !== undefined && (typeof value.watch !== "boolean" || value.format !== "orrery-v1")) throw new Error();
      const key = JSON.stringify([value.id, value.hostId]);
      if (identities.has(key)) throw new Error();
      identities.add(key);
      return { id: value.id, hostId: value.hostId, path: value.path, format: value.format, ...(value.watch ? { watch: true } : {}), ...(value.format === "orrery-mail" ? { port: value.port, ...(value.roles === true ? { roles: true } : {}) } : {}) };
    });
  } catch { options.sources = []; options.configurationProblem = "configuration_invalid"; }
  return options;
}

// The local observer can group multiple sessions into one actor. Its two provenance
// arrays stay at the source. The portable snapshot validator still checks every
// other field, including actor identity and message endpoints.
function readObservationFile(input: unknown): OrrerySnapshot {
  if (input && typeof input === "object" && "actors" in input && Array.isArray(input.actors)) {
    for (const actor of input.actors) {
      if (!actor || typeof actor !== "object" || Array.isArray(actor)) continue;
      if (!("sessionEvidence" in actor || "lineageEvidence" in actor)) continue;
      if (!Array.isArray(actor.sessionEvidence) || !Array.isArray(actor.lineageEvidence))
        throw new Error("orrery_invalid_session_history");
      // input is the private result of JSON.parse, never a cached snapshot.
      delete actor.sessionEvidence;
      delete actor.lineageEvidence;
    }
  }
  return validateOrrerySnapshot(input, { allowFocus: false });
}

/** Only explicitly configured observation sources. No raw session or mailbox access. */
export function createOrreryRuntime(options: OrreryRuntimeOptions = orreryRuntimeOptionsFromEnv()): OrrerySnapshotReader & {
  refresh(): void;
  setMcpFocus(actorId: string, contextId: string, focus: OrreryActorFocus | null): void;
} {
  const now = options.now ?? Date.now;
  const configs = (options.sources ?? []).filter((source): source is Extract<OrrerySourceConfig, { format: "codex-app-v1" | "orrery-v1" }> => source.format === "codex-app-v1" || source.format === "orrery-v1");
  const mail = new Map<OrrerySourceConfig, OrrerySnapshot>();
  const listeners = new Set<(snapshot: OrrerySnapshot) => void>();
  const lastGood = new Map<string, OrrerySnapshot>();
  const mcpFocus = new Map<string, { contextId: string; focus: OrreryActorFocus }>();
  let closed = false;
  /** What whole-snapshot sources last reported together. Logs emit their own operations. */
  let replaced = emptyOrrerySnapshot(new Date(now()).toISOString());
  const fold = new OrreryFold(replaced);
  let generatedAt = replaced.generatedAt;
  let baseRevision = replaced.revision;
  let focusRevision = 0;
  const epoch = randomUUID();
  let seq = 0;
  const frames: OrreryDeltaFrame[] = [];
  const deltaListeners = new Set<(frame: OrreryDeltaFrame) => void>();
  const staleMs = bounded(options.staleMs, 120000, 1, 86400000);
  const keyFor = (source: OrrerySourceConfig) => JSON.stringify([source.id, source.hostId]);
  function commit(ops: OrreryOp[], at = new Date(now()).toISOString()): void {
    if (closed || !ops.length) return;
    const projected = ops.map((op): OrreryOp => op.op === "put" && op.kind === "actor"
      ? { ...op, item: projectFocus(op.item, mcpFocus.get(op.item.id)?.focus) } : op);
    generatedAt = new Date(Math.max(Date.parse(at), Date.parse(generatedAt) + 1)).toISOString();
    const revision = focusRevision ? `${baseRevision}:mcp-focus:${focusRevision}` : baseRevision;
    fold.apply(projected, { revision, generatedAt });
    const frame: OrreryDeltaFrame = { schema: ORRERY_DELTA_SCHEMA, epoch, seq: ++seq, revision, generatedAt, ops: projected };
    frames.push(frame);
    if (frames.length > HELD_FRAMES) frames.shift();
    for (const listener of deltaListeners) { try { listener(frame); } catch { /* isolate disconnected subscribers */ } }
    for (const listener of listeners) { try { listener(structuredClone(fold.snapshot())); } catch { /* isolate disconnected subscribers */ } }
  }
  let fileInputs: OrrerySnapshot[] = [];
  const failedWatches = new Set<number>();
  const expiry = new Map<number, NodeJS.Timeout>();
  function refresh(only?: number | "periodic"): void {
    if (closed) return;
    const timestamp = new Date(now()).toISOString();
    fileInputs = configs.map((config, index): OrrerySnapshot => {
      if (only !== undefined && (only === "periodic" ? config.watch : index !== only)) return fileInputs[index]!;
      clearTimeout(expiry.get(index));
      const key = keyFor(config), previous = lastGood.get(key);
      let value: OrrerySnapshot;
      let problem = "source_invalid";
      try {
        if (failedWatches.has(index)) { problem = "source_unavailable"; throw new Error(); }
        // Opening once makes atomic file replacements safe; the byte cap also applies if the file grows.
        if (!fs.statSync(config.path).isFile()) throw new Error();
        const fd = fs.openSync(config.path, fs.constants.O_RDONLY | fs.constants.O_NONBLOCK);
        let raw: string;
        try {
          if (!fs.fstatSync(fd).isFile()) throw new Error();
          const bytes = Buffer.alloc(MAX_BYTES + 1);
          let size = 0, count = 0;
          do { count = fs.readSync(fd, bytes, size, bytes.length - size, null); size += count; } while (count && size < bytes.length);
          if (size > MAX_BYTES) throw new Error();
          raw = bytes.toString("utf8", 0, size);
        } finally { fs.closeSync(fd); }
        const parsed: unknown = JSON.parse(raw);
        if (config.format === "codex-app-v1") {
          value = normalizeCodexAppSnapshot(parsed, config, previous);
          if (value.sources.length !== 1 || value.sources[0].id !== config.id || value.sources[0].hostId !== config.hostId) throw new Error();
        } else {
          const reported = readObservationFile(parsed);
          // One file may carry several hosts of this source. A single host must still be the configured host.
          if (reported.sources.length === 0 || reported.sources.some((source) => source.id !== config.id)) throw new Error();
          if (reported.sources.length === 1 && reported.sources[0].hostId !== config.hostId) throw new Error();
          value = reconcileOrrerySnapshot(reported, previous);
        }
        if (previous && Date.parse(value.generatedAt) < Date.parse(previous.generatedAt)) { problem = "source_out_of_order"; throw new Error(); }
        // Reject cross-source identity collisions before changing the accepted value.
        mergeOrrerySnapshots([...lastGood.entries()].filter(([other]) => other !== key).map(([, item]) => item).concat(value, ...mail.values()), timestamp);
        lastGood.set(key, value);
      } catch (error) {
        if ((error as Error).message === "orrery_stale_snapshot") problem = "source_out_of_order";
        else if ((error as NodeJS.ErrnoException).code === "ENOENT") problem = "source_missing";
        else if (["EACCES", "EPERM"].includes((error as NodeJS.ErrnoException).code ?? "")) problem = "source_unavailable";
        value = previous ? markOrrerySourceUnavailable(previous, problem) : { ...emptyOrrerySnapshot(timestamp), sources: [{ id: config.id, hostId: config.hostId, state: "unobservable", observedAt: null, revision: null, problem }] };
        // The outage is the observation the next successful read reconciles against.
        lastGood.set(key, value);
      }
      if (value.sources.some((source) => source.state === "connected" && now() - Date.parse(source.observedAt ?? value.generatedAt) > staleMs)) {
        value = { ...markOrrerySourceUnavailable(value, "source_stale"), sources: value.sources.map((source) => ({ ...source, state: "stale", problem: "source_stale" })) };
      }
      if (config.watch) {
        // A silent producer can expire without a further filesystem notification.
        const live = value.sources.filter(s => s.state === "connected");
        if (live.length) {
          const deadline = Math.min(...live.map(s => Date.parse(s.observedAt ?? value.generatedAt))) + staleMs + 1;
          expiry.set(index, setTimeout(() => refresh(index), Math.max(1, Math.min(staleMs + 1, deadline - now()))).unref());
        }
      }
      // This backend never advertises execution capability, even if a producer does.
      return { ...value, actors: value.actors.map((actor) => ({ ...actor, capabilities: [] })) };
    });
    combine();
  }
  function combine(): void {
    const timestamp = new Date(now()).toISOString();
    const inputs = fileInputs.concat([...mail.values()]);
    if (!inputs.length && !logs.length) inputs.push({ ...emptyOrrerySnapshot(timestamp), sources: [{ id: "orrery", hostId: "local", state: "disabled", observedAt: null, revision: null, ...(options.configurationProblem ? { problem: options.configurationProblem } : {}) }] });
    const next = mergeOrrerySnapshots(inputs, timestamp);
    const ops = diffOrrerySnapshots(replaced, next);
    replaced = next;
    if (ops.length) baseRevision = next.revision;
    commit(ops, next.generatedAt);
  }
  const logs: ReturnType<typeof followOrreryLog>[] = [];
  const stopMail: Array<() => void> = [];
  for (const config of options.sources ?? []) {
    if (config.format !== "orrery-mail") continue;
    const unavailable: OrrerySnapshot = {
      ...emptyOrrerySnapshot(new Date(now()).toISOString()),
      sources: [{ id: config.id, hostId: config.hostId, state: "unobservable", observedAt: null, revision: null, problem: "mail_unavailable" }],
    };
    mail.set(config, unavailable);
    stopMail.push(watchOrreryMail(config, observation => {
      if (closed) return;
      const last = mail.get(config)!;
      mail.set(config, observation ?? markOrrerySourceUnavailable(last, "mail_unavailable"));
      try { combine(); }
      catch {
        // A conflicting source must not poison future file updates.
        mail.set(config, markOrrerySourceUnavailable(last, "mail_invalid"));
        combine();
      }
    }));
  }
  // Observe the directory because producers replace snapshots atomically.
  const watches: fs.FSWatcher[] = [];
  configs.forEach((config, index) => {
    if (!config.watch) return;
    try {
      const watcher = fs.watch(path.dirname(config.path), { persistent: false }, (_, name) => {
        if (!name || name === path.basename(config.path)) refresh(index);
      });
      watcher.on("error", () => {
        watcher.close();
        if (closed) return;
        failedWatches.add(index);
        refresh(index);
      });
      watches.push(watcher);
    } catch {
      failedWatches.add(index);
    }
  });
  for (const config of options.sources ?? []) {
    if (config.format === "orrery-log-v1") logs.push(followOrreryLog(config, { staleMs, now: options.now }, ops => commit(ops)));
  }
  refresh();
  const timer = configs.some(c => !c.watch) ? setInterval(() => refresh("periodic"), bounded(options.pollMs, 2000, 10, 60000)) : undefined;
  timer?.unref();
  return {
    snapshot: () => structuredClone(fold.snapshot()),
    subscribe(listener) { if (closed) return () => {}; listeners.add(listener); return () => { listeners.delete(listener); }; },
    deltas: {
      position: () => ({ epoch, seq }),
      subscribe(listener) { if (closed) return () => {}; deltaListeners.add(listener); return () => { deltaListeners.delete(listener); }; },
      since(position) {
        if (position.epoch !== epoch || position.seq > seq || position.seq < seq - frames.length) return null;
        return frames.slice(frames.length - (seq - position.seq));
      },
    },
    ...(logs.length ? { messages(query: OrreryMessageQuery) {
      const answers = logs.map(log => log.messages(query));
      if (answers.some(answer => answer === null)) return null;
      return answers.flatMap(answer => answer!).sort((a, b) => Date.parse(b.sentAt) - Date.parse(a.sentAt)).slice(0, query.limit ?? 50);
    } } : {}),
    refresh: () => { refresh(); logs.forEach(log => log.sync()); },
    setMcpFocus(actorId, contextId, focus) {
      if (closed) return;
      if (focus) mcpFocus.set(actorId, { contextId, focus });
      else if (mcpFocus.get(actorId)?.contextId === contextId) mcpFocus.delete(actorId);
      else return;
      const current = fold.get("actor", actorId);
      if (!current || current.kind !== "ai" || current.observationState !== "observed") return;
      if (current.focus?.mapId === focus?.mapId && current.focus?.nodeId === focus?.nodeId) return;
      focusRevision++;
      commit([{ op: "put", kind: "actor", item: projectFocus(current, focus ?? undefined) }]);
    },
    close() {
      closed = true;
      watches.forEach(w => w.close());
      expiry.forEach(t => clearTimeout(t));
      stopMail.forEach(stop => stop());
      logs.forEach(log => log.close());
      if (timer) clearInterval(timer);
      listeners.clear();
      deltaListeners.clear();
      mcpFocus.clear();
    },
  };
}
