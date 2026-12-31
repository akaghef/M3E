// Durable loss of write authority for one Neo4j store (OE1).
//
// The fence is a node, not a field of a journal line. `rejectIfWriteFenced` runs inside the
// caller's write transaction, so a commit that finds the fence rolls back with it. Process
// memory is irrelevant: a restart reads the same node. Journal lines are not rewritten.

import type { Session } from "neo4j-driver";

/** One node per store. `Neo4jDurability.drop` does not delete it, so recreating the records cannot write. */
export const WRITE_FENCE = "WriteFence";

/**
 * Set only when the writer was stopped and this node is what later commit transactions read.
 * A weaker proof does not activate the next remote.
 */
export const RETIREMENT_PROOF = "stopped-process+restart-path";

/** Names whose fence blocks this write. A base store (`name#base:…`) follows the store it belongs to. */
export function storeNamesForFence(store: string): string[] {
  const at = store.indexOf("#base:");
  if (at <= 0) return [store];
  return [store.slice(0, at), store];
}

type Runner = { run: Session["run"] };

/**
 * Throws `WRITE_FENCED` when any fence node for `store` exists. Call this before other writes
 * in the same transaction. Any fence node blocks, including one whose proof is not yet OE1:
 * an uncertain retirement still must not commit.
 */
export async function rejectIfWriteFenced(tx: Runner, store: string): Promise<void> {
  // The header key is snapshot|<workspaceId>. Seek its prefix in (store, rk)
  // because the workspace id is not necessarily the store name.
  for (const name of storeNamesForFence(store)) {
    const found = await tx.run(
      `OPTIONAL MATCH (m:Rec {store:$store}) USING INDEX SEEK m:Rec(store, rk)
       WHERE m.rk STARTS WITH 'snapshot|'
       FOREACH (_ IN CASE WHEN m IS NULL THEN [] ELSE [1] END | SET m.lock=true REMOVE m.lock)
       WITH m MATCH (f:${WRITE_FENCE} {store: $store}) RETURN f.proof AS proof LIMIT 1`,
      { store: name },
    );
    if (found.records.length > 0) {
      throw Object.assign(
        new Error(`Write fence: store ${name} is retired and cannot commit.`),
        { code: "WRITE_FENCED" },
      );
    }
  }
}
