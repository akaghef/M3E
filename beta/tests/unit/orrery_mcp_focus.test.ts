import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { AddressInfo } from "node:net";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { afterEach, expect, it, vi } from "vitest";
import { M3eMcpService } from "../../src/node/mcp_service";
import { RapidMvpModel } from "../../src/node/rapid_mvp";
import { createAppServer } from "../../src/node/start_viewer";
import { emptyOrrerySnapshot, orreryActorId, validateOrrerySnapshot } from "../../src/shared/orrery_observation";

const mapId = "focus-test-map";
const actorId = orreryActorId("test", "local", "agent");
const map = `m3e://maps/${mapId}`;
const temporary: string[] = [];

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  for (const root of temporary.splice(0)) fs.rmSync(root, { recursive: true, force: true });
});

function testWorkspace() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "m3e-orrery-focus-"));
  temporary.push(root);
  const dbPath = path.join(root, "data.sqlite");
  const model = new RapidMvpModel("Focus test");
  const child = model.addNode(model.state.rootId, "Branch");
  model.saveToSqlite(dbPath, mapId);
  return { root, dbPath, model, child, branch: `${map}/nodes/${child}` };
}

it("publishes the authenticated stdio participation's retained focus on the existing Orrery SSE", async () => {
  const workspace = testWorkspace();
  const token = randomBytes(32).toString("base64url");
  const tokenSha256 = createHash("sha256").update(token).digest("hex");
  const at = new Date().toISOString();
  const sourcePath = path.join(workspace.root, "actors.json");
  fs.writeFileSync(sourcePath, JSON.stringify({
    ...emptyOrrerySnapshot(at), revision: "actor-list",
    sources: [{ id: "test", hostId: "local", state: "connected", observedAt: at, revision: "1" }],
    actors: [{
      id: actorId, externalId: "agent", kind: "ai", name: "Worker", backend: "codex", rawState: "working",
      observationState: "observed", lastActiveAt: at, capabilities: [],
      provenance: { sourceId: "test", hostId: "local", sourceRecordId: "agent", observedAt: at, revision: "1" },
    }],
  }));
  vi.stubEnv("M3E_DATA_DIR", workspace.root);
  vi.stubEnv("M3E_DB_FILE", "data.sqlite");
  vi.stubEnv("M3E_TAILSCALE_USERS", undefined);
  vi.stubEnv("M3E_ORRERY_SOURCES", JSON.stringify([{ id: "test", hostId: "local", path: sourcePath, format: "orrery-v1" }]));
  vi.stubEnv("M3E_ORRERY_MCP_BINDINGS", JSON.stringify([{ actorId, mapId, tokenSha256 }]));
  const server = createAppServer();
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const url = `http://localhost:${(server.address() as AddressInfo).port}`;
  const client = new Client({ name: "mcp-focus-test", version: "1" });
  const stream = new AbortController();
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [path.resolve("dist/node/start_mcp.js")],
    env: { M3E_ORRERY_MCP_TOKEN: token, M3E_API_URL: url },
  });
  try {
    const response = await fetch(`${url}/api/orrery/events`, { signal: stream.signal });
    expect(response.status).toBe(200);
    const reader = response.body!.getReader();
    const decoder = new TextDecoder();
    let buffered = "";
    async function nextFocus() {
      while (!buffered.includes("\n\n")) {
        const part = await reader.read();
        if (part.done) throw new Error("Orrery SSE ended before an observation was received.");
        buffered += decoder.decode(part.value, { stream: true });
      }
      const end = buffered.indexOf("\n\n");
      const data = buffered.slice(0, end).split("\n").find(line => line.startsWith("data: "));
      buffered = buffered.slice(end + 2);
      if (!data) throw new Error("Expected an Orrery snapshot.");
      return validateOrrerySnapshot(JSON.parse(data.slice(6))).actors[0]?.focus;
    }
    const participate = async (action: string, args: Record<string, unknown>) => {
      const result = await client.callTool({ name: "m3e_context", arguments: { action, ...args } });
      expect(result.isError).toBeFalsy();
      return result.structuredContent!;
    };
    expect(await nextFocus()).toBeUndefined();
    await client.connect(transport);
    const prior = RapidMvpModel.loadSavedMapFromSqlite(workspace.dbPath, mapId);
    const context = await participate("enter", { target: map });
    expect(await nextFocus()).toEqual({ mapId, nodeId: workspace.model.state.rootId });
    const context_id = context.context_id;
    const blocked = await fetch(`${url}/api/mcp/call`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "m3e_context", arguments: { action: "focus", context_id, target: workspace.branch } }),
    });
    expect(await blocked.json()).toMatchObject({ ok: false, error: { code: "CONTEXT_SESSION_MISMATCH" } });
    await client.subscribeResource({ uri: workspace.branch });
    expect((await (await fetch(`${url}/api/orrery/runtime`)).json()).actors[0].focus).toEqual({ mapId, nodeId: workspace.model.state.rootId });
    await participate("focus", { context_id, target: workspace.branch });
    expect(await nextFocus()).toEqual({ mapId, nodeId: workspace.child });
    await participate("leave", { context_id });
    expect(await nextFocus()).toBeUndefined();
    expect(RapidMvpModel.loadSavedMapFromSqlite(workspace.dbPath, mapId)).toEqual(prior);
  } finally {
    stream.abort();
    await client.close();
    server.closeAllConnections();
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
}, 10_000);

it("keeps map-bound contexts separate and clears an invalidated or expired primary selection", () => {
  vi.useFakeTimers();
  const workspace = testWorkspace();
  workspace.model.saveToSqlite(workspace.dbPath, "other-map");
  const service = new M3eMcpService({ dbPath: () => workspace.dbPath, feedbackDir: () => workspace.root });
  const changed = vi.fn();
  service.subscribeFocus(changed);
  const caller = { binding: { actorId, mapId } };
  const otherCredential = { binding: { actorId: "other", mapId } };
  const enter = (target: string) => service.call("m3e_context", { action: "enter", target }, caller);
  expect(enter("m3e://maps/other-map")).toMatchObject({ error: { code: "BINDING_MAP_MISMATCH" } });
  expect(changed).not.toHaveBeenCalled();
  const context = enter(workspace.branch);
  expect(changed).toHaveBeenLastCalledWith(actorId, context.context_id, { mapId, nodeId: workspace.child });
  expect(service.events(context.context_id, 0, otherCredential)).toMatchObject({ error: { code: "CONTEXT_SESSION_MISMATCH" } });
  const remove = service.call("m3e_delete", { context_id: context.context_id }, caller);
  expect(remove).toMatchObject({ ok: true, requires_refocus: true });
  expect(changed).toHaveBeenLastCalledWith(actorId, context.context_id, null);
  const next = enter(map);
  expect(changed).toHaveBeenLastCalledWith(actorId, next.context_id, { mapId, nodeId: workspace.model.state.rootId });
  vi.advanceTimersByTime(8 * 60 * 60 * 1000);
  expect(changed).toHaveBeenLastCalledWith(actorId, next.context_id, null);
  expect(service.events(next.context_id, 0, caller)).toMatchObject({ error: { code: "CONTEXT_EXPIRED" } });
});
