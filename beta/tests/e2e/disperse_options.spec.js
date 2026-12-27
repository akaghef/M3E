const { test, expect } = require("@playwright/test");
const { fixture, surfaceId, ready, webgl } = require("../disperse_fixture");
const { read } = require("../paint_scene");

test.use(webgl);

// Disperse has no permanent panel. Its options are in Progressive Navigation (Decision Pool 2026-12-28-001).
const PN = { Force: "scatter-force", Circular: "scatter-circular", "近傍の強調": "scatter-neighbours" };
async function choose(page, name) {
  await page.locator('[aria-label="Surface PN root"]').hover();
  await page.locator('[data-pn-node="scatter"]').hover();
  await page.locator(`[data-pn-node="${PN[name]}"]`).click();
}
const pressed = (page, name) => page.locator(`#${PN[name]}`);

test("Disperse saves only the options on this map and reloads them through the server", async ({ page, request }) => {
  const id = "disperse-" + Date.now(), url = "/api/maps/" + id;
  const doc = fixture();
  delete doc.state.surfaces[surfaceId].surfaceView.disperse;
  for (const path of [url, url + "-other"]) {
    expect((await request.post(path, { data: doc })).status()).toBe(200);
  }
  const stored = async (path = url) => (await (await request.get(path)).json()).state;
  const initial = await stored();
  const other = await stored(url + "-other");
  await page.goto("/viewer.html?localMapId=" + id + "&cloudMapId=" + id + "&renderer=webgl");
  await ready(page);
  const positions = async () => (await read(page)).nodes.map(({ id, x, y }) => [id, x, y]);
  const force = await positions();
  async function change(name, placement, neighbourEmphasis) {
    await choose(page, name);
    await expect.poll(async () => (await stored()).surfaces[surfaceId].surfaceView.disperse)
      .toEqual({ placement, neighbourEmphasis });
    const expected = structuredClone(initial);
    expected.surfaces[surfaceId].surfaceView.disperse = { placement, neighbourEmphasis };
    expect(await stored()).toEqual(expected);
  }
  await change("Circular", "circular", false);
  await change("近傍の強調", "circular", true);
  const circular = await positions();
  expect(circular).not.toEqual(force);
  await page.reload();
  await ready(page);
  expect(await positions()).toEqual(circular);
  await expect(pressed(page, "近傍の強調")).toHaveAttribute("aria-pressed", "true");
  await change("Force", "force", true);
  expect(await positions()).toEqual(force);
  expect(await stored(url + "-other")).toEqual(other);
});

test("import-file with surface=scatter saves three consecutive options without a conflict", async ({ page, request }) => {
  const doc = fixture();
  delete doc.state.scopes;
  delete doc.state.surfaces;
  const response = await request.post("/api/maps/import-file", {
    data: { filename: "relations.json", content: JSON.stringify(doc) },
  });
  expect(response.ok()).toBe(true);
  const { id } = await response.json();
  const url = "/api/maps/" + id;
  const stored = async () => (await (await request.get(url)).json()).state;
  const options = async () => (await stored()).surfaces?.[surfaceId]?.surfaceView?.disperse;
  const conflicts = [];
  page.on("response", res => {
    if (res.url().includes(url) && res.status() === 409) conflicts.push(res.url());
  });
  await page.goto("/viewer.html?map=" + id + "&surface=scatter&renderer=webgl");
  await ready(page);
  for (const [name, placement] of [["近傍の強調", "force"], ["Circular", "circular"], ["Force", "force"]]) {
    await choose(page, name);
    await expect.poll(async () => ({
      conflicts, dialog: await page.locator("#conflict-panel").isVisible(), saved: await options(),
    })).toEqual({ conflicts: [], dialog: false, saved: { placement, neighbourEmphasis: true } });
  }
  await page.reload();
  await ready(page);
  await expect(pressed(page, "近傍の強調")).toHaveAttribute("aria-pressed", "true");
  await expect(pressed(page, "Force")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#conflict-panel")).toBeHidden();
  expect(await options()).toEqual({ placement: "force", neighbourEmphasis: true });
  expect(conflicts).toEqual([]);
});
