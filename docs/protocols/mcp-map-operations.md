# MCPによるMap操作

Basis: DP2 / TOB-E

## 実行境界

M3E MCPは既存BetaサーバーとCoreへのアダプターである。Nodeの生成・コピー・編集・移動・Scope変更・削除とrelation edgeの作成・削除はCoreが検証して保存する。別のMap保存先やViewerは持たない。

既知の対象に対する指定済み操作はMCP Toolsを直接利用する。未決のScope粒度、親子関係とrelation edgeの選択、Layout / Styleなどの判断では、既存の[Map Manager規約](map-manager/README.md)をResources / Promptsから参照する。判断規約の参照と、独立したAgentの起動は同義ではない。

## 参加と操作

`m3e_get` でMap一覧、検索、必要な状態を取得できる。対象が既知なら `m3e_context` の `enter` で参加し、初期状態・revision・Focus・通知開始位置を取得する。Focusは一つ、購読は複数。Resourceの読み取りやメンション選択だけでは参加しない。

`m3e_create` はNode生成・部分木コピー・MF-H一括作成・画像ファイルからの画像node作成・relation edge作成、`m3e_update` は内容変更・移動・scopen / unscopen、`m3e_delete` は指定対象の削除（relation edgeのURIを指定した場合はそのrelation edgeだけ）を担う。relation edgeは同じMap内の2 Nodeを結ぶ非木の関係で、親子の所有を変えない。既存relation edgeのラベル・種別・方向・詳細情報・attribute は `m3e_update(kind="link")` で変更できる。`m3e_feedback` は5W1Hの改善記録を保存する。具体的な引数・制約はToolのSchemaを正本とする。

通常の連続操作では、取得済みのContextを利用する。Coreの確定応答を保存の根拠とし、続けて必要な操作に進む。表示上の受入や元症状の確認が必要なタスクでは、別途実画面を検証する。

## 応答・通知と Progressive Disclosure

