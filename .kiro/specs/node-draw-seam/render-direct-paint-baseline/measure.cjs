// Usage: node measure.cjs <beta dir> <port> <label> <out.json>
// Starts that build on its own port with a fresh data dir, loads the repository's synthetic
// 20,000-node fixture, and measures warm scope exit/enter. Same script and fixture for both builds.
const path = require("path"), fs = require("fs"), os = require("os"), { spawn } = require("child_process");
const [beta, port, label, out] = process.argv.slice(2);
const { chromium } = require(path.join(beta, "node_modules/playwright"));
const fixture = require(path.join(beta, "tests/fixtures/scope_view_large_map.js"));
const make = fixture.largeScopedMap || fixture;
const base = `http://127.0.0.1:${port}`;

(async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), "m3e-perf-"));
  const server = spawn("node", ["dist/node/start_viewer.js"], { cwd: beta, env: { ...process.env, M3E_PORT: port, M3E_DATA_DIR: data }, stdio: "ignore" });
  let browser;
  try {
    for (;;) {
      if (server.exitCode !== null) throw new Error("server exited");
      try { if ((await fetch(base + "/viewer.html")).ok) break; } catch {}
      await new Promise((r) => setTimeout(r, 100));
    }
    const state = make();
    // S sits directly under the map root so that [ and ] go straight between S (648 drawn nodes) and root (about 1,800).
    state.nodes.area.children = state.nodes.area.children.filter((id) => id !== "S");
    state.nodes.S.parentId = "root"; state.nodes.root.children.push("S");
    const res = await fetch(base + "/api/maps/import-file", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ filename: "perf.json", content: JSON.stringify(state) }) });
    const body = await res.json();
    if (!body.id) throw new Error(JSON.stringify(body));
    browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader"] });
    const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
    const errors = []; page.on("pageerror", (e) => errors.push(String(e)));
    await page.addInitScript(() => {
      window.__long = [];
      new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long.push({ start: e.startTime, d: e.duration }); }).observe({ type: "longtask", buffered: true });
      window.__bbox = 0; const orig = SVGGraphicsElement.prototype.getBBox;
      SVGGraphicsElement.prototype.getBBox = function () { window.__bbox += 1; return orig.call(this); };
    });
    await page.goto(`${base}/viewer.html?map=${body.id}&scope=S`);
    const scope = () => page.evaluate(() => document.getElementById("meta")?.dataset.scopeId);
    await page.waitForFunction(() => document.getElementById("meta")?.dataset.scopeId === "S");
    const settle = () => page.evaluate(() => new Promise((done) => {
      // Idle = 1 s without a long task.
      let last = performance.now(), n = window.__long.length;
      const t = setInterval(() => { if (window.__long.length !== n) { n = window.__long.length; last = performance.now(); } else if (performance.now() - last > 1000) { clearInterval(t); done(); } }, 50);
    }));
    await settle();
    const step = async (key, want) => {
      await page.evaluate(() => { window.__long.length = 0; window.__bbox = 0; window.__t0 = performance.now(); });
      await page.keyboard.press(key);
      await page.waitForFunction((w) => document.getElementById("meta")?.dataset.scopeId === w, want);
      const switched = await page.evaluate(() => performance.now() - window.__t0);
      await settle();
      const m = await page.evaluate(() => ({ tasks: window.__long.map((x) => Math.round(x.d)), bbox: window.__bbox }));
      return { ...m, total: m.tasks.reduce((a, b) => a + b, 0), switchedMs: Math.round(switched) };
    };
    await page.waitForSelector('#board[data-ready="true"]', { timeout: 60000 });
    await page.locator("#board").focus();
    const legs = { "S->root": [], "root->S": [] };
    for (let i = 0; i < 8; i += 1) {
      legs["S->root"].push(await step("[", "root"));
      legs["root->S"].push(await step("]", "S"));
    }
    fs.writeFileSync(out, JSON.stringify({ label, legs, errors }, null, 1));
    // The first round is warm-up for each leg.
    const med = (a) => a.slice().sort((p, q) => p - q)[Math.floor(a.length / 2)];
    for (const [name, runs] of Object.entries(legs)) {
      const warm = runs.slice(1);
      console.log(label, name, "long-task ms", warm.map((x) => x.total).join("/"), "median", med(warm.map((x) => x.total)), "| switched ms median", med(warm.map((x) => x.switchedMs)), "| getBBox", warm.at(-1).bbox);
    }
    console.log(label, "page errors", errors.length, errors[0] || "");
  } finally {
    if (browser) await browser.close();
    server.kill();
    fs.rmSync(data, { recursive: true, force: true });
  }
})().catch((e) => { console.error(label, "FAILED", e.message); process.exit(1); });
