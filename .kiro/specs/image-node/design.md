# Design Document — 画像 node

## 概要

画像 node は、拡張 `m3e:nodeType:image@1` を持つ node である。node が持つのは blob のハッシュ・画素数・形式だけで、バイト列は server が data directory の中の置き場（content-addressed store）に持つ。push は、Command より先に remote に無い blob を送る。pull は Command だけを受け取り、blob は描くときに取る（lazy fetch）。描画は node type の measure と draw が描画命令を返す。

作業は三つに分ける。

| 範囲 | 中身 | 土台 |
|---|---|---|
| データの経路 | 型と定義、blob の置き場、HTTP、push / pull、MCP | `dev-beta` |
| 表示と操作 | 画像 node の measure と draw、読み込み、ドロップ・貼り付け・差し替え | `render-direct-paint` に、上を合わせたもの |
| 構成の読み方 | where-used の件数の印、DAG View の箱で自分の draw を使うこと | `render-direct-paint` と `codex/dag-view-impl` が `dev-beta` に入ったもの |

### 目的

- 人は画像のファイルを落とすだけ、AI agent はファイルのパスを渡すだけで、画像 node を作れる。
- 画像の大きさと枚数が、Command・journal・push の本文・Neo4j の record の大きさに影響しない。
- 片方の端末で作った画像 node を、もう片方で pull したあとに画像つきで読める。

### 目的外

要件「対象外」に加えて、AI agent による画像の差し替え（MCP の `m3e_update`）と、参照されなくなった blob の削除は作らない。

## 境界

### この仕様が持つもの

- 拡張 `m3e:nodeType:image@1` の定義と、欄の読み書き。
- 型 `blobRef` の検査と、Command が参照する blob の求め方。
- blob の置き場、受け付け、`/api/blobs` と `/api/sync/blobs` の契約。
- 画像 node の measure と draw、画像の読み込み、ドロップ・貼り付け・差し替え。
- MCP の `m3e_create` の画像の引数。

### 持たないもの

- 段の計算、collapse と集約、矩形の重なりの解消（[DAG View](../dag-view/requirements.md)）。
- 描画の経路と共通の側（選択の枠、強調、畳んだ子の数）。使うだけで、受け持ちは変えない。例外は where-used の件数の印（要件 3.4）で、共通の側に足す。
- push / pull の確定・競合・rebase の規則。blob が無い Command を確定しないことだけを足す。

### 使ってよい依存

- `sharp`（形式と画素数の読み取り、縮小版の作成）。server だけで使い、browser の bundle に入れない。
- 既存の `RecordWorkspaceStore`、`LocalSync`、描画の作業枝の `node_draw_registry`・`paint_factory`・`scene_hit`。
- `beta/src/shared/` は Node と browser の両方から読むので、`node:` のモジュールと `sharp` を読み込まない。

### 見直しの契機

- `RecordChange` の形、または拡張の値の置き場（Database_Spec 10.3）が変わるとき。
- `PaintCommand` の `image` の形が変わるとき。
- data directory が workspace ごとでなくなるとき。

## 全体の形

```mermaid
flowchart LR
  subgraph device[端末]
    V[viewer] -->|"POST /api/blobs"| S1[server]
    A["MCP の接続"] -->|"POST /api/blobs"| S1
    S1 --> B1[("blobs/")]
    S1 --> N1[("Neo4j: hash だけ")]
  end
  subgraph remote[remote]
    S2[server] --> B2[("blobs/")]
    S2 --> N2[("Neo4j: hash だけ")]
  end
  S1 -->|"1. 無い blob を聞いて送る"| S2
  S1 -->|"2. Command"| S2
  S2 -->|"pull: Command だけ"| S1
  S2 -->|"描くときに blob"| S1
```

## ファイルの構成

base は repository root。

### 新しいファイル

