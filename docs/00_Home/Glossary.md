# Glossary — M3E 用語辞書

M3E プロジェクト固有の語、および揺れがちな語を正規化する辞書。
**新しい語を skill / map / code に持ち込む前にここへ登録する**。揺れを見つけたら正規語を決めて記載する。

最終更新: 2026-12-27

---

## 運用ルール

- **正規語** を一つ決める。別表記・禁止語は **備考** に記す
- 他の正規語との関係は **関連語** に書く（横断参照）
- 実装命名（code identifier）と仕様語（spec term）が食い違う場合は両方書き、どちらを正とするか明示する
- 凍結・廃止した語は削除せず `status: deprecated` で残す（歴史追跡のため）
- 表形式: `正規語 | 意味 | 関連語 | 備考（禁止・別表記・注意事項を含む）`
- GUI の仕様・設計・レビューでは、画面を分割して確保した区画を `Pane`、他の領域の上に浮かせて表示する UI のまとまりを `Panel` と呼び分ける。既存の名称・コード識別子に含まれる `panel` は表示方式の根拠にせず、現状の表示方式を確認して記述する。

---

## 1. プロダクト構造

| 正規語 | 意味 | 関連語 | 備考 |
|---|---|---|---|
| **workspace (ws)** | 永続データ実体の単位。Neo4j 上の record・journal と、backup・同期の対象をまとめる入れ物 | map, data profile, owner | 概念階層の最上位。`ws > map > scope > node`。workspaceId を単なる表示ラベルとして使う運用は避ける |
| **map** | workspace 内で扱う 1 つの知識マップ | workspace, node, scope | （別表記）doc / document は非推奨。仕様語は `map`。実装の `docId` は互換名として残る |
| **node** | 思考要素の最小単位。`nodeType` を持つ | nodeType, edge, scope, alias | 型の定義と例は `nodeType` の項を参照 |
| **nodeType** | node の型。例: `text` / `image` / `folder` / `alias` / `agent` | node, agent | 自然言語では `node type` と表記する。例示は閉じた列挙ではない。用語としての型と、現在の保存・実装で対応する型一覧は区別する。後者は [Data Model](../03_Spec/Data_Model.md#nodetype-一覧) を参照 |
| **確度** | node が表す命題や事象が成り立つ確からしさ。保存の欄は `certainty`。`0`〜`100` の整数は百分率で、`-1` は未設定 | node, alias | すべての node が必ず持つ。alias は自分の値を持たず、参照先の実体の値を読む。証明の有無を表さない。仕様は [Database_Spec.md](../03_Spec/Database_Spec.md) 3.2 |
| **agent** | AI agent と human を合わせた上位集合。`agent = AI agent ∪ human` | nodeType, node | `agent` は node type の一例であり、agent を表す node に用いる。無修飾の agent を AI のみに限定しない |
| **Task node** | 期限・重要度・状態・担当・完了条件を持つ node。拡張 `m3e:nodeType:task` を付けた node | nodeType, タスクの一覧, agent | 3 節の計画階層の Task を map の上に置く形。順の規則、画面の語、操作は [Task_Node.md](../03_Spec/Task_Node.md) |
| **タスクの一覧** | 自分の下にある Task node を、期限の早い順か重要度の高い順に並べて描く node。拡張 `m3e:nodeType:taskList` を付けた node | Task node, nodeType | 見せ方だけを変え、木の順と親子は変えない |
| **edge** | 2つの node 間の線の総称。parent edge と relation edge を含み、選択・表示の単位として扱う | node, parent edge, relation edge, edge port | 線のレコードの形は [record-schema.md](../../.kiro/specs/rapid-persistence-redesign/record-schema.md) に従う |
| **parent edge** | 親から子への線。木の所有関係と兄弟順序を表し、一つの scope に載る | edge, node, scope, EdgeStyle | root 以外の node は入ってくる parent edge をちょうど1本持ち、parent edge は循環しない |
| **relation edge** | 木の外側の関係を表す線。`relationType`、`label`、向き、描画スタイル、port を持つ | edge, node, relationType, LinkStyle, LinkPort | 木の所有関係と兄弟順序を変えない。Tree の部分木配置には寄与せず、force 配置への寄与は Surface View の仕様に従う |
| **seam interface** | seam の**型付き契約境界**（ports and adapters の port に相当）。ファイル命名は `*_seam_interface.ts` | seam, seam contract, edge port | **`port` をこの意味で使うな**（幾何の接続点と衝突するため廃語）。`seam contract`（reads/writes/claims を宣言する yaml）とは別artifact — こちらは TypeScript の型面。spec が言う `LayoutPort` は module の通称で、その名の型は実在しない（export は `layout()` 関数）|
| **edge port** | ノード矩形上の**接続点**。`side = left / right / top / bottom` と座標を持つ幾何要素 | edge, EdgeStyle, LinkPort | 実装 `beta/src/shared/edge_port.ts` の `EdgePortSide` / `EdgePortPoint` / `EdgePorts`。`selectPorts(srcRect, dstRect, branchDirection)` が選ぶ対象。**seam port とは無関係の別概念** |
| **LinkPort** | relation edge に保存される端点指定。`auto / left / right / top / bottom` | edge port, relation edge | `edge port` をデータとして持つもの。`auto` の意味が fixed-side sanitize と齟齬あり（reconcile 対象）|
| **エッジの詳細情報** | relation edge の長い説明。実体化前は `m3e:details`、実体化後は実体化 node の `details` に置く | relation edge, 実体化 | 線とラベルのホバーで表示する。[Database_Spec 3.4](../03_Spec/Database_Spec.md#34-edge) |
| **実体化（reification）** | relation edge を代表する node を作り、エッジの拡張の欄 `node` から参照する操作 | relation edge, node, エッジの詳細情報 | 詳細情報の正本を node に移す。保存形式や木の所有関係の意味は変えない。[Database_Spec 3.4](../03_Spec/Database_Spec.md#34-edge) |
| **EdgeStyle** | parent edge の**描画スタイル**。`orthogonal / line / curve / force-link` | parent edge, LinkStyle, Surface View | `LinkStyle` は relation edge の描画スタイル（default/dashed/soft/emphasis）。[map_layout_modes.md](../03_Spec/map_layout_modes.md) の Surface View の `edge` option（型名 `SurfaceViewEdge`）は parent edge に適用する。Lane は parent edge を線として描かず、この option を持たない。Lane の relation edge は既存の経路設定に従う。実装正本は `beta/src/shared/edge_route.ts`（型名 `EdgeRouteStyle`、canon 値と一致）。`layout_port.ts` の `LayoutEdgeRoute`(elbow/bezier/straight) と `LayoutLinkRoute`(simple-bezier/orthogonal/straight) は drift で reconcile 対象 |
| **Agent Network** | 通信を観測する間だけ開く View。参加者、向き、新しい通信と履歴を表示する | Viewer, Surface View, Topology | 開閉や新着でマップの内容・配置を変更しない。[観測仕様](../../.kiro/specs/agent-orrery-map/agent-network.md) |
| **Surface View** | 同じ Topology を表示・配置する方式 | Layout, Topology, Tree, Axial, Radial, Disperse, System, Lane | 正本は `Tree / Axial / Radial / Disperse / System / Lane`。View の切替だけでは永続 Topology を変えない。`Lane` は root 直下の子 node を並行するレーンとして並べ、孫 node 間の relation edge を主線として表示する。詳細は [map_layout_modes.md](../03_Spec/map_layout_modes.md) を参照 |
| **先祖 (ancestor)** | ある node からparent edge を親方向へ辿って到達する node。親、祖父母、root を含むが、起点 node 自身は含まない | node, parent edge, 子孫, パンくず | パンくず表示は、現在位置の node に至る**先祖 chain**を root から順に表示する |
| **子孫 (descendant)** | ある node からparent edge を子方向へ1段以上辿って到達する node。起点 node 自身は含まない | node, parent edge, 先祖, 部分木 | node copy は、選択 node を根とする部分木、すなわち選択 node とその**全子孫**を複製する仕様 |
| **category chain** | Concreteness Axis の level を並べた列。3D ビュー（Concreteness Axis の表示）を、カテゴリごとにチェインで表したもの | Concreteness Axis, 先祖 | 例: 生物の分類の「界 > 門 > 綱」。列の各項が 1 つの level に当たる。先祖 chain は node の列で、別のもの。[Decision Pool 2026-12-27-013](../06_Operations/Decision_Pool.md) |
| **factor tree** | 互いに独立な因子（factor）の名前の下に、その値を並べた木 | 展開木, category chain, facet | 例: 委任 >「Device」>「Mac」。category chain は「委任 > 因子 > 値」。各因子から値を 1 つずつ選んだ組が 1 つの選択肢になる。facet（プロジェクト観点）とは別のもの。[Decision Pool 2026-12-30-002](../06_Operations/Decision_Pool.md) |
| **展開木** | factor tree の因子の順序を 1 つ決めて展開した木 | factor tree, category chain | 例: 「委任 > Device > AI agent」と「委任 > AI agent > Device」の 2 本。根から葉への 1 本の道が 1 つの選択肢になる。因子の順序が違えば category chain も違うが、葉が表す組は同じ。[Decision Pool 2026-12-30-002](../06_Operations/Decision_Pool.md) |

### ノード操作の状態と移動

| 正規語 | 意味 | 関連語 | 備考 |
|---|---|---|---|
| **Navigate** | ノードを選択し、操作対象を移す通常状態 | Edit, Grab | 会話上の略記 `navi`。方向キーは選択の移動 |
| **Edit** | 選択ノードの文字列を編集する状態 | Navigate, Grab | 方向キーは文字カーソルの移動 |
| **Grab** | 選択ノードと全子孫をつかみ、方向入力で部分木を構造移動する状態 | Navigate, Edit, node move, Dragging | 未移動の保持中も含む。TreeでM保持中に有効、解放でNavigateへ戻る。操作契約はActions_Betaを参照 |
| **Dragging** | ポインターによるノード移動中、仮位置とdrop候補を保持する内部状態 | Grab | 利用者向けのGrabと同義ではない |
| **node move** | reparentとreorderを総称する構造移動操作。選択ノードと全子孫をまとめて移動する | Grab, reparent, reorder, 子孫 | 自由配置の座標変更とは区別する |
| **reparent** | ノードの親を変更する操作 | node move, reorder | 移動する部分木の内部構造は保持 |
| **reorder** | 同じ親の下で兄弟順を変更する操作 | node move, reparent | 親と部分木の内部構造は保持 |

操作・状態遷移の正本は [Actions_Beta.md](../06_Operations/Actions_Beta.md)。Grab は2026-10-16採用の定義。単体Mの従来操作はGrabに置換し、移動元指定はMod+Mに残す。

### 1.0.1 Progressive Navigation（PN）

| 正規語 | 意味 | 関連語 | 備考 |
|---|---|---|---|
| **Progressive Navigation (PN)** | 段階的に操作項目を辿るナビゲーションUIの総称 | Surface PN, Node PN | 無修飾の `PN` はこの総称を指す |
| **Surface Progressive Navigation (Surface PN)** | Surface・表示・ツール群を辿る PN | Progressive Navigation, Node PN | 旧 `[GUI] navigation root`。実装識別子 `gui` は互換名として残す |
| **Node Progressive Navigation (Node PN)** | 選択中 node を文脈として、その node と子孫に対する操作を辿る PN | Progressive Navigation, Surface PN, node, 子孫 | node 自体の階層表示ではなく、選択 node を文脈にした操作UI。旧称は `Node Context Progressive Navigation` と `active-node PN`。実装識別子 `active-node` は互換名として残す |

| **spine** | 分散した node / alias / link 群を、人間が木または DAG として読めるようにする主骨格 | node, parent edge, scope, syntax tree, semantic graph | Rapid では主にparent edge の列として保存される。個々の node が参照関係や relation edge を持っていても、説明順序・階層・責任分解の本質を捕まえる背骨を spine と呼ぶ。Scatter などの自由配置でも、spine が決まれば木/DAG へ戻せる。表示上の線や補助関係とは混同しない |
| **folder** | 一般向け説明で scope を直感的に伝えるために使う語。実装上は nodeType の一種でもある | scope | UI/導入説明で使ってよいが、**仕様・実装の正規語は `scope`** |
| **scope** | map の対象を一枚の面で切り出したもの。見える範囲・編集範囲を制御する基本単位。parent edge はどれか一つの scope に載り、node は自分につながる parent edge が載る scope に現れる | folder, scopen, root scope, facet | M3E 固有の中核概念。一つの node は複数の scope に現れ、複数の scope の root にもなれる（同じ node の子を、scope ごとに別に持てる）。root の子が全部その scope に載る場合には部分木を囲う面になる。保存の形は [record-schema.md](../../.kiro/specs/rapid-persistence-redesign/record-schema.md) の「scope は面」に従う。（別表記・併用可）folder world |
| **alias** | 他ノードを参照する窓。実体を複製しない。実体が、正本の面とは別の面に現れる一回の出現であり、`target` が同一性を表す | node, scope, facet | 実装語は alias。（仕様語）reference。**alias→alias は禁止**。alias は子を持てる。子は、その alias が載る面での子で、参照先の実体の子ではない（[Database_Spec](../03_Spec/Database_Spec.md) 12.2） |
| **root scope** | map の最上位 scope | scope, map | |
| **scopen** | 既存 node を root とする scope を新しく作り、その node の子（と、同じ scope に載るその下）を新しい scope に載せる操作 | scope, unscopen | 動詞。（別表記）scope 化 |
| **unscopen** | scope の区切りを解除する操作 | scope, scopen | 動詞。scope だけを消し、その scope に載っていた parent edge は root の node が属する scope に載せ替える。node は残す。（別表記）非 scope 化 |
| **scope 粒度** | scope で区切るときの分量（1 scope が抱える node 数・意味範囲のサイズ感） | scope, facet | 運用判断用の軸。粒度が粗い/細かいで議論する |
| **scope bind** | 複数 scope / facet 上の表示要素を、同一の正本実体に結びつける操作または同期契約 | scope, facet, alias, relation edge | 動詞表現: `scope を bind する`。射影ではない。`parent edge` は親子構造、`alias` は参照窓、`relation edge` は非木構造の関係線、`scope bind` は同一性と更新伝播の契約として区別する |

**現時点の整理**:
- 概念階層は `ws > map > scope > node` を基準に考える
- `scope` は M3E 固有概念として前面に出す
- `folder` は一般向け説明や導入時の補助語として使う
- `scopen` / `unscopen` は scope を名詞だけでなく操作動詞としても扱う運用を明示する
- `scope bind` は別 scope / facet 間で同じ実体を共有する同期契約であり、射影とは呼ばない

### 1.0.2 Engine（思考の熱機関）

正本は [Engine.md](../01_Vision/Engine.md)。

| 正規語 | 意味 | 関連語 | 備考 |
|---|---|---|---|
| **Engine** | 思考の構造を動かす仕組みとしての M3E。温度の差を保ったまま「加熱 → 膨張 → 冷却 → 圧縮」を循環させ、構造の変化を仕事として取り出す熱機関として見る | 温度, 体積, scope | 熱機関の含意を落とさない。単なる処理系（database engine など）の意味で M3E の Engine と書かない |
| **温度** | 曖昧さ。どの選択肢に落ち着くかが定まっていない度合い。scope の面ごとに、構造から求める量 | Engine, 活動, scope | 活動の多さの意味で使わない。LLM の温度（制御量）と同じ構造の量だが、map の温度は構造から求める量。具体的な式は record schema で決める |
| **体積** | Engine の自由度。scope の面に載る node の数 | Engine, 温度, scope | |
| **活動** | node や scope がどれだけ頻繁に変更されているか。確定の履歴から求める | 温度, journal | 温度と呼ばない |

### 1.1 M3E ⇄ property graph 対応表

M3E の正規語を維持し、property graph 語彙は対応先として扱う。第三の名称を挟まない。この対応表は上記の用語定義を置き換えない。

| M3E 正規語 | property graph 語彙 | 対応 | 備考 |
|---|---|---|---|
| **node** | Node | 対応 | M3E の思考要素。Label 相当は `nodeType` で表す |
| **edge** | Relationship | 対応 | node 間の線の総称。parent edge と relation edge を含む |
| **parent edge** | Relationship | 制約付き部分集合 | 親→子を表し、tree 不変条件を満たす Relationship |
| **relation edge** | Relationship | 対応 | 木の外側の typed relation を表す Relationship |
| **scope** | Node と Relationship の範囲 | M3E 固有概念 | property graph の標準要素名へ置換しない。認知・表示・編集境界として扱う |
| **alias** | Relationship または Property | 参照表現 | alias node 自体は M3E node。target 参照は Relationship または Property として materialize できる |
| **attributes** | Property | 対応 | node / Relationship の key-value property |
| **nodeType** | Label または Property | 対応 | M3E 仕様語は `nodeType`。Neo4j Label へ materialize するか Property に置くかは adapter / schema 判断 |
| **relationType** | Relationship type または Property | 対応 | edge / Deep relation の関係種別。線のレコードでは parent edge と relation edge の双方が持つ |
| **map** | graph | 対応 | M3E の workspace 内 map。database 全体とは同一視しない |
| **workspace (ws)** | database | 類比 | 永続データ実体の入れ物。property graph runtime の database と一対一とは限らない |

## 1.5 federated semantics

| 正規語 | 意味 | 関連語 | 備考 |
|---|---|---|---|
| **canonical source** | ある durable content / assertion を復元できる一次保存先 | canonical owner, materialization | 同じ concern の copy を複数 write 可能にしない |
| **canonical owner** | ある entity / assertion / durable concern の確定権を持つ canonical source | canonical source, write authority | 同じ concern について一つだけ |
| **write authority** | canonical owner へ確定変更を適用する権限と route | canonical owner, authority root, Command | UI 上の編集可能性や alias の access 表示とは別概念 |
| **authority root** | owner と write route を明示的に設定し、子孫へ継承させる tree 上の root | scope, write authority | scope とは別概念。code field 名は未確定だが、仕様語は `authority root` とする |
| **materialization** | canonical source から再生成できる read model | canonical source, semantic graph, 射影 | Neo4j の source-owned subgraph、index、cache、context bundle を含む。**Deep → Rapid の射影とは別概念** |
| **query projection** | openCypher / ISO GQL の `RETURN` 句など、query result の列・式を選択する操作 | materialization, 射影, Semantic Command | DB query 文脈に限定して修飾する。M3E の無修飾な `射影（Deep → Rapid）` や materialization とは別概念 |
| **context projection** | task / conversation のために graph の局所 topology と属性を一時表現へ切り出す操作 | Mermaid, TOON, graph operation, materialization | LLM 会話用の修飾語付き概念。無修飾の `射影` は Deep → Rapid に限定。正本ではない |
| **graph operation** | LLM の編集意図を stable target、operation、base revision、provenance を持つ検証可能な操作へ正規化したもの | context projection, Command, write authority | Mermaid / TOON 全置換や database raw write として扱わず、Command と owner routing を通す |
| **Command** | M3E の変更要求を owner routing、base revision、provenance 付きで canonical owner へ届ける操作単位 | graph operation, write authority, Semantic Command | 生 Cypher write や database raw write ではない。intent は `assert` / `rename` / `reparent` / `bind` / `transfer` / `delete` 等 |
| **Semantic Command** | graph operation を M3E の正規 intent、target、owner、base revision、provenance へ検証済みにした Command | Command, graph operation, canonical owner | LLM output を直接 write せず、Semantic Command へ正規化してから owner adapter へ渡す |
| **source-materialized record** | 外部または局所 canonical source が所有し、Neo4j 等へ再生成可能な copy として載せた record | materialization, canonical source | source event だけが更新する |
| **M3E-owned accepted record** | M3E が owner で、proposal / validation / approval を通過した Deep entity / assertion | Deep entity, proposal journal, graph operation | activation gate 後は Neo4j canonical runtime に保存できる。source-materialized record と role を混同しない |
| **M3E Semantic Source** | M3E-owned accepted Deep entity / assertion を所有する論理 canonical source | canonical source, M3E-owned accepted record, Semantic Core | storage 製品名ではない。activation gate 後の canonical runtime 実装は Neo4j |
| **TOON context** | graph property、provenance、state、owner、revision、schema を LLM へ compact に渡す context 表現 | context projection, Mermaid, graph operation | exact grammar / version は未確定。正本または write format にしない |
| **Rapid occurrence** | Rapid 文書内の位置、表現、順序、局所文脈を持つ node occurrence | Rapid, Deep entity, entity binding | 文書内表現の canonical owner。同じ node が Deep entity を持たなくてもよい |
| **Deep entity** | 文書横断の stable identity と typed semantics を持つ entity | Deep, Rapid occurrence, entity binding | 本文を Rapid occurrence と二重所有しない |
| **entity binding** | Rapid occurrence と Deep entity の同一性または対応を結ぶ assertion | Rapid occurrence, Deep entity, scope bind | many-to-many を許す。`scope bind` は表示面間の同期契約であり別概念 |
| **referential state** | materialized record の参照解決状態 | materialization, canonical source | `resolved / indexed-only / inaccessible / stale / missing / tombstoned / unresolved`。参照不能を deletion と同一視しない |
| **journal** | 端末と remote の間で、確定した変更を確定順に push / pull するための記録 | snapshot, Recovery Gate, proposal journal | workspace ごとに一本で、remote の sequencer が `seq` を振る。Neo4j の `Commit` node に置き、状態の保存先にはしない。record の変更と `Commit` の作成は同じ Neo4j の write transaction で確定する。Undo・同期・materialization の入力となり、保持対象外の確定記録は保持条件を検証して削減する。詳細は [record-schema.md](../../.kiro/specs/rapid-persistence-redesign/record-schema.md) |
| **backup** | remote の Neo4j 全体を定期的に export して残す復旧用 artifact | journal, snapshot, Recovery Gate | export のファイルは輸送・書き出しの形式であり、database ではない。remote の復旧に使う |
| **snapshot** | ある `seq` の時点の状態を表す役割。M3E では Neo4j の状態である | journal, backup, Recovery Gate | Neo4j と別の snapshot ファイルは置かない。record のファイルは一度きりの移行入力、export、clone の配送 payload に限る。端末の復旧は remote からの clone、remote の保全は定期 export で行う |
| **store** | workspace のある一つの状態を永続して持つ record の集まり。remote の確定した状態、confirmed、working store のそれぞれが一つの store である | workspace, confirmed, working store, journal | Neo4j の中で名前で区別する（remote は workspaceId、local は `<workspaceId>:confirmed` と `<workspaceId>:working`）。コードの識別子は変えない |
| **confirmed** | remote が確定させた状態を、local が複製して持つもの。remote の journal を確定順に追記して作る | pending, working store, journal, snapshot | 置き場所は端末の Neo4j の store `<workspaceId>:confirmed`。通し番号は remote のものをそのまま使い、local は自分で確定させない。Bayou の committed write、git の `origin/main` に当たる。詳細は [local-mode-design.md](../../.kiro/specs/rapid-persistence-redesign/local-mode-design.md) |
| **pending** | local で commit したが、remote がまだ確定させていない Command | confirmed, working store, Command | Neo4j の `Outbox` node に transaction で保存する。push で remote へ送り、確定・no-op・拒否のいずれかの結果を受けると outbox から外れる（拒否は conflicts に移る）。状態ではなく Command の側を指す。Bayou の tentative write、git の未 push の commit に当たる |
| **working store** | confirmed の上に pending を順に当てた状態。viewer と MCP はここを読み書きする | confirmed, pending | 置き場所は端末の Neo4j の store `<workspaceId>:working`。pull で confirmed が進むと、pending を当て直して作り直す（git の rebase に当たる）。当たらない pending は conflicts に移る |
| **Rebuild Gate** | source-materialized recordをcanonical owner source群から再構築できることを確認するgate | canonical source, materialization, Recovery Gate | 他者が所有する正本からderived read modelを再生成するgate |
| **Recovery Gate** | M3E-owned accepted record を、端末では remote からの clone、remote では Neo4j の定期 export から復旧できることを確認する gate | snapshot, journal, backup, Rebuild Gate | 内容・権限・conflict・再送結果・世代・失効・消去状態を含む復旧を実証する |

## 1.6 RAG評価軸とconsumption mode

| 正規語 | 意味 | 関連語 | 備考 |
|---|---|---|---|
| **reachability（到達性）** | 存在する関連情報へrelation経路を辿って到達できる性質 | identity, entity binding, semantic graph | 自律モードで最優先。単なる全文検索hit率と混同しない |
| **latency** | query開始から利用可能なcontextをconsumerが得るまでの時間 | context bundle, materialization | 対話モードでは最優先。自律モードでもturn数×待ち時間としてthroughput / costへ蓄積する |
| **hop depth** | queryがrelationを何段辿るか | semantic graph, typed relation | 深いほど到達範囲は増えるが、noiseとcostも増える |
| **fan-out** | 1 hopあたりに展開する候補数 | scope, hop depth | `scope` は認知境界であり、fan-out制御装置として働く |
| **specificity（特異度）** | 取得要素が意図した対象に該当する精度 | typed relation, provenance | 偽陽性を抑える評価軸 |
| **freshness（鮮度）** | contextがどのsource revision / indexed time時点かを説明できる性質 | revision, referential state | staleをresolvedと同じ確度で扱わない |
| **reproducibility（再現性）** | 同じsource revision集合とqueryから同じ判断contextを再生成・監査できる性質 | context lockfile, journal | deterministic serializationを要求する |
| **対話モード** | 人間との対話loop内でcontextを消費するmode | latency, specificity, fan-out | 優先順は概ね latency > specificity > fan-out制御 > hop depth。materialized viewを優先する |
| **自律モード** | agentが人間の即時応答を待たず探索・実行するmode | reachability, specificity, hop depth | 優先順は概ね reachability > specificity > hop depth > latency。必要に応じlive traversalを許す |

## 1.7 layout の軸（depth / breadth）

> [!IMPORTANT]
> **layout の軸は「X / Y」ではなく「depth / breadth」で考えること。この2軸は `direction` によって X/Y のどちらに乗るかが入れ替わる。**
> ここを取り違えると、**兄弟の間隔を誤った寸法で計算して box が重なる**（2026-08-23 に up/down で実際に発生。`tree-stress-30` の目視で確認できる）。
> 座標を後から回転して辻褄を合わせてはならない。**計算時に軸を選ぶ。**

| 正規語 | 意味 | 関連語 | 備考 |
|---|---|---|---|
| **depth 軸** | 親から子へ**降りる**方向の軸。深さが進む向き | direction, Level Gap | 間隔は `Level Gap`。水平 direction では X、垂直 direction では Y に乗る |
| **breadth 軸** | **兄弟が並ぶ**方向の軸。depth 軸と直交する | direction, Node Gap, branchPortSide | 間隔は `Node Gap`。水平 direction では Y、垂直 direction では X に乗る |
| **depthExtent** | depth 軸方向の node の寸法 | depth 軸 | 水平 direction では `w`、垂直 direction では `h` |
| **breadthExtent** | breadth 軸方向の node の寸法 | breadth 軸 | 水平 direction では `h`、垂直 direction では `w`。**兄弟の詰めはこれで計算する** |
| **direction** | **depth 軸の向き**。`left/right` / `left` / `right` / `up/down` / `up` / `down` | depth 軸, breadth 軸, branchPortSide | 正本 [map_layout_modes.md](../03_Spec/map_layout_modes.md)。`left/right` と `up/down` は**両側指定**で、breadth 軸上で root の両側へ分岐する。`both` は廃語（Decision_Pool 2026-08-23-001）|
| **branchPortSide** | 各 node が breadth 軸の**どちら側**に置かれたかの結果。`left / right / up / down` | direction, edge port | layout の**出力**。edge port 選択はこれを使う。旧 `branchSide`（left/right のみ）は上下を表現できず互換目的でのみ残置 |

軸の対応:

| direction | depth 軸 | breadth 軸 | depthExtent | breadthExtent |
|---|---|---|---|---|
| `left/right` / `left` / `right` | X | Y | `w` | `h` |
| `up/down` / `up` / `down` | Y | X | `h` | `w` |

## 1.8 Content / Topology / Layout / Style

map を記述・設計する4区分。独立した保存層や固定の処理順ではなく、相互に制約を持つ観点として使う。詳細と境界は [Data Model](../03_Spec/Data_Model.md#content--topology--layout--style) を正本とする。

| 正規語 | 意味 | 関連語 | 備考 |
|---|---|---|---|
| **Content（内容）** | What is represented? — 何を情報として表現するか。情報単位・主張・意味上の関係・根拠を含む | Topology, provenance, node | 存在論的な型付けを要求しない。Content に含まれる関係を M3E の接続構造と同一視しない。node の `nodeType` 要件は別に維持する |
| **Topology（構造）** | How is it structured? — 情報をどのような要素・接続・順序・境界で組織するか | Content, node, edge, parent edge, relation edge, alias, scope, spine, Layout | Content の解釈・構造化結果。接続だけでなく scope の認知・編集境界と `children[]` の兄弟順序を含む。座標は含まない |
| **Layout（配置）** | Where is it placed? — 構造をどのように空間配置するか | Topology, Style, Surface View, depth 軸, breadth 軸 | 座標・間隔・方向・接続経路の幾何を扱う。既存 [Surface View 仕様](../03_Spec/map_layout_modes.md) を再利用する。View の切替だけでは Topology を変えない |
| **Style（視覚表現）** | How does it appear? — 各表示要素をどのように視覚表現するか | Content, Layout, EdgeStyle, LinkStyle | 色・形状・線種・書体・文字サイズ・強調など。文字の内容は Content。既存 [視覚設計方針](../04_Architecture/Visual_Design_Guidelines.md) を再利用する。描画寸法を通じて Layout を制約する |
| **パレット** | node ごとの表示色を制御する規則。agent がスクリプトで記述できる。 | node, Style, agent, フィルタ | 例：担当する agent ごとに色を変える。map ごとに付け外しでき、フィルタとは独立に GUI のチェックまたは選択で適用・解除する。[適用の要件](../../.kiro/specs/viewer-filter/requirements.md#マップごとの適用) |
| **display intent（表示目的）** | 何を先に認識し、何を比較し、どの関係を主として読ませるかという目的・要求条件 | Topology, Layout, Style, Map Manager | 第5の区分ではない。Content の忠実性と明示的な構造制約を守った上で、Topology・Layout・Style の判断を方向付ける |
| **collapse（折り畳み）** | 永続的な接続・順序・scope 境界を保ち、可視部分木を縮約する表示操作 | Topology, Layout, scope, Surface View | Topology の編集とは区別する。可視グラフ・配置入力・表示記号は変わる。collapse 状態の保存は永続 Topology の変更を意味しない。`scopen` とは別操作 |

## 2. 帯域（Band）

帯域は独立複数軸ではなく、**粒度と構造が連動する単一の進化軸**。詳細は [../01_Vision/Axes.md](../01_Vision/Axes.md)。

| 正規語 | 意味 | 関連語 | 備考 |
|---|---|---|---|
| **Flash** | 取り込みの入口。マルチモーダルの素材（テキスト/画像/音声/貼付）から Rapid を生成する（Mapify に当たる） | 昇格, Rapid | Flash のまま保存される段階は持たない。生成物は Rapid になる |
| **Rapid** | **文書 1 つ単位**の領域。syntax tree（親子・章立て・節、説明順序あり、線形化可能） | syntax tree, Flash, Deep | 現在の実装中心。Freeplane mindmap / LaTeX 章立て的 |
| **Deep** | **文書群・知識体系**の領域。semantic graph（多種エッジ、説明順序と独立、同ノードが複数経路に現れる） | semantic graph, 世界モデル, 射影 | nLab / Wikidata / mathlib4 dep 網的 |
| **昇格 (promote)** | 帯域を Deep の向きへ一段進める操作。Flash → Rapid（取り込み）と Rapid → Deep（体系化）の二つがある | Flash, Rapid, Deep, 体系化, 射影 | Deep に近いほど昇格した状態。Rapid → Deep の昇格を体系化と呼ぶ。逆向き（Deep → Rapid）は射影で、昇格を戻す操作ではない |
| **体系化** | **Rapid → Deep** への昇格。複数文書を束ねて概念網に編み上げる | Rapid, Deep, 昇格, 射影 | 射影の逆方向 |
| **射影 (projection)** | **Deep → Rapid** への変換操作。体系から特定目的の説明順序を持つ 1 文書を切り出す | Deep, Rapid, 世界モデル, 体系化, materialization | 同じ Deep から科研費/学振/JST 等を別々に射影。世界モデル=資産、射影出力=使い捨て。storage / index の derived read model は `materialization` と呼ぶ。`memory/project_projection_vision.md` 参照 |
| **syntax tree** | 親子・線形化可能・説明順序ありの木構造。Rapid の内部構造 | Rapid, semantic graph | 本文・章立て・Freeplane mindmap 的 |
| **semantic graph** | 多種エッジ・説明順序非依存の網構造。Deep の内部構造 | Deep, syntax tree | （禁止）semantic tree — tree ではなく graph。akaghef 用法でも避ける |
| **世界モデル** | Deep の到達形。射影の源泉となる資産 | Deep, 射影 | |

## 2.1 データ精錬度軸（D0〜D3）

データ精錬度は、生の観測から法則・主張へ至る一方向の変換軸。各 `Dn+1` は `Dn` からのmaterializationであり、変換規則とprovenanceを必須とする。semantic graphへ直接入れるのはD3と、目的を明示して選択されたD2だけとする。D0 / D1は原則として本文を複製せずidentity参照する。

| 正規語 | 意味 | 関連語 | 備考 |
|---|---|---|---|
| **D0（生data）** | 未集計の観測、event、raw record | D1, materialization | graphには本文を搬入せずidentity参照を基本とする |
| **D1（集計）** | D0を数え上げ、分類、正規化した集計 | D0, D2, provenance | 集計方法をprovenanceへ残す |
| **D2（傾向）** | D1から導いたpattern、傾向、比較結果 | D1, D3, specificity | graphへ入れる場合は選択理由とtransformationを必須にする |
| **D3（法則・主張）** | 検証・反証・参照の単位となる定義、法則、claim、assertion | Deep entity, typed relation | 数学ontologyで支配的な精錬度 |

## 2.5 facet（プロジェクト観点）

| 正規語 | 意味 | 関連語 | 備考 |
|---|---|---|---|
| **facet** | PJ の一側面を切り出した scope であり、かつその切り出しが**意味単位として凝集している**もの。両方の条件を満たす場合のみ facet と呼ぶ | scope, alias, 小分類 | **PJ 直下の第一階層に限定**。内部サブツリーは「小分類」として扱う。**scopen 粒度・レイアウティング規則は facet ごとに定義**、内部はそれに従う。実体は 1 箇所、他 facet からは alias で参照。（禁止）「12 スコープ」「観点スコープ」 |
| **facet 跨ぎ操作** | 複数 facet にまたがる link / alias 作成・更新 | facet, alias | サブワーカーは原則実行しない（並行書き込み race 回避）。マネージャー session が batch でまとめて行う。（別表記）cross-facet op |
| **小分類** | facet 内部の整理用サブツリー（例: `src/core/`, `src/io/`） | facet, scope | ただの scope として扱う。facet 要件（PJ 一側面 + 凝集）は課さない。親 facet の規則に従う |

初出: AlgLibMove プロジェクト（2026-04-15、[../../projects/PJ01_AlgLibMove/plan.md](../../projects/PJ01_AlgLibMove/plan.md)）
定義確定: 2026-04-16 — 「PJ の一側面 かつ 意味単位で凝集」の両立要件に合意。PJ 直下限定。内部サブツリーは小分類として別扱い。
機能追加: 2026-04-17 — facet は scopen 粒度・レイアウティング規則を定義する単位。書き込み時はその facet の規則に従うことを運用ルール化。

## 3. 計画階層（Principle → Vision → Strategy → Goal → Task）

5層で構成する。固定原則と未達ギャップを分ける。**判断は Strategy 層で行う**。task は大量になるのでテキストでプールする。

| 層 | 役割 | 置き場 | 粒度 |
|---|---|---|---|
| **Principle** | 破ってはいけない原則。当たり前になっていても守る判断基準 | `docs/01_Vision/Principle.md` | 固定・長期 |
| **Vision** | まだ埋まっていない上位ギャップ。半月単位で見直す | `docs/01_Vision/Vision.md` / `docs/00_Home/Objective.md` | 長期・未達中心 |
| **Strategy** | Vision をどう攻めるか。判断・優先度はここ | `docs/01_Vision/Strategy.md` / `docs/00_Home/Objective.md` / map `DEV/strategy/` | 中期・日次更新可 |
| **Goal** | strategy 配下の具体的な到達点 | map `DEV/strategy/<Project>/Goal` ノード | 機能単位 |
| **Task** | 実作業単位。大量。 | **テキストでプール**（`06_Operations/Todo_Pool.md` or map の text ノード） | 30分〜数時間 |

**運用**:
- Principle は頻繁に書き換えない。揺れた時の判断基準として参照する
- Vision には「原則」ではなく「未達ギャップ」を書く
- agent・人間が判断する時は **strategy 層を読む**。task は流し読み
- task は書き殴って貯める（フォーマット緩め、優先度は strategy で付ける）
- task が重要判断を含む場合は strategy に昇格、または `reviews/Qn` 起票

### 3.1 参照 ID 運用

| ID | 用途 | 安定性 | 備考 |
|---|---|---|---|
| **P1, P2, ...** | Principle の安定参照 ID | repo-wide で長期固定 | 並び替えで付け替えない |
| **V1, V2, ...** | Vision の安定参照 ID | repo-wide で長期固定 | 半月見直しでも既存 ID は維持する |
| **S1, S2, ...** | Strategy の安定参照 ID | repo-wide で長期固定 | 日次更新しても既存 ID は維持する |
| **G1, G2, ...** | Goal のローカル ID | session / board / document 単位で一貫 | 長期固定は要求しない |
| **T1, T2, ...** | Task のローカル ID | session / board / document 単位で一貫 | 長期固定は要求しない |

**運用規則**:
- `P*`, `V*`, `S*` は repo 全体で使う安定 ID とする
- `P*`, `V*`, `S*` は重要度順ではなく識別子として扱う
- 並び替えや再編集で `P*`, `V*`, `S*` の番号を付け替えない
- 廃止項目が出ても欠番を許容する
- `G*`, `T*` はセッションや task board の中で一貫していればよい
- 下位項目は、可能な限りどの `P*` / `V*` / `S*` に関係するかを明示する

### 3.2 個数ガイド

- `P*`, `V*`, `S*` は増やしすぎない。今くらいの個数感を維持する
- 目安:
  - Principle は 5〜10 個程度
  - Vision は 3〜6 個程度
  - Strategy は 10〜20 個程度
- 新しい `P*`, `V*`, `S*` を足す前に、既存項目へ統合できないかを先に検討する
- 個数が上限側に寄ってきたら、追加より統合・抽象化・重複削除を優先する

## 4. 開発プロセス

| 正規語 | 意味 | 関連語 | 備考 |
|---|---|---|---|
| **map** | M3E マップ本体（データとしてのグラフ） | canvas, viewer, graph | §1 参照 |
| **canvas** | map を agent ↔ 人間の共有ホワイトボードとして使う時の呼称 | map, reviews/Qn, Agent Status | canvas-protocol skill 参照。（禁止）whiteboard — canvas に統一 |
| **viewer** | map を描画するブラウザ UI | map, meta-panel | |
| **Pane** | 画面のレイアウトを分割して確保した区画 | Panel, viewer | M3E リポジトリでの GUI 用語法。Inspector などの役割とは独立し、分割区画として配置する場合は `Inspector pane` と呼ぶ |
| **Panel** | 他の領域の上に浮かせて表示する UI のまとまり | Pane, viewer | M3E リポジトリでの GUI 用語法。ドラッグで移動できることは必須としない。Inspector を浮かせて表示する場合は `Inspector panel` と呼ぶ |
| **フィルタ** | node と edge の可視性を制御する規則。agent がスクリプトで記述できる。 | node, edge, Layout, agent, パレット | 例：条件に合わない対象を元の位置で薄く表示する。map ごとに付け外しでき、パレットとは独立に GUI のチェックまたは選択で適用・解除する。[適用の要件](../../.kiro/specs/viewer-filter/requirements.md#マップごとの適用) |
| **実現段階** | relation edge が表す関係がどこまで実現しているかの段階（CURRENT＝動作を確認した関係、TO-BE＝採用した設計）。 | relation edge, attributes, フィルタ | 保存キーは attributes の `confidence`。 |
| **Annotation Panel** | 注釈ツール（Pen / Highlighter / Date label / Eraser / Select）の切り替えと、色・太さ・透明度の設定をまとめた Panel | Panel, Inspector, viewer | Inspector は node 情報・Node actions・Collaboration などのメタ要素を置く場所で、注釈の色・太さ・透明度は Annotation Panel に分離した |
| **viewport** | Viewer の描画面に表示される範囲。pan（表示範囲の位置）と zoom によって決まる | viewer, pan, zoom, ViewState, scope | ViewState のセッション状態として scope ごとに保持する。scope に入る時は fit-to-content にリセットし、戻る時は元の位置に復元する。map には保存せず、Cloud Sync 対象外 |
| **meta-panel** | viewer 上部の UI パネル。モード / scope / ステータス等を表示 | viewer | `beta/README.md` 記載の正式名。（別表記）メタパネル |
| **status bar** | viewer の左下にあり、現在の状態を短いテキスト（例: `Ready`、`MERGING (n/m resolved)`、warnings）で示す領域 | viewer, meta-panel | meta-panel とは別の表示領域 |
| **graph** | map の**グラフ形式**表現（node + edge の構造そのもの） | map, linear | M3E の既定ビュー。`linear` との対比で使う |
| **linear** | 同じ内容を**線形表記**（リスト・アウトライン・本文）で扱う形式 | graph, linear-text, linear-transform | tree → list の写像。編集は linear 側でもできる。（別表記）linear view |
| **linear-text** | linear 形式のテキスト実体（Markdown など） | linear, linear-transform | Obsidian/vault export の出力形。linear-transform 経由で生成 |
| **linear-transform** | graph ↔ linear の相互変換を担う変換処理または将来の delegated worker capability | linear, linear-text, Codex worker | プロバイダ経由で実行、双方向の同期を想定。（別表記）linear-agent |
| **Director** | Claude の現在の運用ロール。intent 分解、Codex handoff、dispatch、review、worktree / PR 管理を担う | Codex worker, handoff, gate | Director は product code / spec / investigation の hands-on 作業をしない |
| **Codex worker** | `codex exec` で起動される唯一の hands-on worker。実装、仕様書き、調査、検証を担う | Director, handoff, task worktree | 旧 `sub-agent` worker model を置き換える |
| **task worktree** | Codex code task ごとに作る isolated worktree | Codex worker, branch, PR | path `$HOME/dev/M3E-<task>`、branch `codex/<task>`、PR base `dev-beta` |
| **sub-agent** | deprecated: 旧 Claude Agent Teams で使っていた作業エージェント概念 | Director, Codex worker | 新規運用では使わない。Claude sub-agent worker (`manage` / `visual` / `data` / `team`) は廃止 |
| **Manager** | deprecated: 旧 devM3E オーケストレーター名 | Director | 新規運用では Claude `Director` と呼ぶ |
| **role** | deprecated: 旧 sub-agent 担当領域 (visual / data / team など) | Codex task scope | 新規運用では role branch ではなく Codex handoff scope として扱う |
| **reviews/Qn** | 判断待ちキューの個別質問ノード | decisions/, canvas, Ambiguity Pooling | `selected="yes"` で確定。略記 `Q` は会話中のみ可 |
| **decisions/** | 確定した判断のプール（reviews/ から移送） | reviews/Qn | selected が付いた Q はここへ。（同義）decision pool |
| **Agent Status** | map 上の agent / task 状態可視化ノード | Director, Codex worker, canvas | 固定パス `DEV/Agent Status`。旧 sub-agent 状態表示から移行対象 |
| **design_doc** | task ノード attribute。設計書のパスを指す | Task | `docs/03_Spec/...` 絶対/相対パス |
| **gate** | task / decision 間の依存関係。前段 done で後段解放 | Director, Codex worker | Director が監視 |
| **Ambiguity Pooling** | 曖昧点を block せず reviews/Qn に貯める方針 | reviews/Qn, canvas | canvas-protocol 規定 |

## 5. 凍結・廃止語（deprecated）

| 語 | status | 扱い | 備考 |
|---|---|---|---|
| **MVP** | deprecated (2026-04-15) | 段階論としては凍結。ドキュメントの新規記述で使わない | コード中の `RapidMvpModel` 等の命名は歴史的残滓として残る（リネームは別タスク） |

## 6. 実装命名との対応（コード ↔ 仕様）

| コード識別子 | 仕様語 | 関連語 | 備考 |
|---|---|---|---|
| `RapidMvpModel` | Rapid 帯域のデータモデル | Rapid | MVP は歴史的残滓。`RapidModel` リネームは Rule_Backlog に積む |
| `AppState` | map 全体の state スナップショット | map | |
| `docId` / `documentId` | map 識別子 | map, mapId | 実装互換名として当面残す。仕様説明では `mapId` / `map` を優先する |
| `scopeId` | scope の node id | scope | 現行 API は `scopeId`。仕様語とも一致させる |
| `workspaceId` / `wsId` | workspace の内部識別子 | workspace, wsLabel | 保存先フォルダを一意に決める内部 ID。ユーザーには基本見せない |
| `wsLabel` | workspace の表示名 | workspace, wsId | 例: `Akaghef-personal` |
| `mapId` | map の内部識別子 | map, mapLabel, mapSlug | `map_<ULID>` を正本にする |
| `mapLabel` | map の表示名 | map, mapId | 例: `開発`, `研究`, `tutorial` |
| `mapSlug` | map の固定スラッグ | map, mapId | 例: `beta-dev`, `beta-research`, `final-tutorial` |

## 6.1 データ運用軸

| 正規語 | 意味 | 関連語 | 備考 |
|---|---|---|---|
| **channel** | 実行チャネル。`beta` / `final` | beta, final | アプリ側の軸 |
| **data profile** | データの役割・安全性レベル。`personal` / `seed` / `temp` / `test` など | workspace, owner | データ運用側の軸 |
| **owner** | 誰のデータかを表す属性 | workspace, data profile | 現時点の個人運用では `akaghef` |

## 6.2 現在の標準 runtime モデル

| 項目 | 現在の標準 |
|---|---|
| owner | `akaghef` |
| data profile | `personal` |
| workspace label | `Akaghef-personal` |
| workspace id | `ws_<ULID>` |
| map id | `map_<ULID>` |
| Akaghef personal の初期 map | `開発` / `研究` |
| Akaghef personal の固定 slug | `beta-dev` / `beta-research` |
| final 配布版の初期 map | `tutorial` のみ |

**補足**:
- `ws` は DB ファイル単体ではなく、`data.sqlite`, `backups/`, `audit/`, `cloud-sync/`, `conflict-backups/` などを含む永続フォルダ単位
- `wsLabel` と `wsId` は分離する。表示名の変更で内部識別子と保存先は変えない
- `mapLabel` と `mapId` も分離する。`mapLabel` は変更可能、`mapId` は不変、`mapSlug` は固定
- `beta` / `final` は channel であり、概念上は map そのものとは別軸

## 7. サーバー・ポート

| 正規語 | ポート | 関連語 | 備考 |
|---|---|---|---|
| **beta** | 4173 | channel, final | 開発 default。agent 操作・map API は原則ここ。実装互換名としての `docId` は残りうる |
| **final** | 38482 | channel, beta | 配布・安定版確認。実装互換名としての `docId` は残りうる |

**規則**: agent は dev 作業中 `4173` を使う。`38482` を使うのは final 確認時または明示指示があった時のみ。

## 8. ファイル構成系

| 正規語 | 意味 | 関連語 | 備考 |
|---|---|---|---|
| **beta/** | 開発対象ソース | final/, channel | `final/` は本番、触らない |
| **docs/** | 設計・運用ドキュメント | daily, ADR, handoff | 日本語記述が基本 |
| **daily** | 作業日記 `docs/daily/YYMMDD.md` | docs/ | 追記のみ・改変禁止 |
| **ADR** | Architecture Decision Record `docs/09_Decisions/ADR_NNN_*.md` | docs/ | |
| **handoff** | 作業引き継ぎ文書 `docs/tasks/handoff_*.md` | docs/ | |

## 9. MDD / system 実行

MDD (Map Driven Development) で system を設計・実行・運用するための語彙。
PJ04 の用語を全体 glossary に昇格したもの。

| 正規語 | 意味 | 関連語 | 備考 |
|---|---|---|---|
| **MDD (Map Driven Development)** | map を system 設計・契約・実行観測の中心に置く開発方式 | Authoring Map, GraphSpec, Runtime Board | M3E の Vision の一つ。図は説明資料ではなく、実行契約へ compile される authoring 正本 |
| **Authoring Map** | system を設計・編集する正本 map。system diagram、contract tree、intent、prompt、schema を持つ | map, System Diagram, Contract Tree, GraphSpec | 人間と AI が編集する場所。runtime state / trace / checkpoint は直接書き戻さない |
| **System Diagram** | Authoring Map 上の外側の図。subsystem / agent / tool / router / edge の骨格を見る場所 | Authoring Map, Contract Tree, scope, edge | 人間が overview する主画面。Mermaid 風の見た目でも Mermaid source は正本ではない |
| **Contract Tree** | 各 system node の内側にある契約ツリー。input/output、prompt、schema、reads/writes、failure policy、callable-ref などを持つ | System Diagram, Contract, scope, Inner | System Diagram の node から入る詳細。AI-fill の主要な書き込み先 |
| **Contract** | node が実行可能であるための約束。最低限 `input / output / reads / writes / failure / trace id / callable-ref` を含む | Contract Tree, GraphSpec, callable-ref | contract が曖昧だと system diagram と実装・trace が対応しなくなる |
| **GraphSpec** | Authoring Map から compile された固定実行契約。map そのものではなく derived | Authoring Map, Contract, Runtime, Publish | hash を持ち、runtime に渡される。runtime 正本ではなく、map から生成される中間契約 |
| **Runtime Board** | 完成・実行中 system を運用・監視する表示空間。trace、current node、error、Qn、resume 操作を見る | Runtime, Trace Store, Thread, Run | Authoring Map を直接汚さない。最初は同じ map の別 surface / overlay、将来は publish 先の別 map も許容 |
| **Trace Store** | 実行ログの append-only 保存先。latency、token、node result、error、state snapshot 参照を持つ | Runtime Board, Thread, Run | map 正本ではない。例: `tmp/*trace*.json`、将来は NDJSON ring |
| **Runtime** | GraphSpec を受け取り、LLM / tool / LangGraph 等を実際に動かす実行層 | GraphSpec, Run, Thread, Bridge | PJ04 では独自 runtime を作らず、Python LangGraph 等を subprocess / bridge 経由で使う |
| **Run** | GraphSpec + input + provider 設定から開始される 1 回の実行 | Runtime, Thread, Trace Store | Run は Thread を生成または再開する |
| **Thread** | 1 回または resume 可能な実行系列。checkpoint chain を `thread_id` で辿る | Run, checkpoint, Runtime Board | LangGraph 的な thread と対応する |
| **Publish** | Authoring Map を GraphSpec へ固定し、Runtime Board で実行可能にする操作 | compile, GraphSpec, Authoring Map | `compile` より上位の運用語。設計から稼働対象へ送る境界 |
| **Concreteness Axis** | 通常のmapをlevel 0とする仮想z軸。`j`で奥（+1）、`k`で手前（−1）。scopeのgroupingを段階的にcollapseする | node, scope, Surface Tree, category chain | [正本](../03_Spec/Concreteness_Axis.md)。現在levelはViewState。各levelのscope境界・親子関係は既存attributesで保存し、元のlevel 0の親子関係を保持する |

**基本分離**:

- Authoring Map は編集正本
- GraphSpec は固定された実行契約
- Runtime は実行層
- Trace Store は実行記録
- Runtime Board は運用表示

```mermaid
flowchart LR
  A["Authoring Map"] -->|Publish / Compile| B["GraphSpec"]
  B --> C["Runtime"]
  C --> D["Trace Store"]
  D --> E["Runtime Board"]
  E -->|承認された変更だけ| A
```

## 10. Joint（外部連携）

Map と外部サービスの間を取り持つ層。詳細仕様は [../03_Spec/Joint_Integration_Hub.md](../03_Spec/Joint_Integration_Hub.md)。
リマインダー機能は joint の最初の応用。

| 正規語 | 意味 | 関連語 | 備考 |
|---|---|---|---|
| **joint** | Map と外部サービスを取り持つ標準アダプタ層。`fetch` / `push` / `notify` / `webhook` の 4 契約で定義 | adapter, channel, reminder | 1 service = 1 adapter。registry に動的登録。実装命名は `joint` 統一。（別表記）integration / connector は非推奨 |
| **adapter** | joint の具体実装。1 service につき 1 つ | joint | （別表記）connector / integration は非推奨 |
| **観測** | 外部のデータベースなどに溜まっている情報を M3E に取り込む動作 | 観測先, joint, D0 | 人が map を見ることは観測と呼ばず、表示と書く。構造から求める量（温度など）を得ることも観測と呼ばない |
| **観測先** | 観測の対象となる外部の情報源。例: AI agent のメールのデータベース、Orrery Telemetry の実行状態 | 観測, joint, adapter | 例示は閉じた列挙ではない |
| **channel** | joint adapter のうち **notify 系**（出口）を指す呼称。例: OS / banner / Slack / Email / Discord / LINE / Telegram / mobile push の 8 種 | joint, adapter, notify channel | reminder 設定で `channel: ["os", "slack:#x"]` 形式に使う。**§7 のリリース channel (beta/final) とは別概念**、文脈で判別 |
| **reminder** | node に紐付く trigger ベースの通知ルール。trigger kind は `absolute` / `relative` / `recurring` / `stale` / `event` / `manual` の 6 種 | nudge, channel, joint | node attribute `reminder.rules[]` に格納。1 ノードに複数 rule 可 |
| **nudge** | 強制度の弱い reminder。停滞検知（`stale` trigger）や未完成原則の起動時 prompt が代表例 | reminder | 「OS 通知より静かなチャネル（banner）優先」が既定 |
| **m3e-notify** | OS scheduler から呼ばれる小型 CLI。M3E 終了中も SQLite を read-only で開いて発火する | joint, channel, m3e-node | Plan 1（A-small）の中核実装。常駐しない |

---

## 追加したい語 / 揺れ発見時

このファイルに追記 → commit。議論が必要なら `reviews/` に Q として起票してから正規語を決める。
