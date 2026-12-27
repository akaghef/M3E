#!/bin/bash

set -euo pipefail
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:${PATH:-}"

ROOT_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
node "$ROOT_DIR/scripts/ops/channel-runtime.mjs" build-beta "$ROOT_DIR"
PORT="${M3E_PORT:-4173}"
if [[ -z "${M3E_HOME:-}" ]]; then
  if [[ "$(uname -s)" == "Darwin" ]]; then
    export M3E_HOME="$HOME/Library/Application Support/M3E"
  else
    export M3E_HOME="${XDG_DATA_HOME:-$HOME/.local/share}/M3E"
  fi
fi
# The record store's Neo4j on this device (loopback only). The password stays in a 0600 file;
# only its path is passed, so no secret appears in the environment or a process listing.
# Supports physical Beta/Final Neo4j separation (P0-4): prefer M3E_NEO4J_BOLT, then
# M3E_BETA_NEO4J_BOLT, then a provisioned beta instance (instances/beta, default port 7689),
# falling back to the legacy shared 7687 instance until the operator provisions beta Neo4j.
BETA_NEO4J_CONF="$M3E_HOME/neo4j/instances/beta/conf/neo4j.conf"
BETA_NEO4J_PROVISIONED=0
if [[ -z "${M3E_NEO4J_BOLT:-}" ]]; then
  if [[ -n "${M3E_BETA_NEO4J_BOLT:-}" ]]; then
    export M3E_NEO4J_BOLT="$M3E_BETA_NEO4J_BOLT"
    BETA_NEO4J_PROVISIONED=1
  elif [[ -f "$BETA_NEO4J_CONF" ]]; then
    beta_bolt_addr="$(sed -n 's/^server\.bolt\.listen_address=//p' "$BETA_NEO4J_CONF" | tail -n 1)"
    export M3E_NEO4J_BOLT="bolt://${beta_bolt_addr:-127.0.0.1:7689}"
    BETA_NEO4J_PROVISIONED=1
  else
    export M3E_NEO4J_BOLT="bolt://127.0.0.1:7687"
  fi
fi
export M3E_NEO4J_USER="${M3E_NEO4J_USER:-${M3E_BETA_NEO4J_USER:-neo4j}}"
if [[ -z "${M3E_NEO4J_DATABASE:-}" && -n "${M3E_BETA_NEO4J_DATABASE:-}" ]]; then
  export M3E_NEO4J_DATABASE="$M3E_BETA_NEO4J_DATABASE"
fi
if [[ -z "${M3E_NEO4J_PASSWORD_FILE:-}" && -z "${M3E_NEO4J_PASSWORD:-}" ]]; then
  if [[ -n "${M3E_BETA_NEO4J_PASSWORD_FILE:-}" ]]; then
    export M3E_NEO4J_PASSWORD_FILE="$M3E_BETA_NEO4J_PASSWORD_FILE"
  elif [[ "$BETA_NEO4J_PROVISIONED" == "1" && -f "$M3E_HOME/secrets/neo4j-beta-password" ]]; then
    export M3E_NEO4J_PASSWORD_FILE="$M3E_HOME/secrets/neo4j-beta-password"
  elif [[ -f "$M3E_HOME/secrets/neo4j-password" ]]; then
    export M3E_NEO4J_PASSWORD_FILE="$M3E_HOME/secrets/neo4j-password"
  fi
