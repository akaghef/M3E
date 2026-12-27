# 第1便: 保存スキーマの突き合わせと Neo4j 実機確認

2026-11-17。担当 DeftHubble、親 BlueHubble。判定・仕様決定は親が持つ。本書は調査結果と提案である。

パスの基準はリポジトリ root。コード基準は `8ef5d465b17613d4517238192ed8990dec7c6c93`（profile と Role / Actor Instance / session、agent node の対応を整理した時点）。作業枝 `exp/DeftHubble` は第1便の報告と再現資料のみを追加する枝。

対象は `beta/src` の保存コード、指定された設計文書、使い捨て Neo4j。個人 workspace と退避コピーは開いていない。既存の仕様・製品コード・Final・共有枝は変更していない。以下の「コードから読んだ」は実行確認を含まず、「推測」は具体的な失敗場面の推論である。

## 先に親へ返す問題

**ZA1 — コードから読んだ／実測。** DA21 の Connection を端点にする要件は、`record-schema.md` 6節の relationship だけの表現では成立しない。Neo4j は relationship を始点にする CREATE を型エラーで拒否した。Connection を node にする表現では、Connection 間の接続を実際に作れた。物理表現の選択が必要。

**ZA2 — コードから読んだ。** post-migration-spec 3節は現行保存値を網羅していない。特に broken alias の `isBroken` / `targetSnapshotLabel`、注釈の本文・書体・透明度、型定義に無い field が未整理。3.5 の `x:y` 必須規則は、現在の書き手が作る `tags` / `aliases` / `kind` / `vault` と両立しない。

**ZA3 — 実測。** 単一 property の索引付き文字列は、この instance の RANGE で ASCII 8,164 byte、TEXT で32,766 byteまで作成できた。「約8 KB／32 KB」は安全な入力上限をそのまま意味しない。RANGE の次の1文字は property value size 8,176 として拒否された。

**ZA4 — 実測。** heap最大2 GiB、page cache 512 MiB、transaction全体上限1 GiBで、10万 node＋10万 relationship の単一transactionは1.939秒で確定。25万組は2.778秒でメモリ制限により拒否された。25万nodeだけのrollback試験は成功しており、node件数だけではtransactionの大きさを決められない。

**ZA5 — コードから読んだ。** 現 `beta/src` の全体保存の直接呼び出しは `saveToSqlite*` 22箇所、別途 duplicate / rename の全JSON SQLが2箇所ある。「約60」は旧棚卸しの分類行数であり、この22箇所の件数ではない。MCP と Flash job は既に Command を通る。下記で入口と保存箇所を区別した。

## A. 仕様とコードの突き合わせ

### 保存値の調査方法と範囲

**コードから読んだ。** `beta/src` 全259ファイルを対象に、`state_json` の INSERT / UPDATE、`saveToSqlite*` / `saveToFile`、cloud の file / Supabase書込み、HTTP全状態送信を検索した。保存の本体は `rapid_mvp.ts:1481` / `:1511`、Command側は `map_commit.ts:176`。`toJSON` は `rapid_mvp.ts:826` の全状態複製で、`fromJSON` は `:830` で入力を複製し、node / GraphLink を spread して正規化する。このため型定義の欄だけを列挙しても保存形は閉じない。

### 実際に書く欄と3節の対応

以下はすべて **コードから読んだ**。型宣言だけを根拠にしていない。「概括のみ」は広い日本語の欄に含め得るが、移行で使う具体的なfield対応が定まっていない状態。

