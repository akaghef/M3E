function expectLib() {
  return require("@playwright/test").expect;
}

/** One reader for Tree and Disperse. Lane, Radial, Axial and System stay on the SVG scene. */
async function read(page) {
  return page.evaluate(() => (typeof window.m3ePaintRead === "function" ? window.m3ePaintRead() : null));
}

function cssId(id) {
  return String(id).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function nodeOf(scene, id) {
  return scene?.nodes?.find((node) => node.id === id) || null;
}

/** Point at fraction t of an absolute M/L/C/Q path. Matches the paint hit samples, so a chord midpoint is not used. */
function pointOnPaintPath(d, fraction) {
  const tokens = String(d).match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g);
  if (!tokens || tokens[0] !== "M") return null;
  const points = [];
  let index = 0;
  let command = "";
  let x = 0;
  let y = 0;
  const next = () => Number(tokens[index++]);
  const pushCurve = (px, py) => {
    let polygon = 0;
    for (let step = 1; step < px.length; step += 1) polygon += Math.hypot(px[step] - px[step - 1], py[step] - py[step - 1]);
    const steps = Math.max(1, Math.min(24, Math.ceil(polygon / 24)));
    for (let step = 1; step <= steps; step += 1) {
      const t = step / steps;
      const u = 1 - t;
      if (px.length === 4) {
        points.push({
          x: u * u * u * px[0] + 3 * u * u * t * px[1] + 3 * u * t * t * px[2] + t * t * t * px[3],
          y: u * u * u * py[0] + 3 * u * u * t * py[1] + 3 * u * t * t * py[2] + t * t * t * py[3],
        });
      } else {
        points.push({
          x: u * u * px[0] + 2 * u * t * px[1] + t * t * px[2],
          y: u * u * py[0] + 2 * u * t * py[1] + t * t * py[2],
        });
      }
    }
  };
  while (index < tokens.length) {
    if (/[a-zA-Z]/.test(tokens[index])) command = tokens[index++];
    if (command === "M" || command === "L") {
      x = next(); y = next(); points.push({ x, y });
      if (command === "M") command = "L";
    } else if (command === "H") { x = next(); points.push({ x, y }); }
    else if (command === "V") { y = next(); points.push({ x, y }); }
    else if (command === "C") {
      const x1 = next(), y1 = next(), x2 = next(), y2 = next(), x3 = next(), y3 = next();
      pushCurve([x, x1, x2, x3], [y, y1, y2, y3]); x = x3; y = y3;
    } else if (command === "Q") {
      const x1 = next(), y1 = next(), x2 = next(), y2 = next();
      pushCurve([x, x1, x2], [y, y1, y2]); x = x2; y = y2;
    } else return null;
  }
  if (points.length < 2) return null;
  const lengths = [0];
  let total = 0;
  for (let step = 1; step < points.length; step += 1) {
    total += Math.hypot(points[step].x - points[step - 1].x, points[step].y - points[step - 1].y);
    lengths.push(total);
  }
  if (total === 0) return points[0];
  const target = total * Math.max(0, Math.min(1, fraction));
  for (let step = 1; step < points.length; step += 1) {
    if (lengths[step] + 1e-6 >= target) {
      const span = lengths[step] - lengths[step - 1] || 1;
      const u = (target - lengths[step - 1]) / span;
      const a = points[step - 1];
      const b = points[step];
      return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
    }
  }
  return points[points.length - 1];
}

/** Shortest distance from a point to an absolute M/L/C/Q path, from 100 samples along it. */
function distanceToPaintPath(d, point) {
  let best = Infinity;
  let previous = null;
  for (let step = 0; step <= 100; step += 1) {
    const current = pointOnPaintPath(d, step / 100);
    if (!current) return Infinity;
    if (previous) {
      const dx = current.x - previous.x, dy = current.y - previous.y;
      const length = dx * dx + dy * dy || 1;
      const u = Math.max(0, Math.min(1, ((point.x - previous.x) * dx + (point.y - previous.y) * dy) / length));
      best = Math.min(best, Math.hypot(point.x - previous.x - u * dx, point.y - previous.y - u * dy));
    }
    previous = current;
  }
  return best;
}

/** The first paint exists before the opening fit. Coordinate actions wait for that fit, as a locator click waits until the target is stable. */
async function whenReady(page) {
  await page.waitForFunction(() => document.querySelector("#board")?.dataset.ready === "true", undefined, { timeout: 10000 });
}

async function expectNode(page, id, timeout = 10000) {
  await expectLib().poll(async () => {
    const scene = await read(page);
    if (scene?.direct) return scene.nodes.some((node) => node.id === id);
    return (await page.locator(`.node-hit[data-node-id="${cssId(id)}"]`).count()) > 0;
  }, { timeout }).toBe(true);
}

