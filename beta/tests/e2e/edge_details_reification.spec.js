// @ts-check
const { test, expect } = require('@playwright/test');
const { expectNode, nodeBox, read } = require('../paint_scene');

test.use({ viewport: { width: 1800, height: 1100 } });
const ref = 'm3e:relationEdge:reified/node';
async function open(page, request, surface, customize = state => {}, query = '') {
  // Workers run in parallel: the clock alone gave two tests the same map.
  const mapId = `edge-details-${surface}-${crypto.randomUUID()}`;
  const n = (id, parentId, children, text) => ({ id, parentId, children, text, details: '', note: '', link: '', attributes: {}, nodeType: 'text', collapsed: false });
  const nodes = { root: n('root', null, ['left', 'middle1', 'middle2', 'right'], 'Map'), left: n('left', 'root', ['a'], 'Left'), right: n('right', 'root', ['r1', 'r2', 'b'], 'Right'), a: n('a', 'left', [], '始点'), b: n('b', 'right', [], '終点') };
  nodes.middle1 = n('middle1', 'root', ['c'], 'Middle one');
  nodes.middle2 = n('middle2', 'root', ['d'], 'Middle two');
  nodes.r1 = n('r1', 'right', [], 'R one'); nodes.r2 = n('r2', 'right', [], 'R two');
  nodes.c = n('c', 'middle1', [], 'C'); nodes.d = n('d', 'middle2', [], 'D');
  const surfaceId = `surface:root:${surface}`;
  const state = { rootId: 'root', nodes, links: { e: { id: 'e', sourceNodeId: 'a', targetNodeId: 'b', label: '関係', direction: 'forward', attributes: { 'm3e:details': '# エッジの本文\n\n一行目\n二行目' } } },
    scopes: { 'scope:root': { id: 'scope:root', label: 'Map', rootNodeIds: ['root'], relationIds: ['e'], primarySurfaceId: surfaceId } },
    surfaces: { [surfaceId]: { id: surfaceId, scopeId: 'scope:root', kind: surface, layout: surface === 'system' ? 'flow-lr' : surface,
      nodeViews: { left: { x: 200, y: 200 }, right: { x: 700, y: 200 }, a: { x: 200, y: 450 }, b: { x: 700, y: 450 }, middle1: { x: 200, y: 800 }, middle2: { x: 700, y: 800 }, c: { x: 200, y: 1000 }, d: { x: 700, y: 1000 }, r1: { x: 1000, y: 800 }, r2: { x: 1000, y: 1000 } } } } };
  customize(state);
  const response = await request.post(`/api/maps/${mapId}`, { data: { version: 1, savedAt: new Date().toISOString(), state } });
  expect(response.ok(), await response.text()).toBeTruthy();
  // Radial paints a seed first; its Worker then replaces the layout and refits. Positions are final only after that.
  const relaxed = surface === 'radial' ? page.waitForEvent('worker', worker => worker.url().includes('radial_layout'))
    .then(worker => new Promise(resolve => worker.once('close', resolve))) : null;
  await page.goto(`/viewer.html?map=${mapId}&renderer=svg${query}`);
  await expect(page.locator('#board')).toHaveAttribute('data-ready', 'true');
  await expect(page.locator('html')).toHaveAttribute('data-surface-view-mode', surface);
  await relaxed;
  await page.locator('#board').focus();
  await page.keyboard.press('Alt+v');
  return mapId;
}

async function settleView(page) {
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => new Promise((resolve, reject) => {
    let last = '', stable = 0, frames = 0;
    const tick = () => {
      const matrix = document.querySelector('#canvas')?.getScreenCTM();
      const scene = window.m3ePaintRead?.();
      const key = JSON.stringify(scene ? [scene.camera, scene.nodes.map(n => n.viewport), scene.graphLinks.map(e => e.d)] : (matrix && [matrix.a, matrix.d, matrix.e, matrix.f]));
      stable = key === last && document.fonts.status === "loaded" && document.querySelector("#board")?.dataset.renderPending !== "true" ? stable + 1 : 0; last = key;
      if (stable >= 3) resolve(null);
      else if (++frames > 600) reject(new Error('Camera did not settle'));
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }));
}

