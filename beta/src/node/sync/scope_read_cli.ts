/** Read-only projection. No editor outbox, no mutation of a map or confirmed store. */
import type { SyncIdentity } from "../record_store/sync_types";
import { sameSyncIdentity } from "../record_store/sync_types";
import { verifyEnvelope } from "./cohort";
import { request } from "./remote_request";

interface Range { map: string; root: string }
interface Projection extends SyncIdentity {
  throughSeq: number;
  parts: Array<Range & { nodes: Array<{ id: string; text: string; children: string[] }> }>;
}
const key = (r: Range) => JSON.stringify([r.map, r.root]);

export function validateScopes(view: Projection, expected: SyncIdentity, ranges: Range[], after: number): void {
  verifyEnvelope(view);
  if (!sameSyncIdentity(expected, view) || !Number.isSafeInteger(after) || after < 0 ||
      !Number.isSafeInteger(view.throughSeq) || view.throughSeq < after) throw new Error("Wrong history or regressed projection");
  const needed = new Set(ranges.map(key));
  if (!needed.size || needed.size !== ranges.length) throw new Error("Missing or ambiguous scope request");
  for (const part of view.parts) {
    if (!needed.delete(key(part))) throw new Error("Unexpected or repeated scope");
    const nodes = new Map(part.nodes.map(n => [n.id, n]));
    if (nodes.size !== part.nodes.length) throw new Error("Duplicate node");
    const stack = [part.root];
    while (stack.length) {
      const id = stack.pop()!;
      const node = nodes.get(id);
      if (!node || !Array.isArray(node.children)) throw new Error("Incomplete scope");
      nodes.delete(id);
      stack.push(...node.children);
    }
    if (nodes.size) throw new Error("Node outside root");
  }
  if (needed.size) throw new Error("Missing scope");
}

async function main() {
  const { M3E_SYNC_REMOTE: remote, M3E_SYNC_DEVICE_TOKEN: token, M3E_SYNC_EXPECTED: identity } = process.env;
  if (!remote || !token || !identity || !process.argv[2]) throw new Error("Expected registered remote, history, and a JSON array of {map,root}");
  const view = await request<Projection>(new URL("/api/sync/scopes", remote));
  validateScopes(view, JSON.parse(identity), JSON.parse(process.argv[2]), Number(process.argv[3] ?? 0));
  process.stdout.write(JSON.stringify(view) + "\n");
}

if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1; });
