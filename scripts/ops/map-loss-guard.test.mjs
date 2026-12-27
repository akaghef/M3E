import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {main, parseArgs} from './map-loss-guard.mjs';

const target = 'm3e://maps/m/scopes/s';
const node = (uri, text) => ({uri, name: text, text, parent_uri: null});

// A stand-in for the app's /api/mcp/call and /api/collab/config that pages m3e_get state and records feedback.
async function fakeApp(t, state) {
  const feedback = [];
  const reads = [];
  const server = http.createServer((req, res) => {
    if (req.url === '/api/collab/config' && req.method === 'GET') {
      res.writeHead(200, {'content-type': 'application/json'});
      res.end(JSON.stringify({ok: true, workspaceId: state.workspaceId ?? 'ws_default'}));
      return;
    }
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      const {name, arguments: args} = JSON.parse(body);
      let result;
      if (name === 'm3e_get') {
        reads.push(args);
        const links = state.links ?? [];
        const nodes = state.nodes.slice(args.offset, args.offset + 2);
        const next = args.offset + 2 < state.nodes.length ? args.offset + 2 : null;
        const nextLink = args.link_offset + 2 < links.length ? args.link_offset + 2 : null;
        result = {ok: true, revision: args.offset && state.nextRevision ? state.nextRevision : state.revision, nodes, next_offset: next,
          links: links.slice(args.link_offset, args.link_offset + 2), next_link_offset: nextLink};
      } else if (name === 'm3e_feedback') {
        feedback.push(args);
        result = {ok: true};
      } else result = {ok: false, error: {message: 'unexpected tool'}};
      res.writeHead(200, {'content-type': 'application/json'});
      res.end(JSON.stringify(result));
    });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const port = server.address().port;
  return {base: `http://127.0.0.1:${port}`, port, feedback, reads};
}

function ledgerPath(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'map-loss-guard-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  return path.join(dir, 'ledger.json');
}

test('an unchanged scope passes and intended edits recorded with record pass', async t => {
  const state = {revision: 'r1', nodes: [node('a', 'C0'), node('b', 'C1'), node('c', 'C2')]};
  const app = await fakeApp(t, state);
  const ledger = ledgerPath(t);
  const args = ['--target', target, '--ledger', ledger, '--base', app.base];
  assert.equal(await main(['record', ...args]), 0);
  assert.equal(Object.keys(JSON.parse(fs.readFileSync(ledger, 'utf8')).nodes).length, 3);
  assert.equal(await main(['check', ...args]), 0);
  state.nodes.pop();
  assert.equal(await main(['record', ...args]), 0);
  assert.equal(await main(['check', ...args]), 0);
  assert.equal(app.feedback.length, 0);
});

test('nodes lost across pages or emptied after recording are reported as loss', async t => {
  const state = {revision: 'r1', nodes: [node('a', 'C0'), node('b', 'C1'), node('c', 'C2'), node('d', 'C3')]};
  const app = await fakeApp(t, state);
  const ledger = ledgerPath(t);
  const args = ['--target', target, '--ledger', ledger, '--base', app.base];
  await main(['record', ...args]);
  state.revision = 'r2';
  state.nodes = [node('a', 'C0'), node('b', ''), node('e', 'new')];
  assert.equal(await main(['check', ...args]), 2);
  assert.equal(app.feedback.length, 1);
  assert.match(app.feedback[0].what, /消失 2 件、本文が空になった 1 件/);
  assert.match(app.feedback[0].what, /"C2"/);
  assert.equal(app.feedback[0].where, target);
});

test('GraphLinks lost after recording are reported as loss even when every node survives', async t => {
  const link = (uri, label) => ({uri, label, sourceNodeId: 'a', targetNodeId: 'b'});
  const state = {revision: 'r1', nodes: [node('a', 'C0'), node('b', 'C1')],
    links: [link('l1', '必須'), link('l2', '再利用'), link('l3', '経路')]};
  const app = await fakeApp(t, state);
  const ledger = ledgerPath(t);
  const args = ['--target', target, '--ledger', ledger, '--base', app.base];
  await main(['record', ...args]);
  assert.equal(Object.keys(JSON.parse(fs.readFileSync(ledger, 'utf8')).links).length, 3);
  state.links = [link('l1', '必須')];
  assert.equal(await main(['check', ...args]), 2);
  assert.match(app.feedback[0].what, /GraphLink 消失 2 件/);
});