// Real pointer positions, obtained from the displayed path/label, for both drawing paths.
async function edgePoint(page, label = false) {
  await settleView(page);
  return page.evaluate(({ label }) => {
    const scene = typeof window.m3ePaintRead === 'function' ? window.m3ePaintRead() : null;
    const board = document.querySelector('#board');
    if (scene?.direct) {
      const edge = scene.graphLinks.find(e => e.id === 'e');
      if (!edge) throw new Error('Edge is not drawn');
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path'); path.setAttribute('d', edge.d);
      const p = label ? { x: edge.labelX, y: edge.labelY - 5 } : [0.2, 0.35, 0.5, 0.65, 0.8].map(t => path.getPointAtLength(path.getTotalLength() * t)).find(p => !scene.nodes.some(n => p.x >= n.x && p.x <= n.x + n.width && p.y >= n.y && p.y <= n.y + n.height));
      if (!p) throw new Error('No exposed part of the edge');
      const rect = board.getBoundingClientRect();
      return { x: rect.left + board.clientLeft + scene.camera.x + p.x * scene.camera.zoom,
        y: rect.top + board.clientTop + scene.camera.y + p.y * scene.camera.zoom };
    }
    const element = document.querySelector(label ? '.graph-link-label[data-link-id="e"]' : '.graph-link[data-link-id="e"]');
    if (!element) throw new Error('SVG edge is not drawn');
    const candidates = label ? [new DOMPoint(Number(element.getAttribute('x')), Number(element.getAttribute('y')) - 5)]
      : [0.2, 0.35, 0.5, 0.65, 0.8].map(t => element.getPointAtLength(element.getTotalLength() * t));
    const points = candidates.map(p => new DOMPoint(p.x, p.y).matrixTransform(element.getScreenCTM()));
    // Choose an exposed part of the drawn line; an occluding node must keep priority.
    const point = label ? points[0] : points.find(p => document.elementFromPoint(p.x, p.y)?.closest('[data-link-id]')?.getAttribute('data-link-id') === 'e');
    if (!point) throw new Error('No exposed part of the edge');
    return { x: point.x, y: point.y };
  }, { label });
}
async function hoverEdge(page, label = false) {
  const point = await edgePoint(page, label);
  await page.mouse.move(point.x, point.y);
}
async function openEdgeMenu(page) {
  const p = await edgePoint(page);
  await page.mouse.click(p.x, p.y, { button: 'right' });
}

