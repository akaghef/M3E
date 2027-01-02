import {
  ORRERY_REQUEST_OBSERVATION_SCHEMA, ORRERY_SCHEMA,
  type OrreryActor, type OrreryLifecycleState, type OrreryRelation, type OrreryRequestAcceptance,
  type OrreryRequestApplication, type OrreryRequestDelivery, type OrreryRequestEffect,
  type OrreryRequestObservation, type OrreryRequestStatus, type OrreryRequestTermination,
  type OrreryRequestVerification, type OrrerySnapshot, type OrrerySource, type OrrerySourceConfig,
  type OrreryTransportEvidence,
} from "./orrery_seam_interface";

const LIFECYCLE = new Set<OrreryLifecycleState>([
  "starting", "thinking", "tool-running", "awaiting-user", "blocked", "idle",
  "completed", "failed", "disconnected", "unobservable",
]);
const RELATIONS = new Set(["conversation", "handoff", "assignment", "attention", "spawn", "resource-use"]);
const SOURCE_STATES = new Set(["connected", "stale", "unobservable", "disabled"]);
const REQUEST_STATUS = new Set(["unresolved", "resolved", "unknown"]);
const REQUEST_DELIVERY = new Set(["undelivered", "delivered", "unknown"]);
const REQUEST_ACCEPTANCE = new Set(["unaccepted", "accepted", "rejected", "unknown"]);
const REQUEST_TERMINATION = new Set(["open", "closed", "unknown"]);
const REQUEST_VERIFICATION = new Set(["unverified", "verified", "unknown"]);
const REQUEST_APPLICATION = new Set(["shown", "hidden", "unknown"]);
const REQUEST_EFFECT = new Set(["reply", "dismiss", "display", "close", "unknown", "unsupported"]);
const REQUEST_NOTICE = new Set(["report", "snapshot", "reconnect"]);
const PARTICIPATION = new Set(["editor", "reader", "mail-only"]);
const AUTHORITY = new Set(["current", "revoked", "unknown"]);
const REQUEST_VERSION = /^(0|[1-9][0-9]{0,18})$/;
const SUPPORTED_EFFECT = new Set<OrreryRequestEffect>(["reply", "dismiss", "display", "close"]);

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("orrery_invalid_object");
  return value as Record<string, unknown>;
}
function fields(value: Record<string, unknown>, allowed: readonly string[]): void {
  if (Object.keys(value).some((key) => !allowed.includes(key))) throw new Error("orrery_unknown_field");
}
function string(value: unknown): string {
  if (typeof value !== "string" || !value.trim() || value.length > 100_000) throw new Error("orrery_invalid_string");
  return value;
}
function date(value: unknown): string {
  const result = string(value);
  if (!Number.isFinite(Date.parse(result))) throw new Error("orrery_invalid_date");
  return result;
}
function array(value: unknown): unknown[] {
  if (!Array.isArray(value) || value.length > 100_000) throw new Error("orrery_invalid_array");
  return value;
}
function unique(values: unknown[], field: string): Set<string> {
  const ids = new Set<string>();
  for (const value of values) {
    const id = string(record(value)[field]);
    if (ids.has(id)) throw new Error("orrery_duplicate_identity");
    ids.add(id);
  }
  return ids;
}

export function orreryActorId(sourceId: string, hostId: string, externalId: string): string {
  return `orrery:${[sourceId, hostId, externalId].map((part) => encodeURIComponent(string(part))).join(":")}`;
}

/** A reported active turn does not establish whether the agent is reasoning or invoking a tool. */
export function isOrreryActorWorking(actor: OrreryActor | undefined): boolean {
  return actor?.observationState === "observed" && (
    actor.rawState === "working" || actor.lifecycleState === "thinking" || actor.lifecycleState === "tool-running"
  );
}

export function emptyOrrerySnapshot(generatedAt = new Date().toISOString()): OrrerySnapshot {
  return { schema: ORRERY_SCHEMA, revision: "empty", generatedAt: date(generatedAt), sources: [], actors: [], relations: [], evidence: [], attention: [] };
}

