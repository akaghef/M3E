#!/usr/bin/env bash
# Non-destructive scheduled backup of local Neo4j stores (including unpushed working stores,
# Outbox pending Commands, Conflict nodes, markers, and local sync metadata) for M3E Final.
#
# Runs read-only Bolt queries without stopping Neo4j, writes timestamped snapshots atomically
# under $M3E_HOME/backups/local-neo4j/<YYYYMMDDTHHMMSSZ>/, and safely prunes only older
# timestamped directories beyond --keep N after the new backup succeeds.
set -euo pipefail
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:${PATH:-}"

usage() {
  cat <<'EOF'
Usage: scripts/final/backup-local-neo4j.sh [options]

Options:
  --home DIR            M3E home (default: $M3E_HOME or ~/Library/Application Support/M3E)
  --backup-dir DIR      Backup root (default: $M3E_HOME/backups/local-neo4j)
  --bolt URI            Neo4j Bolt URI (default: $M3E_NEO4J_BOLT or bolt://127.0.0.1:7687)
  --user USER           Neo4j user; pass "" for no-auth (default: $M3E_NEO4J_USER or neo4j)
  --password-file FILE  Neo4j password file (default: $M3E_NEO4J_PASSWORD_FILE or $M3E_HOME/secrets/neo4j-password)
  --database DB         Neo4j database name (optional; default: $M3E_NEO4J_DATABASE)
  --store NAME          Export only named store(s); may be repeated (default: all non-base stores)
  --release-dir DIR     Installed Final release dir containing final/node_modules/neo4j-driver
  --keep N              Number of timestamped backups to retain (default: $M3E_LOCAL_BACKUP_KEEP or 48)
  --dry-run             Inspect stores and pruning plan without writing or deleting files
  -h, --help            Show this help
EOF
}

ROOT_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
if [[ -z "${M3E_HOME:-}" ]]; then
  if [[ "$(uname -s)" == "Darwin" ]]; then
    HOME_DIR="$HOME/Library/Application Support/M3E"
  else
    HOME_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/M3E"
  fi
else
  HOME_DIR="$M3E_HOME"
fi

BACKUP_DIR="${M3E_LOCAL_BACKUP_DIR:-}"
BOLT="${M3E_NEO4J_BOLT:-bolt://127.0.0.1:7687}"
NEO4J_USER="${M3E_NEO4J_USER-neo4j}"
PASSWORD_FILE="${M3E_NEO4J_PASSWORD_FILE:-}"
DATABASE="${M3E_NEO4J_DATABASE:-}"
RELEASE_DIR="${M3E_RELEASE_DIR:-}"
KEEP="${M3E_LOCAL_BACKUP_KEEP:-48}"
DRY_RUN=0
STORES=()

while [[ $# -gt 0 ]]; do
  case "$1" in
    --home) HOME_DIR="$2"; shift 2 ;;
    --backup-dir) BACKUP_DIR="$2"; shift 2 ;;
    --bolt) BOLT="$2"; shift 2 ;;
    --user) NEO4J_USER="$2"; shift 2 ;;
    --password-file) PASSWORD_FILE="$2"; shift 2 ;;
    --database) DATABASE="$2"; shift 2 ;;
    --store) STORES+=("$2"); shift 2 ;;
    --release-dir) RELEASE_DIR="$2"; shift 2 ;;
    --keep) KEEP="$2"; shift 2 ;;
    --dry-run) DRY_RUN=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) echo "[local-neo4j-backup] unknown argument: $1" >&2; usage >&2; exit 2 ;;
  esac
done

if [[ ! "$KEEP" =~ ^[1-9][0-9]*$ ]]; then
  echo "[local-neo4j-backup] --keep must be a positive integer (got: $KEEP)" >&2
  exit 2
fi

if [[ -z "$BACKUP_DIR" ]]; then
  BACKUP_DIR="$HOME_DIR/backups/local-neo4j"
fi

if [[ -n "$NEO4J_USER" && -z "$PASSWORD_FILE" && -z "${M3E_NEO4J_PASSWORD:-}" ]]; then
  if [[ -f "$HOME_DIR/secrets/neo4j-password" ]]; then
    PASSWORD_FILE="$HOME_DIR/secrets/neo4j-password"
  fi
fi

if [[ -n "$PASSWORD_FILE" && ! -f "$PASSWORD_FILE" ]]; then
  echo "[local-neo4j-backup] password file not found: $PASSWORD_FILE" >&2
  exit 2