fi
export M3E_SEED_DB_PATH="${M3E_SEED_DB_PATH:-$M3E_HOME/seeds/core-seed.sqlite}"
export M3E_CHANNEL="${M3E_CHANNEL:-beta}"
# Beta is the test channel: everyday data (Akaghef-personal) runs on Final, so the default
# workspace is the test workspace. A local-mode workspace must not be opened by two servers
# on one device (Channel_Release_Policy.md).
export M3E_WORKSPACE_ID="${M3E_WORKSPACE_ID:-sandbox}"
export M3E_WORKSPACE_LABEL="${M3E_WORKSPACE_LABEL:-Sandbox}"
export M3E_MAP_ID="${M3E_MAP_ID:-akaghef-beta}"
export M3E_MAP_LABEL="${M3E_MAP_LABEL:-Akaghef-Beta}"
export M3E_MAP_SLUG="${M3E_MAP_SLUG:-akaghef-beta}"
export M3E_DATA_DIR="${M3E_DATA_DIR:-$M3E_HOME/workspaces/$M3E_WORKSPACE_ID}"
export M3E_DB_FILE="${M3E_DB_FILE:-data.sqlite}"
export M3E_PORT="$PORT"
LOG_FILE="$M3E_HOME/beta-launch.log"
URL="http://localhost:${PORT}/viewer.html?ws=${M3E_WORKSPACE_ID}&map=${M3E_MAP_ID}"

find_runtime() {
  NODE_CMD="$(command -v node || true)"
  NPM_CMD="$(command -v npm || true)"
  if [[ -z "$NODE_CMD" ]]; then
    echo "[ERROR] Node.js not found. Install Node.js with Homebrew or run setup first." >&2
    exit 1
  fi
  if [[ -z "$NPM_CMD" ]]; then
    echo "[ERROR] npm not found. Install Node.js with Homebrew or run setup first." >&2
    exit 1
  fi
}

repair_dependencies() {
  echo "[launch] Beta dependencies missing. Repairing..."
  if ! "$NPM_CMD" --prefix "$ROOT_DIR/beta" ci --legacy-peer-deps; then
    echo "[launch] npm ci failed. Falling back to npm install..."
    "$NPM_CMD" --prefix "$ROOT_DIR/beta" install --legacy-peer-deps
  fi
}

rebuild_beta() {
  echo "[launch] Beta build output missing. Rebuilding..."
  "$NPM_CMD" --prefix "$ROOT_DIR/beta" run build
}

kill_port() {
  command -v lsof >/dev/null 2>&1 || return 0
  local pids
  pids="$(lsof -ti tcp:"$PORT" -sTCP:LISTEN 2>/dev/null || true)"
  if [[ -n "$pids" ]]; then
    echo "Stopping existing process on port ${PORT}: ${pids}"
    kill $pids 2>/dev/null || true
    sleep 1
  fi
}

cleanup() {
  if [[ -n "${APP_PID:-}" ]] && kill -0 "$APP_PID" 2>/dev/null; then
    kill "$APP_PID" 2>/dev/null || true
    wait "$APP_PID" 2>/dev/null || true
  fi
}

wait_for_server() {
  local attempt attempts="${M3E_LAUNCH_WAIT_ATTEMPTS:-80}"
  if [[ ! "$attempts" =~ ^[1-9][0-9]*$ ]]; then
    echo "[ERROR] M3E_LAUNCH_WAIT_ATTEMPTS must be a positive integer." >&2
    return 1
  fi
  for ((attempt=0; attempt<attempts; attempt++)); do
    if [[ -z "${LAUNCHD_TARGET:-}" ]] && curl -fsS --max-time 2 "http://localhost:${PORT}/api/maps/${M3E_MAP_ID}" >/dev/null 2>&1; then
      return 0
    fi
    if [[ -n "${LAUNCHD_TARGET:-}" ]]; then
      local job_pid listener_pids
      job_pid="$(launchctl print "$LAUNCHD_TARGET" 2>/dev/null | awk '$1 == "pid" && $2 == "=" {print $3; exit}' || true)"
      listener_pids="$(lsof -ti tcp:"$PORT" -sTCP:LISTEN 2>/dev/null | sort -u || true)"
      if [[ "$job_pid" =~ ^[0-9]+$ && "$listener_pids" == "$job_pid" ]] &&
        curl -fsS --max-time 2 "http://localhost:${PORT}/api/maps/${M3E_MAP_ID}" >/dev/null 2>&1; then
        return 0
      fi
    elif ! kill -0 "$APP_PID" 2>/dev/null; then
      return 1
    fi
    sleep 0.25
  done
  return 1
}

