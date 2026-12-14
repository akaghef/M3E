import { expect, it } from "vitest";
import { mapAgentLineage } from "../../src/shared/agent_pane_lineage";
import { normalizeCodexAppSnapshot, orreryActorId } from "../../src/shared/orrery_observation";

const timestamp = "2026-12-02T10:00:00Z";
const id = (name: string) => orreryActorId("test", "local", name);
function snapshot(family: Record<string, string | null>) {
  return normalizeCodexAppSnapshot({
    schema_version: 1, generated_at: timestamp,
    runtimes: Object.entries(family).map(([name, parent]) => ({
      external_id: name, session_id: name, agent_name: name, parent_external_id: parent,
      program: "codex", state: "idle", last_seen_at: timestamp, capabilities: [],
    })),
  }, { id: "test", hostId: "local" });
}

it("includes a bound actor's ancestors and spawning descendants, without pulling in sibling projects", () => {
  const family = snapshot({ admin: null, manager: "admin", worker: "manager", assistant: "worker", other: "admin" });
  // Providers can report either representation. Here only the admin has a spawn edge to the manager.
  delete family.actors.find(actor => actor.id === id("manager"))!.parentActorId;
  family.relations = family.relations.filter(relation => relation.targetActorId === id("manager"));
  expect(mapAgentLineage(family, [id("manager")])).toEqual(new Map([
    [id("admin"), null], [id("manager"), id("admin")],
    [id("worker"), id("manager")], [id("assistant"), id("worker")],
  ]));
});

it("keeps contradictory parents, cycles and ordinary conversations out of the tree", () => {
  const family = snapshot({ a: "b", b: "a", c: "a", d: null, e: "a" });
  const extra = { ...family.relations[0], sourceActorId: id("d"), targetActorId: id("e") };
  family.relations.push(extra, { ...extra, targetActorId: id("b"), type: "assignment" });
  expect(mapAgentLineage(family, family.actors.map(actor => actor.id))).toEqual(new Map([
    [id("a"), null], [id("b"), null], [id("c"), id("a")], [id("d"), null], [id("e"), null],
  ]));
});

it("hides departed runtime-only leaves and keeps an ancestor needed by a current child", () => {
  const family = snapshot({ manager: null, past: "manager", intermediate: "manager", current: "intermediate" });
  for (const actor of family.actors) {
    if (["past", "intermediate"].includes(actor.name)) actor.observationState = "unobservable";
  }
  expect(mapAgentLineage(family, [id("manager")])).toEqual(new Map([
    [id("manager"), null], [id("intermediate"), id("manager")], [id("current"), id("intermediate")],
  ]));
});
