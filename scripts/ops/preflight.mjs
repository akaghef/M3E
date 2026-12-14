#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {join, resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
const root = fileURLToPath(new URL('../../', import.meta.url));
// Checks that run the agent icon gate (directly, or through the Vite build).
const ICON_PYTHON_CHECKS = new Set(['build', 'agent-icon-tests', 'agent-icons']);
const DOCUMENT_CHECKS = ['personal-path', 'windows-filenames', 'persistent-rule', 'delivery-policy', 'docs-index'];
const args = process.argv.slice(2);
// Git hooks export repository selectors; cwd alone cannot isolate child Git calls.
// The record store tests run against a disposable Neo4j, never the instance with real data (port 7687).
// M3E_TEST_NEO4J_BOLT names it (default bolt://127.0.0.1:7688). When it does not answer and
// M3E_TEST_NEO4J_START is set, that command is run once to start it. Unreachable means FAIL: no test
// that needs Neo4j is ever skipped.
async function testNeo4jReady() {
  const uri = process.env.M3E_TEST_NEO4J_BOLT || 'bolt://127.0.0.1:7688';
  process.env.M3E_TEST_NEO4J_BOLT = uri;
  const match = /^bolt:\/\/([^:/]+):(\d+)/.exec(uri);
  if (!match) return `M3E_TEST_NEO4J_BOLT is not a bolt://host:port address: ${uri}`;
  const [, host, port] = match;
  if (port === '7687') return 'M3E_TEST_NEO4J_BOLT points at port 7687, the Neo4j that holds real data.';
  const net = await import('node:net');
  const reachable = () => new Promise((ok) => {
    const socket = net.connect({host, port: Number(port), timeout: 2000});
    socket.once('connect', () => { socket.destroy(); ok(true); });
    socket.once('timeout', () => { socket.destroy(); ok(false); });
    socket.once('error', () => ok(false));
  });
  if (await reachable()) return '';
  if (process.env.M3E_TEST_NEO4J_START) {
    command('bash', ['-c', process.env.M3E_TEST_NEO4J_START], {stdio: 'inherit'});
    for (let i = 0; i < 60; i += 1) {
      if (await reachable()) return '';
      await new Promise((done) => setTimeout(done, 1000));
    }
  }
  return `the test Neo4j at ${uri} does not answer. Start the disposable test instance (or set M3E_TEST_NEO4J_START); tests that need Neo4j are never skipped.`;
}

const childEnv = () => Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')));
const command = (name, args, options = {}) => spawnSync(name, args, {
  encoding: 'utf8', ...options, env: childEnv(),
});
const reportCommandFailure = (label, result) => {
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  throw new Error(`${label} failed${result.status === null ? '' : ` (exit ${result.status})`}`);
};

function isDocumentationUpdate(base, sha) {
  // The remote's actual old tip covers the entire push, including merge commits.
  if (!base || /^0+$/.test(base)) return false;
  const ancestor = command('git', ['merge-base', '--is-ancestor', base, sha], {cwd: root});
  if (ancestor.status !== 0) return false;

  const diff = command('git', ['diff', '--raw', '-z', '--no-renames', '--no-ext-diff', base, sha, '--'], {cwd: root});
  if (diff.status !== 0 || !diff.stdout) return false;
  const entries = diff.stdout.split('\0');
  entries.pop(); // Git terminates every path with NUL.
  for (let index = 0; index < entries.length; index += 2) {
    const [metadata, path] = [entries[index], entries[index + 1]];
    if (!/^:(000000|100644) (000000|100644) [\da-f]+ [\da-f]+ [ADM]$/.test(metadata)) return false;
    if (path === 'README.md') continue;
    if (!/^(?:docs|\.kiro)\/.+\.md$/.test(path) || path.startsWith('docs/semantic/')) return false;
  }
  return true;
}

function productDependencies(sha) {
  const sourceLock = command('git', ['hash-object', 'beta/package-lock.json'], {cwd: root});
  if (sourceLock.status !== 0) reportCommandFailure('Read source lockfile', sourceLock);
  const commitLock = command('git', ['rev-parse', `${sha}:beta/package-lock.json`], {cwd: root});
  if (commitLock.status !== 0) reportCommandFailure('Read commit lockfile', commitLock);
  if (sourceLock.stdout.trim() !== commitLock.stdout.trim()) {
    throw new Error('beta/package-lock.json differs from the pushed commit. Run npm --prefix beta ci in this checkout, then retry.');
  }
  const sourceModules = join(root, 'beta/node_modules');
  if (!fs.statSync(sourceModules, {throwIfNoEntry: false})?.isDirectory()) {
    throw new Error('beta/node_modules is missing in the push source checkout. Run npm --prefix beta ci, then retry.');
  }
  return sourceModules;
}

