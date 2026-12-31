// OE1 planned retirement of one remote store, and the tuple a promoted remote requires.
//
// Retirement writes a `WriteFence` node only while no live writer lease is held, then reads
// that node back. Promotion is one transaction that matches the fence, the old snapshot
// header and the new snapshot header. A miss writes nothing (`UncertainCut`).
//
// HTTP wiring in openSyncSession:
//   const decision = requireSyncTuple(activeTupleRequired(), provided);
//   if (!decision.ok) respond 409 with code decision.code.
// `provided.epoch` is a number, as `identityFromQuery` and the JSON body already parse it.
// On `ok`, keep `sameSyncIdentity`. Before promotion, a missing tuple stays compatible.

import { randomUUID } from "node:crypto";
import neo4j, { type Session } from "neo4j-driver";
import { RETIREMENT_PROOF, WRITE_FENCE } from "../neo4j_store/write_fence";

export interface FenceConnection {
  uri: string;
  user?: string;
  password?: string;
  database?: string;
}

export interface RetirementEvidence {
  store: string;
  workspaceId: string;
  historyId: string;
  epoch: number;
  proof: typeof RETIREMENT_PROOF;
  installedAt: string;
}

export interface PromotionEvidence {
  oldStore: string;
  newStore: string;
  workspaceId: string;
  historyId: string;
  epoch: number;
}

export interface SyncTupleInput {
  workspaceId?: unknown;
  historyId?: unknown;
  epoch?: unknown;
}

export class UncertainCut extends Error {
  readonly code = "UNCERTAIN_CUT" as const;
  constructor(message: string) {
    super(message);
    this.name = "UncertainCut";
  }
}

const PROMOTION = "RemotePromotion";
const LEASE = "WriterLease";

function assertNotLivePort(uri: string): void {
  if (/:7687\b/.test(uri)) throw new UncertainCut(`Uncertain cut: ${uri} is port 7687, the Neo4j that holds real data.`);
}

function toNumber(value: unknown): number {
  return neo4j.isInt(value) ? value.toNumber() : Number(value);
}

function pidAlive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ESRCH") return false;
    return true;
  }
}

async function withSession<T>(connection: FenceConnection, write: boolean, work: (session: Session) => Promise<T>): Promise<T> {
  if (process.env.M3E_FORBID_LIVE_DATA === "1") assertNotLivePort(connection.uri);
  const auth = connection.user !== undefined ? neo4j.auth.basic(connection.user, connection.password ?? "") : undefined;
  const driver = neo4j.driver(connection.uri, auth, {
    disableLosslessIntegers: false,
    connectionTimeout: 3000,
    connectionAcquisitionTimeout: 5000,
    maxTransactionRetryTime: 5000,
  });
  try {
    const session = driver.session({
      database: connection.database,
      defaultAccessMode: write ? neo4j.session.WRITE : neo4j.session.READ,
    });
    try {
      return await work(session);
    } finally {
      await session.close();
    }
  } finally {
    await driver.close();
  }
}

interface HeaderRow {
  workspaceId: string;
  historyId: string;
  epoch: number;
}

async function readHeader(session: Session, store: string): Promise<HeaderRow | null> {
  const result = await session.run(
    `MATCH (h:Rec {store: $store, kind: "snapshot"})
     RETURN h.f_workspaceId AS workspaceId, h.f_historyId AS historyId, h.f_epoch AS epoch
     LIMIT 1`,
    { store },
  );
  const row = result.records[0];
  if (!row) return null;
  const workspaceId = row.get("workspaceId");
  const historyId = row.get("historyId");
  const epoch = row.get("epoch");
  if (typeof workspaceId !== "string" || workspaceId === "" || typeof historyId !== "string" || historyId === "") return null;
  const epochNumber = toNumber(epoch);
  if (!Number.isSafeInteger(epochNumber) || epochNumber < 1) return null;
  return { workspaceId, historyId, epoch: epochNumber };
}

function evidenceFrom(store: string, row: Record<string, unknown>): RetirementEvidence | null {
  const workspaceId = row.workspaceId;
  const historyId = row.historyId;
  const proof = row.proof;
  const installedAt = row.installedAt;
  const epoch = toNumber(row.epoch);
  if (typeof workspaceId !== "string" || workspaceId === "" || typeof historyId !== "string" || historyId === "") return null;
  if (proof !== RETIREMENT_PROOF || typeof installedAt !== "string" || installedAt === "") return null;
  if (!Number.isSafeInteger(epoch) || epoch < 1) return null;
  return { store, workspaceId, historyId, epoch, proof: RETIREMENT_PROOF, installedAt };
}

