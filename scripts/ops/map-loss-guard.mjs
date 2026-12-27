#!/usr/bin/env node
// Detect silent node loss in one M3E scope that an AI agent maintains as its work base.
//
//   record: after an intended write, save the scope's current nodes as the baseline.
//   check:  compare the scope with the baseline; nodes that disappeared or whose text
//           became empty, and GraphLinks that disappeared, are loss. Loss is reported through m3e_feedback (and a macOS
//           notification with --notify) and exits 2. An unreachable server, workspace mismatch,
//           or missing target exits 3.
//
// Reads go through the running app's MCP endpoint (m3e_get); the guard never writes map
// content. Usage:
//   node scripts/ops/map-loss-guard.mjs <record|check>
//        --target <scope URI> [--ledger <file>]
//        [--base URL | --port N | --channel final|beta]
//        [--workspace <workspaceId>] [--map <mapId> --scope <scopeId|URI>] [--notify]
//
// Environment defaults (overridden by CLI flags):
//   M3E_MAP_LOSS_GUARD_BASE / M3E_API_URL
//   M3E_MAP_LOSS_GUARD_PORT / M3E_PORT
//   M3E_MAP_LOSS_GUARD_CHANNEL (final -> 38482, beta -> 4173; default: final)
//   M3E_MAP_LOSS_GUARD_WORKSPACE
//   M3E_MAP_LOSS_GUARD_TARGET / M3E_MAP_LOSS_GUARD_SCOPE / M3E_MAP_LOSS_GUARD_MAP
//   M3E_MAP_LOSS_GUARD_LEDGER
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const CHANNEL_PORTS = {final: 38482, beta: 4173};

const hash = text => crypto.createHash('sha256').update(text ?? '').digest('hex');

// A node keeps its identity when scopen/unscopen moves its URI between /nodes/ and /scopes/.
const nodeKey = uri => uri.replace(/\/(?:nodes|scopes)\/([^/]+)$/, '/node/$1');
const byNodeKey = nodes => Object.fromEntries(Object.entries(nodes).map(([uri, node]) => [nodeKey(uri), node]));

export function diffSnapshots(previousSnapshot, currentSnapshot) {
  const previous = {...previousSnapshot, nodes: byNodeKey(previousSnapshot.nodes)};
  const current = {...currentSnapshot, nodes: byNodeKey(currentSnapshot.nodes)};
  const lost = [];
  const emptied = [];
  const changed = [];
  for (const [uri, before] of Object.entries(previous.nodes)) {
    const after = current.nodes[uri];
    if (!after) lost.push(before);
    else if (before.text_hash !== hash('') && after.text_hash === hash('')) emptied.push(before);
    else if (before.text_hash !== after.text_hash) changed.push({before, after});
  }
  const added = Object.keys(current.nodes).filter(uri => !previous.nodes[uri]).map(uri => current.nodes[uri]);
  // Ledgers recorded before GraphLinks were tracked have no links section.
  const lostLinks = Object.entries(previous.links ?? {}).filter(([uri]) => !current.links?.[uri]).map(([, link]) => link);
  return {lost, emptied, changed, added, lostLinks};
}

async function call(base, name, args) {
  const response = await fetch(`${base}/api/mcp/call`, {
    method: 'POST', headers: {'content-type': 'application/json'},
    body: JSON.stringify({name, arguments: args}),
  });
  const body = await response.json();
  if (!body.ok) {
    const code = body.error?.code ? `[${body.error.code}] ` : '';
    throw new Error(`${name}: ${code}${body.error?.message ?? response.status}`);
  }
  return body;
}

async function verifyWorkspace(base, expectedWorkspace) {
  if (!expectedWorkspace) return;
  const response = await fetch(`${base}/api/collab/config`);
  if (!response.ok) throw new Error(`workspace check failed (HTTP ${response.status} at ${base}/api/collab/config)`);
  const body = await response.json();
  const actual = typeof body?.workspaceId === 'string' ? body.workspaceId.trim() : '';
  if (!actual) throw new Error(`workspace check failed: ${base}/api/collab/config did not return workspaceId`);
  if (actual !== expectedWorkspace) {
    throw new Error(`workspace mismatch at ${base}: server serves "${actual}", expected "${expectedWorkspace}"`);
  }
}

