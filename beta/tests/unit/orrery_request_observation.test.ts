import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NetworkProjection } from "../../src/browser/orrery_projection";
import { createOrreryRuntime } from "../../src/node/orrery_runtime";
import { OrreryCommandController } from "../../src/shared/orrery_commands";
import {
  adoptOrreryActor, formatOrreryRequestLine, normalizeCodexAppSnapshot, orreryActorId,
  reconcileOrreryRequests, reconcileOrrerySnapshot, selectOrreryRequestDisplay, validateOrrerySnapshot,
} from "../../src/shared/orrery_observation";
import { ORRERY_REQUEST_OBSERVATION_SCHEMA, ORRERY_SCHEMA, type OrreryActor, type OrreryRequestObservation, type OrrerySnapshot } from "../../src/shared/orrery_seam_interface";
import type { AppState, TreeNode } from "../../src/shared/types";

const at = "2026-12-31T00:00:00.000Z";
const later = "2026-12-31T00:00:02.000Z";
const earlier = "2026-12-31T00:00:01.000Z";
const roots: string[] = [];
const readers: ReturnType<typeof createOrreryRuntime>[] = [];
afterEach(() => { readers.splice(0).forEach((reader) => reader.close()); roots.splice(0).forEach((root) => fs.rmSync(root, { recursive: true, force: true })); vi.useRealTimers(); });

function actor(host: string, external: string, extra: Partial<OrreryActor> = {}): OrreryActor {
  return {
    id: orreryActorId("src", host, external), externalId: external, kind: "ai", name: extra.name ?? "same", backend: "codex",
    rawState: "idle", lifecycleState: "idle", observationState: "observed", lastActiveAt: at, capabilities: ["send"],
    provenance: { sourceId: "src", hostId: host, sourceRecordId: external, observedAt: at, revision: "1" }, ...extra,
    incarnation: extra.incarnation ?? "run1",
  };
}
function request(screen: OrreryActor, extra: Partial<OrreryRequestObservation> = {}): OrreryRequestObservation {
  return {
    schema: ORRERY_REQUEST_OBSERVATION_SCHEMA, id: extra.id ?? `${screen.externalId}-${extra.version ?? "2"}`, requestId: "req",
    version: "2", sourceId: "src", hostId: screen.provenance.hostId, externalId: screen.externalId, screenActorId: screen.id,
    status: "unresolved", delivery: "undelivered", acceptance: "unaccepted", termination: "open", verification: "unverified",
    application: "shown", effect: "reply", once: false, notice: "report", text: "question", observedAt: later, provenance: screen.provenance, ...extra,
  };
}
function snapshot(actors: OrreryActor[], requests: OrreryRequestObservation[], generatedAt = later): OrrerySnapshot {
  const hosts = [...new Set(actors.map((item) => item.provenance.hostId))];
  return validateOrrerySnapshot({
    schema: ORRERY_SCHEMA, revision: generatedAt, generatedAt,
    sources: hosts.map((hostId) => ({ id: "src", hostId, state: "connected", observedAt: generatedAt, revision: generatedAt })),
    actors, relations: [], evidence: [], attention: [], requests,
  });
}
function blankState(): AppState {
  const root: TreeNode = { id: "root", parentId: null, children: [], text: "map", collapsed: false, details: "", note: "", attributes: {}, link: "" };
  return { rootId: root.id, nodes: { [root.id]: root } };
}

