# M3E Flash

Mapifyで生成したマップを保存し、保存先から取得した構造を検証して返す、Mac mini常駐システムです。テーマ・テキスト・Webページ・文書・画像・音声・動画を入力できます。テキストと複数の文書・画像を組み合わせることもできます。

## 配備先で使う

稼働サービスは Mac mini のユーザー領域に配備します。Mac の起動とユーザーのログインが必要です。M3E リポジトリ内のこのディレクトリを変更元とし、配備には検証した `dev-beta` の commit を使います。

- 操作画面: <http://127.0.0.1:8790>
- n8n管理画面: <http://localhost:5678>
- Codex MCP名: `m3e-flash`（登録済み。新しいタスクから利用）

操作画面のアクセストークンは、配備先の状態ディレクトリにある `client-token` にあります。画面はブラウザーのセッション内だけトークンを保持します。Mapifyのパスワードを入力する場所ではありません。n8nのローカル管理用ログイン情報は同じ状態ディレクトリ内の `n8n-owner.json` にあります。

Codexには次の3ツールだけを公開します。

| ツール | 用途 |
|---|---|
| `submit_structure` | 入力を投入。再送時は同じ `request_id` を使う |
| `get_structure_job` | 処理中・成功・失敗・判定不能を確認 |
| `get_structure` | 成功したジョブの検証済み構造を取得 |

ファイル入力は `source: {path: "/絶対パス/資料.pdf"}`、テーマ入力は `source: {type: "topic", text: "動物の分類木"}` です。文書・画像を追加する場合は `attachments: [{path: "/絶対パス/画像.png"}]` を指定します。

CLIの例（このフォルダで実行）:

```sh
npm run structure -- --topic '動物の分類木' --request-id animal-example-001 --wait --output /private/tmp/animal-example
npm run structure -- --file /絶対パス/資料.pdf --request-id document-example-001 --wait
npm run structure -- --job JOB_ID --wait --output /private/tmp/flash-result
```

## 処理と結果の意味

`Codex / Web / CLI → Gateway → n8n → MacのMapifyセッション → Mapify`

n8nが認証・準備、投入、状態観測、保存、保存先特定、取得、検証を順に実行します。ワークフロー定義は `src/build-workflow.mjs` から配備先で生成します。API呼び出しはMac側の能力として提供し、段階の遷移・再試行予算・30分の期限・終了状態の判断はn8nで管理します。

Mapifyの生成APIが返すMarkdownからFlashがマップ形式を作り、あらかじめ割り当てたIDでMapifyへ保存します。その後、履歴の同一IDと保存メタデータのジョブ識別子を確認し、実際の `content.json` をダウンロードします。正規化した構造のSHA-256が保存前と一致し、編集画面が必要とする `chatlog.json` のIDと内包構造も一致した場合だけ成功します。Mapifyの生成タスクIDと保存マップIDは別物です。

- `succeeded`: 保存先と構造の一致を検証済み。
- `failed`: 認証失敗など、明示的な拒否を確認。
- `indeterminate`: 期限、追加質問、同一性の不一致などで結果を証明できない。

送信直前に意図を永続化します。送信後に接続が切れても同じ生成を自動再送せず、既知のタスクIDを観測します。同じ `request_id` と同じ入力は元のジョブを返し、違う入力なら競合として拒否します。

保存される成果物:

- `generated.md`: Mapifyの生成内容
- `content.json`: Mapifyから取得したマップ形式
- `structure.json`: `roots / nodes / edges` の正規化グラフ
- `metadata.json`: 保存先から取得したメタデータ
- `provenance.json`: タスクID、保存ID、ハッシュ、検証時刻

## 運用

Mapify のセッション、資料、ジョブと成果物、接続設定・トークン、n8n データは配備先に保管します。既定は配備先の `.state/` です。`FLASH_STATE` で checkout 外の非公開ディレクトリを指定できます。ソース更新は `src/`、パッケージ定義、依存の更新で行います。依存・n8n・メディアランタイム・状態のディレクトリ一式をリポジトリにコピーする操作は禁止します。