| ファイル | 受け持ち |
|---|---|
| `beta/src/shared/blob_ref.ts` | `BlobRef` の形、上限、`/api/blobs` の URL |
| `beta/src/shared/image_node.ts` | 拡張の定義、欄の読み書き、枠の寸法 |
| `beta/src/shared/record_model/builtin_defs.ts` | 組み込みの定義の一覧（いまは画像だけ） |
| `beta/src/shared/record_model/blob_refs.ts` | changes が参照する blob を、型から求める |
| `beta/src/node/data_dir.ts` | data directory の解決（`start_viewer.ts` から移す） |
| `beta/src/node/blob/blob_store.ts` | blob の置き場の読み書き |
| `beta/src/node/blob/accept_image.ts` | 形式・画素数の読み取り、縮小版 |
| `beta/src/node/blob/blob_http.ts` | `/api/blobs` |
| `beta/src/node/sync/blob_sync_http.ts` | `/api/sync/blobs`（remote の側） |
| `beta/src/node/sync/blob_transfer.ts` | 端末から remote への blob の要求（送る・取る） |
| `beta/src/node/sync/remote_request.ts` | 端末から remote への要求 1 件と、失敗の名前（`local.ts` から移す） |
| `beta/src/node/in_parallel.ts` | 同時に進める数を決めて、順に処理する（blob の送信、MCP の upload） |
| `beta/src/node/mcp_image_files.ts` | MCP の接続が、ファイルを調べて upload し、パスをハッシュに置き換える |
| `beta/src/rendering/image_node_paint.ts` | 画像 node の measure と draw |
| `beta/src/rendering/paint_svg.ts` | 描画命令の列を SVG の文字列に写す |
| `beta/src/rendering/svg_pictures.ts` | SVG の画面に載っている node の画像を求めて入れる |
| `beta/src/browser/image_input.ts` | ドロップ・貼り付け・upload |

### 変えるファイル

| ファイル | 変えること |
|---|---|
| `beta/src/shared/record_model/extensions.ts` | 型 `blobRef` |
| `beta/src/shared/record_model/invariants.ts` | 不変条件 10 が組み込みの定義も読む |
| `beta/src/node/record_store/store.ts` | 組み込みの定義、`blobRefsOf`、`setBlobCheck`、`BLOB_MISSING` |
| `beta/src/node/record_store/active.ts` | remote のときだけ `setBlobCheck` を付ける |
| `beta/src/node/map_commit.ts` | `BLOB_MISSING` をそのまま返す |
| `beta/src/node/sync/local.ts` | push の前の blob、lazy fetch、最初の clone の前の検査で `blobs` を許す |
| `beta/src/node/sync/http.ts` | 端末への要求の拒否と fence を `blob_sync_http.ts` と共有する |
| `beta/src/node/sync/push.ts` | `BLOB_MISSING` で止まり、後ろの Command の結果を返さない |
| `beta/src/browser/local_sync_toolbar.ts` | push・pull の失敗の理由を出す |
| `beta/src/node/sync/remote_backup_cli.ts` | まだ写していない blob を export 先へ写す |
| `beta/src/node/start_viewer.ts` | route の登録だけ |
| `beta/src/node/mcp_server.ts` | `mcp_image_files.ts` を通して `m3e_create` を呼ぶ |
| `beta/src/node/mcp_service.ts` | `kind: "images"`、`import_structure` の `image` |
| `beta/src/shared/mm_exporter.ts` | 数値の attribute |
| `beta/src/shared/clipboard_subtree.ts` | 貼り付けで写す値の一覧（拡張、文字列でない attribute、確度、有効期間、parent edge の値） |
| `beta/src/rendering/image_bitmaps.ts`・`webgl_scene_tiles.ts`・`canvas_scene_tiles.ts`・`paint_slots.ts` | 読み込みの状態、`fit`、`thumb` と元の画像の選択、読み込み中と画像なしの表示、画像の key からタイルを引く索引 |
| `beta/src/rendering/node_draw_registry.ts`・`builtin_node_draw.ts`・`browser/direct_surface.ts` | 箱で並ぶ所では自分の寸法を使う描画器、名前の位置（`labelBox`）、共通の円と枠の再利用、`image` の試作の削除 |
| `beta/src/shared/node_draw_port.ts`・`node_draw_svg.ts`・`browser/markup_bounds.ts`・`browser/incremental_scene.ts` | SVG の画面で、描画命令から写した中身を node の箱に置くこと、その外形、描き直しのときに画像を付け替えないこと |
| `beta/src/browser/viewer.ts` | 部品の接続だけ。中身は `image_input.ts` に置く |
| `docs/protocols/mcp-map-operations.md` | 画像の引数 |

## 部品と契約

### 1. 型と定義（shared）