/** Validate before using a portable observation. Does not trust IDs merely because JSON parsed. */
export function validateOrrerySnapshot(input: unknown, options: { allowFocus?: boolean } = {}): OrrerySnapshot {
  const value = record(input);
  fields(value, ["schema", "revision", "generatedAt", "sources", "actors", "relations", "evidence", "attention", "requests"]);
  if (value.schema !== ORRERY_SCHEMA) throw new Error("orrery_unsupported_schema");
  string(value.revision); date(value.generatedAt);
  const sources = array(value.sources), actors = array(value.actors), relations = array(value.relations);
  const evidence = array(value.evidence), attention = array(value.attention);
  const sourceKeys = new Set<string>();
  for (const item of sources) {
    const source = record(item);
    fields(source, ["id", "hostId", "state", "observedAt", "revision", "problem"]);
    const key = JSON.stringify([string(source.id), string(source.hostId)]);
    if (sourceKeys.has(key)) throw new Error("orrery_duplicate_source");
    sourceKeys.add(key);
    if (!SOURCE_STATES.has(string(source.state))) throw new Error("orrery_invalid_source_state");
    if (source.observedAt !== null) date(source.observedAt);
    if (source.revision !== null) string(source.revision);
    if (source.problem !== undefined && !/^[a-z0-9_-]{1,100}$/.test(string(source.problem))) throw new Error("orrery_invalid_problem");
  }
  const actorIds = unique(actors, "id"), evidenceIds = unique(evidence, "id");
  const evidenceById = new Map(evidence.map((item) => [string(record(item).id), record(item)]));
  unique(relations, "id"); unique(attention, "id");
  function provenance(item: Record<string, unknown>): void {
    const p = record(item.provenance);
    fields(p, ["sourceId", "hostId", "sourceRecordId", "observedAt", "revision"]);
    const key = JSON.stringify([string(p.sourceId), string(p.hostId)]);
    if (!sourceKeys.has(key)) throw new Error("orrery_unknown_source");
    string(p.sourceRecordId); string(p.revision); date(p.observedAt);
  }
  function endpoint(value: unknown): void {
    if (!actorIds.has(string(value))) throw new Error("orrery_unknown_endpoint");
  }
  for (const item of actors) {
    const actor = record(item); provenance(actor);
    fields(actor, ["id", "externalId", "kind", "name", "backend", "nativeSessionRef", "mailPrincipalRef", "parentActorId", "incarnation", "model", "title", "message", "rawState", "lifecycleState", "observationState", "lastActiveAt", "capabilities", "provenance", "focus", "registrationGeneration", "participation", "authority"]);
    const p = record(actor.provenance);
    if (actor.id !== orreryActorId(string(p.sourceId), string(p.hostId), string(actor.externalId))) throw new Error("orrery_identity_mismatch");
    if (actor.kind !== "ai" && actor.kind !== "human") throw new Error("orrery_invalid_kind");
    string(actor.name); string(actor.backend); string(actor.rawState); date(actor.lastActiveAt);
    if (actor.observationState !== "observed" && actor.observationState !== "unobservable") throw new Error("orrery_invalid_observation_state");
    if (actor.lifecycleState !== undefined && !LIFECYCLE.has(actor.lifecycleState as OrreryLifecycleState)) throw new Error("orrery_invalid_lifecycle");
    array(actor.capabilities).forEach(string);
    if (actor.focus !== undefined) {
      if (options.allowFocus === false || actor.kind !== "ai" || actor.observationState !== "observed") throw new Error("orrery_invalid_focus");
      const focus = record(actor.focus);
      fields(focus, ["mapId", "nodeId"]);
      string(focus.mapId); string(focus.nodeId);
    }
    for (const key of ["nativeSessionRef", "mailPrincipalRef", "incarnation", "model", "title", "message"]) {
      if (actor[key] !== undefined) string(actor[key]);
    }
    if (actor.parentActorId !== undefined) {
      endpoint(actor.parentActorId);
      if (actor.parentActorId === actor.id) throw new Error("orrery_invalid_parent");
    }
    if (actor.registrationGeneration !== undefined) string(actor.registrationGeneration);
    if (actor.participation !== undefined && !PARTICIPATION.has(string(actor.participation))) throw new Error("orrery_invalid_participation");
    if (actor.authority !== undefined && !AUTHORITY.has(string(actor.authority))) throw new Error("orrery_invalid_authority");
  }
  for (const item of evidence) {
    const message = record(item); provenance(message);
    fields(message, ["id", "sourceActorId", "targetActorId", "sentAt", "arrivedAt", "readAt", "subject", "body", "truncated", "caption", "deliveryState", "replyToId", "provenance"]);
    if (message.truncated !== undefined && typeof message.truncated !== "boolean") throw new Error("orrery_invalid_truncated");
    endpoint(message.sourceActorId); endpoint(message.targetActorId); date(message.sentAt);
    for (const key of ["arrivedAt", "readAt"]) if (message[key] !== undefined) date(message[key]);
    for (const key of ["subject", "body", "caption", "deliveryState", "replyToId"]) if (message[key] !== undefined) string(message[key]);
    if (message.replyToId !== undefined && (!evidenceIds.has(string(message.replyToId)) || message.replyToId === message.id)) throw new Error("orrery_unknown_reply");
  }
  for (const item of relations) {
    const relation = record(item); provenance(relation);
    fields(relation, ["id", "sourceActorId", "targetActorId", "type", "evidenceIds", "provenance"]);
    endpoint(relation.sourceActorId); endpoint(relation.targetActorId);
    if (!RELATIONS.has(string(relation.type))) throw new Error("orrery_invalid_relation");
    const refs = array(relation.evidenceIds);
    if ((relation.type === "conversation" || relation.type === "handoff") && refs.length === 0) throw new Error("orrery_missing_evidence");
    for (const id of refs) {
      if (!evidenceIds.has(string(id))) throw new Error("orrery_unknown_evidence");
      const message = evidenceById.get(string(id))!;
      if (message.sourceActorId !== relation.sourceActorId || message.targetActorId !== relation.targetActorId) throw new Error("orrery_evidence_endpoint_mismatch");
    }
  }
  for (const item of attention) {
    const request = record(item); provenance(request); endpoint(request.actorId); string(request.text);
    fields(request, ["id", "actorId", "requestedByActorId", "state", "text", "provenance"]);
    if (request.requestedByActorId !== undefined) endpoint(request.requestedByActorId);
    if (request.state !== "open" && request.state !== "resolved") throw new Error("orrery_invalid_attention");
  }
  if (value.requests !== undefined) {
    const requests = array(value.requests);
    unique(requests, "id");
    for (const item of requests) {
      const request = record(item);
      provenance(request);
      fields(request, ["schema", "id", "requestId", "version", "sourceId", "hostId", "externalId", "screenActorId", "status", "delivery", "acceptance", "termination", "verification", "application", "effect", "once", "notice", "text", "observedAt", "operationId", "registrationGeneration", "provenance"]);
      if (request.schema !== ORRERY_REQUEST_OBSERVATION_SCHEMA) throw new Error("orrery_unsupported_schema");
      string(request.requestId); string(request.text); date(request.observedAt);
      if (!REQUEST_VERSION.test(string(request.version))) throw new Error("orrery_invalid_version");
      const sourceId = string(request.sourceId), hostId = string(request.hostId), externalId = string(request.externalId);
      if (request.screenActorId !== orreryActorId(sourceId, hostId, externalId)) throw new Error("orrery_identity_mismatch");
      endpoint(request.screenActorId);
      const p = record(request.provenance);
      if (p.sourceId !== sourceId || p.hostId !== hostId) throw new Error("orrery_identity_mismatch");
      if (!REQUEST_STATUS.has(string(request.status))) throw new Error("orrery_invalid_request");
      if (!REQUEST_DELIVERY.has(string(request.delivery))) throw new Error("orrery_invalid_request");
      if (!REQUEST_ACCEPTANCE.has(string(request.acceptance))) throw new Error("orrery_invalid_request");
      if (!REQUEST_TERMINATION.has(string(request.termination))) throw new Error("orrery_invalid_request");
      if (!REQUEST_VERIFICATION.has(string(request.verification))) throw new Error("orrery_invalid_request");
      if (!REQUEST_APPLICATION.has(string(request.application))) throw new Error("orrery_invalid_request");
      if (!REQUEST_EFFECT.has(string(request.effect))) throw new Error("orrery_invalid_effect");
      if (!REQUEST_NOTICE.has(string(request.notice))) throw new Error("orrery_invalid_request");
      if (typeof request.once !== "boolean") throw new Error("orrery_invalid_request");
      if (request.operationId !== undefined) string(request.operationId);
      if (request.registrationGeneration !== undefined) string(request.registrationGeneration);
    }
  }
  // Detached data: caller-owned objects cannot change a validated snapshot afterwards.
  return JSON.parse(JSON.stringify(value)) as OrrerySnapshot;
}

