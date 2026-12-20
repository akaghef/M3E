const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const net = require("node:net");
const { spawn } = require("node:child_process");
const { test, expect } = require("@playwright/test");
const { networkChrome, networkNodes, read, graphLinkLabel, graphLinkCount, clickLink } = require("../paint_scene");
const { writeFakeAgmsg } = require("../helpers/fake_agmsg.cjs");
const { formatOrreryDisplayTime } = require("../../dist/shared/orrery_observation");

test.use({ timezoneId: "Asia/Tokyo" });
const displayClock = { timeZone: "Asia/Tokyo" };
const shown = (iso) => formatOrreryDisplayTime(iso, displayClock);

const beta = path.join(__dirname, "../..");
const worktree = path.join(beta, "..");
const shots = path.join(worktree, "LANE_SHOTS");
const fixture = path.join(__dirname, "../fixtures/agmsg_exchange.jsonl");
const observations = path.join(__dirname, "../fixtures/agmsg_exchange_observations.jsonl");
const RAW_IDS = ["m1", "m2", "m3", "m4", "m5", "01a28672-f022-7000-8000-000000000006", "agmsg:exchange"];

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

async function insideBoundary(page, device) {
  const chrome = await networkChrome(page);
  if (!chrome) {
    const boundary = page.locator(`.orrery-device-boundary[data-orrery-device="${device}"] rect`);
    await expect(boundary).toHaveCount(1);
    const box = await boundary.boundingBox();
    expect(box).toBeTruthy();
    const cards = page.locator(`[data-orrery-host="${device}"]`);
    const count = await cards.count();
    expect(count).toBeGreaterThan(0);
    for (let index = 0; index < count; index += 1) {
      const card = await cards.nth(index).boundingBox();
      expect(card).toBeTruthy();
      expect(card.x).toBeGreaterThanOrEqual(box.x - 2);
      expect(card.y).toBeGreaterThanOrEqual(box.y - 2);
      expect(card.x + card.width).toBeLessThanOrEqual(box.x + box.width + 2);
      expect(card.y + card.height).toBeLessThanOrEqual(box.y + box.height + 2);
    }
    return;
  }
  const frames = chrome.devices.filter((item) => item.hostId === device);
  expect(frames).toHaveLength(1);
  const box = frames[0];
  const cards = (await networkNodes(page)).filter((node) => node.host === device);
  expect(cards.length).toBeGreaterThan(0);
  for (const card of cards) {
    expect(card.viewport.x).toBeGreaterThanOrEqual(box.x - 2);
    expect(card.viewport.y).toBeGreaterThanOrEqual(box.y - 2);
    expect(card.viewport.x + card.viewport.width).toBeLessThanOrEqual(box.x + box.width + 2);
    expect(card.viewport.y + card.viewport.height).toBeLessThanOrEqual(box.y + box.height + 2);
  }
}

