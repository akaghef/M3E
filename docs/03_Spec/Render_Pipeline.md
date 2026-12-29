# 描画の経路（Render Pipeline）

決定: [Decision_Pool 2026-12-19-001](../06_Operations/Decision_Pool.md#2026-12-19-001)（akaghef、2026-12-19）、[2026-12-18-001](../06_Operations/Decision_Pool.md#2026-12-18-001)。

## 1. 目的

画面の描画を WebGL の一本の経路にする。画面全体を SVG の scene として組み、それを WebGL に写す経路は持たない。node の中身は node type が node 単位で描き、全体の配置は layout、合成と表示は WebGL が受け持つ。

## 2. 経路

```text
map の状態（Model）
→ layout（位置と大きさ。node type の measure を使う）
→ draw input（node ごとの芯・宣言した attribute・共通の状態）
→ node type の draw（node 1 個の描画命令 PaintCommand[]）
  ＋ 共通の側の描画命令（edge、選択の枠、近傍の強調、畳んだ子の数、alias・lock の印）
→ PaintScene（全体の描画命令の列）
→ タイル（2D canvas に描く）→ WebGL が並べて表示する
```

- 各段は、前の段の出力だけを入力にする。DOM を測らず、DOM に問い合わせない。
- 描画命令は、どの描画方式にも依らない。画面は WebGL が表示し、SVG の書き出しは同じ描画命令から作る。

## 3. 受け持ち

| 受け持つもの | 中身 |
|---|---|
| node type（[Database_Spec.md](Database_Spec.md) §10.6） | measure（intrinsic size）と draw（node の矩形の内側の描画命令）。pure function。拡張の名前から引く登録表に一行で登録する |
| 共通の側 | edge の経路と描画、選択の枠、近傍の強調、畳んだ子の数、alias・lock・details の印、drop 先の強調 |
| layout | 位置。Surface View とその subtype・option（[map_layout_modes.md](map_layout_modes.md)）で決まる |
| WebGL | タイルの合成、camera（パン・ズーム）、表示 |
| 当たり判定 | layout が返す形（矩形・edge の経路）から計算する |

## 4. 部品の描き方

| 中身 | 描き方 |
|---|---|
| 文字・四角・線・画像（アイコン） | 描画命令を直接作る |
| 数式 | MathJax の path 出力を描画命令の `path` にする。KaTeX の HTML は使わない |
| `meeting-card` などのカード | 用意した部品の組み合わせ（§10.6）で描く。HTML を使わない |
| 部品で表せない HTML | 部品 1 個ずつ画像にし、その画像を描画命令で貼る。画像化の材料に SVG の `foreignObject` を使ってよいのはこの場合だけで、ページには差し込まない |

画像にした部品と数式は、中身と倍率の段階の組ごとに 1 回だけ作って使い回す。パンでは作り直さない。倍率の段階が変わったときと、中身が変わったときだけ作り直す。

## 5. しないこと

- 画面全体の SVG の scene を組むこと。SVG・DOM を WebGL の元データにすること。
- node type の draw が SVG 文字列や DOM を返すこと。
- viewer に node type ごとの分岐を足すこと。新しい node type は登録表への一行で足す。
- 新しい node type を中核の `NodeType` の値として足すこと（§10.1）。`meeting-card` の追加経路をまねない。

## 6. 移行

- 1 つの責務を新しい経路へ移すときは、旧い経路を同じ変更で消す。
- 移行の途中で新しい経路に移っていない部品は、一覧にして残りの作業として記録する。
- まだ画面を SVG で組む Surface View（Lane・Radial・Axial・System と、Tree の logic-chart）でも、拡張が登録した描画器の描画命令を SVG に写して描く（[Decision_Pool 2026-12-23-002](../06_Operations/Decision_Pool.md#2026-12-23-002)）。写す処理は `beta/src/rendering/paint_svg.ts` で、描画命令からの SVG の書き出し（§2）にも使える。その Surface View が直接描画に移ったら、画面の側の呼び出しを消す。
- 新しい経路への移行は、scope の出入りの long task（[render-track-pause-note.md](../../.kiro/specs/node-draw-seam/render-track-pause-note.md) で計った、SVG の scene を組む約 170〜250 ms と WebGL へ写す約 135 ms）が、同じデータで消えたことを計測で確かめる。

## 7. 未決

2026-12-19-001 の Open は [2026-12-23-003](../06_Operations/Decision_Pool.md#2026-12-23-003) で決めた。WebGL が使えない環境では、同じタイルを 2D canvas で並べて表示する。残る未決は、HTML を画像にした canvas を WebGL に渡せるかで、高機能な HTML の node を作るときに確かめる。

## 8. details のホバープレビュー

[決定記録](../06_Operations/Decision_Pool.md#2026-12-27-016) に基づき、node の `details` を既存の `#markdown-preview-panel` と Markdown renderer で表示する。保存形式と編集操作は変えない。relation edge も [2026-12-28-003](../06_Operations/Decision_Pool.md#2026-12-28-003) に基づき同じ枠を使う。

| 要求 | 振る舞い |
|---|---|
| PH1 | 空白以外の `details` がある node は、その本文を Markdown として表示する。見出しは `text` だけで、接頭辞・ID は付けない。段落内の改行を保持し、長文は枠内でスクロールする。 |
| PH2 | 400 ms のホバーで開き、離れて 300 ms で閉じる。枠内に移れば閉じず、クリックで固定し、Escape で閉じる。ドラッグ・パン・ラベル編集中は新たに開かない。固定していない枠は別の node のホバーで内容が替わる。`markdown:true` は不要。 |
| PH3 | details のある node の左上の余白に直径 16 の小さな印を置く。画面上の直径が 5 px 未満になる倍率では隠す。node 本体の measure・配置・hit area を変えず、印だけを追加の当たりに含め、右側の折りたたみ数・scope・alias の印、上側の lock、下端内側の確度、左端中央の edge port、隣の行から離す。色は文字の役割（`inkSoft`）と縁取り（`halo`）を使う。accent は、いま操作しているものだけに使う（[2026-12-27-014](../06_Operations/Decision_Pool.md#2026-12-27-014)）。 |
| PH4 | details と許可されたローカル Markdown ファイルが両方ある場合は details を先に出す。「文書を開く」「details に戻る」で同じ枠を切り替える。ファイルのみの node は既存動作を保つ。 |
| PH5 | Tree・Disperse・Lane・System・Axial・Radial で共通の動作とする。印は共通描画側の [`details_indicator.ts`](../../beta/src/rendering/details_indicator.ts) が生成し、直接描画と SVG が共有する。node type ごとの設定・viewer の描画分岐を追加しない。 |

alias は参照先の実体を表示する窓（[Glossary](../00_Home/Glossary.md#1-プロダクト構造)）なので、読み込み済みで壊れていない参照先の `details` と `text` を使う。参照先が未読・削除済み・alias の場合は表示せず、追加の読込や複製を行わない。alias のファイルプレビューを除外する既存規則は維持する。

`m3e:source-kind = local-fs` の node は、file・directory とも生成処理の管理情報を `details` に持つため、details プレビューと印の対象から除く。判定は [`resolveNodeDetailsPreview`](../../beta/src/shared/node_details_preview.ts) に集約し、本文の文字列では推測しない。生成側の本文は変更しない。Lane の `.lane-heading` と `.lane-title` の印は文字・下線に触れない左余白に置き、node 本体の印の位置は変えない。

検証の入口は [`details_hover_preview.spec.js`](../../beta/tests/e2e/details_hover_preview.spec.js) と既存の [`markdown_hover_preview.spec.js`](../../beta/tests/e2e/markdown_hover_preview.spec.js)。内容の選択・alias 解決、印と既存描画の独立性、改行保持は unit test で検査する。ブラウザーでの確認状況は作業報告に記録する。

プレビュー枠は表示中の上部メニュー・フィルタの下端より下、Inspector の左に置き、残りの高さを本文のスクロール領域に使う。狭い画面で Inspector が隠れる場合は右余白へ寄せる。印の表示は画面上の直径 5 px 以上を全 Surface View で共通とし、初回・fit・描画先起動前も描画データの倍率と一致させる。

### エッジの詳細情報

[共通解決関数](../../beta/src/shared/edge_details.ts) が本文と見出しを決める。未実体化の見出しは両端の名前と向きの矢印、40 字以内の label。実体化済みなら参照先 node の名前と details を使う。ID は表示しない。複数のエッジをまとめて描く場合は、詳細を持つ全エッジの見出しと本文を順に出す。詳細が2本以上なら枠の見出しは「エッジ 2 本」のように本数にする。改行と連続空白は一つの空白にし、空なら「無題」とする。

Tree・Disperse の直接描画、Lane・System・Axial・Radial の SVG のいずれも線とラベルをホバー対象にする。node と重なる場所は node が優先する。400 ms で開き、300 ms で閉じる、クリックで固定、Escape で閉じる規則は node と共通。エッジには文書の切り替えボタンを出さない。

詳細の印は [details_indicator.ts](../../beta/src/rendering/details_indicator.ts) の node と同じ描画命令を使い、最初はラベルの左（無ければ線の中ほどの上）を試す。塞がっていれば線上の 0.5、0.45、0.55、…、0.1、0.9 の順に中心を置く。16×16 の枠が node の実際の hit（余白込み）、node の印、Lane の見出し・区分名とその印、全エッジのラベル、先に置いたエッジの印と重ならない最初の場所を採用する。空きが無ければ描画・hit とも作らず、線とラベルのホバーを残す。障害物は格子で検索し、全 View が同じ純粋関数を使う。描画と hit は同じ配置値を使う。画面上の直径 5 px 未満では隠す。直接描画は倍率の帯の変化でエッジを塗り直す。Disperse の位置フレームでは再配置せず、ラベル横または選んだ線上の割合を保持して動かす。停止後の通常描画で再配置する。

右クリックから「エッジを実体化」、実体化済みなら「実体化したノードへ」。作成時は面を移らず状態表示で知らせ、一回の undo で戻せる。実体化 node の「元のエッジへ」は、参照するエッジごとに項目を出し、その面へ移動・選択・中央表示する。常設操作部品は追加しない。読み取り専用では実体化・色変更・削除だけを除く。

部分読み込みでは view 情報 `externalReifiedTargets` が外の実体化 node の名前と details を返す。外の node を map の読み込み済み状態に混ぜない。実体化と範囲外への移動は alias と同じ部分読み込みの拒否経路を使う。外にある元のエッジは `externalReifyingEdges` に項目を持ち、移動の拒否理由を表示する。

検証: [edge_details_reification.spec.js](../../beta/tests/e2e/edge_details_reification.spec.js)、[edge_details.test.ts](../../beta/tests/unit/edge_details.test.ts)、既存の詳細・Markdown プレビュー試験。

印は持ち主の node またはエッジの当たりに含め、ホバー・クリック・右クリックに共通で使う。5 px 未満で隠した印は当たりにも含めない。直接描画・SVG とも、折り畳みの印・行・node 本体、node の詳細の印、エッジのラベルと詳細の印、線の順に優先する。SVG のラベルと印の当たりは全ての線より上、node 本体より下に置き、ポインタのカーソルを使う。Lane の見出しの印も同じ規則に従う。

Lane のレーンは `childrenOnScope(state.nodes, state.rootId, root, rootId)` でこの面に載る子だけから導く。「表示しない GraphLink」の対象となる子孫も、そのレーンの部分木に限る。folder のレーンの内部は表示しない。Disperse の配置対象の収集にも `childrenOnScope` を使う。下の面のエッジの実体化で作る `edgeOutsideScope: true` の scope は、6 つの View のいずれでも元の面の node 集合を変えない。
