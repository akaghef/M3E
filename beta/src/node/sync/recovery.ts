// Offline recovery report (UC3). The point is the longest sequence every required
// scope and the admin chain cover with no hole from 0. A trusted head completes
// the report only when that point is exactly the head. The highest sequence seen,
// including a clone's snapshot sequence, is reported and is not the point.

export interface RecoveryCommand {
  id: string;
  /** Omitted and "unknown" are not evidence the Command never ran. */
  result?: "retained" | "unknown";
}

export interface RecoveryCopy {
  source: string;
  scopes: Record<string, number[]>;
  admin: number[];
  commands?: RecoveryCommand[];
  /** Sequence on a clone header. Not coverage of any scope. */
  snapshotSeq?: number;
}

export interface RecoveryInput {
  requiredScopes: string[];
  trustedHead?: number | null;
  copies: RecoveryCopy[];
}

export interface RecoveryGap {
  scope: string;
  prefix: number | null;
  /** Next sequence the verified prefix does not cover, when one is known. */
  absent: number | null;
}

export interface RecoveryReport {
  requiredScopes: string[];
  prefixByScope: Record<string, number | null>;
  adminPrefix: number | null;
  /** Longest sequence covered by every required scope and the admin chain. */
  point: number | null;
  /** Set only when `point` is the trusted head. */
  complete: number | null;
  trustedHead: number | null;
  /** Highest clone header sequence. Not a recovery point. */
  observedMax: number | null;
  /** Highest sequence listed on a required scope or the admin chain. Not a recovery point. */
  rawMax: number | null;
  gaps: RecoveryGap[];
  adminAbsent: number | null;
  uncertainCommands: string[];
  retainedCommands: string[];
}

function seqs(values: readonly number[], label: string): number[] {
  const out: number[] = [];
  for (const value of values) {
    if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
      throw new Error(`${label} has a sequence that is not a non-negative integer.`);
    }
    out.push(value);
  }
  return out;
}

/** Highest n such that 0..n are all present. A tip with a missing predecessor is not a prefix. */
export function contiguousPrefix(have: ReadonlySet<number>): number | null {
  if (!have.has(0)) return null;
  let end = 0;
  while (have.has(end + 1)) end += 1;
  return end;
}

function absentAfter(have: ReadonlySet<number>, prefix: number | null, trustedHead: number | null): number | null {
  if (prefix === null) return 0;
  const hole = [...have].some((seq) => seq > prefix);
  if (hole) return prefix + 1;
  if (trustedHead !== null && prefix < trustedHead) return prefix + 1;
  return null;
}

function unionSeqs(copies: readonly RecoveryCopy[], scope: string): Set<number> {
  const have = new Set<number>();
  for (const copy of copies) {
    for (const seq of seqs(copy.scopes[scope] ?? [], `${copy.source} ${scope}`)) have.add(seq);
  }
  return have;
}

/**
 * Assesses copies the operator already holds. Does not contact a remote and does not
 * mint a Command id. Absence of a result is not treated as "never ran".
 */
export function assessRecovery(input: RecoveryInput): RecoveryReport {
  if (!Array.isArray(input.requiredScopes) || input.requiredScopes.length === 0) {
    throw new Error("Recovery needs at least one required scope.");
  }
  if (new Set(input.requiredScopes).size !== input.requiredScopes.length) {
    throw new Error("A required scope is listed twice.");
  }
  for (const scope of input.requiredScopes) {
    if (typeof scope !== "string" || scope === "") throw new Error("A required scope has no name.");
  }
  const trustedHead = input.trustedHead ?? null;
  if (trustedHead !== null && (typeof trustedHead !== "number" || !Number.isSafeInteger(trustedHead) || trustedHead < 0)) {
    throw new Error("The trusted head must be a non-negative integer or absent.");
  }
  if (!Array.isArray(input.copies)) throw new Error("Recovery needs a list of copies.");

  const prefixByScope: Record<string, number | null> = {};
  const gaps: RecoveryGap[] = [];
  let rawMax: number | null = null;
  const consider = (seq: number): void => {
    rawMax = rawMax === null || seq > rawMax ? seq : rawMax;
  };
  const scopeSets = new Map<string, Set<number>>();
  for (const scope of input.requiredScopes) {
    const have = unionSeqs(input.copies, scope);
    scopeSets.set(scope, have);
    for (const seq of have) consider(seq);
    const prefix = contiguousPrefix(have);
    prefixByScope[scope] = prefix;
    const absent = absentAfter(have, prefix, trustedHead);
    if (absent !== null) gaps.push({ scope, prefix, absent });
  }
  const admin = new Set<number>();
  for (const copy of input.copies) {
    if (!copy || typeof copy.source !== "string" || copy.source === "") throw new Error("A copy has no source name.");
    for (const seq of seqs(copy.admin ?? [], `${copy.source} admin`)) {
      admin.add(seq);
      consider(seq);
    }
    if (copy.snapshotSeq !== undefined) {
      if (typeof copy.snapshotSeq !== "number" || !Number.isSafeInteger(copy.snapshotSeq) || copy.snapshotSeq < 0) {
        throw new Error(`${copy.source} has an invalid snapshot sequence.`);
      }
    }
  }
  const adminPrefix = contiguousPrefix(admin);
  const adminAbsent = absentAfter(admin, adminPrefix, trustedHead);
  const prefixes = [...input.requiredScopes.map((scope) => prefixByScope[scope]), adminPrefix];
  const point = prefixes.some((prefix) => prefix === null) ? null : Math.min(...prefixes.map((prefix) => prefix as number));
  const complete = trustedHead !== null && point === trustedHead ? point : null;

  const retained = new Set<string>();
  const unknown = new Set<string>();
  for (const copy of input.copies) {
    for (const command of copy.commands ?? []) {
      if (!command || typeof command.id !== "string" || command.id === "") throw new Error(`${copy.source} names a Command without an id.`);
      if (command.result !== undefined && command.result !== "retained" && command.result !== "unknown") {
        throw new Error(`${copy.source} has an unknown Command result for ${command.id}.`);
      }
      if (command.result === "retained") retained.add(command.id);
      else unknown.add(command.id);
    }
  }
  for (const id of retained) unknown.delete(id);

  let observedMax: number | null = null;
  for (const copy of input.copies) {
    if (copy.snapshotSeq === undefined) continue;
    observedMax = observedMax === null || copy.snapshotSeq > observedMax ? copy.snapshotSeq : observedMax;
  }

  return {
    requiredScopes: [...input.requiredScopes],
    prefixByScope,
    adminPrefix,
    point,
    complete,
    trustedHead,
    observedMax,
    rawMax,
    gaps,
    adminAbsent,
    uncertainCommands: [...unknown].sort(),
    retainedCommands: [...retained].sort(),
  };
}
