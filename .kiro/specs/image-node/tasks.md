# Implementation Tasks — 画像 node

実装は Grok（effort xhigh）、受入の判定・統合・通常の Beta の確認は、作業を受けた session が行う。括弧の中は要件と [設計](design.md) の節。

## データの経路（土台: `dev-beta`）

- [x] 1. 型と定義（要件 1.1・1.2・1.4・7.5、設計 1・11）
  - [x] 1.1 `shared/blob_ref.ts` を作り、`extensions.ts` の型の語彙に `blobRef` を足す（`list<blobRef>` を含む）。
  - [x] 1.2 `shared/image_node.ts` に定義・`readImage`・`writeImage`・`imageFrame` を作る。
  - [x] 1.3 `record_model/builtin_defs.ts` を作り、`store.ts` の `defsFor` と `invariants.ts` が読む。組み込みと同じ `name@version` で中身の違う定義の登録は CONFLICT にする。
  - [x] 1.4 `record_model/blob_refs.ts` に `blobRefsOfChanges` を作る。
  - [x] 1.5 `mm_exporter.ts` が数値の attribute を書けるようにし、画像 node を全部の書き出しに通す試験を足す。
  - [x] 1.6 `clipboard_subtree.ts` と viewer の貼り付けが、拡張と、文字列でない attribute も写す（要件 7.5、Database_Spec 12.8）。
- [x] 2. blob の置き場と受け付け（要件 5.1〜5.4・5.6・6.7、設計 2〜4）
  - [x] 2.1 `node/data_dir.ts` に data directory の解決を移す。
  - [x] 2.2 `node/blob/blob_store.ts` を作る。
  - [x] 2.3 `node/blob/accept_image.ts` を `sharp` で作る。
  - [x] 2.4 `node/blob/blob_http.ts` に `/api/blobs` を作り、`start_viewer.ts` に登録する。
- [x] 3. 同期（要件 5.5・6.1〜6.6、設計 5〜7）
  - [x] 3.1 `store.ts` に `blobRefsOf` と `setBlobCheck`、`BLOB_MISSING` を足し、`active.ts` が remote のときだけ付ける。`map_commit.ts` はコードをそのまま返す。
  - [x] 3.2 `sync/blob_sync_http.ts` に `missing`・`PUT`・`GET` を作る。
  - [x] 3.3 `sync/blob_transfer.ts` と `local.ts` で、push の前の blob と lazy fetch を作る。
  - [x] 3.4 最初の clone の前の検査で `blobs` を許す。
- [x] 4. MCP と保全（要件 5.7・7.2・7.3・7.4、設計 8・12）_Depends: 1、2_
  - [x] 4.1 `mcp_server.ts` がファイルを読み、upload し、引数を置き換える。
  - [x] 4.2 `mcp_service.ts` に `kind:"images"` と `import_structure` の `image` を足す。
  - [x] 4.3 `docs/protocols/mcp-map-operations.md` に画像の引数を書く。
  - [x] 4.4 `remote_backup_cli.ts` が、まだ写していない blob を export 先へ写す。
- [x] 5. データの経路の受入（要件 8.4・8.5、設計「試験」）_Depends: 1〜4_
  - [x] 5.1 remote と二つの端末を process で動かす判定器で、順序・lazy fetch・offline・手間を確かめる。
  - [x] 5.2 `dev-beta` に統合し、remote を更新して、画像の受け付けと配信を確かめる。
  - [x] 5.3 端末を更新し、通常の Beta で確かめる。表示（6・7）が `dev-beta` に入った時に、一度で行う。
    2026-12-23、remote（Mac mini）と Windows の通常の Beta を更新した。画像の同期は、remote を Mac mini、端末を MacBook と Windows に置き、試験用の workspace で確かめた（要件 8.4）。Mac で入れた画像が Windows の viewer に、Windows で入れた画像が Mac の viewer に出る。pull の直後は端末に画像が無く、求めたときに一度だけ取る。remote を止めても、端末が持つ画像は出て、持たない画像は 503 になる。
    - 毎時の保全（`com.m3e.remote-backup`）は、`~/dev/M3E` の `beta/dist` で動く。2026-12-27 の build から、画像も写す。

## 表示と操作（土台: `render-direct-paint` に、上を合わせたもの）

- [x] 6. 描画（要件 1.3・1.6・2.1〜2.8、設計 9・10）_Depends: 1、2_
  - [x] 6.1 `image_bitmaps.ts` に状態・再試行・上限を、`webgl_scene_tiles.ts` の `image` に `fit`・`fullKey`・`pending`・`missing` を足す。
  - [x] 6.2 `rendering/image_node_paint.ts` に measure と draw を作る。`image` の試作を外す。
  - [x] 6.3 タイルを描くときに画像を求め、`thumb` で足りない倍率では元の画像を使う。
  - [x] 6.4 画像を全部の Surface View で描く（[Decision_Pool 2026-12-23-002](../../../docs/06_Operations/Decision_Pool.md#2026-12-23-002)、設計 9）。`paint_svg.ts` と `svg_pictures.ts` を作り、画面を SVG で組む Surface View でも、拡張が登録した描画器の measure と draw を使う。
- [x] 7. ドロップ・貼り付け・差し替え（要件 1.5・7.1・7.4、設計 11）_Depends: 6_
  - [x] 7.1 `browser/image_input.ts` を作り、`viewer.ts` に接続する。
  - [x] 7.2 画面の試験（遅い応答、404、倍率の境、ドロップ・貼り付け・差し替え・undo）。

## 構成の読み方（土台: 描画と DAG View が入った `dev-beta`）

残りの 8 と 9 と、その前に要る DAG View の残りは [issue #129](https://github.com/akaghef/M3E/issues/129) で扱う。

- [ ] 8. where-used の件数の印と、DAG View の箱で自分の draw を使うこと（要件 2.6・2.7・3.4・4.1〜4.4）_Depends: 6、`codex/dag-view-impl` の統合_
- [ ] 9. 受入（要件 3.1〜3.3・3.5・8.1〜8.3・8.6〜8.8）_Depends: 5、7、8_
  - [ ] 9.1 通常の Beta で、AI agent が受入例の map を作り、DAG View で確かめる。CAD の画像の置き場所を akaghef から受け取る。
  - [ ] 9.2 人の操作を確かめる。