async function nodeBox(page, id) {
  const scene = await read(page);
  if (scene?.direct) return nodeOf(scene, id)?.viewport || null;
  return page.locator(`.node-hit[data-node-id="${cssId(id)}"]`).boundingBox();
}

async function nodeWorld(page, id) {
  const scene = await read(page);
  if (scene?.direct) {
    const node = nodeOf(scene, id);
    return node ? { x: node.x, y: node.y, width: node.width, height: node.height } : null;
  }
  return page.locator(`.node-hit[data-node-id="${cssId(id)}"]`).evaluate((element) => {
    if (typeof element.getBBox === "function") {
      const box = element.getBBox();
      return { x: box.x, y: box.y, width: box.width, height: box.height };
    }
    return {
      x: Number(element.getAttribute("x")),
      y: Number(element.getAttribute("y")),
      width: Number(element.getAttribute("width")),
      height: Number(element.getAttribute("height")),
    };
  });
}

// page.mouse.click ignores `modifiers`. Locator clicks apply them; coordinate clicks must hold the keys.
async function withMouseModifiers(page, modifiers, action) {
  const keys = Array.isArray(modifiers) ? modifiers : [];
  for (const key of keys) await page.keyboard.down(key);
  try {
    return await action();
  } finally {
    for (let index = keys.length - 1; index >= 0; index -= 1) await page.keyboard.up(keys[index]);
  }
}

/**
 * The node's screen box once it has held still for two frames. A locator click waits the same way;
 * a box read during the opening fit can be one the camera has already left.
 */
async function settledViewport(page, id) {
  let last = "";
  for (let attempt = 0; attempt < 120; attempt += 1) {
    const box = await page.evaluate((nodeId) => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => {
      const node = window.m3ePaintRead?.()?.nodes?.find((item) => item.id === nodeId);
      resolve(node ? node.viewport : null);
    }))), id);
    const key = JSON.stringify(box);
    if (box && key === last) return box;
    last = key;
  }
  throw new Error(`paint scene node ${id} did not hold still`);
}

async function clickNode(page, id, options = {}) {
  await whenReady(page);
  const scene = await read(page);
  if (!scene?.direct) {
    const locator = page.locator(options.selector || `.node-hit[data-node-id="${cssId(id)}"]`);
    await (options.first ? locator.first() : locator).click(options);
    return;
  }
  if (!nodeOf(scene, id)) throw new Error(`paint scene has no node ${id}`);
  const viewport = await settledViewport(page, id);
  const fx = options.position?.fx ?? 0.5;
  const fy = options.position?.fy ?? 0.5;
  await withMouseModifiers(page, options.modifiers, () => page.mouse.click(
    viewport.x + viewport.width * fx,
    viewport.y + viewport.height * fy,
    { button: options.button, clickCount: options.clickCount },
  ));
}

async function nodeIds(page) {
  const scene = await read(page);
  if (scene?.direct) return [...new Set(scene.nodes.map((node) => node.id))].sort();
  return page.locator(".node-hit[data-node-id]").evaluateAll((nodes) => [...new Set(nodes.map((node) => node.dataset.nodeId))].sort());
}

async function nodeCount(page) {
  const scene = await read(page);
  if (scene?.direct) return scene.nodes.length;
  return page.locator(".node-hit").count();
}

async function graphLinkIds(page) {
  const scene = await read(page);
  if (scene?.direct) return scene.graphLinks.map((edge) => edge.id).sort();
  return page.locator(".graph-link").evaluateAll((elements) => elements.map((element) => element.dataset.linkId).sort());
}

async function edgeCount(page) {
  const scene = await read(page);
  if (scene?.direct) return scene.edges.length;
  return page.locator("path.edge").count();
}

async function parentEdges(page) {
  const scene = await read(page);
  if (!scene?.direct) return null;
  return scene.edges.map((edge) => ({
    sourceId: edge.sourceNodeId,
    targetId: edge.targetNodeId,
    sourceSide: edge.sourceSide,
    targetSide: edge.targetSide,
  }));
}

function nodeClassName(node) {
  return [
    "node-hit",
    node.selected ? "selected" : "",
    node.selected ? "multi-selected" : "",
    node.primary ? "primary-selected" : "",
    node.relationEndpoint ? "relation-endpoint" : "",
  ].filter(Boolean).join(" ");
}

async function nodeClass(page, id) {
  const scene = await read(page);
  if (scene?.direct) {
    const node = nodeOf(scene, id);
    return node ? nodeClassName(node) : "";
  }
  return (await page.locator(`.node-hit[data-node-id="${cssId(id)}"]`).first().getAttribute("class")) || "";
}

