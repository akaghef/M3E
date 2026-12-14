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