/** Consume the existing sanitized Codex App snapshot; no session-log or mailbox reads. */
export function normalizeCodexAppSnapshot(
  input: unknown, source: Pick<OrrerySourceConfig, "id" | "hostId">,
  previous?: OrrerySnapshot,
): OrrerySnapshot {
  const payload = record(input);
  if (payload.schema_version !== 1) throw new Error("orrery_unsupported_schema");
  const generatedAt = date(payload.generated_at);
  const runtimes = array(payload.runtimes);
  unique(runtimes, "external_id");
  const previousSource = previous?.sources.find((item) => item.id === source.id && item.hostId === source.hostId);
  if (previousSource?.observedAt && Date.parse(generatedAt) < Date.parse(previousSource.observedAt)) throw new Error("orrery_stale_snapshot");
  const actors: OrreryActor[] = runtimes.map((item) => {
    const runtime = record(item), externalId = string(runtime.external_id), rawState = string(runtime.state);
    const actor: OrreryActor = {
      id: orreryActorId(source.id, source.hostId, externalId), externalId, kind: "ai",
      name: string(runtime.agent_name), backend: string(runtime.program), rawState,
      nativeSessionRef: string(runtime.session_id), observationState: "observed",
      lastActiveAt: date(runtime.last_seen_at), capabilities: array(runtime.capabilities).map(string),
      provenance: { sourceId: source.id, hostId: source.hostId, sourceRecordId: externalId, observedAt: generatedAt, revision: generatedAt },
    };
    if (runtime.model != null) actor.model = string(runtime.model);
    if (runtime.parent_external_id != null) actor.parentActorId = orreryActorId(source.id, source.hostId, string(runtime.parent_external_id));
    if (LIFECYCLE.has(rawState as OrreryLifecycleState)) actor.lifecycleState = rawState as OrreryLifecycleState;
    else if (rawState === "registering") actor.lifecycleState = "starting";
    // waiting/dormant are provider vocabulary, not proof of canonical idle.
    // 'working' does not establish thinking vs tool-running; keep it in rawState only.
    return actor;
  });
  const ids = new Set(actors.map((actor) => actor.id));
  for (const actor of previous?.actors ?? []) {
    if (actor.provenance.sourceId !== source.id || actor.provenance.hostId !== source.hostId || ids.has(actor.id)) continue;
    actors.push({ ...actor, capabilities: [], observationState: "unobservable", lifecycleState: "unobservable" });
    ids.add(actor.id);
  }
  // A parent ref is only a relation when both endpoints are present in the inventory.
  for (const actor of actors) if (actor.parentActorId && !ids.has(actor.parentActorId)) delete actor.parentActorId;
  return validateOrrerySnapshot({
    schema: ORRERY_SCHEMA, revision: generatedAt, generatedAt,
    sources: [{ id: source.id, hostId: source.hostId, state: "connected", observedAt: generatedAt, revision: generatedAt }],
    actors,
    relations: actors.filter((actor) => actor.parentActorId).map((actor) => ({
      id: `${actor.id}:spawn`, sourceActorId: actor.parentActorId!, targetActorId: actor.id,
      type: "spawn", evidenceIds: [], provenance: actor.provenance,
    })),
    evidence: [], attention: [],
  });
}