| 保存場所・実際の欄 | 実際の生成／変更箇所 | 仕様3節の対応・不足 |
|---|---|---|
| map行 `id`、`version`、`saved_at`、`state_json` | `beta/src/node/rapid_mvp.ts:1492`、`:1501`、`:1520` | `id` は map key、stateは各レコードへ。`version` と既存 `saved_at` の移行先は3節に無い。確定の時刻は新仕様にあるが、旧保存時刻との対応は無い |
| map行 `tags`、`archived`、`pinned` | `beta/src/node/rapid_mvp.ts:1080`、`:1094`、`:1108` | 3.1のtag・archive・pinに対応 |
| map行 `source.kind`、`source.path` | `beta/src/node/rapid_mvp.ts:1121`、`:1123` | 3.1 Vaultとの結び付きに概括のみ。値をそのまま保持する形は未定 |
| state `rootId` | `beta/src/node/rapid_mvp.ts:62`、`:1440` | 3.1 `rootNodeId` に対応 |
| state `nodes`、`links`、`scopes`、`surfaces`、`annotations`、`linearNotesByScope` | 各行の書き手＋`beta/src/shared/map_changes.ts:65` | 各レコードへ対応。欠けたcollectionと空collectionの区別は第1段が保存するが、新形での扱いは3節に無い |
| state `linearTextFontScale` | `beta/src/browser/viewer.ts:2442`、`beta/src/shared/concreteness_axis.ts:195` | 3.1のlinear-text表示設定に概括のみ。「有無と位置」だけでは書体倍率を説明しない |
| state `linearPanelWidth` | `beta/src/browser/viewer.ts:15369`、`beta/src/shared/concreteness_axis.ts:194` | 同上。幅の保持を明記すべき |
| node `id`、`nodeType`、`text`、`collapsed` | `beta/src/node/rapid_mvp.ts:192`、`:232`、`beta/src/browser/viewer.ts:2732` | 3.2 key・本文・型・collapseへ対応。`folder`はscopeへ変換する決定あり |
| node `parentId`、`children` | `beta/src/node/rapid_mvp.ts:194`、`:195`、`:208`、`:545` | 3.4 edgeと兄弟順へ。削除対象ではなく構造の変換対象 |
| node `details` | `beta/src/node/vault_importer.ts:445`、`beta/src/node/rapid_mvp.ts:199` | 3.3へ。現在はstring、移行後は版番号必須なので初期版の規則が必要 |
| node `note`、`link` | `beta/src/node/rapid_mvp.ts:200`、`:202`、`beta/src/browser/viewer.ts:14514`、`:14516` | 3.2に未定と明示（IB1）。まだ移行先は決まっていない |
| node `attributes[*]` | `beta/src/node/mcp_service.ts:599`、`:604`、`beta/src/node/vault_importer.ts:126` | 3.5。keyの許容形が現状と不一致。詳細は後述 |
| node `targetNodeId`、`aliasLabel`、`access` | `beta/src/node/rapid_mvp.ts:243`、`:244`、`:245` | 3.2 aliasの説明に対応。ただし欄名を含む共通node表には出ていない |
| node `isBroken`、`targetSnapshotLabel` | `beta/src/node/rapid_mvp.ts:178`、`:179`、`beta/src/node/vault_watch.ts:334`、`:335` | **3節に無い**。消えた参照先のラベルを表示し、保存・再読込後もbroken状態を保つための値 |
| node `scopeId` | `beta/src/node/rapid_mvp.ts:236`、`beta/src/browser/viewer.ts:2734` | 3節に保持欄なし。所属を導出する方針はあるが、現コードでは `scope:<node>` のrecord keyとの対応にも使う。単純削除前に参照を振り替える必要 |
| GraphLink `id`、`sourceNodeId`、`targetNodeId`、`relationType`、`label`、`direction`、`style`、`color`、`sourcePort`、`targetPort`、`attributes` | `beta/src/node/rapid_mvp.ts:361`、`:369`、`beta/src/browser/viewer.ts:2760`、`beta/src/browser/edge_graphlink_selection_adapter.ts:160` | 3.4。端点名を変換する。colorも含める。`auto`はIB9で未承認 |
| scope `id`、`label`、`rootNodeIds`、`relationIds`、`primarySurfaceId` | `beta/src/browser/viewer.ts:2644`、`:2650` | 3.6 key・root・primarySurfaceへ。label破棄はDA26。root配列から一つへの変換は候補が複数ある場合に未定 |
| surface `id`、`scopeId`、`kind`、`layout`、`surfaceView.direction`、`surfaceView.space` | `beta/src/browser/viewer.ts:2608`、`:2655`、`:2689`、`:2701` | 3.8へ概括。IDの振り直しはIB8。directionとspaceの既存値を無変換で運ぶ必要 |
| surface `nodeViews[nodeId].x/y/flowCol/flowRow/shape` | `beta/src/browser/viewer.ts:2554`、`:2707`、`:2712` | 3.9へ対応。空値は既に省略する書き手になっている |
| pen注釈 `id`、`kind`、`scopeId`、`d`、`points[].x/y`、`stroke`、`strokeWidth` | `beta/src/browser/viewer.ts:3066` | 3.10 key・種別・scope・形状・色・太さへ概括 |
| pen注釈 `opacity` | `beta/src/browser/viewer.ts:3074` | **3.10に無い**。透明度を落とすとHighlighterが不透明になる |
| text注釈 `x`、`y`、`text`、`fill`、`fontSize`、`fontWeight`、`variant` | `beta/src/browser/viewer.ts:3204` | x/yとfillは形状・色に概括可能。**本文、書体寸法、太さ、date/label区別は具体欄が無い**。「太さ」が線幅かfontWeightかも未分離 |
| pen / text注釈 `createdAt` | `beta/src/browser/viewer.ts:3075`、`:3215` | **3節に無い**。13節の時刻非保存を注釈にも適用するか、nodeだけの決定DA2との範囲が曖昧 |
| cloud envelope `mapVersion`、Supabase `map_version` / `updated_at` | `beta/src/node/cloud_sync.ts:160`、`:346`、`:349` | **3節に無い**。独自同期revisionをworkspace通し番号に置き換えるのか、旧複製の記録として残すのか未定。確定の発行者の時刻とは同じでない |
| 任意のtop-level field、node / GraphLinkの未知field | `beta/src/node/start_viewer.ts:1103`（JSONをそのまま返す）→`:1424`、`beta/src/node/rapid_mvp.ts:831` / `:92` / `:110`、`beta/src/shared/map_changes.ts:134`、`beta/src/shared/concreteness_axis.ts:154` | **3節に汎用保持先が無い**。IB2は未定一覧にあるが3.2本文に受け皿が無い。入力で任意keyを作れるため、固定した「全部の欄名」の有限リストは成立しない |

**コードから読んだ。** attributeの内容を個別fieldと数えないのは3.5が任意key/valueの入れ物だからである。ただし3.5はkeyを `x:y` としている。現書込みは `vault_importer.ts:129` の `tags`、`:132` の `aliases`、`:147` の任意frontmatter key、`blueprint_importer.ts:485` の `kind`、`start_viewer.ts:1126` の `vault` を作る。MCPも `mcp_service.ts:602` で長さと危険名しか検査せず、接頭辞を要求しない。これらは型宣言だけの可能性ではなく書き手の生成値。

### Commandを通らない全体保存: 直接の24箇所

すべて **コードから読んだ**。22箇所の `saveToSqlite*` 呼び出しと、別SQLの2箇所。下位の同一INSERT / UPDATEを重ねて数えない。1行が複数の分岐や利用者の操作に対応しても、水増ししない。

