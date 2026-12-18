/**
 * Out-of-process read-only connector from an agmsg install to one orrery snapshot.
 * Reads only `scripts/api.sh`. Never calls inbox, watch, check-inbox, or sqlite.
 * The snapshot file is a projection: agmsg keeps the mailbox.
 *
 * A running connector wakes from a filesystem event on the agmsg store directory.
 * Names ending in `-shm` are ignored. A safety re-check runs no more often than
 * every 30s and does not call api.sh again when the newest page is unchanged.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { ORRERY_SCHEMA, type OrreryActor, type OrreryRelation, type OrrerySnapshot, type OrreryTransportEvidence } from "../shared/orrery_seam_interface";
import { orreryActorId, validateOrrerySnapshot } from "../shared/orrery_observation";

export const AGMSG_ORRERY_PAGE_SIZE = 32;
const IDLE_REFRESH_MS = 30_000;
const WATCH_DEBOUNCE_MS = 50;
const WATCH_GRACE_MS = 250;
const SAFETY_FLOOR_MS = 30_000;
const SAFETY_RECHECK_MS = 45_000;
const UNREAD_QUERY_BOUND = 32;
const TOKEN = /^[A-Za-z0-9_.-]{1,100}$/;
const ROUTE = /^\[to ([A-Za-z0-9_.-]+):([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+) from ([A-Za-z0-9_.-]+)\]/;

export interface AgmsgMessage {
  id: string;
  team: string;
  from: string;
  to: string;
  at: string;
  body: string;
  type: "message_sent";
  from_device?: string;
  to_device?: string;
  arrived_at?: string;
  read_at?: string;
}

interface AgmsgObservation {
  id: string;
  from_device: string | null;
  to_device: string | null;
  arrived_at: string | null;
  read_at: string | null;
}

export interface AgmsgOrreryOptions {
  agmsgDir: string;
  teams: readonly string[];
  snapshotPath: string;
  sourceId?: string;
  pageSize?: number;
  /** Device this connector runs on. arrivedAt and readAt are emitted only for messages whose recipient device is this one. */
  thisDevice?: string;
  /** When false, a cycle that sees no new message does not query observations. The safety timer uses this. */
  refreshUnread?: boolean;
  now?: () => Date;
  env?: NodeJS.ProcessEnv;
}

interface HeldRecord {
  id: string;
  team: string;
  from: string;
  to: string;
  at: string;
  body: string;
  type: "message_sent";
  fromHost: string;
  toHost: string;
  arrivedAt?: string;
  readAt?: string;
  joined: boolean;
}

interface TeamCursor {
  newestId: string | null;
  records: HeldRecord[];
}

interface ConnectorState {
  version: 2;
  teams: Record<string, TeamCursor>;
}

function token(value: unknown): string | undefined {
  return typeof value === "string" && TOKEN.test(value.trim()) ? value.trim() : undefined;
}

function clamp(value: number, min: number, max: number, fallback: number): number {
  return Number.isInteger(value) && value >= min && value <= max ? value : fallback;
}

function statePath(snapshotPath: string): string {
  return `${snapshotPath}.state.json`;
}

function atomicWrite(file: string, contents: string): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, contents);
  fs.renameSync(tmp, file);
}

function readState(snapshotPath: string): ConnectorState {
  const file = statePath(snapshotPath);
  try {
    const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as ConnectorState;
    if (parsed?.version !== 2 || !parsed.teams || typeof parsed.teams !== "object") throw new Error();
    return parsed;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return { version: 2, teams: {} };
    throw new Error("agmsg_state_invalid");
  }
}

function monotonic(now: Date, previous?: string): string {
  const iso = now.toISOString();
  const prior = previous ? Date.parse(previous) : Number.NaN;
  if (!Number.isFinite(prior) || now.getTime() > prior) return iso;
  return new Date(prior + 1).toISOString();
}

/** Explicit device field wins. A blank or null field falls back to the route prefix. Otherwise the host is unknown. */
export function agmsgDevice(field: unknown, prefix: string | undefined): string {
  if (!(field === undefined || field === null || (typeof field === "string" && field.trim() === ""))) return token(field) ?? "unknown";
  return token(prefix) ?? "unknown";
}

