import { awaitDurableCommit } from "./map_commit";
import { activeRecordStore, localModeStore } from "./record_store/active";
import { MIN_SEQ_TIMEOUT_CODE, waitForAppliedSeq } from "./sync/min_seq";

function refuse(code: string, message: string) {
  return { ok: false, error: { code, message } };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export async function readMcpCypher(input: unknown) {
  if (!isObject(input) || Object.keys(input).some((key) => !["query", "params", "minSeq", "format"].includes(key))) {
    return refuse("INVALID_ARGUMENT", "Only query, params, minSeq and format are supported.");
  }
  const { query, params = {}, minSeq = 0, format = "MF-T" } = input;
  if (typeof query !== "string" || !query.trim() || query.length > 8192 || !isObject(params) ||
    typeof minSeq !== "number" || !Number.isSafeInteger(minSeq) || minSeq < 0 || (format !== "MF-T" && format !== "json")) {
    return refuse("INVALID_ARGUMENT", "Provide a Cypher query, a parameter object, a non-negative minSeq and MF-T or json format.");
  }

  const store = activeRecordStore();
  if (!store) return refuse("DATABASE_UNAVAILABLE", "Cypher requires an active Neo4j workspace.");
  const local = localModeStore();
  const storeVersion = local?.storeDir();
  const isActive = () => activeRecordStore() === store && localModeStore()?.storeDir() === storeVersion;
  if (minSeq > 0) {
    const applied = await waitForAppliedSeq(store, minSeq);
    if (!isActive()) return refuse("STALE_READ", "The active Neo4j store changed. Retry the read.");
    if (!applied.ok) return refuse(MIN_SEQ_TIMEOUT_CODE, "Applied sequence has not reached minSeq.");
  }
  if (!isActive()) return refuse("STALE_READ", "The active Neo4j store changed. Retry the read.");

  const seq = store.seq();
  try {
    const ready = await awaitDurableCommit(store);
    if (!ready.ok) return refuse(ready.code, "The Neo4j workspace is unavailable.");
    if (!isActive() || store.seq() !== seq) return refuse("STALE_READ", "The Neo4j workspace changed. Retry the read.");
    const result = await store.readCypher(query, params);
    if (!isActive() || store.seq() !== seq) return refuse("STALE_READ", "The Neo4j workspace changed. Retry the read.");
    const generation = storeVersion === undefined ? undefined : Number(storeVersion.slice(storeVersion.lastIndexOf("#") + 1));
    return { ok: true, format, seq, ...(generation === undefined ? {} : { store_generation: generation }), ...result };
  } catch (error) {
    if (!isActive()) return refuse("STALE_READ", "The active Neo4j store changed. Retry the read.");
    const code = (error as { code?: unknown } | null)?.code;
    if (code === "INVALID_ARGUMENT" || code === "UNSUPPORTED_CYPHER") return refuse(code, (error as Error).message);
    if (code === "CYPHER_TIMEOUT") return refuse(code, "The Cypher query exceeded its time limit.");
    if (code === "DATABASE_UNAVAILABLE") return refuse(code, "The Neo4j workspace is unavailable.");
    return refuse("CYPHER_FAILED", "The Neo4j query could not be completed.");
  }
}