| 呼び出し元／SQLの場所 | 入口・経路 | 保存の意味 |
|---|---|---|
| `beta/src/node/start_viewer.ts:1424` | Home import-file（JSON / Markdown） | 新mapの全体保存。任意JSON欄が入る |
| `beta/src/node/start_viewer.ts:1469` | Home import-vault | 新map全体。次の行でsourceを別UPDATE |
| `beta/src/node/start_viewer.ts:1558` | conflict backup restore | 退避のstateを現mapへ全置換 |
| `beta/src/node/start_viewer.ts:1676` | PUT linear-text | 1つのtext変更でもmap全体を書き直す |
| `beta/src/node/start_viewer.ts:1703` | DELETE linear-text | 同上 |
| `beta/src/node/start_viewer.ts:1948` | 旧Flash draft approve | draftを追加したmap全体を書き直す |
| `beta/src/node/start_viewer.ts:2306` | POST GraphLink | 線1本追加でも全体 |
| `beta/src/node/start_viewer.ts:2327` | DELETE GraphLink | 線1本削除でも全体 |
| `beta/src/node/start_viewer.ts:2725` | 全体POST、競合merge、live Vault | Markdown先行後の無条件全置換 |
| `beta/src/node/start_viewer.ts:2726` | 全体POST、競合merge、非live | revision比較付き全置換。Commandではない |
| `beta/src/node/start_viewer.ts:2763` | 全体POST、既存map、非live | 通常・force両方がここへ来る。条件付き全置換 |
| `beta/src/node/start_viewer.ts:2764` | 全体POST、新mapまたはlive Vault | UPSERT全置換 |
| `beta/src/node/start_viewer.ts:3326` | agent append-mf-h | 受信fragmentを追加した全状態 |
| `beta/src/node/start_viewer.ts:3429` | rapid/mapify-oracle | 生成と合流の後に全状態 |
| `beta/src/node/start_viewer.ts:3577` | cas/pn-generate | 非同期生成前に読んだ全状態へ追記して全置換 |
| `beta/src/node/collab.ts:465` | collaboration push、HTTP入口 `beta/src/node/start_viewer.ts:4221` | node変更を適用し検査後、全体保存 |
| `beta/src/node/vault_importer.ts:516` | Vault import、HTTP caller `beta/src/node/start_viewer.ts:2032`、watch caller `beta/src/node/vault_watch.ts:59` | Vaultから再構築した全体を保存 |
| `beta/src/node/vault_watch.ts:345` | 外部ファイル削除 | missing属性とbroken alias更新後の全体保存 |
| `beta/src/node/blueprint_importer.ts:1041` | Blueprint import、caller `beta/src/node/start_viewer.ts:2156` | 同じmapIdなら既存全体も置換 |
| `beta/src/node/rapid_mvp.ts:1012` | createMap、caller `beta/src/node/start_viewer.ts:1204` と `:345` | 初期map作成。起動時ensureMap `:3970` / `:3971` の新規分も含む |
| `beta/src/node/rapid_mvp.ts:1458` | writeScopedState、caller `beta/src/node/start_viewer.ts:2662` | 部分木置換を合成して全体保存。境界GraphLinkも削除する |
| `beta/src/node/rapid_mvp.ts:1624` | sampleの生成 | sample専用SQLiteへ保存。個人mapの更新ではないが `beta/src` の書き手 |
| `beta/src/node/rapid_mvp.ts:1028` | duplicateMap、caller `beta/src/node/start_viewer.ts:1215` | `state_json` をIDも含めて全複製INSERT |
| `beta/src/node/rapid_mvp.ts:1061` | renameMap、caller `beta/src/node/start_viewer.ts:1242` と `:336` | root textだけの変更でも全JSON UPDATE。起動時legacy移行の改名も同じ |

基礎の書込みSQLは `rapid_mvp.ts:1492`（UPSERT）と `:1520`（条件付き全UPDATE）。`map_commit.ts:176` も現段階では全JSONを書いているが、これはCommand確定の内部なので「Commandを通らない」件数から除いた。

### 全体保存を呼ぶ上流と、別保存先の全体書込み

すべて **コードから読んだ**。上表と同じ下位保存を呼ぶものは件数へ加算しない。

| 上流の場所 | 内容・下位への接続 |
|---|---|
| `beta/src/browser/viewer.ts:12782` | force、基準state無しでは全体POST。Use Localは `:12796` からforceを使う |
| `beta/src/browser/save_command.ts:60` | Commandの404で全体POSTへfallback。live Vaultもサーバが404を返す |
| `beta/src/node/start_viewer.ts:2662` | `?scope=` の部分木保存。最終的には上表の `rapid_mvp.ts:1458` |
| `beta/src/node/system_diagram_runner.ts:85` / `:310` | CLIのCommand名が付いていても、新HTTP Command envelopeではなく、操作ごとに全体POST |
| `beta/src/browser/viewer.ts:12910` | cloud pushは `currentDocSnapshot` の全体を送る |
| `beta/src/node/start_viewer.ts:4013` / `:4026` | 定期cloud pushは既定mapの全体を作り、基準時刻・版をnullで渡す |
| `beta/src/node/cloud_sync.ts:162` | file transportは既存のmap JSONを全置換 |
| `beta/src/node/cloud_sync.ts:342` | Supabase transportは `state` 全体をupsert。Commandではない |
| `beta/src/node/rapid_mvp.ts:1478` | JSON export/sampleの全体file保存。sample caller `:1623` |
| `beta/src/node/conflict_backup.ts:84` | conflict backupへmap全体をJSONで保存（正本の全置換ではない） |
| `beta/src/node/system_diagram_runner.ts:282` | 破壊操作前のJSON退避（同上） |
| `beta/src/node/vault_exporter.ts:256` | Markdown file書込み。live owner経路を一律削除するとVaultが更新されなくなる |
| `beta/src/node/backup.ts:56` / `:64` | SQLite物理複製。Commandではなくbackup |

