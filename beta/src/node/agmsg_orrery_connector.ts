/**
 * Out-of-process read-only connector from an agmsg install to one orrery snapshot.
 * Reads only `scripts/api.sh`. Never calls inbox, watch, check-inbox, or sqlite.
 * The snapshot file is a projection: agmsg keeps the mailbox.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { ORRERY_SCHEMA, type OrreryActor, type OrreryRelation, type OrrerySnapshot, type OrreryTransportEvidence } from "../shared/orrery_seam_interface";
import { orreryActorId, validateOrrerySnapshot } from "../shared/orrery_observation";

export const AGMSG_ORRERY_PAGE_SIZE = 32;
const IDLE_REFRESH_MS = 30_000;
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

export interface AgmsgOrreryOptions {
  agmsgDir: string;
  teams: readonly string[];
  snapshotPath: string;
  sourceId?: string;
  pageSize?: number;
  now?: () => Date;
  env?: NodeJS.ProcessEnv;
}

interface TeamCursor {
  newestId: string | null;
  messages: AgmsgMessage[];
}

interface ConnectorState {
  version: 1;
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
    if (parsed?.version !== 1 || !parsed.teams || typeof parsed.teams !== "object") throw new Error();
    return parsed;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return { version: 1, teams: {} };
    throw new Error("agmsg_state_invalid");
  }
}

function monotonic(now: Date, previous?: string): string {
  const iso = now.toISOString();
  const prior = previous ? Date.parse(previous) : Number.NaN;
  if (!Number.isFinite(prior) || now.getTime() > prior) return iso;
  return new Date(prior + 1).toISOString();
}

/** Explicit device field wins. A blank field falls back to the route prefix. Otherwise the host is unknown. */
export function agmsgDevice(field: unknown, prefix: string | undefined): string {
  if (!(field === undefined || field === null || (typeof field === "string" && field.trim() === ""))) return token(field) ?? "unknown";
  return token(prefix) ?? "unknown";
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
  const message: AgmsgMessage = { id, team, from, to, at, body: typeof record.body === "string" ? record.body : "", type: "message_sent" };
  if (typeof record.from_device === "string") message.from_device = record.from_device;
  if (typeof record.to_device === "string") message.to_device = record.to_device;
  const arrived = optionalTime(record.arrived_at);
  const read = optionalTime(record.read_at);
  if (arrived) message.arrived_at = arrived;
  if (read) message.read_at = read;
  return message;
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

function fetchTeam(options: AgmsgOrreryOptions, team: string, previous: TeamCursor): TeamCursor {
  const pageSize = clamp(options.pageSize ?? AGMSG_ORRERY_PAGE_SIZE, 1, 100, AGMSG_ORRERY_PAGE_SIZE);
  const ingested = new Set(previous.messages.map((message) => message.id));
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
    if (!rows.length || take(rows) || rows.length < pageSize) return { newestId, messages: previous.messages.concat(fresh) };
    if (beforeId === rows[0].id) throw new Error("agmsg_cursor_stuck");
    beforeId = rows[0].id;
  }
  throw new Error("agmsg_history_unbounded");
}

function devicesOf(message: AgmsgMessage): { from: string; to: string } {
  const prefix = ROUTE.exec(message.body);
  return { from: agmsgDevice(message.from_device, prefix?.[4]), to: agmsgDevice(message.to_device, prefix?.[1]) };
}

