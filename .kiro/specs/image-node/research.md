# Research & Design Decisions — 画像 node

## まとめ

- 種類: 既存の仕組みへの追加（保存・同期・描画の三つにまたがる）
- 調べた時点: 2026-12-22、`dev-beta` `d726deb`
- 分かったこと:
  - 確定の経路は `store.ts` の `commitChanges` 一つに集まる。push・MCP・viewer のどれも通るので、remote の blob の検査はここに 1 か所置けば足りる。
  - 定義が record に無い拡張は、確定のときに検査されない。お金の定義は code の定数で、登録の口が無い。画像も同じ形だと、型 `blobRef` の検査が働かない。
  - 描画の作業枝では、描画器の選択は拡張が nodeType より先で、`layout: "own"` が自分の寸法を返せる。画像の描画命令と、画像が届いたときにタイルだけを描き直す仕組みは既にある。

## 調べたこと

### 組み込みの定義をどこに置くか

- 見た所: `extensions.ts`、`invariants.ts`、`store.ts` の `defsFor`、`money_card.ts`
- 分かったこと: 定義の無い拡張は「残して検査しない」（Database_Spec 10.3）。`defsFor` が workspace の定義に Command 自身の定義を足して、欄の検査と既定値の埋め込みに渡す。`invariants.ts` は record の定義だけを読む。
- 決めたこと: code の定数を `defsFor` と `invariants.ts` に足す。workspace ごとに record を登録する案は、移行が要り、登録の前後で検査の有無が分かれるので採らない。
- 確かめたこと: 通常の Beta の workspace に、nodeType が `image` の node は無い（2026-12-22、MCP の読み取り専用の query）。検査を始めても、今ある node の保存は止まらない。

### 数値の attribute

- 見た所: 全部の attribute を順に扱う箇所（`mm_exporter.ts`、`viewer.ts` の 2 か所、`mcp_service.ts`、`neo4j_store/encoding.ts`）
- 分かったこと: record は JSON の値を許すが、app の state の型は `Record<string, string>` である。文字列の関数を値に直接使うのは `mm_exporter.ts` の `escapeXml` だけだった。MCP の `patchAttributes` は文字列しか受けない。
- 決めたこと: 型は広げず、数値を書く所と読む所を `image_node.ts` の二つの関数に閉じる。型を広げる変更は、この spec の範囲を超えて viewer 全体に及ぶ。

### push と拒否

- 見た所: `sync/local.ts`、`sync/push.ts`、`sync/outbox.ts` の `settlePushResults`
- 分かったこと: remote は Command ごとに答える。拒否された Command は競合の一覧に移り、答えの無い Command は outbox に残る。拒否のうち覚えるのは CONFLICT・INVALID_STATE・INVALID_COMMAND だけである。
- 決めたこと: 送る前に blob を送るので、`BLOB_MISSING` は「どちらにも無い」ときだけに起きる。これは競合の一覧に出す。新しい状態は増やさない。

### MCP のファイルの読み方

- 見た所: `start_mcp.ts`、`mcp_server.ts`、`mcp_service.ts`
- 分かったこと: MCP の接続は stdio か loopback の HTTP で、いつも AI agent の端末で動く。`M3E_API_URL` の server は、その端末のものでも remote でもよい。
- 決めたこと: ファイルは接続の process が読み、バイト列を `/api/blobs` に送る。server がパスを受け取る案は、読んでよい範囲の設定が要り、server が別の端末にあるときに使えない。

### 画像の library

| 候補 | 形式・画素数 | 縮小版 | 配布 | 判断 |
|---|---|---|---|---|
| `sharp` 0.35.6 | 可 | 可 | macOS・Windows・Linux の実行ファイルを npm が選ぶ。Apache-2.0（中の libvips は LGPL-3.0、動的リンク） | 採用 |
| `image-size` 2.4.0 | 可 | 不可 | 純粋な JavaScript、MIT | 縮小版が作れない |
| browser で縮小する | — | 可 | 追加なし | MCP の経路で縮小版が作れず、値が送り手の申告になる |

Node 26.0.0 で `sharp` の読み込みと、PNG・JPEG・WebP の入力を確かめた。lockfile には macOS（arm64・x64）、Windows（x64）、Linux（x64）の実行ファイルが入る。 Windows（Node 24.14.0）でも、受け付けから縮小版・保存・MCP のファイルの読み取りまでを確かめた。

### 置き場の形

- git の loose object と同じ、内容のハッシュを名前にした content-addressed store。書き換えが無いので、同時の書き込み・再送・部分的な失敗のどれも、同じ内容に落ち着く。
- 保全は「無いものだけを写す」で済み、手間が新しい blob に比例する。
- Windows では、directory の fsync に書き込みのできる handle が要る。`r` で開くと EPERM になり、ファイルは置けているのに受け付けが失敗する。

## 実装中に見つけた、画像の外の事項

- bug[fixed 2026-12-22]: 描画の作業枝では、編集が選択を変えたとき（取り消し、画像の投入、貼り付け）、WebGL の選択枠が前の node に残った。場面を出し直すとき（`publishActiveWebGLScene`）に、選択の状態も渡すようにした。
- bug[fixed 2026-12-22]: 描画の作業枝は `npm run lint:deps` で 1 件落ちた（`src/rendering/tabular_paint.ts` が `src/browser/table_view.ts` を読む）。表の model は DOM に触れない純粋な関数なので、`src/shared/table_view_model.ts` に分けた。
- bug: surface を持たない map を `surface=scatter` で開くと、Disperse で落ち着いた位置が Tree の surface に保存される。最初の編集で Disperse の surface ができると、保存した位置が使われず、取り消しで node が動く。
- bug[fixed 2026-12-23]: Axial は、軸から離れる向きの行を、node の高さも兄弟の子孫も見ずに決めていた。孫のある map では、文字だけの node でも同じ場所に重なった。枝ごとに場所を取るようにした（`buildTimelineLayout`）。
- bug: 画面を SVG で組む Surface View（Lane・Radial・Axial・System・logic-chart）では、node のダブルクリックで編集が始まらない。押している間の pointer capture のため、`dblclick` の target が node ではなく `#canvas` になる。Enter と F2 では始まる。その Surface View が直接描画に移れば、描画の当たり判定で node が決まる。
- bug: Lane の見出しの node の数は、見出しの文字数に 18 px を掛けた位置に置かれ、日本語の見出しに重なる（`src/browser/lane_scene.ts`）。
- bug: Lane の文字の node は、暗い配色で白い地に白い字になる（`laneNodeInput` の地の色が `#ffffff` に固定されている）。

## ほかの作業との関係

| 作業枝 | 関係 |
|---|---|
| `render-direct-paint` | 表示の土台。`builtin_node_draw.ts` の `image` の試作（`m3e:image`・`link`）を置き換える |
| `codex/task-node` | 同じ土台に積まれている。拡張の描画器の登録の手本 |
| `codex/dag-view-impl` | 箱の寸法による重なりの解消（要件 4.2） |
| `codex/test-neo4j-guard` | 試験用 Neo4j の印。入ったあとは、印のある instance で試験する |
