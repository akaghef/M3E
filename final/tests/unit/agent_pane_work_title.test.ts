// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { AgentActivityOverlay } from "../../src/browser/agent_activity_overlay";
import { AgentPane } from "../../src/browser/agent_pane";
import { normalizeCodexAppSnapshot } from "../../src/shared/orrery_observation";
import type { AppState, TreeNode } from "../../src/shared/types";

afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

it("uses visible Agent Nodes and assignment frames as scope anchors and restores all anchors at root", () => {
  vi.stubGlobal("ResizeObserver", class {
    observe() {}
  });
  const updatePane = vi.fn();
  const overlay = new AgentActivityOverlay(document.createElement("div"), updatePane);
  const timestamp = "2026-12-02T10:00:00Z";
  const snapshot = normalizeCodexAppSnapshot({
    schema_version: 1, generated_at: timestamp,
    runtimes: ["assigned", "visible", "elsewhere", "delegate"].map(name => ({
      external_id: name === "delegate" ? "worker" : name, session_id: name, agent_name: name,
      parent_external_id: name === "delegate" ? "assigned" : null,
      program: "codex", state: "idle", last_seen_at: timestamp, capabilities: [],
    })),
  }, { id: "test", hostId: "local" });
  const scope: TreeNode = {
    id: "scope", parentId: "root", children: [], text: "Herdr 連携の修正",
    collapsed: false, details: "", note: "", link: "", attributes: {},
  };
  const nodes: AppState["nodes"] = {
    scope, root: { ...scope, id: "root", parentId: null, children: ["scope", "assigned", "elsewhere"] },
  };
  for (const actor of snapshot.actors.filter(actor => actor.name !== "delegate")) {
    nodes[actor.name] = {
      ...scope, id: actor.name, parentId: actor.name === "visible" ? scope.id : "root", nodeType: "agent",
      attributes: {
        "m3e:orreryActorId": actor.id,
        "m3e:agent": JSON.stringify({
          version: 1, name: actor.name, agentKind: "ai", icon: "codex", model: "",
          lastActiveAt: timestamp, attention: false, actorCount: 1,
        }),
      },
    };
  }
  scope.children.push("visible");
  const state: AppState = {
    rootId: "root", nodes,
    links: { assignment: { id: "assignment", sourceNodeId: "assigned", targetNodeId: scope.id, relationType: "misc:assigned-to" } },
  };
  const show = (scopeRootId: string) => overlay.updateMap("map", state, {
    pos: { scope: { x: 0, y: 0, w: 100, h: 30, depth: 0 } },
    order: ["scope"], totalHeight: 30, totalWidth: 100,
  }, new Set(["scope", "visible"]), new Set(["assigned", "visible", "elsewhere"]), scopeRootId);
  const names = () => updatePane.mock.lastCall![0].map((entry: { name: string }) => entry.name).sort();
  overlay.setSnapshot(snapshot);
  show(scope.id);
  expect(names()).toEqual(["assigned", "delegate", "visible"]);
  expect(updatePane.mock.lastCall![0].find((entry: { name: string }) => entry.name === "delegate")?.parent)
    .toBe(snapshot.actors.find(actor => actor.name === "assigned")?.id);
  show(state.rootId);
  expect(names()).toEqual(["assigned", "delegate", "elsewhere", "visible"]);
});

it("shows and clears the observed work title of the explicitly bound Agent Node", () => {
  vi.stubGlobal("ResizeObserver", class {
    observe() {}
  });
  document.body.innerHTML = '<div class="workspace"><div id="toolbar"></div><div id="board"></div></div>';
  const board = document.getElementById("board")!;
  const pane = new AgentPane(board, document.getElementById("toolbar"));
  const overlay = new AgentActivityOverlay(board, entries => pane.setAgents(entries));
  document.getElementById("agent-pane-toggle")!.click();

  const timestamp = "2026-12-02T10:00:00Z";
  const snapshot = normalizeCodexAppSnapshot({
    schema_version: 1, generated_at: timestamp,
    runtimes: [{
      external_id: "codex-generated", session_id: "session-42", agent_name: "観測上の名前",
      program: "codex", state: "idle", last_seen_at: timestamp, capabilities: [],
    }],
  }, { id: "test", hostId: "local" });
  const actor = snapshot.actors[0];
  const task: TreeNode = {
    id: "task", parentId: null, children: ["agent"], text: "Viewer の修正",
    collapsed: false, details: "", note: "", link: "", attributes: {},
  };
  const agent: TreeNode = {
    ...task, id: "agent", parentId: task.id, children: [], text: "Agent Node",
    nodeType: "agent", attributes: {
      "m3e:orreryActorId": actor.id,
      "m3e:agent": JSON.stringify({
        version: 1, name: "実装担当", agentKind: "ai", icon: "codex", model: "",
        lastActiveAt: timestamp, attention: false, actorCount: 1,
      }),
    },
  };
  overlay.updateMap("map", {
    rootId: task.id, nodes: { task, agent },
    links: { assignment: { id: "assignment", sourceNodeId: agent.id, targetNodeId: task.id, relationType: "misc:assigned-to" } },
  }, { pos: {}, order: [], totalHeight: 0, totalWidth: 0 }, new Set(), new Set([agent.id]));
  const entry = () => document.querySelector("#agent-pane .agent-pane-entry")!;
  const work = () => entry().querySelector('[data-field="work"]');
  const child = {
    ...actor, id: "child", externalId: "child", name: "委任先の担当者",
    title: "レビュー担当", parentActorId: actor.id,
  };
  const observe = (title: string | undefined, observationState = actor.observationState, rawState = actor.rawState) => {
    overlay.setSnapshot({ ...snapshot, actors: [{ ...actor, title, observationState, rawState }, child] });
  };

  observe("Agent Pane に作業タイトルを表示する", "observed", "working");
  expect(entry().querySelector("h3")?.textContent).toBe("実装担当");
  expect(entry().querySelector('[data-field="assignments"]')?.textContent).toBe(task.text);
  expect(work()?.previousElementSibling?.textContent).toBe("作業");
  expect(work()?.textContent).toBe("Agent Pane に作業タイトルを表示する");
  expect(entry().querySelector('[data-field="state"]')?.textContent).toBe("作業中");
  const childRole = document.querySelector("#agent-pane .agent-pane-role");
  expect(childRole?.textContent).toBe("レビュー担当");
  expect(childRole?.closest(".agent-pane-entry")?.querySelector('[data-field="work"]')).toBeNull();

  observe("表示を検証する");
  expect(work()?.textContent).toBe("表示を検証する");
  expect(entry().querySelector('[data-field="state"]')?.textContent).toBe("待機中");
  for (const title of [
    undefined, "  ", "待機中", "IDLE", actor.externalId, actor.nativeSessionRef,
    "稼働中（Herdr）", "状態不明（Herdr）",
  ]) {
    observe(title);
    expect(work()).toBeNull();
    expect(entry().querySelector('[data-field="state"]')?.textContent).toBe("待機中");
  }
  observe("過去の作業", "unobservable");
  expect(work()).toBeNull();
});