fi

NODE_CMD="$(command -v node || true)"
if [[ -z "$NODE_CMD" ]]; then
  echo "[local-neo4j-backup] node not found on PATH" >&2
  exit 1
fi

find_app_dir() {
  if [[ -n "${M3E_NEO4J_DRIVER_PATH:-}" ]]; then
    return 0
  fi
  local candidate
  if [[ -n "$RELEASE_DIR" && -d "$RELEASE_DIR/final/node_modules/neo4j-driver" ]]; then
    echo "$RELEASE_DIR/final"
    return 0
  fi
  if [[ -d "$ROOT_DIR/final/node_modules/neo4j-driver" ]]; then
    echo "$ROOT_DIR/final"
    return 0
  fi
  if [[ -d "$ROOT_DIR/beta/node_modules/neo4j-driver" ]]; then
    echo "$ROOT_DIR/beta"
    return 0
  fi
  if [[ -d "$HOME_DIR/releases" ]]; then
    local latest=""
    while IFS= read -r candidate; do
      if [[ -d "$candidate/final/node_modules/neo4j-driver" ]]; then
        latest="$candidate/final"
      fi
    done < <(find "$HOME_DIR/releases" -mindepth 1 -maxdepth 1 -type d | sort)
    if [[ -n "$latest" ]]; then
      echo "$latest"
      return 0
    fi
  fi
  return 1
}

APP_DIR=""
DRIVER_PATH="${M3E_NEO4J_DRIVER_PATH:-}"
if [[ -z "$DRIVER_PATH" ]]; then
  if ! APP_DIR="$(find_app_dir)"; then
    echo "[local-neo4j-backup] neo4j-driver not found; pass --release-dir DIR pointing to an installed Final release" >&2
    exit 1
  fi
  DRIVER_PATH="$APP_DIR/node_modules/neo4j-driver"
fi

STORES_CSV=""
if [[ "${#STORES[@]}" -gt 0 ]]; then
  STORES_CSV="$(IFS=,; printf '%s' "${STORES[*]}")"
fi

M3E_BACKUP_HOME="$HOME_DIR" \
M3E_BACKUP_ROOT="$BACKUP_DIR" \
M3E_BACKUP_BOLT="$BOLT" \
M3E_BACKUP_USER="$NEO4J_USER" \
M3E_BACKUP_PASSWORD_FILE="$PASSWORD_FILE" \
M3E_BACKUP_DATABASE="$DATABASE" \
M3E_BACKUP_STORES="$STORES_CSV" \
M3E_BACKUP_APP_DIR="$APP_DIR" \
M3E_BACKUP_DRIVER_PATH="$DRIVER_PATH" \
M3E_BACKUP_KEEP="$KEEP" \
M3E_BACKUP_DRY_RUN="$DRY_RUN" \
"$NODE_CMD" -e '
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const neo4j = require(process.env.M3E_BACKUP_DRIVER_PATH);

const homeDir = process.env.M3E_BACKUP_HOME;
const backupRoot = process.env.M3E_BACKUP_ROOT;
const bolt = process.env.M3E_BACKUP_BOLT;
const user = process.env.M3E_BACKUP_USER || "";
const passwordFile = process.env.M3E_BACKUP_PASSWORD_FILE || "";
const database = process.env.M3E_BACKUP_DATABASE || undefined;
const requestedStores = (process.env.M3E_BACKUP_STORES || "").split(",").map(s => s.trim()).filter(Boolean);
const appDir = process.env.M3E_BACKUP_APP_DIR || "";
const keep = Number(process.env.M3E_BACKUP_KEEP);
const dryRun = process.env.M3E_BACKUP_DRY_RUN === "1";

const TIMESTAMP_DIR = /^\d{8}T\d{6}Z(?:-\d+)?$/;

function toPlain(value) {
  if (neo4j.isInt && neo4j.isInt(value)) return value.toNumber();
  if (Array.isArray(value)) return value.map(toPlain);
  if (value instanceof Uint8Array) return { __bytesBase64: Buffer.from(value).toString("base64") };
  if (value && typeof value === "object") {
    const out = {};
    for (const key of Object.keys(value).sort()) out[key] = toPlain(value[key]);
    return out;
  }
  return value;
}

function safeFileBase(store) {
  return store.replace(/[^A-Za-z0-9._-]/g, (ch) => "_" + ch.charCodeAt(0).toString(16).padStart(2, "0") + "_");
}

