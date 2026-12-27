#!/usr/bin/env node
// Imports a seed JSON through MCP, then connects each task to its person node.
// Usage: node import.mjs <api-url> <map-uri> <seed.json>   (run from beta/, after npm run build)
// The mock data is not public, so it is not here: $HOME/dev/M3E-private/biz/swingby-task-mock/
import fs from "node:fs";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
const [api, mapUri, seedPath] = process.argv.slice(2);
const seed = JSON.parse(fs.readFileSync(seedPath, "utf8"));
const transport = new StdioClientTransport({
  command: process.execPath,
  args: [new URL("../../dist/node/start_mcp.js", import.meta.url).pathname],
  env: { ...process.env, M3E_API_URL: api },
});
const client = new Client({ name: "task-mock-import", version: "0" });
await client.connect(transport);
try {
  const call = async (name, args) => {
    const raw = await client.callTool({ name, arguments: args });
    const out = raw.structuredContent ?? JSON.parse(raw.content[0].text);
    if (raw.isError || out.ok === false) throw new Error(JSON.stringify(out).slice(0, 800));
    return out;
  };
  const ctx = await call("m3e_context", { action: "enter", target: mapUri });
  const made = await call("m3e_create", {
    kind: "import_structure", context_id: ctx.context_id, structure: seed.structure, import_key: "task-mock-v1",
  });
  const scope = made.created[0].uri;
  const focus = await call("m3e_context", { action: "focus", context_id: ctx.context_id, target: scope });
  const state = await call("m3e_get", { kind: "state", target: scope, format: "json", properties: ["text", "extensions"], limit: 100 });
  const find = (title, ext) => {
    const hits = state.nodes.filter((n) => n.text === title && (n.extensions ?? []).some((e) => e.startsWith(ext)));
    if (hits.length !== 1) throw new Error(`${title}: ${hits.length} matches`);
    return hits[0].uri;
  };
  const titleOf = new Map(seed.structure.nodes.map((n) => [n.id, n.title]));
  await call("m3e_update", {
    kind: "batch_content", context_id: focus.context_id ?? ctx.context_id, target: scope, command_id: `task-mock-assign-${Date.now()}`,
    updates: seed.assignees.map(({ id, owner }) => ({
      target: find(titleOf.get(id), "m3e:nodeType:task@"),
      attributes: { "m3e:nodeType:task/assignee": JSON.stringify([decodeURIComponent(find(owner, "m3e:nodeType:agent@").split("/").pop())]) },
    })),
  });
  console.log(JSON.stringify({ scope, nodes: state.nodes.length, assigned: seed.assignees.length }));
} finally {
  await client.close();
}
