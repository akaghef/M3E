import type { OrreryDeltaFrame, OrreryMessageQuery, OrreryPosition } from "./orrery_fold";

/** Public, provider-neutral observation contract. Runtime data never owns authoring content. */
export const ORRERY_SCHEMA = "m3e.orrery.v1" as const;
/** Facts an execution owner reports. M3E reconciles them and does not run the effect. */
export const ORRERY_REQUEST_OBSERVATION_SCHEMA = "m3e.orrery.request-observation.v1" as const;

export type OrreryAgentKind = "ai" | "human";
export type OrrerySourceState = "connected" | "stale" | "unobservable" | "disabled";
export type OrreryLifecycleState =
  | "starting" | "thinking" | "tool-running" | "awaiting-user" | "blocked"
  | "idle" | "completed" | "failed" | "disconnected" | "unobservable";
export type OrreryRelationType = "conversation" | "handoff" | "assignment" | "attention" | "spawn" | "resource-use";

export interface OrreryProvenance {
  sourceId: string;
  hostId: string;
  sourceRecordId: string;
  observedAt: string;
  revision: string;
}

export interface OrrerySource {
  id: string;
  hostId: string;
  state: OrrerySourceState;
  observedAt: string | null;
  revision: string | null;
  /** Sanitized problem code, never an exception containing local paths or credentials. */
  problem?: string;
}

export interface OrreryActorFocus {
  mapId: string;
  nodeId: string;
}

export interface OrreryActor {
  id: string;
  externalId: string;
  kind: OrreryAgentKind;
  name: string;
  backend: string;
  nativeSessionRef?: string;
  mailPrincipalRef?: string;
  parentActorId?: string;
  incarnation?: string;
  model?: string;
  title?: string;
  message?: string;
  rawState: string;
  /** Omitted when the source cannot establish an exact canonical lifecycle state. */
  lifecycleState?: OrreryLifecycleState;
  observationState: "observed" | "unobservable";
  lastActiveAt: string;
  capabilities: string[];
  provenance: OrreryProvenance;
  /** Retained focus reported by M3E for this observed AI agent. */
  focus?: OrreryActorFocus;
  /** Registration generation of this binding. A previous generation is not a target. */
  registrationGeneration?: string;
  /** Editor may be an operation target. Reader and mail-only stay observable and are not targets. */
  participation?: "editor" | "reader" | "mail-only";
  /** Current permission. Revoked or unknown is not a target. Disconnect is not this field. */
  authority?: "current" | "revoked" | "unknown";
}

export type OrreryRequestStatus = "unresolved" | "resolved" | "unknown";
export type OrreryRequestDelivery = "undelivered" | "delivered" | "unknown";
export type OrreryRequestAcceptance = "unaccepted" | "accepted" | "rejected" | "unknown";
export type OrreryRequestTermination = "open" | "closed" | "unknown";
export type OrreryRequestVerification = "unverified" | "verified" | "unknown";
export type OrreryRequestApplication = "shown" | "hidden" | "unknown";
/** Named observations. None of these values means approval, completion, or verification. */
export type OrreryRequestEffect = "reply" | "dismiss" | "display" | "close" | "unknown" | "unsupported";
export type OrreryRequestNotice = "report" | "snapshot" | "reconnect";

/**
 * One source report about one shared request on one screen.
 * status, version, delivery, acceptance, termination, verification and application
 * are independent. version is a decimal integer; observedAt is not a version.
 * once is true only when the execution owner states that the effect happens at most once.
 */
export interface OrreryRequestObservation {
  schema: typeof ORRERY_REQUEST_OBSERVATION_SCHEMA;
  id: string;
  requestId: string;
  version: string;
  sourceId: string;
  hostId: string;
  externalId: string;
  screenActorId: string;
  status: OrreryRequestStatus;
  delivery: OrreryRequestDelivery;
  acceptance: OrreryRequestAcceptance;
  termination: OrreryRequestTermination;
  verification: OrreryRequestVerification;
  application: OrreryRequestApplication;
  effect: OrreryRequestEffect;
  once: boolean;
  notice: OrreryRequestNotice;
  text: string;
  observedAt: string;
  operationId?: string;
  registrationGeneration?: string;
  provenance: OrreryProvenance;
}

