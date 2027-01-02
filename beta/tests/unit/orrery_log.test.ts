import fs from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { afterEach, expect, it } from "vitest";
import { createOrreryApi } from "../../src/node/orrery_api";
import { ORRERY_LOG_DDL, ORRERY_LOG_SCHEMA } from "../../src/node/orrery_log";
import { createOrreryRuntime, orreryRuntimeOptionsFromEnv } from "../../src/node/orrery_runtime";
import { OrreryFold, type OrreryDeltaFrame } from "../../src/shared/orrery_fold";
import { orreryActorId, validateOrrerySnapshot } from "../../src/shared/orrery_observation";

const cleanups: (() => void)[] = [];
afterEach(() => { for (const cleanup of cleanups.splice(0).reverse()) cleanup(); });
const id = (name: string) => orreryActorId("s", "h", name);

function connector() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "m3e-orrery-log-"));
  cleanups.push(() => fs.rmSync(root, { recursive: true, force: true }));
  const file = path.join(root, "log.sqlite3");
  let db: Database.Database;
  const open = (epoch: string) => {
    db = new Database(file);
    db.pragma("journal_mode = WAL");
    db.exec(ORRERY_LOG_DDL);
    for (const [key, value] of Object.entries({ schema: ORRERY_LOG_SCHEMA, source: "s", host: "h", epoch, heartbeat: String(Date.now()) })) meta(key, value);
  };
  const meta = (key: string, value: string) => db.prepare("INSERT OR REPLACE INTO meta VALUES(?,?)").run(key, value);
  const append = (kind: string, key: string, item: object | null, at = Date.now()) => {
    const ends = item as { from?: string; to?: string } | null;
    const seq = db.prepare("INSERT INTO entries(kind,id,at,a,b,item) VALUES(?,?,?,?,?,?)").run(kind, key, at, ends?.from ?? null, ends?.to ?? null, item && JSON.stringify(item)).lastInsertRowid;
    db.prepare("INSERT OR REPLACE INTO current VALUES(?,?,?)").run(kind, key, seq);
  };
  const actor = (key: string, rawState = "turn.started", at?: number) => append("actor", key, { name: key, backend: "test", rawState }, at);
  const message = (key: string, from: string, to: string, body: string, at?: number) => append("message", key, { from, to, body, deliveryState: "sent" }, at);
  open("one");
  cleanups.push(() => db.close());
  const options = { sources: [{ id: "s", hostId: "h", path: file, format: "orrery-log-v1" as const }] };
  const runtime = (extra = {}) => {
    const value = createOrreryRuntime({ ...options, ...extra });
    cleanups.push(() => value.close());
    return value;
  };
  return { file, meta, append, actor, message, runtime, open, close: () => db.close(), prune: (sql: string) => db.exec(sql) };
}

it("accepts the log format from the environment", () => {
  const source = { id: "s", hostId: "h", path: "/log.sqlite3", format: "orrery-log-v1" };
  expect(orreryRuntimeOptionsFromEnv({ M3E_ORRERY_SOURCES: JSON.stringify([source]) }).sources).toEqual([source]);
});

it("starts from the current state and then emits only what each entry changed", () => {
  const log = connector();
  log.actor("a"); log.actor("b"); log.actor("a", "turn.completed");
  log.message("1", "a", "b", "first");
  const runtime = log.runtime(), frames: OrreryDeltaFrame[] = [];
  const start = validateOrrerySnapshot(runtime.snapshot());
  expect(start.actors.map(a => [a.externalId, a.rawState])).toEqual([["b", "turn.started"], ["a", "turn.completed"]]);
  expect(start.relations.map(r => r.evidenceIds.length)).toEqual([1]);
  runtime.deltas!.subscribe(frame => frames.push(frame));
  const mirror = OrreryFold.from(start);
  log.message("2", "b", "a", "second"); runtime.refresh();
  log.actor("a", "tool.started"); runtime.refresh();
  runtime.refresh();
  expect(frames.map(f => f.ops.map(op => op.op))).toEqual([["message"], ["put"]]);
  for (const frame of frames) mirror.apply(frame.ops, frame);
  expect(mirror.snapshot()).toEqual(runtime.snapshot());
  validateOrrerySnapshot(mirror.snapshot());
});

