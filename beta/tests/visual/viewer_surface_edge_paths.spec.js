const { test, expect } = require("@playwright/test");
const { launchViewer } = require("../helpers/viewer_test_utils");
const { nodeCount, groupCount } = require("../paint_scene");

const directions = ["left/right", "left", "right", "up/down", "up", "down"];
const modes = [
  ["Tree", "tree", true],
  ["Axial", "timeline", true],
  ["Disperse", "scatter", false],
  ["System", "system"],
];

test("viewer renders every surface mode and direction through its live edge path", async ({ page }) => {
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await launchViewer(page);

  for (const [modeLabel, mode, hasStructuredLayoutMeta = false] of modes) {
    for (const direction of directions) {
      await page.evaluate(({ mode, direction }) => {
        window.dispatchEvent(new CustomEvent("m3e:set-surface-layout", { detail: { mode, direction } }));
      }, { mode, direction });
      await expect(page.locator("#canvas")).toBeAttached();
      await expect.poll(() => nodeCount(page)).toBeGreaterThan(0);
      await expect(page.locator("#mode-meta")).toContainText(`/ ${modeLabel}`);
      await expect.poll(() => page.evaluate(() => document.documentElement.dataset.surfaceLayoutDirection)).toBe(direction);
      if (hasStructuredLayoutMeta) {
        await expect(page.locator("#mode-meta")).toContainText(`/ Normal / ${direction}`);
      }
      expect(pageErrors, `${modeLabel} ${direction}`).toEqual([]);
    }
  }

  await page.evaluate(() => {
    window.dispatchEvent(new CustomEvent("m3e:set-surface-layout", { detail: { mode: "timeline", direction: "left/right" } }));
  });
  await expect(page.locator("#mode-meta")).toContainText("/ Axial / Normal / left/right");
  await expect(page.locator("path.timeline-stem").first()).toBeAttached();
  expect(pageErrors).toEqual([]);
});

const { laneServer, surfaceAction } = require("./lane_helpers");

test.describe("Radial in the product viewer", () => {
  const open = laneServer(test);

  test("Radial settles around the root and draws both kinds of edge", async ({ page }, testInfo) => {
    const fixture = structuredClone(require("../fixtures/shortcut_test.json"));
    fixture.state.links = { relation: { id: "relation", sourceNodeId: "child-b", targetNodeId: "child-c", label: "relation" } };
    const { read } = await open(page, fixture);
    const workerStarted = page.waitForEvent("worker", worker => worker.url().includes("radial_layout"));
    await surfaceAction(page, "view", "radial-surface");
    const worker = await workerStarted;
    await expect.poll(() => page.workers().includes(worker)).toBe(false);
    await expect(page.locator("#mode-meta")).toContainText("/ Radial");
    await expect(page.locator(".edge-radial")).toHaveCount(6);
    await expect(page.locator(".graph-link[data-link-id='relation']").first()).toBeAttached();
    await expect(page.locator(".disperse-group")).toHaveCount(0);
    const centres = await page.locator("rect.node-hit").evaluateAll(rects => Object.fromEntries(rects.map(rect => {
      const b = rect.getBBox();
      return [rect.dataset.nodeId, { x: b.x + b.width / 2, y: b.y + b.height / 2 }];
    })));
    const children = ["child-a", "child-b", "child-c"].map(id => centres[id]);
    for (const axis of ["x", "y"]) {
      expect(Math.min(...children.map(p => p[axis]))).toBeLessThan(centres.root[axis]);
      expect(Math.max(...children.map(p => p[axis]))).toBeGreaterThan(centres.root[axis]);
    }
    await expect.poll(async () => {
      const state = await read();
      return state.surfaces?.[state.scopes?.["scope:root"]?.primarySurfaceId]?.kind;
    }).toBe("radial");
    await page.getByRole("button", { name: "Surface PN root", exact: true }).evaluate(el => {
      if (document.querySelector('[data-testid="progressive-navigation"]')?.classList.contains("is-open")) el.click();
    });
    await page.locator("#board").focus();
    await page.keyboard.press("Alt+v");
    await page.screenshot({ path: testInfo.outputPath("radial.png") });
    await page.reload();
    await expect(page.locator("#mode-meta")).toContainText("/ Radial");
    await expect(page.locator(".edge-radial")).toHaveCount(6);
    await surfaceAction(page, "view", "scatter-surface");
    await expect.poll(() => groupCount(page)).toBeGreaterThan(0);
    await expect(page.locator(".edge-radial")).toHaveCount(0);
  });
});
