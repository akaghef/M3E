// Acceptance judge for the principle "手間は変化分に比例させる" on the viewer's save path
// (.kiro/specs/rapid-persistence-redesign/sync-principles.md). Owned by the orchestrator: an
// implementer must not edit it. The real viewer, served by the real server, toggles one node's scope
// (key f) on a 50-node map and on a 20,000-node map. The judged time is the main-thread time from the
// autosave timer firing to the Command request leaving the page: building the save (DV1). DV2 judges
// the display update: from the key press to the second animation frame after it, the edit drawn.
// DV3 and DV4 do the same for a move: grab one node (hold M), move it one sibling down or up (an arrow
// key), release M; DV3 is building its save, DV4 from pressing M to the second frame after releasing it.
// Usage: node delta_viewer_judge.mjs <beta dir>
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const BETA = path.resolve(process.argv[2] ?? ".");
const SERVER = path.join(BETA, "dist/node/start_viewer.js");
const require = createRequire(import.meta.url);
const { toSnapshot } = require(path.join(BETA, "dist/shared/record_model/to_snapshot.js"));
const { RecordWorkspaceStore } = require(path.join(BETA, "dist/node/record_store/store.js"));
const { Neo4jDurability, neo4jConnectionFromEnv } = require(path.join(BETA, "dist/node/record_store/neo4j_durability.js"));
const { chromium } = require(path.join(BETA, "node_modules/playwright"));
const WS = "ws_delta_viewer_judge";
const RATIO = 3;
const TOGGLES = 9;
const root = fs.mkdtempSync(path.join(os.tmpdir(), "m3e-delta-viewer-judge-"));
const results = [];
const made = [];
const connection = neo4jConnectionFromEnv(process.env, "M3E_TEST_NEO4J");
if (!connection || /:7687\b/.test(connection.uri)) {
  throw new Error("M3E_TEST_NEO4J_BOLT must name the disposable test Neo4j (not port 7687).");
}
// Port 7687 is refused above; the mark proves the server is the disposable test instance.
await (await import("../../../scripts/neo4j/test-instance.mjs")).requireMark(connection.uri);

function serverNeo4jEnv() {
  const env = { M3E_NEO4J_BOLT: connection.uri };
  if (connection.user) {
    env.M3E_NEO4J_USER = connection.user;
    env.M3E_NEO4J_PASSWORD = connection.password ?? "";
  }
  if (connection.database) env.M3E_NEO4J_DATABASE = connection.database;
  return env;
}

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once("error", reject);
    probe.listen(0, () => { const { port } = probe.address(); probe.close(() => resolve(port)); });
  });
}

function node(id, parentId, children, text) {
  return { id, parentId, children, collapsed: false, nodeType: "text", text, details: "", note: "", attributes: {}, link: "" };
}

function mapState(count) {
  const nodes = { root: node("root", null, [], "Root") };
  for (let i = 0; i < count; i += 1) {
    const id = `n${i}`;
    nodes[id] = node(id, "root", [], `Node ${i}`);
    nodes.root.children.push(id);
  }
  return { rootId: "root", nodes, links: {} };
}

async function start(name, count) {
  const storeName = `${name}-${randomUUID()}`;
  made.push(storeName);
  await RecordWorkspaceStore.createInNeo4j(connection, storeName, toSnapshot(WS, [{ id: "m", state: mapState(count) }]));
  const dataDir = path.join(root, name);
  fs.mkdirSync(dataDir, { recursive: true });
  const port = await freePort();
  const env = {
    ...process.env, M3E_FORBID_LIVE_DATA: "1", M3E_PORT: String(port), M3E_WORKSPACE_ID: WS,
    M3E_RECORD_STORE: storeName, M3E_DATA_DIR: dataDir, M3E_OPEN_BROWSER: "0", M3E_CLOUD_SYNC: "0", M3E_AUTO_SYNC: "0",
    M3E_SKIP_SAMPLE_GENERATION: "1", M3E_DB_FILE: "data.sqlite",
    ...serverNeo4jEnv(),
  };
  for (const k of ["M3E_SYNC_REMOTE", "M3E_NEO4J_BOLT", "M3E_NEO4J_USER", "M3E_NEO4J_PASSWORD", "M3E_NEO4J_PASSWORD_FILE", "M3E_NEO4J_DATABASE", "M3E_RECORD_STORE", "M3E_TAILSCALE_USERS", "M3E_HOST"]) delete env[k];
  Object.assign(env, serverNeo4jEnv(), { M3E_RECORD_STORE: storeName, M3E_DATA_DIR: dataDir });
  const child = spawn(process.execPath, [SERVER], { cwd: BETA, env, stdio: ["ignore", "pipe", "pipe"] });
  const log = [];
  child.stdout.on("data", (c) => log.push(String(c)));
  child.stderr.on("data", (c) => log.push(String(c)));
  const base = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 120_000;
  for (;;) {
    if (child.exitCode !== null) throw new Error(`server exited: ${log.join("").slice(-2000)}`);
    try { if ((await fetch(`${base}/api/maps`)).status === 200) break; } catch {}
    if (Date.now() > deadline) throw new Error(`server did not start: ${log.join("").slice(-2000)}`);
    await new Promise((r) => setTimeout(r, 150));
  }
  return { base, child };
}

