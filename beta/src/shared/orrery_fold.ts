import { emptyOrrerySnapshot } from "./orrery_observation";
import type {
  OrreryActor, OrreryAttentionRequest, OrreryRelation, OrreryRequestObservation,
  OrrerySnapshot, OrrerySource, OrreryTransportEvidence,
} from "./orrery_seam_interface";

export const ORRERY_DELTA_SCHEMA = "m3e.orrery.delta.v1" as const;

export interface OrreryItems {
  source: OrrerySource;
  actor: OrreryActor;
  relation: OrreryRelation;
  evidence: OrreryTransportEvidence;
  attention: OrreryAttentionRequest;
  request: OrreryRequestObservation;
}
export type OrreryKind = keyof OrreryItems;
/** `message` is evidence whose conversation edge the fold derives, so its size never grows with the edge. */
export type OrreryOp =
  | { [K in OrreryKind]: { op: "put"; kind: K; item: OrreryItems[K] } }[OrreryKind]
  | { op: "drop"; kind: OrreryKind; id: string }
  | { op: "message"; item: OrreryTransportEvidence };

/** A position in one server's stream. A new epoch invalidates every earlier position. */
export interface OrreryPosition { epoch: string; seq: number }
export interface OrreryDeltaFrame extends OrreryPosition {
  schema: typeof ORRERY_DELTA_SCHEMA;
  revision: string;
  generatedAt: string;
  ops: OrreryOp[];
}
export interface OrreryMessageQuery { actorId: string; peerId?: string; before?: string; limit?: number }

const COLLECTIONS = {
  source: "sources", actor: "actors", relation: "relations",
  evidence: "evidence", attention: "attention", request: "requests",
} as const;
const KINDS = Object.keys(COLLECTIONS) as OrreryKind[];

export function orreryItemId(kind: OrreryKind, item: OrreryItems[OrreryKind]): string {
  return kind === "source" ? JSON.stringify([item.id, (item as OrrerySource).hostId]) : item.id;
}
const conversationId = (m: { sourceActorId: string; targetActorId: string }): string =>
  `conversation:${JSON.stringify([m.sourceActorId, m.targetActorId])}`;

/** Folds observations into the state at a position. Server and browser run the same fold. */
export class OrreryFold {
  private readonly items = Object.fromEntries(KINDS.map(kind => [kind, new Map()])) as
    { [K in OrreryKind]: Map<string, OrreryItems[K]> };
  /** Conversation edges this fold derived, with the messages that carry them. */
  private readonly derived = new Map<string, Set<string>>();
  private reportsRequests = false;
  private cached: OrrerySnapshot | null = null;

  constructor(private head: Pick<OrrerySnapshot, "revision" | "generatedAt"> = emptyOrrerySnapshot()) {}

  static from(snapshot: OrrerySnapshot): OrreryFold {
    const fold = new OrreryFold(snapshot);
    fold.reportsRequests = snapshot.requests !== undefined;
    for (const kind of KINDS) for (const item of snapshot[COLLECTIONS[kind]] ?? []) {
      (fold.items[kind] as Map<string, unknown>).set(orreryItemId(kind, item), item);
    }
    for (const relation of snapshot.relations) {
      if (relation.id === conversationId(relation)) fold.derived.set(relation.id, new Set(relation.evidenceIds));
    }
    return fold;
  }

  get<K extends OrreryKind>(kind: K, id: string): OrreryItems[K] | undefined { return this.items[kind].get(id); }

  apply(ops: readonly OrreryOp[], head: Pick<OrrerySnapshot, "revision" | "generatedAt">): void {
    this.head = { revision: head.revision, generatedAt: head.generatedAt };
    this.cached = null;
    for (const op of ops) {
      if (op.op === "message") this.message(op.item);
      else if (op.op === "put") {
        if (op.kind === "request") this.reportsRequests = true;
        if (op.kind === "relation") this.derived.delete(op.item.id);
        (this.items[op.kind] as Map<string, unknown>).set(orreryItemId(op.kind, op.item), op.item);
      } else {
        if (op.kind === "evidence") this.unlink(op.id);
        this.items[op.kind].delete(op.id);
      }
    }
  }

  private message(item: OrreryTransportEvidence): void {
    const before = this.items.evidence.get(item.id);
    const id = conversationId(item);
    if (before && conversationId(before) !== id) this.unlink(item.id);
    this.items.evidence.set(item.id, item);
    const evidence = this.derived.get(id) ?? new Set<string>();
    if (evidence.has(item.id)) return;
    evidence.add(item.id);
    this.derived.set(id, evidence);
    this.items.relation.set(id, {
      id, sourceActorId: item.sourceActorId, targetActorId: item.targetActorId, type: "conversation",
      evidenceIds: [], provenance: item.provenance,
    });
  }

  private unlink(evidenceId: string): void {
    const item = this.items.evidence.get(evidenceId);
    if (!item) return;
    const id = conversationId(item), evidence = this.derived.get(id);
    if (!evidence?.delete(evidenceId) || evidence.size) return;
    this.derived.delete(id);
    this.items.relation.delete(id);
  }

  snapshot(): OrrerySnapshot {
    return this.cached ??= {
      ...emptyOrrerySnapshot(this.head.generatedAt), revision: this.head.revision,
      sources: [...this.items.source.values()],
      actors: [...this.items.actor.values()],
      relations: [...this.items.relation.values()].map(relation => {
        const evidence = this.derived.get(relation.id);
        return evidence ? { ...relation, evidenceIds: [...evidence] } : relation;
      }),
      evidence: [...this.items.evidence.values()],
      attention: [...this.items.attention.values()],
      ...(this.reportsRequests ? { requests: [...this.items.request.values()] } : {}),
    };
  }
}

const sameSource = (a: OrrerySource, b: OrrerySource): boolean => a.state === b.state && a.problem === b.problem;

/** Only for sources that replace whole snapshots. A log source emits its own operations. */
export function diffOrrerySnapshots(before: OrrerySnapshot, after: OrrerySnapshot): OrreryOp[] {
  const ops: OrreryOp[] = [];
  for (const kind of KINDS) {
    const old = new Map((before[COLLECTIONS[kind]] ?? []).map(item => [orreryItemId(kind, item), item]));
    for (const item of after[COLLECTIONS[kind]] ?? []) {
      const id = orreryItemId(kind, item), previous = old.get(id);
      old.delete(id);
      // Reading the same file again is not a change of the source.
      if (kind === "source" && previous && sameSource(previous as OrrerySource, item as OrrerySource)) continue;
      if (previous !== item && JSON.stringify(previous) !== JSON.stringify(item)) ops.push({ op: "put", kind, item } as OrreryOp);
    }
    for (const id of old.keys()) ops.push({ op: "drop", kind, id });
  }
  return ops;
}