describe("shared request observation", () => {
  it("follows version rather than arrival or array order and keeps the first acceptance", () => {
    const a = actor("host-a", "a");
    const low = request(a, { id: "low", version: "1", observedAt: later, status: "unresolved", application: "shown", acceptance: "rejected" });
    const high = request(a, { id: "high", version: "2", observedAt: earlier, status: "unresolved", acceptance: "unaccepted", verification: "unverified" });
    const accepted = request(a, { id: "accepted", version: "2", observedAt: earlier, acceptance: "accepted", operationId: "op-1" });
    const rejected = request(a, { id: "rejected", version: "2", observedAt: later, acceptance: "rejected", operationId: "op-1", verification: "unknown" });
    const forward = reconcileOrreryRequests([low, rejected, high, accepted]);
    const reverse = reconcileOrreryRequests([accepted, high, rejected, low]);
    expect(forward).toEqual(reverse);
    expect(forward).toHaveLength(1);
    expect(forward[0]).toMatchObject({ version: "2", acceptance: "accepted", verification: "unverified", status: "unresolved" });
    expect(formatOrreryRequestLine(forward[0])).not.toContain("completed");
  });

  it("ignores a stale unresolved snapshot and does not reopen a closed screen", () => {
    const a = actor("host-a", "a");
    const closed = reconcileOrreryRequests([request(a, { id: "close", termination: "closed", application: "shown", status: "unresolved" })]);
    expect(closed[0].application).toBe("hidden");
    const stale = request(a, { id: "stale", notice: "snapshot", status: "unresolved", application: "shown", observedAt: "2026-12-31T00:00:03.000Z", verification: "verified" });
    const kept = reconcileOrreryRequests([stale], closed);
    expect(kept[0]).toMatchObject({ application: "hidden", termination: "closed", verification: "unverified" });
    expect(selectOrreryRequestDisplay(snapshot([a], kept)).shown).toEqual([]);
  });

  it("closes lagging screens on restart and reconnect, and not on disconnect", () => {
    const a = actor("host-a", "a");
    const b = actor("host-b", "b", { name: "other" });
    const openA = request(a, { id: "a-open" });
    const openB = request(b, { id: "b-open" });
    const started = reconcileOrrerySnapshot(snapshot([a, b], [openA, openB]));
    const live = reconcileOrrerySnapshot(snapshot([a, b], [request(a, { id: "a-done", status: "resolved", application: "shown" }), openB], "2026-12-31T00:00:03.000Z"), started);
    expect(live.requests?.find((item) => item.screenActorId === b.id)?.application).toBe("shown");
    expect(live.actors.every((item) => item.lifecycleState === "idle")).toBe(true);
    const restarted = reconcileOrrerySnapshot(snapshot([a, b], [request(a, { id: "a-done", status: "resolved" }), openB]));
    expect(restarted.requests?.every((item) => item.application === "hidden")).toBe(true);
    const disconnected = { ...live, sources: live.sources.map((source) => ({ ...source, state: "unobservable" as const, problem: "source_unavailable" })), actors: live.actors.map((item) => ({ ...item, observationState: "unobservable" as const, lifecycleState: "unobservable" as const })) };
    const reconnected = reconcileOrrerySnapshot(snapshot([a, b], [request(a, { id: "a-done", status: "resolved" }), openB], "2026-12-31T00:00:04.000Z"), validateOrrerySnapshot(disconnected));
    expect(reconnected.requests?.find((item) => item.screenActorId === b.id)?.application).toBe("hidden");
    expect(reconnected.actors.every((item) => item.lifecycleState !== "completed")).toBe(true);
    const stillOpen = reconcileOrreryRequests([openA, openB], [], { restartOrReconnect: true });
    expect(stillOpen.every((item) => item.application === "shown")).toBe(true);
  });

  it("denies an ambiguous, stale, revoked, unread or unobservable actor and does not complete it", () => {
    const editor = actor("host-a", "a", { participation: "editor", authority: "current", registrationGeneration: "2" });
    const twin = actor("host-b", "b", { participation: "editor", authority: "current", registrationGeneration: "2" });
    const view = snapshot([editor, twin], []);
    expect(adoptOrreryActor(view, { name: "same" })).toEqual({ ok: false, reason: "ambiguous" });
    expect(adoptOrreryActor(view, { sourceId: "src", hostId: "host-b", externalId: "a" })).toMatchObject({ ok: false, reason: "unknown-actor" });
    expect(adoptOrreryActor(view, { sourceId: "src", hostId: "host-a", externalId: "a", registrationGeneration: "2" }).ok).toBe(true);
    expect(adoptOrreryActor(view, { sourceId: "src", hostId: "host-a", externalId: "a", registrationGeneration: "1" })).toEqual({ ok: false, reason: "stale-registration" });
    expect(adoptOrreryActor(snapshot([actor("host-a", "a", { participation: "reader" })], []), { sourceId: "src", hostId: "host-a", externalId: "a" })).toEqual({ ok: false, reason: "not-editor" });
    expect(adoptOrreryActor(snapshot([actor("host-a", "a", { participation: "mail-only", authority: "revoked" })], []), { sourceId: "src", hostId: "host-a", externalId: "a" })).toEqual({ ok: false, reason: "not-editor" });
    expect(adoptOrreryActor(snapshot([actor("host-a", "a", { authority: "unknown" })], []), { sourceId: "src", hostId: "host-a", externalId: "a" })).toEqual({ ok: false, reason: "revoked" });
    const gone = actor("host-a", "a", { observationState: "unobservable", lifecycleState: "unobservable" });
    expect(adoptOrreryActor(snapshot([gone], []), { sourceId: "src", hostId: "host-a", externalId: "a" })).toEqual({ ok: false, reason: "unobservable" });
    expect(gone.lifecycleState).toBe("unobservable");
  });

  it("does not turn unknown, unsupported, reply, dismiss or display into acceptance, verification or completion", () => {
    const a = actor("host-a", "a");
    const unsupported = reconcileOrreryRequests([request(a, { effect: "unsupported", once: true, status: "resolved", verification: "verified", acceptance: "accepted" })])[0];
    expect(unsupported).toMatchObject({ status: "unknown", verification: "unknown", acceptance: "unknown", once: false, effect: "unsupported" });
    expect(formatOrreryRequestLine(unsupported)).not.toMatch(/completed|verified|once|resolved/);
    const unknown = reconcileOrreryRequests([request(a, { effect: "unknown", once: true, status: "resolved", verification: "verified" })])[0];
    expect(unknown.verification).toBe("unknown");
    expect(unknown.once).toBe(false);
    for (const effect of ["reply", "dismiss", "display"] as const) {
      const folded = reconcileOrreryRequests([request(a, { id: effect, effect })])[0];
      expect(folded).toMatchObject({ effect, status: "unresolved", acceptance: "unaccepted", verification: "unverified" });
    }
    const claimed = reconcileOrreryRequests([request(a, { once: true, effect: "reply" })])[0];
    expect(formatOrreryRequestLine(claimed)).toContain("· once");
    expect(normalizeCodexAppSnapshot({ schema_version: 1, generated_at: at, runtimes: [] }, { id: "src", hostId: "host" }).requests).toBeUndefined();
  });

  it("rejects a request the source identity or effect vocabulary cannot support", () => {
    const a = actor("host-a", "a");
    const body = snapshot([a], [request(a)]);
    body.requests![0].effect = "complete" as OrreryRequestObservation["effect"];
    expect(() => validateOrrerySnapshot(body)).toThrow("orrery_invalid_effect");
    const mismatch = snapshot([a], [request(a)]);
    mismatch.requests![0].externalId = "other";
    expect(() => validateOrrerySnapshot(mismatch)).toThrow("orrery_identity_mismatch");
    const version = snapshot([a], [request(a)]);
    version.requests![0].version = "2.1";
    expect(() => validateOrrerySnapshot(version)).toThrow("orrery_invalid_version");
  });
});

