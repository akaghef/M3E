// Selected-node attribution from the commit table. Disposable Neo4j only.

import fs from "fs";
import http from "http";
import type { AddressInfo } from "net";
import os from "os";
import path from "path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { nodeAttribution } from "../../src/node/attribution";
import { activeRecordStore, closeActiveRecordStore, openActiveRecordStore } from "../../src/node/record_store/active";
import { RecordWorkspaceStore } from "../../src/node/record_store/store";
import { createAppServer } from "../../src/node/start_viewer";
import { diffState } from "../../src/shared/map_changes";
import type { AccountRecord, CommitRecord } from "../../src/shared/record_model/types";
import type { AppState } from "../../src/shared/types";
import {
  attributionFact,
  attributionLine,
  ATTRIBUTION_UNAVAILABLE,
} from "../../src/browser/node_attribution_view";
import { clone, command, node, snapshotOf, withOrderKeys, type Loose } from "./record_store_helpers";
import { createTestStore, dropTestStores, testStoreName, TEST_NEO4J } from "./neo4j_test_store";

const TIME = "2026-12-02T01:02:03.000Z";

function account(id: string, displayName: string): AccountRecord {
  return { kind: "account", id, accountKind: "human", displayName, rev: 0 };
}

function baseState(): Loose {
  return withOrderKeys({
    rootId: "n_root",
    nodes: {
      n_root: node("n_root", null, ["n_child"], { details: "root body" }),
      n_child: node("n_child", "n_root", [], { details: "child body" }),
    },
  });
}

function recordsOf(state: Loose = baseState()) {
  return [
    ...snapshotOf([{ id: "map_a", state }]),
    account("acct_ada", "Ada Lovelace"),
    account("acct_grace", "Grace Hopper"),
  ];
}

function commitEdit(store: RecordWorkspaceStore, issuer: string, change: (state: Loose) => void): number {
  const before = store.getMapRow("map_a").state;
  const after = clone(before) as Loose;
  change(after);
  const changes = diffState(before as AppState, after as AppState);
  expect(changes.length).toBeGreaterThan(0);
  const result = store.commitMapCommand("map_a", command(changes), issuer);
  if (!result.ok) throw new Error(`commit failed: ${result.code} ${result.message ?? ""}`);
  return result.seq;
}

function counted(store: RecordWorkspaceStore): { reads: number[] } & Pick<RecordWorkspaceStore, "shownRecords" | "record" | "seq" | "readJournalAfter"> {
  const reads: number[] = [];
  return {
    reads,
    shownRecords: store.shownRecords.bind(store),
    record: store.record.bind(store),
    seq: store.seq.bind(store),
    readJournalAfter: (seq: number, through?: number) => {
      expect(through).toBe(seq + 1);
      reads.push(seq);
      return store.readJournalAfter(seq, through);
    },
  };
}

function committedAt(store: RecordWorkspaceStore, seq: number): string {
  const row = store.record(`commit|${seq}`);
  if (row?.kind !== "commit") throw new Error(`missing commit ${seq}`);
  return (row as CommitRecord).committedAt;
}

afterEach(async () => {
  await closeActiveRecordStore();
  await dropTestStores();
  vi.unstubAllEnvs();
});