**コードから読んだ。** map全体のstate保存ではないが、Command一本化の対象として別途残るのは `rapid_mvp.ts:1080`（tags）、`:1094`（archived）、`:1108`（pinned）、`:1123`（source）、`:1145`（map削除）、`start_viewer.ts:308`（mapId変更）、`:318`（legacy map削除）、`rapid_mvp.ts:861` 以降（DB schema変更）。これらを全体JSON保存の件数に混ぜると、移行対象を誤る。

**コードから読んだ。** MCPは `mcp_service.ts:535` → `commitMapCommand`、新Flash jobは `start_viewer.ts:195` 以降からMCPを通るので、旧63行表のMCP群をそのまま「未Command化」と数えられない。現 `beta/src/cutover` にdatabase / fileの書込み呼び出しは無く、変換・検査部品。旧棚卸しはFinal、scripts、projects、休眠、配布物も含む。この便の指定 `beta/src` 外は今回網羅調査の対象外。

### 壊れる場面と親への提案

ここでの現状・仕様引用は **コードから読んだ**、失敗場面は明示したもの以外 **推測**。仕様の採否は決めていない。

**ZA6 — Connection端点と木の定義。** 3.4はedgeもGraphLinkもnode／Connectionを端点にできる。一方4節の親子はnodeの親からnodeの子を引き、9.1はnodeへの入edgeだけを数える。edgeのsourceをConnectionにした場合、target nodeの入edgeは1本、循環も無いが、nodeだけを辿る祖先・scope所属は求められない。提案は、edgeの両端をnodeに限り、Connection端点をGraphLinkに限ること。別案はConnectionを含む木の意味・所属・削除を全て定義し直すこと。前者を推奨するが、DA21の適用範囲を親が確認する必要がある。

**ZA7 — alias参照先削除。** 現行は `rapid_mvp.ts:178` と `:739` で「消えた実体＋snapshot label」を持つbroken aliasを許す。新9.3は実在する非alias nodeを指すと読め、保持欄もない。参照先を消すと既存aliasを移せない、または表示ラベルを失う。提案は、broken aliasの保存形を明示して保持する案、参照先削除時にaliasを同時削除する案、textへ変える案を親へ比較に出す。忠実なmigrationのためには最初の案が最小。既存データの削除・変換を担当だけで決めない。

**ZA8 — scopeの無いlinear-text。** `record-schema.md` 7節は所属が解決しない `linearNotesByScope` も残す。一方新9.7は参照scopeの実在を要求する。旧キーがrootNodeIdや削除済nodeIdだったtextは、新scopeIdへ変換不能になる。提案はmigrationの隔離保持欄へ未解決の原値を残すこと。別案の架空scope作成は意味を変えるため推奨しない。削除も親の決定が必要。

**ZA9 — 破棄するroot無しscopeと未知field。** record-schema 7節のscope破棄、IB2のunknown field扱いは、post-migration-spec 3節に表現されていない。`start_viewer.ts:1103`→`:1424` は不明なfieldも保存するため、現型の既知欄だけで移すと消える。提案は旧record/key/path/valueを保持する欄を定め、意図した破棄一覧と別に照合すること。schema承認前に破棄を実装しない。

**ZA10 — detailsを読まずに描けるという条件。** 3.2はagent icon/model/役割をdetailsへ置き、3.3はmap表示にnodeとConnectionだけを要するとする。現viewerのagent表示は `viewer.ts:8271` 周辺でagent内容を参照する。agent nodeの必要なicon等まで遅延読込にすると最初の表示が欠ける。提案は「骨格はnode＋Connection、種別の表示に必要なdetailsは同時取得」と明記すること。別案の共通node側へ移す場合は最小形の決定を再確認する。

**ZA11 — attribute key規則と移行無変換。** 現書き手の接頭辞無しkeyは上述のとおり。新規則で拒否するとVault importやBlueprintの現内容を移せない。名前を自動補正すると「値は一字も変えない」方針および読むコードに反する。提案は既存keyをそのまま許容する案、変換対応表を決めて読む側も一斉変更する案。前者を推奨する。

**ZA12 — Connectionの識別。** EDGEとLINKの別typeにそれぞれ一意制約を作っても、両typeに同じIDを書けることを実測した（raw `cross_type_id`）。9.6はtypeを跨ぐ一意性を要求する。さらに端点の表現に種別が無く、node IDとConnection IDが同値なら解釈が曖昧。提案は共通ラベルのConnection nodeに一意制約を置き端点の種別を判定できる案。別案は別途ID登録とtype付き端点を持つこと。必須IDの存在はCommunityの一意制約だけでは守られず、欠けたIDのrelationship作成も成功した。

**ZA13 — scope削除と参照の一括処理。** 新5節はunscopenでscopeを削除し、9.7はlinear-text・Surface View・注釈のscope実在を要求する。5節IB19はlinear-textとSurface Viewだけ未定としており、注釈のscope再割当も必要。配置値がsurfaceを指す検査、primarySurfaceIdが当該scopeのsurfaceである検査も9節にない。他scopeのprimarySurfaceIdを設定しただけで9節を全て満たしてしまう。提案はunscopenの全付随レコードと参照の処理を一つのCommandとして明記すること。

