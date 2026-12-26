// Synthetic transport on the isolated e2e server; no ordinary workspace or port 4173.
const { test, expect } = require('@playwright/test');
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

async function setup(page, request) {
  const id = await isolatedMap(page, request);
  await page.goto(`/viewer.html?localMapId=${id}&network=1`);
  await expect.poll(async () => {
    const cards = await runtimeCards(page);
    return cards ? cards.length : await page.locator('[data-orrery-node-id]').count();
  }).toBe(2);
  await page.locator('#orrery-network-panel summary').click();
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await page.getByRole('button', { name: 'Fit map + NETWORK', exact: true }).click();
  return { id, before: await (await request.get(`/api/maps/${id}`)).json() };
}

test('NETWORK shares the Viewer canvas, protects authoring, updates evidence, and rolls back', async ({ page, request }, info) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const { id, before } = await setup(page, request);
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
  const view = page.getByRole('dialog', { name: 'Agent Network' });
  await expect(view).toBeVisible();
  const publish = snapshot => page.evaluate(data => {
    window.__orreryTestStream.dispatchEvent(new MessageEvent('snapshot', { data: JSON.stringify(data) }));
  }, snapshot);
  await publish(observation());
  await expect(view.locator('.an-speech')).toHaveText('Delivery is not completion.');
  await expect(view.locator('.an-packet')).toHaveCount(0);
  const next = observation('2');
  next.evidence[0].sentAt = observation().evidence[0].sentAt;
  next.evidence.push({ ...next.evidence[0], id: 'new', body: '折り返し', sentAt: next.generatedAt,
    sourceActorId: next.actors[1].id, targetActorId: next.actors[0].id });
  next.relations.push({ ...next.relations[0], id: 'reply', evidenceIds: ['new'],
    sourceActorId: next.actors[1].id, targetActorId: next.actors[0].id });
  await publish(next);
  await expect(view.locator('[data-role="送信元"] strong')).toHaveText('Test Beta');
  await expect(view.locator('[data-role="宛先"] strong')).toHaveText('Test Alpha');
  const packet = view.locator('.an-packet');
  await expect(packet).toBeVisible();
  const progress = await packet.evaluate(async el => {
    const animation = el.getAnimations()[0];
    await animation.finished;
    return [el.isConnected, getComputedStyle(el).offsetDistance];
  });
  expect(progress).toEqual([true, '100%']);
  await expect(packet).toHaveCount(0);
  await publish(next);
  await expect(view.locator('.an-message')).toHaveCount(2);
  await expect(packet).toHaveCount(0);
  await view.locator('.an-message').last().click();
  await expect(view.locator('.an-speech')).toHaveText('Delivery is not completion.');
  await page.evaluate(() => window.__orreryTestStream.onerror());
  await expect(view.getByRole('status')).toContainText('接続が切れました');
  await expect(view.locator('.an-message')).toHaveCount(2);
  await publish(next);
  await expect(view.getByRole('status')).toHaveText('LIVE');
  await expect(packet).toHaveCount(0);
  await view.getByText('最新に戻る').click();
  await expect(view.locator('.an-speech')).toHaveText('折り返し');
  await page.keyboard.press('Delete');
  await page.keyboard.press('Escape');
  await expect(view).toHaveCount(0);
  expect(await page.evaluate(() => window.__orreryTestStream.closed)).toBe(true);
  await expect(page.locator('#meta')).toHaveAttribute('data-selected-node-id', 'root');
  expect(await camera()).toEqual(initial);
  expect((await (await request.get(`/api/maps/${id}`)).json()).state).toEqual(before);
  expect(errors).toEqual([]);
});

test('Agent Network deep link follows all recipients, lets a reader inspect one and closes without editing the map', async ({ page, request }) => {
  const id = await isolatedMap(page, request);
  await page.goto(`/viewer.html?localMapId=${id}&surface=agent-network`);
  const dialog = page.getByRole('dialog', { name: 'Agent Network' });
  await expect(dialog).toBeVisible();
  await page.waitForFunction(() => !!window.__orreryTestStream);
  const send = snapshot => page.evaluate(data => {
    window.__orreryTestStream.dispatchEvent(new MessageEvent('snapshot', { data: JSON.stringify(data) }));
  }, snapshot);
  const blank = { ...observation(), actors: [], evidence: [], relations: [], sources: [] };
  await send(blank);
  await expect(dialog.getByRole('status')).toHaveText('観測元が未設定です');
  await send({ ...blank, sources: observation().sources });
  await expect(dialog.locator('.an-empty')).toContainText('最初の通信を待っています');
  const multicast = observation('2');
  const other = { ...multicast.actors[1], externalId: 'other', id: 'orrery:synthetic:test-host:other', name: 'codex-bj5nil788' };
  multicast.actors.push(other);
  multicast.evidence.push({ ...multicast.evidence[0], id: 'also', targetActorId: other.id });
  multicast.relations.push({ ...multicast.relations[0], id: 'copy', evidenceIds: ['also'], targetActorId: other.id });
  await send(multicast);
  await expect(dialog.locator('.an-packet')).toHaveCount(2);
  await expect(dialog.locator('[data-role="宛先"]')).toHaveCount(2);
  await expect(dialog).not.toContainText(other.name);
  await dialog.locator('.an-message').last().click();
  await expect(dialog.locator('[data-role="宛先"]')).toHaveCount(1);
  await expect(dialog.locator('[data-role="宛先"] strong')).toHaveText('Test Beta');
  await dialog.getByRole('button', { name: 'マップに戻る' }).click();
  await expect(dialog).toHaveCount(0);
  const params = new URL(page.url()).searchParams;
  expect(params.get('surface')).toBeNull();
  expect(params.get('localMapId')).toBe(id);
});