for (const surface of ['tree', 'scatter', 'lane', 'system', 'timeline', 'radial']) {
  test(`${surface}: line and label hover, shared indicator, pin and close`, async ({ page, request }) => {
    await open(page, request, surface);
    const panel = page.locator('#markdown-preview-panel');
    await hoverEdge(page);
    await expect(panel).toBeVisible();
    await expect(panel.locator('.markdown-preview-title')).toHaveText('始点 → 終点（関係）');
    await expect(panel.locator('h1')).toHaveText('エッジの本文');
    await expect(panel.locator('br')).toHaveCount(1);
    await expect(page.locator('#markdown-preview-switch')).toBeHidden();
    const scene = await read(page);
    if (scene?.direct) expect(scene.graphLinks.find(e => e.id === 'e').detailsIndicator?.diameter).toBeGreaterThanOrEqual(5);
    else await expect(page.locator('.edge-details-indicator')).toHaveCount(1);
    await page.mouse.move(10, 1000);
    await expect(panel).toBeHidden();
    await hoverEdge(page, true);
    await expect(panel).toBeVisible();
    await panel.locator('.markdown-preview-title').click();
    await expect(panel).toHaveAttribute('data-preview-mode', 'pinned');
    await page.mouse.move(10, 1000);
    await expect(panel).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
  });

  test(`${surface}: context reification stays, undo, navigation and persisted reload`, async ({ page, request }) => {
    const mapId = await open(page, request, surface);
    await openEdgeMenu(page);
    await page.getByText('エッジを実体化', { exact: true }).click();
    await expect(page.locator('#status')).toContainText('エッジを実体化しました');
    await expect(page.locator('html')).toHaveAttribute('data-surface-view-mode', surface);
    await page.locator('#board').focus();
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+z' : 'Control+z');
    await openEdgeMenu(page);
    await expect(page.getByText('エッジを実体化', { exact: true })).toBeVisible();
    await page.getByText('エッジを実体化', { exact: true }).click();
    await expect.poll(async () => {
      const response = await request.get(`/api/maps/${mapId}`);
      return (await response.json()).state?.links?.e?.attributes?.[ref];
    }).toBeTruthy();
    const saved = await (await request.get(`/api/maps/${mapId}`)).json();
    const id = saved.state.links.e.attributes[ref];
    expect(saved.state.nodes[id].details).toContain('エッジの本文');
    expect(saved.state.links.e.attributes['m3e:details']).toBeUndefined();
    await page.reload();
    await expect(page.locator('#board')).toHaveAttribute('data-ready', 'true');
    await hoverEdge(page);
    await expect(page.locator('#markdown-preview-panel h1')).toHaveText('エッジの本文');
    await openEdgeMenu(page);
    await page.getByText('実体化したノードへ', { exact: true }).click();
    await expectNode(page, id);
    await settleView(page);
    const box = await nodeBox(page, id);
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { button: 'right' });
    await page.getByText('元のエッジへ', { exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('data-surface-view-mode', surface);
    await settleView(page);
    const shown = await page.locator('#board').evaluate(board => board.edgeGraphlinkSelection());
    expect(shown.selection).toMatchObject({ kind: 'graph-link', linkIds: ['e'] });
    const edge = shown.scene.items.find(item => item.ref.kind === 'graph-link' && item.ref.linkIds.includes('e'));
    const viewport = await page.locator('#board').boundingBox();
    expect(Math.abs((edge.source.center.x + edge.target.center.x) / 2 - viewport.x - viewport.width / 2)).toBeLessThan(viewport.width / 4);
    expect(Math.abs((edge.source.center.y + edge.target.center.y) / 2 - viewport.y - viewport.height / 2)).toBeLessThan(viewport.height / 4);
    await hoverEdge(page);
    await expect(page.locator('#markdown-preview-panel')).toBeVisible();
  });
}

function withReified(state) {
  state.nodes.root.children.push('folder');
  state.nodes.folder = { ...state.nodes.left, id: 'folder', parentId: 'root', text: 'Mapのエッジ', nodeType: 'folder', children: ['reified'], attributes: { 'm3e:reified-edges': '1' } };
  state.nodes.reified = { ...state.nodes.a, id: 'reified', parentId: 'folder', text: '独立した関係名', children: [], details: '# 別の面の本文', attributes: {} };
  state.links.e.extensions = ['m3e:relationEdge:reified@1'];
  state.links.e.attributes = { [ref]: 'reified' };
}

test('system: aggregated edges retain every nonempty detail section', async ({ page, request }) => {
  await open(page, request, 'system', state => {
    state.links.e2 = { ...state.links.e, id: 'e2', relationType: 'test:second', attributes: { 'm3e:details': '# 二本目の本文' } };
    state.links.e3 = { ...state.links.e, id: 'e3', relationType: 'test:empty', attributes: {} };
  });
  await expect(page.locator('.graph-link')).toHaveCount(1);
  await hoverEdge(page, true);
  const panel = page.locator('#markdown-preview-panel');
  await expect(panel.locator('h1')).toHaveText(['エッジの本文', '二本目の本文']);
  await expect(panel.locator('h3')).toHaveText(['始点 → 終点（関係）', '始点 → 終点（関係）']);
  await expect(page.locator('.markdown-preview-title')).toHaveText('エッジ 2 本');
  await expect(page.locator('.edge-details-indicator')).toHaveCount(1);
});

for (const reified of [false, true]) {
  test(`partial scope: ${reified ? 'external details and blocked navigation' : 'reification is refused before writing'}`, async ({ page, request }) => {
    const mapId = await open(page, request, 'tree', reified ? withReified : () => {}, '&scope=root&partial=1');
    const before = (await (await request.get(`/api/maps/${mapId}`)).json()).state;
    await hoverEdge(page, true);
    await expect(page.locator('#markdown-preview-panel h1')).toHaveText(reified ? '別の面の本文' : 'エッジの本文');
    if (reified) {
      await expect(page.locator('.markdown-preview-title')).toHaveText('独立した関係名');
      expect((await read(page)).nodes.some(node => node.id === 'reified')).toBe(false);
    }
    await openEdgeMenu(page);
    await page.getByText(reified ? '実体化したノードへ' : 'エッジを実体化', { exact: true }).click();
    await expect(page.locator('#status')).toContainText('unavailable in scope view (partial load)');
    const after = (await (await request.get(`/api/maps/${mapId}`)).json()).state;
    expect(after).toEqual(before);
  });
}

test('read-only: reified navigation remains, writes disappear from both menus', async ({ page, request }) => {
  await open(page, request, 'scatter', withReified, '&access=view');
  await openEdgeMenu(page);
  await expect(page.getByText('エッジを実体化', { exact: true })).toHaveCount(0);
  await expect(page.getByText('色を変える', { exact: true })).toHaveCount(0);
  await expect(page.getByText('削除', { exact: true })).toHaveCount(0);
  await page.getByText('実体化したノードへ', { exact: true }).click();
  await expectNode(page, 'reified'); await settleView(page);
  const box = await nodeBox(page, 'reified');
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { button: 'right' });
  await expect(page.getByText('元のエッジへ', { exact: true })).toBeVisible();
  await expect(page.getByText('子ノードを追加', { exact: true })).toHaveCount(0);
  await expect(page.getByText('削除', { exact: true })).toHaveCount(0);
});

