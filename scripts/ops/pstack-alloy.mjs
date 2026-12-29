import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const tools = join(homedir(), '.local', 'share', 'm3e', 'tools');
const revision = '21a2ea88a5d73022a8f8079f6a710399e343113b';
const pstack = join(tools, 'pstack-' + revision);
const jar = join(tools, 'alloy-6.2.0.jar');
const jarSha = '6b8c1cb5bc93bedfc7c61435c4e1ab6e688a242dc702a394628d9a9801edb78d';

function verify(file, sha) {
  if (createHash('sha256').update(readFileSync(file)).digest('hex') !== sha) {
    throw new Error('Checksum mismatch: ' + file);
  }
}

function install(url, sha, target, subdir) {
  mkdirSync(tools, { recursive: true });
  const temp = mkdtempSync(join(tools, 'install-'));
  try {
    const file = join(temp, 'download');
    execFileSync('curl', ['-fsSL', '--retry', '2', '-o', file, url], { stdio: 'inherit' });
    verify(file, sha);
    if (subdir) execFileSync('tar', ['-xzf', file, '-C', temp, subdir]);
    renameSync(subdir ? join(temp, subdir) : file, target);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

export function alloyJar() {
  if (!existsSync(jar)) {
    install('https://github.com/AlloyTools/org.alloytools.alloy/releases/download/v6.2.0/org.alloytools.alloy.dist.jar',
      jarSha, jar);
  }
  verify(jar, jarSha);
  return jar;
}

function readSkill(name) {
  if (!/^[a-z0-9-]+$/.test(name)) throw new Error('Invalid pstack skill name');
  if (!existsSync(pstack)) {
    install('https://codeload.github.com/cursor/plugins/tar.gz/' + revision,
      'ed31fb02e1d26d9690b90c98df7d25209b37f8704a468d42cce828925753e69f',
      pstack, 'plugins-' + revision + '/pstack');
  }
  const path = join(pstack, 'skills', name, 'SKILL.md');
  return { path, body: readFileSync(path, 'utf8') };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [, , cmd, name] = process.argv;
  if (cmd === 'skill') {
    const skill = readSkill(name ?? 'poteto-mode');
    console.log(skill.path + '\n' + skill.body);
  } else if (cmd === 'setup' || cmd === 'check') {
    for (const skill of ['poteto-mode', 'create-formal-verification-skill', 'interrogate']) {
      console.log(readSkill(skill).path);
    }
    execFileSync('java', ['-jar', alloyJar(), 'version'], { stdio: 'inherit' });
    if (cmd === 'check') {
      const cwd = fileURLToPath(new URL('../../beta/', import.meta.url));
      execFileSync(process.execPath, ['node_modules/vitest/vitest.mjs', 'run', 'tests/unit/tree_edits_alloy.test.ts', '--reporter=verbose'], {
        cwd, stdio: 'inherit',
        env: { M3E_ALLOY_TRACE: '1', M3E_TEST_NEO4J_BOLT: 'bolt://127.0.0.1:7688', ...process.env },
      });
    }
  } else {
    throw new Error('Usage: node scripts/ops/pstack-alloy.mjs setup | skill [name] | check');
  }
}
