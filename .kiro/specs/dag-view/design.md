# Design Document

## 概要

Disperse の force に Rank-flow を足す。段は shared の純関数で畳む前の DAG から計算し、force には「node ごとの目標 x」と「その強さ」だけを渡す。collapse・集約・矢印は現行の経路をそのまま使う。追加は表示の導出値だけで、map と MapSurface の保存形は変えない。

## 現行の経路（変えない部分）

| 層 | 場所 | 役割 |
|---|---|---|
| force graph の構築 | `beta/src/browser/viewer.ts` の `mode === "scatter"` の分岐（`disperseForce.sync(...)` の直前） | display root の部分木から `ForceGraph`（node、`parentId`、relation edge の link）を作る |
| collapse の状態 | `viewState.collapsedIds`（node の `collapsed` から復元） | Disperse にそのまま渡される |
| 縮約と集約 | `beta/src/shared/ot_force.ts` の `refresh()` 内 `add()` | representative（最寄りの見えている祖先）へ付け替え、`s === t` を捨て、同じ向きを weight に加算 |
| viewer 側の寿命 | `beta/src/browser/disperse_force_controller.ts` | graph と collapsed の signature が変わったときだけ `updateGraph` / `setCollapsed` |
| 矢印 | `viewer.ts` の relation edge 描画（`markerEnd` / `markerStart`） | `direction` に従う |
| Surface PN | `beta/src/browser/workbench-ui.tsx` の `scatter` 配下 | Normal / Animate / Reflow / 折り畳み・展開 |

## 追加する部分

### A. 段の計算 `beta/src/shared/dag_rank.ts`（新規、純関数）

```ts
export interface DagRankInput {
  nodeIds: string[];
  links: Array<{ id: string; sourceNodeId: string; targetNodeId: string; direction?: LinkDirection }>;
}
export interface DagRankResult {
  rank: Map<string, number>;          // 0 起点。強連結成分の node は同じ段
  maxRank: number;
  cyclicLinkIds: Set<string>;         // 同じ強連結成分の内側を結ぶ制約辺
  successorCount: Map<string, number>;// 推移的な後続 node の数（要件 4.2）
  role: Map<string, "source" | "sink" | "middle">;
}
export function computeDagRank(input: DagRankInput): DagRankResult;
```

- 制約辺: `forward` は source → target、`backward` は target → source。`none` / `both` は除外。両端が `nodeIds` に無い辺も除外。
- Tarjan で強連結成分に分け、縮約グラフ（condensation、必ず DAG）を作る。段は縮約グラフ上の最長路（longest path layering）。成分内の node は成分の段を共有する。
- `successorCount` は縮約グラフ上の到達集合の大きさ。node 数が大きいとき到達集合の計算は O(V·E) になるので、V が 2,000 を超える場合は bitset を使い、それでも上限を超えるなら直接の後続数で代替する（その旨を design に残し、受入例の規模では到達集合で計算する）。
- 計算量: 段と役割は O(V+E)。

### B. 段の再計算の条件（要件 7）

`viewer.ts` で、段の入力の signature を「表示範囲の node id の集合」と「制約辺（id, source, target, direction）の集合」から作り、変わったときだけ `computeDagRank` を呼ぶ。node の文言、collapse、Strategy、カメラは signature に入らない。force graph の signature（`disperse_force_controller.ts`）とは別に持つ。

### C. force への入力

`beta/src/shared/force_seam_interface.ts`:

```ts
export interface ForceNode { ...; rankX?: number }      // 段に対応する目標 x（表示範囲の座標系）
export interface ForceParameters { ...; rank: number }  // 引き寄せの強さ。0 で現行と同じ
```

- `FORCE_DEFAULTS.rank = 0`、`FORCE_LIMITS.rank = [0, .2]`。
- `ot_force.ts` の step で、見えている node（representative が自分の node）に `vx += (rankX - x) * rank` を足す。super-node の `rankX` は、属する node の段の最小と最大の中央から求める（要件 2.2）。メンバーの `rankX` は refresh 時に集める。
- `rankX` の算出は viewer 側: `rankX = originX + rank * levelGap`。`levelGap` は Disperse の space（tight / normal / loose）に合わせ、既存の辺の長さ（`scatterEdgeLength`）を基準にする。
- Force を選ぶと `rank = 0` を渡すだけで、`rankX` は残っていても効かない。これで要件 2.3（現行と同じ配置）を満たす。