test("connector snapshot reaches NETWORK with one boundary per device and a hand-off on the edge", async ({ page, request }) => {
  test.setTimeout(120_000);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "agmsg-network-"));
  const storeDir = path.join(root, "store");
  fs.mkdirSync(storeDir, { recursive: true });
  const messagesPath = path.join(storeDir, "messages.jsonl");
  const observationsPath = path.join(storeDir, "observations.jsonl");
  fs.writeFileSync(messagesPath, fs.readFileSync(fixture));
  fs.writeFileSync(observationsPath, fs.readFileSync(observations));
  const agmsg = path.join(root, "agmsg");
  writeFakeAgmsg({ root: agmsg, messagesPath, observationsPath, callLog: path.join(root, "api.log"), forbiddenLog: path.join(root, "forbidden.log"), storeDir });
  const snapshotPath = path.join(root, "snapshot.json");
  const connector = spawn(process.execPath, [path.join(beta, "dist/node/agmsg_orrery_connector.js")], {
    env: {
      ...process.env,
      M3E_FORBID_LIVE_DATA: "1",
      M3E_AGMSG_DIR: agmsg,
      M3E_AGMSG_TEAMS: "exchange",
      M3E_AGMSG_SNAPSHOT: snapshotPath,
      M3E_AGMSG_STORE_DIR: storeDir,
      M3E_AGMSG_THIS_DEVICE: "mac",
      M3E_AGMSG_SOURCE_ID: "agmsg",
    },
  });
  let connectorLog = "";
  connector.stderr.on("data", (chunk) => { connectorLog += chunk; });
  const port = await freePort();
  let server;
  try {
    const readySnapshot = Date.now() + 10_000;
    while (Date.now() < readySnapshot && !fs.existsSync(snapshotPath)) await new Promise((resolve) => setTimeout(resolve, 50));
    expect(fs.existsSync(snapshotPath), connectorLog).toBe(true);
    server = spawn(process.execPath, ["e2e_test_server.js"], {
      cwd: beta,
      env: {
        ...process.env,
        M3E_PORT: String(port),
        M3E_FORBID_LIVE_DATA: "1",
        M3E_ORRERY_POLL_MS: "1000",
        M3E_ORRERY_SOURCES: JSON.stringify([{ id: "agmsg", hostId: "file", path: snapshotPath, format: "orrery-v1" }]),
      },
    });
    let serverLog = "";
    server.stdout.on("data", (chunk) => { serverLog += chunk; });
    server.stderr.on("data", (chunk) => { serverLog += chunk; });
    let ready = false;
    const deadline = Date.now() + 60_000;
    while (Date.now() < deadline) {
      try { if ((await fetch(`http://127.0.0.1:${port}/viewer.html`)).ok) { ready = true; break; } } catch { /* server still starting */ }
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    expect(ready, serverLog.slice(-4000)).toBe(true);
    const runtime = await (await fetch(`http://127.0.0.1:${port}/api/orrery/runtime`)).json();
    expect(runtime.actors.map((actor) => actor.provenance.hostId).sort()).toEqual(["mac", "mini", "unknown", "unknown", "win"]);
    const byId = Object.fromEntries(runtime.evidence.map((item) => [item.id, item]));
    expect(byId["agmsg:exchange:m2"].arrivedAt).toBeUndefined();
    expect(byId["agmsg:exchange:m4"].readAt).toBe("2026-12-18T00:00:08.000Z");
    expect(byId["agmsg:exchange:01a28672-f022-7000-8000-000000000006"].sentAt).toBe("2026-12-18T00:00:09.250Z");
    const id = `orrery-agmsg-${Date.now()}`;
    const node = (nodeId, parentId, children, text) => ({ id: nodeId, parentId, children, text, nodeType: "text", collapsed: false, details: "", note: "", link: "", attributes: {} });
    expect((await request.post(`http://127.0.0.1:${port}/api/maps/${id}`, { data: { version: 1, savedAt: "2026-12-18T00:00:00.000Z", state: { rootId: "root", nodes: { root: node("root", null, [], "Authoring root") } } } })).ok()).toBeTruthy();
    await page.goto(`http://127.0.0.1:${port}/viewer.html?localMapId=${id}&network=1`);
    await expect.poll(async () => (await networkChrome(page))?.hosts.length ?? await page.locator("[data-orrery-host]").count()).toBe(5);
    await page.locator("#orrery-network-panel summary").click();
    await page.getByRole("button", { name: "Pause", exact: true }).click();
    await page.getByRole("button", { name: "Fit map + NETWORK", exact: true }).click();
    await expect.poll(async () => (await networkChrome(page))?.devices.length ?? await page.locator(".orrery-device-boundary").count()).toBe(4);
    for (const device of ["mac", "win", "mini", "unknown"]) {
      const chrome = await networkChrome(page);
      if (chrome) expect(chrome.devices.find((item) => item.hostId === device)?.hostId).toBe(device);
      else await expect(page.locator(`.orrery-device-boundary[data-orrery-device="${device}"] .orrery-device-label`)).toHaveText(device);
      await insideBoundary(page, device);
    }
    const visible = async () => {
      const chrome = await networkChrome(page);
      if (!chrome) {
        return [
          ...(await page.locator("[data-orrery-host]").allInnerTexts()),
          ...(await page.locator(".graph-link-label").allInnerTexts()),
          await page.locator("#orrery-network-detail").innerText(),
        ].join("\n");
      }
      const scene = await read(page);
      return [
        ...(await networkNodes(page)).flatMap((node) => node.texts || []),
        ...scene.graphLinks.map((link) => link.label || ""),
        await page.locator("#orrery-network-detail").innerText(),
      ].join("\n");
    };
    const board = await visible();
    for (const raw of RAW_IDS) expect(board, raw).not.toContain(raw);
    expect(board).not.toContain("[to ");
    expect(board).not.toMatch(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
    fs.mkdirSync(shots, { recursive: true });
    await page.screenshot({ path: path.join(shots, "three-device-overview.png") });
    const relation = runtime.relations.find((item) => item.evidenceIds.length === 2);
    const linkId = `orrery-relation:${encodeURIComponent(relation.id)}`;
    await expect.poll(() => graphLinkLabel(page, linkId)).toContain("3.0s");
    await expect.poll(() => graphLinkLabel(page, linkId)).toContain("2 messages");
    await expect.poll(() => graphLinkLabel(page, linkId)).toContain(shown("2026-12-18T00:00:02.000Z"));
    await expect.poll(() => graphLinkCount(page, linkId)).toBe(1);
    await clickLink(page, linkId, { button: "middle", pointerId: 21 });
    const detail = page.locator("#orrery-network-detail");
    await expect(detail).toContainText(`sent ${shown("2026-12-18T00:00:00.000Z")}`);
    await expect(detail).toContainText("hand-off 5.0s");
    await expect(detail).toContainText("hand-off 3.0s");
    await expect(detail).toContainText("first");
    await expect(detail).toContainText("second");
    await expect(detail).not.toContainText("[to ");
    const text = await detail.innerText();
    expect(text.indexOf(`sent ${shown("2026-12-18T00:00:00.000Z")}`)).toBeLessThan(text.indexOf(`sent ${shown("2026-12-18T00:00:02.000Z")}`));
    expect(text.indexOf("hand-off 5.0s")).toBeLessThan(text.indexOf("hand-off 3.0s"));
    expect(text).not.toContain("arrived");
    expect(text).not.toMatch(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
    for (const raw of RAW_IDS) expect(text, raw).not.toContain(raw);
    await page.screenshot({ path: path.join(shots, "three-device-relation.png") });
    const readRelation = runtime.relations.find((item) => item.evidenceIds.includes("agmsg:exchange:m4"));
    await clickLink(page, `orrery-relation:${encodeURIComponent(readRelation.id)}`, { button: "middle", pointerId: 22 });
    await expect(detail).toContainText(`arrived ${shown("2026-12-18T00:00:07.000Z")}`);
    await expect(detail).toContainText(`read ${shown("2026-12-18T00:00:08.000Z")}`);
    expect(await detail.innerText()).not.toMatch(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
    fs.appendFileSync(messagesPath, `${JSON.stringify({ id: "flow1", team: "exchange", from: "alpha", to: "beta", at: "2026-12-18T00:00:20.000Z", body: "[to win:exchange/beta from mac]\nflow", type: "message_sent" })}\n`);
    fs.writeFileSync(path.join(storeDir, "wake"), "1");
    await expect.poll(async () => (await networkChrome(page))?.flows ?? await page.locator(".orrery-flow-mark").count(), { timeout: 15_000 }).toBe(1);
    expect(fs.existsSync(path.join(root, "forbidden.log"))).toBe(false);
  } finally {
    connector.kill("SIGTERM");
    server?.kill("SIGTERM");
    fs.rmSync(root, { recursive: true, force: true });
  }
});
