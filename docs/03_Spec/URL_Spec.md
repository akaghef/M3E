# M3E URL 仕様

[Decision Pool 2026-12-27-009](../06_Operations/Decision_Pool.md#2026-12-27-009) の正規URL。対象の workspace・map・scope は path、一時的な表示状態は query parameter に置く。channel と workspace の保存先は別であり、URL の変更は保存形式を変えない。

## Base path

`final` または channel 未指定は `/m3e`、`M3E_CHANNEL` が大文字小文字を問わず `beta` なら `/m3e/beta`。空でない `M3E_BASE_PATH` を優先し、先頭 `/` の補完・連続 `/` の集約・末尾 `/` の除去を行う。`..`、backslash、query・fragment を含む値は拒否する。Node HTTP server は request ごとに環境変数を解決する。

以下の `<basePath>` はこの値、各 ID は1つの path segment として percent-encode する。

| 対象 | 正規パス |
|---|---|
| Home・既定 workspace | `<basePath>/` |
| Home・明示 workspace | `<basePath>/ws/{wsId}` |
| viewer・既定 map | `<basePath>/viewer` |
| viewer・map | `<basePath>/viewer/maps/{mapId}` |
| viewer・scope | `<basePath>/viewer/maps/{mapId}/scopes/{scopeId}` |
| viewer・workspace と map | `<basePath>/viewer/ws/{wsId}/maps/{mapId}` |
| viewer・workspace と scope | `<basePath>/viewer/ws/{wsId}/maps/{mapId}/scopes/{scopeId}` |
| Artifacts | `<basePath>/artifacts` |
| API | `<basePath>/api/...` |

viewer は末尾 `/` も受け付ける。`<basePath>` は HTTP 302 で `<basePath>/` に転送する。map root へ戻ると `/scopes/{scopeId}` を除く。

## Query parameter

正規キーは `node`、`surface`、`access`、`renderer`、`webglDebug`、`deltaDebug`、`agentPane`、`partial`、`localFsRoot`、`cloud`、`network`、`testRun`。`access` は `view` または `edit`。`node` が読み込んだ map・scope 内に存在すれば、初期 scope 設定後に選択する。`surface=agent-network` は Agent Network、それ以外の対応する値は Surface View の指定に使う。

scope 移動は `history.replaceState` で正規パスを更新し、正規 query を維持する。`ws`・`map`・`scope` を query に書かない。`partial=1` は scope の正規パスと組み合わせる。ブラウザーは旧別名を解釈しない。

## 移行互換と認可

GET・HEAD の `/`、`/home.html`、`/viewer.html`、`/artifacts.html` と base path 配下の旧 `.html` は HTTP 302 で転送する。localhost の port に転送先を永久固定させないため、308 は使わない。Tailscale login・Origin の検査と loopback host の転送を先に行う。

| 旧 query | 転送時の変換先 |
|---|---|
| `ws` / `workspaceId` | `/ws/{wsId}` |
| `map` / `localMapId` | `/maps/{mapId}` |
| `scope` / `scopeId` | `/scopes/{scopeId}` |
| `mode` / `linkMode` | `access` |
| `localFsPath` | `localFsRoot` |
| `cloudMapId` | `cloud` |

`readonly`・`read-only`・`viewer` は `access=view` に変換する。map が無い viewer は `<basePath>/viewer` へ転送する。移行中の root `/api/...` は既存呼出し元用の互換経路として残す。base path を外した後、同じ API handler と認可規則を適用する。

## HTML・静的ファイル

HTML の `href="./..."`・`src="./..."` を base path 付きにし、Home と Artifacts のリンクは正規パスへ書き換える。`<head>` に `<meta name="m3e-base-path" content="...">` を置く。SVG の `url(#id)` を壊すため `<base href>` は使わない。

ブラウザーは meta、pathname の `/m3e/beta`、`/m3e` の順で base path を判定する。独立した fixture server では空文字とする。API・画像・Artifacts のファイルURLは同じ prefix を使用する。`dist`・`public`・`node_modules`・`viewer.css`・`artifact-files`・`agent-node-session.local.json`・`src/labs` は base path 配下で配信する。

## MCP・remote

`M3E_API_URL` は loopback HTTP(S) または HTTPS `*.ts.net` の origin と任意の安全な path prefix。credentials・query・fragment・backslash・`..` は拒否し、末尾 `/` を除いた値へ `/api/...` を結合する。運用例は [remote の設定](../../scripts/remote/README.md) を参照。

## 実装と検証

共有ヘルパーは [m3e_url.ts](../../beta/src/shared/m3e_url.ts)、HTTP 配信は [start_viewer.ts](../../beta/src/node/start_viewer.ts)。検証は [共有URL](../../beta/tests/unit/m3e_url.test.ts)、[HTTP routing](../../beta/tests/unit/url_routing.test.ts)、[remote access](../../beta/tests/unit/remote_access.test.ts)、[scope 移動](../../beta/tests/unit/scope_view_client.test.ts) に置く。
