# Requirements Document

## Project Description (Input)

**dag-view** — relation edge の依存 DAG を、parent edge の collapse で粗視化しながら読む表示。Disperse の force に Rank-flow という配置 option を足して実現する。

**(a) 誰の課題か**
akaghef。Lean 形式化のまとめ、build の依存、タスクの前後関係のように、前提から後続への依存（relation edge）を持つ map を、段の流れとして読みたい。node が多いと線の束になるので、まとまり（parent edge の部分木）を畳んで粗く読み、必要な所だけ開きたい。

**(b) 現状**
- Lane は relation edge を配置の入力にしないため、依存の流れは線の束としてしか読めない（[DAG 専用の View](../../../docs/ideas/261026_dag_dedicated_view.md)）。
- Disperse の force は、collapse した部分木を super-node に縮約し、relation edge を最寄りの見えている祖先へ付け替えて集約する（[Surface View 仕様](../../../docs/03_Spec/map_layout_modes.md)「親子の投影方式と粗視化」、`beta/src/shared/ot_force.ts`）。ただし relation edge の向きは配置に効かず、前提と後続が左右に並ばない。
- 参照するモックは `~/dev/playground/try/graph-playground-repro/`（2026-07）。`dag-force.html` が collapse 付きの DAG force、`index.html` が開閉時の周辺 node のずれを比べる実験。M3E には後者に当たる測定がない。

**(c) 変えたいこと**
モックの DAG → Force をほぼそのまま M3E の Disperse で再現する。parent edge が collapse の上下（どこまで畳むか）を決め、relation edge が矢印と段を決める。二つは直交し、どちらの View 操作も永続 Topology を変えない。

## 決定

- 置き場所は Disperse の force に付く option とし、Surface View の分類（Tree / Axial / Radial / Disperse / System / Lane）と Glossary は変えない。Rank-flow は段へ引き寄せる力を一つ足すだけで、座標は引き続き力の釣り合いで決まるため、force の定義（「edge の張力と斥力の釣り合い」）の内側に収まる。System の subtype として作る案は、System に縮約の仕組みがなく移植が必要になるため採らない（2026-12-03、推奨を採用）。
- 最初の版の配置戦略は Force（現行）と Rank-flow の二つ。Inflate（開いた位置で子を咲かせる）と Fixed skeleton（骨格を固定し枠内で展開）は、要件 6 のずれ測定の数値を見てから採否を決める。
- node の見た目は、Disperse の現行の円（`scatter-node-circle`）を既定とし、箱を option として足す。

## Requirements

### 1. 段の計算
1. 表示範囲（display root の部分木。scope portal の先は含めない）の node 間の relation edge から、段を計算する。
2. `direction` が `forward` の relation edge は source → target、`backward` は target → source の向きで段の制約にする。`none` と `both` は段の制約にせず、線としてだけ描く。
3. 段は collapse の状態に依存しない。畳む前の全 node の DAG で計算し、collapse を切り替えても各 node の段は変わらない。
4. 段の制約に閉路がある場合は、強連結成分を一つの段にまとめて計算を続け、閉路に含まれる relation edge を見分けられるように描く。閉路があることを表示面で知らせる。
5. 段は表示のたびに計算する導出値であり、map に保存しない。

### 2. Rank-flow の配置
1. Rank-flow を選ぶと、各見えている node は段に対応する x 座標へ引き寄せられる。y は既存の force（斥力、relation edge の張力、group 拘束）で決まる。
2. super-node（collapse された部分木）の目標 x は、その部分木に属する node の段の範囲の中央とする。
3. Force を選ぶと、現行の Disperse force と同じ配置に戻る（段への引き寄せは 0）。
4. Rank-flow と Force の切替は、map の node・parent edge・relation edge・collapse の状態を変えない。

