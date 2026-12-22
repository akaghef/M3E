import { afterEach, describe, expect, it } from "vitest";
import { RecordWorkspaceStore, type CommitResult } from "../../src/node/record_store";
import { diffState } from "../../src/shared/map_changes";
import { IMAGE_EXTENSION, IMAGE_EXTENSION_DEF, IMAGE_EXTENSION_REF, writeImage, type ImageMeta } from "../../src/shared/image_node";
import { checkInvariants } from "../../src/shared/record_model/invariants";
import type { JsonObject, SnapshotRecord } from "../../src/shared/record_model/types";
import { command, node, richState, snapshotOf, type Loose } from "./record_store_helpers";
import { createTestStore, dropTestStores, type TestStore } from "./neo4j_test_store";

afterEach(dropTestStores);

let clock = 0;
function tick(): string {
  clock += 1;
  return new Date(Date.UTC(2026, 10, 22, 0, 0, clock)).toISOString();
}

const HEX = "0123456789abcdef".repeat(4);
const REF = `sha256:${HEX}`;
const THUMB = `sha256:${"ab".repeat(32)}`;
const key = (field: string) => `${IMAGE_EXTENSION}/${field}`;

function stateOf(store: RecordWorkspaceStore): Loose {
  return store.getMapRow("map_a").state as unknown as Loose;
}

function nodesOf(state: Loose): Record<string, Loose> {
  return state.nodes as Record<string, Loose>;
}

function attempt(store: RecordWorkspaceStore, change: (state: Loose) => void): CommitResult {
  const before = stateOf(store);
  const after = JSON.parse(JSON.stringify(before)) as Loose;
  change(after);
  const changes = diffState(before, after);
  expect(changes.length).toBeGreaterThan(0);
  return store.commitMapCommand("map_a", command(changes), "acct_tester");
}

function commit(store: RecordWorkspaceStore, change: (state: Loose) => void): Extract<CommitResult, { ok: true }> {
  const result = attempt(store, change);
  if (!result.ok) throw new Error(`commit failed: ${result.code} ${result.message ?? ""}`);
  return result;
}

function refused(result: CommitResult, code: string, message: RegExp): void {
  expect(result.ok).toBe(false);
  if (result.ok) return;
  expect(result.code).toBe(code);
  expect(result.message ?? "").toMatch(message);
}

async function openStore(): Promise<TestStore> {
  return createTestStore(snapshotOf([{ id: "map_a", state: richState() }]), { now: tick, compactAfterLines: 0 });
}

function imageNode(attributes: JsonObject): SnapshotRecord[] {
  return [
    { kind: "map", id: "m", rootNodeId: "root", rev: 0 },
    { kind: "node", id: "root", mapId: "m", text: "img", certainty: -1, extensions: [IMAGE_EXTENSION_REF], attributes, rev: 0 },
  ];
}

const validAttributes = (): JsonObject => ({
  [key("blob")]: REF,
  [key("width")]: 320,
  [key("height")]: 200,
  [key("mime")]: "image/png",
  [key("thumb")]: THUMB,
});

describe("image extension with no stored definition", () => {
  it("reports the same rule 10 problems whether or not the records hold the definition", () => {
    const cases: JsonObject[] = [
      { [key("blob")]: REF, [key("height")]: 200, [key("mime")]: "image/png" },
      { ...validAttributes(), [key("width")]: "320" },
      { ...validAttributes(), [key("mime")]: "image/gif" },
      { ...validAttributes(), [key("blob")]: `sha256:${HEX.toUpperCase()}` },
      { ...validAttributes(), [key("blob")]: `sha256:${"a".repeat(63)}` },
    ];
    for (const attributes of cases) {
      const bare = checkInvariants(imageNode(attributes));
      const held = checkInvariants([...imageNode(attributes), IMAGE_EXTENSION_DEF]);
      expect(bare).toEqual(held);
      expect(bare.some((problem) => problem.rule === 10)).toBe(true);
    }
    expect(checkInvariants(imageNode(validAttributes()))).toEqual([]);
    expect(checkInvariants([...imageNode(validAttributes()), IMAGE_EXTENSION_DEF])).toEqual([]);
    expect(IMAGE_EXTENSION_DEF.rev).toBe(0);
  });
});