/** UUIDv7's first 48 bits are the sender's clock in milliseconds. Any other id keeps `at` (1s resolution). */
export function agmsgSentAt(id: string, at: string): string {
  const hex = id.replace(/-/g, "").toLowerCase();
  if (!/^[0-9a-f]{32}$/.test(hex) || hex[12] !== "7" || !"89ab".includes(hex[16])) return at;
  const ms = Number.parseInt(hex.slice(0, 12), 16);
  if (!Number.isInteger(ms) || ms < 0) return at;
  return new Date(ms).toISOString();
}

function optionalTime(value: unknown): string | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "string" || !Number.isFinite(Date.parse(value))) return undefined;
  return value;
}

function normalizeMessage(value: unknown, team: string): AgmsgMessage {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("agmsg_invalid_message");
  const record = value as Record<string, unknown>;
  const id = token(record.id);
  const from = token(record.from);
  const to = token(record.to);
  const at = typeof record.at === "string" ? record.at : "";
  if (!id || record.team !== team || !from || !to || record.type !== "message_sent" || !Number.isFinite(Date.parse(at))) throw new Error("agmsg_invalid_message");
  return { id, team, from, to, at, body: typeof record.body === "string" ? record.body : "", type: "message_sent" };
}

function callApi(agmsgDir: string, args: readonly string[], env: NodeJS.ProcessEnv): string {
  const script = path.join(agmsgDir, "scripts", "api.sh");
  try {
    return execFileSync("bash", [script, ...args], { encoding: "utf8", timeout: 10_000, env, stdio: ["ignore", "pipe", "pipe"], maxBuffer: 8 * 1024 * 1024 });
  } catch (error) {
    const status = (error as { status?: number }).status;
    throw new Error(`agmsg_api_failed:${status ?? "spawn"}`);
  }
}

/** A missing observations resource exits non-zero. That is "not available", not a failed cycle. */
function callObservations(options: AgmsgOrreryOptions, args: readonly string[]): string | "unavailable" {
  try { return callApi(options.agmsgDir, args, options.env ?? process.env); }
  catch (error) {
    if ((error as Error).message.startsWith("agmsg_api_failed")) return "unavailable";
    throw error;
  }
}

function parseObservations(stdout: string): AgmsgObservation[] {
  if (!stdout.trim()) return [];
  return stdout.split("\n").filter((line) => line.trim()).map((line) => {
    let value: unknown;
    try { value = JSON.parse(line); }
    catch { throw new Error("agmsg_api_invalid"); }
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("agmsg_api_invalid");
    const record = value as Record<string, unknown>;
    const id = typeof record.id === "string" ? record.id : "";
    if (!id) throw new Error("agmsg_api_invalid");
    const field = (key: string): string | null => record[key] === null || record[key] === undefined ? null : typeof record[key] === "string" ? record[key] : null;
    return { id, from_device: field("from_device"), to_device: field("to_device"), arrived_at: field("arrived_at"), read_at: field("read_at") };
  });
}

function fetchPage(options: AgmsgOrreryOptions, team: string, beforeId?: string): AgmsgMessage[] {
  const pageSize = clamp(options.pageSize ?? AGMSG_ORRERY_PAGE_SIZE, 1, 100, AGMSG_ORRERY_PAGE_SIZE);
  const args = ["get", "teams", team, "messages", "--limit", String(pageSize)];
  if (beforeId) args.push("--before-id", beforeId);
  const stdout = callApi(options.agmsgDir, args, options.env ?? process.env);
  if (!stdout.trim()) return [];
  return stdout.split("\n").filter((line) => line.trim()).map((line) => {
    try { return normalizeMessage(JSON.parse(line), team); }
    catch (error) { if ((error as Error).message === "agmsg_invalid_message") throw error; throw new Error("agmsg_api_invalid"); }
  });
}

