import neo4j, { type Session } from "neo4j-driver";
import { storeLabel } from "./encoding";

type Scalar = string | number | boolean | null;
export interface CypherRead { columns: string[]; rows: Scalar[][]; truncated: boolean }

const MAX_ROWS = 1000;
const MAX_BYTES = 200_000;
const TIMEOUT_MS = 7000;
const PUBLIC_FIELDS = new Set(["id", "f_text", "f_mapId", "f_nodeType"]);
const identifier = /^[A-Za-z_]\w*$/;

function reject(code: string, message: string): never {
  throw Object.assign(new Error(message), { code });
}

function unsupported(): never {
  return reject("UNSUPPORTED_CYPHER", "Use a documented node MATCH or a bounded parent-edge path with supported fields.");
}

function property(expression: string, aliases: Map<string, string>) {
  const parts = expression.match(/^([A-Za-z_]\w*)\.([A-Za-z_]\w*)$/);
  if (!parts || !PUBLIC_FIELDS.has(parts[2]!)) unsupported();
  const source = aliases.get(parts[1]!);
  if (!source) unsupported();
  return `${source}.${parts[2]}`;
}

function filters(source: string | undefined, aliases: Map<string, string>, userParams: Record<string, unknown>) {
  const params: Record<string, Scalar | ReturnType<typeof neo4j.int>> = Object.create(null);
  const where: string[] = [];
  for (const condition of source?.split(/\s+AND\s+/i) ?? []) {
    const match = condition.match(/^([A-Za-z_]\w*\.[A-Za-z_]\w*)\s*(=|CONTAINS|STARTS WITH)\s*\$([A-Za-z_]\w*)$/i);
    if (!match) unsupported();
    const [, expr, operator, key] = match;
    const value = Object.prototype.hasOwnProperty.call(userParams, key) ? userParams[key!] : undefined;
    if (value !== null && typeof value !== "string" && typeof value !== "boolean" && (typeof value !== "number" || !Number.isFinite(value))) {
      reject("INVALID_ARGUMENT", "Every query parameter must be a supplied string, number, boolean or null.");
    }
    const binding = `p${where.length}`;
    params[binding] = typeof value === "number" && Number.isSafeInteger(value) ? neo4j.int(value) : value;
    where.push(`${property(expr!, aliases)} ${operator!.toUpperCase()} $${binding}`);
  }
  return { params, where };
}

