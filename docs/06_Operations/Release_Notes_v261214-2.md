# Release Notes v261214-2

日付: 2026-12-14
data schema: v2（[Version Registry](Version_Registry.md)）
元にした dev-beta の commit: `e7f3336`（`beta/` は v261214 と同じ）

## 概要

v261214 の修正版。`final/public/`（アプリのアイコンと数式表示の KaTeX）を含める。v261214 では、`beta/` から `final/` を作るときの古い除外リストが `public/` を除いていたため、数式が描画されず、アイコンも出なかった。そのほかの中身とデータの扱いは [v261214](Release_Notes_v261214.md) と同じ。

## 導入

```bash
scripts/final/update-and-launch.sh --release v261214-2
```

## 既知の制限

v261214 の既知の制限のうち、`final/public/` の欠落を除くものはそのまま残る。

## 端末ごとの稼働記録

| 端末 | 記録日時 | チャネル | tag / commit | 起動先 | workspace | 保存先 | 配信 bundle の hash | 確かめた操作 |
|---|---|---|---|---|---|---|---|---|
| MacBook（macOS） | 2026-12-14 | Final | v261214-2 / 534aeb2 | `M3E_HOME/releases/v261214-2-534aeb268bff`、port 38482 | Personal | 端末の Neo4j の store（`m3e.conf` の `M3E_RECORD_STORE`。SQLite から移行、判定器・検査はすべて問題 0 件、12,998 record・13 map） | `83ad99ac…` | 最大の map の表示、KaTeX とアイコンの配信。Final の workspace には試験の書き込みをしていない。編集・保存・再読込は、同じ版の候補で workspace の複製を使って確かめた |
| Windows | — | — | 未導入 | — | — | — | — | 未確認 |