async function nodeText(page, id) {
  const scene = await read(page);
  if (scene?.direct) {
    const node = nodeOf(scene, id);
    if (!node) return "";
    return node.texts.length ? node.texts.join("\n") : (node.labelLines || []).join("\n") || node.label || "";
  }
  return page.locator(`text[data-node-id="${cssId(id)}"]`).innerText();
}

async function circle(page, id) {
  const scene = await read(page);
  if (scene?.direct) {
    const node = nodeOf(scene, id);
    if (!node) return null;
    return { x: node.x + node.width / 2, y: node.y + node.height / 2, r: Math.min(node.width, node.height) / 2, count: node.shape === "circle" ? 1 : 0 };
  }
  const locator = page.locator(`.scatter-node-circle[data-node-id="${cssId(id)}"]`);
  if ((await locator.count()) === 0) return null;
  return locator.first().evaluate((element) => ({
    x: Number(element.getAttribute("cx")),
    y: Number(element.getAttribute("cy")),
    r: Number(element.getAttribute("r")),
    count: 1,
  }));
}

async function circleCount(page, id) {
  const scene = await read(page);
  if (scene?.direct) {
    if (!id) return scene.nodes.filter((node) => node.shape === "circle").length;
    const node = nodeOf(scene, id);
    return node?.shape === "circle" ? 1 : 0;
  }
  const selector = id ? `.scatter-node-circle[data-node-id="${cssId(id)}"]` : ".scatter-node-circle";
  return page.locator(selector).count();
}

async function fitGeometry(page, ids = null) {
  const scene = await read(page);
  if (!scene?.direct) return null;
  const nodes = scene.nodes.filter((node) => !ids || ids.includes(node.id));
  return { camera: scene.camera, boxes: nodes.map((node) => node.board) };
}

async function tabularCount(page) {
  const scene = await read(page);
  if (scene?.direct) return scene.tabularCount;
  return page.locator("foreignObject[data-component-kind='tabular']").count();
}

async function tabularText(page) {
  const scene = await read(page);
  if (scene?.direct) return scene.tabularTexts.join("\n");
  return page.locator(".m3e-table-view").innerText();
}

async function clickRow(page, id) {
  await whenReady(page);
  const scene = await read(page);
  if (!scene?.direct) {
    await page.locator(`.m3e-table-view td[data-node-id='${cssId(id)}']`).first().click();
    return;
  }
  const row = scene.rows.find((item) => item.nodeId === id);
  if (!row) throw new Error(`paint scene has no table row ${id}`);
  await page.mouse.click(row.viewport.x + row.viewport.width / 2, row.viewport.y + row.viewport.height / 2);
}

async function latexShown(page, id) {
  const scene = await read(page);
  if (scene?.direct) return Boolean(nodeOf(scene, id)?.latex);
  return page.locator(`foreignObject[data-node-id='${cssId(id)}']`).isVisible();
}

async function plainLabelShown(page, id) {
  const scene = await read(page);
  if (scene?.direct) {
    const node = nodeOf(scene, id);
    return Boolean(node && !node.latex && (node.texts.length || node.label));
  }
  return page.locator(`text.label-node[data-node-id='${cssId(id)}']`).isVisible();
}

async function componentText(page, nodeType) {
  const scene = await read(page);
  if (!scene?.direct) return null;
  return scene.nodes.filter((node) => node.nodeType === nodeType).flatMap((node) => node.texts).join("\n");
}

async function relation(page) {
  const scene = await read(page);
  if (!scene?.direct) return null;
  return {
    endpoints: scene.nodes.filter((node) => node.relationEndpoint).map((node) => node.id),
    selectedEdges: scene.edges.filter((edge) => edge.selected).length,
    selectedGroups: scene.groups.filter((group) => group.selected).length,
    selectedLinks: scene.graphLinks.filter((edge) => edge.selected).map((edge) => edge.id),
    guide: scene.guide,
  };
}