for (const surface of ['tree', 'scatter', 'lane']) {
  test(`${surface}: edge indicator crosses the five-pixel threshold`, async ({ page, request }) => {
    await open(page, request, surface);
    const state = () => page.evaluate(() => {
      const scene = window.m3ePaintRead?.();
      if (scene?.direct) return { zoom: scene.camera.zoom, shown: Boolean(scene.graphLinks.find(e => e.id === 'e').detailsIndicator) };
      const svg = document.querySelector('#canvas'), mark = svg.querySelector('.edge-details-indicator');
      return { zoom: svg.getScreenCTM().a, shown: getComputedStyle(mark).display !== 'none' };
    });
    await page.locator('#board').focus();
    for (let i = 0; i < 25 && (await state()).zoom >= 5 / 16; i++) await page.keyboard.press('-');
    expect((await state()).zoom).toBeLessThan(5 / 16);
    await expect.poll(async () => (await state()).shown).toBe(false);
    await page.keyboard.press('0');
    await expect.poll(async () => (await state()).shown).toBe(true);
  });
}

test('scatter: moving an endpoint carries the edge mark and label', async ({ page, request }) => {
  await open(page, request, 'scatter'); await settleView(page);
  const before = (await read(page)).graphLinks.find(e => e.id === 'e');
  const box = await nodeBox(page, 'b');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 130, box.y + box.height / 2 + 100, { steps: 12 });
  await page.mouse.up();
  const after = (await read(page)).graphLinks.find(e => e.id === 'e');
  expect(after.d).not.toBe(before.d);
  expect(after.detailsIndicator).toBeTruthy();
  expect(after.detailsIndicator.bounds.x - before.detailsIndicator.bounds.x).toBeCloseTo(after.labelX - before.labelX, 1);
  expect(after.detailsIndicator.bounds.y - before.detailsIndicator.bounds.y).toBeCloseTo(after.labelY - before.labelY, 1);
  await hoverEdge(page, true);
  await expect(page.locator('#markdown-preview-panel h1')).toHaveText('エッジの本文');
});

