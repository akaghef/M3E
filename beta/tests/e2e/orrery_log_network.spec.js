const fs = require("node:fs");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const Database = require("better-sqlite3");
const { test, expect } = require("@playwright/test");
const { openInspector } = require("../helpers/viewer_test_utils");
const { graphLinkIds, clickLink, nodeIds, canvasText } = require("../paint_scene");
const { ORRERY_LOG_DDL, ORRERY_LOG_SCHEMA } = require("../../dist/node/orrery_log");

const beta = path.join(__dirname, "../..");
const freePort = () => new Promise((resolve, reject) => {
  const server = net.createServer();
  server.listen(0, "127.0.0.1", () => { const { port } = server.address(); server.close(() => resolve(port)); });
  server.once("error", reject);
});

/** A connector writing the contract: append, move the current value, then give the wake-up. */
function connector(file) {
  const db = new Database(file);
  db.pragma("journal_mode = WAL");
  db.exec(ORRERY_LOG_DDL);
  for (const row of Object.entries({ schema: ORRERY_LOG_SCHEMA, source: "test", host: "desk", epoch: "e", heartbeat: String(Date.now()) })) db.prepare("INSERT OR REPLACE INTO meta VALUES(?,?)").run(...row);
  const append = (kind, id, item, at = Date.now()) => {
    const { lastInsertRowid } = db.prepare("INSERT INTO entries(kind,id,at,a,b,item) VALUES(?,?,?,?,?,?)").run(kind, id, at, item.from ?? null, item.to ?? null, JSON.stringify(item));
    db.prepare("INSERT OR REPLACE INTO current VALUES(?,?,?)").run(kind, id, lastInsertRowid);
    fs.writeFileSync(`${file}.wake`, "");
  };
  return {
    actor: (id, title) => append("actor", id, { name: "Claude Code", title, backend: "claude-code", rawState: "turn.completed", lifecycleState: "idle" }),
    message: (id, from, to, body, at) => append("message", id, { from, to, body, deliveryState: "received" }, at),
    close: () => db.close(),
  };
}

test("Agent Network follows an observation log: new messages arrive alone, and a selection reads the whole text", async ({ page }) => {
  test.setTimeout(90_000);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "orrery-log-network-"));
  const file = path.join(root, "log.sqlite3");
  const log = connector(file);
  log.actor("lead", "統括の会話"); log.actor("worker", "整理の会話"); log.actor("other", "別の会話");
  const long = `長い依頼の冒頭。${"途中の説明。".repeat(80)}run_corrector.py を見て、末尾まで読めること。`;
  log.message("1", "lead", "worker", long, Date.now() - 5000);
  const port = await freePort();
  const start = async () => {
    const server = spawn(process.execPath, ["e2e_test_server.js"], { cwd: beta, env: {
      ...process.env, M3E_PORT: String(port), M3E_FORBID_LIVE_DATA: "1",
      M3E_ORRERY_SOURCES: JSON.stringify([{ id: "test", hostId: "desk", path: file, format: "orrery-log-v1" }]),
    } });
    let output = "";
    for (const stream of [server.stdout, server.stderr]) stream.on("data", chunk => { output += chunk; });
    await expect.poll(async () => { try { return (await fetch(`http://127.0.0.1:${port}/viewer.html`)).ok; } catch { return false; } }, { timeout: 40_000, message: output }).toBe(true);
    return server;
  };
  const stop = server => new Promise(resolve => { server.once("exit", resolve); server.kill("SIGTERM"); });
  let server = await start();
  try {
    // Record what the stream delivers, without replacing it.
    await page.addInitScript(() => {
      window.__events = [];
      const Original = window.EventSource;
      window.EventSource = class extends Original {
        constructor(...args) {
          super(...args);
          for (const type of ["snapshot", "delta"]) this.addEventListener(type, event => window.__events.push({ type, bytes: event.data.length, ops: JSON.parse(event.data).ops?.map(op => op.op) }));
        }
      };
    });
    await page.goto(`http://127.0.0.1:${port}/viewer.html?surface=agent-network`);
    const status = page.locator("#status");
    await expect(status).toContainText("統括の会話 → 整理の会話");
    expect((await nodeIds(page)).length).toBeGreaterThanOrEqual(2);
    const events = () => page.evaluate(() => window.__events);
    expect((await events()).map(event => event.type)).toEqual(["snapshot"]);

    log.message("2", "worker", "lead", "終わりました");
    await expect(status).toContainText("整理の会話 → 統括の会話");
    await expect(status).toContainText("終わりました");
    const delta = (await events()).at(-1);
    expect(delta).toMatchObject({ type: "delta", ops: ["message"] });
    expect(delta.bytes).toBeLessThan(1200);

    const [link] = await graphLinkIds(page);
    await clickLink(page, link);
    await openInspector(page);
    const inspector = page.getByTestId("workbench-right-panel");
    await expect(inspector).toContainText("末尾まで読めること。");
    await expect(inspector).toContainText("終わりました");
    await page.screenshot({ path: path.join(root, "conversation.png") });

    // The server comes back with another epoch: the view starts again and stays complete.
    await stop(server);
    log.message("3", "lead", "other", "停止中の依頼");
    server = await start();
    await expect(status).toContainText("停止中の依頼", { timeout: 20_000 });
    expect((await events()).at(-1).type).toBe("snapshot");
    log.message("4", "other", "lead", "再開後の返事");
    await expect(status).toContainText("再開後の返事");
    expect((await events()).at(-1)).toMatchObject({ type: "delta", ops: ["message"] });
    expect(await canvasText(page)).not.toMatch(/orrery:|message:test/);
    await page.screenshot({ path: path.join(root, "agent-network.png") });
    console.log("screenshots", root);
  } finally { await stop(server); log.close(); }
});
