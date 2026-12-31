import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type http from "node:http";
import { sameSyncIdentity, type SyncIdentity } from "../record_store/sync_types";
import { readBody } from "../blob/blob_http";
import type { RecordWorkspaceStore } from "../record_store/store";
import { extractScopeView } from "../../shared/scope_view";
import type { AppState } from "../../shared/types";

// Registration is an operator input. Never accept a device, a generation or a role
// from the report. A changed registration belongs to the next assessment.
export interface Member {
  device: string;
  generation: number;
  name: string;
  role: "reader" | "editor";
  tokenHash: string;
  login?: string;
  expires?: number;
  scopes?: { map: string; root: string }[];
  required?: string[];
}
export type Roster = SyncIdentity & { members: Member[] };
const natural = (n: unknown): n is number => Number.isSafeInteger(n) && Number(n) >= 0;
const named = (s: unknown): s is string => typeof s === "string" && s.length > 0 && s.length <= 256;
export const digest = (value: string) => createHash("sha256").update(value).digest("hex");
const registration = (m: Member) => JSON.stringify([m.device, m.generation, m.tokenHash, m.role, m.login, m.scopes, m.required]);
const valid = (m: Member, now: number) => m.expires === undefined || m.expires > now;
export function readRoster(identity: SyncIdentity): Roster {
  const roster: Roster = JSON.parse(readFileSync(process.env.M3E_SYNC_ROSTER_FILE!, "utf8"));
  const members = roster.members;
  if (!sameSyncIdentity(identity, roster) || !Array.isArray(members)
    || new Set(members.map(m => m.device)).size !== members.length
    || new Set(members.map(m => m.tokenHash)).size !== members.length
    || members.some(m => !named(m.device) || !named(m.name) || !natural(m.generation)
      || !named(m.tokenHash) || !/^[0-9a-f]{64}$/.test(m.tokenHash)
      || (m.login !== undefined && !named(m.login)) || (m.expires !== undefined && !natural(m.expires))
      || !["reader", "editor"].includes(m.role)
      || (m.required !== undefined && (!Array.isArray(m.required) || !m.required.length
        || !m.required.every(named) || new Set(m.required).size !== m.required.length))
      || (m.scopes !== undefined && (!Array.isArray(m.scopes) || !m.scopes.length || m.role !== "reader"
        || m.scopes.some(s => !named(s.map) || !named(s.root))
        || new Set(m.scopes.map(s => JSON.stringify([s.map, s.root]))).size !== m.scopes.length))))
    throw new Error("Invalid sync roster");
  return roster;
}
export function deviceHeaders(initial?: HeadersInit): Headers {
  const headers = new Headers(initial);
  if (process.env.M3E_SYNC_DEVICE_TOKEN) headers.set("authorization", "Bearer " + process.env.M3E_SYNC_DEVICE_TOKEN);
  return headers;
}
const admitted = new WeakMap<http.IncomingMessage, string>();
export function authorize(req: http.IncomingMessage, id: SyncIdentity) {
  const roster = readRoster(id);
  const token = /^Bearer ([^\s]{32,512})$/.exec(req.headers.authorization ?? "")?.[1];
  const member = token && roster.members.find(m => m.tokenHash === digest(token));
  const route = new URL(req.url!, "http://localhost").pathname;
  if (!member || !valid(member, Date.now()) || (member.login && (!process.env.M3E_TAILSCALE_USERS || member.login !== req.headers["tailscale-user-login"]))
    || !route.startsWith("/api/sync/") || route.startsWith("/api/sync/local/")
    || (member.scopes && route !== "/api/sync/scopes")
    || (member.role === "reader" && (req.method !== "GET" || !/^\/api\/sync\/(clone|pull|scopes|blobs\/[0-9a-f]+)$/.test(route)))
    || (admitted.has(req) && admitted.get(req) !== registration(member))) throw new Error("Sync access denied");
  admitted.set(req, registration(member));
  return { roster, member };
}

