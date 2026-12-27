import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { RapidMvpModel } from "../../src/node/rapid_mvp";
import { M3eMcpService } from "../../src/node/mcp_service";
import type { AppState } from "../../src/shared/types";
import { dueFromLocalDate } from "../../src/shared/task_node";
import taskMap from "../fixtures/task_map.js";

const { TASK, LIST, NOW, TITLES, DUE_ORDER, PRIORITY_ORDER, due, taskState } = taskMap;
const field = (name: string) => `${TASK}/${name}`;

// Tasks through MCP (docs/03_Spec/Task_Node.md 6), on the map that the list on the screen is tested with.
describe("tasks through MCP", () => {
  const mapId = "mcp-tasks-test";
  const uri = (id: string) => `m3e://maps/${mapId}/nodes/${id}`;
  let dir: string;
  let dbPath: string;
  let service: M3eMcpService;
  let onSaved: ReturnType<typeof vi.fn>;
  let contextId: string;

  const store = (edit: (state: AppState, model: RapidMvpModel) => void = () => {}) => {
    const model = new RapidMvpModel("tasks");
    model.state = { ...model.state, ...taskState() } as AppState;
    edit(model.state, model);
    model.saveToSqlite(dbPath, mapId);
  };
  const node = (id: string) => RapidMvpModel.loadSavedMapFromSqlite(dbPath, mapId).state.nodes[id]!;
  const call = (tool: string, args: Record<string, unknown>) => service.call(tool, { context_id: contextId, ...args });
  const update = (target: string, patch: Record<string, unknown>) => call("m3e_update", { kind: "content", target: uri(target), ...patch });
  const list = (options: Record<string, unknown> = {}) => service.call("m3e_get", { kind: "tasks", target: `m3e://maps/${mapId}`, ...options });
  const ids = (result: any) => result.items.map((item: { uri: string }) => item.uri.split("/").pop());

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"], now: Date.parse(NOW) });
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "m3e-mcp-tasks-"));
    dbPath = path.join(dir, "data.sqlite");
    onSaved = vi.fn();
    service = new M3eMcpService({ dbPath: () => dbPath, feedbackDir: () => path.join(dir, "feedback"), onSaved });
    store();
    contextId = service.call("m3e_context", { action: "enter", target: `m3e://maps/${mapId}` }).context_id;
  });
  afterEach(() => {
    vi.useRealTimers();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  test("an ordinary node becomes a task in one commit, and keeps its values when the type is taken off", () => {
    expect(update("moving", {
      extensions: { add: [`${TASK}@1`] },
      attributes: { [field("due")]: "2027-01-10", [field("priority")]: "+1", [field("assignee")]: uri("aoki"), "misc:mood": "calm" },
    })).toMatchObject({ ok: true, committed: true, changed: { updated: 1 } });
    expect(onSaved).toHaveBeenCalledTimes(1);
    const values = {
      [field("status")]: "open", [field("due")]: dueFromLocalDate("2027-01-10"), [field("priority")]: "1", [field("assignee")]: '["aoki"]', "misc:mood": "calm",
    };
    expect(node("moving")).toMatchObject({ text: "引っ越し", extensions: [`${TASK}@1`], children: ["house", "address"] });
    expect(node("moving").attributes).toEqual(values);

    expect(update("moving", { extensions: { remove: [TASK] } })).toMatchObject({ ok: true, changed: { updated: 1 } });
    expect(node("moving").extensions).toBeUndefined();
    expect(node("moving").attributes).toEqual(values);
  });

  test("the value of a field is written in one form", () => {
    const written = (name: string, value: string) => {
      expect(update("house", { attributes: { [field(name)]: value } }), value).toMatchObject({ ok: true });
      return node("house").attributes![field(name)];
    };
    expect(written("due", "2027-01-10T18:00:00+09:00")).toBe("2027-01-10T09:00:00.000Z");
    expect(written("due", "2027-01-10T09:00Z")).toBe("2027-01-10T09:00:00.000Z");
    expect(written("assignee", JSON.stringify([uri("ito"), "aoki", uri("ito")]))).toBe('["ito","aoki"]');
    expect(written("assignee", "[]")).toBeUndefined();
    expect(written("doneCondition", " 二つに絞れた ")).toBe(" 二つに絞れた ");
  });

  test.each([
    ["status", "finished", "open, in_progress, blocked, done, dropped"],
    ["priority", "高", "an integer"],
    ["priority", "1.5", "an integer"],
    ["due", "2027-02-30", "2027-01-10"],
    ["due", "2027-02-30T00:00:00Z", "2027-01-10"],
    ["due", "2027-01-10T18:00:00", "offset"],
    ["due", "来週", "2027-01-10"],
    ["assignee", "[1]", "JSON array of node URIs"],
    ["assignee", "あおき", "resource URI"],
    ["assignee", "m3e://maps/mcp-tasks-test/nodes/home", "家庭 does not stand for a person or an AI agent"],
    ["status", null, "required"],
  ])("%s refuses %s and says what it takes", (name, value, says) => {
    const before = node("house").attributes;
    const result = update("house", { text: "書かれない", attributes: { [field(name)]: value } });
    expect(result.ok).toBe(false);
    expect(result.error.message).toContain(says);
    expect(node("house")).toMatchObject({ text: TITLES.house, attributes: before });
  });

  test("a node is a task or a list, and only a node type with its version can be attached", () => {
    const refused = (target: string, extensions: unknown, says: string) => {
      const result = update(target, { extensions });
      expect(result.ok, says).toBe(false);
      expect(result.error.message).toContain(says);
    };
    refused("house", { add: [`${LIST}@1`] }, "either a task or a list");
    refused("home", { add: [TASK] }, "with its version");
    refused("home", { add: ["m3e:parentEdge:polarity@1"] }, "not a node type");
    refused("home", { add: ["m3e:nodeType:image@1"] }, "kind images");
    refused("home", {}, "at least one extension");
    expect(update("house", { extensions: { add: [`${LIST}@1`], remove: [TASK] } })).toMatchObject({ ok: true });
    expect(node("house").extensions).toEqual([`${LIST}@1`]);
    expect(node("house").attributes![`${LIST}/order`]).toBe("due");
  });

  test("an alias takes no type: the node it points at does", () => {
    store((state, model) => {
      state.nodes.window = { ...state.nodes[model.addNode("root", "窓")]!, id: "window", nodeType: "alias", targetNodeId: "home", access: "read" };
      const added = state.nodes.root!.children.pop()!;
      delete state.nodes[added];
      state.nodes.root!.children.push("window");
    });
    call("m3e_get", { kind: "tasks" });
    const result = update("window", { extensions: { add: [`${TASK}@1`] } });
    expect(result).toMatchObject({ ok: false, error: { code: "INVALID_OPERATION" } });
  });

  test("tasks are made one by one, as a tree, or from many existing nodes at once", () => {
    const made = call("m3e_create", {
      kind: "node", target: uri("work"), text: "見積もりを取る", extensions: [`${TASK}@1`], attributes: { [field("due")]: "2027-02-01" },
    });
    expect(made).toMatchObject({ ok: true, changed: { created: 1 } });
    const id = made.created[0].uri.split("/").pop();
    expect(node(id)).toMatchObject({ extensions: [`${TASK}@1`], attributes: { [field("status")]: "open", [field("due")]: dueFromLocalDate("2027-02-01") } });

    const plain = { children: [], extensions: [`${TASK}@1`] };
    const structure = (attributes: Record<string, string>) => ({
      roots: ["r"], nodes: [
        { id: "r", title: "会議の宿題", parent: null, children: ["a", "b"] },
        { ...plain, id: "a", title: "議事録を送る", parent: "r", attributes },
        { ...plain, id: "b", title: "日程を決める", parent: "r" },
      ],
    });
    const imported = (key: string, attributes: Record<string, string>) => call("m3e_create", { kind: "import_structure", target: uri("work"), import_key: key, structure: structure(attributes) });
    expect(imported("bad", { [field("priority")]: "high" })).toMatchObject({ ok: false, error: { code: "INVALID_ARGUMENT" } });
    expect(imported("good", { [field("priority")]: "1", [field("status")]: "in_progress" })).toMatchObject({ ok: true, changed: { created: 3 } });
    const state = RapidMvpModel.loadSavedMapFromSqlite(dbPath, mapId).state;
    const byText = (text: string) => Object.values(state.nodes).find((candidate) => candidate.text === text)!;
    expect(byText("議事録を送る").attributes).toMatchObject({ [field("priority")]: "1", [field("status")]: "in_progress" });
    expect(byText("日程を決める").attributes).toMatchObject({ [field("status")]: "open" });

    onSaved.mockClear();
    expect(call("m3e_update", {
      kind: "batch_content", target: uri("root"), command_id: "attach-many",
      updates: ["home", "research", "work"].map((target, index) => ({ target: uri(target), extensions: { add: [`${TASK}@1`] }, attributes: { [field("priority")]: String(index) } })),
    })).toMatchObject({ ok: true, changed: { updated: 3 } });
    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(node("work").attributes).toMatchObject({ [field("status")]: "open", [field("priority")]: "2" });
  });

  test("tasks are listed by due date or by importance, in the order that the screen shows", () => {
    const byDue = list();
    expect(byDue).toMatchObject({ ok: true, order: "due", total: 6, unfinished_total: 6, finished_total: 1, overdue_total: 1, unread_scopes: 0, next_offset: null });
    expect(ids(byDue)).toEqual(DUE_ORDER);
    expect(ids(list({ order: "priority" }))).toEqual(PRIORITY_ORDER);
    expect(ids(list({ include_finished: true }))).toEqual([...DUE_ORDER, "cancelled"]);
    expect(ids(list({ target: uri("research") }))).toEqual(["talk", "figure"]);
    expect(byDue.items[0]).toEqual({
      uri: uri("house"), name: TITLES.house, kind: "node", status: "open", due: due("2026-12-25"), due_date: "2026-12-25", overdue: true,
      priority: 0, assignee: [{ uri: uri("aoki"), name: "あおき", kind: "node" }], place: ["家庭", "引っ越し"],
    });
    expect(byDue.items[5]).toEqual({ uri: uri("figure"), name: TITLES.figure, kind: "node", status: "blocked", priority: 1, place: ["研究", "発表"] });

    const pages = [list({ limit: 4 }), list({ limit: 4, offset: 4 })];
    expect(pages.map((result) => result.next_offset)).toEqual([4, null]);
    expect(pages.flatMap(ids)).toEqual(DUE_ORDER);
    for (const wrong of [{ order: "name" }, { include_finished: "yes" }, { scope_depth: -1 }, { limit: 0 }, { format: "MF-T" }]) {
      expect(list(wrong), JSON.stringify(wrong)).toMatchObject({ ok: false, error: { code: "INVALID_ARGUMENT" } });
    }
  });

  test("what a task waits for is named until it is finished", () => {
    store((state, model) => {
      model.addLink("house", "address", { relationType: "m3e:blocks", direction: "forward" });
      model.addLink("cancelled", "address", { relationType: "m3e:blocks", direction: "forward" });
      state.nodes.address!.attributes![field("doneCondition")] = "受理された";
    });
    const address = () => list().items.find((item: { uri: string }) => item.uri === uri("address"));
    expect(address()).toMatchObject({ waiting_on: [{ uri: uri("house"), name: TITLES.house }], done_condition: "受理された" });
    call("m3e_get", { kind: "tasks" });
    expect(update("house", { attributes: { [field("status")]: "done" } })).toMatchObject({ ok: true });
    expect(address().waiting_on).toBeUndefined();
  });

  test("a nested scope is counted until scope_depth enters it", () => {
    store((_, model) => { model.setScopeBoundary("moving", true); });
    expect(list()).toMatchObject({ total: 4, unread_scopes: 1 });
    const all = list({ scope_depth: "all" });
    expect(all).toMatchObject({ total: 6, unread_scopes: 0 });
    expect(ids(all)).toEqual(DUE_ORDER);
  });

  test("reading the list with a context lets the next write follow another agent's change", () => {
    store((state) => { state.nodes.home!.text = "家庭（変更）"; });
    service.notifyMapChanged(mapId);
    const write = () => update("house", { attributes: { [field("priority")]: "2" } });
    expect(write()).toMatchObject({ ok: false, error: { code: "REVISION_CONFLICT" } });
    expect(call("m3e_get", { kind: "tasks" })).toMatchObject({ ok: true, context_id: contextId, total: 6 });
    expect(write()).toMatchObject({ ok: true });
  });
});