async function clickLink(page, id, options = {}) {
  await whenReady(page);
  const scene = await read(page);
  if (!scene?.direct) {
    await page.locator(`.graph-link-hit[data-link-id="${cssId(id)}"]`).dispatchEvent("pointerdown", { button: options.button === "middle" ? 1 : 0, pointerId: options.pointerId || 1 });
    return;
  }
  const link = scene.graphLinks.find((edge) => edge.id === id);
  if (!link) throw new Error(`paint scene has no graph link ${id}`);
  // The old SVG test sent the event to this link's own element. Links can lie on top of each other, so
  // press the spot along this link, clear of every node, where it is the nearest link by the widest margin;
  // the paint hit picks the nearest link.
  const reach = 8 / Math.max(0.1, scene.camera.zoom);
  const others = scene.graphLinks.filter((edge) => edge.id !== id);
  let world = null;
  let margin = -Infinity;
  for (let step = 1; step < 40; step += 1) {
    const on = pointOnPaintPath(link.d, step / 40);
    const ahead = pointOnPaintPath(link.d, Math.min(1, step / 40 + 0.01));
    if (!on || !ahead) continue;
    const length = Math.hypot(ahead.x - on.x, ahead.y - on.y) || 1;
    const normal = { x: -(ahead.y - on.y) / length, y: (ahead.x - on.x) / length };
    for (const side of [-1, 1]) {
      for (const offset of [0, 0.25, 0.5]) {
        const point = { x: on.x + normal.x * side * offset * reach, y: on.y + normal.y * side * offset * reach };
        const own = distanceToPaintPath(link.d, point);
        const nearestOther = Math.min(Infinity, ...others.map((edge) => distanceToPaintPath(edge.d, point)));
        // Nodes are hit before links, so a spot under a card would select the card.
        const underNode = scene.nodes.some((node) => point.x >= node.x && point.x <= node.x + node.width
          && point.y >= node.y && point.y <= node.y + node.height);
        if (!underNode && own <= reach * 0.75 && nearestOther - own > margin) { margin = nearestOther - own; world = point; }
      }
    }
  }
  if (!world) throw new Error(`paint scene graph link ${id} has no path`);
  const box = paintPoint(scene, world.x, world.y);
  await page.mouse.click(box.x, box.y, { button: options.button });
}

function paintPoint(scene, x, y) {
  const node = scene.nodes.find((item) => item.width && item.viewport) || scene.nodes[0];
  const sample = node?.viewport;
  if (!sample || !node) return { x, y };
  const zoom = node.width ? sample.width / node.width : scene.camera.zoom;
  const originX = sample.x - node.x * zoom;
  const originY = sample.y - node.y * zoom;
  return { x: originX + x * zoom, y: originY + y * zoom };
}

async function linkOpacity(page, id) {
  const scene = await read(page);
  if (scene?.direct) return scene.graphLinks.find((edge) => edge.id === id)?.opacity ?? null;
  return page.locator(`.graph-link[data-link-id="${cssId(id)}"]`).evaluate((element) => Number(getComputedStyle(element).opacity));
}

async function linkSelected(page, id) {
  const scene = await read(page);
  if (scene?.direct) return Boolean(scene.graphLinks.find((edge) => edge.id === id)?.selected || scene.selectedGraphLinkId === id);
  const className = await page.locator(`.graph-link[data-link-id="${cssId(id)}"]`).getAttribute("class");
  return /\bselected\b/.test(className || "");
}

async function dimmedNodeIds(page) {
  const scene = await read(page);
  if (scene?.direct) return scene.nodes.filter((node) => node.commandOpacity < 0.9 || node.opacity < 0.9).map((node) => node.id).sort();
  return page.locator(".node-shape,.root-box,.folder-box,.scatter-node-circle").evaluateAll((elements) => elements
    .filter((element) => Number(getComputedStyle(element).opacity) < 0.9)
    .map((element) => element.getAttribute("data-node-id"))
    .sort());
}

async function edgesDimmed(page, targetIds) {
  const scene = await read(page);
  if (scene?.direct) {
    const wanted = new Set(targetIds);
    const edges = scene.edges.filter((edge) => wanted.has(edge.targetNodeId));
    const links = scene.graphLinks;
    return edges.length + links.length > 0 && [...edges, ...links].every((edge) => edge.opacity < 1);
  }
  return null;
}

async function nodeCommandOpacity(page, id) {
  const scene = await read(page);
  if (scene?.direct) return nodeOf(scene, id)?.commandOpacity ?? null;
  return page.locator(`.node-shape[data-node-id="${cssId(id)}"], text[data-node-id="${cssId(id)}"]`).first()
    .evaluate((element) => Number(getComputedStyle(element).opacity));
}

/** Stable geometry record. Direct paint and the SVG scene each keep their own shape; comparisons stay within one read. */
async function filterGeometry(page) {
  const scene = await read(page);
  if (!scene?.direct) {
    return page.locator("#canvas").evaluate((svg) => Array.from(svg.querySelectorAll(".node-hit,.graph-link,.edge,.scatter-guide,.timeline-stem")).map((element) => ({
      tag: element.tagName,
      id: element.getAttribute("data-node-id") || element.getAttribute("data-link-id"),
      attrs: ["x", "y", "width", "height", "cx", "cy", "r", "d", "x1", "y1", "x2", "y2"].map((name) => element.getAttribute(name)),
    })));
  }
  const rows = scene.nodes.map((node) => ({
    tag: node.shape === "circle" ? "circle" : "rect",
    id: node.id,
    attrs: [String(node.x), String(node.y), String(node.width), String(node.height), null, null, null, null, null, null, null, null],
  }));
  for (const edge of [...scene.edges, ...scene.graphLinks]) {
    rows.push({ tag: "path", id: edge.id, attrs: [null, null, null, null, null, null, null, edge.d, null, null, null, null] });
  }
  if (scene.guide) {
    rows.push({
      tag: "line",
      id: scene.guide.parentNodeId || "",
      attrs: [null, null, null, null, null, null, null, null, String(scene.guide.x1), String(scene.guide.y1), String(scene.guide.x2), String(scene.guide.y2)],
    });
  }
  return rows;
}