async function readRetirement(session: Session, store: string): Promise<RetirementEvidence | null> {
  const result = await session.run(
    `MATCH (f:${WRITE_FENCE} {store: $store})
     RETURN f.workspaceId AS workspaceId, f.historyId AS historyId, f.epoch AS epoch, f.proof AS proof, f.installedAt AS installedAt
     LIMIT 1`,
    { store },
  );
  const row = result.records[0];
  if (!row) return null;
  return evidenceFrom(store, {
    workspaceId: row.get("workspaceId"),
    historyId: row.get("historyId"),
    epoch: row.get("epoch"),
    proof: row.get("proof"),
    installedAt: row.get("installedAt"),
  });
}

/**
 * Stops the restart path of `store` after the previous process has dropped its lease.
 * Reads the fence back in a later transaction. A live lease, a missing header, or a
 * read-back that does not match the header throws `UncertainCut` and does not count
 * as retirement.
 */
export async function retireRemote(connection: FenceConnection, store: string): Promise<RetirementEvidence> {
  const observed = await withSession(connection, false, async (session) => {
    const header = await readHeader(session, store);
    const fence = await readRetirement(session, store);
    const lease = await session.run(`MATCH (w:${LEASE} {store: $store}) RETURN w.pid AS pid LIMIT 1`, { store });
    const pidText = lease.records[0]?.get("pid");
    const pid = typeof pidText === "string" && /^\d+$/.test(pidText) ? Number(pidText) : null;
    return { header, fence, pid };
  });
  if (!observed.header) throw new UncertainCut(`Uncertain cut: ${store} has no snapshot header to retire.`);
  if (observed.fence) {
    if (observed.fence.historyId !== observed.header.historyId || observed.fence.workspaceId !== observed.header.workspaceId
      || observed.fence.epoch !== observed.header.epoch) {
      throw new UncertainCut(`Uncertain cut: ${store} is fenced for a different history than its header.`);
    }
    return observed.fence;
  }
  if (observed.pid !== null && pidAlive(observed.pid)) {
    throw new UncertainCut(`Uncertain cut: process ${observed.pid} still holds the write lease of ${store}.`);
  }
  const installedAt = new Date().toISOString();
  const deadPid = observed.pid === null ? null : String(observed.pid);
  const written = await withSession(connection, true, async (session) => {
    const result = await session.executeWrite((tx) => tx.run(
      `MATCH (m:Rec {store:$store}) USING INDEX SEEK m:Rec(store, rk)
       WHERE m.rk STARTS WITH 'snapshot|'
       SET m.lock = true REMOVE m.lock
       WITH m MATCH (h:Rec {store: $store, kind: "snapshot"})
       WHERE h.f_workspaceId = $workspace AND h.f_historyId = $history AND h.f_epoch = $epoch
       WITH h LIMIT 1
       OPTIONAL MATCH (w:${LEASE} {store: $store})
       WITH h, w
       WHERE w IS NULL OR w.pid = $deadPid
       OPTIONAL MATCH (f:${WRITE_FENCE} {store: $store})
       WITH h, w, f
       WHERE f IS NULL OR (f.historyId = h.f_historyId AND f.workspaceId = h.f_workspaceId)
       MERGE (fence:${WRITE_FENCE} {store: $store})
       SET fence.workspaceId = h.f_workspaceId,
           fence.historyId = h.f_historyId,
           fence.epoch = h.f_epoch,
           fence.proof = $proof,
           fence.installedAt = coalesce(fence.installedAt, $installedAt)
       WITH fence, w
       DELETE w
       RETURN fence.workspaceId AS workspaceId, fence.historyId AS historyId, fence.epoch AS epoch,
              fence.proof AS proof, fence.installedAt AS installedAt`,
      { store, deadPid, proof: RETIREMENT_PROOF, installedAt, workspace: observed.header!.workspaceId, history: observed.header!.historyId, epoch: observed.header!.epoch },
    ));
    const row = result.records[0];
    if (!row) return null;
    return evidenceFrom(store, {
      workspaceId: row.get("workspaceId"),
      historyId: row.get("historyId"),
      epoch: row.get("epoch"),
      proof: row.get("proof"),
      installedAt: row.get("installedAt"),
    });
  });
  if (!written) throw new UncertainCut(`Uncertain cut: ${store} could not be detached from its write path.`);
  const readBack = await withSession(connection, false, (session) => readRetirement(session, store));
  if (!readBack || readBack.historyId !== written.historyId || readBack.workspaceId !== written.workspaceId || readBack.proof !== RETIREMENT_PROOF) {
    throw new UncertainCut(`Uncertain cut: retirement of ${store} was not read back from Neo4j.`);
  }
  if (readBack.historyId !== observed.header.historyId || readBack.workspaceId !== observed.header.workspaceId) {
    throw new UncertainCut(`Uncertain cut: retirement of ${store} does not match its snapshot header.`);
  }
  return readBack;
}