for (const surface of ['tree', 'lane']) {
  test(`${surface}: a node covering the edge label has hover priority`, async ({ page, request }) => {
    await open(page, request, surface, state => {
      state.nodes.root.children = ['left', 'right']; state.nodes.right.children = ['b'];
      for (const id of ['middle1', 'middle2', 'c', 'd', 'r1', 'r2']) delete state.nodes[id];
      for (const node of Object.values(state.nodes)) node.details = '# ノードの本文';
    });
    await hoverEdge(page, true);
    await expect(page.locator('#markdown-preview-panel h1')).toHaveText('ノードの本文');
  });
}

async function indicatorPoint(page, kind, id) {
  await settleView(page);
  return page.evaluate(({ kind, id }) => {
    const scene = window.m3ePaintRead?.();
    if (scene?.direct) {
      const owner = (kind === 'node' ? scene.nodes : scene.graphLinks).find(n => n.id === id);
      if (!owner?.detailsIndicator) throw new Error('Owner has no painted mark');
      const b = owner.detailsIndicator.bounds, board = document.querySelector('#board'), r = board.getBoundingClientRect();
      return { x: r.left + board.clientLeft + scene.camera.x + (b.x + b.width / 2) * scene.camera.zoom,
        y: r.top + board.clientTop + scene.camera.y + (b.y + b.height / 2) * scene.camera.zoom };
    }
    const mark = document.querySelector(`.details-indicator-hit[data-${kind}-id="${id}"]`);
    if (!mark) throw new Error('Owner has no SVG mark');
    const b = mark.getBoundingClientRect();
    // Point at an exposed interior of the actual circle; overlapping node bodies retain priority.
    const points = [[0, 0], [.7, 0], [-.7, 0], [0, .7], [0, -.7], [.9, 0], [-.9, 0], [0, .9], [0, -.9]].map(([x, y]) => ({ x: b.x + b.width * (1 + x) / 2, y: b.y + b.height * (1 + y) / 2 }));
    const point = points.find(p => document.elementFromPoint(p.x, p.y)?.closest(`[data-${kind}-id]`)?.getAttribute(`data-${kind}-id`) === id);
    if (!point) throw new Error('No exposed part of the details mark');
    return point;
  }, { kind, id });
}
async function visibleNodeIds(page) {
  await settleView(page);
  return page.evaluate(() => {
    const scene = window.m3ePaintRead?.();
    return scene?.direct ? scene.nodes.map(n => n.id).sort() : [...new Set([...document.querySelectorAll('#canvas .node-hit[data-node-id], #canvas [data-lane-header]')].map(e => e.getAttribute('data-node-id')))].sort();
  });
}
function nestedScope(state) {
  state.nodes.root.nodeType = 'folder'; state.nodes.root.parentId = 'outer';
  state.nodes.outer = { ...state.nodes.root, id: 'outer', parentId: null, text: 'Outer map', children: ['root'] };
  state.rootId = 'outer';
}
for (const surface of ['tree', 'scatter', 'lane', 'system', 'timeline', 'radial']) {
  test(`${surface}: nested plane reification preserves the displayed node set`, async ({ page, request }) => {
    const mapId = await open(page, request, surface, nestedScope, '&scope=root');
    const before = await visibleNodeIds(page);
    expect(before.length).toBeGreaterThan(0);
    await openEdgeMenu(page);
    await page.getByText('エッジを実体化', { exact: true }).click();
    await expect(page.locator('#status')).toContainText('エッジを実体化しました');
    expect(await visibleNodeIds(page)).toEqual(before);
    await expect.poll(async () => (await (await request.get(`/api/maps/${mapId}`)).json()).state.links.e.attributes[ref]).toBeTruthy();
    const saved = (await (await request.get(`/api/maps/${mapId}`)).json()).state;
    const node = saved.nodes[saved.links.e.attributes[ref]];
    expect(saved.nodes[node.parentId]).toMatchObject({ parentId: 'root', edgeOutsideScope: true });
    await page.reload();
    await expect(page.locator('#board')).toHaveAttribute('data-ready', 'true');
    expect(await visibleNodeIds(page)).toEqual(before);
  });
  for (const kind of ['node', 'link']) test(`${surface}: ${kind} mark supports hover, click and context menu`, async ({ page, request }) => {
    await open(page, request, surface, state => { for (const n of Object.values(state.nodes)) n.details = '# ノードの印の本文'; });
    const panel = page.locator('#markdown-preview-panel');
    const id = kind === 'link' ? 'e' : surface === 'system' || surface === 'lane' ? 'left' : 'a';
    const point = await indicatorPoint(page, kind, id);
    await page.mouse.move(point.x, point.y);
    await expect(panel).toBeVisible();
    await expect(panel.locator('h1')).toHaveText(kind === 'node' ? 'ノードの印の本文' : 'エッジの本文');
    await page.mouse.click(point.x, point.y);
    await expect(panel).toHaveAttribute('data-preview-mode', 'pinned');
    if (!(await read(page))?.direct && kind === 'node') {
      const mark = page.locator(`.details-indicator-hit[data-node-id="${id}"]`);
      await expect(mark).toHaveCount(1);
      expect(await mark.evaluate(el => [...document.querySelectorAll('#canvas .node-hit')].every(body => Boolean(el.compareDocumentPosition(body) & Node.DOCUMENT_POSITION_FOLLOWING)))).toBe(true);
    }
    await page.keyboard.press('Escape');
    await page.mouse.click(point.x, point.y, { button: 'right' });
    await expect(page.getByText(kind === 'node' ? '子ノードを追加' : 'エッジを実体化', { exact: true })).toBeVisible();
  });
}