**ZA14 — revが無いレコード。** 10.5は触ったレコードのrevをworkspace通し番号にする。3.1 map、3.9配置値、3.10注釈、3.11relationType定義、3.12接頭辞、profile表にはrev欄が無い。これらの更新の最終確定を保持できない。提案は全てにrevを付ける案、持ち主のrevに従うものをattribute同様に明示する案。どちらが意図かを親が決める必要がある。

**ZA15 — 複数レコード変更の最終状態を検査する必要。** 「触った周辺」の検査を変更1件ずつに適用すると、1 Command内で複数のreparentを行うときに中間状態や古い親だけを見て循環を見逃す。workspace単位直列化はCommand間には有効だが、1 Command内のA→B / B→Aを解決しない。提案はCommand全変更を反映した仮の関係で、変更したnodeと祖先を検査すること。全map走査は要らない。

**ZA16 — 参照削除はConnectionへ再帰する。** Connectionが他のConnectionの端点なら、node削除→接する線の削除→その線に接する線の削除が必要。9.4だけでは固定段数の削除実装で漏れる。Connection同士の参照循環も作れるので、削除範囲は訪問済集合を持つ必要がある。提案はcascadeの閉包を同一Commandに含めるか、参照元が残れば削除を拒否するかを明示すること。

**ZA17 — journal確定後の読込・再送。** 10.6はjournal追記後のengine失敗でも確定するが、次の「確定」を止めるだけ。engineが遅れたままscope GETと成功したCommandの再送を返すと、返したseqと読んだstateが食い違う。追記成功の耐久化（fsync、末尾破損の扱い）やengineの適用済位置との照合も必要。提案は反映追随までの読込・再送応答の規則を決め、journalと同じ確定番号に達した読込だけを返すこと。これは未実測の故障場面。

**ZA18 — 通知の変更node一覧だけでは足りない。** relationTypeの表示ラベルだけ変えるとnodeは一つも変わらないが線の表示が変わる。Connectionの端点変更やscope削除でも旧scope・新scope双方が影響する。11節の「編集nodeまたは祖先だけ詳細取得」では、新しい兄弟や注釈の更新を受けた木の鮮度を保証できない。提案はscope変更番号による無効化と、node以外のレコード変更・旧新scopeを通知対象に含めること。再取得の頻度は後で選べるが鮮度の意味は先に必要。

**ZA19 — 未確定Commandの保持が仕様から落ちている。** brief RQ22は再読込・通信失敗・再起動後の未確定編集保持を要求する。現 `save_command.ts:11` はメモリの変数だけで、page再読込で消える。post-migration-spec 10節も送信側の保持先・再送の寿命を規定しない。提案は既存のRQ22を新仕様へ明記し、端末に保存するCommandと基準番号の扱いを定めること。現第1段の「同ID・別内容」も `map_commit.ts:141` の既存行判定で内容比較無しに成功を返すので、新10節の規則はまだ実装されていない。

**ZA20 — ID変更とscope分割の参照照合。** 新2節のworkspaceを跨ぐ一意性に対し、現duplicateは `rapid_mvp.ts:1028` でnode/GraphLink IDをそのまま複製する。scope IDをroot IDから独立させると、linear-textキー、annotation.scopeId、surface.scopeId、primarySurfaceId、alias参照、`m3e:concreteness:*` 内のnode IDなどを同時に振り替える必要がある。前者だけ直して属性内のIDを残すとConcreteness Axisの親と順が壊れる（書込み `concreteness_axis.ts:170` / `:176`）。提案は既知の参照fieldと「任意文字列」を分けて対応表で照合し、任意の本文の文字置換はしないこと。

**ZA21 — 意図的な損失を仕様と照合に残す。** DA2/DA13の時刻・作成者、DA26のscopeラベル、DA12のnull、空配置値の省略は決定として文書にある。これ自体を新しい未決として戻さない。ただしrecord-schema 8節の「AIが作った属性9個が確定の表1行になる」は7節・IB35の「属性はそのまま移し、整理は後」と逆に読める。migrationは属性を残すのかを明記し、件数・元pathごとの意図的損失を別計数する必要がある。

## B. Neo4j実機確認

以下は、限界・推測と明記した箇所以外すべて **実測**。受入の合否は付けていない。

### 環境・再現資料

| 項目 | 使用値 |
|---|---|
| 製品 | Homebrew Neo4j 2026.10.2、`dbms.components` が Community と返した |
| Java | Homebrew neo4j launcherが指定するOpenJDK 21 |
| 接続 | Bolt `127.0.0.1:27687`、HTTP `127.0.0.1:27474`、認証off、loopbackのみ |
| 格納 | `/private/tmp/m3e-neo4j-round1-34vu7iqp/` 配下の data/logs/run/import/plugins/conf |
| heap | initial 512 MiB、max 2 GiB |
| page cache | 512 MiB |
| transaction全体上限 | 1 GiB、`db.memory.transaction.total.max=1g` |
| Node.js client | `neo4j-driver` の既存installationを使用。独自DB serverや代替APIは作っていない |
| guard | 全試験コマンドに `M3E_FORBID_LIVE_DATA=1` |

再現コードは同じreviews内の `codex-round1-neo4j.mjs`、補足は `codex-round1-extra.mjs`。全Cypher、入力の生成規則、batch数、各反復の時間、Neo4jのcodeとmessageは `codex-round1-neo4j-results.json` / `codex-round1-extra-results.json` に保存した。補足JSONの10万文字parameterだけは `{character,repeat}` に短縮してあり、scriptでは `repeat` で同じ値を再現する。

既定instanceを操作せず、空きport確認後に別設定で `neo4j console` を起動した。初回の合成木は子数647、深さ19だったため性能の正式表から除外し、停止・store削除後に修正版を空のinstanceで再実行した。以下は修正版の結果のみ。