function fetchTeam(options: AgmsgOrreryOptions, team: string, previous: TeamCursor): { cursor: TeamCursor; fresh: AgmsgMessage[] } {
  const pageSize = clamp(options.pageSize ?? AGMSG_ORRERY_PAGE_SIZE, 1, 100, AGMSG_ORRERY_PAGE_SIZE);
  const ingested = new Set(previous.records.map((record) => record.id));
  const fresh: AgmsgMessage[] = [];
  const take = (page: readonly AgmsgMessage[]): boolean => {
    const index = previous.newestId ? page.findIndex((message) => message.id === previous.newestId) : -1;
    for (const message of index >= 0 ? page.slice(index + 1) : page) {
      if (ingested.has(message.id)) continue;
      ingested.add(message.id);
      fresh.push(message);
    }
    return index >= 0;
  };
  let beforeId: string | undefined;
  let newestId = previous.newestId;
  for (let page = 0; page < 10_000; page += 1) {
    const rows = fetchPage(options, team, beforeId);
    if (!beforeId) newestId = rows.length ? rows[rows.length - 1].id : previous.newestId;
    if (!rows.length || take(rows) || rows.length < pageSize) return { cursor: { newestId, records: previous.records }, fresh };
    if (beforeId === rows[0].id) throw new Error("agmsg_cursor_stuck");
    beforeId = rows[0].id;
  }
  throw new Error("agmsg_history_unbounded");
}

function remember(found: Map<string, AgmsgObservation>, rows: readonly AgmsgObservation[]): void {
  for (const row of rows) found.set(row.id, row);
}

/** One --limit page for a new batch. A short page means the store has nothing older to join. Missing ids on a full page are queried by --id, bounded. */
function readObservationBatch(options: AgmsgOrreryOptions, team: string, ids: readonly string[]): Map<string, AgmsgObservation> | "unavailable" {
  if (!ids.length) return new Map();
  const found = new Map<string, AgmsgObservation>();
  const limit = Math.min(100, ids.length);
  const page = callObservations(options, ["get", "teams", team, "observations", "--limit", String(limit)]);
  if (page === "unavailable") return "unavailable";
  const rows = parseObservations(page);
  remember(found, rows);
  if (rows.length < limit) return found;
  let extra = 0;
  for (const id of ids) {
    if (found.has(id) || extra >= UNREAD_QUERY_BOUND) continue;
    extra += 1;
    const one = callObservations(options, ["get", "teams", team, "observations", "--id", id]);
    if (one === "unavailable") return "unavailable";
    remember(found, parseObservations(one));
  }
  return found;
}

/** Unread refresh is one --id per still-unread message, capped. It does not read message history. */
function readObservationIds(options: AgmsgOrreryOptions, team: string, ids: readonly string[]): Map<string, AgmsgObservation> | "unavailable" {
  const found = new Map<string, AgmsgObservation>();
  for (const id of ids.slice(0, UNREAD_QUERY_BOUND)) {
    const one = callObservations(options, ["get", "teams", team, "observations", "--id", id]);
    if (one === "unavailable") return "unavailable";
    remember(found, parseObservations(one));
  }
  return found;
}

function prefixOf(body: string): { from?: string; to?: string } {
  const match = ROUTE.exec(body);
  return { from: match?.[4], to: match?.[1] };
}

function hostsFrom(message: AgmsgMessage, observation: AgmsgObservation | undefined, available: boolean): { from: string; to: string } {
  const prefix = prefixOf(message.body);
  if (!available || !observation) return { from: agmsgDevice(undefined, prefix.from), to: agmsgDevice(undefined, prefix.to) };
  return { from: agmsgDevice(observation.from_device, prefix.from), to: agmsgDevice(observation.to_device, prefix.to) };
}

function applyTimes(record: HeldRecord, observation: AgmsgObservation | undefined, thisDevice: string | undefined): void {
  if (!thisDevice || record.toHost !== thisDevice || !observation) return;
  const arrived = optionalTime(observation.arrived_at);
  const read = optionalTime(observation.read_at);
  if (arrived) record.arrivedAt = arrived;
  if (read) record.readAt = read;
}

function isUnread(record: HeldRecord, thisDevice: string | undefined): boolean {
  return Boolean(thisDevice) && record.joined && record.toHost === thisDevice && !record.readAt;
}

function projectMessage(record: HeldRecord): AgmsgMessage {
  const message: AgmsgMessage = { id: record.id, team: record.team, from: record.from, to: record.to, at: record.at, body: record.body, type: "message_sent", from_device: record.fromHost, to_device: record.toHost };
  if (record.arrivedAt) message.arrived_at = record.arrivedAt;
  if (record.readAt) message.read_at = record.readAt;
  return message;
}

