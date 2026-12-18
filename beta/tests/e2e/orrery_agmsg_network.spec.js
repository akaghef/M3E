const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const net = require("node:net");
const { spawn } = require("node:child_process");
const { test, expect } = require("@playwright/test");
const { writeFakeAgmsg } = require("../helpers/fake_agmsg.cjs");

const beta = path.join(__dirname, "../..");
const fixture = path.join(__dirname, "../fixtures/agmsg_exchange.jsonl");

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      server.close(() => resolve(port === 4173 || port === 14173 ? freePort() : port));
    });
    server.once("error", reject);
  });
}

test("connector snapshot reaches NETWORK with three devices and a time-ordered message list", async ({ page, request }) => {
  test.setTimeout(90_000);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "agmsg-network-"));
  const messagesPath = path.join(root, "messages.jsonl");
  fs.writeFileSync(messagesPath, fs.readFileSync(fixture));
  const agmsg = path.join(root, "agmsg");
  writeFakeAgmsg({ root: agmsg, messagesPath, callLog: path.join(root, "api.log"), forbiddenLog: path.join(root, "forbidden.log") });
  const snapshotPath = path.join(root, "snapshot.json");
  const connector = spawn(process.execPath, [path.join(beta, "dist/node/agmsg_orrery_connector.js")], {
    env: { ...process.env, M3E_FORBID_LIVE_DATA: "1", M3E_AGMSG_ONCE: "1", M3E_AGMSG_DIR: agmsg, M3E_AGMSG_TEAMS: "exchange", M3E_AGMSG_SNAPSHOT: snapshotPath, M3E_AGMSG_SOURCE_ID: "agmsg" },
  });
  let connectorLog = "";
  connector.stderr.on("data", (chunk) => { connectorLog += chunk; });
  const connectorCode = await new Promise((resolve) => connector.once("exit", resolve));
  expect(connectorCode, connectorLog).toBe(0);
  const port = await freePort();
  const server = spawn(process.execPath, ["e2e_test_server.js"], {
    cwd: beta,
    env: {
      ...process.env,
      M3E_PORT: String(port),
      M3E_FORBID_LIVE_DATA: "1",
      M3E_ORRERY_SOURCES: JSON.stringify([{ id: "agmsg", hostId: "file", path: snapshotPath, format: "orrery-v1" }]),
    },
  });
  let serverLog = "";
  server.stdout.on("data", (chunk) => { serverLog += chunk; });
  server.stderr.on("data", (chunk) => { serverLog += chunk; });
  try {
    let ready = false;
    const deadline = Date.now() + 60_000;
    while (Date.now() < deadline) {
      try { if ((await fetch(`http://127.0.0.1:${port}/viewer.html`)).ok) { ready = true; break; } } catch { /* server still starting */ }
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    expect(ready, serverLog.slice(-4000)).toBe(true);
    const runtime = await (await fetch(`http://127.0.0.1:${port}/api/orrery/runtime`)).json();
    expect(runtime.actors.map((actor) => actor.provenance.hostId).sort()).toEqual(["mac", "mini", "unknown", "unknown", "win"]);
    expect(runtime.relations.length).toBeGreaterThan(0);
    expect(runtime.evidence.some((item) => item.arrivedAt && item.readAt)).toBe(true);
    const id = `orrery-agmsg-${Date.now()}`;
    const node = (nodeId, parentId, children, text) => ({ id: nodeId, parentId, children, text, nodeType: "text", collapsed: false, details: "", note: "", link: "", attributes: {} });
    expect((await request.post(`http://127.0.0.1:${port}/api/maps/${id}`, { data: { version: 1, savedAt: "2026-12-18T00:00:00.000Z", state: { rootId: "root", nodes: { root: node("root", null, [], "Authoring root") } } } })).ok()).toBeTruthy();
    await page.goto(`http://127.0.0.1:${port}/viewer.html?localMapId=${id}&network=1`);
    await expect(page.locator("[data-orrery-host]")).toHaveCount(5);
    for (const host of ["mac", "win", "mini"]) await expect(page.locator(`[data-orrery-host="${host}"]`).first()).toContainText(host);
    const relation = runtime.relations.find((item) => item.evidenceIds.length === 2);
    const linkId = `orrery-relation:${encodeURIComponent(relation.id)}`;
    await page.locator("#orrery-network-panel summary").click();
    await page.getByRole("button", { name: "Pause", exact: true }).click();
    await page.getByRole("button", { name: "Fit map + NETWORK", exact: true }).click();
    const link = page.locator(`#canvas .graph-link-hit[data-link-id="${linkId}"]`);
    await expect(link).toHaveCount(1);
    await link.dispatchEvent("pointerdown", { pointerId: 21, button: 1 });
    const detail = page.locator("#orrery-network-detail");
    await expect(detail).toContainText("sent 2026-12-18T00:00:00.000Z");
    await expect(detail).toContainText("arrived 2026-12-18T00:00:03.000Z");
    await expect(detail).toContainText("read 2026-12-18T00:00:04.000Z");
    await expect(detail).toContainText("reply interval 5s");
    const text = await detail.innerText();
    expect(text.indexOf("sent 2026-12-18T00:00:00.000Z")).toBeLessThan(text.indexOf("sent 2026-12-18T00:00:02.000Z"));
    expect(text.indexOf("reply interval 5s")).toBeLessThan(text.indexOf("reply interval 3s"));
    expect(fs.existsSync(path.join(root, "forbidden.log"))).toBe(false);
  } finally {
    server.kill("SIGTERM");
    fs.rmSync(root, { recursive: true, force: true });
  }
  void serverLog;
});
