import { afterEach, expect, test } from "vitest";
import { diffState } from "../../src/shared/map_changes";
import { AGENT_ICON_EXTENSION_NAME as name, AGENT_ICON_REF } from "../../src/shared/record_model/agent_icon";
import { command, richState, snapshotOf, type Loose } from "./record_store_helpers";
import { createTestStore, dropTestStores } from "./neo4j_test_store";

afterEach(dropTestStores);

test("agent-icon@1 validates attributes at commit without a workspace definition", async () => {
  const handle = await createTestStore(snapshotOf([{ id: "map_a", state: richState() }]));
  const { store } = handle;
  const read = () => store.getMapRow("map_a").state as unknown as Loose;
  function write(field: string, value: unknown) {
    const before = read(), after = structuredClone(before);
    const node = (after.nodes as Record<string, Loose>).img;
    node.extensions = [AGENT_ICON_REF];
    node.attributes = { [`${name}/${field}`]: value };
    return store.commitMapCommand("map_a", command(diffState(before, after)), "acct_tester");
  }
  for (const valid of [0, 100]) {
    expect(write("contextRemaining", valid).ok).toBe(true);
    expect(read().nodes).toMatchObject({ img: { attributes: { [`${name}/contextRemaining`]: valid } } });
  }
  for (const [field, value] of [
    ["contextRemaining", -1], ["contextRemaining", 101], ["contextRemaining", 1.5], ["contextRemaining", "50"],
    ["state", "unknown"], ["activity", "busy"], ["lastActive", "yesterday"], ["provider", 2],
  ] as const) {
    expect(write(field, value)).toMatchObject({ ok: false, code: "INVALID_STATE", message: expect.stringContaining(field) });
    expect(read().nodes).toMatchObject({ img: { attributes: { [`${name}/contextRemaining`]: 100 } } });
  }
  const reopened = await handle.reopen();
  expect(reopened.getMapRow("map_a").state).toMatchObject({
    nodes: { img: { extensions: [AGENT_ICON_REF], attributes: { [`${name}/contextRemaining`]: 100 } } },
  });
});