export function markOrrerySourceUnavailable(snapshot: OrrerySnapshot, problem = "source_unavailable"): OrrerySnapshot {
  return validateOrrerySnapshot({ ...snapshot,
    sources: snapshot.sources.map((source) => ({ ...source, state: "unobservable", problem })),
    actors: snapshot.actors.map((actor) => ({ ...actor, capabilities: [], observationState: "unobservable", lifecycleState: "unobservable" })),
  });
}

export function mergeOrrerySnapshots(snapshots: readonly OrrerySnapshot[], generatedAt = new Date().toISOString()): OrrerySnapshot {
  const merged = emptyOrrerySnapshot(generatedAt);
  merged.revision = JSON.stringify(snapshots.map((snapshot) => [snapshot.sources.map((source: OrrerySource) => [source.id, source.hostId, source.state]), snapshot.revision]));
  for (const snapshot of snapshots) {
    const checked = validateOrrerySnapshot(snapshot);
    merged.sources.push(...checked.sources); merged.actors.push(...checked.actors);
    merged.relations.push(...checked.relations); merged.evidence.push(...checked.evidence); merged.attention.push(...checked.attention);
    if (checked.requests) (merged.requests ??= []).push(...checked.requests);
  }
  return validateOrrerySnapshot(merged);
}

