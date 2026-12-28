import { browserUrlPath } from "../shared/m3e_url";
// Text for the selected-node attribution facts. The viewer route already omits raw ids;
// this refuses to paint one if a payload still carries it.

export interface AttributionFactView {
  displayName: string;
  committedAt: string;
}

const COMMIT_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
export const RAW_ID = /^(?:acct_|n_|s_|c_|a_|v_|map_|cmd-|sess_|session)|\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i;

export const ATTRIBUTION_UNAVAILABLE = "Unavailable";

export function attributionUrl(mapId: string, nodeId: string): string {
  return browserUrlPath(`/api/maps/${encodeURIComponent(mapId)}/nodes/${encodeURIComponent(nodeId)}/attribution`);
}

export function attributionLine(fact: AttributionFactView | null, hidden: readonly string[] = []): string {
  if (fact === null) return ATTRIBUTION_UNAVAILABLE;
  const name = fact.displayName.trim();
  if (name === "" || hidden.includes(name) || RAW_ID.test(name) || !COMMIT_TIME.test(fact.committedAt)) {
    return ATTRIBUTION_UNAVAILABLE;
  }
  const date = new Date(fact.committedAt);
  if (Number.isNaN(date.getTime())) return ATTRIBUTION_UNAVAILABLE;
  const time = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
  return `${name} · ${time}`;
}

/** Keeps only the two display fields. Extra payload fields are dropped. */
export function attributionFact(value: unknown): AttributionFactView | null {
  if (value === null || typeof value !== "object") return null;
  const record = value as { displayName?: unknown; committedAt?: unknown };
  if (typeof record.displayName !== "string" || typeof record.committedAt !== "string") return null;
  return { displayName: record.displayName, committedAt: record.committedAt };
}