/** Project mailbox records into one source with a host per stated device. Missing devices stay unknown. */
export function projectAgmsgSnapshot(messages: readonly AgmsgMessage[], sourceId: string, observedAt: string, thisDevice?: string): OrrerySnapshot {
  interface Party { team: string; agent: string; host: string; }
  const parties = new Map<string, Party & { lastActiveAt: string }>();
  const evidence: OrreryTransportEvidence[] = [];
  const keyFor = (party: Party) => JSON.stringify([party.host, party.team, party.agent]);
  const touch = (party: Party, at: string) => {
    const key = keyFor(party);
    const current = parties.get(key);
    if (!current || Date.parse(at) > Date.parse(current.lastActiveAt)) parties.set(key, { ...party, lastActiveAt: at });
  };
  for (const message of messages) {
    const devices = { from: agmsgDevice(message.from_device, prefixOf(message.body).from), to: agmsgDevice(message.to_device, prefixOf(message.body).to) };
    const source: Party = { team: message.team, agent: message.from, host: devices.from };
    const target: Party = { team: message.team, agent: message.to, host: devices.to };
    const sentAt = agmsgSentAt(message.id, message.at);
    touch(source, sentAt);
    touch(target, sentAt);
    const sourceActorId = orreryActorId(sourceId, source.host, `${source.team}/${source.agent}`);
    const targetActorId = orreryActorId(sourceId, target.host, `${target.team}/${target.agent}`);
    const provenance = { sourceId, hostId: source.host, sourceRecordId: message.id, observedAt, revision: observedAt };
    const item: OrreryTransportEvidence = { id: `agmsg:${message.team}:${message.id}`, sourceActorId, targetActorId, sentAt, provenance };
    if (thisDevice && devices.to === thisDevice) {
      if (message.arrived_at && Number.isFinite(Date.parse(message.arrived_at))) item.arrivedAt = message.arrived_at;
      if (message.read_at && Number.isFinite(Date.parse(message.read_at))) item.readAt = message.read_at;
    }
    if (message.body.trim()) item.body = message.body;
    evidence.push(item);
  }
  const hosts = [...new Set([...parties.values()].map((party) => party.host))].sort();
  const sources = (hosts.length ? hosts : ["unknown"]).map((hostId) => ({ id: sourceId, hostId, state: "connected" as const, observedAt, revision: observedAt }));
  const actors: OrreryActor[] = [...parties.values()].map((party) => ({
    id: orreryActorId(sourceId, party.host, `${party.team}/${party.agent}`),
    externalId: `${party.team}/${party.agent}`,
    kind: "ai" as const,
    name: party.agent,
    backend: "agmsg",
    mailPrincipalRef: `${party.team}/${party.agent}`,
    rawState: "not-observed",
    observationState: "observed" as const,
    lastActiveAt: party.lastActiveAt,
    capabilities: [],
    provenance: { sourceId, hostId: party.host, sourceRecordId: `${party.team}/${party.agent}`, observedAt, revision: observedAt },
  })).sort((a, b) => a.id.localeCompare(b.id));
  const grouped = new Map<string, OrreryTransportEvidence[]>();
  for (const item of evidence) {
    const key = JSON.stringify([item.sourceActorId, item.targetActorId]);
    grouped.set(key, [...(grouped.get(key) ?? []), item]);
  }
  const relations: OrreryRelation[] = [...grouped.entries()].map(([, items]) => {
    const ordered = items.slice().sort((a, b) => Date.parse(a.sentAt) - Date.parse(b.sentAt) || a.id.localeCompare(b.id));
    return {
      id: `conversation:${ordered[0].sourceActorId}:${ordered[0].targetActorId}`,
      sourceActorId: ordered[0].sourceActorId,
      targetActorId: ordered[0].targetActorId,
      type: "conversation" as const,
      evidenceIds: ordered.map((item) => item.id),
      provenance: ordered[0].provenance,
    };
  }).sort((a, b) => a.id.localeCompare(b.id));
  evidence.sort((a, b) => Date.parse(a.sentAt) - Date.parse(b.sentAt) || a.id.localeCompare(b.id));
  return validateOrrerySnapshot({ schema: ORRERY_SCHEMA, revision: observedAt, generatedAt: observedAt, sources, actors, relations, evidence, attention: [] });
}