describe("image node commits", () => {
  it("refuses a missing field, a string width, another mime, and a blob that is not 64 lowercase digits", async () => {
    const store = (await openStore()).store;
    expect(checkInvariants(store.records()).filter((problem) => problem.message.includes(IMAGE_EXTENSION))).toEqual([]);

    const base = validAttributes();
    const missingWidth = { ...base };
    delete missingWidth[key("width")];
    const bad: Array<[JsonObject, RegExp]> = [
      [missingWidth, /missing required field width/],
      [{ ...base, [key("width")]: "320" }, /field width/],
      [{ ...base, [key("mime")]: "image/gif" }, /field mime/],
      [{ ...base, [key("blob")]: `sha256:${HEX.toUpperCase()}` }, /field blob/],
      [{ ...base, [key("blob")]: `sha256:${"a".repeat(63)}` }, /field blob/],
    ];
    for (const [attributes, message] of bad) {
      refused(attempt(store, (state) => {
        const img = nodesOf(state).img;
        img.extensions = [IMAGE_EXTENSION_REF];
        img.attributes = attributes;
      }), "INVALID_STATE", message);
    }
  });

  it("stores a valid image and reads the numbers back after reopen", async () => {
    const handle = await openStore();
    const meta: ImageMeta = { blob: REF, width: 320, height: 200, mime: "image/png", thumb: THUMB };
    const saved = commit(handle.store, (state) => {
      const img = nodesOf(state).img as { nodeType?: string; extensions?: string[]; attributes: Record<string, string> };
      writeImage(img, meta);
    });
    expect(saved.ok).toBe(true);
    const again = await handle.reopen();
    const attributes = nodesOf(stateOf(again)).img.attributes as Loose;
    expect(attributes).toEqual(validAttributes());
    expect(attributes[key("width")]).toBe(320);
    expect(attributes[key("height")]).toBe(200);
    const record = again.records().find((item) => item.kind === "node" && item.id === "img");
    expect(record).toMatchObject({ nodeType: "image", extensions: [IMAGE_EXTENSION_REF], attributes: validAttributes() });
  });

  it("conflicts a different built-in definition, accepts the same content, and leaves the constant", async () => {
    const store = (await openStore()).store;
    const before = JSON.stringify(IMAGE_EXTENSION_DEF);
    refused(attempt(store, (state) => {
      state.extensionDefs = [{ ...JSON.parse(before), label: "picture" }];
    }), "CONFLICT", /extensionDef m3e:nodeType:image@1 already exists with different content/);
    expect(JSON.stringify(IMAGE_EXTENSION_DEF)).toBe(before);

    const accepted = commit(store, (state) => {
      state.extensionDefs = [JSON.parse(before)];
    });
    expect(JSON.stringify(IMAGE_EXTENSION_DEF)).toBe(before);
    expect(store.records().find((record) => record.kind === "extensionDef")).toMatchObject({
      ...IMAGE_EXTENSION_DEF,
      rev: accepted.seq,
    });

    refused(attempt(store, (state) => {
      state.extensionDefs = [{ ...JSON.parse(before), fields: [] }];
    }), "CONFLICT", /extensionDef m3e:nodeType:image@1/);
    commit(store, (state) => { state.extensionDefs = []; });
    refused(attempt(store, (state) => {
      const img = nodesOf(state).img;
      img.extensions = [IMAGE_EXTENSION_REF];
      img.attributes = { [key("blob")]: REF };
    }), "INVALID_STATE", /rule 10/);
    expect(JSON.stringify(IMAGE_EXTENSION_DEF)).toBe(before);
  });
});