/** Reconcile complete portable inventories without mistaking disappearance for completion. */
export function reconcileOrrerySnapshot(next: OrrerySnapshot, previous?: OrrerySnapshot): OrrerySnapshot {
  const result = validateOrrerySnapshot(next);
  const prior = previous ? validateOrrerySnapshot(previous) : undefined;
  const sourceKey = (source: { id: string; hostId: string }) => JSON.stringify([source.id, source.hostId]);
  const newSources = new Map(result.sources.map((source) => [sourceKey(source), source]));
  if (prior) {
    for (const oldSource of prior.sources) {
      const current = newSources.get(sourceKey(oldSource));
      if (current?.observedAt && oldSource.observedAt && Date.parse(current.observedAt) < Date.parse(oldSource.observedAt)) {
        throw new Error("orrery_stale_snapshot");
      }
      if (!current) result.sources.push({ ...oldSource, state: "unobservable", problem: "source_missing" });
    }
    const ids = new Set(result.actors.map((actor) => actor.id));
    for (const actor of prior.actors) {
      if (ids.has(actor.id)) continue;
      result.actors.push({ ...actor, observationState: "unobservable", lifecycleState: "unobservable", capabilities: [] });
      ids.add(actor.id);
    }
  }
  if (result.requests || prior?.requests) {
    const reconnected = prior?.sources.some((old) => old.state !== "connected" && newSources.get(sourceKey(old))?.state === "connected") ?? false;
    const requests = reconcileOrreryRequests(result.requests ?? [], prior?.requests ?? [], { restartOrReconnect: !prior || reconnected });
    if (requests.length) result.requests = requests;
    else result.requests = [];
  }
  return validateOrrerySnapshot(result);
}

function versionValue(version: string): bigint { return BigInt(version); }
function terminal(record: Pick<OrreryRequestObservation, "status" | "termination">): boolean {
  return record.status === "resolved" || record.termination === "closed";
}
function supportedEffect(effect: OrreryRequestEffect): boolean { return SUPPORTED_EFFECT.has(effect); }
function byArrival(a: OrreryRequestObservation, b: OrreryRequestObservation): number {
  return Date.parse(a.observedAt) - Date.parse(b.observedAt) || a.id.localeCompare(b.id);
}
function forwardStatus(current: OrreryRequestStatus, incoming: OrreryRequestStatus): OrreryRequestStatus {
  if (incoming === "unknown" || current === "resolved") return current;
  if (incoming === "resolved" || current === "unknown") return incoming;
  return current;
}
function forwardDelivery(current: OrreryRequestDelivery, incoming: OrreryRequestDelivery): OrreryRequestDelivery {
  if (incoming === "unknown" || current === "delivered") return current;
  if (incoming === "delivered" || current === "unknown") return incoming;
  return current;
}
function forwardAcceptance(current: OrreryRequestAcceptance, incoming: OrreryRequestAcceptance): OrreryRequestAcceptance {
  if (incoming === "unknown" || current === "accepted" || current === "rejected") return current;
  if (incoming === "accepted" || incoming === "rejected" || current === "unknown") return incoming;
  return current;
}
function forwardTermination(current: OrreryRequestTermination, incoming: OrreryRequestTermination): OrreryRequestTermination {
  if (incoming === "unknown" || current === "closed") return current;
  if (incoming === "closed" || current === "unknown") return incoming;
  return current;
}
function forwardVerification(current: OrreryRequestVerification, incoming: OrreryRequestVerification): OrreryRequestVerification {
  if (incoming === "unknown" || current === "verified") return current;
  if (incoming === "verified" || current === "unknown") return incoming;
  return current;
}
function forwardApplication(current: OrreryRequestApplication, incoming: OrreryRequestApplication): OrreryRequestApplication {
  if (current === "hidden" || incoming === "hidden") return "hidden";
  if (incoming === "shown") return "shown";
  return current === "unknown" ? incoming : current;
}
function hideIfTerminal(record: OrreryRequestObservation): OrreryRequestObservation {
  return terminal(record) ? { ...record, application: "hidden" } : record;
}
function mergeRequest(base: OrreryRequestObservation | undefined, record: OrreryRequestObservation): OrreryRequestObservation {
  if (!supportedEffect(record.effect)) {
    const application = record.application === "hidden" ? "hidden" as const : "unknown" as const;
    if (!base) return { ...record, once: false, status: "unknown", delivery: "unknown", acceptance: "unknown", termination: "unknown", verification: "unknown", application };
    return { ...base, effect: record.effect, once: false, notice: record.notice, observedAt: record.observedAt, id: record.id, provenance: record.provenance, text: record.text, application: forwardApplication(base.application, application), operationId: record.operationId ?? base.operationId, registrationGeneration: record.registrationGeneration ?? base.registrationGeneration };
  }
  if (!base) return hideIfTerminal({ ...record, once: record.once === true });
  return hideIfTerminal({
    ...base, id: record.id, observedAt: record.observedAt, provenance: record.provenance, notice: record.notice, text: record.text, effect: record.effect,
    once: base.once || record.once === true, operationId: record.operationId ?? base.operationId, registrationGeneration: record.registrationGeneration ?? base.registrationGeneration,
    status: forwardStatus(base.status, record.status), delivery: forwardDelivery(base.delivery, record.delivery), acceptance: forwardAcceptance(base.acceptance, record.acceptance),
    termination: forwardTermination(base.termination, record.termination), verification: forwardVerification(base.verification, record.verification),
    application: forwardApplication(base.application, record.application),
  });
}