function sha256(text) {
  return crypto.createHash("sha256").update(text, "utf8").digest("hex");
}

function tryLoadDecoders(dir) {
  if (!dir) return null;
  const encPath = path.join(dir, "dist/node/neo4j_store/encoding.js");
  const jsonlPath = path.join(dir, "dist/shared/record_model/jsonl.js");
  if (!fs.existsSync(encPath) || !fs.existsSync(jsonlPath)) return null;
  try {
    const enc = require(encPath);
    const jsonl = require(jsonlPath);
    if (typeof enc.decodeRecord === "function" && typeof jsonl.serializeSnapshot === "function" && typeof jsonl.sortRecords === "function") {
      return { decodeRecord: enc.decodeRecord, serializeSnapshot: jsonl.serializeSnapshot, sortRecords: jsonl.sortRecords };
    }
  } catch {
    return null;
  }
  return null;
}

function listExistingBackups(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true })
    .filter(e => e.isDirectory() && TIMESTAMP_DIR.test(e.name))
    .map(e => e.name)
    .sort()
    .reverse();
}

function writePrivateFile(stagingDir, relPath, content, filesManifest) {
  const full = path.join(stagingDir, relPath);
  fs.mkdirSync(path.dirname(full), { recursive: true, mode: 0o700 });
  fs.writeFileSync(full, content, { encoding: "utf8", mode: 0o600, flag: "wx" });
  filesManifest[relPath] = { bytes: Buffer.byteLength(content, "utf8"), sha256: sha256(content) };
}