[Progressive Disclosure](../01_Vision/Principle.md#8-progressive-disclosure) を、作成・更新・削除と購読通知に適用する。行為者への応答は確定リビジョンと操作結果を返す。作成した node・relation edge の参照や作成レシートは操作結果に含む。変更が不要だった場合は `committed: false` を返す。状態やスナップショットは `m3e_get(kind="state")` または `kind="export"` で要求する。

購読対象に確定した変更があれば、Contextごとに対象の参照とリビジョンを通知する。通知の再開位置はイベントのカーソルで管理する。書き込んだ Context は確定応答を受け取る。変更の詳細は要求時に、ジャーナル差分か指定した対象の状態を返す。

## 変更認識と競合

Codexフックは書込直前に未読通知を確認する。変更を検討して書き込みを続ける場合は、同じContextで対象の状態を読む。無関係なScopeの変更では通常の作業を停止しない。競合のエラーには、確認すべきContextのFocusと復旧操作を含める。

Scope削除時の退避先は生存する祖先から決定する。失効したFocusに対する書き込みは止め、次の対象を明示的に選び直す。通知の履歴に欠落があれば再同期を要求する。Coreも書込時点のScopeとリビジョンを検証する。

## 意味と表示の保持

MF-Hの見出しは親子構造を表す。見出しの深さ・Node数だけを理由にScopeを作らない。部分木コピーでは、対象の子孫・属性・内部参照を保持し、実体IDと内部参照だけを必要に応じて再割当てする。

明示されていない再着色、再配置、追加の分類・Scope・relation edgeを行わない。

新しく作るattributeの名前とrelation edgeの関係種別には必ず接頭辞を付ける。M3Eの組み込みは`m3e:`、定義を用意せずその場で作る名前は必ず`misc:`にする（例: `misc:mood`、`misc:uses`）。接頭辞の無い名前は新しく作らない（[DB仕様書](../03_Spec/Database_Spec.md) 3.8）。既存の意味規約・仕様は保持し、操作仕様と二重管理しない。

Scopeのコピーでは、そのScopeが所有する線形メモ・注釈・Scope定義・Surface設定・内部NodeView参照も保持する。全Mapのルートを部分木としてコピーするときは、元からあるMapルートのScope境界をfolderとして保持する。通常のMF-H見出しをScopeへ変更する処理とは区別する。

## node type と Task

`m3e_update` の `extensions: {add, remove}` は、今ある node に node type を付け外しする。`add` は版つきの名前（例 `m3e:nodeType:task@1`）、`remove` は名前で書く。外しても欄の値は残る。同じ呼び出しの `attributes` で欄の値も書け、単一の Command になる。多くの node をまとめて変えるときは `kind="batch_content"` を使う。`m3e_create(kind="node")` は `extensions` の一覧を受ける。alias には付かない。

Task（[Task_Node.md](../03_Spec/Task_Node.md)）は `m3e:nodeType:task@1` を持つ node で、欄は次の attribute に書く。形が合わない値は、書き込み全体を拒否し、何を受けるかを返す。

| attribute | 値 |
|---|---|
| `m3e:nodeType:task/status` | `open`・`in_progress`・`blocked`・`done`・`dropped`。書かなければ `open` |
| `m3e:nodeType:task/due` | `2027-01-10`（その日の終わり。サーバーの端末の時刻）か、時差つきの時刻 `2027-01-10T18:00:00+09:00` |
| `m3e:nodeType:task/priority` | 整数。0 が最も重要で、1、2、3 と下がる |
| `m3e:nodeType:task/assignee` | node の URI、またはその JSON 配列。指す先は `m3e:nodeType:agent-icon@1`（肖像と名前で描く人・AI agent）か `m3e:nodeType:agent@1` を持つ、同じ Map の node |
| `m3e:nodeType:task/doneCondition` | 文 |

先に終わるべき Task があるときは、`m3e_create(kind="link")` で、先の Task を source、待つ Task を target とする `m3e:blocks` の relation edge（direction `forward`）を作る。

`m3e_get(kind="tasks")` は、target の下の Task を一つの順で返す。順の規則は画面の一覧と同じである。

- `order`: `due`（期限の早い順。既定）か `priority`（重要度の高い順）。
- 終わった Task（`done`・`dropped`）は `include_finished: true` のときだけ、後ろに付く。件数はいつも `unfinished_total`・`finished_total`・`overdue_total` で返す。
- 途中の scope の中は、`scope_depth`（数か `all`）で入る。入らなかった scope の数は `unread_scopes`。
- 行には、期限（`due` と端末の日付 `due_date`）、期限切れか、重要度、担当、待っている Task（`waiting_on`）、完了条件、target からの場所（`place`）が入る。

画面に一覧を出すには、まとめの node に `m3e:nodeType:taskList@1` を付ける。順は `m3e:nodeType:taskList/order`（`due`・`priority`）に書く。一つの node は Task か一覧のどちらかである。

## 画像 node

画像ファイル（PNG・JPEG・WebP、15 MB まで）から画像 node を作るには、`m3e_create(kind="images", images=[{path, text?, attributes?}])` を使う。1〜100 件を、target の子の末尾へ入力順に、単一の Command で作る。`text` の既定は拡張子を除いたファイル名。木と relation edge を一度に作るときは、`kind="import_structure"` の `structure.nodes[]` に `image: {path}` を付ける。import の root は Scope になるので、画像を持てない。

`path` は、MCP の接続が動いている端末（AI agent の端末）の絶対パスである。接続がファイルを読み、画像だけを M3E へ送る。M3E のサーバーはパスを受け取らない。使えないファイルが一つでもあれば何も作らず、どのファイルかと理由を返す。

複数の親から使われる共用の Assembly は、画像 node を一つだけ作り、親ごとに relation edge を一本引く。関係種別は `m3e:consist-of`、source は親の Assembly、target は使われる Assembly、direction は `forward`。parent edge は区分の木だけに使う。

作った画像 node の画像の差し替えは、Viewer で行う。

## 現在の制限

稼働中のObsidian連携が保存を所有するMapへのMCP書込は `WRITE_UNAVAILABLE` で停止する。SQLiteとVaultをまたぐ原子的保存は未対応であり、既存ViewerのVault保存経路は変更しない。

形式と探索の引数は [Mindmap Format](../03_Spec/Mindmap_Format.md) を参照。JSON の状態取得はNode、relation edge、Scope付属データごとにページを持つ。`next_offset`、`next_link_offset`、`next_payload_offset` を各offsetへ渡して続きを取得する。単独の長文・大きな付属値には明示的な切詰め表示があり、その値の全文分割取得は未対応。省略を完全取得と解釈しない。

## Cypher の読み取り

`m3e_update(kind="batch_content")` は複数 node の本文・属性・Style・parent edge ラベルの変更を単一 Command で確定する。`command_id` を指定し、再送時は同じ識別子を使う。`kind="surface"` は Scope の優先 Surface View を保存する。`kind="scope_constraint"` は指定親の配下に対する relation edge 種別の制約を設定する。

`m3e_update(kind="batch_move")` は、`targets` に指定した同一 Map の既存 node（1〜1,000件）を、`target` で指定した共通の親の末尾へ入力順で移す。移動先ごとに一度呼び出し、各呼び出しを単一の reparent Command として確定する。いずれかの対象が無効なら全件を拒否する。`outside_scope` は全対象に適用される。操作ごとに新しい `command_id` を指定し、同じ操作の再送では同じ識別子を使う。

`m3e_context(action="enter")` で有効期限を、`m3e_get(kind="state", include_journal_position=true)` で確定済みのジャーナル位置を取得できる。`m3e_get(kind="changes", after=...)` または `enter` の `after` に最後に確認した位置を渡す。履歴が一致しない場合や差分が範囲内に収まらない場合は、応答の案内に従って継続または初期状態を取得する。Scope の付属データの `linear_note` は linear-text のワイヤー名。

`m3e_cypher` は有効な Neo4j workspace に対する読み取り専用 Tool。引数は `query`、`params`、任意の `minSeq` と `format`。既定は TOON、`format: "json"` では列名と行を構造化して返す。結果には確定順序の `seq` と、サーバーの制限で切り詰めがあったかを含める。

初回の対応範囲は、単一の `MATCH`、任意の `WHERE`、`RETURN`、任意の `ORDER BY` と `LIMIT`。`WHERE` は提供したパラメータとの `=`、`CONTAINS`、`STARTS WITH` と `AND` を扱う。`RETURN` は node の `id`、`f_text`、`f_mapId`、`f_nodeType` の列を選べる。経路では `length(p) / 2` が parent edge の本数となる。`p` はクエリで定義した経路名。

```cypher
MATCH (n:M3eNode)
WHERE n.f_text CONTAINS $term
RETURN n.f_mapId AS map, n.f_text AS text
ORDER BY text LIMIT 20
```

```cypher
MATCH p = (a:M3eNode)-[:SOURCE|TARGET*2..8]->(b:M3eNode)
WHERE a.id = $root
RETURN b.f_text AS text, length(p) / 2 AS depth
ORDER BY depth
```

経路では起点の `id` をパラメータで指定する。parent edge 1 本に `SOURCE` と `TARGET` を使うため、範囲は偶数の端点で指定する。サーバーで範囲を最大 100 parent edge、結果を最大 1,000 行・200 kB、クエリを 7 秒に制限する。利用できるデータは active store の node と、その store 内で結ばれる parent edge。対応範囲外の構文と、Neo4j 以外の workspace はエラーになる。

## クライアント別の確認

CodexではSkillとM3E専用AGENTS.mdがない新規SessionでTool発見、操作、通知、書込拒否を確認する。ChatGPT DesktopではMap / Scopeのメンション検索・選択・Resource参照から実書込まで確認する。どちらかの診断試験をもう一方の実機受入として扱わない。

メンション検索はアプリ専用Toolであり、モデルから直接使うToolと区別する。[OpenAI MCP拡張](https://developers.openai.com/plugins/build/extensions)および[Composer Mentions仕様](https://github.com/openai/mcp-extensions/blob/main/docs/spec.md#composer-at-mentions)を利用する。MCPのプロトコル世代によって購読方式が異なるため、導入済みクライアントと互換性のあるSDK・Capabilityを選ぶ。

完了条件と実際の確認結果は[α1タスク](../tasks/mcp-alpha1.md)に記録する。

## エッジの詳細情報と実体化

`m3e_create(kind="link")` と `m3e_update(kind="link")` は `details` と `attributes`（merge patch）を受ける。`details: null` または空文字で本文を消す。`import_structure` の `links[]` も `details` と `attributes` を受ける。`m3e_get(kind="state")` はエッジ URI を JSON で直接読め（この場合の既定形式も JSON）、map/scope の読み出しでは `properties: ["details", "attributes"]` で本文と属性を返す。

`m3e_create(kind="reify", target=<エッジの URI>, parent?)` は一つの Command で実体化する。返す `reified_uri` が代表する node の URI で、既に存在する場合はその node を返す。省略時の置き場は [Database_Spec 3.4](../03_Spec/Database_Spec.md#34-edge)。MCP と viewer は同じ純粋操作を使い、保存時の帯域・権限検査を共用する。

実体化済みエッジの `m3e_get` は `reified_uri` と参照先の `details` を返す。`m3e_update(kind="link", details=...)` も参照先を書き換える。`attributes` で実体化済みのエッジへ `m3e:details` を書く要求、または `m3e:relationEdge:reified/` の欄を直接書く要求は、二重の正本や参照の付け替えを防ぐため拒否する。

node の `details` は `m3e_create(kind="node")`、`m3e_update(kind="content")` と `batch_content` で設定できる。null または空で消す。alias の詳細は参照先のものなので、alias 自身への details patch は拒否する。