```ts
// blob_ref.ts
export type BlobRef = `sha256:${string}`;
export const MAX_BLOB_BYTES = 15 * 1024 * 1024;
export function isBlobRef(value: unknown): value is BlobRef;      // sha256: と 64 桁の小文字の 16 進
export function blobHex(ref: BlobRef): string;
export function blobUrl(ref: BlobRef): string;                    // /api/blobs/<hex>

// image_node.ts
export const IMAGE_EXTENSION = "m3e:nodeType:image";
export const IMAGE_EXTENSION_REF = "m3e:nodeType:image@1";
export type ImageMime = "image/png" | "image/jpeg" | "image/webp";
export interface ImageMeta { blob: BlobRef; width: number; height: number; mime: ImageMime; thumb?: BlobRef }
export const IMAGE_EXTENSION_DEF: ExtensionDefRecord;
export function readImage(node: { extensions?: readonly string[]; attributes?: Readonly<Record<string, unknown>> }): ImageMeta | null;
export function writeImage(node: { nodeType?: string; extensions?: string[]; attributes: Record<string, string> }, meta: ImageMeta): void;
export function imageFrame(width: number, height: number): { w: number; h: number };

// record_model/blob_refs.ts
export function blobRefsOfChanges(changes: readonly RecordChange[], defs: Iterable<ExtensionDefRecord>): BlobRef[];
```

- `width` と `height` は JSON の number で書く（型 `int` の検査は number だけを通す）。app の state の `attributes` の型は文字列なので、数値を書くのは `writeImage` の中だけにし、読むのは `readImage` だけにする。全部の attribute を順に扱う箇所のうち、文字列と決めているのは `mm_exporter.ts` だけで、そこを直す。
- `writeImage` は、画像の 5 つの欄だけを書き換える。`meta.thumb` が無ければ `thumb` を消す。拡張が無ければ足し（文字列順）、nodeType を `image` にする。`text` とほかの attribute は変えない。
- 組み込みの定義は code の定数で、record としては登録しない。どの端末・どの workspace でも同じ検査が効き、移行が要らない。同じ `name@version` で中身の違う定義を登録する Command は、既にある定義と同じく CONFLICT にする。
- `blobRefsOfChanges` は、attribute の create と update の `after` から求める。key `<拡張の名前>/<欄>` の欄の型が、その名前のどれかの版の定義で `blobRef` か `list<blobRef>` なら数える。拡張が付いているかは見ない（先に欄、あとで拡張、の順の Command も漏らさないため）。Command 自身が足す定義も使う。
- お金とタスクの定義は、組み込みの一覧に入れない。browser が値を文字列で書いているので、検査を始めると今の保存が拒否される。

### 2. blob の置き場（Node）

```ts
export class BlobStore {
  has(ref: BlobRef): boolean;                                     // ファイルの有無だけ
  read(ref: BlobRef): Promise<Buffer | null>;                     // ハッシュを確かめる。違えば null
  write(bytes: Buffer, expected?: BlobRef): Promise<BlobRef>;     // expected と違えば書かずに失敗
}
export function blobStoreFor(dataDir: string): BlobStore;
```

- 場所は `<data directory>/blobs/sha256/<先頭 2 桁>/<残り 62 桁>`。data directory は workspace ごとにあるので、置き場も workspace ごとになる。
- 書き込みは、同じ directory の一時ファイルに書いて fsync し、rename し、directory を fsync してから返す。有る blob は書かない。
- 読んだ内容のハッシュが違えば、そのファイルを同じ directory の `<名前>.broken` に改名して退け、無いものとして扱い、log に残す。次の書き込みと、remote からの取り直しが、正しい内容を置ける。
- directory は最初の書き込みで作る。最初の clone の前の検査（`local.ts` の「空の data directory」）は `blobs` を許す。内容で識別するので、clone と食い違うことが無い。

### 3. 受け付け

```ts
export interface AcceptedImage extends ImageMeta { bytes: number }
export class ImageRefused extends Error { code: "UNSUPPORTED_FORMAT" | "BROKEN_IMAGE" | "TOO_LARGE" }
export function acceptImage(store: BlobStore, bytes: Buffer): Promise<AcceptedImage>;
export function imageMetaOf(store: BlobStore, ref: BlobRef): Promise<Omit<ImageMeta, "thumb"> | null>;
```