function commitPreflight(revision, base) {
  const resolved = command('git', ['rev-parse', '--verify', `${revision}^{commit}`], {cwd: root});
  if (resolved.status !== 0) reportCommandFailure('Resolve commit', resolved);
  const sha = resolved.stdout.trim();
  const docsOnly = isDocumentationUpdate(base, sha);
  const sourceModules = docsOnly ? null : productDependencies(sha);

  const temporaryRoot = fs.mkdtempSync(join(os.tmpdir(), 'm3e-preflight-'));
  const worktree = join(temporaryRoot, 'worktree');
  let caughtSignal = '';
  const catchSignal = signal => { caughtSignal ||= signal; };
  process.on('SIGINT', catchSignal);
  process.on('SIGTERM', catchSignal);
  let result;
  let cleanupError;
  try {
    const add = command('git', ['worktree', 'add', '--detach', worktree, sha], {cwd: root, stdio: 'inherit'});
    if (add.status !== 0) reportCommandFailure('Create commit worktree', add);
    if (sourceModules) {
      const modulesTarget = join(worktree, 'beta/node_modules');
      if (process.platform === 'darwin') {
        const clone = command('/bin/cp', ['-cR', sourceModules, modulesTarget], {cwd: root, stdio: 'inherit'});
        if (clone.status !== 0) reportCommandFailure('Clone beta/node_modules', clone);
      } else {
        fs.cpSync(sourceModules, modulesTarget, {recursive: true, dereference: true});
      }
    }
    const options = docsOnly ? ['--docs'] : [];
    result = command(process.execPath, [join(worktree, 'scripts/ops/preflight.mjs'), ...options], {cwd: worktree, stdio: 'inherit'});
  } catch (error) {
    cleanupError = error;
  } finally {
    const remove = command('git', ['worktree', 'remove', '--force', worktree], {cwd: root, stdio: 'inherit'});
    if (remove.status !== 0) {
      try { fs.rmSync(worktree, {recursive: true, force: true}); }
      catch (error) { cleanupError ||= error; }
    }
    const prune = command('git', ['worktree', 'prune'], {cwd: root, stdio: 'inherit'});
    if (prune.status !== 0) cleanupError ||= new Error('git worktree prune failed');
    fs.rmSync(temporaryRoot, {recursive: true, force: true});
    process.off('SIGINT', catchSignal);
    process.off('SIGTERM', catchSignal);
  }
  if (cleanupError) {
    console.error(`FAIL commit preflight: ${cleanupError.message}`);
    process.exitCode = 1;
  } else if (caughtSignal) {
    process.exitCode = caughtSignal === 'SIGINT' ? 130 : 143;
  } else if (!result || result.status !== 0) {
    process.exitCode = result?.status ?? 1;
  } else {
    process.exitCode = 0;
  }
}

const commitMode = args[0] === '--commit';
if (commitMode) {
  const hasBase = args.length === 4 && args[2] === '--base' && /^[\da-f]{40}(?:[\da-f]{24})?$/.test(args[3]);
  if (!args[1] || (args.length !== 2 && !hasBase)) {
    console.error('Usage: preflight.sh --commit <sha> [--base <remote-sha>]'); process.exitCode = 1;
  } else {
    try { commitPreflight(args[1], args[3]); }
    catch (error) { console.error(`FAIL commit preflight: ${error.message}`); process.exitCode = 1; }
  }
} else {
  const checks = JSON.parse(fs.readFileSync(new URL('ci-checks.json', import.meta.url)));
  const docsMode = args.length === 1 && args[0] === '--docs';
  if (docsMode) checks['docs-index'] = ['.', 'node scripts/ops/check-docs-index.mjs --check'];
  if (args.length && !docsMode && (args.length !== 2 || args[0] !== '--check' || !checks[args[1]])) {
    console.error('Usage: preflight.sh [--docs | --check <name>]'); process.exitCode = 1;
  } else {
    const selected = docsMode ? DOCUMENT_CHECKS : args.length ? [args[1]] : Object.keys(checks);
    let iconPythonError = '';
    // Same Python choice as the Beta build: M3E_AGENT_ICON_PYTHON, else the first python3 on PATH that imports PIL.
    if (process.platform !== 'win32' && selected.some(name => ICON_PYTHON_CHECKS.has(name))) {
      // Loaded only here: other checks keep running from a preflight.mjs copied without channel-runtime.mjs.
      try { process.env.M3E_AGENT_ICON_PYTHON = (await import('./channel-runtime.mjs')).agentIconPython(); }
      catch { iconPythonError = 'No python3 with Pillow found on PATH; install Pillow or set M3E_AGENT_ICON_PYTHON to a Python that can import PIL.'; }
    }
    const neo4jError = selected.includes('test') ? await testNeo4jReady() : '';
    if (selected.some(name => checks[name][0] === 'beta') && !fs.existsSync(resolve(root, 'beta/node_modules'))) {
      console.error('FAIL prerequisites: beta/node_modules is missing. Run npm ci in beta explicitly; preflight never installs dependencies.'); process.exitCode = 1;
    } else if (neo4jError) {
      console.error('FAIL prerequisites: ' + neo4jError); process.exitCode = 1;
    } else if (iconPythonError) {
      console.error('FAIL prerequisites: ' + iconPythonError); process.exitCode = 1;
    } else {
      const started = Date.now(), failed = [];
      for (const name of selected) {
        console.log('\n[preflight] ' + name);
        const [cwd, check] = checks[name];
        const result = command('bash', ['-e', '-o', 'pipefail', '-c', check], {cwd: resolve(root, cwd), stdio: 'inherit'});
        if (result.status !== 0) { failed.push(name); console.error('FAIL ' + name + (result.error ? ': ' + result.error.message : '')); }
      }
      console.log('\n[preflight] ' + (failed.length ? 'FAIL: ' + failed.join(', ') : 'PASS: ' + selected.join(', ')) + ' (' + ((Date.now()-started)/1000).toFixed(1) + 's)');
      process.exitCode = failed.length ? 1 : 0;
    }
  }
}