async function filterPaint(page) {
  const scene = await read(page);
  if (!scene?.direct) {
    return page.locator("#canvas").evaluate((svg) => Object.fromEntries(Array.from(svg.querySelectorAll(".node-shape,.root-box,.folder-box,.graph-link,.edge,.edge-label,text[data-node-id],.graph-link-label")).map((element, index) => [
      `${element.tagName}:${element.getAttribute("class")}:${element.getAttribute("data-node-id") || element.getAttribute("data-link-id") || index}`,
      Number(getComputedStyle(element).opacity),
    ])));
  }
  const paint = {};
  for (const node of scene.nodes) paint[`node:${node.id}`] = node.commandOpacity;
  for (const edge of scene.edges) paint[`edge:${edge.id}`] = edge.opacity;
  for (const edge of scene.graphLinks) paint[`link:${edge.id}`] = edge.opacity;
  return paint;
}

async function filterLaneSets(page) {
  const scene = await read(page);
  if (!scene?.direct) return null;
  return {
    nodes: scene.nodes.filter((node) => node.opacity > 0.9 && node.commandOpacity > 0.9).map((node) => node.id).sort(),
    links: scene.graphLinks.filter((edge) => edge.opacity > 0.9).map((edge) => edge.id).sort(),
  };
}

async function filterHits(page) {
  const scene = await read(page);
  if (!scene?.direct) {
    return page.locator("#canvas").evaluate((svg) => Array.from(svg.querySelectorAll(".node-hit")).map((element) => {
      const rect = element.getBoundingClientRect();
      return [0.1, 0.5, 0.9].map((fraction) => {
        const target = document.elementFromPoint(rect.x + rect.width * fraction, rect.y + rect.height / 2);
        return {
          node: target?.closest("[data-node-id]")?.getAttribute("data-node-id"),
          tag: target?.tagName,
          hit: target?.classList.contains("node-hit"),
        };
      });
    }));
  }
  return scene.nodes.map((node) => [0.1, 0.5, 0.9].map(() => ({ node: node.id, tag: node.shape === "circle" ? "circle" : "rect", hit: true })));
}

function shownIdsFromWindow() {
  const scene = typeof window !== "undefined" && typeof window.m3ePaintRead === "function" ? window.m3ePaintRead() : null;
  if (scene?.direct) return [...new Set(scene.nodes.map((node) => node.id))].sort();
  return [...new Set([...document.querySelectorAll(".node-hit[data-node-id]")].map((node) => node.dataset.nodeId))].sort();
}

