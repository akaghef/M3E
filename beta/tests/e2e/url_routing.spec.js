// @ts-check
const { test, expect } = require("@playwright/test");

function sampleMapState() {
  return {
    rootId: "root",
    nodes: {
      root: { id: "root", text: "Root", parentId: null, children: ["sc_1"], nodeType: "folder" },
      sc_1: { id: "sc_1", text: "Scope One", parentId: "root", children: ["n_a", "n_b"], nodeType: "folder" },
      n_a: { id: "n_a", text: "Alpha Node", parentId: "sc_1", children: [], nodeType: "text" },
      n_b: { id: "n_b", text: "Beta Node", parentId: "sc_1", children: [], nodeType: "text" },
    },
    graphLinks: [],
    surfaces: {},
    viewState: { currentScopeId: "root", selectedNodeId: "root", scopeHistory: [] },
  };
}

test("canonical URLs serve Home, Viewer, Artifacts, scope paths, ?node= focus, and legacy 302 redirects", async ({ page, request }) => {
  const mapId = `url-e2e-${Date.now()}`;
  const seeded = await request.post(`/m3e/api/maps/${encodeURIComponent(mapId)}`, {
    data: { version: 1, savedAt: new Date().toISOString(), state: sampleMapState() },
  });
  expect(seeded.status()).toBe(200);

  const failedResponses = [];
  const apiPaths = [];
  page.on("response", (res) => {
    const url = new URL(res.url());
    if (res.status() >= 400 && !url.pathname.endsWith("/agent-node-session.local.json")) {
      failedResponses.push(`${res.status()} ${url.pathname}`);
    }
    if (url.pathname.includes("/api/")) apiPaths.push(url.pathname);
  });

  // 1. Home loads on /m3e/ without <base> tag and calls /m3e/api/maps
  await page.goto("/m3e/");
  await expect(page.locator("#home-map-list")).toBeVisible();
  expect(await page.locator("base").count()).toBe(0);
  expect(await page.locator('meta[name="m3e-base-path"]').getAttribute("content")).toBe("/m3e");
  await expect.poll(() => apiPaths.some((p) => p.startsWith("/m3e/api/maps")), { timeout: 10_000 }).toBe(true);

  // 2. Direct deep canonical viewer URL with scope and ?node= selects that node
  await page.goto(`/m3e/viewer/maps/${encodeURIComponent(mapId)}/scopes/sc_1?node=n_b`);
  await expect(page.locator("#board")).toHaveAttribute("data-ready", "true", { timeout: 20_000 });
  await expect(page.locator("#meta")).toContainText("selected: Beta Node", { timeout: 10_000 });
  expect(new URL(page.url()).pathname).toBe(`/m3e/viewer/maps/${encodeURIComponent(mapId)}/scopes/sc_1`);
  expect(new URL(page.url()).searchParams.get("node")).toBe("n_b");
  expect(new URL(page.url()).searchParams.has("scope")).toBe(false);
  expect(await page.locator("base").count()).toBe(0);

  // 3. Legacy /viewer.html?... redirects to canonical URL and normalizes aliases
  await page.goto(`/viewer.html?workspaceId=ws_custom&localMapId=${encodeURIComponent(mapId)}&scopeId=sc_1&mode=readonly&node=n_a`);
  await expect(page.locator("#board")).toHaveAttribute("data-ready", "true", { timeout: 20_000 });
  const redirected = new URL(page.url());
  expect(redirected.pathname).toBe(`/m3e/viewer/ws/ws_custom/maps/${encodeURIComponent(mapId)}/scopes/sc_1`);
  expect(redirected.searchParams.get("access")).toBe("view");
  expect(redirected.searchParams.get("node")).toBe("n_a");
  expect(redirected.searchParams.has("mode")).toBe(false);
  await expect(page.locator("#meta")).toContainText("selected: Alpha Node", { timeout: 10_000 });

  // 4. Artifacts page loads cleanly under /m3e/artifacts
  const artifactsRes = await page.goto("/m3e/artifacts");
  expect(artifactsRes?.status()).toBe(200);
  expect(await page.locator("base").count()).toBe(0);

  expect(failedResponses).toEqual([]);
});