function materialOf(snapshot: OrrerySnapshot): string {
  return JSON.stringify({
    hosts: snapshot.actors.map((actor) => [actor.id, actor.provenance.hostId, actor.lastActiveAt]),
    evidence: snapshot.evidence.map((item) => [item.id, item.sentAt, item.arrivedAt ?? null, item.readAt ?? null, item.sourceActorId, item.targetActorId]),
    relations: snapshot.relations.map((relation) => [relation.id, relation.evidenceIds]),
  });
}

export function runAgmsgOrreryCycle(options: AgmsgOrreryOptions): { wrote: boolean; messageCount: number } {
  if (!path.isAbsolute(options.snapshotPath)) throw new Error("agmsg_snapshot_path");
  const sourceId = options.sourceId ?? "agmsg";
  if (!token(sourceId)) throw new Error("agmsg_source_id");
  if (!options.teams.length || options.teams.some((team) => !token(team))) throw new Error("agmsg_teams");
  const state = readState(options.snapshotPath);
  const freshByTeam = new Map<string, AgmsgMessage[]>();
  for (const team of options.teams) {
    const previous = state.teams[team] ?? { newestId: null, records: [] };
    const fetched = fetchTeam(options, team, previous);
    state.teams[team] = fetched.cursor;
    freshByTeam.set(team, fetched.fresh);
  }
  for (const team of options.teams) {
    const fresh = freshByTeam.get(team) ?? [];
    const records = state.teams[team].records;
    const unread = options.refreshUnread === false && fresh.length === 0 ? [] : records.filter((record) => isUnread(record, options.thisDevice) && !record.readAt).map((record) => record.id);
    let available = true;
    let observations = new Map<string, AgmsgObservation>();
    if (fresh.length) {
      const batch = readObservationBatch(options, team, [...new Set([...fresh.map((message) => message.id), ...unread])]);
      if (batch === "unavailable") available = false;
      else observations = batch;
    } else if (unread.length) {
      const precise = readObservationIds(options, team, unread);
      if (precise === "unavailable") available = false;
      else observations = precise;
    }
    for (const message of fresh) {
      const observation = available ? observations.get(message.id) : undefined;
      const hosts = hostsFrom(message, observation, available);
      const record: HeldRecord = { ...message, fromHost: hosts.from, toHost: hosts.to, joined: true };
      applyTimes(record, observation, options.thisDevice);
      records.push(record);
    }
    if (available) {
      for (const record of records) {
        if (!isUnread(record, options.thisDevice)) continue;
        applyTimes(record, observations.get(record.id), options.thisDevice);
      }
    }
  }
  const messages = options.teams.flatMap((team) => state.teams[team].records.map(projectMessage));
  let previousGeneratedAt: string | undefined;
  let previousMaterial = "";
  try {
    const previous = JSON.parse(fs.readFileSync(options.snapshotPath, "utf8")) as OrrerySnapshot;
    previousGeneratedAt = previous.generatedAt;
    previousMaterial = materialOf(previous);
  } catch { /* first snapshot */ }
  const observedAt = monotonic(options.now?.() ?? new Date(), previousGeneratedAt);
  const snapshot = projectAgmsgSnapshot(messages, sourceId, observedAt, options.thisDevice);
  const changed = materialOf(snapshot) !== previousMaterial;
  const freshEnough = previousGeneratedAt !== undefined && Date.parse(observedAt) - Date.parse(previousGeneratedAt) < IDLE_REFRESH_MS;
  if (!changed && freshEnough) return { wrote: false, messageCount: messages.length };
  atomicWrite(statePath(options.snapshotPath), JSON.stringify(state));
  atomicWrite(options.snapshotPath, JSON.stringify(snapshot));
  return { wrote: true, messageCount: messages.length };
}

function safetyMsOf(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) return SAFETY_RECHECK_MS;
  return Math.min(120_000, Math.max(SAFETY_FLOOR_MS, Math.floor(value)));
}

function ignoredStoreEvent(filename: string | null): boolean {
  if (!filename) return false;
  const base = filename.split(/[\\/]/).pop() ?? filename;
  return base.endsWith("-shm");
}