- 形式は先頭の byte で決め、PNG・JPEG・WebP 以外を拒否する。送り手の Content-Type とファイル名は使わない。
- 画素まで読めることを確かめる。途中で切れた画像と、1 億画素を超える画像は拒否する。
- `width` と `height` は、見える向きの画素数にする（JPEG の EXIF の回転を当てた後）。
- 長辺が 480 画素を超える画像には、長辺 480 画素の WebP を縮小版として作り、これも blob にして `thumb` に入れる。480 画素以下なら `thumb` は無い。

### 4. `/api/blobs`（viewer と MCP の接続が使う）

| 要求 | 応答 |
|---|---|
| `POST /api/blobs`、本文は画像のバイト列、Content-Type は `image/` で始まる | 200 `{ok:true, blob, width, height, mime, thumb?, bytes}` |
| 〃（大きさ） | 413 `{ok:false, code:"TOO_LARGE", limitBytes}` |
| 〃（形式、壊れた画像） | 415 `UNSUPPORTED_FORMAT`、422 `BROKEN_IMAGE` |
| `GET /api/blobs/<hex>` | 200 とバイト列。`Cache-Control: private, max-age=31536000, immutable`、`X-Content-Type-Options: nosniff`、`Cross-Origin-Resource-Policy: same-origin` |
| 〃（どこにも無い） | 404 `BLOB_MISSING`、`Cache-Control: no-store` |
| 〃（remote に届かない） | 503 `REMOTE_UNREACHABLE`、`Cache-Control: no-store` |

- Content-Type に `image/` を求めるのは、ほかの origin のページからの書き込みを browser の preflight で止めるためである。
- 端末の server は、手元に無い blob を remote から取り、ハッシュを確かめ、置き場に書いてから返す。同じ blob への同時の要求は、remote への 1 回の要求にまとめる。
- login と loopback の制限は、ほかの `/api/` と同じ入口で掛かる。

### 5. `/api/sync/blobs`（端末と remote の間）

| 要求 | 応答 |
|---|---|
| `POST /api/sync/blobs/missing` `{workspaceId, historyId, epoch, blobs}`（1 回 1,000 件まで） | 200 `{workspaceId, historyId, epoch, ok:true, missing}` |
| `PUT /api/sync/blobs/<hex>?workspaceId&historyId&epoch` | 200 `{workspaceId, historyId, epoch, ok:true}`、422 `HASH_MISMATCH`、413 / 415 は 4 節と同じ |
| `GET /api/sync/blobs/<hex>?workspaceId&historyId&epoch` | 200 とバイト列、404 `BLOB_MISSING` |

- fence（409 `FENCED`）と、端末への要求の拒否（409 `LOCAL_MODE`）は、push / pull / clone と同じ。
- remote は `PUT` で、ハッシュ・大きさ・形式（先頭の byte）を確かめる。
- 読み書きの失敗（ディスクの不足など）は 500 と一般の文で返し、拒否とは区別する。詳しい理由は remote の記録に残す。

### 6. 確定の検査（store）

```ts
setBlobCheck(has: (ref: BlobRef) => boolean): void;     // remote だけが付ける
blobRefsOf(changes: readonly RecordChange[]): BlobRef[];
```

- `commitChanges` の先頭で、changes が参照する blob のうち `has` が false のものがあれば、`BLOB_MISSING` で拒否する。push・MCP・viewer のどの確定もここを通る。
- `BLOB_MISSING` は覚えない（`REMEMBERED_REJECTIONS` に入れない）。blob が届いたあとの再送は、新しい Command として確定できる。
- 手間は changes の数と参照の数に比例する。

### 7. push と lazy fetch（端末）

```mermaid
sequenceDiagram
  participant D as 端末の server
  participant R as remote
  D->>D: 送る Command が参照する blob − この process で remote に有ると分かった blob
  D->>R: POST missing（そのハッシュだけ）
  R-->>D: 無いもの
  D->>R: PUT（手元に有るもの）
  D->>R: POST /api/sync/push
  R->>R: 参照する blob が有ることを確かめて確定
```