describe("real orrery-v1 adapter", () => {
  it("reconciles version, restart and reconnect from snapshot files without completing an actor", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "orrery-request-"));
    roots.push(root);
    const file = path.join(root, "snapshot.json");
    const a = actor("host", "a", { name: "ada" });
    const b = actor("host", "b", { name: "bea" });
    const write = (generatedAt: string, requests: OrreryRequestObservation[], name = "ada") => {
      const body = snapshot([{ ...a, name }, b], requests, generatedAt);
      body.sources = body.sources.filter((source) => source.hostId === "host");
      fs.writeFileSync(file, JSON.stringify(body));
    };
    write(later, [request(a), request(b)]);
    const runtime = createOrreryRuntime({ sources: [{ id: "src", hostId: "host", path: file, format: "orrery-v1" }], now: () => Date.parse("2026-12-31T00:00:05.000Z") });
    readers.push(runtime);
    expect(selectOrreryRequestDisplay(runtime.snapshot()).shown.map((item) => item.externalId).sort()).toEqual(["a", "b"]);
    write("2026-12-31T00:00:03.000Z", [request(a, { id: "a-done", status: "resolved" }), request(b, { id: "b-open" })]);
    runtime.refresh();
    expect(runtime.snapshot().requests?.find((item) => item.externalId === "b")).toMatchObject({ application: "shown", status: "unresolved", verification: "unverified" });
    expect(runtime.snapshot().actors.every((item) => item.lifecycleState === "idle")).toBe(true);
    fs.writeFileSync(file, "{not-json");
    runtime.refresh();
    expect(runtime.snapshot().sources[0]).toMatchObject({ state: "unobservable" });
    expect(runtime.snapshot().requests?.find((item) => item.externalId === "b")?.application).toBe("shown");
    expect(runtime.snapshot().actors.every((item) => item.lifecycleState !== "completed")).toBe(true);
    write("2026-12-31T00:00:04.000Z", [request(a, { id: "a-done", status: "resolved" }), request(b, { id: "b-open" })], "ada-2");
    runtime.refresh();
    expect(runtime.snapshot().actors.find((item) => item.externalId === "a")?.name).toBe("ada-2");
    expect(runtime.snapshot().requests?.every((item) => item.application === "hidden")).toBe(true);
    write("2026-12-31T00:00:06.000Z", [request(a, { id: "old", version: "1", observedAt: "2026-12-31T00:00:07.000Z", status: "unresolved", application: "shown", verification: "verified" })], "ada-3");
    runtime.refresh();
    expect(runtime.snapshot().actors.find((item) => item.externalId === "a")?.name).toBe("ada-3");
    expect(runtime.snapshot().requests?.every((item) => item.version === "2" && item.verification !== "verified")).toBe(true);
    fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, "utf8")), requests: [{ effect: "complete" }] }));
    runtime.refresh();
    expect(runtime.snapshot().sources[0]).toMatchObject({ state: "unobservable", problem: "source_invalid" });
    expect(runtime.snapshot().requests?.some((item) => item.verification === "verified")).toBe(false);
  });
});