再現時は `mktemp -d /private/tmp/m3e-neo4j-round1-XXXXXX` で新しい専用rootを作り、`conf,data,logs,run,plugins,import` をその直下に作る。confには次を設定する（`<temp>` はそのrootへ置換）。

```properties
server.default_listen_address=127.0.0.1
server.bolt.listen_address=:27687
server.http.listen_address=:27474
server.https.enabled=false
dbms.security.auth_enabled=false
server.memory.heap.initial_size=512m
server.memory.heap.max_size=2g
server.memory.pagecache.size=512m
db.memory.transaction.total.max=1g
server.directories.data=<temp>/data
server.directories.logs=<temp>/logs
server.directories.run=<temp>/run
server.directories.plugins=<temp>/plugins
server.directories.import=<temp>/import
dbms.usage_report.enabled=false
```

```sh
NEO4J_CONF=<temp>/conf M3E_FORBID_LIVE_DATA=1 /opt/homebrew/bin/neo4j console
# 別terminal、起動完了後。以下のパスはrepository root基準。
M3E_FORBID_LIVE_DATA=1 /opt/homebrew/bin/node .kiro/specs/rapid-persistence-redesign/reviews/codex-round1-neo4j.mjs /private/tmp/round1-results.json
M3E_FORBID_LIVE_DATA=1 /opt/homebrew/bin/node .kiro/specs/rapid-persistence-redesign/reviews/codex-round1-extra.mjs /private/tmp/round1-extra-results.json
```

外部のdriverを使う場合は `NEO4J_DRIVER_PATH` にinstallationの絶対パスを指定する。scriptは専用Bolt URIのみを許可する。空のinstanceで実行すること。終了はconsoleにCtrl-C。正常終了、pid file消滅、両port閉鎖を確認し、問題数0の場合にだけ専用rootを消す。

### 制約・索引・property型

| Cypher | 結果 |
|---|---|
| `CREATE CONSTRAINT rel_unique FOR ()-[r:UniqueRel]-() REQUIRE r.id IS UNIQUE` | 作成成功。重複idの追加は `Neo.ClientError.Schema.ConstraintValidationFailed` |
| `CREATE RANGE INDEX rel_index FOR ()-[r:IndexedRel]-() ON (r.id)` | 作成成功。補足 `SHOW INDEXES` でONLINEを確認 |
| `CREATE CONSTRAINT node_exists FOR (n:ExistsProbe) REQUIRE n.value IS NOT NULL` | `Neo.DatabaseError.Schema.ConstraintCreationFailed`。`Property existence constraint requires Neo4j Enterprise Edition. Note that only the first found violation is shown.` |
| `CREATE CONSTRAINT node_type FOR (n:TypeProbe) REQUIRE n.value IS :: STRING` | 同code。`Property type constraint requires Neo4j Enterprise Edition. Note that only the first found violation is shown.` |
| `CREATE (n:ValueProbe {id:1, value:123}) SET n.value=null RETURN properties(n), n.value IS NULL AS absent` | valueは消え、propertiesはidだけ、absent=true |
| `CREATE (n:NullProbe {a:null,b:0,c:false,d:""}) RETURN properties(n)` | aは存在せず、b=0/c=false/d=空文字は保持 |
| `CREATE (n:ValueProbe {value:[1,'x',true]}) RETURN n.value` | `Neo.ClientError.Statement.TypeError`。`Neo4j only supports a subset of Cypher types for storage as singleton or array properties. Please refer to section cypher/syntax/values of the manual for more details.` |
| `CREATE (n:ValueProbe {value:[1,null]}) RETURN n.value` | 同code。`Collections containing null values can not be stored in properties.` |
| `CREATE (n:ValueProbe {value:{x:'y'}}) RETURN n.value` | 同code。`Property values can only be of primitive types or arrays thereof. Encountered: Map{x -> String("y")}.` |
| `CREATE (n:ValueProbe {value:['x','y']}) RETURN n.value` | 作成成功 |
| `CREATE ()-[:UniqueRel]->() RETURN 1` | ID無しでも成功。一意制約は必須値の存在制約を兼ねない |

存在・型制約のmessage先頭に含まれるconstraint descriptorまで含む完全な文字列はraw JSONにある。異種配列・入れ子mapをJSON文字列にする設計は、このproperty制約と整合する。ただし型の接頭辞と元keyの衝突・decode規則は別途必要（推測）。

### 索引に載る長さ

`CREATE RANGE INDEX length_range FOR (n:LengthRANGE) ON (n.value)` とTEXT版を作り、`CALL db.awaitIndexes(120)` の後、parameterで同じ文字を繰り返したvalueをCREATEした。成功ごとに該当probe nodeをDELETE。1〜65,536文字を二分探索し、境界の成功・失敗を記録した。

| 索引 | 文字 | 最大成功文字数 | 最大成功UTF-8 byte | 最初に拒否した文字数 |
|---|---|---:|---:|---:|
| RANGE | `a` | 8,164 | 8,164 | 8,165 |
| RANGE | `あ` | 2,721 | 8,163 | 2,722 |
| TEXT | `a` | 32,766 | 32,766 | 32,767 |
| TEXT | `あ` | 10,922 | 32,766 | 10,923 |

RANGE ASCII境界のmessageは `22NBH: The property value size: 8176 of element id: ... is too large for the index: length_range ...`、TEXT境界はsize32767。完全なmessageはrawに保存。索引が無い文字列10万文字はCREATE成功。これは「保存文字列の上限」ではなく、この単一property索引の作成後の書込み境界である。複合索引・他の値型・索引provider別の境界は未実行。

