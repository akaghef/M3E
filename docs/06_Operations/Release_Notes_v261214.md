# Release Notes v261214

日付: 2026-12-14
data schema: v2（[Version Registry](Version_Registry.md)）
元にした dev-beta の commit: `63ce00f`（前の公開版 `v260419-2` から dev-beta に積んだ 600 件余りの commit を含む）

## 概要

workspace を端末の Neo4j に置ける最初の Final。store を名指ししない workspace は、これまでどおり SQLite で開く。版を入れてもデータは移らず、移行は workspace ごとに別の手順で行う。

## 主な変更

- 保存: Neo4j の record store（Command だけで書く、journal を Neo4j の `Commit` node に置く、差分に比例する保存と配信）。端末ごとの clone・outbox・push/pull による local mode。
- 同期の修正: 読み取りが commit を巻き戻す競合、rebase 後の未送信 node の作り直し、outbox の squash が remote に拒否される問題を直した。
- 表示: Lane View、Radial、会議の scope、既存 scope の View 選択の保存、WebGL の描画（カメラ移動のタイルの縮尺、Disperse の差分描画）。
- フィルタ: 組み込みのフィルタに加えて、AI agent が書いた JavaScript の表示規則（フィルタと配色パレット）を QuickJS の sandbox で付け外しできる。候補はブラウザに保存し、map には持たない。
- AI agent の観測: Agent node、Agent Pane（担当の範囲、focus、委任の階層、作業名）。
- MCP: TOON・Mermaid の出力、読み取り専用の Cypher、alias の確度を参照先から読む。
- 配信: Final の起動が端末の Neo4j の設定を渡す。`scripts/final/migrate-workspace-to-neo4j.sh` を同梱する。

## 導入

```bash
scripts/neo4j/install.sh --instances main      # Neo4j がまだ無い端末だけ（公式の配布物を取得する）
scripts/final/update-and-launch.sh --release v261214
```

## 既知の制限

- `final/public/`（アプリのアイコンと数式表示の KaTeX）が抜けている。`beta/` から `final/` を作るときの古い除外リストが `public/` を除いていたため。数式は描画されず、アイコンも出ない。データには影響しない。
- 確かめた OS は macOS だけ。Windows の起動・更新は未確認。
- workspace を Neo4j に移す移行スクリプトは、独立判定器（`scripts/migration/judge_snapshot.py`、`judge_restore.py`）が snapshot format 3 に追いついていないため、正しい変換でも判定器で止まる。判定器を直すまで、移行は実行できない（実装ログ 2026-12-14）。
- `workspaces/` を Syncthing などで他の端末と共有している場合、移した workspace への他の端末からの変更は届かなくなる。
- 前の公開版 `v260419-2` は、Node 26 の端末では依存（better-sqlite3 12.8）を build できず、入れ直せない。この版から `v260419-2` へ戻す確認はできていない。