/** Project mailbox records into one source with a host per stated device. Missing devices stay unknown. */
export function projectAgmsgSnapshot(messages: readonly AgmsgMessage[], sourceId: string, observedAt: string): OrrerySnapshot {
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
    const devices = devicesOf(message);
    const source: Party = { team: message.team, agent: message.from, host: devices.from };
    const target: Party = { team: message.team, agent: message.to, host: devices.to };
    touch(source, message.at);
    touch(target, message.at);
    const sourceActorId = orreryActorId(sourceId, source.host, `${source.team}/${source.agent}`);
    const targetActorId = orreryActorId(sourceId, target.host, `${target.team}/${target.agent}`);
    const provenance = { sourceId, hostId: source.host, sourceRecordId: message.id, observedAt, revision: observedAt };
    const item: OrreryTransportEvidence = { id: `agmsg:${message.team}:${message.id}`, sourceActorId, targetActorId, sentAt: message.at, provenance };
    if (message.arrived_at && Number.isFinite(Date.parse(message.arrived_at))) item.arrivedAt = message.arrived_at;
    if (message.read_at && Number.isFinite(Date.parse(message.read_at))) item.readAt = message.read_at;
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

export function runAgmsgOrreryCycle(options: AgmsgOrreryOptions): { wrote: boolean; messageCount: number } {
  if (!path.isAbsolute(options.snapshotPath)) throw new Error("agmsg_snapshot_path");
  const sourceId = options.sourceId ?? "agmsg";
  if (!token(sourceId)) throw new Error("agmsg_source_id");
  if (!options.teams.length || options.teams.some((team) => !token(team))) throw new Error("agmsg_teams");
  const state = readState(options.snapshotPath);
  for (const team of options.teams) state.teams[team] = fetchTeam(options, team, state.teams[team] ?? { newestId: null, messages: [] });
  const messages = options.teams.flatMap((team) => state.teams[team].messages);
  let previousGeneratedAt: string | undefined;
  try { previousGeneratedAt = JSON.parse(fs.readFileSync(options.snapshotPath, "utf8")).generatedAt; } catch { /* first snapshot */ }
  const observedAt = monotonic(options.now?.() ?? new Date(), previousGeneratedAt);
  const snapshot = projectAgmsgSnapshot(messages, sourceId, observedAt);
  const previousCount = (() => { try { return JSON.parse(fs.readFileSync(options.snapshotPath, "utf8")).evidence.length as number; } catch { return -1; } })();
  const changed = previousCount !== snapshot.evidence.length;
  const freshEnough = previousGeneratedAt !== undefined && Date.parse(observedAt) - Date.parse(previousGeneratedAt) < IDLE_REFRESH_MS;
  if (!changed && freshEnough) return { wrote: false, messageCount: messages.length };
  atomicWrite(statePath(options.snapshotPath), JSON.stringify(state));
  atomicWrite(options.snapshotPath, JSON.stringify(snapshot));
  return { wrote: true, messageCount: messages.length };
}

export function startAgmsgOrreryConnector(options: AgmsgOrreryOptions & { pollMs?: number }): { stop(): void } {
  const pollMs = clamp(options.pollMs ?? 400, 100, 1000, 400);
  let stopped = false;
  let timer: NodeJS.Timeout | undefined;
  const tick = () => {
    if (stopped) return;
    const started = Date.now();
    try { runAgmsgOrreryCycle(options); }
    catch (error) { process.stderr.write(`${(error as Error).message}\n`); }
    if (stopped) return;
    timer = setTimeout(tick, Math.max(0, pollMs - (Date.now() - started)));
  };
  tick();
  return { stop() { stopped = true; if (timer) clearTimeout(timer); } };
}

export function agmsgOrreryOptionsFromEnv(env: NodeJS.ProcessEnv = process.env): AgmsgOrreryOptions & { pollMs?: number; once?: boolean } {
  const agmsgDir = env.M3E_AGMSG_DIR ?? "";
  const snapshotPath = env.M3E_AGMSG_SNAPSHOT ?? "";
  const teams = (env.M3E_AGMSG_TEAMS ?? "").split(",").map((team) => team.trim()).filter(Boolean);
  if (!path.isAbsolute(agmsgDir) || !path.isAbsolute(snapshotPath) || !teams.length) throw new Error("agmsg_configuration");
  return {
    agmsgDir, teams, snapshotPath, sourceId: env.M3E_AGMSG_SOURCE_ID || "agmsg", env,
    pageSize: clamp(Number(env.M3E_AGMSG_PAGE_SIZE), 1, 100, AGMSG_ORRERY_PAGE_SIZE),
    pollMs: clamp(Number(env.M3E_AGMSG_POLL_MS), 100, 1000, 400),
    once: env.M3E_AGMSG_ONCE === "1",
  };
}

export function main(env: NodeJS.ProcessEnv = process.env): number {
  try {
    const options = agmsgOrreryOptionsFromEnv(env);
    if (options.once) { runAgmsgOrreryCycle(options); return 0; }
    startAgmsgOrreryConnector(options);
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
