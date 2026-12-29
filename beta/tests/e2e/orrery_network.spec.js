// Synthetic transport on the isolated e2e server; no ordinary workspace or port 4173.
const { test, expect } = require('@playwright/test');
const { openInspector } = require('../helpers/viewer_test_utils');
const { networkNodes, canvasText, clickNode, nodeBox, nodeWorld, graphLinkCount, clickLink, nodeText, read } = require('../paint_scene');

async function runtimeCards(page) {
  const nodes = await networkNodes(page);
  if (!nodes) return null;
  return [...nodes].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

function observation(revision = '1') {
  const observedAt = `2026-09-22T00:00:0${revision}.000Z`;
  const provenance = { sourceId: 'synthetic', hostId: 'test-host', sourceRecordId: 'fixture', observedAt, revision };
  const actor = (id, name) => ({ id: `orrery:synthetic:test-host:${id}`, externalId: id, kind: 'ai', name, backend: 'codex', title: 'Synthetic task', message: revision === '1' ? 'Working' : 'Changed observation', rawState: 'thinking', lifecycleState: 'thinking', observationState: 'observed', lastActiveAt: observedAt, capabilities: [], provenance: { ...provenance, sourceRecordId: id } });
  return { schema: 'm3e.orrery.v1', revision, generatedAt: observedAt, sources: [{ id: 'synthetic', hostId: 'test-host', state: 'connected', observedAt, revision }], actors: [actor('alpha', 'Test Alpha'), actor('beta', 'Test Beta')], relations: [{ id: 'relation', sourceActorId: 'orrery:synthetic:test-host:alpha', targetActorId: 'orrery:synthetic:test-host:beta', type: 'handoff', evidenceIds: ['mail'], provenance }], evidence: [{ id: 'mail', sourceActorId: 'orrery:synthetic:test-host:alpha', targetActorId: 'orrery:synthetic:test-host:beta', sentAt: observedAt, subject: 'Synthetic evidence', body: 'Delivery is not completion.', deliveryState: 'submitted', provenance }], attention: [] };
}

async function isolatedMap(page, request) {
  const id = `orrery-${Date.now()}`;
  const node = (id, parentId, children, text) => ({ id, parentId, children, text, nodeType: 'text', collapsed: false, details: '', note: '', link: '', attributes: {} });
  const state = { rootId: 'root', nodes: { root: node('root', null, ['task'], 'Authoring root'), task: node('task', 'root', [], 'Human task') } };
  expect((await request.post(`/api/maps/${id}`, { data: { version: 1, savedAt: '2026-09-22T00:00:00.000Z', state } })).ok()).toBeTruthy();
  await page.route('**/api/orrery/runtime', route => route.fulfill({ json: observation() }));
  // Only runtime SSE is replaced; normal map save/watch routes remain real.
  await page.addInitScript(() => {
    const Original = window.EventSource;
    window.EventSource = class extends EventTarget {
      constructor(url, options) {
        super();
        if (!String(url).includes('/api/orrery/events')) return new Original(url, options);
        window.__orreryTestStream = this;
      }
      close() { this.closed = true; }
    };
  });
  return id;
}

async function setup(page, request, { inspector = false } = {}) {
  const id = await isolatedMap(page, request);
  await page.goto(`/viewer.html?localMapId=${id}&network=1`);
  await expect.poll(async () => {
    const cards = await runtimeCards(page);
    return cards ? cards.length : await page.locator('[data-orrery-node-id]').count();
  }).toBe(2);
  await page.locator('#orrery-network-panel summary').click();
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  // Some tests aim their clicks at the layout fitted beside the open Inspector.
  if (inspector) await openInspector(page);
  await page.getByRole('button', { name: 'Fit map + NETWORK', exact: true }).click();
  return { id, before: await (await request.get(`/api/maps/${id}`)).json() };
}

test('NETWORK shares the Viewer canvas, protects authoring, updates evidence, and rolls back', async ({ page, request }, info) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const { id, before } = await setup(page, request, { inspector: true });
  const cardCount = async () => {
    const cards = await runtimeCards(page);
    return cards ? cards.length : await page.locator('#canvas [data-orrery-node-id]').count();
  };
  await expect.poll(cardCount).toBe(2);
  await expect.poll(() => canvasText(page)).toContain('Human task');
  await expect(page.getByRole('button', { name: 'Send instruction — unavailable' })).toBeDisabled();
  const firstCard = (await runtimeCards(page))?.[0];
  if (firstCard) await clickNode(page, firstCard.id, { button: 'middle' });
  else await page.locator('#canvas [data-orrery-node-id]').first().dispatchEvent('pointerdown', { pointerId: 11, button: 1 });
  await expect(page.locator('#orrery-network-detail')).toContainText('Test Alpha');
  await page.locator('#component-tabular-toggle').dispatchEvent('click');
  await expect(page.locator('#orrery-network-status')).toContainText('read-only runtime selection');
  await page.keyboard.press('Delete');
  await page.keyboard.press('Tab');
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(cardCount).toBe(2);
  await expect.poll(() => graphLinkCount(page, 'orrery-relation:relation')).toBe(1);
  await clickLink(page, 'orrery-relation:relation', { button: 'middle', pointerId: 12 });
  await expect(page.locator('#orrery-network-detail')).toContainText('Synthetic evidence');
  await page.evaluate(snapshot => window.__orreryTestStream.dispatchEvent(new MessageEvent('snapshot', { data: JSON.stringify(snapshot) })), observation('2'));
  await expect.poll(() => canvasText(page)).toContain('Changed observation');
  await page.evaluate(() => window.__orreryTestStream.onerror());
  await expect(page.locator('#orrery-network-status')).toContainText('disconnected');
  await expect.poll(cardCount).toBe(2);
  expect((await (await request.get(`/api/maps/${id}`)).json()).state).toEqual(before.state);
  await page.screenshot({ path: info.outputPath('network-viewer.png'), fullPage: true });
  await clickNode(page, 'task');
  await page.locator('#component-tabular-toggle').dispatchEvent('click');
  await expect(page.locator('#component-tabular-toggle')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.wb-top-actions #orrery-network-toggle')).toBeVisible();
  await page.locator('#orrery-network-toggle').click();
  await expect.poll(cardCount).toBe(0);
  await expect.poll(() => canvasText(page)).toContain('Human task');
  expect(await page.evaluate(() => window.__orreryTestStream.closed)).toBeTruthy();
  expect(errors).toEqual([]);
});

test('runtime drag and tuning stay out of authoring persistence', async ({ page, request }) => {
  const { id, before } = await setup(page, request);
  const card = (await runtimeCards(page))[0];
  const initial = await nodeWorld(page, card.id);
  const box = await nodeBox(page, card.id);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 55, box.y + box.height / 2 + 30, { steps: 3 });
  await page.mouse.up();
  expect(await nodeWorld(page, card.id)).not.toEqual(initial);
  await page.getByLabel('NETWORK repulsion').evaluate(input => { input.value = '4000'; });
  await page.getByLabel('NETWORK repulsion').dispatchEvent('input');
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  expect((await (await request.get(`/api/maps/${id}`)).json()).state).toEqual(before.state);
});