### D. 見た目（要件 4）

- 円の大きさ: Rank-flow のときだけ `scatterRadiusFor` に `successorCount` による補正を入れる（sqrt で圧縮し上限を設ける。既存の hiddenBoost と同じ形）。
- 色: node に色が付いていなければ、`role` に応じた既定色を使う。色は配色規約（`.kiro/steering/color_semantics.md`）に従い、新しい色を作らず既存の意味色から選ぶ。
- 閉路の辺（`cyclicLinkIds`）は警告色の破線で描き、Disperse の表示面に「閉路あり」を出す。
- Box: node を角丸矩形とテキストで描く。force に渡す `w` / `h` を箱の寸法にし、当たり判定は既存の `rect.node-hit` を使う。円のときの `circle.scatter-node-circle` と同じ data 属性を付け、選択・ドラッグ・port の既存処理に乗せる。
- 畳んだ super-node: 円・箱とも破線の枠と「×件数」のラベル（件数は既存の `countHiddenDescendants`）。

### E. Surface PN（要件 5）

`workbench-ui.tsx` の `scatter` 配下に二つの分岐を足す。

```
Disperse
├─ Strategy   ─ Force / Rank-flow
└─ Node Style ─ Circle / Box
```

値は viewer の `viewState` に `disperseStrategy: "force" | "rank-flow"` と `disperseNodeStyle: "circle" | "box"` として持つ。既定は `force` / `circle`。保存しない（未決 1）。

### F. ずれの測定（要件 6）

- `disperse_force_controller.ts` の collapse 切替時に、切替前の見えている node の座標を控える（切り替えた部分木の node は除く）。
- force が落ち着いた時点（status が running でなくなった時）で、同じ node 集合の座標差の最大値と、その node を求める。
- Disperse の表示面に「周辺のずれ 最大 N px（node 名）」を出す。識別子は出さない。
- 保存しない。

## 保存データへの影響

なし。node、parent edge、relation edge、`collapsed`、MapSurface の保存形は変えない。Disperse の既存の座標保存（`MapSurface.nodeViews`）は現行どおり働き、Rank-flow で落ち着いた座標も同じ経路で保存される。これは現行の force と同じ扱いである。

## テスト

| 対象 | 種類 | 内容 |
|---|---|---|
| `dag_rank.ts` | unit | 直列、分岐と合流、`backward`、`none` / `both` の除外、閉路（強連結成分が同じ段、`cyclicLinkIds`）、表示範囲外の端点、空入力 |
| `ot_force.ts` | unit | `rank = 0` で現行と同じ step 結果、`rank > 0` で x が段の順に並ぶ、super-node の目標 x が段の範囲の中央、collapse 切替後も各 node の段が不変 |
| 段の再計算 | unit | 文言編集・collapse・Strategy 切替で `computeDagRank` が呼ばれない |
| ずれの測定 | unit | 切り替えた部分木を除いた最大値と node を返す |
| Disperse | Playwright（`tests/disperse/`） | Strategy と Node Style の切替、collapse と矢印付き集約、Force に戻したときの配置 |
| 受入 | 通常 Beta | 要件 8.2 を Lean 形式化の scope で確認し、Force と Rank-flow のずれの値を報告する |

## 採らなかった案

- System の subtype として作る: System に縮約がなく、`ot_force.ts` の集約を移植することになる。
- elkjs の `layered` で段の座標を固定する: 開閉のたびに全体を配置し直すため、モックの Layout Lab で Dagre が示したとおり周辺のずれが大きい。force の中で段へ引き寄せる方が、既存の座標を保ったまま動く。
- 段を保存する: 旧 SortedTaskView と同じく、表示のための値がデータを縛る。
