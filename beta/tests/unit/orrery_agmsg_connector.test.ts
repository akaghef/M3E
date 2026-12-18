import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { writeFakeAgmsg } from "../helpers/fake_agmsg.cjs";
import { createOrreryRuntime } from "../../src/node/orrery_runtime";
import { agmsgDevice, agmsgOrreryOptionsFromEnv, agmsgSentAt, projectAgmsgSnapshot, runAgmsgOrreryCycle, startAgmsgOrreryConnector, type AgmsgMessage } from "../../src/node/agmsg_orrery_connector";
import { formatOrreryRelationEdgeLabel, formatOrreryRelationEvidence, validateOrrerySnapshot } from "../../src/shared/orrery_observation";

const roots: string[] = [];
const stops: Array<() => void> = [];
const fixture = path.join(__dirname, "../fixtures/agmsg_exchange.jsonl");
const observations = path.join(__dirname, "../fixtures/agmsg_exchange_observations.jsonl");
afterEach(() => { stops.splice(0).forEach((stop) => stop()); roots.splice(0).forEach((root) => fs.rmSync(root, { recursive: true, force: true })); });

function temp(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "agmsg-orrery-"));
  roots.push(root);
  return root;
}

function calls(file: string): string[][] {
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line) as string[]);
}

function install(root: string, messages: string, observationText?: string | null) {
  const storeDir = path.join(root, "store");
  fs.mkdirSync(storeDir, { recursive: true });
  const messagesPath = path.join(storeDir, "messages.jsonl");
  const callLog = path.join(root, "api.log");
  const forbiddenLog = path.join(root, "forbidden.log");
  fs.writeFileSync(messagesPath, messages.endsWith("\n") ? messages : `${messages}\n`);
  const observationsPath = typeof observationText === "string" ? path.join(storeDir, "observations.jsonl") : undefined;
  if (observationsPath) fs.writeFileSync(observationsPath, observationText.endsWith("\n") || observationText === "" ? observationText : `${observationText}\n`);
  const agmsg = path.join(root, "agmsg");
  const { bin } = writeFakeAgmsg({ root: agmsg, messagesPath, observationsPath, callLog, forbiddenLog, storeDir });
  const previous = process.env.PATH;
  process.env.PATH = `${bin}${path.delimiter}${previous ?? ""}`;
  return { agmsg, messagesPath, observationsPath, callLog, forbiddenLog, storeDir, restore: () => { process.env.PATH = previous; } };
}

function messageCalls(file: string): string[][] {
  return calls(file).filter((argv) => argv[3] === "messages");
}