interface Reading {
  confirmedSeq: number;
  unsent: number;
  outcomeUnknown: number;
  conflicts: number;
  through?: Record<string, number>;
  viewer?: { map: string; through: number };
}
type Sample = Reading & { observedAt: number; reason?: string };
const freshMs = 30_000;
export class Assessment {
  readonly id = randomUUID();
  private readonly targets: Member[];
  private readonly reports = new Map<string, Sample>();
  private readonly challenges = new Map<string, { nonce: string; at: number }>();
  constructor(readonly identity: SyncIdentity, readonly goal: number, roster: Roster, now: number) {
    this.targets = structuredClone(roster.members.filter(m => m.role === "editor" && valid(m, now)));
  }
  challenge(member: Member, now: number) {
    const nonce = randomUUID();
    this.challenges.set(registration(member), { nonce, at: now });
    return { ...this.identity, assessment: this.id, nonce, goal: this.goal, required: member.required ?? ["workspace"] };
  }
  record(member: Member, value: Reading & SyncIdentity & { nonce: string; assessment: string }, head: number, now: number) {
    const key = registration(member);
    const challenge = this.challenges.get(key);
    if (!challenge || challenge.nonce !== value.nonce || challenge.at + freshMs < now || !valid(member, now)
      || value.assessment !== this.id || !sameSyncIdentity(this.identity, value)
      || ![value.confirmedSeq, value.unsent, value.outcomeUnknown, value.conflicts].every(natural)
      || value.outcomeUnknown > value.unsent || value.confirmedSeq > head
      || (value.viewer !== undefined && (!named(value.viewer.map) || !natural(value.viewer.through) || value.viewer.through > value.confirmedSeq)))
      throw new Error("Stale or inconsistent device report");
    this.challenges.delete(key);
    const previous = this.reports.get(key);
    const { confirmedSeq, unsent, outcomeUnknown, conflicts, viewer } = value;
    const required = member.required ?? ["workspace"];
    const through = value.through ?? (member.required ? {} : { workspace: confirmedSeq });
    if (required.some(scope => !natural(through[scope]) || through[scope] > confirmedSeq)
      || Object.keys(through).some(scope => !required.includes(scope))) {
      this.reports.delete(key);
      throw new Error("Missing or inconsistent scope");
    }
    if (previous && (previous.confirmedSeq > confirmedSeq
      || required.some(scope => (previous.through?.[scope] ?? 0) > through[scope]))) previous.reason = "regressed";
    else this.reports.set(key, { through: { ...through }, confirmedSeq, unsent, outcomeUnknown, conflicts, observedAt: now,
      ...(viewer ? { viewer: { map: viewer.map, through: viewer.through } } : {}) });
  }
  view(roster: Roster, now: number) {
    const active = new Map(roster.members.map(m => [registration(m), m]));
    const devices = this.targets.map(target => {
      const key = registration(target);
      const member = active.get(key);
      const reading = this.reports.get(key);
      const reason = !member || !valid(member, now) ? "revoked" : !reading ? "missing"
        : reading.observedAt + freshMs < now ? "expired" : reading.reason;
      if (reason || !reading) return { name: target.name, state: "unknown", reason };
      return { name: target.name, state: Object.values(reading.through!).every(seq => seq >= this.goal) ? "reached" : "behind", ...reading };
    });
    const state = !devices.length ? "empty" : devices.some(d => d.state === "unknown") ? "unknown"
      : devices.some(d => d.state === "behind") ? "behind" : "reached";
    return { ...this.identity, assessment: this.id, goal: this.goal, state, devices };
  }
}

// Full editors use the contiguous workspace prefix. A restricted reader receives only
// projected node text and its internal tree, never ancestors, aliases, grants or the journal.
function scopePart(store: RecordWorkspaceStore, map: string, root: string) {
  const project = (state: AppState) => {
    const visible = extractScopeView(state, root).state.nodes;
    const stack = [root], seen = new Set<string>();
    const rows = [];
    while (stack.length) {
      const id = stack.pop()!;
      if (seen.has(id)) continue;
      seen.add(id);
      const node = visible[id];
      const children = node.children.filter(c => Object.prototype.hasOwnProperty.call(visible, c));
      rows.push({ id, text: node.text, children });
      stack.push(...children);
    }
    return rows;
  };
  return { map, root, nodes: store.readState(map, project) ?? project(store.getMapRow(map).state) };
}
export function sealed<T extends object>(payload: T) {
  return { ...payload, checksum: digest(JSON.stringify(payload)) };
}
export function verifyEnvelope(value: object): void {
  const { checksum, ...body } = value as { checksum?: string };
  if (!checksum || digest(JSON.stringify(body)) !== checksum) throw new Error("Incomplete sync response");
}
const assessments = new WeakMap<RecordWorkspaceStore, Assessment>();
export async function cohortRequest(req: http.IncomingMessage, store: RecordWorkspaceStore) {
  const route = new URL(req.url!, "http://localhost").pathname;
  const value = req.method === "POST" ? JSON.parse(String(await readBody(req, 8192)) || "{}") : {};
  const identity = store.syncIdentity();
  const { member, roster } = authorize(req, identity);
  const head = store.seq(), now = Date.now();
  if (route === "/api/sync/scopes" && req.method === "GET" && member.scopes) {
    const parts = member.scopes.map(s => scopePart(store, s.map, s.root));
    return sealed({ ...identity, throughSeq: head, parts });
  }
  let assessment = assessments.get(store);
  const begin = req.method === "POST" && route === "/api/sync/assessment";
  if (begin && !sameSyncIdentity(identity, value)) throw new Error("Wrong history");
  if (!assessment || !sameSyncIdentity(identity, assessment.identity) || begin) {
    assessment = new Assessment(identity, head, roster, now);
    assessments.set(store, assessment);
  }
  if (route === "/api/sync/report") {
    if (req.method === "GET") return assessment.challenge(member, now);
    if (req.method !== "POST") throw new Error("Method not allowed");
    assessment.record(member, value, head, now);
  } else if (route !== "/api/sync/assessment" || (!begin && req.method !== "GET")) throw new Error("Invalid request");
  return assessment.view(roster, now);
}