describe("viewer application boundary", () => {
  it("shows only the current unresolved screen and does not project a stale or resolved request", () => {
    const a = actor("host-a", "a");
    const b = actor("host-b", "b", { name: "bea" });
    const c = actor("host-c", "c", { name: "cy" });
    const evidence = { id: "m", sourceActorId: a.id, targetActorId: c.id, sentAt: at, provenance: a.provenance };
    const body = snapshot([a, b, c], [
      request(b, { id: "old", version: "1", observedAt: later, application: "shown", status: "unresolved" }),
      request(a, { id: "current", version: "2", application: "shown", status: "unresolved" }),
      request(c, { id: "done", version: "2", application: "shown", status: "resolved", verification: "verified" }),
    ]);
    body.evidence = [evidence];
    const checked = validateOrrerySnapshot(body);
    const state = blankState();
    const projection = new NetworkProjection();
    const text = projection.update(state, checked, true, (id, parent, label) => ({ id, parentId: parent, children: [], text: label, collapsed: false, details: "", note: "", attributes: {}, link: "" }));
    expect(Object.keys(state.nodes).sort()).toEqual(["root", a.id, c.id].sort());
    expect(state.nodes[b.id]).toBeUndefined();
    expect(JSON.stringify(state)).not.toContain("completed");
    expect(text).not.toContain("completed");
    expect(selectOrreryRequestDisplay(checked).shown.map((item) => item.screenActorId)).toEqual([a.id]);
    const denied = snapshot([actor("host-a", "a", { registrationGeneration: "2" })], [request(actor("host-a", "a"), { registrationGeneration: "1", application: "shown" })]);
    expect(selectOrreryRequestDisplay(denied)).toMatchObject({ shown: [], denied: [{ reason: "stale-registration" }] });
    const offline = new NetworkProjection();
    expect(offline.update(blankState(), checked, false, () => { throw new Error("no node"); })).toBe("接続が切れました");
    expect(offline.observation()).toBeUndefined();
  });
});