- 参照する blob が全部「remote に有る」と分かっていれば、問い合わせもしない。blob を参照しない Command では、何も増えない。
- 送る前に、outbox 全体の blob を push の順番待ち（`ordered`）の外で送る。大きい画像を送るあいだ、状態の表示と pull を止めない。先に push と同じまとめ（squash）を手元で行うので、あとで差し替えた前の画像は送らない。順番待ちの中では、batch ごとに残りを確かめる。
- blob を送れなかったとき（通信の失敗、remote の拒否、古い remote）も、その blob を要る最初の Command より前の Command は送る。その Command の所で push を止め、送れなかった理由を返す。
- remote が `BLOB_MISSING` で拒否し、その blob を端末が「remote に有る」と思っていたときは、その記憶を捨て、送り直して、Command ごとに一度だけ再送する（remote を blob の無い保全から戻した場合）。
- 端末にも remote にも無い blob を参照する Command は、remote が `BLOB_MISSING` で拒否する。ほかの拒否と同じく競合の一覧に残り、理由に「画像の実体が見つからない」と出す。まとめ（squash）では、この Command をほかの変更と一つにしない。ほかの変更はそのまま送られる。
- remote は、`BLOB_MISSING` で拒否した Command の後ろにある同じ要求の Command を処理せず、その結果も返さない。後ろの Command は、拒否された Command が作るはずの node を前提にしていることがあり、処理すると `CONFLICT` か `INVALID_STATE` で拒否して、それを覚えてしまう（`REMEMBERED_REJECTIONS`）。覚えた拒否は、blob が届いたあとの再送でも変わらない。端末は、結果の無い Command を outbox に残し、同じ push の中で続きから送る。
- remote がこの契約を知らない（`missing` が 404）ときの理由は `REMOTE_NEEDS_UPDATE` と「remote の M3E を更新してください」とする。Command は outbox に残る。
- push の失敗の理由は、viewer の同期の表示に、次の push か pull まで出しておく。
- 「remote に有る」という記憶は process の中だけに持つ。再起動すると、もう一度尋ねる。
- lazy fetch では、`BLOB_MISSING` の付いた 404 だけを「無い」とし、ほかの失敗（この契約を知らない remote の 404 を含む）は「届かない」とする。前者は再試行せず、後者は再試行する。
- blob 1 件の要求の時間の上限は 120 秒とする。

### 8. MCP

| 引数 | 動き |
|---|---|
| `m3e_create` `kind:"images"`、`images:[{path, text?, attributes?}]`（1〜100 件） | target の子に、画像 node を並びの順に作る |
| `m3e_create` `kind:"import_structure"`、`structure.nodes[].image:{path}` | その node を画像 node にする |

- ファイルを読むのは MCP の接続（`mcp_server.ts`、AI agent の端末で動く process）である。絶対パスだけを受け、`POST /api/blobs` で送り、引数の `{path}` を `{blob, thumb?}` に置き換えてから server を呼ぶ。server はパスを受け取らず、ファイルを読まない。
- 送る前に全部のファイルを調べる（絶対パス、通常のファイル、大きさ、先頭の byte で分かる形式）。画像でないファイルの中身は端末から出ない。
- 一つでも読めない・拒否されるファイルがあれば、渡されたパスごとに理由を返し、何も確定しない。
- server は `width`・`height`・`mime` を置き場の blob から読む。引数の値は使わない。置き場に無い `blob` か `thumb` を渡されたら、何も確定しない。
- `text` の既定は、ファイル名から拡張子を除いたもの。
- 1 回の呼び出しは 1 件の Command になる。

### 9. measure と draw（描画の作業枝の上）

- `registerNodePainter({ key: IMAGE_EXTENSION, layout: "own-in-box", … })`。拡張の描画器は nodeType の描画器より先に選ばれる。`"own-in-box"` は、node が箱で並ぶ所では自分の寸法を使い、Disperse の円の見た目では共通の円に入るという、この仕様で足す値である。
- 枠は幅 240・高さ 180 を上限に縦横比を保って縮め、元より大きくはしない。小さい画像の枠は 40×30 を下限にし、画像は枠の中に縦横比を保って置く。名前は枠の下に 26 px で置き（Tree のほかの node は 44 px。カードの全体が見える倍率で名前も読める大きさ）、枠の幅と 9 文字分の幅の大きいほうで折り返し、4 行を超えたら省略記号で切る。空の名前は、行も余白も取らない。
- 上の寸法は、文字が 26 px 以上の Surface View（Tree・Lane・System と、間隔が loose の Axial・Radial・logic-chart）のものである。文字がそれより小さいときは、枠・余白・名前・「画像なし」を同じ比で縮める（文字が 13 px なら半分の、幅 120・高さ 90 が上限）。周りの node と釣り合い、全体が収まる倍率でも画像と名前が読める。
- カードは、どの配色でも白い地に濃い字で描く。CAD の画像は白い地が多く、暗い地に置くと枠だけが浮くためである。指定された色と、選択の枠の色は、ほかの node と同じに扱う。
- カードの上下に 6 px の余白を寸法に含める。Tree は兄弟の間を 1 px しか空けず、枠線を持つ node どうしが付いて見えるためである。
- 名前の編集欄は、描画器の `labelBox` が返す位置、つまり名前の上に重ねる。編集の間も、カードと画像は描いたままにする。名前の幅はカードが決めるので、label の幅を変えるつまみは出さない。
- `image` の描画命令に三つを足す。draw は、倍率も読み込みの状態も知らないままでよい。
  - `fit: "contain" | "cover"`: 描くときの bitmap の寸法から計算する。`thumb` と元の画像で、置き方は変わらない。
  - `fullKey`: 元の画像の key。`thumb` があるときだけ持ち、`imageKey` は `thumb` を指す。
  - `pending` / `missing`: bitmap が無い間に、代わりに描く命令。座標は親の命令と同じ node の中の座標で、描くときに親の行列を使う。