# Only restart the loaded job when it owns this checkout and port.
restart_launchd() {
  [[ "$(uname -s)" == "Darwin" ]] || return 0
  local target info job_dir job_port expected_dir stderr_path
  target="gui/$(id -u)/${M3E_BETA_LAUNCHD_LABEL:-com.m3e.beta-nosync}"
  if ! info="$(launchctl print "$target" 2>/dev/null)"; then
    return 0
  fi
  job_port="$(printf '%s\n' "$info" | awk '$1 == "M3E_PORT" && $2 == "=>" {print $3; exit}')"
  [[ "$job_port" == "$PORT" ]] || return 0
  job_dir="$(printf '%s\n' "$info" | sed -n 's/^[[:space:]]*working directory = //p')"
  expected_dir="$(cd "$ROOT_DIR/beta" && pwd -P)"
  if [[ -z "$job_dir" || "$(cd "$job_dir" 2>/dev/null && pwd -P)" != "$expected_dir" ]]; then
    echo "[ERROR] launchd job $target owns port $PORT from checkout: ${job_dir:-unknown WorkingDirectory}; requested: $expected_dir. Nothing has been stopped." >&2
    exit 1
  fi
  LAUNCHD_TARGET="$target"
  stderr_path="$(printf '%s\n' "$info" | sed -n 's/^[[:space:]]*stderr path = //p')"
  if ! launchctl kickstart -k "$target" || ! wait_for_server; then
    echo "[ERROR] launchd server did not become ready with its own listener on port $PORT." >&2
    echo "[ERROR] See ${stderr_path:-the job StandardErrorPath in its launchd plist}" >&2
    exit 1
  fi
  if command -v open >/dev/null 2>&1; then
    open "$URL"
  else
    echo "Open $URL in your browser."
  fi
  exit 0
}

LAUNCHD_TARGET=""
restart_launchd

mkdir -p "$M3E_DATA_DIR" "$(dirname "$M3E_SEED_DB_PATH")"
if [[ ! -f "$M3E_SEED_DB_PATH" && -f "$ROOT_DIR/install/assets/seeds/core-seed.sqlite" ]]; then
  cp "$ROOT_DIR/install/assets/seeds/core-seed.sqlite" "$M3E_SEED_DB_PATH"
fi
# A local (a clone of a remote) has no SQLite file of its own: do not seed one.
if [[ -z "${M3E_SYNC_REMOTE:-}" && ! -f "$M3E_DATA_DIR/sync/remote.json" && ! -f "$M3E_DATA_DIR/$M3E_DB_FILE" && -f "$M3E_SEED_DB_PATH" ]]; then
  cp "$M3E_SEED_DB_PATH" "$M3E_DATA_DIR/$M3E_DB_FILE"
fi

find_runtime

BETA_DIR="$ROOT_DIR/beta"
ENTRY_JS="$BETA_DIR/dist/node/start_viewer.js"
DOTENV_JS="$BETA_DIR/node_modules/dotenv/config.js"

[[ -f "$DOTENV_JS" ]] || repair_dependencies
[[ -f "$ENTRY_JS" ]] || rebuild_beta

if [[ ! -f "$DOTENV_JS" ]]; then
  echo "[ERROR] Missing runtime dependency after repair: $DOTENV_JS" >&2
  exit 1
fi
if [[ ! -f "$ENTRY_JS" ]]; then
  echo "[ERROR] Missing build output after rebuild: $ENTRY_JS" >&2
  exit 1
fi

kill_port

trap cleanup INT TERM EXIT

cd "$ROOT_DIR"
"$NODE_CMD" "$ENTRY_JS" >> "$LOG_FILE" 2>&1 &
APP_PID=$!

if wait_for_server; then
  if command -v open >/dev/null 2>&1; then
    open "$URL"
  else
    echo "Open $URL in your browser."
  fi
else
  echo "[ERROR] Server did not become ready for map ${M3E_MAP_ID}." >&2
  echo "[ERROR] See ${LOG_FILE}" >&2
  exit 1
fi

wait "$APP_PID"
