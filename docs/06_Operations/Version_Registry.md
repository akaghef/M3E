# Version Registry

リリースタグとデータスキーマバージョンの対応表。
Final の昇格（[Beta / Final の運用方針](Channel_Release_Policy.md) の手順4）で更新する。`scripts/ops/channel-runtime.mjs` は、ここに行があり、data schema が下の履歴にある版だけを導入する。

## タグ ↔ Data Schema 対応

| タグ | data schema | 日付 | 主な変更 |
|------|-------------|------|---------|
| v260411 | v1 | 2026-04-11 | 初回配布バージョン（修正済み） |
| v260412-2 | v1 | 2026-04-12 | seed/main/sandbox ランタイム導入、tutorial scope 同梱、final 配布導線更新 |
| v260412-3 | v1 | 2026-04-12 | VM test 修正反映、配布テスト手順と handoff 文書更新 |
| v260419 | v1 | 2026-04-19 | sub-pj の plan/do ハーネス、PJ02 runtime、team collab 導線の初回反映 |
| v260419-2 | v1 | 2026-04-19 | final の generic cloud sync packaging、Supabase team cloud 導線、cloud sync 診断、self-conflict 緩和 |
| v261214 | v2 | 2026-12-14 | Neo4j の record store と local mode、同期の修正、Lane View・Radial・会議 scope、表示規則、Agent Pane、MCP の出力と Cypher（[Release Notes](Release_Notes_v261214.md)） |
| v261214-2 | v2 | 2026-12-14 | v261214 の修正版。`final/public/`（アイコンと KaTeX）を含める（[Release Notes](Release_Notes_v261214-2.md)） |

## Data Schema Version 履歴

| schema | 導入タグ | 変更内容 |
|--------|---------|---------|
| v1 | v260411 | 初版。nodes, links (optional)。workspace は SQLite の `maps` 表に置く |
| v2 | v261214 | workspace を端末の Neo4j の store に置く（[DB 仕様書](../03_Spec/Database_Spec.md)、export は snapshot format 3）。v2 の版は、store を名指ししない v1 の workspace も SQLite のまま開く。導入には端末の Neo4j が要る（[Decision Pool 2026-11-28-001](Decision_Pool.md#2026-11-28-001)、`scripts/neo4j/install.sh`）。v1 から v2 への移行は版の導入とは別に `scripts/final/migrate-workspace-to-neo4j.sh` で行い、SQLite は書き換えない。移行した workspace を v1 の版で開くには、`m3e.conf` の `M3E_RECORD_STORE` の行を外す（移行後に Neo4j に書いた分は見えなくなる） |

## 注意

- schema version が変わる場合は migration script を用意すること（v1 → v2 は `scripts/final/migrate-workspace-to-neo4j.sh`）
- ADR_006 で Resource 追加時の version 方針を検討中
