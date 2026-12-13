#!/bin/bash
# Move one Final workspace from SQLite (data schema v1) to a store in the device's Neo4j (v2).
#
# Run from an installed v2 release directory (M3E_HOME/releases/<tag>-<commit>), with Final stopped:
#   scripts/final/migrate-workspace-to-neo4j.sh --workspace <id> [--data-dir DIR] [--db-file data.sqlite]
#                                                [--store NAME] [--apply]
#
# Without --apply it is a trial: it exports, creates the store under a trial name, judges it and
# drops it again; nothing the launcher reads changes. With --apply the store keeps its real name
# and, only when every check found no problem, m3e.conf gets M3E_RECORD_STORE=<store>.
#
# The switch lives in m3e.conf (per device, not synced), never as neo4j-store.json in the data
# directory: workspaces/ may be shared between devices (Syncthing), and another device that read
# neo4j-store.json would try to open a store its own Neo4j does not have.
#
# The SQLite file is never written. The export is taken from a verified backup copy. To go back,
# remove the M3E_RECORD_STORE line from m3e.conf: the workspace opens from the unchanged SQLite file
# again (anything written to the Neo4j store after the switch is then not visible).
set -euo pipefail
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:${PATH:-}"
# A real move of live data: the test-only guard that refuses the live M3E directory does not apply.
unset M3E_FORBID_LIVE_DATA

ROOT_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
FINAL_DIR="$ROOT_DIR/final"
if [[ -z "${M3E_HOME:-}" ]]; then
  if [[ "$(uname -s)" == "Darwin" ]]; then M3E_HOME="$HOME/Library/Application Support/M3E"
  else M3E_HOME="${XDG_DATA_HOME:-$HOME/.local/share}/M3E"; fi
fi
export M3E_HOME
CONFIG_FILE="$M3E_HOME/m3e.conf"

WORKSPACE="" DATA_DIR="" DB_FILE="data.sqlite" STORE="" APPLY=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --workspace) WORKSPACE="$2"; shift 2 ;;
    --data-dir) DATA_DIR="$2"; shift 2 ;;
    --db-file) DB_FILE="$2"; shift 2 ;;
    --store) STORE="$2"; shift 2 ;;
    --apply) APPLY=1; shift ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
done
[[ -n "$WORKSPACE" ]] || { echo "--workspace is required" >&2; exit 2; }
[[ "$WORKSPACE" =~ ^[A-Za-z0-9_-]+$ ]] || { echo "invalid workspace id" >&2; exit 2; }
DATA_DIR="${DATA_DIR:-$M3E_HOME/workspaces/$WORKSPACE}"
STORE="${STORE:-$WORKSPACE}"
[[ "$STORE" =~ ^[A-Za-z0-9_-]+$ ]] || { echo "invalid store name" >&2; exit 2; }
DB="$DATA_DIR/$DB_FILE"
[[ -f "$DB" ]] || { echo "no SQLite file at $DB" >&2; exit 2; }
for f in "$FINAL_DIR/dist/node/snapshot_cli.js" "$FINAL_DIR/dist/node/record_store_cli.js"; do
  [[ -f "$f" ]] || { echo "run from a built v2 release directory: $f is missing" >&2; exit 2; }
done
for f in "$ROOT_DIR/scripts/migration/judge_snapshot.py" "$ROOT_DIR/scripts/migration/judge_restore.py"; do
  [[ -f "$f" ]] || { echo "the independent judge $f is missing; reinstall the release" >&2; exit 2; }
done
if grep -q '^M3E_RECORD_STORE=' "$CONFIG_FILE" 2>/dev/null; then
  echo "m3e.conf already names a store ($(grep '^M3E_RECORD_STORE=' "$CONFIG_FILE")). Nothing was changed." >&2; exit 2
fi
if [[ -f "$DATA_DIR/neo4j-store.json" || -f "$DATA_DIR/sync/remote.json" ]]; then
  echo "$DATA_DIR already opens from Neo4j (neo4j-store.json or local mode). Nothing was changed." >&2; exit 2
fi
PORT="$(grep '^M3E_PORT=' "$CONFIG_FILE" 2>/dev/null | tail -1 | cut -d= -f2)"; PORT="${PORT:-38482}"
if lsof -ti "tcp:$PORT" -sTCP:LISTEN >/dev/null 2>&1; then
  echo "Final is running on port $PORT. Stop it first so the SQLite file does not change during the move." >&2; exit 2
fi