test('runtime input focus preserves native range keys without authoring undo or redo', async ({ page, request }) => {
  const { id } = await setup(page, request);
  const taskCount = async () => {
    const scene = await read(page);
    if (scene?.direct) return scene.nodes.filter((node) => node.id === 'task').length;
    return page.locator('#canvas .node-hit[data-node-id="task"]').count();
  };
  const toggle = page.locator('#component-tabular-toggle');
  await clickNode(page, 'task');
  await toggle.dispatchEvent('click');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => (await (await request.get(`/api/maps/${id}`)).json()).state.nodes.task.attributes).not.toEqual({});
  const edited = (await (await request.get(`/api/maps/${id}`)).json()).state;
  const range = page.getByLabel('NETWORK repulsion');
  const selectRuntime = async () => {
    const runtime = (await runtimeCards(page))[0];
    if (runtime) await clickNode(page, runtime.id, { button: 'middle' });
    else await page.locator('[data-orrery-node-id]').first().dispatchEvent('pointerdown', { pointerId: 31, button: 1 });
    await range.focus();
  };
  await selectRuntime();
  const initial = Number(await range.inputValue());
  await page.keyboard.press('ArrowRight');
  expect(Number(await range.inputValue())).toBeGreaterThan(initial);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Delete');
  await expect.poll(taskCount).toBe(1);
  expect((await (await request.get(`/api/maps/${id}`)).json()).state).toEqual(edited);

  // Establish a real redo entry using the authoring selection, then ensure the
  // same input-focus boundary also blocks redo while a runtime card is selected.
  await clickNode(page, 'task');
  await page.locator('#board').focus();
  await page.keyboard.press('ControlOrMeta+z');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await selectRuntime();
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
});

