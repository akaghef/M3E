const { test, expect } = require("@playwright/test");

test.use({ viewport: { width: 1600, height: 1000 },
  launchOptions: { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] } });

const FORMULA = "$$\\int_0^1 \\frac{x^2}{\\sqrt{1+x}}\\,dx$$";

function formulaMap() {
  const node = (id, parentId, text, children) => ({
    id, parentId, text, children, collapsed: false, details: "", note: "", attributes: {}, link: "",
  });
  return {
    version: 1,
    savedAt: "2026-01-01T00:00:00.000Z",
    state: {
      rootId: "root",
      nodes: {
        root: node("root", null, "Root", ["tex"]),
        tex: node("tex", "root", FORMULA, []),
      },
    },
  };
}

async function openFormula(page, surface, renderer) {
  const saved = formulaMap();
  await page.route(/\/api\/maps\/[^/?]+$/, async (route) => {
    if (route.request().method() === "GET") await route.fulfill({ json: saved });
    else await route.continue();
  });
  await page.goto(`/viewer.html?map=formula-repaint&surface=${surface}&renderer=${renderer}`);
  await expect(page.locator("#board")).toHaveAttribute("data-ready", "true");
}

function agreement() {
  const scene = window.m3ePaintRead?.();
  const tex = scene?.nodes?.find((node) => node.id === "tex");
  if (!scene?.direct || !tex) return "missing";
  if ((tex.texts || []).some((text) => String(text).includes("int_0"))) return "source";
  const box = (node) => [node.x, node.y, node.width, node.height].map((value) => Math.round(value)).join(",");
  const projection = window.__m3eWebGLProjection;
  if (projection?.getSnapshot) {
    const snap = projection.getSnapshot();
    const commands = snap?.paintScene?.commands || [];
    if (commands.some((command) => command.text && String(command.text).includes("int_0"))) return "gpu-source";
    for (const node of scene.nodes) {
      const painted = (snap.nodes || []).find((item) => item.id === node.id);
      if (!painted || box(node) !== box(painted)) return `box ${node.id}`;
    }
    if (scene.surface === "tree") {
      const root = scene.nodes.find((node) => node.isRoot);
      const painted = (snap.nodes || []).find((item) => item.id === root?.id);
      const frame = root?.frame
        ? [root.frame.x, root.frame.y, root.frame.width, root.frame.height].map((value) => Math.round(value)).join(",")
        : "";
      if (!painted || frame !== box(painted)) return `frame ${frame}`;
    }
  }
  return "ok";
}

for (const surface of ["tree", "scatter"]) {
  for (const renderer of ["webgl", "svg"]) {
    test(`formula layout, scene and paint stay together on ${surface} ${renderer}`, async ({ page }) => {
      test.setTimeout(30_000);
      await openFormula(page, surface, renderer);
      // Without this, a browser that lacks WebGL would pass on the canvas path.
      await expect.poll(() => page.evaluate(() => Boolean(window.__m3eWebGLProjection?.getDebugState().active))).toBe(renderer === "webgl");
      await expect.poll(() => page.evaluate(agreement), { timeout: 15_000 }).toBe("ok");
    });
  }
}
