// Who last edited a selected node, and who created it when the journal still says so.
//
// Database_Spec 3.2 and 3.7: a node stores no author and no time. The record's `rev` is the seq of
// the commit that last changed it. That commit row (retained after the journal line is reduced)
// holds `issuer` and `committedAt`. The account row holds the display name. Nothing here is stored
// back onto the node.
//
// Reads stay on the selected node: its node and details rows (shownRecords, which also resolves an
// id alias), plus one hop to the entity an alias points at. Creation is reported only when those
// rows' own commits are still a contiguous suffix of the journal, so the read is those lines and
// not the history of the map. Any other history leaves creation unavailable.

import type { JournalLine, RecordWorkspaceStore } from "./record_store/store";
import { MIGRATION_ACCOUNT_ID } from "../shared/record_model/to_snapshot";
import type { NodeRecord } from "../shared/record_model/types";

export interface AttributionFact {
  displayName: string;
  committedAt: string;
}

export interface NodeAttribution {
  lastEdit: AttributionFact | null;
  created: AttributionFact | null;
}

const COMMIT_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const RAW_ID = /^(?:acct_|n_|s_|c_|a_|v_|map_|cmd-|sess_|session)|\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i;

type Store = Pick<RecordWorkspaceStore, "shownRecords" | "record" | "seq" | "readJournalAfter">;

interface Shown {
  rk: string;
  rev: number;
}

function canonicalName(store: Store, issuer: string): string | null {
  if (issuer === "" || issuer === MIGRATION_ACCOUNT_ID) return null;
  const account = store.record(`account|${issuer}`);
  if (account?.kind !== "account") return null;
  const name = account.displayName.trim();
  if (name === "" || name === issuer || RAW_ID.test(name)) return null;
  return name;
}

function factAt(store: Store, seq: number): AttributionFact | null {
  if (!Number.isSafeInteger(seq) || seq < 0) return null;
  const commit = store.record(`commit|${seq}`);
  if (commit?.kind !== "commit" || !COMMIT_TIME.test(commit.committedAt)) return null;
  const displayName = canonicalName(store, commit.issuer);
  if (displayName === null) return null;
  return { displayName, committedAt: commit.committedAt };
}

/** Node and details rows for the selection, and for the entity an alias points at. One hop. */
function authoritative(store: Store, mapId: string, nodeId: string): Shown[] {
  const rows = store.shownRecords(mapId, { nodes: [nodeId] })
    .filter((row) => row.rk.startsWith("node|") || row.rk.startsWith("details|"));
  const nodeRow = rows.find((row) => row.rk.startsWith("node|"));
  const node = nodeRow === undefined ? undefined : store.record(nodeRow.rk);
  const target = node?.kind === "node" ? (node as NodeRecord).alias?.target : undefined;
  if (typeof target !== "string" || target === "") return rows;
  const seen = new Set(rows.map((row) => row.rk));
  for (const row of store.shownRecords(mapId, { nodes: [target] })) {
    if (!seen.has(row.rk) && (row.rk.startsWith("node|") || row.rk.startsWith("details|"))) rows.push(row);
  }
  return rows;
}

function lastEditOf(store: Store, rows: readonly Shown[]): AttributionFact | null {
  let seq = -1;
  for (const row of rows) if (row.rev > seq) seq = row.rev;
  return seq < 0 ? null : factAt(store, seq);
}

/**
 * The creating commit, when the journal lines of this node's own revs are exactly the current
 * suffix. A later unrelated commit makes that read larger than the node, so creation is left
 * unavailable even if the old line is still stored.
 */
async function createdOf(store: Store, rows: readonly Shown[]): Promise<AttributionFact | null> {
  const revs = [...new Set(rows.map((row) => row.rev).filter((rev) => Number.isInteger(rev) && rev > 0))].sort((a, b) => a - b);
  if (revs.length === 0) return null;
  const tip = store.seq();
  const min = revs[0]!;
  const max = revs[revs.length - 1]!;
  if (max !== tip || tip - min + 1 !== revs.length) return null;
  for (let i = 0; i < revs.length; i += 1) if (revs[i] !== min + i) return null;
  let lines: JournalLine[] | null;
  try {
    lines = await store.readJournalAfter(min - 1);
  } catch {
    return null;
  }
  if (lines === null || lines.length !== revs.length) return null;
  const wanted = new Set(rows.map((row) => row.rk));
  for (const line of lines) {
    const created = (line.touched ?? []).some((item) => wanted.has(item.rk) && item.ev.includes("m3e:create"));
    if (created) return factAt(store, line.seq);
  }
  return null;
}

export async function nodeAttribution(store: Store, mapId: string, nodeId: string): Promise<NodeAttribution> {
  if (mapId === "" || nodeId === "") return { lastEdit: null, created: null };
  const rows = authoritative(store, mapId, nodeId);
  const lastEdit = lastEditOf(store, rows);
  const created = await createdOf(store, rows);
  return { lastEdit, created };
}