### 合成データと100万件の分割取り込み

| 指標 | 実際の生成値 |
|---|---:|
| 対象node | 1,000,000 |
| 木を一つに結ぶ追加root node | 1 |
| 親子relationship | 1,000,000 |
| scope | 40,945 |
| scope node数の中央値／90パーセンタイル | 11 / 30 |
| 最大scope node数 | 1,141 |
| 親の子数の最大 | 646 |
| rootからの深さの最大 | 18 |

100万nodeだけの一つの木なら線は999,999本になるため、追加rootを明記した。scope sizeはrootを含む。追加rootは40,945 scopeの分布には含めない。scope境界のrootだけ `isScope=true` を保存し、所属scopeを各nodeに保存していない。

生成は乱数を使わず、1,000scopeごとにsize5/11/20/30/100/219/1,141を250/300/200/160/79/10/1個ずつ作り、最後だけ残りnode数で切る。scope間は親の最大数を645に抑えた木で結ぶ。1,141node scope内はrootの子を646個、残りはその最初の子の下へ置く。他は最大15段のchainとroot直下の子を使う。最大値を生成後に計算してrawへ保存した。

`Item.id` と `Connection.id` にnode一意制約を作成。各nodeは数値ID、短い合成text、scope root真偽を持つ。線には数値IDと数値orderを持たせた。実mapのUUID、長文details、多数attribute、journal、Command検査、通知、整列を含めた測定ではない。

| 取り込み | 1 transactionの件数 | 合計時間 |
|---|---:|---:|
| Item node 1,000,001件 | 10,000（最終1件） | 13.330秒 |
| 直接EDGE relationship 1,000,000本 | 10,000 | 17.509秒 |
| 上二つの合計 | — | 30.839秒 |
| Connection node 1,000,000件＋SOURCE/TARGET relationship 2,000,000本 | 10,000組 | 25.390秒 |
| 既存Item生成時間を足したConnection案の参考合計 | — | 38.719秒 |

Connection案は先に作った同じItemを共有して比較した。EDGEを残したまま別typeでSOURCE/TARGETを追加したため、空のengineへの独立した二回の総投入比較ではない。最後の合計は算術和で、独立したcold runの実測値ではない。各batchの所要時間はrawに全件ある。

直接線の投入:

```cypher
UNWIND $rows AS row
MATCH (p:Item {id:row.parent}), (n:Item {id:row.id})
CREATE (p)-[:EDGE {id:row.id, order:row.id}]->(n)
```

Connection nodeの投入:

```cypher
UNWIND $rows AS row
MATCH (p:Item {id:row.parent}), (n:Item {id:row.id})
CREATE (p)-[:SOURCE]->(c:Connection {id:row.id, kind:"edge", order:row.id})-[:TARGET]->(n)
```

### 一つのtransactionに入れる大きさ

最初にnodeだけをCREATEしてrollbackするprobeを実施。その後、取り込みと問い合わせを終えた同じinstanceでnodeとrelationshipの組をCREATEしてcommitした。後者のtextは128文字、root1個から各probe nodeへ1本ずつ線を作る。probeは終わるごとに1万件ずつ削除した。

| 内容 | 件数 | CREATEまたはcommitまで | 結果 |
|---|---:|---:|---|
| nodeだけ、rollback | 1,000 / 10,000 / 50,000 / 100,000 / 250,000 | 詳細はraw | すべてCREATE成功してrollback |
| node＋relationship、commit | 10,000組 | 0.098秒 | 成功 |
| node＋relationship、commit | 100,000組 | 1.939秒 | 成功 |
| node＋relationship、commit | 250,000組 | 2.778秒 | 拒否、transactionは確定しない |

拒否codeは `Neo.TransientError.General.MemoryPoolOutOfMemoryError`。message: `The allocation of an extra 4.0 MiB would use more than the limit 1.0 GiB. Currently using 1021.1 MiB. db.memory.transaction.total.max threshold reached`。

再現Cypher:

```cypher
MATCH (root:TxRoot)
UNWIND range(1,$size) AS i
CREATE (root)-[:TXEDGE {id:i,order:i}]->(:TxCommitted {id:i,text:$text})
```

**推測・提案。** この設定では1万組の分割を出発点にできる。10万組は一度成功しただけで、長い属性やCommand全体の上限を保証しない。最大成功件数の二分探索、1transactionで100万組、memory上限の変更試験は未実行。25万組失敗を最大値そのものとは呼ばない。

### scope集合の取得と循環検査

clientの `session.run` 呼出しからrecords取得までを `performance.now()` で測定。countと循環検査は31回、行の取得は11回。表の中央値とp90は最初の1回を除いた30回／10回。初回はcold cache保証が無く、queryコンパイル等を含むので別欄にした。順序を無作為化した比較ではない。

scope集合は最も近いscope rootで切り、配下の別scope rootの直前で止める。入口のnodeを親scope側にも出す処理はこの集合には含めていない。query結果件数11/30/219/1,141を実際に照合した。単にmap全体を辿って後からscopeを絞った値ではない。