- `thumb` と元の画像は、タイルを描くときに選ぶ。`imageKey` の bitmap の画素が、そのタイルの倍率で写る大きさに足りなければ `fullKey` を使い、届くまでは `imageKey` の bitmap を描いておく。倍率が変わるとタイルは新しい倍率で描かれるので、node を描き直す処理は要らない。`thumb` が取れず、元の画像が有れば、元の画像を使う。
- 色と枠の表示指定（`m3e:bg`・`m3e:border`・`m3e:border-style`・`m3e:color`）は、プレーンの node と同じに効く。
- Disperse の円の見た目では、ほかの node と同じ円と名前の置き方を使い、円の中に画像を `cover` で描く。
- まだ画面を SVG で組む Surface View（Lane、Radial、Axial、System、logic-chart）でも、同じ measure と draw を使う。次のとおり、拡張が登録した描画器に共通の仕組みとし、画像 node だけの分岐は作らない。
  - `rendering/paint_svg.ts` の `paintSvg` が、描画命令の列を SVG の文字列に写す。純粋な関数で、DOM も読み込みの状態も見ない。画像は、読み込み中・無い・有るの三つを並べた一組として出す。
  - `NodeDrawContent` に `kind: "paint"` を足す。viewer は、拡張の描画器が返した描画命令を `paintSvg` に通して渡し、`node_draw_svg.ts` が、当たり判定の矩形・状態の枠・印といっしょに置く。選択・つかみ・落とす先・切り取りの状態は、ほかの node と同じ class（`node-visual-box` と状態の名前）の枠で、カードの外側に示す。
  - `rendering/svg_pictures.ts` が、画面に載っている組に画像を入れる。どちらの画像を使うか、いつ求めるか、無いときと届かないときの扱いは、タイルと同じ関数（`image_bitmaps.ts` の `pictureAt`）で決める。画面の外の node は SVG から外してある（`svg_viewport.ts`）ので、その画像は求めない。一度出した画像は、代わりが届くまで出したままにし、node を描き直しても付け替えない。
  - 名前の編集欄は、Tree と同じく `labelBox` の位置に重ね、編集中は名前だけを隠す。
- Lane の見出し（レーンの名前と root の見出し）と System の枠の見出しは、node の箱ではなく枠の文字なので、名前だけを出す。System の中の scope の縮図も、node の名前だけを出す。
- nodeType `image` だけを持ち拡張を持たない node は、プレーンの node として描く。`m3e:image` と `link` を読む試作は外す。

### 10. 画像の読み込み（browser）

- `/api/blobs/` の画像を求めるのは、タイルを描くときである。描画命令を作るとき（map の node 全部）には求めない。画面に写らない画像は、端末の server にも remote にも求められない（要件 6.4）。アイコンなど、ほかの画像の読み込みは今のままにする。
- `fetch` と `createImageBitmap`（`imageOrientation: "from-image"`）で読む。HTTP の応答から、無い（404、再試行しない）と、届かない（503、30 秒から倍々に最大 5 分で再試行）を分ける。どちらも `missing` を描く。再試行は、時が来た画像を含むタイルを描き直すことで行い、画面に無い画像は求めない。
- 読めたときと読めなかったときの両方で、その画像を含むタイルだけを描き直す。画像の key から命令の位置を引く索引を持ち、届くたびに場面の命令を全部は調べない。
- 復号した bitmap は合計 256 MB を上限に、描いてから 10 秒たったものを古い順に捨てる。10 秒以内に描いたものは、上限を超えても捨てない（画面にある画像を捨てて読み直す堂々巡りを防ぐ）。捨てた画像は、タイルを描き直すときに読み直す。
- 長辺が 4096 画素を超える画像は、4096 画素に縮めて持つ。