describe("Agent Network projection across observation loss", () => {
  const a = actor("host-a", "a", { name: "Ada" });
  const b = actor("host-b", "b", { name: "Bea" });
  const edge = JSON.stringify([a.id, b.id].sort());
  const evidence = { id: "mail-1", sourceActorId: a.id, targetActorId: b.id, sentAt: at, body: "最初の通信", provenance: a.provenance };
  const live = { ...snapshot([a, b], []), evidence: [evidence] };
  const disconnectedText = /切断|接続が切れ/;
  const lastRecordText = /最終記録/;
  const setup = () => {
    const state = blankState();
    const projection = new NetworkProjection();
    const update = (body: OrrerySnapshot | null, connected = true) =>
      projection.update(state, body, connected, (id, parentId, text) => ({
        id, parentId, text, children: [], collapsed: false, details: "", note: "", attributes: {}, link: "",
      }));
    return { state, projection, update };
  };

  it("keeps only the requested team from a source without replaying old communication", () => {
    const { state, projection, update } = setup();
    const c = actor("host-a", "c", { name: "Ada" });
    const body = { ...live, actors: [a, b, c], evidence: [
      { ...evidence, body: "abc12345 を採用" },
      { ...evidence, id: "mail-2", sourceActorId: c.id, sentAt: later, body: "other team" },
    ] };
    update(body);
    projection.setFocus({source:a.provenance.sourceId, members:[a.externalId,b.externalId]});
    expect(update(body)).toContain("変更 を採用");
    expect(state.nodes[c.id]).toBeUndefined();
    expect(projection.entries(edge)).toHaveLength(1);
    expect(projection.observation()?.evidence).toEqual(body.evidence);
    projection.setFocus(null);
    expect(update(body)).toContain("other team");
    expect(projection.pulses.size).toBe(0);
  });

  it.each([[live, false], [null, true]] as const)("keeps the last graph on observation loss (%#)", (body, connected) => {
    const { state, projection, update } = setup();
    update(live);
    update({
      ...live,
      evidence: [evidence, { ...evidence, id: "mail-2", sentAt: earlier, caption: "通信の説明".repeat(12) }],
    });
    expect(projection.pulses.has(edge)).toBe(true);

    expect(update(body, connected)).toMatch(disconnectedText);
    expect(projection.observation()).toBeUndefined();
    expect(projection.pulses.size).toBe(0);
    expect(state.nodes[a.id]?.text).toBe("Ada");
    expect(state.links?.[edge]).toBeDefined();
    expect(projection.caption).toMatch(disconnectedText);
    expect(projection.caption).toMatch(lastRecordText);
  });

  it.each([["participant", a.id], ["relation edge", edge]])("preserves disconnect status and the last record when selecting a %s", (_, id) => {
    const { projection, update } = setup();
    update(live);
    const previousLine = projection.entries(id)[0];
    expect(previousLine).toContain("Ada → Bea  最初の通信");
    update(null, false);

    const status = projection.describe(id);
    expect(status).toMatch(disconnectedText);
    if (status.includes("最初の通信")) {
      expect(status).toMatch(lastRecordText);
      expect(status).toContain(previousLine);
    }
    expect(projection.entries(id)[0]).toMatch(lastRecordText);
    expect(projection.entries(id)[0]).toContain(previousLine);
  });

  it("maintains disconnect status when there is no selected history", () => {
    const { projection, update } = setup();
    expect(update(null, false)).toMatch(disconnectedText);
    expect(projection.describe("root")).toMatch(disconnectedText);
    expect(projection.entries("root")).toEqual([]);
    expect(projection.observation()).toBeUndefined();
    expect(projection.pulses.size).toBe(0);

    update(live);
    const previousLine = projection.entries(edge)[0];
    update(null, false);
    const status = projection.describe("root");
    expect(status).toMatch(disconnectedText);
    expect(projection.entries("root")).toEqual([]);
    expect(status).toMatch(lastRecordText);
    expect(status).toContain(previousLine);
  });

  it("does not animate recovered history or a repeat, then animates genuinely new communication", () => {
    const { projection, update } = setup();
    update(live);
    update(null, false);
    const recovered = { ...live, evidence: [evidence, { ...evidence, id: "missed", sentAt: earlier, body: "復帰時の履歴" }] };
    const status = update(recovered);
    expect(status).toContain("復帰時の履歴");
    expect(status).not.toMatch(disconnectedText);
    expect(projection.describe(edge)).not.toMatch(disconnectedText);
    expect(projection.entries(edge).every(line => !lastRecordText.test(line))).toBe(true);
    expect(projection.pulses.size).toBe(0);

    update(recovered);
    expect(projection.pulses.size).toBe(0);
    const fresh = { ...evidence, id: "fresh", sentAt: later, body: "復帰後の新着" };
    expect(update({ ...recovered, evidence: [...recovered.evidence, fresh] })).toContain("復帰後の新着");
    expect(projection.pulses.has(edge)).toBe(true);
  });

  it("distinguishes disabled and unobservable sources, disconnect and connected silence", () => {
    const { update, projection } = setup();
    const silent = snapshot([a, b], []);
    expect(update({ ...silent, sources: silent.sources.map(source => ({ ...source, state: "disabled" })) })).toBe("観測元が未設定です");
    expect(update({ ...silent, sources: silent.sources.map(source => ({ ...source, state: "unobservable" })) })).toBe("観測できません");
    expect(update(null, false)).toMatch(disconnectedText);
    expect(update(silent)).toBe("通信待ち");
    expect(projection.describe("root")).not.toMatch(disconnectedText);
  });

  it.each([["disabled", "観測元が未設定です"], ["unobservable", "観測できません"]] as const)(
    "does not present retained history as live when the returning snapshot has only %s sources",
    (state, sourceStatus) => {
      const { projection, update } = setup();
      update(live);
      const previousLine = projection.entries(edge)[0];
      update(null, false);
      const silent = snapshot([a, b], []);
      expect(update({ ...silent, sources: silent.sources.map(source => ({ ...source, state })) })).toBe(sourceStatus);
      for (const id of [a.id, edge, "root"]) {
        const status = projection.describe(id);
        expect(status).toContain(sourceStatus);
        if (status.includes("最初の通信")) {
          expect(status).toMatch(lastRecordText);
          expect(status).toContain(previousLine);
        }
        for (const line of projection.entries(id)) expect(line).toMatch(lastRecordText);
      }
    },
  );

  it.each([["host-a", "Ada", true], ["host-b", "Bea", false]])("distinguishes partial loss and the recording host (%s)", (hostId, name, isRecordingHost) => {
    const { projection, update } = setup();
    update(live);
    const status = update({
      ...live,
      sources: live.sources.map(source => source.hostId === hostId ? { ...source, state: "unobservable" } : source),
    });
    expect(projection.caption).toContain("一部観測中断");
    expect(status).toContain(`${name} の観測中断`);
    expect(lastRecordText.test(status)).toBe(isRecordingHost);
    expect(status).toContain("Ada → Bea  最初の通信");
    expect(status).not.toMatch(disconnectedText);
  });
});

it("rejects a reader, a revoked binding and a stale generation before any effect", async () => {
  const base: OrreryActor = actor("host", "external");
  base.id = "source:host:external";
  const cases = [
    [{ ...base, participation: "reader" as const }, "actor-not-target"],
    [{ ...base, authority: "revoked" as const }, "actor-not-target"],
    [{ ...base, registrationGeneration: "2" }, "stale-registration"],
  ] as const;
  for (const [target, problem] of cases) {
    const submit = vi.fn();
    const controller = new OrreryCommandController({ actor: () => target, adapter: { capabilities: ["send"], submit }, now: () => at });
    await expect(controller.request({ id: target.externalId, actorId: target.id, action: "send", requestedAt: at, expectedIncarnation: "run1", expectedRegistrationGeneration: "1" })).resolves.toMatchObject({ state: "rejected", problem });
    expect(submit).not.toHaveBeenCalled();
  }
});