/** Fold source reports by request version. Arrival order and array order do not choose the version. */
export function reconcileOrreryRequests(
  incoming: readonly OrreryRequestObservation[], previous: readonly OrreryRequestObservation[] = [],
  options: { restartOrReconnect?: boolean } = {},
): OrreryRequestObservation[] {
  const requestIds = new Set([...previous, ...incoming].map((record) => record.requestId));
  const out: OrreryRequestObservation[] = [];
  for (const requestId of requestIds) {
    const prior = previous.filter((record) => record.requestId === requestId);
    const next = incoming.filter((record) => record.requestId === requestId);
    const current = [...prior, ...next].reduce((max, record) => versionValue(record.version) > versionValue(max) ? record.version : max, "0");
    const priorCurrent = new Map(prior.filter((record) => record.version === current).map((record) => [record.screenActorId, record]));
    const candidates = next.filter((record) => record.version === current).slice().sort(byArrival);
    const informative = candidates.filter((record) => !(record.notice === "snapshot" && record.status === "unresolved"));
    const requestTerminal = [...priorCurrent.values(), ...informative].some(terminal);
    const screens = new Set([...priorCurrent.keys(), ...candidates.map((record) => record.screenActorId)]);
    for (const screenActorId of screens) {
      const base = priorCurrent.get(screenActorId);
      const records = candidates.filter((record) => record.screenActorId === screenActorId && !staleUnresolved(record, base, requestTerminal));
      let view = base ? { ...base } : undefined;
      let reconnect = false;
      for (const record of records) {
        if (record.notice === "reconnect") reconnect = true;
        view = mergeRequest(view, record);
      }
      if (!view) continue;
      if (requestTerminal && (options.restartOrReconnect || reconnect)) view = { ...view, application: "hidden" };
      out.push(view);
    }
  }
  out.sort((a, b) => a.requestId.localeCompare(b.requestId) || a.screenActorId.localeCompare(b.screenActorId));
  return out;
}
function staleUnresolved(record: OrreryRequestObservation, base: OrreryRequestObservation | undefined, requestTerminal: boolean): boolean {
  if (record.notice === "reconnect") return false;
  const closed = Boolean(base && (base.application === "hidden" || terminal(base)));
  if (record.notice === "snapshot" && record.status === "unresolved" && (requestTerminal || closed || !base)) return requestTerminal || closed;
  return Boolean(closed && record.status === "unresolved" && record.application === "shown");
}

export type OrreryActorAdoption =
  | { ok: true; actor: OrreryActor }
  | { ok: false; reason: "ambiguous" | "incomplete" | "unknown-actor" | "stale-registration" | "revoked" | "not-editor" | "unobservable" };

