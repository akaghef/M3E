import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const isWin = process.platform === 'win32';

function scratch(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'm3e-safeguards-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  return dir;
}

test('Final and map-loss-guard plist templates are valid XML without hardcoded secrets or stale targets', () => {
  const templates = [
    'scripts/final/com.m3e.final.plist.template',
    'scripts/final/com.m3e.final-backup.plist.template',
    'scripts/ops/map-loss-guard.plist.template',
  ];
  for (const rel of templates) {
    const file = path.join(root, rel);
    const content = fs.readFileSync(file, 'utf8');
    assert.match(content, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
    assert.match(content, /<plist version="1\.0">/);
    assert.doesNotMatch(content, /\/Users\/[a-zA-Z0-9._-]+/, `${rel} must not contain personal paths`);
    assert.doesNotMatch(content, /M3E_NEO4J_PASSWORD</, `${rel} must use password file path, never inline password`);
    assert.doesNotMatch(content, /PJ261015|map_10226A7F0MEKDVNMEXC7HH4GNV/, `${rel} must not hardcode deleted PJ261015 scope`);
    if (process.platform === 'darwin') {
      const lint = spawnSync('plutil', ['-lint', file], {encoding: 'utf8'});
      assert.equal(lint.status, 0, `${rel}: ${lint.stdout}${lint.stderr}`);
    }
  }
  const finalPlist = fs.readFileSync(path.join(root, 'scripts/final/com.m3e.final.plist.template'), 'utf8');
  assert.match(finalPlist, /<string>38482<\/string>/);
  assert.match(finalPlist, /@RELEASE_DIR@\/scripts\/final\/launch\.sh/);
  assert.match(finalPlist, /<key>M3E_NEO4J_PASSWORD_FILE<\/key>/);
});

test('nightly-dev-beta.yml schedules daily verification on dev-beta with pinned Neo4j image', () => {
  const wf = fs.readFileSync(path.join(root, '.github/workflows/nightly-dev-beta.yml'), 'utf8');
  const neo4jVersion = fs.readFileSync(path.join(root, 'scripts/neo4j/versions.env'), 'utf8').match(/^NEO4J_VERSION=(\S+)$/m)?.[1];
  assert.ok(neo4jVersion);
  assert.match(wf, /schedule:/);
  assert.match(wf, /cron:\s*["']0 19 \* \* \*["']/);
  assert.match(wf, /workflow_dispatch:/);
  assert.match(wf, /ref:\s*\$\{\{\s*inputs\.ref \|\| 'dev-beta'\s*\}\}/);
  assert.ok(wf.includes(`image: neo4j:${neo4jVersion}-community`));
  assert.match(wf, /M3E_TEST_NEO4J_BOLT:\s*bolt:\/\/127\.0\.0\.1:7688/);
});

test('neo4j/install.sh supports --channel final|beta and --port while keeping default main,test', {skip: isWin}, () => {
  const script = path.join(root, 'scripts/neo4j/install.sh');
  const run = (...args) => spawnSync('/bin/bash', [script, ...args], {encoding: 'utf8', env: {...process.env, M3E_HOME: '/tmp/m3e-plan-home'}});

  const def = run('--print-plan');
  assert.equal(def.status, 0, def.stderr);
  assert.match(def.stdout, /instance=main bolt=127\.0\.0\.1:7687 http=7474 label=com\.m3e\.neo4j password_file=\/tmp\/m3e-plan-home\/secrets\/neo4j-password/);
  assert.match(def.stdout, /instance=test bolt=127\.0\.0\.1:7688 http=off label=com\.m3e\.neo4j-test password_file=$/m);
  assert.doesNotMatch(def.stdout, /instance=beta/);

  const beta = run('--channel', 'beta', '--print-plan');
  assert.equal(beta.status, 0, beta.stderr);
  assert.match(beta.stdout, /^instance=beta bolt=127\.0\.0\.1:7689 http=7475 label=com\.m3e\.neo4j-beta password_file=\/tmp\/m3e-plan-home\/secrets\/neo4j-beta-password\n$/);

  const betaCustom = run('--channel', 'beta', '--port', '7691', '--beta-http-port', 'off', '--print-plan');
  assert.equal(betaCustom.status, 0, betaCustom.stderr);
  assert.match(betaCustom.stdout, /instance=beta bolt=127\.0\.0\.1:7691 http=off/);

  const fin = run('--channel', 'final', '--port', '7697', '--print-plan');
  assert.equal(fin.status, 0, fin.stderr);
  assert.match(fin.stdout, /^instance=main bolt=127\.0\.0\.1:7697 http=7474 label=com\.m3e\.neo4j /);

  assert.equal(run('--channel', 'unknown', '--print-plan').status, 2);
  assert.equal(run('--channel', 'beta', '--instances', 'main', '--print-plan').status, 2);
  assert.equal(run('--instances', 'main,beta', '--port', '7690', '--print-plan').status, 2);
});

test('backup-local-neo4j.sh exports stores, outbox, conflicts, markers, sync metadata and prunes safely', {skip: isWin}, t => {
  const dir = scratch(t);
  const home = path.join(dir, 'm3e home');
  const backupDir = path.join(home, 'backups/local-neo4j');
  const pwFile = path.join(home, 'secrets/neo4j-password');
  fs.mkdirSync(path.join(home, 'secrets'), {recursive: true});
  fs.writeFileSync(pwFile, 'test-secret\n', {mode: 0o600});
  fs.mkdirSync(path.join(home, 'workspaces/ws_1/sync'), {recursive: true});
  fs.writeFileSync(path.join(home, 'workspaces/ws_1/sync/remote.json'), JSON.stringify({origin: 'https://hub.example', confirmedSeq: 12}));

  // Pre-seed old timestamped backups and an unrelated folder that pruning must never touch.
  fs.mkdirSync(path.join(backupDir, '20261201T000000Z'), {recursive: true});
  fs.mkdirSync(path.join(backupDir, '20261202T000000Z'), {recursive: true});
  fs.mkdirSync(path.join(backupDir, 'manual-keep-folder'), {recursive: true});
  fs.writeFileSync(path.join(backupDir, 'manual-keep-folder/note.txt'), 'keep me');

  // Fixture Neo4j driver verifying read-only session mode and serving deterministic rows.
  const driverFile = path.join(dir, 'fake-neo4j-driver.cjs');
  fs.writeFileSync(driverFile, `
    const row = (map) => ({ get: (k) => map[k] });
    module.exports = {
      isInt: () => false,
      auth: { basic: (u, p) => ({ u, p }) },
      session: { READ: 'READ', WRITE: 'WRITE' },
      driver: (bolt, auth) => ({
        session: (opts) => {
          if (opts.defaultAccessMode !== 'READ') throw new Error('backup must use READ access mode');
          return {
            run: async (cypher, params = {}) => {
              if (cypher === 'RETURN 1') return { records: [row({ 1: 1 })] };
              if (cypher.includes('RETURN DISTINCT r.store')) return { records: [row({ store: 'ws_1:working' }), row({ store: 'ws_1:confirmed' })] };
              if (cypher.includes('MATCH (r:Rec {store: $store})')) {
                return { records: [row({ p: { store: params.store, kind: 'node', rk: 'n1', id: 'n1', f_text: 'unpushed' } })] };
              }
              if (cypher.includes('MATCH (o:Outbox)')) {
                return { records: [row({ p: { store: 'ws_1:outbox', seq: 1, commandId: 'cmd_1' } })] };
              }
              if (cypher.includes('MATCH (c:Conflict)')) {
                return { records: [row({ p: { store: 'ws_1:conflicts', seq: 1, commandId: 'cmd_bad' } })] };
              }
              if (cypher.includes('MATCH (m:RecordStoreMarker)')) {
                return { records: [row({ p: { name: 'ws_1:working', appliedSeq: 13 } })] };
              }
              throw new Error('unexpected query: ' + cypher);
            },
            close: async () => {},
          };
        },
        close: async () => {},
      }),
    };
  `);

  const script = path.join(root, 'scripts/final/backup-local-neo4j.sh');
  const env = {...process.env, M3E_NEO4J_DRIVER_PATH: driverFile};

  // Invalid --keep is rejected before touching anything.
  const badKeep = spawnSync('/bin/bash', [script, '--home', home, '--keep', '0'], {encoding: 'utf8', env});
  assert.equal(badKeep.status, 2);

  // Dry-run does not create or delete directories.
  const dry = spawnSync('/bin/bash', [script, '--home', home, '--keep', '2', '--dry-run'], {encoding: 'utf8', env});
  assert.equal(dry.status, 0, dry.stderr);
  const dryOut = JSON.parse(dry.stdout);
  assert.equal(dryOut.dryRun, true);
  assert.deepEqual(dryOut.stores, ['ws_1:confirmed', 'ws_1:working']);
  assert.equal(dryOut.outboxCount, 1);
  assert.equal(fs.existsSync(path.join(backupDir, '20261201T000000Z')), true);

  // Real backup writes atomically and prunes down to keep=2 while keeping manual-keep-folder.
  const run = spawnSync('/bin/bash', [script, '--home', home, '--keep', '2'], {encoding: 'utf8', env});
  assert.equal(run.status, 0, run.stderr);
  const out = JSON.parse(run.stdout);
  assert.equal(out.ok, true);
  assert.equal(out.outboxCount, 1);
  assert.equal(out.conflictCount, 1);
  assert.equal(out.retained, 2);
  assert.deepEqual(out.pruned, ['20261201T000000Z']);
  assert.equal(fs.existsSync(path.join(backupDir, '20261201T000000Z')), false);
  assert.equal(fs.existsSync(path.join(backupDir, '20261202T000000Z')), true);
  assert.equal(fs.readFileSync(path.join(backupDir, 'manual-keep-folder/note.txt'), 'utf8'), 'keep me');

  const manifest = JSON.parse(fs.readFileSync(path.join(out.backupPath, 'manifest.json'), 'utf8'));
  assert.equal(manifest.outboxCount, 1);
  assert.equal(manifest.conflictCount, 1);
  assert.equal(manifest.stores['ws_1:working'].records, 1);
  assert.match(fs.readFileSync(path.join(out.backupPath, 'outbox.jsonl'), 'utf8'), /cmd_1/);
  assert.match(fs.readFileSync(path.join(out.backupPath, 'sync-metadata/ws_1.remote.json'), 'utf8'), /confirmedSeq/);
});
