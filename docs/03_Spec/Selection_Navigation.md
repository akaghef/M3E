# 選択の移動の向き（Selection Navigation）

最終更新: 2026-12-24

決定: [Decision_Pool 2026-12-24-004](../06_Operations/Decision_Pool.md#2026-12-24-004)（akaghef、2026-12-24）

---

## 1. 範囲

選択中の node（active node）を、キーボードと trackpad・マウスで別の node へ移すときの、移る先の決め方を定める。

- 矢印キー（修飾キーなし）
- `R` を押している間の trackpad・wheel・ポインタの移動（[Scope_Routing_Shortcuts.md](./Scope_Routing_Shortcuts.md) の `R` held mode）

`Shift+R`（scope を移る）と、Shift を押した矢印キー（選択を広げる）は対象外で、今の動きを変えない。

## 2. 原則

- **選択の移動は、どの表示でも画面上の向きで決める。** 配置の規則（Force・Rank-flow・Circular）ごとに操作を変えない。円形配置は配置の規則にすぎない（[2026-12-23-003](../06_Operations/Decision_Pool.md#2026-12-23-003)）。
- Tree では、親が左、子が右、兄弟が上下にある。そのため Tree の移動は、今の木の操作（左で親、右で子、上下で兄弟）と同じ結果になる。Tree と、軸に沿った表示（flow の表示）は、今の実装をそのまま使う。
- 画面上の向きで選ぶ規則を新しく使うのは Disperse（scatter・force、配置の規則 Force・Rank-flow・Circular のすべて）である。

## 3. 移る先の選び方

### 3.1 向き

| 入力 | 向き |
|---|---|
| 矢印キー | 上下左右の 4 方向のどれか |
| trackpad・wheel（`R` held） | 1 歩ぶんたまった移動のベクトルの向き。4 方向に丸めない |
| マウス（`R` held） | wheel は縦の 1 軸しか出さないので、`R` を押している間のポインタの移動のベクトルの向き |

- 1 歩は、今と同じく移動量 48 px（`routePanMoveActiveNode` の threshold）。
- 1 回ごとの wheel event やポインタ event の向きは揺れるので使わない。1 歩ぶんたまったベクトルの向きを使う。
- trackpad の符号は、Tree の今の動き（指を左へ動かすと親へ移る）と同じ向きに合わせる。指を動かした向きにある node へ移る。

### 3.2 候補と点数

選択中の node の画面上の中心を原点 O、向きの単位ベクトルを u とする。表示中の node n の中心を P(n)、v = P(n) − O とする。

- 前方の距離 a = v · u、横のずれ b = |v − a u|。
- a ≤ 0 の node は候補にしない。
- v と u のなす角が約 60° を超える node は候補にしない。矢印キーでは約 45° を超える node を候補にしない。
- 点数 = a + k · b。点数が最小の node へ移る。k の既定値は 2 とし、調整値は `viewer.tuning.ts` に置く。
- 候補が無いときは、選択を変えない。

### 3.3 近傍の強調が on のとき

近傍の強調（選択中の node につながる edge と node の強調、Surface View の option、[2026-12-23-003](../06_Operations/Decision_Pool.md#2026-12-23-003)）が on のときは、候補を、選択中の node と表示中の edge（relation edge と、表示されている parent edge）でつながる node に限る。選択は edge をたどって移る。off のときは、表示中のすべての node が候補になる。

### 3.4 移る前の予告

`R` を押している間は、1 歩に達する前でも、今たまっている移動の向きで選ばれる node を、移る先の候補として強調して見せる。強調は描画の共通の側が描き、node type は触れない（[Database_Spec](./Database_Spec.md) 10.6、[Render_Pipeline.md](./Render_Pipeline.md)）。`R` を離すと強調を消す。

### 3.5 選択中の node が描かれていないとき

Disperse では root が描かれない。選択中の node が描かれていないときは、画面上の起点がないので、3.2 節の規則を使わない。矢印キーと `R` held の 1 歩目は、選択中の node の最初の子のうち描かれているものへ移る。描かれている子がなければ、描かれている最初の node へ移る。

- 決め方: 今の実装とテスト（`beta/tests/visual/edge_graphlink_selection.spec.js` の scatter で、root から右で最初の子「計画」へ移る）がこの動きを持っている（rule a、2026-12-24 Claude）。

### 3.6 画面の追従

移った先の node が画面の外にあるときは、画面がその node を追いかける。

## 4. 矢印キーと scope

Tree では、scope の root で左を押すと scope を出て、folder の node で右を押すと scope に入る。今の動きを変えない。Disperse では、矢印キーは 3 節の規則で選択を移すだけとし、scope の出入りは矢印キー以外の既存の操作で行う。

## 5. 検証

- 正常系: Disperse（Force と Circular）で、斜め上の node を狙った trackpad の移動が、真横の node ではなく狙った node へ選択を移す。矢印キーは 4 方向で移る。Tree の矢印キーと `R` held の動きが今と同じである。
- 境界系: 向きに候補が無いと選択が変わらない。近傍の強調が on では、edge でつながらない node へは移らない。1 歩に達する前に予告の強調が出て、`R` を離すと消える。
- 失敗系: 選択の移動で map の内容（Content・Topology）と保存座標が変わらない。Undo の対象にならない。