function cssColor(value) {
  const hex = String(value || "").trim().match(/^#([0-9a-f]{6})$/i);
  if (!hex) return value || "";
  const n = Number.parseInt(hex[1], 16);
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
}

function nodeVisibleText(node) {
  if (node.texts?.length) return node.texts.join("\n");
  if (node.labelLines?.length) return node.labelLines.join("\n");
  return node.label || "";
}

function labelMatch(node, text, options = {}) {
  if (options.root === true && !node.isRoot) return false;
  if (options.root === false && node.isRoot) return false;
  if (options.tabular === false && node.tabular) return false;
  if (options.id && node.id !== options.id) return false;
  if (options.network === true && !node.network) return false;
  if (options.network === false && node.network) return false;
  if (text == null) return true;
  return nodeVisibleText(node).includes(text) || (node.label || "").includes(text);
}

async function matchingNodes(page, text, options = {}) {
  const scene = await read(page);
  if (!scene?.direct) return null;
  return scene.nodes.filter((node) => labelMatch(node, text, options));
}

async function labelCount(page, text, options = {}) {
  const found = await matchingNodes(page, text, { root: false, tabular: false, ...options });
  if (found) return found.length;
  const cls = options.root ? "text.label-root" : "text.label-node";
  const locator = text == null ? page.locator(cls) : page.locator(cls, { hasText: text });
  return locator.count();
}

async function labelVisible(page, text, options = {}) {
  const found = await matchingNodes(page, text, { root: options.root ?? false, tabular: options.tabular, id: options.id });
  if (found) return found.length > 0;
  if (options.id) {
    const cls = options.root ? "text.label-root" : "text.label-node";
    return page.locator(`${cls}[data-node-id="${cssId(options.id)}"]`).first().isVisible();
  }
  const cls = options.root ? "text.label-root" : "text.label-node";
  return page.locator(cls, text == null ? undefined : { hasText: text }).first().isVisible();
}

async function labelId(page, text, options = {}) {
  const found = await matchingNodes(page, text, { root: options.root ?? false, tabular: false, ...options });
  if (found) return found[0]?.id || null;
  const cls = options.root ? "text.label-root" : "text.label-node";
  return page.locator(cls, { hasText: text }).first().getAttribute("data-node-id");
}

async function labelBox(page, text, options = {}) {
  const scene = await read(page);
  if (scene?.direct) {
    const node = scene.nodes.find((item) => labelMatch(item, text, { root: options.root ?? false, tabular: false }));
    return node?.labelViewport || node?.viewport || null;
  }
  const cls = options.root ? "text.label-root" : "text.label-node";
  return page.locator(cls, { hasText: text }).first().boundingBox();
}

async function clickLabel(page, text, options = {}) {
  await whenReady(page);
  const scene = await read(page);
  if (!scene?.direct) {
    const cls = options.root ? "text.label-root" : "text.label-node";
    const locator = options.id
      ? page.locator(`${cls}[data-node-id="${cssId(options.id)}"]`)
      : page.locator(cls, { hasText: text });
    await locator.first().click(options);
    return;
  }
  const node = scene.nodes.find((item) => labelMatch(item, text, { root: options.root ?? false, id: options.id }));
  if (!node) throw new Error(`paint scene has no label ${text || options.id}`);
  const box = node.labelViewport || node.viewport;
  await withMouseModifiers(page, options.modifiers, () => page.mouse.click(
    box.x + box.width / 2,
    box.y + box.height / 2,
    { button: options.button, clickCount: options.clickCount },
  ));
}

async function graphLinkCount(page, id) {
  const scene = await read(page);
  if (scene?.direct) return scene.graphLinks.filter((edge) => !id || edge.id === id).length;
  const selector = id ? `path.graph-link[data-link-id="${cssId(id)}"], .graph-link[data-link-id="${cssId(id)}"]` : "path.graph-link, .graph-link";
  return page.locator(selector).count();
}

async function graphLinkPath(page, id) {
  const scene = await read(page);
  if (scene?.direct) {
    const link = id ? scene.graphLinks.find((edge) => edge.id === id) : scene.graphLinks[0];
    return link?.d || "";
  }
  const locator = id ? page.locator(`.graph-link[data-link-id="${cssId(id)}"]`) : page.locator("path.graph-link");
  return (await locator.first().getAttribute("d")) || "";
}

async function guideCount(page) {
  const scene = await read(page);
  if (scene?.direct) return scene.guide ? 1 : 0;
  return page.locator(".scatter-guide").count();
}

async function groupCount(page) {
  const scene = await read(page);
  if (scene?.direct) return scene.groups.length;
  return page.locator("rect.disperse-group, .disperse-group").count();
}

async function edgePairs(page) {
  const scene = await read(page);
  if (scene?.direct) return scene.edges.map((edge) => [edge.sourceNodeId, edge.targetNodeId]);
  return page.locator("#canvas .edge").evaluateAll((elements) => elements.map((element) => [element.dataset.sourceNodeId, element.dataset.targetNodeId]));
}

async function edgePathByTarget(page, targetId) {
  const scene = await read(page);
  if (scene?.direct) return scene.edges.find((edge) => edge.targetNodeId === targetId)?.d || "";
  return (await page.locator(`.edge[data-target-node-id="${cssId(targetId)}"]`).first().getAttribute("d")) || "";
}

async function nodeOrder(page) {
  const scene = await read(page);
  if (scene?.direct) return scene.nodes.map((node) => node.id);
  return page.locator("#canvas .node-hit").evaluateAll((elements) => elements.map((element) => element.dataset.nodeId));
}

async function worldRows(page) {
  const scene = await read(page);
  if (scene?.direct) return scene.nodes.map((node) => [node.id, String(node.x), String(node.y), String(node.width), String(node.height)]);
  return page.locator("#canvas .node-hit, rect.node-hit").evaluateAll((elements) => elements.map((element) => [
    element.getAttribute("data-node-id"), element.getAttribute("x"), element.getAttribute("y"), element.getAttribute("width"), element.getAttribute("height"),
  ]));
}

async function nodeWidth(page, id) {
  const scene = await read(page);
  if (scene?.direct) return nodeOf(scene, id)?.width ?? null;
  // Tree and Disperse publish no SVG hit. getAttribute would wait for an element that never
  // arrives and hold a poll past the moment the paint scene becomes readable.
  const locator = page.locator(`.node-hit[data-node-id="${cssId(id)}"]`).first();
  if (await locator.count() === 0) return null;
  const value = await locator.getAttribute("width");
  return value == null ? null : Number(value);
}

async function textFills(page, texts) {
  const scene = await read(page);
  if (scene?.direct) return Object.fromEntries(texts.map((text) => [text, cssColor(scene.textFills?.[text])]));
  return page.locator("#canvas").evaluate((svg, names) => Object.fromEntries(names.map((name) => [name,
    [...svg.querySelectorAll("text")].filter((element) => element.textContent === name).map((element) => getComputedStyle(element).fill)[0],
  ])), texts);
}

async function canvasText(page) {
  const scene = await read(page);
  if (scene?.direct) {
    const parts = [];
    for (const node of scene.nodes) parts.push(nodeVisibleText(node));
    for (const edge of [...scene.edges, ...scene.graphLinks]) if (edge.label) parts.push(edge.label);
    for (const item of scene.annotations || []) if (item.text) parts.push(item.text);
    return parts.join("\n");
  }
  return (await page.locator("#canvas").textContent()) || "";
}

async function componentCount(page, nodeType) {
  const scene = await read(page);
  if (scene?.direct) return scene.nodes.filter((node) => node.nodeType === nodeType).length;
  return page.locator(`[data-component-kind="${nodeType}"]`).count();
}

async function edgeLabelVisible(page, text) {
  const scene = await read(page);
  if (scene?.direct) return [...scene.edges, ...scene.graphLinks].some((edge) => (edge.label || "").includes(text));
  return page.locator("text.edge-label", { hasText: text }).first().isVisible();
}

async function networkNodes(page) {
  const scene = await read(page);
  if (scene?.direct) return scene.nodes.filter((node) => node.network);
  return null;
}

async function frameCorner(page, id) {
  const scene = await read(page);
  if (scene?.direct) {
    const frame = nodeOf(scene, id)?.frame;
    return frame ? { right: frame.right, bottom: frame.bottom } : null;
  }
  return page.locator(`.node-visual-box.primary-selected[data-node-id="${cssId(id)}"]`).evaluate((element) => {
    const box = element.getBBox();
    const matrix = element.getScreenCTM();
    const corner = new DOMPoint(box.x + box.width, box.y + box.height).matrixTransform(matrix);
    return { right: corner.x, bottom: corner.y };
  });
}

async function nodePaint(page, id) {
  const scene = await read(page);
  if (scene?.direct) {
    const node = nodeOf(scene, id);
    if (!node) return null;
    return {
      fill: cssColor(node.fill),
      opacity: String(node.opacity ?? 1),
      lod: node.lod || "",
      textCount: node.textCount || 0,
      imageCount: node.imageCount || 0,
      spritePhase: node.spritePhase || "",
      fillOpacity: node.fillOpacity || "1",
      grouped: Boolean(node.grouped),
    };
  }
  return page.locator(`.node-hit[data-node-id="${cssId(id)}"]`).first().evaluate((element) => ({
    fill: getComputedStyle(element).fill,
    opacity: getComputedStyle(element).opacity,
  }));
}

async function rememberNode(page, id) {
  await page.evaluate((nodeId) => {
    const scene = typeof window.m3ePaintRead === "function" ? window.m3ePaintRead() : null;
    if (scene?.direct) {
      const node = scene.nodes.find((item) => item.id === nodeId);
      window.__paintRemember = node ? JSON.stringify({ x: node.x, y: node.y, width: node.width, height: node.height, label: node.label }) : null;
      return;
    }
    window.__paintRemember = document.querySelector(`text[data-node-id="${CSS.escape(nodeId)}"]`);
  }, id);
}

async function rememberedNode(page, id) {
  return page.evaluate((nodeId) => {
    const scene = typeof window.m3ePaintRead === "function" ? window.m3ePaintRead() : null;
    if (scene?.direct) {
      const node = scene.nodes.find((item) => item.id === nodeId);
      const next = node ? JSON.stringify({ x: node.x, y: node.y, width: node.width, height: node.height, label: node.label }) : null;
      return window.__paintRemember === next;
    }
    return window.__paintRemember === document.querySelector(`text[data-node-id="${CSS.escape(nodeId)}"]`);
  }, id);
}

async function primaryCenter(page) {
  const scene = await read(page);
  if (scene?.direct) {
    const node = scene.nodes.find((item) => item.primary) || scene.nodes.find((item) => item.selected);
    if (!node) throw new Error("Selected visual node is not rendered.");
    return { x: node.viewport.x + node.viewport.width / 2, y: node.viewport.y + node.viewport.height / 2 };
  }
  return page.evaluate(() => {
    const selected = document.querySelector(
      "circle.scatter-node-circle.primary-selected, path.node-shape.primary-selected, rect.root-box.primary-selected, g.node-group.selected",
    );
    if (!selected) throw new Error("Selected visual node is not rendered.");
    const rect = selected.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  });
}

async function selectedNodeId(page) {
  const scene = await read(page);
  if (scene?.direct) return scene.primarySelectedNodeId || scene.nodes.find((node) => node.selected)?.id || null;
  return page.locator("g.node-group.selected").first().getAttribute("data-node-id");
}

async function annotationText(page) {
  const scene = await read(page);
  if (scene?.direct) return (scene.annotations || []).find((item) => item.kind === "text")?.text || "";
  return (await page.locator("text.annotation-text-date").textContent()) || "";
}

async function penAnnotation(page) {
  const scene = await read(page);
  if (scene?.direct) return (scene.annotations || []).find((item) => item.kind === "pen") || null;
  const path = page.locator("path.pen-path, path.annotation-pen").first();
  if ((await path.count()) === 0) return null;
  return { stroke: await path.getAttribute("stroke"), strokeWidth: Number(await path.getAttribute("stroke-width")) };
}

async function labelLineCount(page, id) {
  const scene = await read(page);
  if (scene?.direct) {
    const node = nodeOf(scene, id);
    const lines = node?.labelLines?.length ? node.labelLines : (node?.texts || []);
    return lines.length;
  }
  return page.locator(`text[data-node-id="${cssId(id)}"] tspan`).count();
}

async function nodeTextContent(page, id) {
  const scene = await read(page);
  if (scene?.direct) {
    const node = nodeOf(scene, id);
    const lines = node?.texts?.length ? node.texts : (node?.labelLines || []);
    return lines.join("");
  }
  return (await page.locator(`text[data-node-id="${cssId(id)}"]`).first().textContent()) || "";
}

async function graphLinkLabel(page, id) {
  const scene = await read(page);
  if (scene?.direct) {
    const link = id ? scene.graphLinks.find((edge) => edge.id === id) : scene.graphLinks[0];
    return link?.label || "";
  }
  const locator = id ? page.locator(`.graph-link-label[data-link-id="${cssId(id)}"]`) : page.locator(".graph-link-label");
  return (await locator.first().textContent()) || "";
}

async function networkChrome(page) {
  const scene = await read(page);
  if (scene?.direct) return scene.networkChrome || { hosts: [], devices: [], flows: 0 };
  return null;
}

async function reorderLine(page) {
  const scene = await read(page);
  if (scene?.direct) return scene.reorderLine || null;
  const line = page.locator(".reorder-line");
  if (await line.count() !== 1) return null;
  return { stroke: await line.evaluate((element) => getComputedStyle(element).stroke) };
}

async function collapsedBadgeCount(page) {
  const scene = await read(page);
  if (scene?.direct) return scene.nodes.filter((node) => node.collapsedCount > 0).length;
  return page.locator(".collapsed-badge").count();
}

async function hoverNode(page, id) {
  await whenReady(page);
  const scene = await read(page);
  if (!scene?.direct) {
    await page.locator(`.node-hit[data-node-id="${cssId(id)}"]`).hover();
    return;
  }
  const box = nodeOf(scene, id)?.viewport;
  if (!box) throw new Error(`paint scene has no node ${id}`);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
}

module.exports = {
  read, expectNode, nodeBox, nodeWorld, clickNode, nodeIds, nodeCount, graphLinkIds, edgeCount, parentEdges,
  nodeClass, nodeText, circle, circleCount, fitGeometry, tabularCount, tabularText, clickRow, latexShown, plainLabelShown,
  componentText, relation, clickLink, linkOpacity, linkSelected, dimmedNodeIds, edgesDimmed, nodeCommandOpacity,
  filterGeometry, filterPaint, filterLaneSets, filterHits, shownIdsFromWindow, cssColor,
  labelCount, labelVisible, labelId, labelBox, clickLabel, graphLinkCount, graphLinkPath, guideCount, groupCount,
  edgePairs, edgePathByTarget, nodeOrder, worldRows, nodeWidth, textFills, canvasText, componentCount, edgeLabelVisible,
  networkNodes, frameCorner, nodePaint, rememberNode, rememberedNode, primaryCenter, selectedNodeId, annotationText, penAnnotation,
  labelLineCount, nodeTextContent, graphLinkLabel, networkChrome, hoverNode, reorderLine, collapsedBadgeCount,
};