describe("node attribution", () => {
  it("names the account that last edited a node and keeps creation to retained journal evidence", async () => {
    const times = [
      "2026-12-02T01:02:03.000Z",
      "2026-12-02T04:05:06.000Z",
      "2026-12-02T07:08:09.000Z",
      "2026-12-02T10:11:12.000Z",
      "2026-12-02T13:14:15.000Z",
      "2026-12-02T16:17:18.000Z",
      "2026-12-02T19:20:21.000Z",
      "2026-12-02T22:23:24.000Z",
    ];
    let clock = 0;
    const handle = await createTestStore(recordsOf(), { now: () => times[clock++] ?? times[times.length - 1]! });
    const store = handle.store;
    const view = counted(store);

    const untouched = await nodeAttribution(view, "map_a", "n_root");
    expect(untouched).toEqual({ lastEdit: null, created: null });
    expect(JSON.stringify(untouched)).not.toMatch(/acct_|n_root|移行/);
    expect(view.reads).toEqual([]);

    const detailsSeq = commitEdit(store, "acct_ada", (state) => {
      (state.nodes as Record<string, Loose>).n_child.details = "child edited";
    });
    const details = await nodeAttribution(view, "map_a", "n_child");
    expect(details.created).toBeNull();
    expect(details.lastEdit).toEqual({ displayName: "Ada Lovelace", committedAt: committedAt(store, detailsSeq) });
    expect(view.reads).toEqual([detailsSeq - 1]);

    const madeSeq = commitEdit(store, "acct_grace", (state) => {
      const nodes = state.nodes as Record<string, Loose>;
      nodes.n_made = node("n_made", "n_root", [], { details: "made body", text: "made" });
      (nodes.n_root.children as string[]).push("n_made");
    });
    const made = await nodeAttribution(view, "map_a", "n_made");
    expect(made).toEqual({
      lastEdit: { displayName: "Grace Hopper", committedAt: committedAt(store, madeSeq) },
      created: { displayName: "Grace Hopper", committedAt: committedAt(store, madeSeq) },
    });
    expect(view.reads.at(-1)).toBe(madeSeq - 1);

    const editedSeq = commitEdit(store, "acct_ada", (state) => {
      (state.nodes as Record<string, Loose>).n_made.text = "made edited";
    });
    const edited = await nodeAttribution(view, "map_a", "n_made");
    expect(edited.lastEdit).toEqual({ displayName: "Ada Lovelace", committedAt: committedAt(store, editedSeq) });
    expect(edited.created).toEqual({ displayName: "Grace Hopper", committedAt: committedAt(store, madeSeq) });
    expect(view.reads.at(-1)).toBe(madeSeq - 1);

    const readsBeforeForeign = view.reads.length;
    commitEdit(store, "acct_grace", (state) => {
      (state.nodes as Record<string, Loose>).n_root.text = "root edited";
    });
    const afterForeign = await nodeAttribution(view, "map_a", "n_made");
    expect(afterForeign.lastEdit).toEqual(edited.lastEdit);
    expect(afterForeign.created).toEqual(made.created);
    expect(view.reads.slice(readsBeforeForeign)).toEqual([madeSeq - 1]);

    const link = store.linkToEntity("map_a", "acct_grace", { nodeId: "n_child", targetId: "n_root" });
    if (!link.ok) throw new Error(`link failed: ${link.code} ${link.message ?? ""}`);
    const readsBeforeLink = view.reads.length;
    const linked = await nodeAttribution(view, "map_a", "n_child");
    expect(linked.lastEdit).toEqual({ displayName: "Grace Hopper", committedAt: committedAt(store, link.seq) });
    expect(view.reads.slice(readsBeforeLink).length).toBeLessThanOrEqual(2);
    expect(linked.created).toBeNull();

    const targetSeq = commitEdit(store, "acct_ada", (state) => {
      (state.nodes as Record<string, Loose>).n_root.details = "root details edited";
    });
    const viaAlias = await nodeAttribution(view, "map_a", "n_child");
    expect(viaAlias.lastEdit).toEqual({ displayName: "Ada Lovelace", committedAt: committedAt(store, targetSeq) });

    const namedSeq = commitEdit(store, "acct_ada", (state) => {
      const nodes = state.nodes as Record<string, Loose>;
      nodes.n_named = node("n_named", "n_root", [], { details: "named body", text: "named" });
      (nodes.n_root.children as string[]).push("n_named");
    });
    const hiddenSeq = commitEdit(store, "acct_nobody", (state) => {
      (state.nodes as Record<string, Loose>).n_named.text = "named edited";
    });
    const hidden = await nodeAttribution(view, "map_a", "n_named");
    expect(hidden.lastEdit).toBeNull();
    expect(hidden.created).toEqual({ displayName: "Ada Lovelace", committedAt: committedAt(store, namedSeq) });
    expect(JSON.stringify(hidden)).not.toContain("acct_nobody");
    expect(committedAt(store, hiddenSeq)).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    const missing = await nodeAttribution(view, "map_a", "n_absent");
    expect(missing).toEqual({ lastEdit: null, created: null });
    const quiet = { shownRecords: () => { throw new Error("read"); }, record: () => { throw new Error("read"); }, seq: () => 0, readJournalAfter: async () => { throw new Error("read"); } };
    expect(await nodeAttribution(quiet, "", "n_root")).toEqual({ lastEdit: null, created: null });
  });

  it("refuses id-shaped names in the viewer text", () => {
    expect(attributionLine({ displayName: "acct_ada", committedAt: TIME })).toBe(ATTRIBUTION_UNAVAILABLE);
    expect(attributionLine({ displayName: "n_child", committedAt: TIME }, ["n_child"])).toBe(ATTRIBUTION_UNAVAILABLE);
    expect(attributionLine({ displayName: "Ada Lovelace", committedAt: "yesterday" })).toBe(ATTRIBUTION_UNAVAILABLE);
    const line = attributionLine({ displayName: "Ada Lovelace", committedAt: TIME });
    expect(line.startsWith("Ada Lovelace · ")).toBe(true);
    expect(line).not.toMatch(/acct_|n_child/);
    expect(attributionFact({ displayName: "Ada Lovelace", committedAt: TIME, issuer: "acct_ada" })).toEqual({
      displayName: "Ada Lovelace",
      committedAt: TIME,
    });
  });
});

