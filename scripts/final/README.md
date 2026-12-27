# Final（安定版）の常駐・ローカル Neo4j backup・Beta/Final 物理分離

Final（`:38482`）の常駐起動、未 push のローカル変更を守る非破壊 backup、Beta と Final の Neo4j 物理分離、および `map-loss-guard` の設定手順をまとめる。運用方針の正本は [Beta / Final の運用方針](../../docs/06_Operations/Channel_Release_Policy.md)。

## 1. Final（`:38482`）の macOS LaunchAgent 常駐

`scripts/final/update-and-launch.sh --release <公開済みタグ>` で展開した release ディレクトリ（`$M3E_HOME/releases/<tag>-<commit>`）から `scripts/final/launch.sh` を起動する。パスワード本体は plist に書かず、`M3E_NEO4J_PASSWORD_FILE` に 0600 ファイルのパスだけを渡す。

```sh
(
  set -eu
  m3e_home="$HOME/Library/Application Support/M3E"
  release_dir="$m3e_home/releases/<tag>-<commit>"
  log_dir="$HOME/Library/Logs/M3E"
  install -d -m 700 "$log_dir" "$HOME/Library/LaunchAgents"

  job="$HOME/Library/LaunchAgents/com.m3e.final.plist"
  cp scripts/final/com.m3e.final.plist.template "$job"
  plutil -replace ProgramArguments -json "[\"/bin/bash\",\"$release_dir/scripts/final/launch.sh\"]" "$job"
  plutil -replace WorkingDirectory -string "$release_dir" "$job"
  plutil -replace EnvironmentVariables.M3E_HOME -string "$m3e_home" "$job"
  plutil -replace EnvironmentVariables.M3E_NEO4J_PASSWORD_FILE -string "$m3e_home/secrets/neo4j-password" "$job"
  plutil -replace StandardOutPath -string "$log_dir/final.log" "$job"
  plutil -replace StandardErrorPath -string "$log_dir/final.err.log" "$job"
  plutil -lint "$job"
  launchctl bootstrap "gui/$(id -u)" "$job"
  launchctl print "gui/$(id -u)/com.m3e.final"
)
```

Final の公開済み版を切り替えるときは、`launchctl bootout "gui/$(id -u)/com.m3e.final"` で停止したあと `release_dir` を新しい展開先へ更新して再登録する。

## 2. 端末 Neo4j の非破壊オンライン backup

local mode の未 push 変更（`<workspaceId>:working` の store、`Outbox` の pending Command、`Conflict`、および `sync/remote.json`）を Neo4j を止めずに読み取り専用 Bolt query で書き出す。出力先は `$M3E_HOME/backups/local-neo4j/<YYYYMMDDTHHMMSSZ>/`。

```sh
# 試行（書き込み・削除なし）
scripts/final/backup-local-neo4j.sh --dry-run

# 実行（既定で最新 48 世代を保持し、古い timestamp ディレクトリだけを安全に削除）
scripts/final/backup-local-neo4j.sh --keep 48
```

定期実行するには `scripts/final/com.m3e.final-backup.plist.template` を配置する。

```sh
(
  set -eu
  checkout="$HOME/dev/M3E"
  m3e_home="$HOME/Library/Application Support/M3E"
  release_dir="$m3e_home/releases/<tag>-<commit>"
  log_dir="$HOME/Library/Logs/M3E"
  install -d -m 700 "$log_dir" "$HOME/Library/LaunchAgents"

  job="$HOME/Library/LaunchAgents/com.m3e.final-backup.plist"
  cp "$checkout/scripts/final/com.m3e.final-backup.plist.template" "$job"
  plutil -replace ProgramArguments -json "[\"/bin/bash\",\"$checkout/scripts/final/backup-local-neo4j.sh\",\"--home\",\"$m3e_home\",\"--release-dir\",\"$release_dir\",\"--keep\",\"48\"]" "$job"
  plutil -replace StandardOutPath -string "$log_dir/final-backup.log" "$job"
  plutil -replace StandardErrorPath -string "$log_dir/final-backup.err.log" "$job"
  plutil -lint "$job"
  launchctl bootstrap "gui/$(id -u)" "$job"
)
```

## 3. Beta / Final の Neo4j 物理分離

Final（`main`: `127.0.0.1:7687`）と Beta（`beta`: 既定 `127.0.0.1:7689`）で Neo4j instance とパスワードファイルを物理分離できる。`beta` instance を導入するまでは `scripts/beta/launch.sh` は従来どおり `7687` を使う。

```sh
# Beta 専用の物理 Neo4j（bolt 127.0.0.1:7689, HTTP 127.0.0.1:7475, com.m3e.neo4j-beta）を導入
scripts/neo4j/install.sh --channel beta

# port を変更する場合
scripts/neo4j/install.sh --channel beta --port 7689
```

導入後の挙動:

- `instances/beta/` と `secrets/neo4j-beta-password`（0600）が作成される。Final 側の `instances/main/`（`7687`）には触れない。
- `scripts/beta/launch.sh` は `M3E_NEO4J_BOLT` → `M3E_BETA_NEO4J_BOLT` → 導入済み `instances/beta/conf/neo4j.conf` の順に解決し、自動で `7689` と `secrets/neo4j-beta-password` に接続する。
- 明示的に接続先を指定する場合は `M3E_BETA_NEO4J_BOLT=bolt://127.0.0.1:7689` と `M3E_BETA_NEO4J_PASSWORD_FILE` を設定する。

## 4. `map-loss-guard` の設定

`scripts/ops/map-loss-guard.mjs` は port・workspace・scope・ledger を引数または環境変数で指定する（既定は Final の `http://127.0.0.1:38482`）。

```sh
# 基準を記録（Final :38482 の対象 workspace / scope）
node scripts/ops/map-loss-guard.mjs record \
  --port 38482 \
  --workspace <workspaceId> \
  --target m3e://maps/<mapId>/scopes/<scopeId> \
  --ledger ~/.m3e/guard/<name>.json

# 検査
node scripts/ops/map-loss-guard.mjs check \
  --port 38482 \
  --workspace <workspaceId> \
  --target m3e://maps/<mapId>/scopes/<scopeId> \
  --ledger ~/.m3e/guard/<name>.json \
  --notify
```

LaunchAgent で定期検査する場合は `scripts/ops/map-loss-guard.plist.template` のプレースホルダ（`@NODE@`、`@CHECKOUT@`、`@M3E_PORT@`、`@M3E_WORKSPACE_ID@`、`@M3E_GUARD_TARGET@`、`@M3E_GUARD_LEDGER@`、`@LOG_DIR@`）を実環境の値へ置き換えて配置する。