it("sends the same size for one change whatever the number of participants and messages", () => {
  const sizes = [5, 200].map(count => {
    const log = connector();
    for (let i = 0; i < count; i++) { log.actor(`a${i}`); log.message(`m${i}`, "a0", `a${Math.max(1, i)}`, "x"); }
    const runtime = log.runtime(), frames: OrreryDeltaFrame[] = [];
    runtime.deltas!.subscribe(frame => frames.push(frame));
    log.message("new", "a0", "a1", "new text"); runtime.refresh();
    return JSON.stringify(frames.map(f => f.ops)).length;
  });
  expect(Math.abs(sizes[0]! - sizes[1]!)).toBeLessThan(12);
});

it("wakes up on a write without a refresh call", async () => {
  const log = connector();
  log.actor("a"); log.actor("b");
  const runtime = log.runtime();
  const arrived = new Promise<OrreryDeltaFrame>(resolve => runtime.deltas!.subscribe(resolve));
  await new Promise(resolve => setTimeout(resolve, 150));
  log.message("1", "a", "b", "live");
  fs.writeFileSync(`${log.file}.wake`, "");
  const frame = await Promise.race([arrived, new Promise<never>((_, reject) => setTimeout(() => reject(new Error("no wake-up")), 3000))]);
  expect(frame.ops).toMatchObject([{ op: "message", item: { body: "live" } }]);
});

it("moves a message when its receiver becomes known, and drops what a tombstone removes", () => {
  const log = connector();
  log.actor("a"); log.actor("address"); log.actor("b");
  log.message("1", "a", "address", "text");
  const runtime = log.runtime();
  log.message("1", "a", "b", "text"); log.append("actor", "address", null); runtime.refresh();
  const snapshot = validateOrrerySnapshot(runtime.snapshot());
  expect(snapshot.relations.map(r => [r.sourceActorId, r.targetActorId])).toEqual([[id("a"), id("b")]]);
  expect(snapshot.actors.map(a => a.externalId)).toEqual(["a", "b"]);
});

it("shows a quiet participant of a recent message, and nothing older than the window", () => {
  const log = connector(), old = Date.now() - 8 * 86_400_000;
  log.actor("quiet", "turn.completed", old); log.actor("gone", "turn.completed", old); log.actor("a");
  log.message("old", "gone", "quiet", "old", old); log.message("1", "a", "quiet", "new");
  const runtime = log.runtime();
  expect(runtime.snapshot().actors.map(a => a.externalId).sort()).toEqual(["a", "quiet"]);
  expect(runtime.snapshot().evidence.map(e => e.body)).toEqual(["new"]);
  expect(runtime.messages!({ actorId: id("quiet") })!.map(m => m.body)).toEqual(["new", "old"]);
});

it("carries an excerpt live and reads the whole message on request", () => {
  const log = connector(), body = "全文".repeat(900);
  log.actor("a"); log.actor("b"); log.actor("c");
  log.message("1", "a", "b", body, Date.now() - 2); log.message("2", "b", "a", "reply", Date.now() - 1); log.message("3", "a", "c", "other");
  const runtime = log.runtime();
  const live = runtime.snapshot().evidence.find(e => e.truncated)!;
  expect(live.body!.length).toBeLessThan(300);
  expect(runtime.messages!({ actorId: id("a"), peerId: id("b") })!.map(m => m.body)).toEqual(["reply", body]);
  expect(runtime.messages!({ actorId: id("a"), limit: 1 })!.map(m => m.body)).toEqual(["other"]);
});

it("skips a malformed entry and keeps reading", () => {
  const log = connector();
  log.actor("a"); log.actor("b");
  const runtime = log.runtime();
  log.append("actor", "broken", { name: "", backend: "x", rawState: "y" }); log.append("message", "m", { from: "a", to: "nobody", body: "x" }); log.append("later", "kind", {});
  log.message("1", "a", "b", "good"); runtime.refresh();
  expect(runtime.snapshot().actors).toHaveLength(2);
  expect(runtime.snapshot().evidence.map(e => e.body)).toEqual(["good"]);
});