test('lane: a label hit wins over another line crossing it', async ({ page, request }) => {
  const headings = { e: 'エッジの本文' };
  await open(page, request, 'lane', state => {
    for (const sourcePort of ['top', 'right', 'bottom', 'left']) for (const targetPort of ['top', 'right', 'bottom', 'left']) {
      const id = `cross-${sourcePort}-${targetPort}`;
      state.links[id] = { id, sourceNodeId: 'a', targetNodeId: 'b', sourcePort, targetPort, direction: 'none', attributes: { 'm3e:details': '# 横切る線' } };
    }
  });
  await settleView(page);
  const point = await page.evaluate(() => {
    const paths = [...document.querySelectorAll('.graph-link-hit')];
    const labels = [...document.querySelectorAll('.graph-link-label-hit')];
    for (const label of labels) {
      const id = label.getAttribute('data-link-id'), b = label.getBBox();
      const index = paths.findIndex(p => p.getAttribute('data-link-id') === id);
      // A later shaft used to cover this label's hit, independent of label content.
      for (const path of paths.slice(index + 1)) for (let t = 0; t <= 1; t += .002) {
        const p = path.getPointAtLength(path.getTotalLength() * t);
        if (p.x > b.x + 2 && p.x < b.x + b.width - 2 && p.y > b.y + 2 && p.y < b.y + b.height - 2) {
          const q = new DOMPoint(p.x, p.y).matrixTransform(label.getScreenCTM());
          const top = document.elementFromPoint(q.x, q.y);
          if (top?.closest('[data-node-id]')) continue;
          if (top?.matches('.graph-link-label-hit') && top !== label) continue;
          return { x: q.x, y: q.y, id };
        }
      }
    }
    throw new Error('Fixture must have a later line crossing an exposed label');
  });
  await page.mouse.move(point.x, point.y);
  await expect(page.locator('#markdown-preview-panel h1')).toHaveText(headings[point.id]);
});


