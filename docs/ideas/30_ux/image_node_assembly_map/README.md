# 画像 node による Assembly 構成マップの UX

CAD の Assembly の構成（親の Assembly → 子。relationType `m3e:consist-of`）を、画像 node（`nodeType: image`）を並べた M3E map として描くときの UX 改善案を広く並べる。

> メタフォルダ: `docs/ideas/30_ux/` （画像 node の見え方・読み方・操作体験が中心のため。取込は `10_io/`、画像の保存は `40_data/` にも関わるが従属扱い）

## 前提

- 出発点は添付図「上部構造の呼出関係（共用 Assembly を同一ノードで接続）」。左から右へ、図面 → 最上位 Assembly → 部分 Assembly → 部品 Assembly と並び、各 node はサムネイル・名前・小さな見出し（`AS028 共用・2親` など）を持つ。破線の枠は仮想候補。図の「呼出」は、親の Assembly が子（部品・下位の Assembly）を挿入して組む関係で、M3E の relationType では `m3e:consist-of` に当たる。
- M3E の木では、root 以外の node は入ってくる parent edge を 1 本だけ持つ。二つ目の親（共用 Assembly）の表し方は、下の「決定」で決まった。
- `nodeType: image` は Data Model に「画像参照を持つノード」として定義済みで、描画は未実装（2026-11 時点）。
- 実際の利用先として、Swingby チームの機体 CAD を想定する（Swingby チームの知識 map が近い実戦場）。

## 決定（2026-12-21、akaghef）

このブレストの後に決まったこと。記録は [Decision_Pool 2026-12-21-003](../../../06_Operations/Decision_Pool.md#2026-12-21-003)、要件は [画像 node の要件](../../../../.kiro/specs/image-node/requirements.md)。

- 画像は内容のハッシュで識別する blob として保存し、既存の push / pull で運ぶ（06 の K1）
- 構成はすべて `m3e:consist-of` の relation edge（親 → 子）で持ち、parent edge は区分の木に使う（06 の K2・K3）
- 読む表示は DAG View（Disperse の Rank-flow。05 の E2、06 の K7）

## 方針

- 採否を決めない。「推し」は軽い見立てとして付けるだけにする
- 実装方式は決めない。部品と体験の候補を並べる
- GUI は「意味 → 部品 → 配置」の順で考える。画面上の配置（どこに出すか）は 04 では扱わず、Claude Design の段に送る
- 線は Glossary の三語（edge / parent edge / relation edge）で書く

## ファイル構成

- [01_scenes.md](01_scenes.md) — 誰が・いつ・何のためにこの map を開くか。現状図の痛み
- [02_reading.md](02_reading.md) — 読む体験：俯瞰・共用の追跡・影響範囲・比較
- [03_authoring.md](03_authoring.md) — 作る体験：CAD 書出しからの取込・画像の差替え・AI agent による更新
- [04_node_parts.md](04_node_parts.md) — 画像 node の部品（意味と部品の集合まで）
- [05_layout_navigation.md](05_layout_navigation.md) — Surface View・配置・移動・縮尺
- [06_cross_and_mvp.md](06_cross_and_mvp.md) — 横断観察・最小構成の候補・未決

## 論点一覧

| ID | 論点 | ファイル |
|---|---|---|
| A1–A6 | 利用場面と現状図の痛み | 01 |
| B1–B10 | 読む体験の改善案 | 02 |
| C1–C9 | 作る・更新する体験の改善案 | 03 |
| D1–D10 | 画像 node の部品 | 04 |
| E1–E9 | 配置・Surface View・移動 | 05 |
| F1–F6 | 横断観察・最小構成・未決 | 06 |

## 関連

- `docs/ideas/261026_dag_dedicated_view.md` — DAG 専用の View（段の配置、未決）。E 系の多くがこれに依存する
- `docs/ideas/30_ux/map_views/` — Surface View 候補の大規模列挙
- `docs/ideas/40_data/performance_scale/` — 大量 node の性能。画像の遅延読込と関係する
- `docs/03_Spec/map_layout_modes.md` — Surface View の正本

## キーメッセージ

- この map の価値は「どれが共用か」「ここを変えると何に響くか」を一目で読めることにある。画像はその判別を速くする手段で、主役は共用と影響範囲
- 共用 Assembly を relation edge で表すと、所有の親と共用の親が見た目で区別される。区別を「欠点」ではなく情報として見せる案（B2, D6）が効く
- 取込を手作業にすると更新されず腐る。CAD 書出しからの再取込で差分だけ反映する体験（C2, C3）が、見た目の改善より先に効く可能性が高い