### 11. ドロップ・貼り付け・差し替え（browser）

| 落とした所 | 1 枚 | 2 枚以上 |
|---|---|---|
| 画像 node | その node の画像を差し替える | 何もせず、「画像 node に落とせるのは 1 枚です」と出す |
| ほかの node | その node の子にする | 並びの順に子にする |
| 何もない所、貼り付け | 選んでいる node の子にする | 〃 |

- 全部を送り終えてから、1 回の変更として state に入れる。undo 1 回で戻る。送る間は、済んだ枚数を出し続ける。
- 画像が届くまでに人が先へ進んでいたら（文字を編集中か、選択が替わっている）、選択・focus・画面の位置を動かさない。node をつかんで動かしている途中なら、その移動を先に確定する。
- 新しい parent edge をどちらの scope に置くかは、落とした時に開いていた scope で決める。落とした先が畳まれていれば開く。
- 送る間に親になる node が消えていたら、何も作らず、その旨を出す。
- browser から送るのは、先頭のバイトが PNG・JPEG・WebP のファイルだけとする。拒否されたファイルは、名前と理由を出し、残りは作る。長い通知は折り返して全文を見せ、読める時間（1 文字 120 ms、最短 2.5 秒）だけ出す。
- 名前は、拡張子を除いたファイル名を NFC にしたもの（macOS は仮名を分解して渡す）。app から写した画像を browser は `image.png` と呼ぶので、その名前は「画像」にする。
- 欄が読めない画像 node も画像 node として扱い、差し替えで直せる。
- web page から引いてきた画像は、付いてくる address の文字列を数えず、ファイルだけを数える。
- alias（既存の規則）と、NETWORK の card には落とせない。board の外（Inspector、toolbar）に落としたファイルは受けない。どこに落としても、browser がファイルを開いて map を離れることはない。
- 貼り付けは `paste` の event で受ける。Cmd/Ctrl+V の鍵の処理は、今の条件（文字の編集中、線の選択中、つかんで動かしている間は働かない）をそのまま残し、既定の動作を止めずに、続いて届く `paste` の中身を見る。画像があれば画像を、無ければ今の貼り付けをそのまま動かす。program が送った鍵のように `paste` の event が続かないときも、1 秒待つか次の鍵が押された時に、今の貼り付けを動かす。node を写したあとに別の app で画像を写した場合は、後から写した画像が入る。切り取った node がある間（画面に印が出ている）は、その移動を先に行う。
- 子を足す処理は、Enter と Tab で node を 1 つ足す処理と同じ関数（`insertLeaves`）を通る。取り消し・保存・ほかのタブへの通知に渡すのは、足した node と、並びの key が変わった隣だけである。手間は枚数に比例し、map の大きさに比例しない。
- node の貼り付けは、拡張と、文字列でない attribute も写す（今は落としている。お金の node も同じ）。写す値の一覧は `clipboard_subtree.ts` の 1 か所に置く。
- 画面と通知に、ハッシュと node の ID を出さない。

### 12. 保全

定期 export（`remote_backup_cli.ts`）は、record を保存したあと、それらが参照する blob のうち export 先の `blobs/` に無いものを remote から写す。世代の整理は blob を消さない。remote に無い blob があれば、件数を出して exit code 1 で終わる（record の保存は済んでいる）。

## 要件との対応

