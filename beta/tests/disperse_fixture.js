const { expect } = require("@playwright/test");

const surfaceId = "surface:root:scatter";
function fixture(placement = "force", neighbourEmphasis = false) {
  const positions = { A: [620, 240], B: [150, 500], C: [470, 200], D: [470, 500], E: [760, 500], F: [470, 800] };
  const ids = Object.keys(positions);
  const nodes = Object.fromEntries(["root", ...ids].map(id => [id, {
    id, text: id, parentId: id === "root" ? null : "root", children: id === "root" ? ids : [],
    collapsed: false, nodeType: id === "root" ? "folder" : "text", details: "", note: "", attributes: {}, link: "",
  }]));
  const links = Object.fromEntries(["AC", "EA", "BD"].map(id => [id, {
    id, sourceNodeId: id[0], targetNodeId: id[1], direction: "forward", style: "default", label: "", attributes: {},
  }]));
  const nodeViews = Object.fromEntries(Object.entries(positions).map(([id, [x, y]]) => [id, { x, y }]));
  const surfaceView = { direction: "right", space: "normal", disperse: { placement, neighbourEmphasis } };
  return { version: 1, savedAt: "2026-12-01T00:00:00.000Z", state: {
    rootId: "root", nodes, links, annotations: {},
    scopes: { "scope:root": { id: "scope:root", label: "root", rootNodeIds: ["root"], relationIds: Object.keys(links), primarySurfaceId: surfaceId } },
    surfaces: { [surfaceId]: { id: surfaceId, scopeId: "scope:root", kind: "scatter", layout: "scatter", surfaceView, nodeViews } },
  } };
}

async function ready(page) {
  await expect(page.locator("#board")).toHaveAttribute("data-ready", "true");
  await expect.poll(() => page.evaluate(() => window.m3eRenderDiagnostics())).toMatchObject({
    surface: "scatter", directPaint: true, webglActive: true, svgSceneBuilt: false, sceneElementCount: 0,
  });
  await expect.poll(() => page.evaluate(() => window.__m3eWebGLProjection.getDebugState().active)).toBe(true);
}

const webgl = { viewport: { width: 1600, height: 1000 }, reducedMotion: "reduce",
  launchOptions: { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--disable-gpu-compositing"] } };

module.exports = { fixture, surfaceId, ready, webgl };
