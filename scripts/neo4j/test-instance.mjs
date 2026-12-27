#!/usr/bin/env node
// The disposable test Neo4j: its mark, the run leases of test processes, and cleanup.
//
// The test instance (scripts/neo4j/install.sh, instances/test: bolt 127.0.0.1:7688, auth off) holds
// only data that tests make. Port numbers alone do not prove which server answers, so the instance
// carries a mark, and nothing here or in the tests writes to a server without it.
//
//   node scripts/neo4j/test-instance.mjs status
//   node scripts/neo4j/test-instance.mjs mark            once per test instance
//   node scripts/neo4j/test-instance.mjs clean [--force] deletes everything but the mark
//
// The server is M3E_TEST_NEO4J_BOLT (default bolt://127.0.0.1:7688). Exit 0: done. 1: failed.
// 2: refused (no mark, a run is active, or the server does not look disposable).

import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(here, "..", "..", "beta", "package.json"));
const neo4j = require("neo4j-driver");

export const MARK_LABEL = "M3EDisposableTestInstance";
export const RUN_LABEL = "M3ETestRun";
/** A run whose lease was renewed within this time counts as active. */
export const RUN_FRESH_MS = 10 * 60 * 1000;
export const RUN_RENEW_MS = 60 * 1000;
const DEFAULT_URI = "bolt://127.0.0.1:7688";

export class Refusal extends Error {}

export function testUri(env = process.env) {
  return (env.M3E_TEST_NEO4J_BOLT || DEFAULT_URI).trim();
}

/** Refuses a URI that names the port of the instance with real data, before any connection. */
export function checkUri(uri) {
  const match = /^(?:bolt|neo4j)(?:\+s|\+ssc)?:\/\/[^:/]+:(\d+)/.exec(uri);
  if (!match) throw new Refusal(`Not a bolt://host:port address: ${uri}`);
  if (match[1] === "7687") throw new Refusal(`${uri} is port 7687, the Neo4j that holds real data.`);
}

/** Always without credentials: the instance with real data requires them and so refuses this driver. */
function driver(uri) {
  checkUri(uri);
  return neo4j.driver(uri, undefined, { connectionTimeout: 3000, connectionAcquisitionTimeout: 5000, maxTransactionRetryTime: 5000 });
}

async function withSession(uri, mode, work) {
  const d = driver(uri);
  try {
    const session = d.session({ defaultAccessMode: mode === "write" ? neo4j.session.WRITE : neo4j.session.READ });
    try {
      return await work(session);
    } finally {
      await session.close();
    }
  } finally {
    await d.close();
  }
}

const number = (value) => (neo4j.isInt(value) ? value.toNumber() : Number(value));

export async function status(uri = testUri()) {
  return withSession(uri, "read", async (session) => {
    const one = async (query, params = {}) => (await session.run(query, params)).records[0];
    const mark = await one(`MATCH (m:${MARK_LABEL}) RETURN m.markedAt AS markedAt LIMIT 1`);
    const nodes = number((await one(`MATCH (n) WHERE NOT n:${MARK_LABEL} AND NOT n:${RUN_LABEL} RETURN count(n) AS n`)).get("n"));
    const now = Date.now();
    const runs = (await session.run(`MATCH (r:${RUN_LABEL}) RETURN r.id AS id, r.renewedAt AS renewedAt`)).records
      .map((record) => ({ id: record.get("id"), renewedAt: number(record.get("renewedAt")) }));
    return {
      uri,
      marked: Boolean(mark),
      markedAt: mark ? mark.get("markedAt") : null,
      nodes,
      activeRuns: runs.filter((run) => now - run.renewedAt < RUN_FRESH_MS).length,
      staleRuns: runs.filter((run) => now - run.renewedAt >= RUN_FRESH_MS).length,
    };
  });
}

/**
 * Marks the server at `uri` as the disposable test instance. Refused for port 7687, and refused when
 * the server does not accept a connection without credentials (the instance with real data does not).
 */
export async function mark(uri = testUri()) {
  return withSession(uri, "write", async (session) => {
    await session.run(`MERGE (m:${MARK_LABEL}) ON CREATE SET m.markedAt = $at`, { at: new Date().toISOString() });
    return status(uri);
  });
}

/** Throws a Refusal unless the server carries the mark. Tests call this before they write. */
export async function requireMark(uri = testUri()) {
  const found = await withSession(uri, "read", async (session) =>
    (await session.run(`MATCH (m:${MARK_LABEL}) RETURN count(m) AS n`)).records[0].get("n"));
  if (number(found) === 0) {
    throw new Refusal(`${uri} is not marked as the disposable test Neo4j. If it is the test instance, run: node scripts/neo4j/test-instance.mjs mark`);
  }
}

/**
 * Starts a run lease for this process and renews it until `end()`. Cleanup leaves the instance
 * alone while any lease is fresh. The timer does not keep the process alive.
 */
export async function beginRun(uri = testUri(), label = "") {
  await requireMark(uri);
  const id = randomUUID();
  const write = (query) => withSession(uri, "write", (session) => session.run(query, { id, at: Date.now(), label }));
  await write(`CREATE (r:${RUN_LABEL} {id: $id, label: $label, startedAt: $at, renewedAt: $at})`);
  const timer = setInterval(() => {
    write(`MATCH (r:${RUN_LABEL} {id: $id}) SET r.renewedAt = $at`).catch(() => undefined);
  }, RUN_RENEW_MS);
  timer.unref?.();
  return {
    id,
    async end() {
      clearInterval(timer);
      await write(`MATCH (r:${RUN_LABEL} {id: $id}) DELETE r`).catch(() => undefined);
    },
  };
}

/**
 * Deletes every node but the mark, in batches. Refused without the mark, and refused while another
 * run is active unless `force`. Stale leases are deleted with the data; `keepRun` keeps the caller's own.
 */
export async function clean(uri = testUri(), { force = false, keepRun = null } = {}) {
  await requireMark(uri);
  const before = await status(uri);
  const ownActive = keepRun ? 1 : 0;
  if (!force && before.activeRuns > ownActive) {
    throw new Refusal(`${before.activeRuns - ownActive} test run(s) are using ${uri}. Wait for them, or use --force.`);
  }
  let deleted = 0;
  await withSession(uri, "write", async (session) => {
    for (;;) {
      const result = await session.executeWrite((tx) => tx.run(
        `MATCH (n) WHERE NOT n:${MARK_LABEL} AND NOT (n:${RUN_LABEL} AND n.id = $keep)
         WITH n LIMIT 10000 DETACH DELETE n RETURN count(*) AS n`,
        { keep: keepRun ?? "" },
      ));
      const n = number(result.records[0].get("n"));
      deleted += n;
      if (n === 0) break;
    }
  });
  return { ...(await status(uri)), deleted };
}

async function main(argv) {
  const [command, ...rest] = argv;
  const force = rest.includes("--force");
  const uri = testUri();
  try {
    if (command === "status") console.log(JSON.stringify(await status(uri)));
    else if (command === "mark") console.log(JSON.stringify(await mark(uri)));
    else if (command === "clean") console.log(JSON.stringify(await clean(uri, { force })));
    else {
      console.error("Usage: test-instance.mjs status | mark | clean [--force]");
      return 2;
    }
    return 0;
  } catch (error) {
    console.error(`[test-neo4j] ${error.message}`);
    if (error instanceof Refusal) return 2;
    if (/Unauthorized|authentication/i.test(String(error.message))) {
      console.error("[test-neo4j] The server requires credentials, so it is not the disposable test instance.");
      return 2;
    }
    return 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
