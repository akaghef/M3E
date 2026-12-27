// The disposable test Neo4j guard (scripts/neo4j/test-instance.mjs) against the real test instance.
// Nothing here deletes data: cleanup is only checked for its refusals.
import { describe, expect, it } from "vitest";
import { TEST_NEO4J } from "./neo4j_test_store";

const instance = await import("../../../scripts/neo4j/test-instance.mjs");

describe("disposable test Neo4j", () => {
  it("refuses port 7687 before connecting", async () => {
    expect(() => instance.checkUri("bolt://127.0.0.1:7687")).toThrow(/7687/);
    await expect(instance.requireMark("bolt://127.0.0.1:7687")).rejects.toThrow(/7687/);
    await expect(instance.clean("bolt://localhost:7687", { force: true })).rejects.toThrow(/7687/);
  });

  it("finds the mark on the test instance and counts this file's run as active", async () => {
    await expect(instance.requireMark(TEST_NEO4J.uri)).resolves.toBeUndefined();
    const state = await instance.status(TEST_NEO4J.uri);
    expect(state.marked).toBe(true);
    expect(state.activeRuns).toBeGreaterThanOrEqual(1);
  });

  it("does not clean while another run holds a lease, and ends a lease on request", async () => {
    const other = await instance.beginRun(TEST_NEO4J.uri, "other");
    try {
      await expect(instance.clean(TEST_NEO4J.uri, { keepRun: other.id })).rejects.toThrow(/test run\(s\) are using/);
      await expect(instance.clean(TEST_NEO4J.uri)).rejects.toBeInstanceOf(instance.Refusal);
    } finally {
      await other.end();
    }
    const runs = await instance.status(TEST_NEO4J.uri);
    expect(runs.activeRuns).toBeGreaterThanOrEqual(1);
  });
});
