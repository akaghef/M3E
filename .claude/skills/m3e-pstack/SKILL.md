---
name: m3e-pstack
description: M3E の開発で pstack の手順を選ぶ。木の並行編集、複数選択、Undo の競合、parent edge の移動、同期の確定処理、本文の競合を変更・検証するときは Alloy と試験用 Neo4j で照合する。pstack・Alloy の導入確認やモデルの更新にも使う。
---

<!-- generated from agent_instructions/skills_canonical/m3e-pstack/SKILL.md; do not edit mirror directly -->


# M3E で pstack を使う

すべてリポジトリのルートから実行する。初回は `node scripts/ops/pstack-alloy.mjs setup` で上流の pstack と Alloy を導入する。
`node scripts/ops/pstack-alloy.mjs skill poteto-mode` で原文とそのパスを得る。依頼に合う `playbooks/` のファイルをその隣から読み、各スキルも同じコマンドの末尾に名前を渡して読む。

何を変え、何が観測できれば終わるかを先に決める。添付の対話録を参考に開発手法を導入する依頼では、導入先で実際の作業を一つ終える。対話中の提案は採否を区別する。

| 作業 | pstack から使う手順 | M3E で示す証拠 |
| --- | --- | --- |
| 調査・不具合 | investigation / bug-fix、how、why | 利用者の操作から原因までの経路。修正前に失敗し、修正後に成功する検査 |
| 機能追加 | feature、architect | データと処理の責務、仕様との対応、実際の入口での結果 |
| 仕様の反証 | create-formal-verification-skill、interrogate | 守る性質、適用範囲、具体例・反例、実装との照合 |
| モデルの保守 | maintain-formal-verification-skill | 前回からのコード差分と、仮定・性質・検査への影響 |

Kiro、委任、統合、公開はルートの AGENTS.md に従う。上流のモデル指定、別の AI agent の起動、プルリクエスト作成を自動では行わない。

## 操作の分子と木の並行編集

モデル化は 12 月 26 日の「M3E 操作の分子：Before / After 一覧」（`git show b15b2b37:output/m3e-operation-molecules.html`）から始める。一覧の操作前後・逆・触る範囲・原子への展開・複数選択を `.kiro/specs/rapid-persistence-redesign/operation-algebra-requirements.md` の決定と照合する。同じディレクトリの `operation_molecules.als` が分子と原子、`molecule_examples.als` が操作前後の具体例、`tree_edits.als` が木の並行編集、`selection.als` が複数選択、`undo.als` が確定効果と後続変更の競合を扱う。

`node scripts/ops/pstack-alloy.mjs check` で、Alloy の探索から Beta の push と試験用 Neo4j の再読込までを実行する。実データを使わない。詳細は `.kiro/specs/rapid-persistence-redesign/tree-edits.md`。

照合基準は `db84b63c`（複数選択、確定差分による Undo、従来の差分による復元を照合した Beta）。対象は `beta/src/` 以下の次の経路。

| 性質 | 実装 |
| --- | --- |
| 共通の編集前状態から作った二つの Command を順に確定 | `node/sync/push.ts` の `pushCommands`、`node/record_store/store.ts` の `commitSyncCommand` |
| 同じ親への挿入を両方残す | `node/record_store/store.ts` の `resolveSiblingCollisions`、`shared/record_model/neighbourhood.ts` の `occupiedBlock`。組内の順序は `beta/tests/unit/local_sync_store.test.ts` で確認 |
| 木を保ち、循環する移動を拒否 | 同じ store の `commitChanges`、`shared/record_model/neighbourhood.ts` の `cycleFrom` |
| 親の変更は確定順の後勝ち、本文は比較して更新 | `commitChanges` の位置の before 更新、`shared/map_changes.ts` の `diffState`、`applyChanges`、`fieldConflicts` |
| 選択した子孫を二重に移さず、兄弟順を保つ | `browser/viewer_delta_selection.ts` の `structuralRoots`、`groupParent`、`canMoveSelection`、`browser/viewer.ts` の `groupSelected` |
| 同一値への再変更、部分競合、証拠欠落時に Undo 全体を拒否 | `node/sync/http.ts` の `idsOfPushedCommands`、`node/record_store/store.ts` の `commitNewSyncCommand`、`shared/map_changes.ts` の `effectiveChanges`、`node/record_store/undo.ts` の `UndoEvidence` |

実装が変わっていたら、この基準からの差分と DB 仕様書の 3.4、4、5.2、5.3、14 節を先に照合する。反例は初期状態・操作列・期待・実際で記録する。仕様と異なる実装は不具合、モデルで捨てた情報に依存する差は抽象化の問題として切り分ける。検査の失敗を消すために期待値を変えない。仕様に沿ってモデルを改訂したら、隔離した作業ツリーで実装の故障を検出できることを確認し、元のコードでも再検査してから照合基準を更新する。
