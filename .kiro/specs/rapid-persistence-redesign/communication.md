# 通信の110項目と組み合わせの制約

**[合成モデル](communication.als)は、誰がどの端末で何を送り、どの証拠で完了と判定できるかを表す。** [ORRERY Telemetry Mail](ot-mail-arc42.md)の宛先ごとの受領、[agmsg](agmsg-arc42.md)のチーム内の既読、[M3E](multi-device-requirements.md)の確定・各端末の保存・各画面の描画を、同一の参加者・タスク・端末に結び付ける。各システムの識別子と順序は独立している。

[論理宛先とRole](#destinations) · [実行例と反例](#scenarios) · [モデルの境界](#bounds) · [110項目の定義](#inventory) · [関係と組み合わせの条件](#関係と組み合わせの条件)


<a id="destinations"></a>

## 論理宛先、Role、会話の識別

[通信の追加モデル](communication_address.als)は、[agmsg本家のチーム通信](communication_team.als)を開き、運用側が追加する宛先の解決を `Dispatch` と `TeamTransfer` で結ぶ。元の110項目は入力時点の一覧として残す。次の制約は[用語表](../../steering/agent_orrery_terminology.md#L22)と[Agent Orrery要件](../agent-orrery-map/requirements.md)から独立に照合した。配備固有のルーティングや占有の保証は本家の機能として数えない。

| 概念 | 識別と制約 |
| --- | --- |
| 論理宛先 | `Destination = (realm, team, agent)`。末尾の `agent` が宛先名 `name` に対応する。表示名 `actor_name` と通信路の `Address` は別の値。省略時のlocalは送信元の端末へ解決する。チームは保存・名簿・配送の境界。同じチームと宛先名を別のrealmで使用できる |
| 宛先の占有 | 新規の個別依頼には明示した物理端末が必要。グループは通知に限定する。正規化済みの物理宛先ごとに現在の占有者は高々一つ。占有の世代を更新した後、旧世代は無効。元の会話に戻す返信を同名の後任へ転送しない。停止中は保留し、同じ実行主体の同じ会話が再開した場合に照合する |
| M3EのRole | 定義scope内のnodeが責任・目的・契約と `callable-ref` を持つ。明示したaliasで複数のActor Instanceが同じRoleを参照でき、未割当ても許す。元の `Actor.role` は依頼者など5種類の作業上の役割 `Duty`。配送上の `endpoint_role`、同期の参加資格、宛先名からRoleを推定しない |
| メッセージの観測 | 送信元・受信先・チーム・スレッド・配送状態・観測時刻を記録する。出所とメッセージが一致する固定の対応証拠がある場合だけ送信元の会話を特定する。現在の受信者や最新の会話から過去の送信者を補わない |

`sameNameHandover` は同じ表示名で異なる会話に交代した場合、`resumeReply` は同じ会話を再開した場合を検査する。`twoRealms` は同一チーム・同一名でも宛先が異なる例、`sharedRole` はhumanとAI agentが同一のRoleを参照する例。1〜3個の実行主体、固定3種のrealmと最大3個の物理realm、最大5個のnodeで検査する。認証済みの参加・占有履歴と不変の対応証拠を入力とする。端末の障害復旧による履歴喪失、実際の通知・既読処理、aliasの画面表示はこの結果の保証外。

### 既存要件からの照合

[要件2](../agent-orrery-map/requirements.md#L61)、[要件6](../agent-orrery-map/requirements.md#L142)、[要件14](../agent-orrery-map/requirements.md#L274)の各受入条件と照合する。検査は記載した有限範囲の性質に限る。部分は条件の一部、範囲外は画面や実行時の観測を別に要するもの。要件書と一覧を別々に読み、未分類の条件や検査コマンドの消失で失敗する。[検査コード](../../../beta/tests/unit/communication_alloy.ts)

| 受入条件 | 扱い | Alloyコマンド | 検査範囲と限界 |
| --- | --- | --- | --- |
| AC2.1 | 検査 | sharedRole | Roleの定義scope |
| AC2.2 | 検査 | sharedRole | 実体nodeと呼出し参照の一意性 |
| AC2.3 | 部分 | sharedRole | 直接aliasを検査。nodeの属性への保存は含めない |
| AC2.4 | 範囲外 | — | 画面での折り畳み |
| AC2.5 | 検査 | sharedRole | 異なる実行主体から同じRoleを参照 |
| AC2.6 | 部分 | sharedRole | 実体とaliasを分ける。編集拒否の実動作は含めない |
| AC2.7 | 部分 | unboundDelivery | Roleのない主体を許す。個別の作成・削除履歴は含めない |
| AC2.8 | 検査 | AddressImpliesRole | 宛先だけからのRole推定を反証。チームとprojectは異なる型 |
| AC2.9 | 検査 | NoInferredRole | 明示した対応がない主体は未割当て |
| AC2.10 | 検査 | sharedRole | humanにAI用ランタイムを要求しない |
| AC2.11 | 部分 | sharedRole | humanの明示的なRole対応例。全ての参加証拠の検証は含めない |
| AC6.1 | 検査 | twoRealms | 論理宛先の三つ組と会話を分離 |
| AC6.2 | 検査 | NoGuessedSession | 観測元とメッセージの双方を照合 |
| AC6.3 | 検査 | LatestIsEvidence | 最新会話だけで対応を導く仮定を反証 |
| AC6.4 | 検査 | NoGuessedSession | 証拠のない記録では会話を特定しない |
| AC6.5 | 部分 | provenanceWins | 配送記録を保持。個別画面での集計と表示は含めない |
| AC6.6 | 部分 | LatestIsEvidence | 未特定を空集合で示す。画面の注記は含めない |
| AC14.1 | 範囲外 | — | 実際のデータベースの読取り経路 |
| AC14.2 | 範囲外 | — | 外部記録への書込みの有無 |
| AC14.3 | 範囲外 | — | 実際の外部ランタイムの制御 |
| AC14.4 | 範囲外 | — | 外部ログと観測カーソルの保存先 |
| AC14.5 | 範囲外 | — | live観測中のmap変更の有無 |
| AC14.6 | 範囲外 | — | 観測前後の外部記録の照合 |
| AC14.7 | 範囲外 | — | humanの記録と関係の前後比較 |
| AC14.8 | 範囲外 | — | 実機での監査証拠 |
| AC14.9 | 部分 | provenanceWins | 配送状態と観測を分ける。処理開始・完了の画面表示は含めない |

<a id="scenarios"></a>

## 何を検査するか

| 問い | Alloyでの再現 | 判断 |
| --- | --- | --- |
| 3台で作業を引き継いだら、全ての作業は完了したか | [joined](communication.als) でMac上のGPT・CodexがMailで依頼し、miniのClaude・Claude Codeが既読後にagmsgで引き継ぐ。WindowsのGrok・Grok BuildがM3EのReparentをpushする | 指定した編集端末への保存と必要範囲の到達は成立する。チームの既読、対象画面の描画が欠ける実行例も成立する。ここで判定対象の編集端末はWindowsだけである |
| 操作はどこで確定するか | [localToRemote](communication.als) ではMCPからlocalに保存された同じCommandを後から送信する。[lostAndLookedUp](communication_recovery.als) ではremoteの確定直後に応答を失う | localへの記録とremoteの確定には別々の時点がある。結果照会そのものが確定を追加してはならない |
| 3台中2台が到達したらどうなるか | [threeReports](communication.als) では3件の現行登録を固定し、2件だけが必要範囲に到達する。[sameNameReenrolled](communication_sync.als) では登録を入れ替える | 未報告はmissing、旧登録はrevoked。いずれも全体はunknownになる |
| 画面が増えたらどうなるか | [twoDisplays](communication.als) では同一端末の2画面の一方だけが描画を報告する。[lateVersion](communication_observation.als) では旧版の通知が遅着する | 端末への保存だけで両画面の描画を認めない。照合後に旧版を復活させない |
| 複数の応答をどう扱うか | [partialRecipients](communication_mail.als) では同じ一斉送信で確認済みと結果不明が混在する。[sparseRead](communication_team.als) では先のメッセージだけが個別既読になる | 宛先をまとめて成功にせず、個別の既読で連続既読の欠番を埋めない |
| 依頼の勝者が決まれば外部効果も一度か | [WinnerAloneSuffices](communication_observation.als) に反例が出る。[safeWinner](communication_observation.als) は排他と実行先の重複排除を備える | 実行前の排他に加え、再試行で同一操作を識別し、実行先で重複を抑止することを条件に高々一度を検査する |
| コピーを集めてどこまで戻るか | [SnapshotIsProofとjoinedCopies](communication_recovery.als) はヘッダーだけが揃う場合と管理記録の穴を別コピーで補える場合を区別する | 全ての必須範囲と管理記録の共通の連続地点を求める。復旧後も照会不能なCommandは残り得る |

## 再現と反証

リポジトリのルートから既存のpstack検査を実行する。前提は[専用の試験用Neo4jと既存の検査環境](multi-device-requirements.md#alloy)。製品のデータを使わない。Alloyだけで例を探す場合は、9モジュールと[操作の分子](operation_molecules.als)を同じディレクトリに置き、Alloy 6.2.0で該当モジュールを開く。各ファイルのコマンドはそのファイルごとに実行する。

```sh
M3E_FORBID_LIVE_DATA=1 node scripts/ops/pstack-alloy.mjs check
```

[既存の検査入口](../../../beta/tests/unit/tree_edits_alloy.test.ts)から[通信の検査](../../../beta/tests/unit/communication_alloy.ts)を実行する。元のキー・順序・定義行・使用箇所を照合する。各 `run expect 1` には実行例が必要で、`check expect 0` は反例があれば失敗する。`check expect 1` は意図的に弱い仮定を反証する対照実験であり、反例が出なくても失敗する。各モジュールのコマンド名と種類を検査側にも固定する。

Alloyが出力した具体例から、範囲ごとの断片、管理記録、ヘッダー、必須範囲を読み、[Betaの復旧判定](../../../beta/src/node/sync/recovery.ts)の結果と比べる。3台の報告は[Betaの端末判定](../../../beta/src/node/sync/cohort.ts)に渡す。製品側が発行したnonceで報告を受理し、未報告を含む全体の判定を確かめる。ここでの時計は固定し、実際の回線や時間経過は再現しない。

<a id="bounds"></a>

## モデルの境界

| 対象 | 表現と仮定 |
| --- | --- |
| [主体と実行環境](communication_people.als) | 端末の種類、物理ホスト、プロセス、セッション、スレッド、ターンを区別する。モデルが該当しない場合は空、AI agentで系列が不明ならUnknownFamilyとする。版は系列に属する識別子で、モデルがあって版が空なら版不明。実機での提供可否は配備ごとの `Profile` と `compatibleWith` への入力である。全機種・全製品版の互換性表は仮定しない |
| [通信路](communication_routes.als) | 1件のDeliveryは1宛先への1回の試行。複数試行をFlowにまとめる。通信の当事者と通信路の端点を区別し、中継を許す。送信前、受理時、結果の観測時を分ける。バイト数・時刻・確定地点は有限の順序を表す。互換性、障害、検査証拠は入力であり、証明書検証や機器故障を実装するモデルではない |
| [Mail](communication_mail.als)と[観測](communication_observation.als) | 受信ストア内の認証済み送信元と配送キー、依頼元・依頼・版、操作、表示先を区別する。効果の排他と実行先での重複排除は追加条件。実際のMailでの保証には別途検証が要る |
| [agmsg](communication_team.als) | [本家13種のtype.conf](https://github.com/fujibee/agmsg/tree/25ad5170384a02b313c536b082dda18823b63f64/scripts/drivers/types)の宣言と、[常駐プロセス](https://github.com/fujibee/agmsg/blob/25ad5170384a02b313c536b082dda18823b63f64/scripts/daemon.sh)の追加経路を分ける。CCはClaude Code、CXはCodex、GMはGemini、AGはAntigravity、CPはCopilot、OCはOpenCode、GBはGrok Build、CUはCursor、DVはDevin、HEはHermes。拡張用の3種はAppDriver、ExternalTool、Addon。サーバー経由の例はsqlite-syncを選択し、参照サーバーのPostgreSQLを想定する。端末のアプリ固有の組み合わせはモデルの前提である |
| [編集・同期](communication_sync.als) | workspace・history・epochが一致した範囲の確定記録を照合する。14種の分子は[操作一覧からの展開](operation_molecules.als)を再利用する。対象は変更の主対象を表し、影響する全オブジェクトの列挙は[操作の検査](operation_sync.als)に委ねる。登録は一つの判定回の単位で固定し、鮮度を有効期限で表現する |
| [障害・復旧](communication_recovery.als) | 計画切替では旧remoteの失効を永続化する。分断中の切替はfencing tokenを確定時に強制する場合の案。再起動しても失効が維持されることを仮定する。照会だけを行う経路は再実行と分け、OTの照会は別の依頼として表す |
| [全体の合成](communication.als) | 送信の行先をMail、チーム通信、local操作、remote同期、観測配信の一つに結ぶ。Goalで要求した対象と条件が全て揃った場合だけ完了とする。通信の組み合わせを検証するための事例であり、製品間の自動中継機能を仮定しない |

各コマンドの `for` が検査上限である。基本の集合は1〜3要素、合成例は3ホスト・3主体・最大7端点。4ビット整数の非負部分は0〜7。主に有限個のイベントと観測を同一の状態に保持して比較する。経時変化の詳細は[多数端末の9モデル](multi-device-requirements.md#alloy)で別に検査する。任意長の履歴、任意台数での収束、未指定の配備、外部サービスでの実行、物理端末の通信成功はこの検査からは導けない。

<a id="inventory"></a>

## 110項目の定義

元の一覧の順序と値の例を維持する。各行には定義と主な規則へのリンクがある。Alloyの予約語 `once` に限り `at_most_once` を使う。複合項目は関連する型と関数を合わせて読む。例えば `execution_unit` はセッションを起点にプロセス、スレッド、ターンを参照する。

### 参加者と実行環境

| 項目 | Alloy | 値の例・構成要素 | 関係を制約する主な規則 |
| --- | --- | --- | --- |
| `model` | [`model`](communication_people.als#L52) | GPT, Claude, Gemini, Grok, その他, 不明, 該当なし | [`Execution`](communication_people.als#L91)、[`compatibleWith`](communication_people.als#L156) |
| `model_version` | [`model_version`](communication_people.als#L52) | モデル名と版, 不明, 該当なし | [`Execution`](communication_people.als#L91) |
| `provider` | [`provider`](communication_people.als#L52) | OpenAI, Anthropic, Google, xAI, ローカル推論, その他 | [`Execution`](communication_people.als#L91)、[`compatibleWith`](communication_people.als#L156) |
| `device` | [`device`](communication_people.als#L43) | Mac, Win, mini, スマートフォン, タブレット, サーバー | [`Execution`](communication_people.als#L91)、[`compatibleWith`](communication_people.als#L156)、[`IdentityBinding`](communication_people.als#L115)、[`PhysicalPaths`](communication_routes.als#L137)、[`placement`](communication_routes.als#L103)、[`TeamTransfers`](communication_team.als#L106) |
| `os` | [`os`](communication_people.als#L43) | macOS, Windows, Linux, iOS, Android | [`Execution`](communication_people.als#L91)、[`compatibleWith`](communication_people.als#L156) |
| `environment` | [`environment`](communication_people.als#L46) | ネイティブ, WSL, 仮想マシン, コンテナ, リモート環境 | [`Execution`](communication_people.als#L91) |
| `agent_kind` | [`agent_kind`](communication_people.als#L74) | human, AI agent | [`Execution`](communication_people.als#L91)、[`compatibleWith`](communication_people.als#L156)、[`participant_pair`](communication_routes.als#L89) |
| `runtime` | [`runtime`](communication_people.als#L51) | Codex, Claude Code, Gemini CLI, Antigravity, Grok Build, Hermes, OpenCode, GitHub Copilot CLI, Cursor, Devin, dsh | [`Execution`](communication_people.als#L91)、[`compatibleWith`](communication_people.als#L156)、[`DriverContract`](communication_team.als#L34) |
| `client` | [`client`](communication_people.als#L51) | デスクトップアプリ, ブラウザー, CLI, モバイルアプリ, バックグラウンドサービス | [`Execution`](communication_people.als#L91)、[`DriverContract`](communication_team.als#L34)、[`Screens`](communication_observation.als#L85) |
| `terminal` | [`terminal`](communication_people.als#L47) | Herdr, tmux, 通常の端末, Orca, Claude Desktop, Codex App | [`Execution`](communication_people.als#L91)、[`DriverContract`](communication_team.als#L34) |
| `shell` | [`shell`](communication_people.als#L47) | zsh, bash, PowerShell, cmd, 該当なし | [`Execution`](communication_people.als#L91) |
| `execution_unit` | [`execution_unit`](communication_people.als#L75) | プロセス, セッション, スレッド, ターン | [`Execution`](communication_people.als#L91)、[`IdentityBinding`](communication_people.als#L115)、[`PhysicalPaths`](communication_routes.als#L137)、[`placement`](communication_routes.als#L103) |
| `display_unit` | [`display_unit`](communication_people.als#L56) | 画面, ウィンドウ, タブ, ペイン | [`Execution`](communication_people.als#L91)、[`PhysicalPaths`](communication_routes.als#L137)、[`Screens`](communication_observation.als#L85)、[`completion`](communication.als#L116) |
| `account` | [`account`](communication_people.als#L47) | OSアカウント, サービスアカウント, ログイン中の利用者 | [`Execution`](communication_people.als#L91)、[`PhysicalPaths`](communication_routes.als#L137) |
| `role` | [`role`](communication_people.als#L77) | 依頼者, 調整者, 実行者, レビュー担当, 観測者。[永続するRole](#destinations)と区別 | [`accepts`](communication_routes.als#L124)、[`Conversations`](communication_routes.als#L179) |
| `work_context` | [`work_context`](communication_people.als#L77) | プロジェクト, チーム, タスク, リポジトリ, 作業ディレクトリ | [`Conversations`](communication_routes.als#L179)、[`PerDestination`](communication_mail.als#L45)、[`DriverContract`](communication_team.als#L34) |

### 参加者の識別と権限

| 項目 | Alloy | 値の例・構成要素 | 関係を制約する主な規則 |
| --- | --- | --- | --- |
| `actor_key` | [`actor_key`](communication_people.als#L74) | 観測元 × host × 外部の識別子 | [`IdentityBinding`](communication_people.als#L115)、[`addressable`](communication_people.als#L140)、[`eligible`](communication_observation.als#L56) |
| `actor_name` | [`actor_name`](communication_people.als#L74) | 表示名 | [`IdentityBinding`](communication_people.als#L115) |
| `session_reference` | [`session_reference`](communication_people.als#L75) | ランタイム固有のセッション参照, Mailの登録主体 | [`IdentityBinding`](communication_people.als#L115)、[`PhysicalPaths`](communication_routes.als#L137) |
| `incarnation` | [`incarnation`](communication_people.als#L76) | 同じ参加者の起動ごとの世代 | [`IdentityBinding`](communication_people.als#L115)、[`addressable`](communication_people.als#L140) |
| `parent_actor` | [`parent_actor`](communication_people.als#L76) | 親のActor Instance, なし | [`IdentityBinding`](communication_people.als#L115)、[`Conversations`](communication_routes.als#L179) |
| `focus` | [`focus`](communication_people.als#L77) | map, node | [`Conversations`](communication_routes.als#L179) |
| `participation` | [`participation`](communication_people.als#L70) | editor, reader, mail-only | [`permitted`](communication_people.als#L85)、[`authorized`](communication_sync.als#L65) |
| `registration` | [`registration`](communication_people.als#L78) | 登録名, 端末, 登録世代, ロール, 許可範囲, 有効期限 | [`addressable`](communication_people.als#L140)、[`permitted`](communication_people.als#L85)、[`accepts`](communication_routes.als#L124)、[`eligible`](communication_observation.als#L56)、[`authorized`](communication_sync.als#L65)、[`evidenceFor`](communication_sync.als#L201) |
| `authority` | [`authority`](communication_people.als#L71) | current, revoked, unknown | [`addressable`](communication_people.als#L140)、[`permitted`](communication_people.als#L85)、[`accepts`](communication_routes.als#L124)、[`authorized`](communication_sync.als#L65)、[`unknown_reason`](communication_sync.als#L205) |
| `capabilities` | [`capabilities`](communication_people.als#L71) | 読取り, 編集, 送信, 返信, 起動, 制御など個別の許可 | [`permitted`](communication_people.als#L85)、[`authorized`](communication_sync.als#L65) |
| `lifecycle` | [`lifecycle`](communication_people.als#L78) | starting, thinking, tool-running, awaiting-user, blocked, idle, completed, failed, disconnected, unobservable | [`addressable`](communication_people.als#L140) |
| `observation` | [`observation`](communication_people.als#L78) | observed, unobservable | [`addressable`](communication_people.als#L140)、[`eligible`](communication_observation.als#L56) |

### 通信の関係と経路

| 項目 | Alloy | 値の例・構成要素 | 関係を制約する主な規則 |
| --- | --- | --- | --- |
| `participant_pair` | [`participant_pair`](communication_routes.als#L89) | human→human, human→AI agent, AI agent→human, AI agent→AI agent | [`participant_pair`](communication_routes.als#L89)、[`cardinality`](communication_routes.als#L95)、[`Conversations`](communication_routes.als#L179) |
| `endpoint_kind` | [`endpoint_kind`](communication_routes.als#L57) | agent, アプリ, サービス, データベース, 表示先 | [`PhysicalPaths`](communication_routes.als#L137)、[`Conversations`](communication_routes.als#L179) |
| `endpoint_role` | [`endpoint_role`](communication_routes.als#L84) | 発行者, 作成端末, 送信者, 送信端末, 中継先, 受信端末, 受信者, 実行先, 判定者, 観測者 | [`participant_pair`](communication_routes.als#L89)、[`cardinality`](communication_routes.als#L95)、[`Conversations`](communication_routes.als#L179)、[`sameCommand`](communication_sync.als#L56) |
| `cardinality` | [`cardinality`](communication_routes.als#L95) | 1対1, 1対多, 多対1, 多対多 | [`cardinality`](communication_routes.als#L95)、[`mail_route`](communication_mail.als#L29) |
| `direction` | [`direction`](communication_routes.als#L99) | 片方向, 双方向 | [`cardinality`](communication_routes.als#L95)、[`mail_route`](communication_mail.als#L29) |
| `interaction` | [`interaction`](communication_routes.als#L71) | 同期呼出し, 非同期メッセージ, 要求と応答, 通知, 購読, 定期取得 | [`Conversations`](communication_routes.als#L179) |
| `placement` | [`placement`](communication_routes.als#L103) | 同一プロセス, 同一端末の別プロセス, 別端末 | [`placement`](communication_routes.als#L103)、[`Conversations`](communication_routes.als#L179) |
| `topology` | [`topology`](communication_routes.als#L71) | 同一端末の共有ストレージ, peer間の直接配送, サーバー経由の同期, 観測元からの配信 | [`Conversations`](communication_routes.als#L179)、[`PerDestination`](communication_mail.als#L45)、[`TeamTransfers`](communication_team.als#L106)、[`Binding`](communication.als#L30) |
| `system` | [`system`](communication_routes.als#L71) | M3E, ORRERY Telemetry Mail, agmsg | [`Conversations`](communication_routes.als#L179)、[`RetryPolicy`](communication_recovery.als#L47)、[`Binding`](communication.als#L30) |
| `component` | [`component`](communication_routes.als#L57) | viewer, MCPクライアント, MCPサーバー, local, remote, Mail, peer, 同期クライアント, 同期サーバー, Dashboard | [`PhysicalPaths`](communication_routes.als#L137)、[`Conversations`](communication_routes.als#L179)、[`TeamTransfers`](communication_team.als#L106)、[`Replication`](communication_sync.als#L78)、[`Binding`](communication.als#L30)、[`LocalOperations`](communication.als#L10) |
| `interface` | [`interface`](communication_routes.als#L67) | GUI, CLI, MCP, HTTP API, hook, ファイル, データベース | [`PhysicalPaths`](communication_routes.als#L137)、[`LocalOperations`](communication.als#L10) |
| `transport` | [`transport`](communication_routes.als#L67) | 標準入出力, ローカルファイル, HTTP, HTTPS, Server-Sent Events, Bolt | [`placement`](communication_routes.als#L103)、[`PhysicalPaths`](communication_routes.als#L137)、[`Conversations`](communication_routes.als#L179)、[`TeamTransfers`](communication_team.als#L106)、[`Replication`](communication_sync.als#L78) |
| `network_path` | [`network_path`](communication_routes.als#L68) | ループバック, LAN, Tailscale, SSHトンネル | [`placement`](communication_routes.als#L103)、[`PhysicalPaths`](communication_routes.als#L137) |
| `address` | [`address`](communication_routes.als#L68) | host, ポート, URL, APIのパス, ファイルパス。[論理宛先](#destinations)と区別 | [`PhysicalPaths`](communication_routes.als#L137) |
| `authentication` | [`authentication`](communication_routes.als#L68) | ログイン, 端末トークン, 登録トークン, 相互TLS, 接続先の証明書 | [`PhysicalPaths`](communication_routes.als#L137)、[`accepts`](communication_routes.als#L124)、[`PerDestination`](communication_mail.als#L45)、[`mail_deduplication`](communication_mail.als#L26) |
| `access_policy` | [`access_policy`](communication_routes.als#L69) | ペアの許可, ロール, 端末登録, scope, 有効期限, 失効 | [`accepts`](communication_routes.als#L124)、[`PerDestination`](communication_mail.als#L45) |
| `protocol_version` | [`protocol_version`](communication_routes.als#L69) | API版, スキーマ版, 対応機能, 互換性 | [`accepts`](communication_routes.als#L124) |

### 通信内容と関連付け

| 項目 | Alloy | 値の例・構成要素 | 関係を制約する主な規則 |
| --- | --- | --- | --- |
| `relation` | [`relation`](communication_routes.als#L85) | conversation, handoff, assignment, attention, spawn, resource-use | [`Conversations`](communication_routes.als#L179) |
| `payload_kind` | [`payload_kind`](communication_routes.als#L73) | メッセージ, 依頼, 付箋, 返信, 受領確認, Command, 差分, snapshot, blob, 状態報告, 観測イベント | [`accepts`](communication_routes.als#L124)、[`Conversations`](communication_routes.als#L179)、[`recipient_progress`](communication_mail.als#L37)、[`Replication`](communication_sync.als#L78) |
| `payload` | [`payload`](communication_routes.als#L85) | 件名, 本文, 説明, 引数, 添付参照, データ量 | [`Conversations`](communication_routes.als#L179)、[`mail_deduplication`](communication_mail.als#L26)、[`TeamTransfers`](communication_team.als#L106)、[`at_most_once`](communication_observation.als#L79)、[`RetryPolicy`](communication_recovery.als#L47) |
| `correlation` | [`correlation`](communication_routes.als#L85) | メッセージ, スレッド, 返信元, 配送, 依頼と版, 操作, Command, 判定回の各識別子 | [`Conversations`](communication_routes.als#L179)、[`ordering`](communication_routes.als#L114)、[`mail_route`](communication_mail.als#L29)、[`mail_deduplication`](communication_mail.als#L26)、[`recipient_progress`](communication_mail.als#L37)、[`TeamTransfers`](communication_team.als#L106)、[`Screens`](communication_observation.als#L85)、[`at_most_once`](communication_observation.als#L79)、[`sameCommand`](communication_sync.als#L56)、[`RetryPolicy`](communication_recovery.als#L47) |
| `time` | [`time`](communication_routes.als#L86) | 作成時刻, 送信開始時刻, 到着時刻, 既読時刻, 応答時刻, 観測時刻, 最終活動時刻 | [`addressable`](communication_people.als#L140)、[`permitted`](communication_people.als#L85)、[`accepts`](communication_routes.als#L124)、[`Conversations`](communication_routes.als#L179)、[`ordering`](communication_routes.als#L114)、[`PerDestination`](communication_mail.als#L45)、[`recipient_progress`](communication_mail.als#L37)、[`eligible`](communication_observation.als#L56)、[`OutboxProtocol`](communication_sync.als#L170)、[`unknown_reason`](communication_sync.als#L205)、[`RetryPolicy`](communication_recovery.als#L47)、[`Binding`](communication.als#L30)、[`LocalOperations`](communication.als#L10) |
| `ordering` | [`ordering`](communication_routes.als#L114) | 因果関係, 送信順, 受信順, 確定順, 取り込み順, 表示順 | [`Conversations`](communication_routes.als#L179)、[`ordering`](communication_routes.als#L114)、[`TeamOrder`](communication_team.als#L75)、[`Replication`](communication_sync.als#L78) |
| `unit` | [`unit`](communication_routes.als#L86) | 1件, 宛先ごと, batch, ページ, 差分, 全体 | [`Conversations`](communication_routes.als#L179)、[`Replication`](communication_sync.als#L78) |

### 配送と付箋

| 項目 | Alloy | 値の例・構成要素 | 関係を制約する主な規則 |
| --- | --- | --- | --- |
| `mail_address` | [`mail_address`](communication_mail.als#L20) | ローカル宛先, 名前@peer, 名前@プロジェクト | [`PerDestination`](communication_mail.als#L45)、[`mail_route`](communication_mail.als#L29) |
| `peer_access` | [`peer_access`](communication_mail.als#L14) | 無効, メールだけ, 全部 | [`PerDestination`](communication_mail.als#L45) |
| `mail_route` | [`mail_route`](communication_mail.als#L29) | 手元宛て, peer宛て, 混在, 同報, 元の送信者への返信 | [`PerDestination`](communication_mail.als#L45)、[`mail_route`](communication_mail.als#L29) |
| `mail_deduplication` | [`mail_deduplication`](communication_mail.als#L26) | 認証した送信元 × delivery_id | [`mail_deduplication`](communication_mail.als#L26)、[`PerDestination`](communication_mail.als#L45) |
| `mail_delivery` | [`mail_delivery`](communication_mail.als#L21) | 未送信, 接続不能, 結果不明, 拒否, 受領確認済み | [`mail_deduplication`](communication_mail.als#L26)、[`PerDestination`](communication_mail.als#L45)、[`recipient_progress`](communication_mail.als#L37)、[`Binding`](communication.als#L30)、[`completion`](communication.als#L116) |
| `recipient_progress` | [`recipient_progress`](communication_mail.als#L37) | 到着, 既読, 明示的な受領確認, 返信 | [`recipient_progress`](communication_mail.als#L37) |
| `display_target` | [`display_target`](communication_observation.als#L46) | Dashboard, Mobile, Reader, cockpit | [`Screens`](communication_observation.als#L85)、[`visible`](communication_observation.als#L67) |
| `sticker_identity` | [`sticker_identity`](communication_observation.als#L46) | 発行元, 依頼, 版, 操作, 表示先 | [`Screens`](communication_observation.als#L85)、[`visible`](communication_observation.als#L67)、[`at_most_once`](communication_observation.als#L79)、[`concurrency`](communication.als#L70) |

### チーム通信

| 項目 | Alloy | 値の例・構成要素 | 関係を制約する主な規則 |
| --- | --- | --- | --- |
| `agent_driver` | [`agent_driver`](communication_team.als#L29) | claude-code, codex, gemini, antigravity, copilot, opencode, grok-build, cursor, devin, hermes, agmsg-app, ext-tool, app-addon | [`DriverContract`](communication_team.als#L34) |
| `terminal_driver` | [`terminal_driver`](communication_team.als#L30) | herdr, tmux, plain, orca, claude-desktop, codex-app | [`DriverContract`](communication_team.als#L34) |
| `storage_driver` | [`storage_driver`](communication_team.als#L30) | sqlite, jsonl, sqlite-sync | [`TeamTransfers`](communication_team.als#L106) |
| `delivery_mode` | [`delivery_mode`](communication_team.als#L31) | monitor, turn, both, off, agmsgd | [`DriverContract`](communication_team.als#L34) |
| `notification_path` | [`notification_path`](communication_team.als#L31) | フック, Monitor, agmsgdによる直接通知, 外部ツール（slack / jev） | [`DriverContract`](communication_team.als#L34)、[`TeamTransfers`](communication_team.als#L106) |
| `team_identity` | [`team_identity`](communication_team.als#L29) | チーム, メンバー, 端末, セッション, 接続先の対応 | [`DriverContract`](communication_team.als#L34)、[`TeamTransfers`](communication_team.als#L106) |
| `team_storage` | [`team_storage`](communication_team.als#L32) | ローカル記録（shared / per-team）, 参照サーバーのPostgreSQL | [`TeamTransfers`](communication_team.als#L106)、[`TeamOrder`](communication_team.als#L75) |
| `message_identity` | [`message_identity`](communication_team.als#L57) | チーム, メッセージの識別子, 内容, チーム内の連番 | [`TeamTransfers`](communication_team.als#L106)、[`TeamOrder`](communication_team.als#L75)、[`Binding`](communication.als#L30) |
| `team_progress` | [`team_progress`](communication_team.als#L69) | 送信応答, サーバーの採番, 端末別の取り込み位置, メンバー別の連続既読位置, 飛び越した個別既読 | [`TeamTransfers`](communication_team.als#L106)、[`TeamOrder`](communication_team.als#L75)、[`completion`](communication.als#L116) |
| `retention` | [`retention`](communication_team.als#L61) | 保持範囲, tombstone, 再同期の要否 | [`TeamOrder`](communication_team.als#L75) |

### 編集と複製

| 項目 | Alloy | 値の例・構成要素 | 関係を制約する主な規則 |
| --- | --- | --- | --- |
| `replica_role` | [`replica_role`](communication_sync.als#L30) | local, remote, 閲覧専用の取得先 | [`Replication`](communication_sync.als#L78)、[`authorized`](communication_sync.als#L65)、[`CutoverPolicy`](communication_recovery.als#L28)、[`LocalOperations`](communication.als#L10) |
| `sync_identity` | [`sync_identity`](communication_sync.als#L30) | workspaceId × historyId × epoch | [`Replication`](communication_sync.als#L78)、[`authorized`](communication_sync.als#L65)、[`sameCommand`](communication_sync.als#L56)、[`evidenceFor`](communication_sync.als#L201)、[`CutoverPolicy`](communication_recovery.als#L28)、[`commonPrefix`](communication_recovery.als#L105) |
| `data_scope` | [`data_scope`](communication_sync.als#L34) | workspace, map, scope, node, edge, 属性, blob | [`Replication`](communication_sync.als#L78)、[`sameCommand`](communication_sync.als#L56)、[`evidenceFor`](communication_sync.als#L201)、[`coverage`](communication_sync.als#L217)、[`commonPrefix`](communication_recovery.als#L105) |
| `sync_operation` | [`sync_operation`](communication_sync.als#L46) | clone, push, pull, 結果照会, 照合, 再clone, scope取得, 到達判定, 端末報告, 表示報告 | [`authorized`](communication_sync.als#L65)、[`Replication`](communication_sync.als#L78)、[`Binding`](communication.als#L30) |
| `map_operation` | [`map_operation`](communication_sync.als#L41) | create, delete, rename, columns | [`Replication`](communication_sync.als#L78)、[`concurrency`](communication.als#L70) |
| `molecule` | [`molecule`](communication_sync.als#L41) | SetField, Create, Delete, Reorder, Reparent, Group, Dissolve, Split, Join, Scopen, Unscopen, Link, Unlink, Relink | [`Replication`](communication_sync.als#L78)、[`concurrency`](communication.als#L70) |
| `command` | [`command`](communication_sync.als#L47) | Commandの識別子, 発行者, 操作者, 作成端末, 送信端末, 基準の確定地点, 意図, 対象, 変更前後, 依存関係, Undo元 | [`Replication`](communication_sync.als#L78)、[`sameCommand`](communication_sync.als#L56)、[`OutboxProtocol`](communication_sync.als#L170)、[`RetryPolicy`](communication_recovery.als#L47)、[`completeCopy`](communication_recovery.als#L119)、[`Binding`](communication.als#L30)、[`concurrency`](communication.als#L70)、[`LocalOperations`](communication.als#L10) |
| `local_data` | [`local_data`](communication_sync.als#L31) | confirmed, working, outbox, conflicts | [`Replication`](communication_sync.als#L78)、[`OutboxProtocol`](communication_sync.als#L170)、[`LocalOperations`](communication.als#L10) |
| `storage` | [`storage`](communication_sync.als#L31) | Neo4jのstore, journal, snapshot, 結果記録, blob | [`Replication`](communication_sync.als#L78)、[`commonPrefix`](communication_recovery.als#L105) |
| `outbox` | [`outbox`](communication_sync.als#L53) | 送信候補の固定, 実際の送信開始, 結果不明, 依存による保留, 結果取得, 整理 | [`OutboxProtocol`](communication_sync.als#L170)、[`Binding`](communication.als#L30)、[`LocalOperations`](communication.als#L10) |
| `push_result` | [`push_result`](communication_sync.als#L47) | committed, no-op, duplicate, conflict, rejected | [`Replication`](communication_sync.als#L78)、[`Binding`](communication.als#L30) |
| `lookup_result` | [`lookup_result`](communication_sync.als#L47) | 元の処理結果, unknown | [`sameCommand`](communication_sync.als#L56)、[`Replication`](communication_sync.als#L78)、[`OutboxProtocol`](communication_sync.als#L170)、[`completeCopy`](communication_recovery.als#L119) |
| `remote_state` | [`remote_state`](communication_sync.als#L46) | ok, unreachable, refused | [`authorized`](communication_sync.als#L65)、[`Replication`](communication_sync.als#L78) |
| `assessment` | [`assessment`](communication_sync.als#L195) | 判定開始時の対象端末集合, 登録世代, 必要な範囲, 目標の確定地点, 報告の鮮度 | [`evidenceFor`](communication_sync.als#L201)、[`unknown_reason`](communication_sync.als#L205)、[`coverage`](communication_sync.als#L217)、[`completion`](communication.als#L116) |
| `device_report` | [`device_report`](communication_sync.als#L192) | 端末別の保存地点, 範囲別の到達地点, 未送信件数, 結果不明件数, 競合件数, 表示中のmapと描画地点 | [`evidenceFor`](communication_sync.als#L201)、[`unknown_reason`](communication_sync.als#L205)、[`coverage`](communication_sync.als#L217)、[`completion`](communication.als#L116) |
| `coverage` | [`coverage`](communication_sync.als#L217) | empty, unknown, behind, reached | [`coverage`](communication_sync.als#L217)、[`completion`](communication.als#L116) |
| `unknown_reason` | [`unknown_reason`](communication_sync.als#L205) | revoked, missing, expired, regressed | [`unknown_reason`](communication_sync.als#L205)、[`coverage`](communication_sync.als#L217) |

### 依頼・実行・画面

| 項目 | Alloy | 値の例・構成要素 | 関係を制約する主な規則 |
| --- | --- | --- | --- |
| `source_format` | [`source_format`](communication_observation.als#L31) | codex-app-v1, orrery-v1, orrery-mail | [`Screens`](communication_observation.als#L85)、[`Binding`](communication.als#L30) |
| `source_state` | [`source_state`](communication_observation.als#L31) | connected, stale, unobservable, disabled | [`eligible`](communication_observation.als#L56)、[`Screens`](communication_observation.als#L85) |
| `provenance` | [`provenance`](communication_observation.als#L48) | 観測元, host, 元の記録, 観測時刻, revision | [`eligible`](communication_observation.als#L56)、[`Screens`](communication_observation.als#L85) |
| `notice` | [`notice`](communication_observation.als#L48) | report, snapshot, reconnect | [`Screens`](communication_observation.als#L85)、[`visible`](communication_observation.als#L67) |
| `effect` | [`effect`](communication_observation.als#L41) | reply, dismiss, display, close, unknown, unsupported | [`Screens`](communication_observation.als#L85)、[`at_most_once`](communication_observation.als#L79)、[`concurrency`](communication.als#L70) |
| `resolution` | [`resolution`](communication_observation.als#L49) | unresolved, resolved, unknown | [`visible`](communication_observation.als#L67) |
| `delivery` | [`delivery`](communication_observation.als#L49) | undelivered, delivered, unknown | [`Screens`](communication_observation.als#L85) |
| `acceptance` | [`acceptance`](communication_observation.als#L49) | unaccepted, accepted, rejected, unknown | [`Screens`](communication_observation.als#L85) |
| `termination` | [`termination`](communication_observation.als#L50) | open, closed, unknown | [`visible`](communication_observation.als#L67)、[`Screens`](communication_observation.als#L85) |
| `verification` | [`verification`](communication_observation.als#L50) | unverified, verified, unknown | [`Screens`](communication_observation.als#L85) |
| `application` | [`application`](communication_observation.als#L50) | shown, hidden, unknown | [`visible`](communication_observation.als#L67)、[`Screens`](communication_observation.als#L85) |
| `once` | [`at_most_once`](communication_observation.als#L79) | 外部効果を高々一度に制限できるか | [`at_most_once`](communication_observation.als#L79) |
| `external_command` | [`external_command`](communication_observation.als#L41) | requested, accepted, submitted, observed-finished, verified, rejected, failed, unknown-outcome | [`Screens`](communication_observation.als#L85)、[`at_most_once`](communication_observation.als#L79)、[`completion`](communication.als#L116) |

### 障害と復旧

| 項目 | Alloy | 値の例・構成要素 | 関係を制約する主な規則 |
| --- | --- | --- | --- |
| `fault` | [`fault`](communication_routes.als#L87) | 未接続, 切断, 遅延, 通信の分断, 欠落, 重複, 順序逆転, 応答消失, サイズ超過, 期限切れ, 権限失効, プロセス停止, 媒体喪失 | [`accepts`](communication_routes.als#L124)、[`ordering`](communication_routes.als#L114)、[`Conversations`](communication_routes.als#L179)、[`PerDestination`](communication_mail.als#L45)、[`RetryPolicy`](communication_recovery.als#L47)、[`Binding`](communication.als#L30) |
| `concurrency` | [`concurrency`](communication.als#L70) | 同時編集, 編集と削除, Undoと他者の編集, 同時返信, 返信と却下, 旧remoteと新remote | [`CutoverPolicy`](communication_recovery.als#L28)、[`concurrency`](communication.als#L70) |
| `retry` | [`retry`](communication_recovery.als#L44) | タイムアウト, 再試行回数, 再送期限, 元の識別子と内容, 重複排除, 照会のみ | [`RetryPolicy`](communication_recovery.als#L47)、[`Binding`](communication.als#L30) |
| `reconnection` | [`reconnection`](communication_recovery.als#L45) | 再認証, 再登録, 世代照合, 差分再取得, 再照会, 再描画 | [`RetryPolicy`](communication_recovery.als#L47) |
| `integrity` | [`integrity`](communication_routes.als#L87) | 内容一致, checksum, 欠番, 連続性, 履歴と世代の一致 | [`Conversations`](communication_routes.als#L179)、[`Replication`](communication_sync.als#L78)、[`commonPrefix`](communication_recovery.als#L105) |
| `failover` | [`failover`](communication_recovery.als#L14) | 計画切替, 分断中の切替案 | [`CutoverPolicy`](communication_recovery.als#L28)、[`concurrency`](communication.als#L70) |
| `write_authority` | [`write_authority`](communication_recovery.als#L14) | writer lease, 旧remoteの失効記録, 昇格記録, fencing token | [`CutoverPolicy`](communication_recovery.als#L28) |
| `recovery_evidence` | [`recovery_evidence`](communication_recovery.als#L88) | コピー元, 管理記録, 必要なscope, 範囲別の連続地点, 信頼できる最終地点, 保持したCommandの結果 | [`commonPrefix`](communication_recovery.als#L105)、[`completeCopy`](communication_recovery.als#L119) |
| `recovery_result` | [`recovery_result`](communication_recovery.als#L110) | 復旧地点, 欠落範囲, 照会不能のCommand, 完全復旧の判定 | [`commonPrefix`](communication_recovery.als#L105)、[`completeCopy`](communication_recovery.als#L119) |
| `completion` | [`completion`](communication.als#L116) | 宛先別受領, メンバー別既読, 実行結果, 端末別保存, 範囲別到達, 画面別反映, 全対象の到達 | [`completion`](communication.als#L116) |

## 関係と組み合わせの条件

同じ行の項目は一つの条件に関係する。行内の全ての項目が互いに直接制限し合うとは限らない。複数条件は同じインスタンス上で同時に評価する。

| 入口 | 一緒に扱う項目 | 条件 |
| --- | --- | --- |
| [`Execution`](communication_people.als#L91) | `environment`, `device`, `os`, `shell`, `account` | プロセスはOSアカウントを1つ持つ。ネイティブではホストと同じOSを使い、WSLではWindows上のLinuxを使う。cmdはWindowsで動く。 |
| [`Execution`](communication_people.als#L91) | `model`, `model_version`, `provider`, `runtime`, `agent_kind`, `execution_unit` | AI agentのセッションにはランタイムとモデル区分がある。版が既知なら同じモデル系列に属する。humanのセッションにモデルは割り当てない。 |
| [`compatibleWith`](communication_people.als#L156) | `model`, `provider`, `runtime`, `device`, `os`, `agent_kind` | 配備表を指定した場合は、端末とOS、導入済みランタイム、提供元とランタイムの双方が提供する系列を照合する。不明は適合の根拠にならない。 |
| [`Execution`](communication_people.als#L91) | `terminal`, `client`, `display_unit`, `os` | CLIには端末を要する。デスクトップ専用端末、モバイルのOS、ペインの端末、常駐サービスの画面なしを区別する。 |
| [`IdentityBinding`](communication_people.als#L115) | `actor_key`, `actor_name`, `incarnation`, `session_reference`, `execution_unit`, `parent_actor`, `device` | 観測元・ホスト・外部参照と起動世代で区別する。同名を許し、同じ主体の同じセッションでは参照を揃える。親子に閉路を作らない。 |
| [`addressable`](communication_people.als#L140) | `actor_key`, `incarnation`, `lifecycle`, `observation`, `registration`, `authority`, `time` | 宛先は起動世代が一致し、観測でき、登録が有効な一意の主体に限る。切断・観測不能時は除外する。 |
| [`permitted`](communication_people.als#L85) | `registration`, `authority`, `capabilities`, `participation`, `time` | 登録が現行で期限内かつ当該操作を許す場合に限る。readerは読取り、mail-onlyは送信・返信に限定する。 |
| [`participant_pair`](communication_routes.als#L89) | `agent_kind`, `participant_pair`, `endpoint_role` | 送信者と受信者の種別からhumanとAI agentの4通りを導出する。 |
| [`cardinality`](communication_routes.als#L95) | `cardinality`, `direction`, `participant_pair`, `endpoint_role` | 同一フローの送信者集合と受信者集合で多重度を決め、逆向きの配送があるときだけ双方向とする。 |
| [`PhysicalPaths`](communication_routes.als#L137) | `endpoint_kind`, `component`, `display_unit`, `execution_unit`, `device` | 表示先と表示セッションのプロセスを一致させる。代理実行は主体と同じホスト、サービスにはサービスの型を要求する。 |
| [`placement`](communication_routes.als#L103) | `placement`, `execution_unit`, `device`, `network_path`, `transport` | 同一プロセス、同一ホストの別プロセス、別ホストを導出する。標準入出力・ローカルファイル・ループバックではホストをまたげない。 |
| [`PhysicalPaths`](communication_routes.als#L137) | `interface`, `transport`, `network_path`, `address`, `component` | 宛先ホスト、ポート、URL、APIパス、ファイルパスを経路に合わせる。Boltはデータベース用、MCPは標準入出力またはHTTP系を使う。 |
| [`PhysicalPaths`](communication_routes.als#L137) | `authentication`, `account`, `transport`, `network_path`, `session_reference` | ログインにはログイン主体、登録トークンにはMail登録を要する。端末トークンはHTTPSまたはループバック・トンネル内HTTPに限定する。 |
| [`accepts`](communication_routes.als#L124) | `access_policy`, `authentication`, `role`, `registration`, `authority`, `protocol_version`, `payload_kind`, `fault`, `time` | 受理時点の許可、対応機能、障害を照合する。互換性なし、未対応の内容、失効、期限切れ、サイズ超過なら受理しない。 |
| [`Conversations`](communication_routes.als#L179) | `system`, `topology`, `interaction`, `placement`, `transport`, `payload_kind`, `unit` | 同一ストレージは同じホスト、直接配送は別ホスト。配信は通知・購読・定期取得に限る。SSE、ページ、差分、全体ごとに内容を制限する。 |
| [`Conversations`](communication_routes.als#L179) | `endpoint_role`, `endpoint_kind`, `role`, `component`, `participant_pair` | 送受信プロセスと人・AI agentを分けて結び、観測者には観測の役割を要求する。中継先だけは複数可。 |
| [`Conversations`](communication_routes.als#L179) | `relation`, `parent_actor`, `work_context`, `focus`, `payload_kind`, `payload` | 起動は親子、割当てはタスク、注意喚起は依頼か付箋、資源利用は対象か添付を要する。Commandは引数、blobは添付を持つ。 |
| [`Conversations`](communication_routes.als#L179) | `payload`, `payload_kind`, `correlation`, `time`, `ordering`, `system` | 返信・受領確認は同一システムの到着した先行配送に対応し、差出人と宛先を反転する。同じ相関を持つ配送では送信者と内容を保つ。 |
| [`ordering`](communication_routes.als#L114) | `ordering`, `time`, `correlation`, `fault` | 返信関係の推移閉包を因果順とする。送信順・到着順・確定順・取込順・表示順はそれぞれ該当時刻から求める。順序逆転には逆順の2件が必要。 |
| [`Conversations`](communication_routes.als#L179) | `fault`, `time`, `integrity`, `payload_kind` | 未接続・サイズ超過では送信開始なし、分断・欠落では到着なし、応答消失では送信済みで返答なし。媒体喪失時はその経路で取り込めない。 |
| [`PerDestination`](communication_mail.als#L45) | `mail_address`, `mail_route`, `peer_access`, `topology`, `authentication`, `access_policy`, `work_context` | peer宛ては別ホスト間で相互TLSとペア許可を要する。プロジェクト宛てには対応する作業文脈が要る。メール専用許可で起動はできない。 |
| [`mail_route`](communication_mail.als#L29) | `mail_route`, `cardinality`, `correlation`, `mail_address`, `direction` | 手元宛てとpeer宛ては混在できる。同一相関の複数宛先を同報とし、元の送信者への返信を識別する。 |
| [`mail_deduplication`](communication_mail.als#L26) | `mail_deduplication`, `authentication`, `correlation`, `payload`, `mail_delivery` | 受信先ごとに認証した送信元と配送キーで保存を一意にする。同じ記録では宛先と内容も一致する。 |
| [`PerDestination`](communication_mail.als#L45) | `mail_delivery`, `fault`, `time`, `mail_deduplication` | 応答と保存記録から宛先ごとに送信前・接続不能・結果不明・拒否・受領確認済みを区別する。応答消失後にも記録が残り得る。 |
| [`recipient_progress`](communication_mail.als#L37) | `recipient_progress`, `mail_delivery`, `correlation`, `time`, `payload_kind` | 到着、既読、明示的な受領確認、返信を別々に求める。受領応答だけから既読は決まらない。 |
| [`DriverContract`](communication_team.als#L34) | `agent_driver`, `terminal_driver`, `runtime`, `terminal`, `client`, `team_identity`, `work_context` | ドライバーの対象ランタイム、接続した端末、チームを一致させる。アプリ・外部ツールには別の入口がある。 |
| [`DriverContract`](communication_team.als#L34) | `agent_driver`, `delivery_mode`, `notification_path` | 本家の宣言と常駐プロセス経由の追加経路を分け、turn、monitor、両方、停止、agmsgdから通知先を制約する。外部ツールは専用経路を使う。 |
| [`TeamTransfers`](communication_team.als#L106) | `team_identity`, `team_storage`, `storage_driver`, `topology`, `device`, `transport`, `component` | 共有ファイルでは同じ端末と保存方式、サーバー経由では同じ接続先を使う。参照サーバーの台帳をPostgreSQLに対応させる。 |
| [`TeamTransfers`](communication_team.als#L106) | `message_identity`, `team_identity`, `payload`, `correlation`, `notification_path`, `team_progress` | 書き手と受け手のチームを揃える。サーバーが受理した行は送信者・キー・内容と一致する。保存・通知・取込み・既読は別々に記録する。 |
| [`TeamOrder`](communication_team.als#L75) | `team_progress`, `message_identity`, `retention`, `team_storage`, `ordering` | 同一チーム・接続先内で連番とメッセージを一意にする。連続位置は欠番を越えない。個別既読と削除記録を区別し、保持範囲外は再同期を要する。 |
| [`Screens`](communication_observation.als#L85) | `sticker_identity`, `display_target`, `display_unit`, `client`, `correlation`, `effect` | 発行元・依頼・版に操作と表示先を結ぶ。別の版の操作を参照できない。モバイルとDashboardのクライアントを制限する。 |
| [`eligible`](communication_observation.als#L56) | `actor_key`, `registration`, `provenance`, `source_state`, `observation`, `time` | 観測元・ホスト・外部参照・登録世代が現行の一意な編集者と一致し、接続中の場合にだけ現在の宛先として使える。 |
| [`Screens`](communication_observation.als#L85) | `source_format`, `source_state`, `notice`, `provenance`, `verification` | 古い観測を新しい状態報告として扱えない。観測形式によって検証結果が表現できない場合は不明にする。 |
| [`visible`](communication_observation.als#L67) | `resolution`, `termination`, `application`, `notice`, `sticker_identity`, `display_target` | 解消済み・閉鎖済みの依頼を隠す。別画面への通知遅延は許すが、再接続後の照合または新版の到着後に旧版を復活させない。 |
| [`Screens`](communication_observation.als#L85) | `delivery`, `acceptance`, `termination`, `verification`, `application`, `external_command`, `effect` | 未配送なら受諾済み・検証済みを許さない。外部実行の検証には実行と証拠が必要。表示だけでは受諾を決めない。 |
| [`at_most_once`](communication_observation.als#L79) | `once`, `sticker_identity`, `external_command`, `effect`, `correlation`, `payload` | 依頼の版ごとの排他と、実行先での操作キーによる重複排除をともに求める。同じキーの異なる入力は両方を受理できない。 |
| [`Replication`](communication_sync.als#L78) | `replica_role`, `component`, `sync_identity`, `local_data`, `storage` | remoteが確定を担い、編集用localが確認済み・作業中・outbox・競合を持つ。閲覧用の部分複製にjournalと結果記録を渡さない。 |
| [`authorized`](communication_sync.als#L65) | `sync_operation`, `replica_role`, `participation`, `registration`, `capabilities`, `authority`, `sync_identity`, `remote_state` | サーバー到達、履歴一致、登録と権限を照合する。範囲限定のreaderは許可された範囲の取得だけが可能。確定時には失効も検査する。 |
| [`Replication`](communication_sync.als#L78) | `data_scope`, `map_operation`, `molecule`, `command`, `sync_identity` | 同一workspace内にある対象にmap操作または操作の分子を一つ指定する。操作の分子は既存14種の原子展開を参照する。依存・Undoに閉路を作らない。 |
| [`Replication`](communication_sync.als#L78) | `sync_operation`, `unit`, `payload_kind`, `integrity`, `transport`, `storage`, `remote_state` | 同期操作に応じて本体・送信単位・必要な保存先が決まる。取込みには内容・checksum・欠番・連続性・履歴の検査を全て要する。 |
| [`sameCommand`](communication_sync.als#L56) | `command`, `correlation`, `endpoint_role`, `sync_identity`, `data_scope`, `lookup_result` | 識別子だけでなく発行者・操作者・作成端末・基点・対象・操作・変更前後・依存・Undo元まで照合する。内容違いの結果流用を許さない。 |
| [`Replication`](communication_sync.als#L78) | `command`, `push_result`, `lookup_result`, `sync_operation`, `ordering`, `remote_state` | 確定・実差分なし・重複・競合・拒否を分ける。結果照会は記録した元の結果か不明を返し、新しい確定を起こさない。 |
| [`OutboxProtocol`](communication_sync.als#L170) | `outbox`, `command`, `local_data`, `time`, `lookup_result` | 候補固定と送信開始を分ける。依存する先行操作の結果不明時は保留する。結果の証拠なしに整理できない。 |
| [`evidenceFor`](communication_sync.als#L201) | `assessment`, `registration`, `device_report`, `sync_identity`, `data_scope` | 判定回・登録・履歴と全ての必要範囲を照合し、報告の確認済み地点がremoteの末尾を越える場合は採用しない。 |
| [`unknown_reason`](communication_sync.als#L205) | `unknown_reason`, `authority`, `device_report`, `assessment`, `time` | 失効、報告の欠落または曖昧さ、期限切れ、地点の後退を識別する。判定途中の再登録では元の対象を差し替えない。 |
| [`coverage`](communication_sync.als#L217) | `coverage`, `unknown_reason`, `device_report`, `assessment`, `data_scope` | 対象なし、未確認を含む、部分的な遅れ、全対象の全範囲到達の順に判定する。最高番号だけで全台到達にしない。 |
| [`RetryPolicy`](communication_recovery.als#L47) | `retry`, `reconnection`, `fault`, `time`, `system`, `command`, `correlation`, `payload` | 送信前と送信後を分け、再送するなら期限内に同じ識別子と内容を使う。Mailは送信開始後の不明を再送しない。M3Eは世代を照合して元の結果を問い合わせる。 |
| [`CutoverPolicy`](communication_recovery.als#L28) | `failover`, `write_authority`, `sync_identity`, `replica_role`, `concurrency` | 履歴を保ち世代を替える。計画切替は停止と永続失効、分断中の案はfencing tokenを要する。昇格後は新remoteだけが書ける。 |
| [`commonPrefix`](communication_recovery.als#L105) | `recovery_evidence`, `recovery_result`, `integrity`, `storage`, `sync_identity`, `data_scope` | 同一履歴のコピーを統合し、管理記録と全必須範囲が0から連続する最大地点を求める。ヘッダーの最大番号では欠落を埋めない。 |
| [`completeCopy`](communication_recovery.als#L119) | `recovery_result`, `recovery_evidence`, `command`, `lookup_result` | 信頼できる最終地点に連続地点が一致するときだけ完全復旧とする。結果記録のないCommandは別に列挙する。 |
| [`Binding`](communication.als#L30) | `system`, `component`, `topology`, `source_format`, `mail_delivery`, `message_identity`, `sync_operation` | 各配送をMail、チーム通信、M3E同期、観測配信のどれか一つに対応させる。観測配信には確定操作がない。 |
| [`Binding`](communication.als#L30) | `outbox`, `push_result`, `retry`, `fault`, `time`, `command` | 送信したpushには対応する送信開始が要る。確定直後の応答消失では結果不明を残すか、後の結果照合の証拠を要する。 |
| [`concurrency`](communication.als#L70) | `concurrency`, `command`, `molecule`, `map_operation`, `effect`, `sticker_identity`, `failover` | 同一基点での編集同士、削除との競合、Undoと他者の編集、同一依頼への二重返信・返信と却下、旧新remoteの同時稼働を識別する。 |
| [`completion`](communication.als#L116) | `completion`, `mail_delivery`, `team_progress`, `external_command`, `device_report`, `coverage`, `assessment`, `display_unit` | 指定した受領、既読、外部結果、端末保存、全範囲の到達、対象画面ごとの描画を独立に判定し、全て揃ったときに限り完了とする。 |
| [`LocalOperations`](communication.als#L10) | `component`, `interface`, `command`, `local_data`, `outbox`, `replica_role`, `time` | viewerまたはMCPからlocalへの編集は作業中の状態に記録する。送信候補と同じCommandを使い、localの保存時刻とremoteの確定時刻を区別する。 |
