import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const root = fileURLToPath(new URL('../../', import.meta.url));
const prefix = 'apps/m3e-flash-gateway/';
const tracked = execFileSync('git', ['ls-files', '-z', '--', prefix], { cwd: root, encoding: 'utf8' });
const allowed = /^(?:\.gitignore|README\.md|package(?:-lock)?\.json|src\/[\w-]+\.(?:[mc]?js|html)|test\/[\w-]+\.test\.mjs)$/;
const privateMaterial = [
  /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----/,
  /\b(?:ghp_|github_pat_|xox[baprs]-|sk-(?:proj-|svcacct-))[\w-]{20,}/,
  /\b(?:authorization|token|api[_-]?key|password)\s*[:=]\s*['"][\w./+=-]{28,}['"]/i,
  /\b[\w.-]+\.ts\.net\b/i,
  /(?:^|[\s"'])\/(?:Users|home)\/[\w.-]+\//,
];

const problems = [];
for (const file of tracked.split('\0').filter(Boolean)) {
  const absolute = resolve(root, file);
  const stat = lstatSync(absolute);
  if (!allowed.test(file.slice(prefix.length)) || !stat.isFile() || stat.size > 1024 * 1024) {
    problems.push(file);
    continue;
  }
  const content = readFileSync(absolute, 'utf8');
  if (content.includes('\0') || privateMaterial.some((pattern) => pattern.test(content))) problems.push(file);
}
if (problems.length) {
  console.error('Flash gateway must contain only source, dependency manifests and synthetic tests. Rejected paths:');
  for (const file of problems) console.error(file);
  process.exitCode = 1;
}