export M3E_NEO4J_BOLT="${M3E_NEO4J_BOLT:-bolt://127.0.0.1:7687}"
# An explicitly empty M3E_NEO4J_USER means a Neo4j without authentication.
export M3E_NEO4J_USER="${M3E_NEO4J_USER-neo4j}"
if [[ -n "$M3E_NEO4J_USER" && -z "${M3E_NEO4J_PASSWORD_FILE:-}" && -z "${M3E_NEO4J_PASSWORD:-}" ]]; then
  export M3E_NEO4J_PASSWORD_FILE="$M3E_HOME/secrets/neo4j-password"
  [[ -f "$M3E_NEO4J_PASSWORD_FILE" ]] || { echo "Neo4j is not installed (no password file). Run scripts/neo4j/install.sh --instances main." >&2; exit 2; }
fi

STAMP="$(date +%Y%m%dT%H%M%S)"
WORK="$M3E_HOME/backups/neo4j-migration-$WORKSPACE-$STAMP"
mkdir -p "$WORK"; chmod 700 "$WORK"
echo "[migrate] workspace=$WORKSPACE data=$DB store=$STORE work=$WORK apply=$APPLY"

# 1. A consistent backup copy of the SQLite file (online backup API), checked before use.
node -e '
const Database=require(process.argv[1]);
const src=new Database(process.argv[2],{readonly:true,fileMustExist:true});
src.backup(process.argv[3]).then(()=>{src.close();
  const copy=new Database(process.argv[3],{readonly:true});
  const r=copy.pragma("integrity_check",{simple:true});copy.close();
  if(r!=="ok"){console.error("integrity_check: "+r);process.exit(1);}
}).catch(e=>{console.error(e.message);process.exit(1);});
' "$FINAL_DIR/node_modules/better-sqlite3" "$DB" "$WORK/data.sqlite"
echo "[migrate] backup verified: $WORK/data.sqlite"

# 2. Export from the backup copy; the converter checks the invariants itself.
( cd "$FINAL_DIR" && node dist/node/snapshot_cli.js --db "$WORK/data.sqlite" --workspace "$WORKSPACE" --out "$WORK/export.jsonl" )
# 3. Independent judges, sharing no code with the converter: SQLite vs export, and restored rows vs SQLite.
python3 "$ROOT_DIR/scripts/migration/judge_snapshot.py" --db "$WORK/data.sqlite" --snapshot "$WORK/export.jsonl" --workspace "$WORKSPACE"
( cd "$FINAL_DIR" && node dist/node/snapshot_cli.js --restore "$WORK/export.jsonl" --out-json "$WORK/restored.json" )
python3 "$ROOT_DIR/scripts/migration/judge_restore.py" --db "$WORK/data.sqlite" --snapshot "$WORK/export.jsonl" --restored "$WORK/restored.json" --workspace "$WORKSPACE"

# 4. The store in Neo4j, then its own inspection (invariants of what Neo4j now holds).
TARGET="$STORE"; [[ "$APPLY" == 1 ]] || TARGET="$STORE-trial-$STAMP"
( cd "$FINAL_DIR" && node dist/node/record_store_cli.js --create "$TARGET" --from-export "$WORK/export.jsonl" )
INSPECT="$( cd "$FINAL_DIR" && node dist/node/record_store_cli.js --inspect "$TARGET" )" || { echo "$INSPECT"; echo "[migrate] the store failed inspection; m3e.conf is unchanged. Store left for diagnosis: $TARGET" >&2; exit 1; }
echo "$INSPECT"
EXPECTED="$(wc -l < "$WORK/export.jsonl" | tr -d ' ')"
GOT="$(echo "$INSPECT" | sed -n 's/^workspace [^:]*: \([0-9]*\) records.*/\1/p')"
# The export has one header line that is not a record of the store.
if [[ -z "$GOT" || "$((GOT + 1))" != "$EXPECTED" ]]; then
  echo "[migrate] record count differs (export $EXPECTED lines incl. header, store $GOT); m3e.conf is unchanged." >&2; exit 1
fi

if [[ "$APPLY" != 1 ]]; then
  ( cd "$FINAL_DIR" && node dist/node/record_store_cli.js --drop "$TARGET" )
  echo "[migrate] trial passed; the trial store was dropped and nothing the launcher reads changed. Re-run with --apply."
  exit 0
fi

# 5. Only now does the launcher switch: one line in m3e.conf, with a copy of the previous file.
[[ -f "$CONFIG_FILE" ]] && cp -p "$CONFIG_FILE" "$WORK/m3e.conf.before"
printf 'M3E_RECORD_STORE=%s\n' "$STORE" >> "$CONFIG_FILE"
echo "[migrate] done. m3e.conf now has M3E_RECORD_STORE=$STORE. To go back, remove that line (SQLite is unchanged; backup in $WORK)."