export async function snapshot(base, target, workspace) {
  await verifyWorkspace(base, workspace);
  const nodes = {};
  const links = {};
  let offset = 0;
  let linkOffset = 0;
  let revision = null;
  for (;;) {
    const page = await call(base, 'm3e_get', {kind: 'state', target, format: 'json', properties: 'all', scope_depth: 'all', limit: 100, offset: offset ?? 0, link_offset: linkOffset ?? 0});
    if (revision !== null && page.revision !== revision) throw new Error("The map changed while reading its pages. Retry the inspection.");
    revision = page.revision;
    if (offset != null) for (const node of page.nodes) {
      nodes[node.uri] = {name: node.name, parent: node.parent_uri, text_hash: hash(node.text)};
    }
    if (linkOffset != null) for (const link of page.links ?? []) {
      if (link.uri) links[link.uri] = {name: link.label || `${link.sourceNodeId} → ${link.targetNodeId}`};
    }
    offset = offset == null ? null : page.next_offset;
    linkOffset = linkOffset == null ? null : (page.next_link_offset ?? null);
    if (offset == null && linkOffset == null) break;
  }
  return {target, ...(workspace ? {workspace} : {}), revision, taken_at: new Date().toISOString(), nodes, links};
}

function resolvePort(rawPort) {
  if (!/^[1-9][0-9]*$/.test(String(rawPort))) throw new Error(`invalid port: ${rawPort}`);
  const port = Number(rawPort);
  if (port < 1 || port > 65535) throw new Error(`port out of range: ${rawPort}`);
  return port;
}

function resolveTarget(target, scope, map) {
  const raw = target || scope;
  if (!raw) return undefined;
  if (raw.startsWith('m3e://')) return raw;
  if (map) return `m3e://maps/${encodeURIComponent(map)}/scopes/${encodeURIComponent(raw)}`;
  return raw;
}

export function parseArgs(argv, env = process.env) {
  const [mode, ...rest] = argv;
  const options = {
    mode,
    base: undefined,
    port: undefined,
    channel: undefined,
    workspace: env.M3E_MAP_LOSS_GUARD_WORKSPACE?.trim() || undefined,
    target: env.M3E_MAP_LOSS_GUARD_TARGET?.trim() || undefined,
    scope: env.M3E_MAP_LOSS_GUARD_SCOPE?.trim() || undefined,
    map: env.M3E_MAP_LOSS_GUARD_MAP?.trim() || undefined,
    ledger: env.M3E_MAP_LOSS_GUARD_LEDGER?.trim() || undefined,
    notify: false,
  };
  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i];
    if (arg === '--notify') options.notify = true;
    else if (['--target', '--scope', '--map', '--ledger', '--base', '--port', '--channel', '--workspace'].includes(arg)) {
      const value = rest[++i];
      if (value === undefined) throw new Error(`missing value for ${arg}`);
      options[arg.slice(2)] = value;
    } else {
      throw new Error(`unknown argument: ${arg}`);
    }
  }

  let base = options.base;
  if (base) {
    base = base.replace(/\/+$/, '');
  } else if (options.port !== undefined) {
    base = `http://127.0.0.1:${resolvePort(options.port)}`;
  } else if (options.channel !== undefined) {
    const ch = options.channel.toLowerCase();
    if (!(ch in CHANNEL_PORTS)) throw new Error(`unknown channel: ${options.channel} (use final or beta)`);
    base = `http://127.0.0.1:${CHANNEL_PORTS[ch]}`;
  } else if (env.M3E_MAP_LOSS_GUARD_BASE?.trim() || env.M3E_API_URL?.trim()) {
    base = (env.M3E_MAP_LOSS_GUARD_BASE?.trim() || env.M3E_API_URL?.trim()).replace(/\/+$/, '');
  } else if (env.M3E_MAP_LOSS_GUARD_PORT?.trim() || env.M3E_PORT?.trim()) {
    base = `http://127.0.0.1:${resolvePort(env.M3E_MAP_LOSS_GUARD_PORT?.trim() || env.M3E_PORT?.trim())}`;
  } else if (env.M3E_MAP_LOSS_GUARD_CHANNEL?.trim()) {
    const ch = env.M3E_MAP_LOSS_GUARD_CHANNEL.trim().toLowerCase();
    if (!(ch in CHANNEL_PORTS)) throw new Error(`unknown channel: ${ch} (use final or beta)`);
    base = `http://127.0.0.1:${CHANNEL_PORTS[ch]}`;
  } else {
    base = `http://127.0.0.1:${CHANNEL_PORTS.final}`;
  }

  const target = resolveTarget(options.target, options.scope, options.map);
  if (!['record', 'check'].includes(mode) || !target || !options.ledger) {
    throw new Error('usage: map-loss-guard.mjs <record|check> --target <scope URI> --ledger <file> [--base URL | --port N | --channel final|beta] [--workspace ID] [--map ID --scope ID] [--notify]');
  }
  return {mode, base, target, workspace: options.workspace, ledger: options.ledger, notify: options.notify};
}

