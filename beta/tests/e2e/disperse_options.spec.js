const { test, expect } = require("@playwright/test");
const { fixture, surfaceId, ready, webgl } = require("../disperse_fixture");
const { read } = require("../paint_scene");

test.use(webgl);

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
  const control = name => page.getByTestId("workbench-scatter-panel").getByRole("button", { name, exact: true });
  async function change(name, placement, neighbourEmphasis) {
    await control(name).click();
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
  await expect(control("近傍の強調")).toHaveAttribute("aria-pressed", "true");
  await change("Force", "force", true);
  expect(await positions()).toEqual(force);
  expect(await stored(url + "-other")).toEqual(other);
});