function denseFixture(state) {
  const template = state.nodes.a;
  state.nodes = { root: { ...state.nodes.root, children: [] } }; state.links = {};
  const ids = [];
  for (let lane = 0; lane < 7; lane++) {
    const id = `section${lane}`; state.nodes.root.children.push(id);
    state.nodes[id] = { ...template, id, parentId: 'root', text: `区分 ${lane + 1}`, children: [], details: '# Node details' };
    for (let index = 0; index < 5; index++) {
      const child = `item${lane * 5 + index}`; ids.push(child); state.nodes[id].children.push(child);
      state.nodes[child] = { ...template, id: child, parentId: id, children: [], text: `項目 ${lane + 1}・${index + 1}`, details: '# Node details' };
    }
  }
  for (let index = 0; index < 90; index++) {
    const id = `relation${index}`, source = index % 35, target = (source + 6 + Math.floor(index / 35) * 5) % 35;
    state.links[id] = { id, sourceNodeId: ids[source], targetNodeId: ids[target], label: '関係', direction: 'forward', attributes: { 'm3e:details': '# Edge details' } };
  }
}
for (const surface of ['tree', 'scatter', 'lane', 'system', 'timeline', 'radial']) {
  test(`${surface}: dense scene marks are clear and their centres hit their owner`, async ({ page, request }) => {
    await open(page, request, surface, denseFixture); await settleView(page);
    const result = await page.evaluate(() => {
      const scene = window.m3ePaintRead?.(), svg = document.querySelector('#canvas'), board = document.querySelector('#board');
      const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
      if (scene?.direct) {
        const obstacles = scene.nodes.map(n => n.hit);
        const r = board.getBoundingClientRect();
        const marks = scene.graphLinks.filter(e => e.detailsIndicator).map(e => {
          const b = e.detailsIndicator.bounds, rect = { x: b.x + 1, y: b.y + 1, w: 16, h: 16 };
          return { id: e.id, collision: obstacles.some(n => overlap(rect, n)), x: r.left + board.clientLeft + scene.camera.x + (rect.x + 8) * scene.camera.zoom, y: r.top + board.clientTop + scene.camera.y + (rect.y + 8) * scene.camera.zoom };
        });
        // A fully occupied path must omit its mark. Audit every candidate independently
        // with the browser's path geometry, including marks and labels as obstacles.
        const reserved = [...obstacles,
          ...scene.nodes.filter(n => n.detailsIndicator).map(n => ({ x:n.detailsIndicator.bounds.x+1,y:n.detailsIndicator.bounds.y+1,w:16,h:16 })),
          ...scene.graphLinks.map(e => ({ x:e.labelX-24,y:e.labelY-14,w:48,h:19 })), // fixture labels are all 関係 (48px box)
          ...scene.graphLinks.filter(e => e.detailsIndicator).map(e => ({ x:e.detailsIndicator.bounds.x+1,y:e.detailsIndicator.bounds.y+1,w:16,h:16 }))];
        const omittedWithFreeCandidate = scene.graphLinks.filter(e => !e.indicatorPlacement).filter(e => {
          const path = document.createElementNS('http://www.w3.org/2000/svg','path'); path.setAttribute('d',e.d);
          const candidates = [{ x:e.labelX-46,y:e.labelY-12.5,w:16,h:16 }];
          for (let step=0;step<=16;step++) {
            const fraction=.5+(step%2 ? -1 : 1)*Math.ceil(step/2)*.05;
            const p=path.getPointAtLength(path.getTotalLength()*fraction);
            candidates.push({x:p.x-8,y:p.y-8,w:16,h:16});
          }
          return candidates.some(candidate => !reserved.some(obstacle => overlap(candidate,obstacle)));
        }).map(e => e.id);
        return { edges: scene.graphLinks.length, omittedWithFreeCandidate, marks };
      }
      const obstacles = [...svg.querySelectorAll('.node-hit, [data-lane-header], .details-indicator-hit[data-node-id], .graph-link-label-hit')].map(el => { const b = el.getBBox(); return { x:b.x,y:b.y,w:b.width,h:b.height }; });
      const marks = [...svg.querySelectorAll('.details-indicator-hit[data-link-id]')].filter(el => getComputedStyle(el).display !== 'none').map(el => {
        const b = el.getBBox(), rect = { x:b.x,y:b.y,w:b.width,h:b.height }, p = new DOMPoint(b.x + 8,b.y + 8).matrixTransform(el.getScreenCTM());
        return { id:el.getAttribute('data-link-id'), collision:obstacles.some(n => overlap(rect,n)), x:p.x,y:p.y, top:document.elementFromPoint(p.x,p.y)?.closest('[data-link-id]')?.getAttribute('data-link-id') };
      });
      return { edges: svg.querySelectorAll('.graph-link-hit').length, marks };
    });
    if (result.omittedWithFreeCandidate) expect(result.omittedWithFreeCandidate).toEqual([]);
    else expect(result.marks.length).toBeGreaterThan(0);
    expect(result.marks.filter(m => m.collision)).toEqual([]);
    const viewport = page.viewportSize();
    const visible = result.marks.filter(m => m.x > 80 && m.x < viewport.width - 100 && m.y > 100 && m.y < viewport.height - 100);
    if (result.marks.length) expect(visible.length).toBeGreaterThan(0);
    if (!(await read(page))?.direct) for (const mark of visible) expect(mark.top).toBe(mark.id);
    for (const mark of visible.slice(0, 3)) {
      await page.mouse.move(mark.x,mark.y);
      await expect(page.locator('#markdown-preview-panel h1').first()).toHaveText('Edge details');
      await page.mouse.move(10, 1000); await expect(page.locator('#markdown-preview-panel')).toBeHidden();
    }
    console.log(`Dense ${surface}: ${result.marks.length}/${result.edges} marks, zero node overlaps`);
  });
}