export interface OrreryTransportEvidence {
  id: string;
  sourceActorId: string;
  targetActorId: string;
  sentAt: string;
  /** Present only when the transport record states an arrival time. */
  arrivedAt?: string;
  /** Present only when the transport record states a read time. */
  readAt?: string;
  subject?: string;
  body?: string;
  /** The body is an excerpt. The whole text is read from the source on request. */
  truncated?: boolean;
  /** Optional human-readable context from the observer. No machine identifiers. */
  caption?: string;
  deliveryState?: string;
  replyToId?: string;
  provenance: OrreryProvenance;
}

export interface OrreryRelation {
  id: string;
  sourceActorId: string;
  targetActorId: string;
  type: OrreryRelationType;
  evidenceIds: string[];
  provenance: OrreryProvenance;
}

/** Explicit request; unread count, generic blocked and elapsed time never create one. */
export interface OrreryAttentionRequest {
  id: string;
  actorId: string;
  requestedByActorId?: string;
  state: "open" | "resolved";
  text: string;
  provenance: OrreryProvenance;
}

export interface OrrerySnapshot {
  schema: typeof ORRERY_SCHEMA;
  revision: string;
  generatedAt: string;
  sources: OrrerySource[];
  actors: OrreryActor[];
  relations: OrreryRelation[];
  evidence: OrreryTransportEvidence[];
  attention: OrreryAttentionRequest[];
  /** Present only when a source reports shared-request observations. */
  requests?: OrreryRequestObservation[];
}

/** Human-owned binding to existing authoring nodes. Display names are never identity keys. */
export interface OrreryMapBinding {
  actorId: string;
  mapNodeId: string;
  roleNodeIds?: string[];
}

export type OrreryCommandState =
  | "requested" | "accepted" | "submitted" | "observed-finished" | "verified"
  | "rejected" | "failed" | "unknown-outcome";

export interface OrreryCommand {
  id: string;
  actorId: string;
  action: string;
  requestedAt: string;
  /** The adapter must advertise the action and own execution/authorization. */
  expectedIncarnation?: string;
  /** Binding generation the caller is addressing. A mismatch is not a target. */
  expectedRegistrationGeneration?: string;
  payload?: Record<string, unknown>;
}

export interface OrreryCommandReceipt {
  commandId: string;
  state: OrreryCommandState;
  observedAt: string;
  evidenceRef?: string;
  problem?: string;
}

export interface OrreryCommandAdapter {
  readonly capabilities: readonly string[];
  submit(command: OrreryCommand): Promise<OrreryCommandReceipt>;
}

export interface OrrerySnapshotReader {
  snapshot(): OrrerySnapshot;
  subscribe(listener: (snapshot: OrrerySnapshot) => void): () => void;
  /** Changes after a position. Absent on readers that only replace snapshots. */
  deltas?: OrreryDeltaReader;
  /** Whole messages of one pair or one participant, newest first. Null when no source can be read. */
  messages?(query: OrreryMessageQuery): OrreryTransportEvidence[] | null;
  close(): void;
}

export interface OrreryDeltaReader {
  position(): OrreryPosition;
  subscribe(listener: (frame: OrreryDeltaFrame) => void): () => void;
  /** Frames after the position, or null when it is unknown or no longer held. */
  since(position: OrreryPosition): OrreryDeltaFrame[] | null;
}

export type OrrerySourceConfig = {
  id: string;
  hostId: string;
  path: string;
} & ({ format: "codex-app-v1" | "orrery-v1"; watch?: boolean } | { format: "orrery-log-v1" } | { format: "orrery-mail"; port: number; roles?: boolean });