function stop(s) {
  if (s.child.exitCode !== null) return Promise.resolve();
  return new Promise((resolve) => { s.child.once("exit", () => resolve()); s.child.kill("SIGTERM"); });
}

// Record when the autosave timer fires and when a Command request leaves the page.
const INSTRUMENT = () => {
  const w = window;
  w.__saveStart = null;
  w.__saveCosts = [];
  w.__saveStatus = [];
  const original = w.setTimeout;
  w.setTimeout = function (fn, delay, ...rest) {
    if (delay === 700 && typeof fn === "function") {
      const wrapped = (...args) => { w.__saveStart = performance.now(); return fn(...args); };
      return original.call(this, wrapped, delay, ...rest);
    }
    return original.call(this, fn, delay, ...rest);
  };
  const fetchOriginal = w.fetch;
  w.fetch = function (input, init) {
    const url = typeof input === "string" ? input : input.url;
    if (init && init.method === "POST" && /\/api\/maps\/[^/]+(\/commands)?$/.test(url) && w.__saveStart !== null) {
      w.__saveCosts.push(performance.now() - w.__saveStart);
      w.__saveStart = null;
      return fetchOriginal.call(this, input, init).then((response) => { w.__saveStatus.push(response.status); return response; });
    }
    return fetchOriginal.call(this, input, init);
  };
};

async function measure(browser, name, count) {
  const s = await start(name, count);
  const page = await browser.newPage();
  try {
    await page.addInitScript(INSTRUMENT);
    await page.goto(`${s.base}/viewer.html?ws=${WS}&map=m`, { timeout: 180_000 });
    await page.waitForFunction(() => document.title.includes("Root"), null, { timeout: 180_000 });
    await page.waitForTimeout(1500);
    await page.keyboard.press("ArrowRight");
    const paints = [];
    for (let i = 0; i < TOGGLES; i += 1) {
      paints.push(await page.evaluate(async () => {
        const t = performance.now();
        document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "f", bubbles: true }));
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        return performance.now() - t;
      }));
      await page.waitForFunction((n) => window.__saveStatus.length >= n, i + 1, { timeout: 120_000 });
    }
    const toggleSaves = await page.evaluate(() => window.__saveCosts.length);
    await page.keyboard.press("ArrowDown");
    await page.waitForTimeout(300);
    const moves = [];
    for (let i = 0; i < TOGGLES; i += 1) {
      const arrow = i % 2 === 0 ? "ArrowDown" : "ArrowUp";
      moves.push(await page.evaluate(async (arrow) => {
        const t = performance.now();
        const target = document.activeElement;
        target.dispatchEvent(new KeyboardEvent("keydown", { key: "m", code: "KeyM", bubbles: true }));
        target.dispatchEvent(new KeyboardEvent("keydown", { key: arrow, bubbles: true }));
        document.dispatchEvent(new KeyboardEvent("keyup", { key: "m", code: "KeyM", bubbles: true }));
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        return performance.now() - t;
      }, arrow));
      await page.waitForFunction((n) => window.__saveStatus.length >= n, TOGGLES + i + 1, { timeout: 120_000 });
    }
    const { costs, status } = await page.evaluate(() => ({ costs: window.__saveCosts, status: window.__saveStatus }));
    if (status.some((code) => code !== 200)) throw new Error(`${name}: a save answered ${status.join(",")}`);
    if (toggleSaves !== TOGGLES) throw new Error(`${name}: ${toggleSaves} saves for ${TOGGLES} toggles`);
    const mid = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
    return { save: mid(costs.slice(0, TOGGLES)), paint: mid(paints), moveSave: mid(costs.slice(TOGGLES)), movePaint: mid(moves) };
  } finally {
    await page.close();
    await stop(s);
  }
}

const browser = await chromium.launch();
try {
  const small = await measure(browser, "viewer-small", 50);
  const large = await measure(browser, "viewer-large", 20000);
  for (const [id, label, a, b] of [
    ["DV1", "save of a one-node scope toggle", small.save, large.save],
    ["DV2", "drawing a one-node scope toggle", small.paint, large.paint],
    ["DV3", "save of a one-step move of one node", small.moveSave, large.moveSave],
    ["DV4", "drawing a one-step move of one node", small.movePaint, large.movePaint],
  ]) {
    const ratio = b / a;
    const pass = ratio < RATIO;
    results.push(pass);
    console.log(`${pass ? "PASS" : "FAIL"} ${id} ${label} on a 50 / 20,000 node map: small ${a.toFixed(2)} ms, large ${b.toFixed(2)} ms, ratio ${ratio.toFixed(1)} (limit ${RATIO})`);
  }
} catch (error) {
  console.error(`ERROR ${error.stack ?? error}`);
  results.push(false);
} finally {
  await browser.close();
  for (const name of made) {
    try { await Neo4jDurability.drop(connection, name); } catch (error) {
      console.error(`cleanup ${name}: ${error instanceof Error ? error.message : error}`);
    }
  }
}
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} passed. temp=${root}`);
process.exit(passed === results.length && results.length > 0 ? 0 : 1);
