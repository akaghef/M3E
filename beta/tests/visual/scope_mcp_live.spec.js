const { openInspector } = require("../helpers/viewer_test_utils");
const { test, expect } = require("@playwright/test");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const net = require("node:net");
const { spawn } = require("node:child_process");
const { isolatedProductServer, surfaceAction, ready } = require("./lane_helpers");
const { nodeText, labelVisible, labelCount, labelId, clickNode, expectNode } = require("../paint_scene");

// Real viewer and real MCP writes. Disposable data only. Never port 4173.
for (const key of ["M3E_SYNC_REMOTE", "M3E_NEO4J_BOLT", "M3E_NEO4J_USER", "M3E_NEO4J_PASSWORD", "M3E_NEO4J_PASSWORD_FILE", "M3E_NEO4J_DATABASE", "M3E_RECORD_STORE"]) {
  delete process.env[key];
}
process.env.M3E_FORBID_LIVE_DATA = "1";

test.use({ viewport: { width: 1920, height: 1000 }, launchOptions: { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] } });

async function exercise(page, baseUrl, hasAttribution = false) {
  const Model = require("../../dist/node/rapid_mvp.js").RapidMvpModel;
  const fixture = structuredClone(require("../fixtures/shortcut_test.json"));
  fixture.state.nodes["child-a"].nodeType = "folder";
  const state = Model.fromJSON(fixture.state).toJSON();
  const mapId = `ia45-${crypto.randomUUID()}`;
  const mapUrl = `${baseUrl}/api/maps/${mapId}`;
  expect((await page.request.post(mapUrl, { data: { state } })).status()).toBe(200);

  await page.goto(`${baseUrl}/viewer.html?map=${encodeURIComponent(mapId)}&renderer=svg&scope=child-a&partial=1`);
  await expect(page.locator("#board")).toHaveAttribute("data-ready", "true");
  await expect(page.locator("#scope-view-badge")).toContainText("nodes loaded");
  await expect(page.locator("#meta")).toHaveAttribute("data-scope-id", "child-a");
  await expect(page.locator("#meta")).toHaveAttribute("data-selected-node-id", "child-a");
  await expect.poll(() => nodeText(page, "grandchild-a1")).toContain("Grandchild A1");
  await page.evaluate(() => { window.__iaStay = true; });

  const call = async (name, args) => {
    const value = await (await page.request.post(`${baseUrl}/api/mcp/call`, { data: { name, arguments: args } })).json();
    expect(value.ok, JSON.stringify(value.error || value)).toBe(true);
    return value;
  };
  const context = await call("m3e_context", { action: "enter", target: `m3e://maps/${mapId}` });
  const imported = await call("m3e_create", {
    context_id: context.context_id,
    kind: "import_mfh",
    target: `m3e://maps/${mapId}/nodes/child-a`,
    mfh: "# Imported heading\n## Imported child",
  });
  await expect.poll(() => labelVisible(page, "Imported heading")).toBe(true);
  await expect.poll(() => labelVisible(page, "Imported child")).toBe(true);
  if (hasAttribution) {
    await page.keyboard.press("-");
    await page.keyboard.press("-");
    const id = await labelId(page, "Imported heading");
    await expectNode(page, id, 4000);
    await clickNode(page, id);
    await openInspector(page);
    const attribution = page.getByTestId("node-attribution");
    await expect(attribution.getByText(/AI agent ·/)).toHaveCount(2);
    await expect(attribution).not.toContainText(/acct_|n_[0-9]/);
    await expectNode(page, "child-a", 4000);
    await clickNode(page, "child-a");
  }
  await expect(page.locator("#meta")).toHaveAttribute("data-scope-id", "child-a");
  expect(new URL(page.url()).searchParams.get("partial")).toBe("1");
  expect(await page.evaluate(() => window.__iaStay === true)).toBe(true);

  await call("m3e_delete", { context_id: context.context_id, target: imported.created[0].uri });
  await expect.poll(() => labelCount(page, "Imported heading")).toBe(0);
  await expect.poll(() => labelCount(page, "Imported child")).toBe(0);
  await expect.poll(() => nodeText(page, "grandchild-a1")).toContain("Grandchild A1");
  await expect(page.locator("#meta")).toHaveAttribute("data-scope-id", "child-a");
  await expect(page.locator("#meta")).toHaveAttribute("data-selected-node-id", "child-a");
  expect(await page.evaluate(() => window.__iaStay === true)).toBe(true);

  await surfaceAction(page, "view", "lane-surface", "lane-direction", "lane-direction-right");
  await ready(page);
  await expect(page.locator("html")).toHaveAttribute("data-surface-view-mode", "lane");
  await expect(page.locator(".lane-title").filter({ hasText: "Grandchild A1" })).toBeVisible();
  await expect(page.locator(".lane-title").filter({ hasText: "Grandchild A2" })).toBeVisible();
  await expect(page.locator("#meta")).toHaveAttribute("data-scope-id", "child-a");
  expect(await page.evaluate(() => window.__iaStay === true)).toBe(true);

  const scope = `m3e://maps/${mapId}/scopes/child-a`;
  await call("m3e_update", { kind: "surface", context_id: context.context_id, target: scope, surface_view: "tree" });
  await call("m3e_update", { kind: "surface", context_id: context.context_id, target: scope, surface_view: "lane" });
  await page.reload();
  await ready(page);
  await expect(page.locator("html")).toHaveAttribute("data-surface-view-mode", "lane");
  await expect(page.locator(".lane-title").filter({ hasText: "Grandchild A1" })).toBeVisible();
  await call("m3e_context", { action: "leave", context_id: context.context_id });
}

