const { test, expect } = require("@playwright/test");
const { laneServer } = require("./lane_helpers");
const open = laneServer(test);
const fixture = require("../fixtures/lane_view.json");

test("agent modules can be toggled and removed independently on each map", async ({ page }) => {
  await open(page, fixture);
  const originalUrl = page.url();
  const menu = page.getByRole("button", { name: /^表示規則/ });
  await menu.click();
  const file = (name, source) => ({ name, mimeType: "text/javascript", buffer: Buffer.from(source) });
  await page.getByLabel("表示規則のファイル").setInputFiles([
    file("filter.mjs", 'export default {name:"担当だけ",kind:"filter",node:n=>n.id!=="diagram"}'),
    file("palette.mjs", 'export default {name:"担当色",kind:"palette",node:n=>n.id==="diagram"?"#bbddee":null}'),
  ]);
  const filter = page.getByRole("checkbox", { name: "担当だけ" });
  const palette = page.getByRole("checkbox", { name: "担当色" });
  const body = page.locator('.node-hit[data-node-id="diagram"]').first();
  const paint = () => body.evaluate(el => [getComputedStyle(el).fill, getComputedStyle(el).opacity]);
  const base = await paint();
  await filter.check();
  await expect.poll(paint).toEqual([base[0], "0.18"]);
  await palette.check();
  await expect.poll(paint).toEqual(["rgb(187, 221, 238)", "0.18"]);
  await filter.uncheck();
  await expect.poll(paint).toEqual(["rgb(187, 221, 238)", base[1]]);
  await page.reload();
  await menu.click();
  await expect(palette).toBeChecked();
  await expect(filter).not.toBeChecked();
  await filter.check();
  await palette.uncheck();
  await expect.poll(paint).toEqual([base[0], "0.18"]);
  await open(page, fixture);
  await menu.click();
  await expect(filter).toHaveCount(0);
  await expect(palette).toHaveCount(0);
  await page.goto(originalUrl);
  await menu.click();
  await expect(filter).toBeChecked();
  await page.getByRole("button", { name: "担当だけをマップから外す" }).click();
  await expect(filter).toHaveCount(0);
  await expect(palette).toBeVisible();
  await expect.poll(paint).toEqual(base);
});