test('a node that becomes a scope boundary keeps its identity', async t => {
  const state = {revision: 'r1', nodes: [node('m3e://maps/m/nodes/a', 'C0'), node('m3e://maps/m/nodes/b', 'C1')]};
  const app = await fakeApp(t, state);
  const ledger = ledgerPath(t);
  const args = ['--target', target, '--ledger', ledger, '--base', app.base];
  await main(['record', ...args]);
  state.nodes = [node('m3e://maps/m/scopes/a', 'C0'), node('m3e://maps/m/nodes/b', 'C1')];
  assert.equal(await main(['check', ...args]), 0);
  assert.equal(app.feedback.length, 0);
});

test('each page asks for JSON and all scopes and a revision change aborts the inspection', async t => {
  const state = {revision: 'r1', nextRevision: 'r2', nodes: [node('a', 'C0'), node('b', 'C1'), node('c', 'C2')]};
  const app = await fakeApp(t, state);
  const ledger = ledgerPath(t);
  assert.equal(await main(['record', '--target', target, '--ledger', ledger, '--base', app.base]), 3);
  assert.equal(app.reads.length, 2);
  assert.ok(app.reads.every(args => args.format === 'json' && args.properties === 'all' && args.scope_depth === 'all'));
  assert.equal(fs.existsSync(ledger), false);
  assert.equal(app.feedback.length, 0);
});

test('an unreachable app is not mistaken for loss', async t => {
  const ledger = ledgerPath(t);
  assert.equal(await main(['check', '--target', target, '--ledger', ledger, '--base', 'http://127.0.0.1:9']), 3);
});

test('port, channel, workspace, map+scope, and environment configuration resolve cleanly without hardcoded 4173', async t => {
  assert.equal(parseArgs(['check', '--target', target, '--ledger', '/tmp/l.json'], {}).base, 'http://127.0.0.1:38482');
  assert.equal(parseArgs(['check', '--target', target, '--ledger', '/tmp/l.json', '--channel', 'beta'], {}).base, 'http://127.0.0.1:4173');
  assert.equal(parseArgs(['check', '--target', target, '--ledger', '/tmp/l.json', '--port', '39000'], {}).base, 'http://127.0.0.1:39000');
  const fromEnv = parseArgs(['check'], {
    M3E_MAP_LOSS_GUARD_PORT: '38482',
    M3E_MAP_LOSS_GUARD_WORKSPACE: 'ws_personal',
    M3E_MAP_LOSS_GUARD_MAP: 'map_1',
    M3E_MAP_LOSS_GUARD_SCOPE: 'scope_2',
    M3E_MAP_LOSS_GUARD_LEDGER: '/tmp/env.json',
  });
  assert.equal(fromEnv.base, 'http://127.0.0.1:38482');
  assert.equal(fromEnv.workspace, 'ws_personal');
  assert.equal(fromEnv.target, 'm3e://maps/map_1/scopes/scope_2');
  assert.equal(fromEnv.ledger, '/tmp/env.json');
  assert.throws(() => parseArgs(['check', '--target', target, '--ledger', '/tmp/l.json', '--port', '0'], {}), /invalid port/);
  assert.throws(() => parseArgs(['check', '--target', target, '--ledger', '/tmp/l.json', '--channel', 'staging'], {}), /unknown channel/);

  const state = {workspaceId: 'ws_final', revision: 'r1', nodes: [node('a', 'C0')]};
  const app = await fakeApp(t, state);
  const ledger = ledgerPath(t);
  assert.equal(await main(['record', '--port', String(app.port), '--workspace', 'ws_final', '--target', target, '--ledger', ledger], {}), 0);
  assert.equal(JSON.parse(fs.readFileSync(ledger, 'utf8')).workspace, 'ws_final');
  assert.equal(await main(['check', '--port', String(app.port), '--workspace', 'ws_final', '--target', target, '--ledger', ledger], {}), 0);
  assert.equal(await main(['check', '--port', String(app.port), '--workspace', 'ws_wrong', '--target', target, '--ledger', ledger], {}), 3);
  assert.equal(app.feedback.length, 0);
});