test.describe("sqlite", () => {
  let running;
  test.beforeAll(async () => { running = await isolatedProductServer("m3e-ia45-", 0); });
  test.afterAll(async () => { await running?.close(); });
  test("open scope view follows MCP import and subtree delete, then Surface PN reaches Lane", async ({ page }) => {
    await exercise(page, running.baseUrl);
  });
});

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const port = probe.address().port;
      probe.close(() => resolve(port === 4173 ? freePort() : port));
    });
  });
}

test.describe("record store", () => {
  let child, baseUrl, dataDir, storeName, log;
  test.beforeAll(async () => {
    const port = await freePort();
    dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "m3e-ia45-store-"));
    storeName = `ia45-${crypto.randomUUID()}`;
    log = [];
    child = spawn(process.execPath, ["dist/node/start_viewer.js"], {
      cwd: path.resolve(__dirname, "../.."),
      env: {
        ...process.env,
        M3E_FORBID_LIVE_DATA: "1",
        M3E_PORT: String(port),
        M3E_DATA_DIR: dataDir,
        M3E_DB_FILE: "review.sqlite",
        M3E_RECORD_STORE: storeName,
        M3E_NEO4J_BOLT: "bolt://127.0.0.1:7688",
        M3E_NEO4J_USER: "",
        M3E_NEO4J_PASSWORD: "",
        M3E_NEO4J_PASSWORD_FILE: "",
        M3E_NEO4J_DATABASE: "",
        M3E_OPEN_BROWSER: "0",
        M3E_CLOUD_SYNC: "0",
        M3E_AUTO_SYNC: "0",
        M3E_SYNC_REMOTE: "",
        M3E_SKIP_SAMPLE_GENERATION: "1",
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    child.stdout.on("data", (chunk) => log.push(String(chunk)));
    child.stderr.on("data", (chunk) => log.push(String(chunk)));
    baseUrl = `http://127.0.0.1:${port}`;
    const deadline = Date.now() + 30_000;
    let last = "";
    while (Date.now() < deadline) {
      if (child.exitCode !== null) throw new Error(log.join("").slice(-2000));
      try {
        const response = await fetch(`${baseUrl}/viewer.html`);
        if (response.ok) return;
        last = String(response.status);
      } catch (error) {
        last = error.message;
      }
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    throw new Error(`record store server did not listen (${last})\n${log.join("").slice(-2000)}`);
  });
  test.afterAll(async () => {
    if (child && child.exitCode === null) {
      child.kill("SIGTERM");
      await new Promise((resolve) => child.once("exit", resolve));
    }
    if (storeName) {
      const { Neo4jDurability } = require("../../dist/node/record_store/neo4j_durability.js");
      await Neo4jDurability.drop({ uri: "bolt://127.0.0.1:7688" }, storeName);
    }
    if (dataDir) fs.rmSync(dataDir, { recursive: true, force: true });
  });
  test("open scope view follows MCP import and subtree delete, then Surface PN reaches Lane", async ({ page }) => {
    await exercise(page, baseUrl, true);
  });
});