test('large Tree: pointermove measurement on 2041 nodes and 2000 edges', async ({ page, request }) => {
  test.setTimeout(60000);
  await open(page, request, 'tree', state => {
    const n = state.nodes.a; state.nodes = { root: { ...state.nodes.root, children: [] } }; state.links = {};
    const leaves = [];
    for (let i = 0; i < 40; i++) {
      const id = `section${i}`; state.nodes.root.children.push(id);
      state.nodes[id] = { ...n, id, parentId:'root', text:`区分 ${i}`, children:[] };
      for (let j = 0; j < 50; j++) {
        const child = `leaf${i*50+j}`; leaves.push(child); state.nodes[id].children.push(child);
        state.nodes[child] = { ...n, id:child,parentId:id,children:[],text:`項目 ${i*50+j}` };
      }
    }
    for (let i = 0; i < 2000; i++) state.links[`edge${i}`] = { id:`edge${i}`,sourceNodeId:leaves[i],targetNodeId:leaves[(i+101)%2000], attributes:i%3===0 ? {'m3e:details':'Details'} : {} };
  });
  await page.keyboard.press('0'); await settleView(page);
  const result = await page.evaluate(() => {
    const scene = window.m3ePaintRead(), target = document.querySelector('#canvas'), board = document.querySelector('#board').getBoundingClientRect();
    const run = () => {
      const start = performance.now();
      for (let i=0;i<200;i++) target.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,pointerType:'mouse',clientX:board.x+100+(i*137)%1400,clientY:board.y+120+(i*61)%800}));
      return (performance.now()-start)/200;
    };
    run(); const values = Array.from({length:9},run).sort((a,b)=>a-b);
    return {nodes:scene.nodes.length,edges:scene.graphLinks.length,pointermoveMs:values[4]};
  });
  expect(result.nodes).toBe(2041); expect(result.edges).toBe(2000);
  console.log(`Pointermove measurement ${JSON.stringify(result)}`);
});