export function startAgmsgOrreryConnector(options: AgmsgOrreryOptions & { storeDir: string; safetyMs?: number }): { stop(): void } {
  if (!path.isAbsolute(options.storeDir)) throw new Error("agmsg_store_dir");
  const safetyMs = safetyMsOf(options.safetyMs);
  let stopped = false;
  let running = false;
  let queued = false;
  let refreshUnread = true;
  let acceptWatch = false;
  let debounce: NodeJS.Timeout | undefined;
  let safety: NodeJS.Timeout | undefined;
  const cycle = (unread: boolean) => {
    if (stopped) return;
    if (running) { queued = true; refreshUnread = refreshUnread || unread; return; }
    running = true;
    refreshUnread = unread;
    try {
      do {
        const full = refreshUnread;
        refreshUnread = false;
        queued = false;
        try { runAgmsgOrreryCycle({ ...options, refreshUnread: full }); }
        catch (error) { process.stderr.write(`${(error as Error).message}\n`); }
      } while (queued && !stopped);
    } finally {
      running = false;
    }
    if (stopped) return;
    if (safety) clearTimeout(safety);
    safety = setTimeout(() => cycle(false), safetyMs);
  };
  cycle(true);
  const armWatch = setTimeout(() => { acceptWatch = true; }, WATCH_GRACE_MS);
  const watcher = fs.watch(options.storeDir, { recursive: true }, (_event, filename) => {
    const name = filename == null ? null : String(filename);
    if (stopped || !acceptWatch || ignoredStoreEvent(name)) return;
    if (debounce) clearTimeout(debounce);
    debounce = setTimeout(() => cycle(true), WATCH_DEBOUNCE_MS);
  });
  return { stop() { stopped = true; watcher.close(); clearTimeout(armWatch); if (debounce) clearTimeout(debounce); if (safety) clearTimeout(safety); } };
}

function safetyFromEnv(value: string | undefined): number {
  if (value === undefined || value.trim() === "") return SAFETY_RECHECK_MS;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return SAFETY_RECHECK_MS;
  return safetyMsOf(parsed);
}

export function agmsgOrreryOptionsFromEnv(env: NodeJS.ProcessEnv = process.env): AgmsgOrreryOptions & { storeDir?: string; safetyMs?: number; once?: boolean } {
  const agmsgDir = env.M3E_AGMSG_DIR ?? "";
  const snapshotPath = env.M3E_AGMSG_SNAPSHOT ?? "";
  const storeDir = env.M3E_AGMSG_STORE_DIR ?? "";
  const teams = (env.M3E_AGMSG_TEAMS ?? "").split(",").map((team) => team.trim()).filter(Boolean);
  const once = env.M3E_AGMSG_ONCE === "1";
  if (!path.isAbsolute(agmsgDir) || !path.isAbsolute(snapshotPath) || !teams.length) throw new Error("agmsg_configuration");
  if (!once && !path.isAbsolute(storeDir)) throw new Error("agmsg_configuration");
  const thisDevice = env.M3E_AGMSG_THIS_DEVICE?.trim() || undefined;
  return {
    agmsgDir, teams, snapshotPath, sourceId: env.M3E_AGMSG_SOURCE_ID || "agmsg", env, thisDevice,
    storeDir: path.isAbsolute(storeDir) ? storeDir : undefined,
    pageSize: clamp(Number(env.M3E_AGMSG_PAGE_SIZE), 1, 100, AGMSG_ORRERY_PAGE_SIZE),
    safetyMs: safetyFromEnv(env.M3E_AGMSG_POLL_MS),
    once,
  };
}

export function main(env: NodeJS.ProcessEnv = process.env): number {
  try {
    const options = agmsgOrreryOptionsFromEnv(env);
    if (options.once) { runAgmsgOrreryCycle(options); return 0; }
    if (!options.storeDir) throw new Error("agmsg_configuration");
    startAgmsgOrreryConnector({ ...options, storeDir: options.storeDir });
    return 0;
  } catch (error) {
    process.stderr.write(`${(error as Error).message}\n`);
    return 1;
  }
}

if (typeof require !== "undefined" && typeof module !== "undefined" && require.main === module) {
  const code = main();
  if (code !== 0 || process.env.M3E_AGMSG_ONCE === "1") process.exit(code);
}