it("takes the current state again after compaction passed its position or the log was rebuilt", () => {
  const log = connector();
  log.actor("a"); log.actor("b"); log.message("1", "a", "b", "kept");
  const runtime = log.runtime();
  for (let i = 0; i < 20; i++) log.actor("a", `s${i}`);
  log.prune("DELETE FROM entries WHERE seq < 20 AND seq NOT IN (SELECT seq FROM current)"); log.meta("floor", "19");
  runtime.refresh();
  expect(runtime.snapshot().actors.find(a => a.externalId === "a")!.rawState).toBe("s19");
  log.prune("DELETE FROM entries; DELETE FROM current"); log.meta("epoch", "two"); log.actor("c"); runtime.refresh();
  expect(runtime.snapshot().actors.map(a => a.externalId)).toEqual(["c"]);
  expect(runtime.snapshot().evidence).toEqual([]);
});

it("separates an unreadable log from an empty one", () => {
  const log = connector();
  log.actor("a");
  let clock = Date.now();
  const runtime = log.runtime({ now: () => clock });
  expect(runtime.messages!({ actorId: id("a") })).toEqual([]);
  clock += 600_000; runtime.refresh();
  expect(runtime.snapshot().sources).toMatchObject([{ state: "stale", problem: "source_stale" }]);
  const missing = createOrreryRuntime({ sources: [{ id: "s", hostId: "h", path: "/nonexistent/log.sqlite3", format: "orrery-log-v1" }] });
  cleanups.push(() => missing.close());
  expect(missing.snapshot().sources).toMatchObject([{ state: "unobservable", problem: "source_missing" }]);
  expect(missing.messages!({ actorId: id("a") })).toBeNull();
});

it("opens a log whose writer has stopped", () => {
  const log = connector();
  log.actor("a"); log.close();
  expect(fs.existsSync(`${log.file}-wal`)).toBe(false);
  expect(log.runtime().snapshot().actors).toHaveLength(1);
  log.open("one");
});

async function read(url: string, count: number, last?: string): Promise<{ id: string; event: string; data: any }[]> {
  return new Promise((resolve, reject) => {
    let text = "";
    const request = http.get(url, { headers: last ? { "Last-Event-ID": last } : {} }, response => {
      response.on("data", chunk => {
        text += chunk;
        const events = text.split("\n\n").slice(0, -1).filter(block => block.startsWith("id:"));
        if (events.length < count) return;
        request.destroy();
        resolve(events.map(block => Object.fromEntries(block.split("\n").map(line => { const i = line.indexOf(": "); return [line.slice(0, i), line.slice(i + 2)]; })) as any)
          .map(e => ({ ...e, data: JSON.parse(e.data) })));
      });
    });
    request.on("error", error => { if ((error as NodeJS.ErrnoException).code !== "ECONNRESET") reject(error); });
  });
}

it("continues a broken stream from the reader's position, without repeating or losing a message", async () => {
  const log = connector();
  log.actor("a"); log.actor("b");
  const runtime = log.runtime(), api = createOrreryApi(runtime);
  const server = http.createServer((req, res) => { if (!api.handle(req, res)) { res.statusCode = 404; res.end(); } });
  api.attach(server);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  cleanups.push(() => { server.close(); });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/orrery`;
  const [first] = await read(`${base}/events?changes=1`, 1);
  expect(first!.event).toBe("snapshot");
  log.message("1", "a", "b", "while away"); runtime.refresh();
  log.message("2", "b", "a", "also"); runtime.refresh();
  const missed = await read(`${base}/events?changes=1`, 2, first!.id);
  expect(missed.map(e => [e.event, e.data.ops[0].item.body])).toEqual([["delta", "while away"], ["delta", "also"]]);
  const [other] = await read(`${base}/events?changes=1`, 1, "another-server:7");
  expect(other!.event).toBe("snapshot");
  const messages = await (await fetch(`${base}/messages?actor=${encodeURIComponent(id("a"))}&peer=${encodeURIComponent(id("b"))}`)).json();
  expect(messages.messages.map((m: { body: string }) => m.body)).toEqual(["also", "while away"]);
  expect((await fetch(`${base}/messages`)).status).toBe(400);
  expect((await fetch(`${base}/messages?actor=x`, { headers: { Origin: "http://evil.example" } })).status).toBe(403);
});
