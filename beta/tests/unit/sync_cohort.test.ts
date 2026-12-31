import { afterEach, expect, test, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type http from "node:http";
import { authorize, Assessment, digest, sealed, verifyEnvelope, type Member } from "../../src/node/sync/cohort";
const id = { workspaceId: "w", historyId: "h", epoch: 2 };
const make = (device: string): Member => ({ device, generation: 1, name: "same", role: "editor", tokenHash: digest(device.repeat(32)) });
const [a, b, c] = ["a","b","c"].map(make);
const reader: Member = { ...make("r"), role: "reader" };
const roster = { ...id, members: [a, b, c, reader] };
afterEach(() => vi.unstubAllEnvs());

test("a fixed target distinguishes missing, slow, expired, regressed and replaced devices", () => {
  const group = new Assessment(id, 7, roster, 0);
  const report = (m: Member, confirmedSeq: number) => ({
    ...group.challenge(m, 10), confirmedSeq, unsent: 1, conflicts: 0, outcomeUnknown: 0,
  });
  const first = report(a, 7);
  group.record(a, first, 7, 15);
  expect(() => group.record(a, first, 7, 16)).toThrow();
  group.record(b, report(b, 6), 7, 20);
  expect(group.view(roster, 21).devices.map(d => d.state)).toEqual(["reached", "behind", "unknown"]);
  expect(() => group.record(c, { ...report(c, 9), historyId: "prior" }, 9, 20)).toThrow();
  group.record(c, report(c, 7), 7, 22);
  group.record(b, report(b, 7), 7, 23);
  expect(group.view(roster, 24)).toMatchObject({ state: "reached", goal: 7 });
  expect(group.view({ ...id, members: [a, b, { ...c, generation: 2 }] }, 26).devices[2]).toMatchObject({ reason: "revoked" });
  group.record(a, report(a, 2), 7, 28);
  expect(group.view(roster, 29).devices[0]).toMatchObject({ reason: "regressed" });
  expect(group.view(roster, 50_000).devices[2]).toMatchObject({ reason: "expired" });
  expect(new Assessment(id, 4, { ...id, members: [reader] }, 10).view(roster, 12).state).toBe("empty");
});

test("reader never gains push, direct writes, bulk clone or blobs beyond granted scopes", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sync-roster-"));
  const file = path.join(dir, "members.json");
  vi.stubEnv("M3E_SYNC_ROSTER_FILE", file);
  const req = (url: string, method = "GET") => ({
    headers: { authorization: "Bearer " + "r".repeat(32) }, method, url,
  } as http.IncomingMessage);
  try {
    fs.writeFileSync(file, JSON.stringify(roster));
    expect(() => authorize(req("/api/sync/push", "POST"), id)).toThrow();
    expect(() => authorize(req("/api/mcp/call", "POST"), id)).toThrow();
    const pending = req("/api/sync/clone");
    expect(authorize(pending, id).member).toEqual(reader);
    fs.writeFileSync(file, JSON.stringify({ ...id, members: [{ ...reader, scopes: [{map:"m",root:"node"}] }] }));
    expect(() => authorize(pending, id)).toThrow();
    expect(() => authorize(req("/api/sync/pull"), id)).toThrow();
    expect(() => authorize(req("/api/sync/blobs/" + "f".repeat(64)), id)).toThrow();
    expect(authorize(req("/api/sync/scopes"), id).member.scopes).toHaveLength(1);
  } finally { fs.rmSync(dir, { recursive: true }); }
});

test("a fragment from a different version or a missing part cannot be applied", () => {
  const envelope = sealed({ ...id, throughSeq: 4, parts: [{ map: "m", nodes: ["x"] }, { map: "n", nodes: ["y"] }] });
  verifyEnvelope(JSON.parse(JSON.stringify(envelope)));
  expect(() => verifyEnvelope({ ...envelope, parts: envelope.parts.slice(1) })).toThrow();
  expect(() => verifyEnvelope({ ...envelope, throughSeq: 5 })).toThrow();
});

test("one lagging scope prevents an otherwise up-to-date workspace report", () => {
  const editor = { ...a, required: ["left", "right"] };
  const roster = { ...id, members: [editor] };
  const group = new Assessment(id, 7, roster, 0);
  const send = (through: Record<string, number>) => group.record(editor, {
    ...group.challenge(editor, 10), confirmedSeq: 8, unsent: 0, outcomeUnknown: 0, conflicts: 0, through,
  }, 8, 12);
  send({ left: 8, right: 6 });
  expect(group.view(roster, 15).state).toBe("behind");
  send({ left: 8, right: 7 });
  expect(group.view(roster, 15).state).toBe("reached");
  expect(() => send({ left: 8 })).toThrow();
  expect(group.view(roster, 15).state).toBe("unknown");
});

test("the product scope reader refuses a missing range, a new history or an orphan before publication", async () => {
  const { validateScopes } = await import("../../src/node/sync/scope_read_cli");
  const ranges = [{ map: "m", root: "a" }, { map: "m", root: "b" }];
  const parts = ranges.map(r => ({ ...r, nodes: [{ id: r.root, text: "ok", children: [] as string[] }] }));
  const view = sealed({ ...id, throughSeq: 12, parts });
  validateScopes(view, id, ranges, 11);
  expect(() => validateScopes(view, id, ranges, 13)).toThrow();
  expect(() => validateScopes(view, { ...id, historyId: "other" }, ranges, 11)).toThrow();
  expect(() => validateScopes(sealed({ ...id, throughSeq: 12, parts: parts.slice(1) }), id, ranges, 11)).toThrow();
  parts[0].nodes[0].children.push("lost");
  expect(() => validateScopes(sealed({ ...id, throughSeq: 12, parts }), id, ranges, 11)).toThrow();
});
