# 操作の分子から木の並行編集までを検査する

起点は 2026-12-26 の「M3E 操作の分子：Before / After 一覧」。リポジトリのルートで `git show b15b2b37:output/m3e-operation-molecules.html` とすると、退避した一覧の図と表を読める。[操作の代数の要件](operation-algebra-requirements.md) の決定を適用し、[一覧の分子と原子](operation_molecules.als)、[操作前後の具体例](molecule_examples.als)、[並行編集](tree_edits.als) の順で対象を絞る。実行は `node scripts/ops/pstack-alloy.mjs check`。

## 一覧のどこを検査するか

| 一覧 | 分子 | 例で変えるもの | 原子への展開 |
| --- | --- | --- | --- |
| OPA1・OPA10、OPB4〜7・9 | set | 代表として本文だけを変更 | 項目の set |
| OPA2・3、OPB8 | create | 代表として葉を一つ追加 | node を作成 |
| OPA6 | delete | それぞれ葉を持つ二つの枝を削除 | 各枝の葉、親の順に削除 |
| OPA7 | reorder | B、D を選び、並びを B D A C にする | B と D の順序を set |
| OPA8 | reparent | a1、a3 を B の下へ移し、a2 は残す | 二つの親と順序を set |
| OPA4・5 | group・dissolve | 兄弟を中間 node にまとめる、または親側に戻す | 中間 node の作成と二つの親の set、逆では子を戻して中間 node を削除 |
| OPA9・13 | split・join | 本文の箇条書きと四つの葉を相互に変換 | 本文の set と葉の作成、逆では葉を消して本文を復元 |
| OPA11・12 | scopen・unscopen | 一つの境界を置く、または外す | scopen または unscopen |
| OPB1・2 | link・unlink | relation edge の両端を置く、または外す | link または unlink |
| OPB3 | relink | 始点を保ち、終点を付け替える | 終点の set |

一覧の 14 種と原子 7 種を Alloy の出力と照合した。`SetField` は分子の set。ATB1〜7 は順に `Write`、`AddNode`、`DropLeaf`、`OpenScope`、`CloseScope`、`AddLink`、`DropLink` に対応する。図ごとの操作数は例の大きさで、製品の上限を意味しない。

`observed` と `expected` は図の前後から必要な項目を取り出したもの。親と兄弟順を一つの位置値で表し、図の点線で削除された要素は含めない。原子ごとに書き込む値と取り除く項目を別に与え、適用前提、途中の各ステップ、最後の状態、変更範囲、確定差分での復元を照合する。削除順を故意に親から先にしたところ、最後の状態が同じでも葉だけを削除できるという条件に反し、反例が得られた。

逆の分子の種類と、同じ対象数に対する逆向きの原子の種類を検査する。Undo は要件 4 節に従い、確定した差分で元の値と不存在を復元する。実際の journal の保存形式には手を加えない。scopen と unscopen は要件 9 節のとおり主選択一つに限定する。

各分子について検査したのは、表に記した値と選択数の一例。任意の選択数、全属性、scope の所属変更の全範囲、参照を伴う削除、Undo 後の競合までの保証は含めない。Beta と並行編集を照合するのは OPA1 の本文、OPA2 の作成、OPA6 の葉一つの削除、OPA8 の移動一つ。兄弟順は別途、二つの local を使って確認する。

## 要件

同じ時点の木を人間と AI agent が別々に編集する。単独で有効な Command を二つ作り、remote が一つずつ確定する。確定のたびに、根以外の node が親を一つだけ持ち、どこからも根に戻れること。循環を作る移動は拒否し、拒否の前後で木と確定番号を変えない。同じ node を別々の親へ移すときは最後の有効な移動が勝つ。同じ本文への異なる編集には compare-and-set を適用する。

根拠は [DB 仕様書](../../../docs/03_Spec/Database_Spec.md) の 3.4、4、5.2、14 節。remote が付ける確定順を入れ替えると結果が変わりうる。すべての操作の可換性は要求しない。

## 設計と作業

Alloy で、根を含めて最大 5 node、単一の scope、挿入・葉の削除・親の変更・本文の編集を一人一操作ずつ調べる。親の変更は移動先から親をたどって移動元に着く場合だけ循環として止める。検査する性質は木全体について独立に書く。拒否と成功の両方を探索し、各操作が一度も起きないために検査が通ることを防ぐ。

Alloy が発見した具体例から Beta の Command を作り、同期の push で受理・拒否と各時点の状態を比較する。試験用 Neo4j から開き直して、拒否した操作の一部が残っていないことも確かめる。実装側で後勝ちの処理を外した場合に検査が失敗することを別に試す。

並行編集のモデルは兄弟順、複数 scope、部分木全体の削除、同一 ID の二重作成、複数操作を一つに束ねた Command、射影の書き戻し、通信の再試行を扱わない。

## 実行

リポジトリのルートで `node scripts/ops/pstack-alloy.mjs check` を実行する。初回に [pstack](https://github.com/cursor/plugins/tree/21a2ea88a5d73022a8f8079f6a710399e343113b/pstack) と [Alloy 6.2.0](https://github.com/AlloyTools/org.alloytools.alloy/releases/tag/v6.2.0) を検証してユーザーの `~/.local/share/m3e/tools` に配置する。必要なものは Node.js、Beta の依存、Java（検証時は 21 と 23）、初回の curl と tar、および [試験用 Neo4j](../../../scripts/neo4j/test-instance.mjs)。通常の単体テストでも Alloy の検査が走る。初回に必要な配布物へ接続できない場合や、試験用の印がない Neo4j では停止する。

[モデル](tree_edits.als) の `Base` は共通の編集前、`Mid` は人間の操作の確定後、`End` は AI agent の操作を受け付けた後の状態を表す。本文は初期値と各参加者が書く異なる値に抽象化する。親をたどる関係 `parent` は、子から親へ向く。保存時の parent edge は逆向きである。[照合テスト](../../../beta/tests/unit/tree_edits_alloy.test.ts) は具体例の XML から初期状態と二操作を取り出し、同じ編集前の状態から別々に差分を作る。操作の組は順序を区別し、全 16 通りを含む。実装で試すのは各 run が生成した一例であり、モデルの全探索は実装の全探索を意味しない。

## 反例から分かったこと

2026-12-30 に人間と AI agent が子のない同じ親へ別々の子を追加した。双方の `diffState` が `a0` を提案し、二件目が不変条件 9（兄弟順キーの重複）で拒否された。木のモデルでは両方の子が残る。実装の期待値は [操作の代数の要件 8 節](operation-algebra-requirements.md#8-兄弟順) と [同期の原則](sync-principles.md) で独立に確認できる。順序自体は [二つの local と remote の試験](../../../beta/tests/unit/local_sync_store.test.ts) で調べる。

修正後は同じ親への挿入が両方確定し、再送しても一度しか保存されない。兄弟順はモデルの外で確認した。`[L,R]` の間に二つの local が `[z,y]` と `[b,a]` を挿入すると、両方の local と remote で `[L,z,y,b,a,R]` になった。衝突した key だけを作り直すと、3 件と 1 件の組では片方が割り込んだ。そこで同じ確定番号の連続する parent edge を調べ、同じ隙間に入る後着の組の key をまとめて作り直す。3 件と 1 件のどちらを先に確定しても、各組が分かれずに残る。既存の兄弟と先に確定した組の key は変わらない。

検査の感度は隔離した作業ツリーで確かめた。親の変更を古い値との比較に戻すと後着の有効な移動が拒否され、本文の比較を外すと競合する編集が通り、循環検査を外すと直接・間接の循環が通った。どの故障も照合で検出した。
