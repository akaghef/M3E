import { expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { mailObservation } from "../../src/node/orrery_mail";
import { createOrreryRuntime, orreryRuntimeOptionsFromEnv } from "../../src/node/orrery_runtime";
import type { OrrerySnapshot } from "../../src/shared/orrery_seam_interface";

const config = { id: "inbox", hostId: "local", format: "orrery-mail" as const, port: 18080, path: os.tmpdir() };
const at = "2026-12-12T00:00:00Z";
const row = { id: 1, sender: "Alice", recipient: "Bob", ts: 1750000000, subject: "Notes", excerpt: "一通目" };

it("keeps recipients and directions distinct without inferring arrival or reading", () => {
  const messages = [row, { ...row, recipient: "Carol" }, { ...row, id: 2, sender: "Bob", recipient: "Alice" }];
  const state = mailObservation(config, { ok: true, messages }, at);
  expect(state.actors.map(a => a.name)).toEqual(["Alice", "Bob", "Carol"]);
  expect(state.relations).toHaveLength(3);
  expect(new Set(state.evidence.map(e => e.id)).size).toBe(3);
  expect(state.evidence[0].body).toBe("一通目");
  expect(state.evidence[0].arrivedAt).toBeUndefined();
  expect(state.evidence[0].readAt).toBeUndefined();
  expect(state.evidence[0].sourceActorId).toBe(state.evidence[2].targetActorId);
  expect(() => mailObservation(config, { ok: false, messages: [] }, at)).toThrow();
  expect(() => mailObservation(config, { ok: true, messages: [{ ...row, sender: "" }] }, at)).toThrow();
});

it("requires an explicit local port and an absolute signal directory", () => {
  for (const overrides of [{ port: "80/path" }, { port: 65536 }, { path: "relative" }]) {
    expect(orreryRuntimeOptionsFromEnv({ M3E_ORRERY_SOURCES: JSON.stringify([{ ...config, ...overrides }]) }).configurationProblem).toBe("configuration_invalid");
  }
});

it("observes signal changes, retains same-second sends, and recovers without losing the previous window", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mail-notice-"));
  let batch: unknown = { ok: true, messages: [row] };
  const read = vi.fn(async () => Response.json(batch));
  vi.stubGlobal("fetch", read);
  const runtime = createOrreryRuntime(orreryRuntimeOptionsFromEnv({
    M3E_ORRERY_SOURCES: JSON.stringify([{ ...config, path: dir }]),
  }));
  const next = () => new Promise<OrrerySnapshot>(resolve => {
    const off = runtime.subscribe(snapshot => { off(); resolve(snapshot); });
  });
  async function notify(payload: unknown) {
    batch = payload;
    const observation = next();
    fs.writeFileSync(path.join(dir, "notice.signal"), "private signal content");
    return observation;
  }
  try {
    expect((await next()).evidence).toHaveLength(1);
    const second = { ...row, id: 2, excerpt: "二通目" };
    const changed = await notify({ ok: true, messages: [row, second] });
    expect(read).toHaveBeenLastCalledWith(`http://127.0.0.1:18080/api/messages-since?since=${row.ts - 1}&limit=200`, expect.objectContaining({ redirect: "error" }));
    expect(changed.evidence.map(e => e.body)).toEqual(["一通目", "二通目"]);
    const failed = await notify({ ok: false, error: "private path" });
    expect(failed.sources[0].state).toBe("unobservable");
    expect(failed.evidence).toEqual(changed.evidence);
    expect(JSON.stringify(failed)).not.toContain("private");
    const recovered = await notify({ ok: true, messages: [second, { ...row, id: 3, ts: row.ts + 2 }] });
    expect(recovered.sources[0].state).toBe("connected");
    expect(recovered.evidence).toHaveLength(3);
  } finally {
    runtime.close();
    vi.unstubAllGlobals();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

it("keeps the Mail identity when two participants have the same display role", () => {
  const state = mailObservation(config, {ok:true, messages:[row]}, at, new Map([["Alice","仕様"],["Bob","仕様"]]));
  expect(state.actors.map(a => a.name)).toEqual(["仕様","仕様"]);
  expect(state.actors.map(a => a.externalId)).toEqual(["Alice","Bob"]);
  expect(state.relations[0].sourceActorId).not.toEqual(state.relations[0].targetActorId);
});