const label = node => JSON.stringify(node.name);

export async function main(argv, env = process.env) {
  const options = parseArgs(argv, env);
  let current;
  try {
    current = await snapshot(options.base, options.target, options.workspace);
  } catch (error) {
    const wsNote = options.workspace ? ` workspace=${options.workspace}` : '';
    console.error(`map-loss-guard: cannot read the scope at ${options.base}${wsNote} target=${options.target} (${error.message})`);
    return 3;
  }
  if (options.mode === 'record') {
    fs.mkdirSync(path.dirname(options.ledger), {recursive: true});
    fs.writeFileSync(options.ledger, `${JSON.stringify(current, null, 1)}\n`);
    console.log(`map-loss-guard: recorded ${Object.keys(current.nodes).length} nodes, ${Object.keys(current.links).length} GraphLinks`);
    return 0;
  }
  const previous = JSON.parse(fs.readFileSync(options.ledger, 'utf8'));
  const {lost, emptied, changed, added, lostLinks} = diffSnapshots(previous, current);
  const before = Object.keys(previous.nodes).length;
  const after = Object.keys(current.nodes).length;
  console.log(`map-loss-guard: ${before} recorded → ${after} now; lost ${lost.length}, emptied ${emptied.length}, unrecorded changes ${changed.length}, added ${added.length}, lost GraphLinks ${lostLinks.length}`);
  for (const node of lost) console.log(`  lost: ${label(node)}`);
  for (const node of emptied) console.log(`  emptied: ${label(node)}`);
  for (const link of lostLinks) console.log(`  lost GraphLink: ${label(link)}`);
  for (const {before: b, after: a} of changed) console.log(`  changed: ${label(b)} → ${label(a)}`);
  if (lost.length + emptied.length + lostLinks.length === 0) return 0;
  const what = `記録済みscopeからノードが消失した: 消失 ${lost.length} 件、本文が空になった ${emptied.length} 件、GraphLink 消失 ${lostLinks.length} 件（記録 ${before} → 現在 ${after}）。`
    + ` 例: ${[...lost, ...emptied, ...lostLinks].slice(0, 10).map(label).join(', ')}`;
  const wsFlag = options.workspace ? ` --workspace ${options.workspace}` : '';
  try {
    await call(options.base, 'm3e_feedback', {
      what,
      why: 'AI agent の作業基盤として維持している scope で、意図した書き込みの記録後に内容が失われた。',
      where: options.target,
      when: `記録 ${previous.taken_at}（revision ${previous.revision}）から検査 ${current.taken_at}（revision ${current.revision}）の間`,
      who: 'map-loss-guard',
      how: `node scripts/ops/map-loss-guard.mjs check --base ${options.base}${wsFlag} --target ${options.target}`,
    });
  } catch (error) {
    console.error(`map-loss-guard: feedback was not recorded (${error.message})`);
  }
  if (options.notify) {
    spawnSync('osascript', ['-e', `display notification ${JSON.stringify(what.slice(0, 200))} with title "M3E ノード消失"`]);
  }
  return 2;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then(code => process.exit(code), error => {
    console.error(`map-loss-guard: ${error.message}`);
    process.exit(1);
  });
}