test('drag release keeps the newest queued observation after an older arrival', async ({ page, request }) => {
  const { id, before } = await setup(page, request);
  const card = (await runtimeCards(page))[0];
  const box = await nodeBox(page, card.id);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  const newer = observation('3');
  newer.actors[0].message = 'Newest queued observation';
  const older = observation('2');
  older.actors[0].message = 'Delayed older observation';
  // The initial GET and SSE share this arrival boundary. Reproduce their
  // possible out-of-order arrival while the pointer owns a runtime drag.
  await page.evaluate(([newer, older]) => {
    for (const snapshot of [newer, older]) {
      window.__orreryTestStream.dispatchEvent(new MessageEvent('snapshot', { data: JSON.stringify(snapshot) }));
    }
  }, [newer, older]);
  await expect.poll(() => nodeText(page, card.id)).toContain('Working');
  await page.mouse.up();
  await expect.poll(() => nodeText(page, card.id)).toContain('Newest queued observation');
  await expect.poll(() => nodeText(page, card.id)).not.toContain('Delayed older observation');
  expect((await (await request.get(`/api/maps/${id}`)).json()).state).toEqual(before.state);
});

test('configured live observation reaches the isolated Viewer without transport mocks', async ({ page, request }, info) => {
  test.skip(!process.env.M3E_ORRERY_SOURCES, 'Requires an explicitly configured local sanitized source');
  const response = await request.get('/api/orrery/runtime');
  expect(response.ok()).toBeTruthy();
  const snapshot = await response.json();
  expect(snapshot.schema).toBe('m3e.orrery.v1');
  expect(snapshot.sources.some(source => source.state === 'connected')).toBeTruthy();
  expect(snapshot.actors.length).toBeGreaterThan(0);
  const id = `orrery-live-${Date.now()}`;
  const state = { rootId: 'root', nodes: { root: { id: 'root', parentId: null, children: [], text: 'Isolated observation check', nodeType: 'text', collapsed: false, details: '', note: '', link: '', attributes: {} } } };
  expect((await request.post(`/api/maps/${id}`, { data: { version: 1, savedAt: '2026-09-22T00:00:00.000Z', state } })).ok()).toBeTruthy();
  const before = await (await request.get(`/api/maps/${id}`)).json();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`/viewer.html?localMapId=${id}&network=1`);
  await expect.poll(async () => (await runtimeCards(page))?.length || 0).toBeGreaterThan(0);
  await expect(page.locator('#orrery-network-status')).toContainText('connected');
  await page.locator('#orrery-network-panel summary').click();
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await page.getByRole('button', { name: 'Fit map + NETWORK', exact: true }).click();
  expect((await (await request.get(`/api/maps/${id}`)).json()).state).toEqual(before.state);
  expect(errors).toEqual([]);
  // Private local artifact only; real observation labels must never enter Git.
  await page.screenshot({ path: info.outputPath('live-network-private.png'), fullPage: true });
});