Mapifyで再認証が必要になった場合は `npm run login` で専用ウィンドウを開いてログインします。専用ウィンドウのElectronメニューにある「Open latest verified map」で最新の検証済みマップを開けます。通常の再起動でログインをやり直す必要はありません。Mapify側がセッションを失効させた場合は手動認証が必要です。

```sh
# 常駐プロセスを再起動（launchdが自動で再起動）
launchctl kill SIGTERM gui/$(id -u)/local.m3e-flash
# 状態を表示
launchctl print gui/$(id -u)/local.m3e-flash
# テスト
npm test
```

ログは `.state/logs/`、ジョブとイベントは `.state/jobs.sqlite`。n8nの実行履歴は7日・最大10,000件で整理します。ジョブ成果物は自動削除しません。設定は `.state/service.json` の `tailnet_ip`。外部接続はTailscale内の指定IPに限定し、公開インターネットには開放していません。

## 対応範囲と制約

入力の合計上限は200 MB、画像は1点15 MB、文書・画像の合計は10点です。音声・動画は主入力として扱い、他添付との混合には対応しません。アップロードされた長い音声・動画は、Mac mini側で1時間以内の区間に自動分割して処理します。クライアントは元ファイル1回の投入で、1ジョブ・1つの検証済みマップを受け取ります。文書・メディアの実際の形式・長さ・クレジット制限はMapifyにも依存します。

合成入力のテストは `npm ci` の後、`FLASH_FFMPEG=ffmpeg FLASH_FFPROBE=ffprobe npm test` で実行できます。FFmpeg と ffprobe を PATH に用意します。URL と PDF はゲートウェイで本文を抽出し、読み取れた本文を生成サービスに渡します。取得失敗、部分応答、本文のない PDF ページ、テキスト量の制限超過は失敗として返します。成功したジョブの `input_verification` には種別・bytes・文字数・PDF のページ数を返します。

Mapifyの非公開Web APIを使用しているため、上流の仕様変更には追従が必要です。生成内容の科学的・事実的な正しさと、取得した構造の一致検証は別です。

実行環境: Node.js 26.8.2、Electron 44.4.5、n8n 2.40.5。通常の依存は `package-lock.json`、n8nは `.runtime/package-lock.json` に固定されています。現在のインストール先を移動するとLaunchAgentとCodex MCPのパス更新が必要になります。


## v0.2.0 — サーバー側の1時間分割

- 対象はアップロードされた音声・動画ファイル。時間はffprobeで実データから測定し、クライアント申告値を分割判定に使いません。URL・PDFの本文検証と、メディア分割は独立した処理です。入力全体の200 MB上限は維持します。
- 3600秒以内の再生可能なパケット／キーフレーム位置で分割します。再エンコードせず、各ストリームの全パケットSHA-256列が元ファイルと一致することを検証します。境界の調整により実時間は1時間より少し短くなります。
- 依頼はSQLite上の1ジョブです。内部に区間別のタスクID、送信済み記録、生成結果を永続化し、n8nが同一ジョブの処理を順次進めます。途中再開で完了済み区間を再生成しません。
- 各区間の生成階層を失わず、元ファイル名または指定タイトルを持つ1つのルートの下に統合して保存します。区間間の意味的な再要約や重複削除はしません。全区間の完了と保存物の検証がそろうまで成功にしません。
- ジョブ期限は区間数に応じて延長します。メディア送信の待機上限は600秒、内部RPCは660秒、n8n HTTPは690秒、リースは720秒です。応答不明時は同じタスクIDを照会し、生成要求を自動再送しません。
- `diagnostic` は失敗段階、上流HTTP状態の有無、通信期限、検証項目とハッシュを返します。通信例外を明示的拒否と誤分類しません。秘密情報や上流応答全文は公開しません。
- `POST /v1/jobs/{job_id}/reverify` は `content_verification_failed` の既存保存物を再取得・再検証します。生成・再保存は行いません。
- メディア実行環境は `.media-runtime` に固定しています。`FLASH_FFMPEG` と `FLASH_FFPROBE` で実行ファイルを指定可能です。`FLASH_MEDIA_SEGMENT_SECONDS` は3600秒以下のサーバー設定です。
