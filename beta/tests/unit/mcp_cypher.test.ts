import { sameTitleQuery } from "../../src/shared/graph_reading";
import neo4j from "neo4j-driver";
import { afterEach, describe, expect, it } from "vitest";
import { Neo4jDurability } from "../../src/node/record_store/neo4j_durability";
import { RecordWorkspaceStore } from "../../src/node/record_store/store";
import { createTestStore, dropTestStores, TEST_NEO4J } from "./neo4j_test_store";
import { snapshotOf } from "./record_store_helpers";

const search = "MATCH (n:M3eNode) WHERE n.f_text STARTS WITH $prefix RETURN n.f_mapId AS map, n.f_text AS text ORDER BY text";
const path = "MATCH p = (a:M3eNode)-[:SOURCE|TARGET*2..4]->(b:M3eNode) WHERE a.id = $root RETURN b.f_text AS text, length(p) / 2 AS depth ORDER BY depth";

function graph(marker: string) {
  return {
    rootId: "root",
    nodes: {
      root: { id: "root", text: `marker ${marker}`, parentId: null, children: ["child"] },
      child: { id: "child", text: `${marker} child`, parentId: "root", children: ["grand"] },
      grand: { id: "grand", text: `${marker} grand`, parentId: "child", children: [] },
    },
    links: {},
  };
}

describe("MCP Cypher on disposable Neo4j", () => {
  afterEach(dropTestStores);

  it("runs real cross-map reads and parent-edge paths while isolating neighboring stores", async () => {
    const records = snapshotOf([{ id: "map_a", state: graph("A") }, { id: "map_b", state: graph("B") }]);
    const active = await createTestStore(records);
    const other = await createTestStore(snapshotOf([{ id: "map_a", state: graph("other") }]));
    const base = `${active.name}#base:map_a@0`;
    // The test helper owns the original names. This derived base is removed in
    // the finally block too because the normal cleanup only knows its parent.
    await RecordWorkspaceStore.createInNeo4j(TEST_NEO4J, base, snapshotOf([{ id: "map_a", state: graph("base") }]));
    const driver = neo4j.driver(TEST_NEO4J.uri, TEST_NEO4J.user ? neo4j.auth.basic(TEST_NEO4J.user, TEST_NEO4J.password ?? "") : undefined);
    const session = driver.session({ database: TEST_NEO4J.database });
    try {
      const id = records.find((record) => record.kind === "node" && record.text === "marker A");
      expect(id?.kind).toBe("node");
      if (id?.kind !== "node") throw new Error("Fixture root was not exported");
      await session.run(
        "MATCH (a:M3eNode {store:$working,id:$root}), (c:Connection {store:$other,f_type:'edge'}) CREATE (a)-[:SOURCE]->(c)",
        { working: active.name, other: other.name, root: id.id },
      );
      const byName = sameTitleQuery("map_a", "marker A");
      expect(await active.store.readCypher(byName.query, byName.params)).toMatchObject({rows:[["marker A"]]});
      expect(await active.store.readCypher(byName.query, {...byName.params,map:"map_b"})).toMatchObject({rows:[]});
      expect(await active.store.readCypher(search, { prefix: "marker " })).toEqual({
        columns: ["map", "text"], rows: [["map_a", "marker A"], ["map_b", "marker B"]], truncated: false,
      });
      expect(await active.store.readCypher(path, { root: id.id })).toEqual({
        columns: ["text", "depth"], rows: [["A child", 1], ["A grand", 2]], truncated: false,
      });
      const before = active.store.seq();
      for (const query of [
        "MATCH (n:M3eNode) DETACH DELETE n",
        "CALL db.labels()",
        "MATCH (n:Account) RETURN n.id",
        "MATCH (n:M3eNode) WHERE EXISTS { MATCH (m:Rec) } RETURN n.id",
        "MATCH (n:M3eNode) RETURN n.id UNION MATCH (m:Rec) RETURN m.id",
        "MATCH (n:M3eNode) RETURN n.j",
        "MATCH (n:M3eNode) RETURN n.id; MATCH (m:Rec) RETURN m.id",
        "MATCH p = (a:M3eNode)-[:SOURCE|TARGET*2..]->(b:M3eNode) WHERE a.id = $root RETURN b.id",
        "LOAD CSV FROM $url AS line RETURN line",
      ]) await expect(active.store.readCypher(query, {})).rejects.toMatchObject({ code: "UNSUPPORTED_CYPHER" });
      await expect(active.store.readCypher(search, { prefix: "marker", store: other.name })).rejects.toMatchObject({ code: "INVALID_ARGUMENT" });
      expect(active.store.seq()).toEqual(before);
    } finally {
      await session.close();
      await driver.close();
      await Neo4jDurability.drop(TEST_NEO4J, base);
    }
  }, 30_000);

  it("bounds rows and serialized bytes and honors the user's LIMIT", async () => {
    const state = { rootId: "root", nodes: {
      root: { id: "root", parentId: null as string | null, text: "root", children: [] as string[] },
    } as Record<string, { id: string; parentId: string | null; text: string; children: string[] }>, links: {} };
    for (let i = 0; i < 1002; i++) {
      const id = `n_${i}`;
      state.nodes.root!.children.push(id);
      state.nodes[id] = { id, parentId: "root", text: i < 10 ? `large ${"字".repeat(12_000)}` : `short ${i}`, children: [] };
    }
    const active = await createTestStore(snapshotOf([{ id: "map_a", state }]));
    const ids = "MATCH (n:M3eNode) RETURN n.id AS id ORDER BY id";
    const many = await active.store.readCypher(ids, {});
    expect(many.rows).toHaveLength(1000);
    expect(many.truncated).toBe(true);
    expect(await active.store.readCypher(`${ids} LIMIT 2`, {})).toMatchObject({ rows: many.rows.slice(0, 2), truncated: false });
    const big = await active.store.readCypher(search, { prefix: "large " });
    expect(big.truncated).toBe(true);
    expect(big.rows.length).toBeGreaterThan(0);
    expect(Buffer.byteLength(JSON.stringify(big.rows))).toBeLessThanOrEqual(200_000);
  }, 30_000);
});