/** Adopt an operation target only from source, host and external id. A display name is never enough. */
export function adoptOrreryActor(snapshot: Pick<OrrerySnapshot, "actors">, query: {
  sourceId?: string; hostId?: string; externalId?: string; name?: string; registrationGeneration?: string;
}): OrreryActorAdoption {
  const named = query.name ? snapshot.actors.filter((actor) => actor.name === query.name) : [];
  if (!query.sourceId || !query.hostId || !query.externalId) {
    if (!query.name) return { ok: false, reason: "incomplete" };
    return { ok: false, reason: named.length === 1 ? "incomplete" : named.length ? "ambiguous" : "unknown-actor" };
  }
  const matches = snapshot.actors.filter((actor) => actor.provenance.sourceId === query.sourceId && actor.provenance.hostId === query.hostId && actor.externalId === query.externalId);
  if (query.name && (named.length !== 1 || matches.length !== 1 || named[0].id !== matches[0].id)) return { ok: false, reason: matches.length === 0 && named.length === 0 ? "unknown-actor" : "ambiguous" };
  if (matches.length !== 1) return { ok: false, reason: matches.length ? "ambiguous" : "unknown-actor" };
  const actor = matches[0];
  if (actor.observationState !== "observed") return { ok: false, reason: "unobservable" };
  if (actor.participation && actor.participation !== "editor") return { ok: false, reason: "not-editor" };
  if (actor.authority && actor.authority !== "current") return { ok: false, reason: "revoked" };
  if (query.registrationGeneration !== undefined || actor.registrationGeneration !== undefined) {
    if (!query.registrationGeneration || query.registrationGeneration !== actor.registrationGeneration) return { ok: false, reason: "stale-registration" };
  }
  return { ok: true, actor };
}

export interface OrreryRequestDisplay {
  shown: OrreryRequestObservation[];
  denied: { screenActorId: string; requestId: string; reason: Exclude<OrreryActorAdoption, { ok: true }>["reason"] }[];
}

/** Viewer gate. A stale version, a resolved screen, or a denied actor is not shown and is not completion. */
export function selectOrreryRequestDisplay(snapshot: OrrerySnapshot): OrreryRequestDisplay {
  const shown: OrreryRequestObservation[] = [];
  const denied: OrreryRequestDisplay["denied"] = [];
  const versions = new Map<string, string>();
  for (const record of snapshot.requests ?? []) {
    const max = versions.get(record.requestId);
    if (!max || versionValue(record.version) > versionValue(max)) versions.set(record.requestId, record.version);
  }
  for (const record of snapshot.requests ?? []) {
    if (record.version !== versions.get(record.requestId)) continue;
    const adoption = adoptOrreryActor(snapshot, { sourceId: record.sourceId, hostId: record.hostId, externalId: record.externalId, registrationGeneration: record.registrationGeneration });
    if (!adoption.ok) { denied.push({ screenActorId: record.screenActorId, requestId: record.requestId, reason: adoption.reason }); continue; }
    if (record.application === "shown" && record.status === "unresolved" && record.termination !== "closed") shown.push(record);
  }
  return { shown, denied };
}

export function orreryActorHasOpenRequest(snapshot: OrrerySnapshot, actorId: string): boolean {
  return snapshot.attention.some((request) => request.actorId === actorId && request.state === "open")
    || selectOrreryRequestDisplay(snapshot).shown.some((record) => record.screenActorId === actorId);
}

/** One detail line. An unknown or unsupported effect is not printed as verified, once-only, or completed. */
export function formatOrreryRequestLine(record: OrreryRequestObservation): string {
  const supported = supportedEffect(record.effect);
  const verification = supported ? record.verification : "unknown";
  const once = supported && record.once ? " · once" : "";
  return `Request: ${record.text} · version ${record.version} · status ${record.status} · delivery ${record.delivery} · acceptance ${record.acceptance} · termination ${record.termination} · verification ${verification} · effect ${record.effect}${once}`;
}

export interface OrreryEvidenceTiming {
  evidence: OrreryTransportEvidence;
  /**
   * sentAt of the next message sent by the recipient, minus sentAt of this message.
   * The two values come from the two senders' clocks. Clocks on different devices
   * can differ by about 0.1s; the difference is not corrected.
   */
  handoffMs?: number;
}

function evidenceTimeOrder(a: OrreryTransportEvidence, b: OrreryTransportEvidence): number {
  return Date.parse(a.sentAt) - Date.parse(b.sentAt) || a.id.localeCompare(b.id);
}

/** Transport evidence of one relation edge, oldest sentAt first, with the hand-off to the recipient's next send. */
export function orreryRelationEvidenceInTimeOrder(snapshot: OrrerySnapshot, relation: OrreryRelation): OrreryEvidenceTiming[] {
  const byId = new Map(snapshot.evidence.map((evidence) => [evidence.id, evidence]));
  const mine = relation.evidenceIds.map((id) => byId.get(id)).filter((evidence): evidence is OrreryTransportEvidence => Boolean(evidence));
  mine.sort(evidenceTimeOrder);
  const recipientSends = snapshot.evidence
    .filter((evidence) => evidence.sourceActorId === relation.targetActorId)
    .slice()
    .sort(evidenceTimeOrder);
  return mine.map((evidence) => {
    const sent = Date.parse(evidence.sentAt);
    const next = recipientSends.find((item) => Date.parse(item.sentAt) > sent);
    if (!next) return { evidence };
    return { evidence, handoffMs: Date.parse(next.sentAt) - sent };
  });
}