| 要件 | 部品 | 確かめ方 |
|---|---|---|
| 1.1、1.2、1.4 | 1 節の定義と型、6 節 | 欄の欠け・型違い・ハッシュの形の違いを、確定が拒否する単体試験 |
| 1.3、1.5、1.6 | 8・9・11 節 | 名前が画像の下に出ること、画像 node に子を作れること、拡張の無い `image` が文字の node として描かれること |
| 2.1、2.2 | 9 節 | measure が bitmap 無しで同じ寸法を返す試験、draw の描画命令の試験 |
| 2.3、2.4 | 9・10 節 | 遅い応答・404・503 での表示、届く前後で寸法が変わらないこと |
| 2.5 | 9 節 `fullKey`、10 節 | 足りる倍率では元の画像を求めないこと、足りない倍率で求め、届くまで `thumb` を描くこと |
| 2.6、2.7 | 9 節 | Surface View ごとの画面（画像の色を画素で読む）。DAG View の画面 |
| 2.8 | 8・11 節 | 画面と通知の文字列の検査 |
| 3.1、3.2、3.3 | 8 節 `import_structure` | 受入例の map |
| 3.4 | 共通の側（構成の読み方） | 件数 0・1・2 の表示 |
| 3.5 | 確定は構成を見ない | 閉路のある入力を保存できる試験 |
| 4.1〜4.4 | DAG View、9 節 | 通常の Beta の画面 |
| 5.1、5.2 | 2 節 | 同じ内容を 2 回受けても 1 ファイル、ハッシュの不一致を書かないこと |
| 5.3、5.4 | 3 節 | SVG・GIF・切れた JPEG の拒否、EXIF の回転、縮小版 |
| 5.5 | clone は変えない | clone の応答に blob が無いこと |
| 5.6 | blob を消す処理を持たない | undo・node の削除のあとも blob が残ること |
| 5.7 | 12 節 | 2 回目の export が、新しい blob だけを写すこと |
| 6.1、6.3 | 5・7 節 | push の本文の大きさが画像に左右されないこと |
| 6.2 | 6・7 節 | blob が Command より先に着くこと、無ければ `BLOB_MISSING` |
| 6.4、6.6 | 4・7 節 | pull のあとの初回だけ remote に聞くこと、remote を止めても描けること |
| 6.5 | 7 節 | blob の総数 0 と 500 で、byte 数と要求の数が同じ |
| 6.7 | 4 節 | remote の server が自分の置き場から返すこと |
| 7.1 | 11 節 | 人の操作（8.3） |
| 7.2、7.3 | 8 節 | ファイルのパスから、1 件の Command で作れること |
| 7.4 | 8・11 節 | 1 回の undo で戻ること |
| 7.5 | 11 節 | 写して貼り付けた画像 node の欄が元と同じこと。別の画面への貼り付けも |
| 8.1〜8.8 | 全体 | 次節 |

## 試験

- **単体**: 1〜8 節の契約。画像は試験の中で `sharp` で作る。Neo4j は使い捨ての試験用を使い、無ければ失敗させる。
- **結合**: remote と二つの端末を別々の process で動かす。片方で画像を送って node を作り、push の前は remote に blob も Command も無いこと、push のあとは両方あること、もう片方で pull のあとに画像を取れて、remote を止めても取れることを確かめる。
- **手間**: 結合の試験の中で、端末から remote への要求を数える中継を挟み、workspace の blob が 0 件と 500 件のときの、画像 node 1 件の push の要求数と byte 数を比べる（要件 8.5）。
- **画面**: 表示の範囲の試験。遅い応答、404、倍率の境、ドロップ・貼り付け・差し替え・undo。
- **通常の Beta**: 要件 8.2〜8.4。CAD の画像は repository に入れない。

## 配る順

1. remote（Mac mini）の server。新しい端末と古い remote の組は、7 節のとおり push が止まる。
2. 端末の server。古い端末は画像 node を文字の node として描き、欄の値は保つ。
3. `sharp` は OS ごとの実行ファイルを `npm ci` が入れる。端末ごとに `npm ci` が要る。

保存済みの record は変わらない。戻すときは code を戻すだけでよく、`blobs/` は残る。

## リスク

| リスク | 扱い |
|---|---|
| 描画の作業枝が `dev-beta` に入るまで、画像は通常の Beta で見えない | データの経路を先に統合する。表示は作業枝の上で動かして見せる |
| 送った後に Command が拒否されると、参照の無い blob が remote に残る | 害は容量だけ。削除の規則（未決）で扱う |
| 端末の容量が、見た画像の分だけ増える | 削除の規則（未決）で扱う |
| pull と clone が scope の権限で絞られていないのと同じく、blob も絞られない | 既存の未対応（[実装ログ](../rapid-persistence-redesign/implementation-log.md)）と一緒に扱う |

## 参照

[要件](requirements.md)、[調べたこと](research.md)、[Database_Spec](../../../docs/03_Spec/Database_Spec.md) 3.9・10、[同期の思想](../rapid-persistence-redesign/sync-principles.md)