| query | 直接relationship 中央値 / p90 ms | Connection node 中央値 / p90 ms |
|---|---:|---:|
| 11 node scope、count | 1.227 / 1.960 | 2.486 / 3.562 |
| 30 node scope、count | 1.064 / 1.374 | 1.747 / 2.280 |
| 219 node scope、count | 1.649 / 1.977 | 2.232 / 3.088 |
| 1,141 node scope、count | 4.495 / 5.078 | 3.951 / 5.143 |
| 11 node scope、id/textの全行 | 1.744 / 2.410 | 3.521 / 4.462 |
| 30 node scope、id/textの全行 | 1.496 / 1.742 | 1.657 / 2.086 |
| 219 node scope、id/textの全行 | 3.841 / 4.891 | 2.988 / 3.224 |
| 1,141 node scope、id/textの全行 | 10.136 / 11.302 | 8.217 / 9.775 |
| 深さ18の新しい親の祖先検査 | 1.641 / 2.544 | 1.332 / 1.995 |

11node scopeのcount初回は直接216.557ms、Connection235.904ms。循環検査初回は直接107.859ms、Connection106.803ms。循環queryは起点自身を含む19nodeを返し、移動対象=追加rootを祖先に含むためcycle=trueとなった。

直接scope集合:

```cypher
MATCH (r:Item {id:$id})
MATCH (r) ((a)-[:EDGE]->(b) WHERE NOT b.isScope){0,18} (n)
RETURN count(n) AS n
```

Connection nodeのscope集合:

```cypher
MATCH (r:Item {id:$id})
MATCH (r) ((a)-[:SOURCE]->(:Connection)-[:TARGET]->(b) WHERE NOT b.isScope){0,18} (n)
RETURN count(n) AS n
```

全行の取得はどちらもRETURNを `n.id AS id, n.text AS text` に替えた。scopeの対象IDはraw `timings[].params` にあり、生成codeからも求まる。

直接の循環検査:

```cypher
MATCH (p:Item {id:$parent})
MATCH (p)<-[:EDGE*0..18]-(ancestor)
RETURN count(ancestor) AS n,
  any(x IN collect(ancestor.id) WHERE x=$moving) AS cycle
```

Connection nodeの循環検査:

```cypher
MATCH (p:Item {id:$parent})
MATCH (p) ((b)<-[:TARGET]-(:Connection)<-[:SOURCE]-(a)){0,18} (ancestor)
RETURN count(ancestor) AS n,
  any(x IN collect(ancestor.id) WHERE x=$moving) AS cycle
```

測定では深さ上限18の合成木なので範囲を18にした。これは製品の深さを18へ制限する提案ではない。製品で同じ固定上限だけを使うと深い木の循環を見逃す。Connection queryは全 `Connection` がedgeという合成条件であり、GraphLinkも同じSOURCE/TARGETでつなぐ実装では各hopの `kind='edge'` による限定が必須。この性能値にはその追加filterや多量GraphLinkは含まれない。

**推測。** 反復順・cache・コンパイル・同じItem共有の影響があるため、大scopeでConnection案が速い数字から一般的優位を結論しない。今回の合成形状では、Connection案で集合取得と祖先検査を実行でき、warm中央値が上表の範囲に収まったことまでを確認した。

### Connectionを端点にする実測

直接のrelationshipを端点にしたCypher:

```cypher
MATCH ()-[r:EDGE {id:1}]->(), (n:Item {id:2})
CREATE (r)-[:ABOUT]->(n)
```

拒否: `Neo.ClientError.Statement.SyntaxError`、`Type mismatch: r defined with conflicting type Relationship (expected Node)`。行とcolumnを含むmessageは補足rawに保存。

Connection nodeなら次で成功:

```cypher
MATCH (a:Connection {id:1}), (b:Connection {id:2})
CREATE (a)-[:SOURCE]->(c:Connection {id:1000001,kind:"GraphLink"})-[:TARGET]->(b)
RETURN c.kind
```

最終countはItem1,000,001、直接EDGE1,000,000、Connection1,000,001（最後のGraphLink1件を含む）。百万Connectionを持つ同じdatasetで問い合わせを測り、その後にConnection端点の1件を足した。線が線の端点になる集合を大量追加した後の性能は未実行。

## 完了範囲・残る確認

第1便Aはコード調査、第1便Bは合成データ実測。実map本文、個人workspace、退避コピーは参照していない。schemaの決定、migration実装、製品テスト、通常Beta、GUI、Final、dev-beta統合・pushはこの便の対象外で未実行。

性能の追加未実行は、複合索引の長さ、最大transaction件数の特定、別memory設定、実データ相当の長文・属性・UUIDでの性能、GraphLink多数を含むConnection query、独立したcold run、移行とjournal復元のE2E。今回の実測をその代わりとは扱わない。

次の一手は、親がZA6〜ZA14のレコード形・保持規則を仕様へ反映し、Connectionの物理表現とmigrationで意図して捨てる値を確定したうえで、第2便の実装範囲を送ること。

実測の後始末: consoleへのCtrl-Cで正常終了（exit 0、Stopped）を観測し、専用port27474/27687閉鎖・専用pid file不在を確認した。問題数0でのみ使い捨てrootを削除し、不在を確認した。証拠は `codex-round1-cleanup.json`。既存Neo4jは停止していない。

`neo4j stop` と別tool呼出しからのkillはsandboxのprocess権限で拒否されたが、所有する起動consoleの終了で解消した。その時点のエラーと解消を親へORRERY Mailで報告済み。


確認: 再現script2本の `node --check`、raw JSON3本のparse、生成形状・scope取得件数・循環queryの件数、全体保存の直接22呼出しの再集計、`git diff --check` を実行した。製品コードは変更していないため製品全testは実行していない。

commitは未実行。`git add` が共有Git管理領域 `/Users/akaghef/dev/M3E/.git/worktrees/DeftHubble/index.lock` の作成で `Operation not permitted` を返した。作業file6本はこの枝の作業ツリーにあり、親へこの枝でのcommitを依頼した。共有枝への統合・pushは行わない。
