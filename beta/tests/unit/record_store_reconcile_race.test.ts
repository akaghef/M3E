// A read of Neo4j that a commit overtakes must not be taken for an edit made in Neo4j: the commit
// is in the process state but may be missing from the answer, and comparing the two would undo it.
// Uses the disposable test Neo4j (M3E_TEST_NEO4J_BOLT) and fails when it is unreachable.

import { randomUUID } from "crypto";
import { afterEach, describe, expect, it } from "vitest";
import { RecordWorkspaceStore } from "../../src/node/record_store";
import { storeLoadSavedMapFromDatabase } from "../../src/node/record_store/legacy_api";
import { Neo4jDurability } from "../../src/node/record_store/neo4j_durability";
import type { JournalLine } from "../../src/node/record_store/store";
import { diffState } from "../../src/shared/map_changes";
import { ISSUER, clone, command, richState, snapshotOf, type Loose } from "./record_store_helpers";
import { TEST_NEO4J } from "./neo4j_test_store";

type Read = "mapRecords" | "recordsAbout" | "allRecords";
type Run = (store: RecordWorkspaceStore, node: string) => Promise<unknown>;

describe("reconcile against a read that a commit overtakes", () => {
  const names: string[] = [];
  const open: RecordWorkspaceStore[] = [];

  afterEach(async () => {
    for (const store of open.splice(0)) await store.close();
    for (const name of names.splice(0)) await Neo4jDurability.drop(TEST_NEO4J, name);
  });

  async function storeWithRaceOn(read: Read) {
    const name = `race-${randomUUID()}`;
    names.push(name);
    await RecordWorkspaceStore.createInNeo4j(TEST_NEO4J, name, snapshotOf([{ id: "map_a", state: richState() }]));
    const store = await RecordWorkspaceStore.openNeo4j(TEST_NEO4J, name);
    open.push(store);
    const state = store.getMapRow("map_a").state as unknown as Loose;
    const node = Object.keys(state.nodes).find((id) => id !== state.rootId) as string;
    const durability = (store as unknown as { durability: Record<Read, (...args: unknown[]) => Promise<unknown>> }).durability;
    const real = durability[read].bind(durability);
    let reads = 0;
    durability[read] = async (...args: unknown[]) => {
      const answer = await real(...args);
      if (reads++ === 0) {
        // Neo4j has answered; a commit lands before the answer is compared with the process state.
        const now = store.getMapRow("map_a").state as unknown as Loose;
        const next = clone(now);
        next.nodes[node].text = "committed during the read";
        expect(store.commitMapCommand("map_a", command(diffState(now, next), "edit-text", "during-read"), ISSUER).ok).toBe(true);
      }
      return answer;
    };
    const lines: JournalLine[] = [];
    store.setCommitListener((line) => { lines.push(line); });
    return { store, node, lines };
  }

  const cases: Array<[string, Read, Run]> = [
    ["a display read", "mapRecords", (store) => storeLoadSavedMapFromDatabase(store, "map_a")],
    ["the check before a push", "recordsAbout", (store, node) => store.reconcileIds([node])],
    ["a clone", "allRecords", (store) => store.reconcileAll()],
  ];

  it.each(cases)("%s keeps the commit it overtook", async (_label, read, run) => {
    const { store, node, lines } = await storeWithRaceOn(read);
    await run(store, node);
    await store.durable();
    expect(lines.filter((line) => line.intent === "database-edit")).toEqual([]);
    expect((store.getMapRow("map_a").state as unknown as Loose).nodes[node].text).toBe("committed during the read");
  });

  it("still takes in an edit made in Neo4j when no commit overtook the read", async () => {
    const { store, node, lines } = await storeWithRaceOn("allRecords");
    await store.reconcileAll();
    await store.durable();
    const neo4j = (await import("neo4j-driver")).default;
    const driver = neo4j.driver(TEST_NEO4J.uri);
    try {
      await driver.executeQuery("MATCH (r:Rec {store: $store, id: $id}) WHERE r.kind = 'node' SET r.f_text = 'changed in Neo4j'", { store: names.at(-1), id: node });
    } finally {
      await driver.close();
    }
    expect(await storeLoadSavedMapFromDatabase(store, "map_a")).toBeTruthy();
    expect(lines.filter((line) => line.intent === "database-edit")).toHaveLength(1);
    expect((store.getMapRow("map_a").state as unknown as Loose).nodes[node].text).toBe("changed in Neo4j");
  });
});