/** Hand-off duration in seconds with one decimal. */
export function formatOrreryHandoff(ms: number): string {
  return `${(ms / 1000).toFixed(1)}s`;
}

/** Clock for displayed times. Defaults are the viewer's local zone and the current instant. */
export interface OrreryDisplayClock {
  now?: Date;
  timeZone?: string;
}

const ROUTE_HEADER = /^\[to [A-Za-z0-9_.-]+:[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+ from [A-Za-z0-9_.-]+\][ \t]*(?:\r?\n)?/;

/** Message text for display. Drops a leading routing header line. The stored body is not modified. */
export function orreryMessageText(body: string): string {
  return body.replace(ROUTE_HEADER, "");
}

function displayZone(clock?: OrreryDisplayClock): string {
  return clock?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
}

function zonedClock(instant: Date, timeZone: string): { day: string; clock: string } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(instant);
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  const hour = value("hour") === "24" ? "00" : value("hour");
  return {
    day: `${value("year")}-${value("month")}-${value("day")}`,
    clock: `${hour}:${value("minute")}:${value("second")}.${String(instant.getMilliseconds()).padStart(3, "0")}`,
  };
}

/** Local `HH:MM:SS.mmm`. The calendar date is prefixed only when it is not today in that zone. */
export function formatOrreryDisplayTime(iso: string, clock?: OrreryDisplayClock): string {
  const instant = new Date(iso);
  if (!Number.isFinite(instant.getTime())) return "";
  const timeZone = displayZone(clock);
  const shown = zonedClock(instant, timeZone);
  const today = zonedClock(clock?.now ?? new Date(), timeZone);
  return shown.day === today.day ? shown.clock : `${shown.day} ${shown.clock}`;
}

function displayStamp(iso: string | undefined, clock?: OrreryDisplayClock): string {
  return iso ? formatOrreryDisplayTime(iso, clock) : "";
}

/** Edge label: how many messages the relation carries, the latest sent time, and the latest hand-off. No raw identifiers. */
export function formatOrreryRelationEdgeLabel(snapshot: OrrerySnapshot, relation: OrreryRelation, clock?: OrreryDisplayClock): string {
  const rows = orreryRelationEvidenceInTimeOrder(snapshot, relation);
  const latest = rows[rows.length - 1];
  const handoff = [...rows].reverse().find((row) => row.handoffMs !== undefined);
  const parts = [`${rows.length} ${rows.length === 1 ? "message" : "messages"}`];
  const latestAt = latest ? displayStamp(latest.evidence.sentAt, clock) : "";
  if (latestAt) parts.push(`latest ${latestAt}`);
  if (handoff?.handoffMs !== undefined) parts.push(formatOrreryHandoff(handoff.handoffMs));
  return parts.join(" · ");
}

/** Evidence section of a relation detail. Times that the record does not state are omitted. Names, devices, times, and message text only. */
export function formatOrreryRelationEvidence(snapshot: OrrerySnapshot, relation: OrreryRelation, clock?: OrreryDisplayClock): string {
  const rows = orreryRelationEvidenceInTimeOrder(snapshot, relation);
  if (!rows.length) return "No transport evidence is available.";
  return rows.map(({ evidence, handoffMs }) => {
    const lines: string[] = [];
    const sent = displayStamp(evidence.sentAt, clock);
    const arrived = displayStamp(evidence.arrivedAt, clock);
    const read = displayStamp(evidence.readAt, clock);
    if (sent) lines.push(`sent ${sent}`);
    if (arrived) lines.push(`arrived ${arrived}`);
    if (read) lines.push(`read ${read}`);
    if (handoffMs !== undefined) lines.push(`hand-off ${formatOrreryHandoff(handoffMs)}`);
    if (evidence.subject) lines.push(evidence.subject);
    const text = evidence.body ? orreryMessageText(evidence.body) : "";
    if (text) lines.push(text);
    return lines.join("\n");
  }).join("\n\n");
}