describe("viewer attribution route", () => {
  it("returns the display name and commit time on the regular viewer path", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "m3e-attribution-"));
    const name = testStoreName();
    await RecordWorkspaceStore.createInNeo4j(TEST_NEO4J, name, recordsOf());
    vi.stubEnv("M3E_RECORD_STORE", name);
    vi.stubEnv("M3E_SYNC_REMOTE", "");
    vi.stubEnv("M3E_DATA_DIR", root);
    vi.stubEnv("M3E_FORBID_LIVE_DATA", "1");
    vi.stubEnv("M3E_CLOUD_SYNC", "0");
    vi.stubEnv("M3E_AUTO_SYNC", "0");
    vi.stubEnv("M3E_OPEN_BROWSER", "0");
    vi.stubEnv("M3E_NEO4J_BOLT", TEST_NEO4J.uri);
    vi.stubEnv("M3E_NEO4J_USER", TEST_NEO4J.user ?? "");
    vi.stubEnv("M3E_NEO4J_PASSWORD", TEST_NEO4J.password ?? "");
    vi.stubEnv("M3E_NEO4J_PASSWORD_FILE", "");
    vi.stubEnv("M3E_NEO4J_DATABASE", TEST_NEO4J.database ?? "");
    await openActiveRecordStore();
    const store = activeRecordStore();
    if (!store) throw new Error("record store did not open");
    const seq = commitEdit(store, "acct_ada", (state) => {
      (state.nodes as Record<string, Loose>).n_child.details = "edited through the viewer store";
    });
    const server = createAppServer();
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const port = (server.address() as AddressInfo).port;
    expect(port).not.toBe(4173);
    try {
      const url = `http://127.0.0.1:${port}/api/maps/map_a/nodes/n_child/attribution`;
      const response = await fetch(url);
      const text = await response.text();
      expect(response.status).toBe(200);
      expect(JSON.parse(text)).toEqual({
        ok: true,
        lastEdit: { displayName: "Ada Lovelace", committedAt: committedAt(store, seq) },
        created: null,
      });
      expect(text).not.toMatch(/acct_|n_child|map_a|sess_|session/);

      const missing = await fetch(`http://127.0.0.1:${port}/api/maps/map_a/nodes/n_absent/attribution`);
      const missingText = await missing.text();
      expect(JSON.parse(missingText)).toEqual({ ok: true, lastEdit: null, created: null });
      expect(missingText).not.toContain("n_absent");

      const posted = await fetch(url, { method: "POST" });
      const postedText = await posted.text();
      expect(posted.status).toBe(405);
      expect(postedText).not.toContain("n_child");

      await closeActiveRecordStore();
      const closed = await fetch(url);
      expect(await closed.json()).toEqual({ ok: true, lastEdit: null, created: null });
    } finally {
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
      fs.rmSync(root, { recursive: true, force: true });
    }
  }, 60000);
});