### 3. collapse と relation edge の集約
1. collapse の単位は parent edge の部分木であり、既存の node の collapse 状態（`collapsed`）をそのまま使う。新しい保存フィールドを足さない。
2. 畳んだ部分木に端点を持つ relation edge は、最寄りの見えている祖先へ付け替える。両端が同じ super-node に入った relation edge は描かない。同じ向きで重複した relation edge は 1 本にまとめ、まとめた本数を線の太さで示す。これは現行の `ot_force.ts` の集約規則をそのまま使う。
3. 集約した relation edge にも、向きを示す矢印を描く。
4. 開閉は既存の Disperse の折り畳み・展開操作（選択 node に対する操作）で行う。クリックは選択のままとし、モックの「クリックで開く」は採らない。

### 4. node の見た目
1. 既定は現行の Disperse と同じ円とラベルとする。
2. Rank-flow のとき、円の大きさは、relation edge をたどった推移的な後続 node の数で決める（モックの「size = descendants」）。Force のときは現行の大きさの規則のまま。
3. 色は、段の制約に入る relation edge で見て、入ってくる辺がない node（上流）、出ていく辺がない node（下流）、それ以外を区別する。ユーザーが node に付けた色がある場合はそれを優先する。
4. 箱（角丸矩形とテキスト）を option として選べる。箱のときも段の配置、collapse、集約、矢印は同じに動く。
5. 畳んだ super-node は、円でも箱でも破線の枠と、畳まれた node の件数で示す。

### 5. Surface PN からの選択
1. Surface PN の `Disperse` の下に `Strategy`（Force / Rank-flow）と `Node Style`（Circle / Box）を置く。
2. 選んだ値は、その viewer の表示状態として保つ。map にも MapSurface にも保存しない（保存するかは未決 1）。
3. Disperse 以外の Surface View では、これらの項目は表示しない。

### 6. 開閉時のずれの測定
1. collapse を一つ切り替えたとき、切り替えた部分木に属さない見えている node について、切替前と force が落ち着いた後の座標の差の最大値を測る。
2. 測った値と、最も動いた node の名前を Disperse の表示面に出す。node の識別子は出さない。
3. 測定は表示のためのもので、map に保存しない。
4. 受入の上限は、Lean 形式化の受入例で Force と Rank-flow の値を測ってから akaghef が決める。決まるまでは値を報告するだけで、合否には使わない。

### 7. 性能
1. 段の計算は、表示範囲の node と relation edge の数に比例する時間で行う（トポロジカルソートと強連結成分分解、どちらも O(V+E)）。
2. 段は Topology（node・parent edge・relation edge）が変わったときだけ計算し直す。collapse の切替、Strategy の切替、カメラの移動では計算し直さない。
3. 一つの node の文言の編集では段を計算し直さない。

### 8. 受入
1. 受入例は `M:(研究)> PJ261015 Lean形式化 >> 最遠までの道のり（段と横断トラック）`（レーン 3 本、段 18、relation edge 20 本）とする。
2. 通常の Beta でこの scope を Disperse で開き、Rank-flow で前提が左、後続が右に並ぶこと、レーンの部分木を畳むと relation edge が集約されて矢印付きで残ること、Force に戻すと現行と同じ配置になること、Node Style を切り替えても段と collapse が保たれることを確認する。
3. 要件 1〜3 は shared の純関数として単体テストを持つ。閉路、`none` / `both` の relation edge、入れ子の collapse を含める。

## 未決

1. Strategy と Node Style を scope ごとに覚えさせるか。覚えさせる場合は `MapSurface` に保存フィールドが増え、保存データの意味が変わるので akaghef が決める。保存する場合は `viewer_field_lifecycle.ts` の field lifecycle の例を足す。
2. relation edge の種類（必須・再利用・代替経路など、`relationType` や `attributes`）で段の制約に含めるかを変えるか。最初の版は `direction` だけで決める。
3. 要件 6 の上限値。
4. Inflate と Fixed skeleton を足すか。
5. MCP から Surface View とその option を選ぶ操作（2026-10-26 の Feedback）。
