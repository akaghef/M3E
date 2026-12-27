#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {join, resolve, matchesGlob} from 'node:path';
import {spawnSync} from 'node:child_process';
const root = fileURLToPath(new URL('../../', import.meta.url));
// Checks that run the agent icon gate (directly, or through the Vite build).
const ICON_PYTHON_CHECKS = new Set(['build', 'agent-icon-tests', 'agent-icons']);
const DOCUMENT_CHECKS = ['personal-path', 'windows-filenames', 'persistent-rule', 'delivery-policy', 'docs-index'];
const DOCS_INDEX = ['.', 'node scripts/ops/check-docs-index.mjs --check'];
const BETA_CHECKS = new Set(['typecheck', 'lint-deps', 'lint-copy', 'build', 'semantic-source', 'test']);

// Area selection (scripts/ops/ci-areas.json). A changed file joins every area whose paths match it.
// One file outside every area, or an area asking for every test, keeps the push on the full preflight.
function selectChecks(changed, areas, checkNames) {
  const picked = new Set(areas.always || []);
  const unmatched = [];
  let tests = new Set(), allTests = false;
  for (const file of changed) {
    const hits = areas.areas.filter(area => area.paths.some(glob => matchesGlob(file, glob)));
    if (!hits.length) { unmatched.push(file); continue; }
    for (const area of hits) {
      for (const name of area.checks) picked.add(name);
      if (area.tests === 'all') allTests = true;
      else if (area.tests === 'changed') { if (/^beta\/tests\/unit\/.+\.test\.[jt]s$/.test(file)) tests.add(file.slice('beta/'.length)); }
      else if (area.tests === 'referencing') tests.add('ref:' + file.split('/').pop().replace(/\.[^.]+$/, ''));
      else for (const glob of area.tests || []) tests.add(glob);
    }
  }
  if (unmatched.length) return {full: true, unmatched, checks: checkNames, tests: 'all'};
  const order = [...checkNames, 'docs-index'];
  return {full: false, unmatched, checks: order.filter(name => picked.has(name)), tests: allTests ? 'all' : [...tests]};
}

function unitTestFiles(betaDir, patterns) {
  const dir = join(betaDir, 'tests/unit');
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter(name => /\.test\.[jt]s$/.test(name)).map(name => 'tests/unit/' + name) : [];
  const names = patterns.filter(glob => glob.startsWith('ref:')).map(glob => glob.slice(4));
  const globs = patterns.filter(glob => !glob.startsWith('ref:'));
  const names_in = file => names.length && names.some(name => fs.readFileSync(join(betaDir, file), 'utf8').includes(name));
  return files.filter(file => globs.some(glob => file === glob || matchesGlob(file, glob)) || names_in(file)).sort();
}

function changedFiles(base, sha) {
  if (!base || /^0+$/.test(base)) return null;
  if (command('git', ['merge-base', '--is-ancestor', base, sha], {cwd: root}).status !== 0) return null;
  const diff = command('git', ['diff', '--name-only', '-z', '--no-renames', '--no-ext-diff', base, sha, '--'], {cwd: root});
  if (diff.status !== 0) return null;
  return diff.stdout.split('\0').filter(Boolean);
}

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
  let up = await reachable();
  if (!up && process.env.M3E_TEST_NEO4J_START) {
    command('bash', ['-c', process.env.M3E_TEST_NEO4J_START], {stdio: 'inherit'});
    for (let i = 0; i < 60 && !up; i += 1) {
      up = await reachable();
      if (!up) await new Promise((done) => setTimeout(done, 1000));
    }
  }
  if (up) return cleanTestNeo4j(uri);
  return `the test Neo4j at ${uri} does not answer. Start the disposable test instance (or set M3E_TEST_NEO4J_START); tests that need Neo4j are never skipped.`;
}

// Leftovers of earlier runs are deleted before the unit tests. The test instance must carry the mark
// (scripts/neo4j/test-instance.mjs); without it nothing is written. A run in another process keeps its data.
async function cleanTestNeo4j(uri) {
  if (!fs.existsSync(resolve(root, 'beta/node_modules/neo4j-driver'))) return '';
  const instance = await import('../neo4j/test-instance.mjs');
  try {
    const result = await instance.clean(uri);
    console.log(`[preflight] test Neo4j cleaned: ${result.deleted} nodes deleted`);
    return '';
  } catch (error) {
    if (error instanceof instance.Refusal && /test run\(s\) are using/.test(error.message)) {
      console.log(`[preflight] test Neo4j not cleaned: ${error.message}`);
      return '';
    }
    return error.message;
  }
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
  const areasText = command('git', ['show', `${sha}:scripts/ops/ci-areas.json`], {cwd: root});
  const changed = areasText.status === 0 ? changedFiles(base, sha) : null;
  let selection = null;
  if (changed) {
    const checkNames = Object.keys(JSON.parse(command('git', ['show', `${sha}:scripts/ops/ci-checks.json`], {cwd: root}).stdout));
    selection = selectChecks(changed, JSON.parse(areasText.stdout), checkNames);
  }
  const docsOnly = !selection && isDocumentationUpdate(base, sha);
  const needsBeta = selection ? selection.checks.some(name => BETA_CHECKS.has(name)) : !docsOnly;
  const sourceModules = needsBeta ? productDependencies(sha) : null;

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
    let options = docsOnly ? ['--docs'] : [];
    if (selection && !selection.full) {
      const listFile = join(temporaryRoot, 'changed-files');
      fs.writeFileSync(listFile, changed.join('\0'));
      options = ['--changed', listFile];
    } else if (selection) {
      console.log('[preflight] full run: changed files outside every area: ' + selection.unmatched.slice(0, 5).join(', ') + (selection.unmatched.length > 5 ? ` (+${selection.unmatched.length - 5})` : ''));
    }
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
  const changedMode = args.length === 2 && args[0] === '--changed';
  if (docsMode || changedMode) checks['docs-index'] = DOCS_INDEX;
  let areaSelection = null;
  if (changedMode) {
    const areas = JSON.parse(fs.readFileSync(new URL('ci-areas.json', import.meta.url)));
    const changed = fs.readFileSync(args[1], 'utf8').split('\0').filter(Boolean);
    areaSelection = selectChecks(changed, areas, Object.keys(checks).filter(name => name !== 'docs-index'));
    if (Array.isArray(areaSelection.tests)) {
      const files = unitTestFiles(resolve(root, 'beta'), areaSelection.tests);
      if (files.length) checks.test = ['beta', 'npm run build:test && npx vitest run ' + files.map(file => `'${file}'`).join(' ')];
      else areaSelection.checks = areaSelection.checks.filter(name => name !== 'test');
      console.log(`[preflight] unit tests by area: ${files.length} files`);
    }
    console.log('[preflight] checks by area: ' + areaSelection.checks.join(', '));
  }
  if (args.length && !docsMode && !changedMode && (args.length !== 2 || args[0] !== '--check' || !checks[args[1]])) {
    console.error('Usage: preflight.sh [--docs | --changed <NUL-separated file list> | --check <name>]'); process.exitCode = 1;
  } else {
    const selected = docsMode ? DOCUMENT_CHECKS : changedMode ? areaSelection.checks : args.length ? [args[1]] : Object.keys(checks);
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