test('Agent Network shows only new traffic in motion, retains history on disconnect and returns to the original map', async ({ page, request }) => {
  const id = await isolatedMap(page, request);
  const before = (await (await request.get(`/api/maps/${id}`)).json()).state;
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`/viewer.html?localMapId=${id}`);
  await expect(page.locator('#meta')).toHaveAttribute('data-selected-node-id', 'root');
  const camera = () => page.locator('#canvas').evaluate(el => el.style.transform);
  const initial = await camera();
  await page.locator('.wb-board-title').click();
  await page.locator('#wb-view-menu').getByRole('button', { name: 'Agent Network' }).click();
  await expect(page.locator('.wb-board-title')).toHaveText('Agent Network');
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await page.waitForFunction(() => window.__orreryTestStream);
  const publish = snapshot => page.evaluate(data => {
    window.__orreryTestStream.dispatchEvent(new MessageEvent('snapshot', { data: JSON.stringify(data) }));
  }, snapshot);
  const edges = async () => (await read(page))?.graphLinks || [];
  const moving = async () => (await edges()).filter(e => typeof e.progress === "number").length;
  await publish(observation());
  await expect.poll(async () => (await edges())[0]?.label).toBe('Delivery is not completion.');
  expect(await moving()).toBe(0);
  const next = observation('2');
  next.evidence[0].sentAt = observation().evidence[0].sentAt;
  next.evidence.push({ ...next.evidence[0], id: 'new', body: '折り返し', sentAt: next.generatedAt,
    sourceActorId: next.actors[1].id, targetActorId: next.actors[0].id });
  next.relations.push({ ...next.relations[0], id: 'reply', evidenceIds: ['new'],
    sourceActorId: next.actors[1].id, targetActorId: next.actors[0].id });
  await publish(next);
  await expect.poll(moving).toBe(1);
  await expect.poll(moving).toBe(0);
  expect((await edges()).some(e => e.label === "折り返し")).toBeTruthy();
  await publish(next);
  expect(await moving()).toBe(0);
  await page.evaluate(() => window.__orreryTestStream.onerror(new Event("error")));
  await expect(page.locator("#status")).toContainText("接続が切れました");
  expect((await edges()).map(e => e.label)).toEqual(["折り返し"]);
  await publish(next);
  expect(await moving()).toBe(0);
  await page.keyboard.press("Escape");
  await expect(page.locator('.wb-board-title')).not.toHaveText("Agent Network");
  await expect(page.locator('#meta')).toHaveAttribute('data-selected-node-id', 'root');
  await expect.poll(camera).toBe(initial);
  expect((await (await request.get('/api/maps/' + id)).json()).state).toEqual(before);
  expect(errors).toEqual([]);
});