/**
 * Activates `newStore` only when the same transaction sees the old fence and both
 * snapshot headers carry that fence's workspace and history. Otherwise nothing is written.
 */
export async function promoteRemote(connection: FenceConnection, oldStore: string, newStore: string): Promise<PromotionEvidence> {
  if (oldStore === newStore) throw new UncertainCut("Uncertain cut: the new remote is the same store as the old one.");
  const promotedAt = new Date().toISOString();
  const evidence = await withSession(connection, true, async (session) => {
    const result = await session.executeWrite((tx) => tx.run(
      `MATCH (f:${WRITE_FENCE} {store: $oldStore, proof: $proof})
       WHERE f.historyId IS NOT NULL AND f.workspaceId IS NOT NULL AND f.epoch IS NOT NULL
       MATCH (oldHead:Rec {store: $oldStore, kind: "snapshot"})
       WHERE oldHead.f_historyId = f.historyId AND oldHead.f_workspaceId = f.workspaceId AND oldHead.f_epoch = f.epoch
       MATCH (marker:Rec {store:$newStore, kind:"snapshot"})
       SET marker.lock = true REMOVE marker.lock
       SET f.lock = true REMOVE f.lock
       WITH oldHead, f
       WHERE (f.successor IS NULL OR f.successor = $newStore)
         AND NOT EXISTS { MATCH (:WriteFence {store:$newStore}) }
         AND NOT EXISTS { MATCH (:WriterLease {store:$newStore}) }
       MATCH (newHead:Rec {store: $newStore, kind: "snapshot"})
       WHERE newHead.f_historyId = f.historyId AND newHead.f_workspaceId = f.workspaceId
         AND newHead.f_epoch = f.epoch AND newHead.f_seq = oldHead.f_seq
         AND NOT EXISTS {
           MATCH (a:Rec {store:$oldStore})
           WHERE NOT EXISTS {
             MATCH (b:Rec {store:$newStore, rk:a.rk})
             WHERE size(keys(a)) = size(keys(b)) AND all(k IN keys(a) WHERE k = 'store' OR a[k] = b[k])
           }
         }
         AND NOT EXISTS {
           MATCH (b:Rec {store:$newStore})
           WHERE NOT EXISTS { MATCH (:Rec {store:$oldStore, rk:b.rk}) }
         }
       SET f.successor = $newStore, newHead.f_epoch = f.epoch + 1
       WITH f, newHead
       CALL () {
         MATCH (c:CommandResult {store:$oldStore})
         MERGE (n:CommandResult {store:$newStore,commandId:c.commandId})
         SET n = c { .*, store: $newStore }
       }
       CALL () {
         MATCH (r:RetiredId {store:$oldStore})
         MERGE (n:RetiredId {store:$newStore,id:r.id})
         SET n.body = r.body
       }
       CALL () {
         MATCH (r:MapSeq {store:$oldStore})
         MERGE (n:MapSeq {store:$newStore,mapId:r.mapId})
         SET n.seq = r.seq
       }
       MERGE (p:${PROMOTION} {store: $newStore})
       SET p.fromStore = $oldStore,
           p.historyId = f.historyId,
           p.workspaceId = f.workspaceId,
           p.epoch = newHead.f_epoch,
           p.tupleRequired = true,
           p.promotedAt = coalesce(p.promotedAt, $promotedAt)
       RETURN p.workspaceId AS workspaceId, p.historyId AS historyId, p.epoch AS epoch`,
      { oldStore, newStore, proof: RETIREMENT_PROOF, promotedAt },
    ));
    const row = result.records[0];
    if (!row) return null;
    const workspaceId = row.get("workspaceId");
    const historyId = row.get("historyId");
    const epoch = toNumber(row.get("epoch"));
    if (typeof workspaceId !== "string" || typeof historyId !== "string" || !Number.isSafeInteger(epoch)) return null;
    return { oldStore, newStore, workspaceId, historyId, epoch };
  });
  if (!evidence) throw new UncertainCut("Uncertain cut: old retirement and matching history were not both visible.");
  const seen = await withSession(connection, false, (session) => readTupleRequired(session, newStore));
  if (!seen) throw new UncertainCut(`Uncertain cut: promotion of ${newStore} was not read back from Neo4j.`);
  return evidence;
}

