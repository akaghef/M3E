import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { writeFakeAgmsg } from "../helpers/fake_agmsg.cjs";
import { createOrreryRuntime } from "../../src/node/orrery_runtime";
import { agmsgDevice, projectAgmsgSnapshot, runAgmsgOrreryCycle, startAgmsgOrreryConnector, type AgmsgMessage } from "../../src/node/agmsg_orrery_connector";
import { formatOrreryRelationEvidence, validateOrrerySnapshot } from "../../src/shared/orrery_observation";

const roots: string[] = [];
const stops: Array<() => void> = [];
const fixture = path.join(__dirname, "../fixtures/agmsg_exchange.jsonl");
afterEach(() => { stops.splice(0).forEach((stop) => stop()); roots.splice(0).forEach((root) => fs.rmSync(root, { recursive: true, force: true })); });

function temp(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "agmsg-orrery-"));
  roots.push(root);
  return root;
}

function calls(file: string): string[][] {
  return fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line) as string[]);
}

function install(root: string, messages: string) {
  const messagesPath = path.join(root, "messages.jsonl");
  const callLog = path.join(root, "api.log");
  const forbiddenLog = path.join(root, "forbidden.log");
  fs.writeFileSync(messagesPath, messages.endsWith("\n") ? messages : `${messages}\n`);
  const agmsg = path.join(root, "agmsg");
  const { bin } = writeFakeAgmsg({ root: agmsg, messagesPath, callLog, forbiddenLog });
  const previous = process.env.PATH;
  process.env.PATH = `${bin}${path.delimiter}${previous ?? ""}`;
  return { agmsg, messagesPath, callLog, forbiddenLog, restore: () => { process.env.PATH = previous; } };
}