test('Agent Network deep link shows multicast on native Disperse edges', async ({ page, request }) => {
  const id = await isolatedMap(page, request);
  await page.goto('/viewer.html?localMapId=' + id + '&surface=agent-network');
  await page.waitForFunction(() => window.__orreryTestStream);
  const send = snapshot => page.evaluate(data => window.__orreryTestStream.dispatchEvent(new MessageEvent('snapshot', { data: JSON.stringify(data) })), snapshot);
  const blank = { ...observation(), actors: [], relations: [], evidence: [], sources: [] };
  await send(blank);
  await expect(page.locator("#status")).toHaveText("観測元が未設定です");
  await send({ ...blank, sources: observation().sources });
  await expect(page.locator("#status")).toHaveText("通信待ち");
  const multicast = observation('2');
  multicast.sources.push({ ...multicast.sources[0], hostId: "peer" });
  const other = { ...multicast.actors[1], externalId: 'other', id: 'orrery:synthetic:peer:other', name: 'codex-bj5nil788',
    provenance: { ...multicast.actors[1].provenance, hostId: "peer", sourceRecordId: "other" } };
  multicast.actors.push(other);
  multicast.evidence.push({ ...multicast.evidence[0], id: 'also', targetActorId: other.id });
  multicast.relations.push({ ...multicast.relations[0], id: 'copy', evidenceIds: ['also'], targetActorId: other.id });
  await send(multicast);
  await expect.poll(async () => (await read(page))?.graphLinks.filter(e => typeof e.progress === "number").length).toBe(2);
  expect((await read(page)).nodes.map(n => n.label)).not.toContain(other.name);
  const positions = async () => Object.fromEntries((await read(page)).nodes.map(n => [n.id, [n.x, n.y]]));
  const original = await positions();
  const closing = structuredClone(multicast);
  closing.actors.reverse();
  const pair = { sourceActorId: other.id, targetActorId: multicast.actors[1].id };
  closing.evidence.push({ ...closing.evidence[0], ...pair, id: "closure", body: "応答" });
  closing.relations.push({ ...closing.relations[0], ...pair, id: "closing", evidenceIds: ["closure"] });
  await send(closing);
  await expect.poll(async () => (await read(page)).graphLinks.length).toBe(3);
  expect(await positions()).toEqual(original);
  const triangle = await read(page);
  const message = triangle.graphLinks.at(-1);
  expect(message.label).toBe("応答");
  expect(message.labelCaption).toBe("担当 3 → Test Beta");
  expect(triangle.graphLinks.slice(0, -1).every(e => e.width < message.width)).toBeTruthy();
  const target = triangle.nodes.find(n => n.id === message.targetNodeId);
  expect(message.labelY + 5).toBeLessThan(target.y);
  const reply = structuredClone(closing);
  const response = { ...reply.evidence.at(-1), id: "receipt", replyToId: "closure",
    sourceActorId: pair.targetActorId, targetActorId: pair.sourceActorId, body: "受領", caption: "全員が受領" };
  reply.evidence.push(response);
  reply.relations.push({ ...reply.relations[0], id: "received", evidenceIds: [response.id],
    sourceActorId: response.sourceActorId, targetActorId: response.targetActorId });
  await send(reply);
  await expect(page.locator("#status")).toContainText("Test Beta → 担当 3  受領");
  expect((await read(page)).graphLinks.at(-1)).toMatchObject({
    label: "応答", labelCaption: "全員が受領", sourceNodeId: pair.targetActorId, targetNodeId: pair.sourceActorId,
  });
  await send({ ...reply, sources: reply.sources.map(s => ({ ...s, state: "stale" })) });
  await expect(page.locator("#status")).toContainText("最終記録");
  expect((await read(page)).graphLinks.at(-1).labelCaption).toContain("観測中断");
  await send({ ...reply, sources: reply.sources.map(s => s.hostId === "peer" ? { ...s, state: "unobservable" } : s) });
  await expect(page.locator("#status")).toContainText("担当 3 の観測中断");
  await expect(page.locator("#status")).not.toContainText("最終記録");
  expect((await read(page)).graphLinks.at(-1).labelCaption).toContain("一部観測中断");
  await send(reply);
  await expect(page.locator("#status")).not.toContainText("観測中断");
  await page.setViewportSize({ width: 1024, height: 720 });
  const notice = await page.locator('.wb-toast').boundingBox();
  const zoom = await page.locator('.wb-bottom-controls').boundingBox();
  expect(notice.x + notice.width).toBeLessThan(zoom.x);
  await clickNode(page, multicast.actors[0].id);
  await openInspector(page);
  await expect(page.locator('.wb-right-panel')).toContainText('Test Alpha');
  await page.locator('.wb-board-title').click();
  await page.getByRole('button', { name: 'マップに戻る' }).click();
  await expect(page).toHaveURL(/localMapId=.*$/);
  await expect(page.locator('#meta')).toHaveAttribute('data-selected-node-id', 'root');
});
