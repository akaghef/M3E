# M3E の GUI 改善案をどう統合するか

2026-12-30 · 実装方針の提案 · [検討範囲](../06_Operations/Decision_Pool.md#2026-12-30-009)

**最初に、選択した node につながる相手を図で強調し、その相手を表で読み、同じ範囲を書き出せるようにする。** ここで、対象の絞り込み、元の node への移動、描画結果の再利用を一緒に確かめられる。次に Lean の定理依存とコードの依存を同じ操作で読めるようにする。取り込み先が一つ増えても、閲覧と編集の処理を増やさずに済む。

12 月 21 日の候補 25 件を元の順で扱う。実装の記述は調査時のローカル Beta のソースに基づく。エッジの詳細表示と実体化には、本流への反映中の変更を含む。「提案」と「確認」はこれから作る範囲と、その案を判定する条件を示す。製品への導入や Final での動作は未確認。リンクは実装、仕様、公開プロジェクトの一次資料に直接つないだ。

[Beta の実装箇所と各項目の検証範囲](../../.kiro/specs/gui-integration/tasks.md)

## どこを共通にするか

| 共通に使う処理 | 一度決めて渡すもの | 呼び出し先で変えてよいもの |
|---|---|---|
| 対象を選ぶ | [scope の境界](../../beta/src/shared/scope_plane.ts)、[フィルタの結果](../../beta/src/shared/view_filter.ts)、元の node とエッジへの対応 | 図、表、時間軸、比較、出力の並べ方。画面外に出たことを検索・集計からの除外条件にしない |
| 関係を計算する | 端点、向き、種類、元のエッジ、対象範囲から計算した隣接関係。正本の集計は既存の [Σ](../../beta/src/shared/derived_values.ts) | 強調、次数、段、クラスタ、凡例。見えている線を数える値は元のエッジの本数と区別する |
| 測って描く | [node ごとの計測・描画](../../beta/src/rendering/node_draw_registry.ts)、[色の役割](../../beta/src/shared/design_tokens.ts)、[描画命令](../../beta/src/rendering/direct_scene.ts) | 配置規則、倍率に応じた省略、画面と出力形式。各表示に node 種別ごとの分岐を作らない |
| 変更を扱う | [変更前後の差分](../../beta/src/shared/map_changes.ts)、元の版、対象、出典、既存の Command | 履歴は確定した変更、レビューは未確定の案、外部の観測は一時表示。書き込み、Undo、同期は既存の経路だけに通す |

**共通化の限界。** すべてを一つのグラフに詰めると、折り畳みや絞り込みで依存の段が変わる。段は scope 内の折り畳み前の依存、近傍の強調は実際に見える線、画面外の描画省略は viewport をそれぞれ基準にする。元の端点と表示上の代表への対応だけを共有する。読み込んでいない範囲を空集合として数えない。

**例。** 「定義 → 補題 → 定理」があり、補題と定理を一緒に畳む。図では定義からまとまりへ線を 1 本引く。線を選ぶと元の補題を表で開け、展開すると選択が戻る。定理の依存の段は変わらない。定義を「共通関数」、補題を「呼び出し元」に置き換えても同じ操作になる。依存元を指す形式の入力なら、取り込み時に向きを確認し「前提 → 利用先」へ写す。元の関係と向きは出典から再確認できるようにする。

## 実装で共有する範囲

| 変更のきっかけ | 既存の処理をどこまで広げるか | 更新が必要ないもの |
|---|---|---|
| 選択やホバーが移った | [DirectSelection](../../beta/src/rendering/direct_selection.ts) から、端点を登録し隣を引く処理だけを切り出す。描画命令への強調の反映は今の場所に残す。前の対象と次の対象の差だけを更新する | 全エッジの走査、図の再配置、保存 |
| 表示を絞った | [FilterResult](../../beta/src/shared/view_filter.ts) の対象集合から表の行と出力範囲を得る。集約線には元のエッジが何本あるかを別に持つ | 依存の段、元の親子順、全件の Σ |
| ラベルを編集した | 対象の計測結果と描画命令を更新する。寸法が変わったときだけ影響する配置と接続位置も更新する | 内容に依存しない隣接関係と依存の段 |
| エッジを張り替えた | 両端の隣接関係を更新する。依存を変える場合にだけ、影響する範囲の段を更新する。到達範囲が広がる例も評価する | 無関係な scope の描画と索引 |
| 別の入力形式を足した | 出典の中で一意な対象、版、関係、根拠を読み取る処理だけを足す。既存の下書きと比較を経由し、観測専用なら書き込みを通さない | 選択、配置、詳細表示、出力、Undo の追加実装 |

**取り込みの境界。** ファイルを一度読む場合は既存の importer から始める。継続して外部サービスを読む場合だけ [joint](../../beta/src/node/joint.ts) の fetch に対応させる。現状の joint は雛形なので既存の Vault 監視や ORRERY の接続を移すことから始めない。書き戻す場合はどちらがどの欄を更新できるかを先に決める。

## 小さな実験で分かったこと

**入力の向きはどこでそろえるか。** 同じ名前の `graph.json` でも解釈が違う。両製品の形式を読み分けるのは取り込み時の一度に限る。表示・検索側で製品別に反転させると、図と表で前提が食い違う。

| 入力と根拠 | 確認した違い | 「前提 → 利用先」として読む場合の変換案 |
|---|---|---|
| [Lean Atlas の出力処理](https://github.com/NyxFoundation/lean-atlas/blob/3a81e194db0e6c41a2a8c5286f9e1b4962c3866a/LeanAtlas/GraphData/Core.lean#L370-L373) | `edges` の source は宣言、target はその宣言が依存する相手 | target を前提、source を利用先とする。型の依存か、定義や証明の本体の依存かを残す |
| [Graphify の公開例](https://github.com/Graphify-Labs/graphify/blob/e235b99993c606bdf8af904784fb4562b80e2d79/worked/httpx/graph.json) と [向きを記録する処理](https://github.com/Graphify-Labs/graphify/blob/e235b99993c606bdf8af904784fb4562b80e2d79/graphify/build.py#L2272) | httpx の例は 144 頂点、330 本の `links` を含む無向グラフ。55 本では source、target が抽出時の `_src`、`_tgt` と逆順だった。抽出と推定も 174 本と 156 本に分かれる | 方向が確かめられる calls や imports_from だけ、呼ばれる側や取り込まれる側を前提にする。contains は包含として分ける。推定は確認対象にし、向きが不明なら段に使わない |

**照合例。** Graphify の公開例で、Client が BaseClient を継承する線は source が BaseClient、抽出時の起点は Client だった。単純に全エッジを反転すると、この線は逆になる。最初の取り込み試験ではこの親クラスを左、利用側を右に置き、表の前提欄からも同じ親クラスが開くことを確かめる。

| 試したこと | 結果と設計への影響 |
|---|---|
| Beta の関数をつなぐ | 重要度の高い「定義・補題・定理・系」と低い「メモ」を用意し、補題と定理の間だけ双方向にした。実際の `evaluateViewFilter` の結果を `buildTableViewModel` と `DirectSelection` に渡すと、表は 4 行、補題の隣は定義と定理になった。図と表で同じ絞り込みを使える。製品内の選択連動は別途必要。 |
| 深い依存で閉路をまとめる | Node.js 26.0.0 で 1 万頂点の有向パスに [Cytoscape.js](https://js.cytoscape.org/#eles.tarjanStronglyConnected) 3.33.4 と [Graphlib](https://github.com/dagrejs/graphlib/blob/master/lib/alg/tarjan.ts) 4.1.0 の強連結成分分解を実行。両方ともスタック上限を超えた。依存の深さを検証条件に加える。 |
| 別の公開実装で同じ入力を処理する | [strongly-connected-components](https://github.com/mikolalysenko/strongly-connected-components/blob/master/scc.js) 1.0.1 は反復処理で直線を 1 万成分、末尾から先頭に戻すと 1 成分と判定した。ただし成分間の隣接先をソートする。段計算全体を線形時間にする要件があるため、そのまま本採用せず、成分だけを返す反復版との比較基準にする。 |
| 線形時間の公開実装を比べる | [petgraph の kosaraju_scc](https://docs.rs/petgraph/latest/petgraph/algo/scc/kosaraju_scc/fn.kosaraju_scc.html) は反復型で、計算時間は頂点数と辺数の和に比例する。Rust 1.92.0 と petgraph 0.8.3 で直線 1 万成分、環 1 成分を確認した。依存の段の検証に使う比較先として推奨する。ブラウザーへ導入する場合は WebAssembly のビルド・転送と保守費用を含めて判定する。 |
| 描画命令を持ち出す | 実際の `paintSvg` に文字とパスを渡して SVG で包み、[sharp](https://sharp.pixelplumbing.com/api-constructor/) で PNG 化して矩形内の画素を確認した。画像命令には参照キーしかなく、出力した image に href がなかった。単独で開けるファイルには画像の解決と埋め込みが要る。 |

再現条件は入力順にも依存する。直線の頂点は始点から順に登録し、隣接する頂点を順に結んだ。比較は関数単位で行った。大規模な通常画面の速度、他のブラウザーの限界、外部製品間の接続までは測っていない。

## 描画

### 巨大マップの描画性能とズーム段階の省略

**現状**　[直接描画](../../beta/src/rendering/direct_scene.ts) と [タイル索引](../../beta/src/rendering/webgl_scene_tiles.ts) がある。画面外を描かない処理と、画面内で情報量を減らす処理は別々に効く。

**提案**　[RBush](https://github.com/mourner/rbush) で見える矩形を選び、同じ矩形内で遠景は印と件数、中景はラベル、近景は本文を出す。選択中は名前を残す。倍率の境界に幅を持たせ、往復でレイアウトをやり直さない。密集の解消には後述のクラスタと折り畳みを使う。

**確認**　千件未満の重いカードと 1 万件の短いラベルを分け、[既存計測](../../beta/src/rendering/render_update_metrics.ts) の回数と最大時間に加え、 再計測数と再描画タイル数を記録し、[Performance.measure](https://developer.mozilla.org/en-US/docs/Web/API/Performance/measure) で入力から表示までの p95 を比較する。パンだけで段計算や本文の計測が走れば見直す。

### WebGL 描画の拡張と WebGPU・WASM の検討

**現状**　[Viewer の renderDirectSurface](../../beta/src/browser/viewer.ts) は Tree と Disperse で直接描画を使う。[移行仕様](../03_Spec/Render_Pipeline.md) では WebGL が使えない場合も同じタイルを 2D canvas に並べる。ほかの表示には SVG 経路が残る。

**提案**　Lane などを一つずつ同じ描画命令へ移す。計測で force 計算が支配的なら座標と辺だけを Worker に渡し、同じ入力で JavaScript と WebAssembly を比較する。合成が支配的なときだけ [WebGPU](https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API) を合成部分で比較する。Viewer をもう一つ維持する費用は避ける。

**確認**　転送と初期化を含む時間、メモリ、文字・画像・選択の一致を測る。通常のパンと編集で改善を再現できなければ現行を維持する。

### ノードのラベル折り返しと Mermaid・アイコン

**現状**　[ラベルの計測](../../beta/src/rendering/paint_factory.ts)、[Markdown の Mermaid プレビュー](../../beta/src/browser/markdown_renderer.ts)、[MathJax の変換](../../beta/src/rendering/mathjax_svg.ts) が別にある。プレビューは Mermaid を外部から遅延読み込みする。

**提案**　[BudouX](https://github.com/google/budoux/blob/main/javascript/README.md) から改行候補だけを得て実幅で決める。図は既存の [Mermaid](https://mermaid.js.org/config/usage.html) を先に共用し、node 単位で安全な画像に変換する。DOM が要らない経路が必要なら [beautiful-mermaid](https://github.com/lukilabs/beautiful-mermaid) を同じ図で比較する。アイコンは [Lucide](https://lucide.dev/guide/packages/lucide-react) の採用済み図形をパスに変換して共通の色を渡す。

**確認**　長い英数字と日本語の混在、未対応の図、オフラインを試す。計測と描画の改行が一致し、図が壊れても原文を読めること。変換は本文・幅・テーマ・倍率段階で再利用する。

### ノード形状と図の型のカタログ

**現状**　[描画器の登録表](../../beta/src/rendering/node_draw_registry.ts) は内容の判定、寸法、接続位置、描画を扱える。

**提案**　形状は描画器の部品、構成図や手順図は既存の配置・エッジ・色の組み合わせとして扱う。[diagram-design](https://github.com/cathrynlavery/diagram-design) は用途別の作例と評価項目、[open-diagram](https://github.com/lukendeasy/open-diagram) は密な図の比較例に使う。見本を一つ追加するたびに node type やキャンバスを追加しない。見本の版は生成時の入力とともに残す。

**確認**　同じ構成を Tree と Disperse に出し、文字のはみ出し、線の接点、当たり判定を照合する。外部の図を画像で載せる場合は元の要素を編集できるとは扱わない。

### 色の規約・デザイントークン・整列

**現状**　[design_tokens.ts](../../beta/src/shared/design_tokens.ts) がテーマと役割を集約済み。状態を表す 7 色、操作中、接続先、保存された色には異なる意味がある。

**提案**　[パレット](../../beta/src/browser/viewer-filter-script-paint.ts) と凡例、出力が同じ役割を参照する。[D3 の順序尺度](https://d3js.org/d3-scale/ordinal) と同じく対応を明示して、表示順で色が変わるのを防ぐ。配置は手動座標を持つ選択だけを一括整列し、自動配置では [WebCola](https://ialab.it.monash.edu/webcola/) の制約と既存の間隔・方向を使う。

**確認**　ライトとダークを往復して保存色が不変で、選択を解除すると元の色に戻る。手動整列は一度の Undo で戻り、親子順が変わらない。

### HTML・SVG・画像への書き出し

**現状**　[paintSvg](../../beta/src/rendering/paint_svg.ts) は命令列を SVG 断片へ変換できる。画像の読み込みは画面側の処理に依存する。

**提案**　絞り込み後の範囲を固定し、選択枠や一時的な強調を除いた描画命令から SVG を作る。画像、矢印、スプライトの切り抜き、フォントを解決し、HTML は同じ SVG と表、PNG とサムネイルは [sharp](https://sharp.pixelplumbing.com/api-constructor/) で作る。[D2](https://d2lang.com/tour/exports/) は編集用テキストを別製品に渡したい場合だけ使う。[satoru-render](https://github.com/SoraKumo001/satoru) は開発が後継に移っている。任意の HTML を載せる部品が必要になるまで HTML の再変換は省ける。

**確認**　画面外の対象も含め、ネットワークを切って再度開く。画像・数式・向き・件数を画面と照合し、除外した本文や外部リンクの認証情報がファイルに入らないことを確かめる。

## レイアウトとビュー

### レイアウトモードの追加と改善

**現状**　[layout](../../beta/src/shared/layout_port.ts) は複数の配置を扱い、[Disperse](../../beta/src/shared/disperse_layout.ts) に Force と Circular がある。[配置の仕様](../03_Spec/map_layout_modes.md) は node の中身と配置を分けている。

**提案**　図の種類ごとに作るのは、既存の方向・間隔・固定座標・折り畳みの指定例までとする。YAML は既存オプションの入力形式に限定する。依存の整列は [ELK.js](https://github.com/kieler/elkjs) にも同じ寸法と端点を渡し、返る座標を比較に使う。回転は閲覧中の座標変換に閉じ、文字と当たり判定を保つ。

**確認**　同じ部分木を開閉し、無関係な node の最大移動量、交差数、重なりを測る。位置を変えるためにエッジを編集する必要が生じたら設計を戻す。

### DAG ビューと表形式の代替表示

**現状**　[Rank-flow の要件](../../.kiro/specs/dag-view/requirements.md) と [取り込み時の dag 指定](../../beta/src/node/blueprint_importer.ts) がある。調査時点で Disperse の配置の選択肢は force と circular。表には [buildTableViewModel](../../beta/src/shared/table_view_model.ts) を使える。

**提案**　折り畳み前に forward と backward を正規化し、none と both は線だけ残す。強連結成分をまとめて得た有向非巡回グラフに、前提からの最長距離で段を振る。[既存の force](../../beta/src/shared/ot_force.ts) に段への引力を足す。表は同じ対象から前提・後続・循環・根拠を列として作る。別の DAG エディタは要らない。

**確認**　自己ループ、相互依存、孤立点、入れ子の折り畳み、1 万頂点の直線状の依存で検証する。構造が同じなら段は再計算しない。推移的な後続の件数は段とは別計算で、合流点を二重に数えない。[依存の段と Canvas の取り込み](https://github.com/akaghef/M3E/issues/121) と合わせる。

### レーンビューでの流れと滞留の表示

**現状**　[projectLane](../../beta/src/shared/lane_view.ts) と [computeLaneLayout](../../beta/src/shared/lane_layout.ts) がレーンと位置を決める。担当とメッセージの送受信は別の情報である。

**提案**　担当は Task node、引き継ぎの時刻と受領は観測した事実から得る。処理中・受領待ち・判断待ち・観測不能を区別し、レーンでは滞留位置、[vis-timeline](https://github.com/visjs/vis-timeline) を使う場合は同じ区間の長さを見せる。メトロ図の乗換に相当するのはレーンをまたぐ引き継ぎとする。まず平面で読めるか試す。

**確認**　再送を件数に重ねず、観測が途切れた時間を作業時間に算入しない。担当別表示のために Task node を別の親に移さない。

### 型付きエッジの凡例と接続表現

**現状**　[接点](../../beta/src/shared/edge_port.ts)、[経路](../../beta/src/shared/edge_route.ts)、詳細情報と実体化（`beta/src/shared/edge_details.ts`） がある。エッジそのものからも実体化先からも根拠を読める。

**提案**　種類からラベル・矢印・線種を選ぶ関数を一本にし、画面・凡例・表・出力がその結果を読む。色は既存の役割に従う。集約した線は元の線を参照し、根拠が複数あれば選べるようにする。経路計算は既存を使い、混線が残る例だけ [ELK.js](https://github.com/kieler/elkjs) と比較する。

**確認**　反対向きの 2 本が同じ意味に見えないこと。集約を解いた後も根拠へ戻れ、実体化した詳細を二重に編集する入口がないこと。

### 同じデータを複数のビューで見せる

**現状**　[Surface View](../../beta/src/shared/surface_layout.ts) の切替と [表の描画](../../beta/src/rendering/tabular_paint.ts) がある。表示の切替と複数の比較表示の同期は別の課題。

**提案**　同一 map なら一つの読み取り結果に対し、選択した対象とフィルタだけを共有する。図は位置、一覧は並び順、時間軸は範囲を各自で持つ。俯瞰には書き出しのサムネイルを使い、操作対象だけを描画する。別 map の比較では名前の一致で勝手に選択を同期しない。

**確認**　表から図へ移り、隠れた行なら必要な範囲だけを開く。元の表示に戻るとカメラと選択が戻り、比較しただけで保存や同期が発生しない。

### マップ上の集計とクラスタ表示

**現状**　[Σ の評価](../../beta/src/shared/derived_values.ts) は子、子孫、指定方向の関係先について合計・件数・最大・最小を計算できる。属性の集計とコミュニティ検出は別の計算になる。

**提案**　縮約はまず既存の親子構造を使う。関係の密度で分ける必要がある場合だけ [Graphology の Louvain](https://graphology.github.io/standard-library/communities-louvain.html) を比較する。次数と群別の分布は同じ集計結果を表・小さな図に渡す。[Apache ECharts](https://echarts.apache.org/handbook/en/concepts/dataset/) は複数系列を比較する場合の出力候補。node ごとの起動は避ける。

**確認**　フィルタ前の合計と表示中の小計を区別し、元データで照合する。検出した群は一時表示に限り、元の親子や scope を変更しない。乱数と入力順を固定して再現性も調べる。

## 操作とナビゲーション

### フィルタと近傍だけの表示

**現状**　[evaluateViewFilter](../../beta/src/shared/view_filter.ts) は node とエッジの集合を返す。[DirectSelection](../../beta/src/rendering/direct_selection.ts) は強調が有効なときに見える線から近傍を作る。強調が無効なときに candidates を呼ぶと全 node が候補になる。

**提案**　隣接先を求める部分を強調の on/off から分離し、同じ端点から強調、近傍だけの表示、方向キーで移る候補、表の行を求める。絞り込むたびに近傍が縮まないよう、起点は通常フィルタ適用後・近傍限定前に固定する。ホバーのためにデータベースを読みに行かない。

**確認**　起点を残して孤立を表せること。複数の線、非表示の線、折り畳んだ相手、強調オフを試す。解除で元のフィルタと配置に戻る。

### ホバー時の強調と詳細パネル

**現状**　[node の詳細](../../beta/src/shared/node_details_preview.ts) と エッジの詳細（`resolveEdgeDetailsPreview`） を [Viewer](../../beta/src/browser/viewer.ts) がホバーで表示する。12 月 21 日の一覧から進んだ箇所。

**提案**　ホバーは仮の対象、クリックとキー操作は固定した対象として同じ詳細を参照する。関係先の強調は近傍を再利用する。流れの再生には Agent Network の線上の移動を使い、観測された通信と説明用のアニメーションを区別する。

**確認**　ポインタを横切らせても別の本文が残らず、仮の対象が選択を上書きしない。動きを減らす設定でも向きと最後の状態を読める。

### スコープ遷移と段階的な掘り下げ

**現状**　[scope 遷移](../03_Spec/Scope_Transition.md)、[Progressive Navigation](../../beta/src/shared/pn_layout.ts)、[ホーム](../../beta/src/browser/home.ts) がある。

**提案**　[C4](https://c4model.com/diagrams) のように概要から詳細へ進む構成を、既存の scope と参照で記述する。構成図の要素、検索結果、パンくず、表の行は同じ移動処理を呼ぶ。説明用 Mermaid はその入口の出力に使う。抽象度を変える目的で自動的に scope を作らない。

**確認**　概要からコードまたは定理まで進み、戻ったとき元の選択・折り畳み・カメラを復元する。未読込の scope は移動先に必要な部分だけを読む。

### 履歴と差分の可視化

**現状**　[MCP の readChanges](../../beta/src/node/mcp_service.ts) に版の位置、続き、再取得の信号がある。[差分処理](../../beta/src/shared/map_changes.ts) は変更前後を扱える。公開される変更だけでは再構成できない場合がある。

**提案**　基準版とそこからの確定差分を読み取り専用で重ねる。追加・削除・変更を図で示し、同じ差分から時間軸と比較表を出す。文章内の違いに限り [jsdiff](https://github.com/kpdecker/jsdiff) を比較する。再生は表示中の状態に限定し、毎フレーム保存履歴を読み直さない。

**確認**　途中の版が欠けたら基準版を取り直す。取れない区間は空白で示す。基準からの順再生が対象時点の保存内容と合い、現在の map、Undo、同期を変えない。

### レビューと変更案の比較・注釈

**現状**　[Viewer の reviewAccept](../../beta/src/browser/viewer.ts) は選択肢を採用済みにする。[注釈の記録](../../beta/src/cutover/annotation/record.ts) もある。任意の変更案を安全に適用する機能とは役割が異なる。

**提案**　同じ基準版に対する案ごとの差分だけを持ち、履歴の比較表示を再利用する。注釈を対象と版に対応させ、AI agent には選択範囲、根拠、注釈と必要な変更だけを返す。採用時に変更前の値を照合して既存の Command に変換する。

**確認**　比較中の編集で基準がずれたら、競合箇所だけ再比較する。却下で正本は変わらず、承認した部分だけが反映される。座標を変えても注釈が別の対象に付かない。

### ノードとエッジの編集操作

**現状**　[複数選択の処理](../../beta/src/browser/viewer_delta_selection.ts)、[端点変更](../../beta/src/browser/edge_adapters/graphlink_endpoint_edit.ts)、[操作の要件](../../.kiro/specs/rapid-persistence-redesign/operation-algebra-requirements.md) がある。React Flow は依存一覧にあるが本体の編集を担っていない。

**提案**　キー、右クリック、Progressive Navigation、[Pointer Events](https://developer.mozilla.org/en-US/docs/Web/API/Pointer_events) によるドラッグを同じ操作へつなぐ。選択中の対象と実行条件から出せる操作を求める。[React Flow](https://reactflow.dev/learn/concepts/adding-interactivity) は接続・選択の比較対象に留める。第二の座標、選択、Undo を同期する費用が大きい。

**確認**　親と子を同時に選んだ移動、端点の付け替え、キャンセル、Undo を各入口から試す。確定後の差分が同じで、常設の編集ボタンを増やさない。

## データと AI 連携

### AI が操作する中間表現とコマンド

**現状**　[formatMindmap](../../beta/src/node/mindmap_output.ts)、[MCP の入口](../../beta/src/node/mcp_server.ts)、[Command](../03_Spec/Command_Language.md) がある。保存と検査の正本は [Neo4j](../03_Spec/Database_Spec.md)。

**提案**　同じ範囲・版の読み取りから、人には HTML と図、AI agent には既存の Mindmap Format や構造化した結果を返す。書き込みは既存の作成・更新・削除の検証に通す。[TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk) は通信を担当する。図ごとに AI 操作用の言語を定義しない。

**確認**　図で選んだ対象を AI agent が同じ範囲で読めること。表示の省略による情報の欠落は明示する。古い版からの変更を現行の競合判定で検出する。

### AI によるマップ生成と取り込み

**現状**　[Flash の下書き](../../beta/src/node/flash_ingest.ts) と [Blueprint の取り込み](../../beta/src/node/blueprint_importer.ts) がある。文書の分解、関係の推測、確定を分けられる。

**提案**　文章は既存の Flash、コードは [Graphify の graph.json](https://github.com/Graphify-Labs/graphify)、構文上の依存を厳密に拾う場合は [Tree-sitter](https://github.com/tree-sitter/tree-sitter) などから取り込む。出典、元の要素、版、関係の向き、根拠、推定か明記かを対応させて比較へ渡す。字面から推定した外部キーは承認するまで実際の制約として扱わない。

**確認**　同じ入力を二度取り込んでも同じ対象が増えない。更新で人の追記を消さず、元ファイルから消えたものは削除候補として示す。解析するファイルの範囲と外部送信の有無を取り込み前に限定する。

### Obsidian Vault 連携

**現状**　[Vault の読み込み](../../beta/src/node/vault_importer.ts) は Markdown ファイルを選び、相対パスを保持する。[監視](../../beta/src/node/vault_watch.ts) と [書き出し](../../beta/src/node/vault_exporter.ts) がある。Canvas の各要素への対応は別に要る。

**提案**　[JSON Canvas 1.0](https://jsoncanvas.org/spec/1.0/) の file は既存ノートを参照し、text は本文、link は外部参照、group は配置上のまとまりとして読む。矢印の両端と座標を保存対象の意味から切り離す。原文を開くときは [Obsidian URI](https://help.obsidian.md/Extending+Obsidian/Obsidian+URI)、ノート側で行う操作には [公式 CLI](https://help.obsidian.md/cli) を使う。最初は Canvas を読み取り専用にする。

**確認**　同名別フォルダ、同じノートを指す二つのカード、移動、未解決リンクを試す。ノートを複製せずに表示位置を区別でき、監視と書き出しが反響しないことを確認してから往復を検討する。

### Neo4j の決定論的クエリと推論

**現状**　[読み取りの入口](../../beta/src/node/mcp_cypher_read.ts) と [受け付ける構文・欄の制限](../../beta/src/node/neo4j_store/mcp_cypher.ts) がある。MCP から自由にすべての関係をたどれるわけではない。

**提案**　AI agent は対象・操作・条件を選び、許可済みの問い合わせに [パラメータ](https://neo4j.com/docs/cypher-manual/current/syntax/parameters/) を渡す。対応外の関係は既存の読み取り経路で取得可能な範囲に限る。件数や合計は Σ、経路や閉路は依存の計算を使う。規則から得た関係には入力と規則の版を付け、採用時だけ [既存の書き戻し処理](../../beta/src/node/record_store/bands.ts) に渡す。

**確認**　同じ版・条件・規則から同じ結果が出ること。根拠が消えれば再評価する。未対応の問い合わせや件数の上限を「該当なし」と取り違えない。

### 索引とマップ横断検索

**現状**　[ホーム](../../beta/src/browser/home.ts) は map 名とタグを検索する。[MCP の search](../../beta/src/node/mcp_service.ts) は対象 map の node.text も調べる。今の走査をキー入力のたびに繰り返すと map 数に応じて重くなる。

**提案**　検索条件、権限、結果の並び、ページ送り、移動先を共通にする。現在の部分一致を残し、[Neo4j の全文索引](https://neo4j.com/docs/cypher-manual/current/indexes/search-indexes/full-text-indexes/) は日本語で再現率を確認した上でサーバー側の候補抽出に使う。[PageIndex](https://github.com/VectifyAI/PageIndex) の文書の木は外部の長文だけに使い、map 内は既存の scope をたどる。[CodeGraph](https://github.com/colbymchenry/codegraph) はコード側に索引があるときの参照先とする。

**確認**　日本語の部分一致、同名の別 map、非公開範囲、直前に更新した文言を照合する。検索のために未使用の map をすべて開かず、結果から対象へ直接戻れること。

### 数学研究のマップ（Lean の依存グラフ）

**現状**　[数式描画](../../beta/src/rendering/mathjax_svg.ts) と [依存の配置要件](../../.kiro/specs/dag-view/requirements.md) を使える。表示だけでは Lean の検査結果は分からない。

**提案**　[Lean Atlas](https://github.com/NyxFoundation/lean-atlas) の `lake exe atlas graph-data --output graph.json --pretty` で宣言単位の依存を取り出す。プロジェクトと完全修飾名で照合し、版・参照元を別に扱う。モジュール単位なら [import-graph](https://github.com/leanprover-community/import-graph) を使う。図と表は Rank-flow と共有し、編集・検査は [Lean 4 の VS Code 拡張](https://github.com/leanprover/vscode-lean4) に戻す。

**確認**　小さな Lean プロジェクトで定義・補題・定理を選び、元の宣言、依存方向、検査結果を照合する。名前変更や未検査を証明済みと表示しない。出力形式やツールチェーンとの互換性は未検証。

## エージェントの可観測性

### Agent Orrery マップ

**現状**　[Agent Network](../../.kiro/specs/agent-orrery-map/agent-network.md) は一時的な Disperse で、[NetworkProjection](../../beta/src/browser/orrery_projection.ts) が履歴と通信を表示用に組み立てる。[観測契約](../../beta/src/shared/orrery_seam_interface.ts) を使える。

**提案**　同じ観測から、関係を図、引き継ぎを Lane、判断待ちを一覧、本文を読む表示へ渡す。Task node との対応が明らかな場合だけ、目的、完了条件、到達した点、止まっている理由を併記する。時刻・親子関係が取れる処理は [OpenTelemetry の span](https://opentelemetry.io/docs/concepts/signals/traces/) に合わせて読み、入れ子の時間分析だけ [speedscope の形式](https://github.com/jlfwong/speedscope/wiki/Importing-from-custom-sources) に出す。並行した処理は別の列に分ける。

**確認**　再接続時の重複、判断待ち、端末だけの切断、返信の前後を試す。通信から思考時間や進捗率を推定しない。表示を閉じても map に観測内容が残らない。[公開境界](../06_Operations/Decision_Pool.md#2026-12-24-002) に従い、実行中のプロセスや端末を操作する部分は分ける。

## 実装順と判断基準

| 順番 | 一度の操作で確かめること | 増やさずに済む実装 |
|---|---|---|
| SA1 対象と出力 | 選択 → 近傍に限定 → 表で確認 → 図に戻る → SVG・HTML で持ち出す。画像を含む例も試す | 表専用の検索、出力専用の配置、別の選択状態 |
| SA2 依存と配置 | Lean とコードの異なる入力で、同じ前提・後続の操作と Rank-flow を使う。閉路と深い入力を先に試す | 分野別のエディタ、重複したグラフ計算、余分な永続モデル |
| SA3 差分と取り込み | 基準版から変更を比較し、明記された関係と推定を分け、選んだ部分だけを適用する。Canvas の参照も同じ手順で扱う | 取り込み元ごとの競合処理、別履歴、独自 Undo |
| SA4 観測と検索 | 検索から対象に戻り、担当、引き継ぎ、判断待ちと根拠を確認する。観測だけなら書き込みなしで閉じる | 観測先ごとの画面、状態の二重保存、独立した進行ボード |
| SA5 性能と表現 | SA1 から取り続けた計測と読みにくい実例を基に、描画方式、クラスタ、図形の追加を個別に判定する | 常設の複数描画器、無条件の GPU 移行、使わないライブラリ |

**新しい依存を入れる条件。** 初回は Beta の [既存依存](../../beta/package.json) と純関数を優先する。次の入力を足すときに変えるのは読み込みと出典の対応、次の表示を足すときに変えるのは配置か描画だけにする。二つ目の利用例で違いが判明してから共通部分を切り出す。汎用プラグイン登録機構、新しい常駐サーバー、表示用の別データベースは先に作らない。

**費用の見方。** 同じ修正が図・表・出力の何か所に必要か、読み込み時の追加容量、変更 1 件で触る範囲、壊れたときに使えなくなる機能を記録する。追加ライブラリを比較するときは配布条件、更新頻度、データ送信、オフライン利用、取り外す際に戻せる形式も確認する。本稿は採用やライセンス審査の完了を意味しない。