describe("agmsg connector", () => {
  it("projects the fixture without guessing devices or times", () => {
    const root = temp();
    const installed = install(root, fs.readFileSync(fixture, "utf8"));
    const snapshotPath = path.join(root, "snapshot.json");
    try {
      const result = runAgmsgOrreryCycle({ agmsgDir: installed.agmsg, teams: ["exchange"], snapshotPath, now: () => new Date("2026-12-18T01:00:00.000Z") });
      expect(result.messageCount).toBe(5);
      const snapshot = validateOrrerySnapshot(JSON.parse(fs.readFileSync(snapshotPath, "utf8")));
      expect(new Set(snapshot.sources.map((source) => source.id))).toEqual(new Set(["agmsg"]));
      expect(snapshot.sources.map((source) => source.hostId).sort()).toEqual(["mac", "mini", "unknown", "win"]);
      const hostOf = (name: string) => snapshot.actors.find((actor) => actor.name === name)?.provenance.hostId;
      expect(hostOf("alpha")).toBe("mac");
      expect(hostOf("beta")).toBe("win");
      expect(hostOf("gamma")).toBe("mini");
      expect(hostOf("delta")).toBe("unknown");
      expect(hostOf("epsilon")).toBe("unknown");
      for (const actor of snapshot.actors) {
        expect(actor).toMatchObject({ backend: "agmsg", observationState: "observed", mailPrincipalRef: `exchange/${actor.name}` });
        expect(actor.lifecycleState).toBeUndefined();
      }
      const cross = snapshot.relations.find((relation) => relation.evidenceIds.length === 2)!;
      const ends = [cross.sourceActorId, cross.targetActorId].map((id) => snapshot.actors.find((actor) => actor.id === id)!.provenance.hostId);
      expect(new Set(ends)).toEqual(new Set(["mac", "win"]));
      const timed = snapshot.evidence.find((item) => item.id === "agmsg:exchange:m2")!;
      expect(timed.arrivedAt).toBe("2026-12-18T00:00:03.000Z");
      expect(timed.readAt).toBe("2026-12-18T00:00:04.000Z");
      const plain = snapshot.evidence.find((item) => item.id === "agmsg:exchange:m5")!;
      expect(plain.sentAt).toBe("2026-12-18T00:00:10.000Z");
      expect(plain.arrivedAt).toBeUndefined();
      expect(plain.readAt).toBeUndefined();
      const text = formatOrreryRelationEvidence(snapshot, cross);
      expect(text.indexOf("sent 2026-12-18T00:00:00.000Z")).toBeLessThan(text.indexOf("sent 2026-12-18T00:00:02.000Z"));
      expect(text).toContain("arrived 2026-12-18T00:00:03.000Z");
      expect(text).toContain("read 2026-12-18T00:00:04.000Z");
      expect(text.indexOf("reply interval 5s")).toBeLessThan(text.indexOf("reply interval 3s"));
      const reader = createOrreryRuntime({ sources: [{ id: "agmsg", hostId: "file", path: snapshotPath, format: "orrery-v1" }], now: () => Date.parse("2026-12-18T01:00:01.000Z") });
      expect(reader.snapshot().relations.some((relation) => new Set(relation.evidenceIds).size > 0)).toBe(true);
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
    const undated = projectAgmsgSnapshot([{ ...base, id: "c3", from: "alpha", to: "beta", body: "plain", arrived_at: "yesterday" } as AgmsgMessage], "agmsg", at);
    expect(undated.evidence[0].arrivedAt).toBeUndefined();
    expect(agmsgDevice(undefined, undefined)).toBe("unknown");
  });

  it("requests one bounded page after a message is appended", () => {
    const root = temp();
    const history = Array.from({ length: 100 }, (_, index) => JSON.stringify({ id: `h${index + 1}`, team: "page", from: "alpha", to: "beta", at: new Date(Date.parse("2026-12-18T00:00:00.000Z") + index * 1000).toISOString(), body: "history", type: "message_sent" }));
    const installed = install(root, history.join("\n"));
    const snapshotPath = path.join(root, "snapshot.json");
    const options = { agmsgDir: installed.agmsg, teams: ["page"], snapshotPath, pageSize: 32, now: () => new Date("2026-12-18T02:00:00.000Z") };
    try {
      runAgmsgOrreryCycle(options);
      const first = calls(installed.callLog);
      expect(first).toHaveLength(4);
      expect(first.every((argv) => argv[argv.indexOf("--limit") + 1] === "32")).toBe(true);
      fs.appendFileSync(installed.messagesPath, `${JSON.stringify({ id: "h101", team: "page", from: "alpha", to: "beta", at: "2026-12-18T00:02:00.000Z", body: "new", type: "message_sent" })}\n`);
      fs.writeFileSync(installed.callLog, "");
      runAgmsgOrreryCycle({ ...options, now: () => new Date("2026-12-18T02:00:01.000Z") });
      const second = calls(installed.callLog);
      expect(second).toHaveLength(1);
      expect(second[0].slice(0, 4)).toEqual(["get", "teams", "page", "messages"]);
      expect(second[0][second[0].indexOf("--limit") + 1]).toBe("32");
      expect(Number(second[0][second[0].indexOf("--limit") + 1])).toBeLessThan(101);
      expect(JSON.parse(fs.readFileSync(snapshotPath, "utf8")).evidence.map((item: { id: string }) => item.id)).toContain("agmsg:page:h101");
      expect(fs.existsSync(installed.forbiddenLog)).toBe(false);
    } finally { installed.restore(); }
  });

  it("sees an appended message within 1s and never calls the cursor-moving tools", async () => {
    const root = temp();
    const installed = install(root, JSON.stringify({ id: "live1", team: "exchange", from: "alpha", to: "beta", at: "2026-12-18T00:00:00.000Z", body: "[to win:exchange/beta from mac]\nseed", type: "message_sent" }));
    const snapshotPath = path.join(root, "snapshot.json");
    const connector = startAgmsgOrreryConnector({ agmsgDir: installed.agmsg, teams: ["exchange"], snapshotPath, pollMs: 100 });
    stops.push(connector.stop);
    try {
      fs.appendFileSync(installed.messagesPath, `${JSON.stringify({ id: "live2", team: "exchange", from: "beta", to: "alpha", at: "2026-12-18T00:00:01.000Z", body: "[to mac:exchange/alpha from win]\nsoon", type: "message_sent" })}\n`);
      const started = Date.now();
      let seen = false;
      while (Date.now() - started < 1000) {
        if (fs.existsSync(snapshotPath) && fs.readFileSync(snapshotPath, "utf8").includes("agmsg:exchange:live2")) { seen = true; break; }
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      expect(seen).toBe(true);
      expect(Date.now() - started).toBeLessThan(1000);
      expect(fs.existsSync(installed.forbiddenLog)).toBe(false);
    } finally { installed.restore(); }
  });
});