async function readTupleRequired(session: Session, store: string): Promise<boolean> {
  const result = await session.run(
    `MATCH (p:${PROMOTION} {store: $store, tupleRequired: true}) RETURN p.store AS store LIMIT 1`,
    { store },
  );
  return result.records.length > 0;
}

/** Whether sync requests to this store must present the whole tuple. */
export async function remoteTupleRequired(connection: FenceConnection, store: string): Promise<boolean> {
  return withSession(connection, false, (session) => readTupleRequired(session, store));
}

export interface ActiveRemoteGate {
  tupleRequired: boolean;
  /** Null when the store is retired: the restart takes no write lease. */
  leaseToken: string | null;
}

/**
 * Called when the remote process opens its store. A fence means this restart does not
 * become a writer. Another live lease is an uncertain second writer and throws.
 */
export async function prepareActiveRemote(connection: FenceConnection, store: string, pid: number): Promise<ActiveRemoteGate> {
  const token = randomUUID();
  const at = new Date().toISOString();
  return withSession(connection, true, async (session) => {
    const tupleRequired = await readTupleRequired(session, store);
    const fence = await session.run(`MATCH (f:${WRITE_FENCE} {store: $store}) RETURN f.store AS store LIMIT 1`, { store });
    if (fence.records.length > 0) return { tupleRequired, leaseToken: null };
    const existing = await session.run(`MATCH (w:${LEASE} {store: $store}) RETURN w.pid AS pid LIMIT 1`, { store });
    const pidText = existing.records[0]?.get("pid");
    const previous = typeof pidText === "string" && /^\d+$/.test(pidText) ? Number(pidText) : null;
    if (previous !== null && previous !== pid && pidAlive(previous)) {
      throw new UncertainCut(`Uncertain cut: process ${previous} still holds the write lease of ${store}.`);
    }
    const deadPid = previous === null || previous === pid ? null : String(previous);
    const written = await session.executeWrite((tx) => tx.run(
      `MATCH (m:Rec {store:$store}) USING INDEX SEEK m:Rec(store, rk)
       WHERE m.rk STARTS WITH 'snapshot|'
       SET m.lock = true REMOVE m.lock
       WITH m OPTIONAL MATCH (f:${WRITE_FENCE} {store: $store})
       WITH f
       WHERE f IS NULL
       OPTIONAL MATCH (w:${LEASE} {store: $store})
       WITH w
       WHERE w IS NULL OR w.pid = $pid OR w.pid = $deadPid
       MERGE (lease:${LEASE} {store: $store})
       SET lease.pid = $pid, lease.token = $token, lease.at = $at
       WITH lease OPTIONAL MATCH (p:RemotePromotion {store:$store})
       RETURN lease.token AS token, p.tupleRequired AS promoted`,
      { store, pid: String(pid), deadPid, token, at },
    ));
    if (written.records.length === 0) {
      const retired = await session.run(`MATCH (f:${WRITE_FENCE} {store: $store}) RETURN f.store AS store LIMIT 1`, { store });
      if (retired.records.length > 0) return { tupleRequired, leaseToken: null };
      throw new UncertainCut(`Uncertain cut: the write lease of ${store} changed while this process opened it.`);
    }
    return { tupleRequired: written.records[0].get("promoted") === true, leaseToken: token };
  });
}

export async function releaseActiveRemote(connection: FenceConnection, store: string, token: string): Promise<void> {
  await withSession(connection, true, async (session) => {
    await session.run(`MATCH (w:${LEASE} {store: $store, token: $token}) DELETE w`, { store, token });
  });
}

/**
 * A promoted remote rejects a sync request that omits workspaceId, historyId or epoch.
 * Before promotion, a missing tuple is still the compatible path (`ok`).
 * Present fields are not compared here; the existing identity check does that.
 */
export function requireSyncTuple(
  tupleRequired: boolean,
  provided: SyncTupleInput,
): { ok: true } | { ok: false; code: "TUPLE_REQUIRED" } {
  if (!tupleRequired) return { ok: true };
  const epoch = provided.epoch;
  const epochOk = typeof epoch === "number" && Number.isSafeInteger(epoch) && epoch >= 1;
  if (typeof provided.workspaceId !== "string" || provided.workspaceId === ""
    || typeof provided.historyId !== "string" || provided.historyId === ""
    || !epochOk) {
    return { ok: false, code: "TUPLE_REQUIRED" };
  }
  return { ok: true };
}
