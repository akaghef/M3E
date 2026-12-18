const fs = require("node:fs");
const path = require("node:path");

/** A directory shaped like an agmsg install. Only api.sh answers; the others log and fail. */
function writeFakeAgmsg({ root, messagesPath, callLog, forbiddenLog }) {
  const scripts = path.join(root, "scripts");
  const bin = path.join(root, "bin");
  fs.mkdirSync(scripts, { recursive: true });
  fs.mkdirSync(bin, { recursive: true });
  const fail = `#!/bin/bash\nprintf '%s\\n' "$0 $*" >> ${JSON.stringify(forbiddenLog)}\nexit 1\n`;
  for (const name of ["inbox.sh", "watch.sh", "check-inbox.sh"]) fs.writeFileSync(path.join(scripts, name), fail);
  fs.writeFileSync(path.join(bin, "sqlite3"), fail);
  fs.writeFileSync(path.join(scripts, "api.mjs"), `
import fs from "node:fs";
const argv = process.argv.slice(2);
fs.appendFileSync(${JSON.stringify(callLog)}, JSON.stringify(argv) + "\\n");
if (argv[0] !== "get" || argv[1] !== "teams" || argv[3] !== "messages") process.exit(0);
const team = argv[2];
let limit = 30, before = null;
for (let i = 4; i < argv.length; i += 1) {
  if (argv[i] === "--limit") limit = Number(argv[++i]);
  else if (argv[i] === "--before-id") before = argv[++i];
  else process.exit(2);
}
const lines = fs.readFileSync(${JSON.stringify(messagesPath)}, "utf8").split("\\n").filter(Boolean);
const rows = lines.map((line, ord) => ({ ...JSON.parse(line), ord })).filter((row) => row.team === team);
const anchor = before == null ? null : rows.find((row) => String(row.id) === before);
const pool = anchor ? rows.filter((row) => row.ord < anchor.ord) : before == null ? rows : [];
pool.sort((a, b) => b.ord - a.ord);
for (const row of pool.slice(0, limit).sort((a, b) => a.ord - b.ord)) {
  const { ord, ...message } = row;
  process.stdout.write(JSON.stringify(message) + "\\n");
}
`);
  fs.writeFileSync(path.join(scripts, "api.sh"), `#!/bin/bash\nexec node ${JSON.stringify(path.join(scripts, "api.mjs"))} "$@"\n`);
  return { bin };
}

module.exports = { writeFakeAgmsg };