function fsyncDir(dir) {
  let fd;
  try {
    fd = fs.openSync(dir, "r");
    fs.fsyncSync(fd);
  } catch {
    // Some filesystems do not support directory fsync.
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

async function main() {
  const password = user ? (passwordFile ? fs.readFileSync(passwordFile, "utf8").replace(/\r?\n$/, "") : (process.env.M3E_NEO4J_PASSWORD || "")) : "";
  const auth = user ? neo4j.auth.basic(user, password) : undefined;
  const driver = neo4j.driver(bolt, auth, {
    disableLosslessIntegers: false,
    connectionTimeout: 5000,
    connectionAcquisitionTimeout: 10000,
  });

  const session = driver.session({ database, defaultAccessMode: neo4j.session.READ });
  let stagingDir = null;
  try {
    await session.run("RETURN 1");

    let stores;
    if (requestedStores.length > 0) {
      stores = [...new Set(requestedStores)].sort();
    } else {
      const storeRes = await session.run(
        "MATCH (r:Rec) WHERE r.store IS NOT NULL AND NOT r.store CONTAINS $baseSep RETURN DISTINCT r.store AS store ORDER BY store",
        { baseSep: "#base:" },
      );
      stores = storeRes.records.map(r => String(r.get("store"))).sort();
    }

    const outboxRes = await session.run(
      "MATCH (o:Outbox) RETURN properties(o) AS p ORDER BY o.store, o.seq",
    );
    const outboxEntries = outboxRes.records.map(r => toPlain(r.get("p")));

    const conflictRes = await session.run(
      "MATCH (c:Conflict) RETURN properties(c) AS p ORDER BY c.store, c.seq",
    );
    const conflictEntries = conflictRes.records.map(r => toPlain(r.get("p")));

    const markerRes = await session.run(
      "MATCH (m:RecordStoreMarker) RETURN properties(m) AS p ORDER BY m.name",
    );
    const markers = markerRes.records.map(r => toPlain(r.get("p")));

    if (dryRun) {
      const existing = listExistingBackups(backupRoot);
      const wouldPrune = existing.slice(Math.max(0, keep - 1));
      console.log(JSON.stringify({
        ok: true,
        dryRun: true,
        bolt,
        backupRoot,
        keep,
        stores,
        outboxCount: outboxEntries.length,
        conflictCount: conflictEntries.length,
        markerCount: markers.length,
        existingGenerations: existing.length,
        wouldPrune,
      }, null, 2));
      return;
    }

    fs.mkdirSync(backupRoot, { recursive: true, mode: 0o700 });
    const now = new Date();
    const baseStamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
    let stamp = baseStamp;
    let suffix = 1;
    while (fs.existsSync(path.join(backupRoot, stamp))) {
      stamp = `${baseStamp}-${suffix++}`;
    }

    stagingDir = path.join(backupRoot, `.staging-${stamp}-${process.pid}`);
    fs.mkdirSync(stagingDir, { mode: 0o700 });

    const decoders = tryLoadDecoders(appDir);
    const filesManifest = {};
    const storeSummary = {};

    for (const store of stores) {
      const res = await session.run(
        "MATCH (r:Rec {store: $store}) RETURN properties(r) AS p ORDER BY r.rk",
        { store },
      );
      const rawProps = res.records.map(r => r.get("p"));
      const plainRows = rawProps.map(p => JSON.stringify(toPlain(p)));
      const fileBase = safeFileBase(store);
      const rawRel = `stores/${fileBase}.records.jsonl`;
      writePrivateFile(stagingDir, rawRel, plainRows.length ? plainRows.join("\n") + "\n" : "", filesManifest);

      let snapshotRel = null;
      if (decoders && rawProps.length > 0) {
        try {
          const decoded = decoders.sortRecords(rawProps.map(p => decoders.decodeRecord(p)));
          const snapshotText = decoders.serializeSnapshot(decoded);
          snapshotRel = `stores/${fileBase}.snapshot.jsonl`;
          writePrivateFile(stagingDir, snapshotRel, snapshotText, filesManifest);
        } catch (err) {
          console.error(`[local-neo4j-backup] warn: portable snapshot skipped for ${store} (${err.message}); raw records preserved`);
        }
      }
      storeSummary[store] = { records: rawProps.length, rawFile: rawRel, snapshotFile: snapshotRel };
    }

    writePrivateFile(
      stagingDir,
      "outbox.jsonl",
      outboxEntries.length ? outboxEntries.map(e => JSON.stringify(e)).join("\n") + "\n" : "",
      filesManifest,
    );
    writePrivateFile(
      stagingDir,
      "conflicts.jsonl",
      conflictEntries.length ? conflictEntries.map(e => JSON.stringify(e)).join("\n") + "\n" : "",
      filesManifest,
    );
    writePrivateFile(stagingDir, "markers.json", JSON.stringify(markers, null, 2) + "\n", filesManifest);

    // Copy local sync metadata files (read-only) when present under $M3E_HOME/workspaces/*/sync/remote.json.
    const workspacesRoot = path.join(homeDir, "workspaces");
    const syncMetadata = [];
    if (fs.existsSync(workspacesRoot)) {
      for (const entry of fs.readdirSync(workspacesRoot, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
        if (!entry.isDirectory()) continue;
        const remoteJson = path.join(workspacesRoot, entry.name, "sync", "remote.json");
        if (fs.existsSync(remoteJson)) {
          const text = fs.readFileSync(remoteJson, "utf8");
          const rel = `sync-metadata/${safeFileBase(entry.name)}.remote.json`;
          writePrivateFile(stagingDir, rel, text, filesManifest);
          syncMetadata.push({ workspace: entry.name, file: rel });
        }
      }
    }

    const manifest = {
      schemaVersion: 1,
      createdAt: now.toISOString(),
      stamp,
      bolt,
      database: database || "default",
      stores: storeSummary,
      outboxCount: outboxEntries.length,
      conflictCount: conflictEntries.length,
      markerCount: markers.length,
      syncMetadata,
      files: filesManifest,
    };
    fs.writeFileSync(path.join(stagingDir, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n", {
      encoding: "utf8",
      mode: 0o600,
      flag: "wx",
    });
    fsyncDir(stagingDir);

    const finalDir = path.join(backupRoot, stamp);
    fs.renameSync(stagingDir, finalDir);
    stagingDir = null;
    fsyncDir(backupRoot);

    const generations = listExistingBackups(backupRoot);
    const pruned = [];
    for (const old of generations.slice(keep)) {
      fs.rmSync(path.join(backupRoot, old), { recursive: true, force: true });
      pruned.push(old);
    }

    console.log(JSON.stringify({
      ok: true,
      backupPath: finalDir,
      stores: Object.fromEntries(Object.entries(storeSummary).map(([k, v]) => [k, v.records])),
      outboxCount: outboxEntries.length,
      conflictCount: conflictEntries.length,
      retained: Math.min(generations.length, keep),
      pruned,
    }));
  } finally {
    if (stagingDir && fs.existsSync(stagingDir)) {
      fs.rmSync(stagingDir, { recursive: true, force: true });
    }
    await session.close().catch(() => undefined);
    await driver.close().catch(() => undefined);
  }
}

main().catch((err) => {
  console.error(`[local-neo4j-backup] failed: ${err && err.message ? err.message : String(err)}`);
  process.exit(1);
});
'