describe("agmsg connector", () => {
  it("joins observations by id, keeps arrival on this device, and reads UUIDv7 send time", () => {
    const root = temp();
    const installed = install(root, fs.readFileSync(fixture, "utf8"), fs.readFileSync(observations, "utf8"));
    const snapshotPath = path.join(root, "snapshot.json");
    try {
      const result = runAgmsgOrreryCycle({ agmsgDir: installed.agmsg, teams: ["exchange"], snapshotPath, thisDevice: "mac", now: () => new Date("2026-12-18T01:00:00.000Z") });
      expect(result.messageCount).toBe(6);
      const snapshot = validateOrrerySnapshot(JSON.parse(fs.readFileSync(snapshotPath, "utf8")));
      expect(snapshot.sources.map((source) => source.hostId).sort()).toEqual(["mac", "mini", "unknown", "win"]);
      const hostOf = (name: string) => snapshot.actors.filter((actor) => actor.name === name).map((actor) => actor.provenance.hostId).sort();
      expect(hostOf("alpha")).toEqual(["mac"]);
      expect(hostOf("beta")).toEqual(["win"]);
      expect(hostOf("gamma")).toEqual(["mini"]);
      expect(hostOf("delta")).toEqual(["unknown"]);
      expect(hostOf("epsilon")).toEqual(["unknown"]);
      for (const actor of snapshot.actors) {
        expect(actor).toMatchObject({ backend: "agmsg", observationState: "observed", mailPrincipalRef: `exchange/${actor.name}` });
        expect(actor.lifecycleState).toBeUndefined();
      }
      const evidence = (id: string) => snapshot.evidence.find((item) => item.id === `agmsg:exchange:${id}`)!;
      expect(evidence("m2").arrivedAt).toBeUndefined();
      expect(evidence("m2").readAt).toBeUndefined();
      expect(evidence("m1").arrivedAt).toBeUndefined();
      expect(evidence("m4")).toMatchObject({ arrivedAt: "2026-12-18T00:00:07.000Z", readAt: "2026-12-18T00:00:08.000Z" });
      expect(evidence("m3").arrivedAt).toBe("2026-12-18T00:00:05.400Z");
      expect(evidence("m3").readAt).toBeUndefined();
      expect(evidence("m5").arrivedAt).toBeUndefined();
      expect(evidence("m5").sentAt).toBe("2026-12-18T00:00:10.000Z");
      const clock = evidence("01a28672-f022-7000-8000-000000000006");
      expect(clock.sentAt).toBe("2026-12-18T00:00:09.250Z");
      expect(clock.arrivedAt).toBeUndefined();
      const cross = snapshot.relations.find((relation) => relation.evidenceIds.length === 2)!;
      const display = { now: new Date("2026-12-18T12:00:00.000Z"), timeZone: "Asia/Tokyo" };
      const text = formatOrreryRelationEvidence(snapshot, cross, display);
      expect(text.indexOf("sent 09:00:00.000")).toBeLessThan(text.indexOf("sent 09:00:02.000"));
      expect(text.indexOf("hand-off 5.0s")).toBeLessThan(text.indexOf("hand-off 3.0s"));
      expect(text).toContain("first");
      expect(text).toContain("second");
      expect(text).not.toContain("[to ");
      expect(text).not.toContain("arrived");
      expect(text).not.toContain("m1");
      expect(text).not.toContain("m2");
      expect(text).not.toContain("2026-12-18T");
      expect(formatOrreryRelationEdgeLabel(snapshot, cross, display)).toBe("2 messages · latest 09:00:02.000 · 3.0s");
      const reader = createOrreryRuntime({ sources: [{ id: "agmsg", hostId: "file", path: snapshotPath, format: "orrery-v1" }], now: () => Date.parse("2026-12-18T01:00:01.000Z") });
      expect(reader.snapshot().sources.map((source) => source.hostId).sort()).toEqual(["mac", "mini", "unknown", "win"]);
      reader.close();
      expect(fs.existsSync(installed.forbiddenLog)).toBe(false);
    } finally { installed.restore(); }
  });

  it("lets an explicit device field override the route prefix and does not invent one", () => {
    const at = "2026-12-18T00:00:00.000Z";
    const base = { team: "exchange", at, type: "message_sent" as const };
    const overridden = projectAgmsgSnapshot([{ ...base, id: "c1", from: "alpha", to: "beta", body: "[to win:other/someone from mac]\nno", from_device: "mini", to_device: "mac" }], "agmsg", at);
    expect(overridden.actors.find((actor) => actor.name === "alpha")?.provenance.hostId).toBe("mini");
    expect(overridden.actors.find((actor) => actor.name === "beta")?.provenance.hostId).toBe("mac");
    expect(overridden.actors.map((actor) => actor.name).sort()).toEqual(["alpha", "beta"]);
    const invalid = projectAgmsgSnapshot([{ ...base, id: "c2", from: "alpha", to: "beta", body: "[to win:exchange/beta from mac]\nno", from_device: "not a device" }], "agmsg", at);
    expect(invalid.actors.find((actor) => actor.name === "alpha")?.provenance.hostId).toBe("unknown");
    expect(invalid.actors.find((actor) => actor.name === "beta")?.provenance.hostId).toBe("win");
    const undated = projectAgmsgSnapshot([{ ...base, id: "c3", from: "alpha", to: "beta", body: "plain", to_device: "mac", arrived_at: "yesterday" } as AgmsgMessage], "agmsg", at, "mac");
    expect(undated.evidence[0].arrivedAt).toBeUndefined();
    const here = projectAgmsgSnapshot([{ ...base, id: "c4", from: "alpha", to: "beta", body: "plain", to_device: "mac", arrived_at: "2026-12-18T00:00:03.000Z", read_at: "2026-12-18T00:00:04.000Z" }], "agmsg", at, "mac");
    expect(here.evidence[0]).toMatchObject({ arrivedAt: "2026-12-18T00:00:03.000Z", readAt: "2026-12-18T00:00:04.000Z" });
    const elsewhere = projectAgmsgSnapshot([{ ...base, id: "c5", from: "alpha", to: "beta", body: "plain", to_device: "win", arrived_at: "2026-12-18T00:00:03.000Z", read_at: "2026-12-18T00:00:04.000Z" }], "agmsg", at, "mac");
    expect(elsewhere.evidence[0].arrivedAt).toBeUndefined();
    expect(elsewhere.evidence[0].readAt).toBeUndefined();
    expect(agmsgSentAt("01a28672-f022-7000-8000-000000000006", "2026-12-18T00:00:09.000Z")).toBe("2026-12-18T00:00:09.250Z");
    expect(agmsgSentAt("m1", at)).toBe(at);
    expect(agmsgDevice(undefined, undefined)).toBe("unknown");
  });

  it("requests one bounded message page after a message is appended", () => {
    const root = temp();
    const history = Array.from({ length: 100 }, (_, index) => JSON.stringify({ id: `h${index + 1}`, team: "page", from: "alpha", to: "beta", at: new Date(Date.parse("2026-12-18T00:00:00.000Z") + index * 1000).toISOString(), body: "history", type: "message_sent" }));
    const installed = install(root, history.join("\n"), "");
    const snapshotPath = path.join(root, "snapshot.json");
    const options = { agmsgDir: installed.agmsg, teams: ["page"], snapshotPath, pageSize: 32, thisDevice: "mac", now: () => new Date("2026-12-18T02:00:00.000Z") };
    try {
      runAgmsgOrreryCycle(options);
      const first = messageCalls(installed.callLog);
      expect(first).toHaveLength(4);
      expect(first.every((argv) => argv[argv.indexOf("--limit") + 1] === "32")).toBe(true);
      fs.appendFileSync(installed.messagesPath, `${JSON.stringify({ id: "h101", team: "page", from: "alpha", to: "beta", at: "2026-12-18T00:02:00.000Z", body: "new", type: "message_sent" })}\n`);
      fs.writeFileSync(installed.callLog, "");
      runAgmsgOrreryCycle({ ...options, now: () => new Date("2026-12-18T02:00:01.000Z") });
      const second = calls(installed.callLog);
      const secondMessages = second.filter((argv) => argv[3] === "messages");
      expect(secondMessages).toHaveLength(1);
      expect(secondMessages[0]).not.toContain("--before-id");
      expect(secondMessages[0][secondMessages[0].indexOf("--limit") + 1]).toBe("32");
      expect(second.some((argv) => argv.includes("--before-id"))).toBe(false);
      expect(JSON.parse(fs.readFileSync(snapshotPath, "utf8")).evidence.map((item: { id: string }) => item.id)).toContain("agmsg:page:h101");
      expect(fs.existsSync(installed.forbiddenLog)).toBe(false);
    } finally { installed.restore(); }
  });

  it("still projects route devices when the observations resource is missing", () => {
    const root = temp();
    const lines = [
      JSON.stringify({ id: "p1", team: "exchange", from: "alpha", to: "beta", at: "2026-12-18T00:00:00.000Z", body: "[to win:exchange/beta from mac]\nprefix", type: "message_sent" }),
      JSON.stringify({ id: "p2", team: "exchange", from: "gamma", to: "alpha", at: "2026-12-18T00:00:01.000Z", body: "fields only", type: "message_sent" }),
    ];
    const installed = install(root, lines.join("\n"));
    const snapshotPath = path.join(root, "snapshot.json");
    try {
      const result = runAgmsgOrreryCycle({ agmsgDir: installed.agmsg, teams: ["exchange"], snapshotPath, thisDevice: "mac", now: () => new Date("2026-12-18T01:00:00.000Z") });
      expect(result.wrote).toBe(true);
      const snapshot = validateOrrerySnapshot(JSON.parse(fs.readFileSync(snapshotPath, "utf8")));
      const hostOf = (name: string) => snapshot.actors.filter((actor) => actor.name === name).map((actor) => actor.provenance.hostId).sort();
      expect(hostOf("alpha")).toEqual(["mac", "unknown"]);
      expect(hostOf("beta")).toEqual(["win"]);
      expect(hostOf("gamma")).toEqual(["unknown"]);
      expect(snapshot.evidence.every((item) => item.arrivedAt === undefined && item.readAt === undefined)).toBe(true);
      expect(calls(installed.callLog).some((argv) => argv[3] === "observations")).toBe(true);
      expect(fs.existsSync(installed.forbiddenLog)).toBe(false);
    } finally { installed.restore(); }
  });

  it("adds readAt later by querying the unread id, without rereading message history", () => {
    const root = temp();
    const message = { id: "late", team: "exchange", from: "beta", to: "alpha", at: "2026-12-18T00:00:05.000Z", body: "[to mac:exchange/alpha from win]\nlater", type: "message_sent" };
    const installed = install(root, JSON.stringify(message), JSON.stringify({ id: "late", from_device: "win", to_device: "mac", arrived_at: "2026-12-18T00:00:05.500Z", read_at: null }));
    const snapshotPath = path.join(root, "snapshot.json");
    const options = { agmsgDir: installed.agmsg, teams: ["exchange"], snapshotPath, thisDevice: "mac", now: () => new Date("2026-12-18T03:00:00.000Z") };
    try {
      runAgmsgOrreryCycle(options);
      const first = validateOrrerySnapshot(JSON.parse(fs.readFileSync(snapshotPath, "utf8")));
      expect(first.evidence).toHaveLength(1);
      expect(first.evidence[0].arrivedAt).toBe("2026-12-18T00:00:05.500Z");
      expect(first.evidence[0].readAt).toBeUndefined();
      fs.writeFileSync(installed.observationsPath!, `${JSON.stringify({ id: "late", from_device: "win", to_device: "mac", arrived_at: "2026-12-18T00:00:05.500Z", read_at: "2026-12-18T00:00:06.000Z" })}\n`);
      fs.writeFileSync(installed.callLog, "");
      runAgmsgOrreryCycle({ ...options, now: () => new Date("2026-12-18T03:00:01.000Z") });
      const secondCalls = calls(installed.callLog);
      const messages = secondCalls.filter((argv) => argv[3] === "messages");
      const observed = secondCalls.filter((argv) => argv[3] === "observations");
      expect(messages).toHaveLength(1);
      expect(messages[0]).not.toContain("--before-id");
      expect(observed).toEqual([["get", "teams", "exchange", "observations", "--id", "late"]]);
      const second = validateOrrerySnapshot(JSON.parse(fs.readFileSync(snapshotPath, "utf8")));
      expect(second.evidence).toHaveLength(1);
      expect(second.evidence[0].readAt).toBe("2026-12-18T00:00:06.000Z");
    } finally { installed.restore(); }
  });

  it("keeps a window of recent messages and reads only the pages that fill it", () => {
    const root = temp();
    const total = 5_000;
    const limit = 200;
    const pageSize = 32;
    const oldest = total - limit;
    const history = Array.from({ length: total }, (_, index) => JSON.stringify({
      id: `w${index}`, team: "page", from: index === oldest ? "gamma" : "alpha", to: index === oldest ? "delta" : "beta",
      at: new Date(Date.parse("2026-12-18T00:00:00.000Z") + index * 1000).toISOString(),
      body: index === oldest ? "edge-only" : "history", type: "message_sent",
    }));
    const installed = install(root, history.join("\n"));
    const snapshotPath = path.join(root, "snapshot.json");
    const options = { agmsgDir: installed.agmsg, teams: ["page"], snapshotPath, pageSize, window: limit, now: () => new Date("2026-12-18T04:00:00.000Z") };
    try {
      runAgmsgOrreryCycle(options);
      const first = messageCalls(installed.callLog);
      expect(first).toHaveLength(Math.ceil(limit / pageSize));
      expect(first.every((argv) => argv[argv.indexOf("--limit") + 1] === String(pageSize))).toBe(true);
      expect(first.filter((argv) => argv.includes("--before-id"))).toHaveLength(Math.ceil(limit / pageSize) - 1);
      const snapshot = validateOrrerySnapshot(JSON.parse(fs.readFileSync(snapshotPath, "utf8")));
      const ids = snapshot.evidence.map((item) => item.id);
      expect(ids).toHaveLength(limit);
      expect(ids[0]).toBe(`agmsg:page:w${oldest}`);
      expect(ids[ids.length - 1]).toBe(`agmsg:page:w${total - 1}`);
      expect(fs.statSync(snapshotPath).size).toBeLessThan(1024 * 1024);
      expect(snapshot.actors.map((actor) => actor.name).sort()).toEqual(["alpha", "beta", "delta", "gamma"]);
      expect(snapshot.relations).toHaveLength(2);
      const state = JSON.parse(fs.readFileSync(`${snapshotPath}.state.json`, "utf8")) as { teams: { page: { records: { id: string }[] } } };
      expect(state.teams.page.records).toHaveLength(limit);
      fs.appendFileSync(installed.messagesPath, `${JSON.stringify({ id: "w5000", team: "page", from: "alpha", to: "beta", at: "2026-12-18T02:00:00.000Z", body: "newer", type: "message_sent" })}\n`);
      fs.writeFileSync(installed.callLog, "");
      runAgmsgOrreryCycle({ ...options, now: () => new Date("2026-12-18T04:00:01.000Z") });
      const second = messageCalls(installed.callLog);
      expect(second).toHaveLength(1);
      expect(second[0]).not.toContain("--before-id");
      const next = validateOrrerySnapshot(JSON.parse(fs.readFileSync(snapshotPath, "utf8")));
      const nextIds = next.evidence.map((item) => item.id);
      expect(nextIds).toHaveLength(limit);
      expect(nextIds).not.toContain(`agmsg:page:w${oldest}`);
      expect(nextIds).toContain("agmsg:page:w5000");
      expect(next.actors.map((actor) => actor.name).sort()).toEqual(["alpha", "beta"]);
      expect(next.relations).toHaveLength(1);
      expect(next.relations[0].evidenceIds).not.toContain(`agmsg:page:w${oldest}`);
      expect(fs.statSync(snapshotPath).size).toBeLessThan(1024 * 1024);
      expect(fs.existsSync(installed.forbiddenLog)).toBe(false);
    } finally { installed.restore(); }
  });

  it("cuts a snapshot body to 2000 characters and leaves the agmsg message whole", () => {
    const root = temp();
    const prefix = "[to win:exchange/beta from mac]\n";
    const full = prefix + "a".repeat(10_000 - prefix.length);
    const exact = prefix + "b".repeat(2_000 - prefix.length);
    const lines = [
      JSON.stringify({ id: "long", team: "exchange", from: "alpha", to: "beta", at: "2026-12-18T00:00:00.000Z", body: full, type: "message_sent" }),
      JSON.stringify({ id: "exact", team: "exchange", from: "alpha", to: "beta", at: "2026-12-18T00:00:01.000Z", body: exact, type: "message_sent" }),
    ];
    const installed = install(root, lines.join("\n"));
    const snapshotPath = path.join(root, "snapshot.json");
    const stored = fs.readFileSync(installed.messagesPath, "utf8");
    try {
      runAgmsgOrreryCycle({ agmsgDir: installed.agmsg, teams: ["exchange"], snapshotPath, now: () => new Date("2026-12-18T04:00:00.000Z") });
      expect(fs.readFileSync(installed.messagesPath, "utf8")).toBe(stored);
      const mailbox = stored.trim().split("\n").map((line) => JSON.parse(line) as { id: string; body: string });
      expect(mailbox.find((message) => message.id === "long")?.body).toBe(full);
      expect(mailbox.find((message) => message.id === "long")?.body).toHaveLength(10_000);
      const snapshot = validateOrrerySnapshot(JSON.parse(fs.readFileSync(snapshotPath, "utf8")));
      const cut = snapshot.evidence.find((item) => item.id === "agmsg:exchange:long")!;
      expect(cut.body).toHaveLength(2_000);
      expect(cut.body?.endsWith("[cut]")).toBe(true);
      expect(cut.body?.startsWith(prefix)).toBe(true);
      expect(cut.body).toBe(`${full.slice(0, 2_000 - "[cut]".length)}[cut]`);
      const hostOf = (name: string) => snapshot.actors.filter((actor) => actor.name === name).map((actor) => actor.provenance.hostId).sort();
      expect(hostOf("alpha")).toEqual(["mac"]);
      expect(hostOf("beta")).toEqual(["win"]);
      expect(snapshot.evidence.find((item) => item.id === "agmsg:exchange:exact")?.body).toBe(exact);
      const state = JSON.parse(fs.readFileSync(`${snapshotPath}.state.json`, "utf8")) as { teams: { exchange: { records: { id: string; body: string }[] } } };
      expect(state.teams.exchange.records.find((record) => record.id === "long")?.body).toBe(cut.body);
    } finally { installed.restore(); }
  });

  it("reads M3E_AGMSG_WINDOW and falls back outside 20..1000", () => {
    const base = { M3E_AGMSG_DIR: "/tmp/agmsg", M3E_AGMSG_TEAMS: "exchange", M3E_AGMSG_SNAPSHOT: "/tmp/snapshot.json", M3E_AGMSG_ONCE: "1" };
    expect(agmsgOrreryOptionsFromEnv(base).window).toBe(200);
    expect(agmsgOrreryOptionsFromEnv({ ...base, M3E_AGMSG_WINDOW: "20" }).window).toBe(20);
    expect(agmsgOrreryOptionsFromEnv({ ...base, M3E_AGMSG_WINDOW: "1000" }).window).toBe(1000);
    expect(agmsgOrreryOptionsFromEnv({ ...base, M3E_AGMSG_WINDOW: "19" }).window).toBe(200);
    expect(agmsgOrreryOptionsFromEnv({ ...base, M3E_AGMSG_WINDOW: "1001" }).window).toBe(200);
    expect(agmsgOrreryOptionsFromEnv({ ...base, M3E_AGMSG_WINDOW: "nope" }).window).toBe(200);
  });

  it("stays within three api.sh calls across 60s of idle, then a store write arrives within 1s", async () => {
    const root = temp();
    const seed = { id: "live1", team: "exchange", from: "alpha", to: "beta", at: "2026-12-18T00:00:00.000Z", body: "[to win:exchange/beta from mac]\nseed", type: "message_sent" };
    const observation = { id: "live1", from_device: "mac", to_device: "win", arrived_at: null, read_at: null };
    const installed = install(root, JSON.stringify(seed), JSON.stringify(observation));
    const snapshotPath = path.join(root, "snapshot.json");
    const started = Date.now();
    const connector = startAgmsgOrreryConnector({ agmsgDir: installed.agmsg, teams: ["exchange"], snapshotPath, storeDir: installed.storeDir, thisDevice: "mac", safetyMs: 45_000 });
    stops.push(connector.stop);
    try {
      await new Promise((resolve) => setTimeout(resolve, 400));
      fs.writeFileSync(path.join(installed.storeDir, "noise-shm"), "ignored");
      while (Date.now() - started < 60_000) {
        await new Promise((resolve) => setTimeout(resolve, Math.max(1, Math.min(50, 60_000 - (Date.now() - started)))));
      }
      expect(Date.now() - started).toBeGreaterThanOrEqual(60_000);
      expect(calls(installed.callLog).length).toBeLessThanOrEqual(3);
      const next = { id: "live2", team: "exchange", from: "beta", to: "alpha", at: "2026-12-18T00:00:01.000Z", body: "[to mac:exchange/alpha from win]\nsoon", type: "message_sent" };
      const wroteAt = Date.now();
      fs.appendFileSync(installed.messagesPath, `${JSON.stringify(next)}\n`);
      fs.writeFileSync(path.join(installed.storeDir, "wake"), "1");
      let seen = false;
      while (Date.now() - wroteAt < 1000) {
        if (fs.existsSync(snapshotPath) && fs.readFileSync(snapshotPath, "utf8").includes("agmsg:exchange:live2")) { seen = true; break; }
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      expect(seen).toBe(true);
      expect(Date.now() - wroteAt).toBeLessThan(1000);
      expect(fs.existsSync(installed.forbiddenLog)).toBe(false);
    } finally { installed.restore(); }
  }, 90_000);
});