// Only the accepted syntax below is compiled. Fragments passed to Neo4j come
// from enumerated names, range integers and bound parameters.
function compile(query: string, userParams: Record<string, unknown>, store: string) {
  if (Object.keys(userParams).some((key) => !identifier.test(key) || key === "store" || key.toLowerCase().startsWith("m3e_"))) {
    reject("INVALID_ARGUMENT", "Use ordinary parameter names. Store parameters are reserved.");
  }
  const { parse } = require("@neo4j-cypher/language-support") as { parse(query: string): unknown[] };
  const input = query.trim().replace(/\s+/g, " ");
  try {
    if (parse(input).length !== 1) unsupported();
  } catch {
    unsupported();
  }
  const statement = input.match(/^MATCH (.+?)(?: WHERE (.+?))? RETURN (.+?)(?: ORDER BY ([A-Za-z_]\w*)(?: (ASC|DESC))?)?(?: LIMIT (\d{1,7}))?$/i);
  if (!statement) unsupported();
  const [, pattern, where, projection, orderBy, orderDirection, limit] = statement;
  const single = pattern!.match(/^\(\s*([A-Za-z_]\w*)\s*:\s*M3eNode\s*\)$/i);
  const path = pattern!.match(/^([A-Za-z_]\w*)\s*=\s*\(\s*([A-Za-z_]\w*)\s*:\s*M3eNode\s*\)\s*-\[\s*:SOURCE\s*\|\s*TARGET\s*\*\s*(\d{1,3})\.\.(\d{1,3})\s*\]->\s*\(\s*([A-Za-z_]\w*)\s*:\s*M3eNode\s*\)$/i);
  const tag = storeLabel(store);
  const node = (name: string) => `(${name}:M3eNode:${tag} {store:$m3e_store})`;
  const aliases = new Map<string, string>();
  let match: string;
  if (single) {
    aliases.set(single[1]!, "subject");
    match = node("subject");
  } else if (path) {
    const [, name, from, rawLower, rawUpper, to] = path;
    const lower = Number(rawLower) / 2;
    const upper = Number(rawUpper) / 2;
    if (new Set([name, from, to]).size !== 3 || !Number.isInteger(lower) || !Number.isInteger(upper) || lower > upper || upper > 100 || upper === 0) unsupported();
    aliases.set(from!, "origin");
    aliases.set(to!, "destination");
    const edge = `(:Connection:${tag} {store:$m3e_store, f_type:'edge'})`;
    match = `p = ${node("origin")} (${node("leftNode")}-[:SOURCE]->${edge}-[:TARGET]->${node("rightNode")}){${lower},${upper}} ${node("destination")}`;
  } else unsupported();

  const columns: string[] = [];
  const expressions = projection!.split(/\s*,\s*/).map((item) => {
    const parts = item.match(/^(.+?)(?: AS ([A-Za-z_]\w*))?$/i);
    const expr = parts?.[1]?.trim();
    if (!expr) unsupported();
    const hops = path && expr.replace(/\s/g, "") === `length(${path[1]})/2`;
    const column = parts?.[2] ?? (hops ? "depth" : expr.split(".")[1]);
    if (!column || !identifier.test(column) || columns.includes(column)) unsupported();
    columns.push(column);
    return `${hops ? "length(p) / 2" : property(expr, aliases)} AS \`${column}\``;
  });
  if (columns.length > 8 || (orderBy && !columns.includes(orderBy))) unsupported();
  const conditions = filters(where, aliases, userParams);
  // A path must have a selective origin, or a small request can explore the
  // complete workspace before the response row limit applies.
  if (path && !conditions.where.some((condition) => condition.startsWith("origin.id = "))) unsupported();

  const userLimit = limit === undefined ? Infinity : Number(limit);
  const probeRows = Math.min(userLimit, MAX_ROWS + 1);
  const order = orderBy ? ` ORDER BY \`${orderBy}\` ${orderDirection?.toUpperCase() ?? "ASC"}` : "";
  return {
    columns,
    statement: `MATCH ${match}${conditions.where.length ? ` WHERE ${conditions.where.join(" AND ")}` : ""} RETURN ${expressions.join(", ")}${order} LIMIT $m3e_limit`,
    params: { ...conditions.params, m3e_store: store, m3e_limit: neo4j.int(probeRows) },
  };
}

function scalar(value: unknown): Scalar {
  if (neo4j.isInt(value)) return value.inSafeRange() ? value.toNumber() : value.toString();
  if (value === null || typeof value === "string" || typeof value === "boolean" || typeof value === "number") return value;
  return reject("CYPHER_FAILED", "The query returned an unsupported value.");
}

export async function runMcpCypher(session: Session, store: string, query: string, params: Record<string, unknown>): Promise<CypherRead> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const compiled = compile(query, params, store);
    const read = async () => {
      const rows: Scalar[][] = [];
      let bytes = Buffer.byteLength(JSON.stringify(compiled.columns)) + 32;
      for await (const record of session.run(compiled.statement, compiled.params, { timeout: TIMEOUT_MS })) {
        const row = compiled.columns.map((column) => scalar(record.get(column)));
        bytes += Buffer.byteLength(JSON.stringify(row)) + 1;
        if (rows.length >= MAX_ROWS || bytes > MAX_BYTES) return { columns: compiled.columns, rows, truncated: true };
        rows.push(row);
      }
      return { columns: compiled.columns, rows, truncated: false };
    };
    return await Promise.race([
      read(),
      new Promise<never>((_, rejectTimeout) => {
        timer = setTimeout(() => rejectTimeout(Object.assign(new Error("Query timeout"), { code: "CYPHER_TIMEOUT" })), TIMEOUT_MS + 1000);
        timer.unref();
      }),
    ]);
  } catch (error) {
    const code = (error as { code?: string }).code ?? "";
    if (/ServiceUnavailable|SessionExpired|ConnectionAcquisitionTimeout/.test(code)) reject("DATABASE_UNAVAILABLE", "The Neo4j workspace is unavailable.");
    if (/TransactionTimedOut|Transaction.TransactionTimedOut|Transaction.Terminated/.test(code)) reject("CYPHER_TIMEOUT", "The Cypher query exceeded its time limit.");
    throw error;
  } finally {
    if (timer) clearTimeout(timer);
    void session.close().catch(() => undefined);
  }
}
