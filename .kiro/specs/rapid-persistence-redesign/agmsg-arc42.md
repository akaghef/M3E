# agmsg のチームと端末間同期

**一台で書いたメッセージを、別の端末の同じチームへ運ぶ。** 送信側の保存、サーバーの採番、受信側の取り込み、メンバーの既読は別々の状態である。最後の三つを同じ連番だけで判定すると、未読のメッセージを読み飛ばし得る。

2026-12-31 に取得した [fujibee/agmsg 本家](https://github.com/fujibee/agmsg/blob/25ad5170384a02b313c536b082dda18823b63f64/ARCHITECTURE.ja.md#L7-L27)の [1.10.2](https://github.com/fujibee/agmsg/blob/25ad5170384a02b313c536b082dda18823b63f64/VERSION) を「agmsgc 本家」の参照先と仮定した。ローカルの派生版固有の変更は含めない。[ORRERY Telemetry Mail の宛先別配送](ot-mail-arc42.md) · [M3E の確定と取り込み](multi-device-requirements.md)

| 目的と境界 | 構成と動作 | 判断と検証 |
| --- | --- | --- |
| [1 目的と目標](#goals) | [5 構成要素](#blocks) | [9 設計判断](#decisions) |
| [2 制約](#constraints) | [6 実行時の振る舞い](#runtime) | [10 品質要件](#quality) |
| [3 コンテキストと範囲](#context) | [7 配置](#deployment) | [11 リスクと技術的負債](#risks) |
| [4 解決方針](#strategy) | [8 横断的な概念](#concepts) | [12 用語集](#glossary) |

<a id="goals"></a>

## 1. 目的と目標

異なる AI agent のランタイムから同じチームに読み書きできるようにする。単一マシンでの利用を維持したまま、必要なチームだけを別の端末と同期できる。送信者は自分の書き込みを失わず、受信者は同じメッセージの重複と読み飛ばしを避けたい。

<a id="constraints"></a>

## 2. 制約

既定の構成は Bash と SQLite で動く。ネットワークと常駐サービスは選択制。リモート接続を使う場合、参照実装はチームごとのサーバーと PostgreSQL の永続状態に依存する。接続先のネットワーク境界は運用側が用意する。[既定の依存関係](https://github.com/fujibee/agmsg/blob/25ad5170384a02b313c536b082dda18823b63f64/ARCHITECTURE.ja.md#L7-L14) · [参照サーバーの配置](https://github.com/fujibee/agmsg/blob/25ad5170384a02b313c536b082dda18823b63f64/docs/remote-setup.ja.md#L41-L68) · [ネットワーク境界](https://github.com/fujibee/agmsg/blob/25ad5170384a02b313c536b082dda18823b63f64/docs/remote-setup.ja.md#L261-L275)

<a id="context"></a>

## 3. コンテキストと範囲

| 主体 | 操作の入口 | 結果を確かめる場所 |
| --- | --- | --- |
| 端末 A の送信者 | チーム内でメッセージを送信 | A の履歴、サーバーから得た受領結果 |
| 端末 B の受信者 | 同じチームを取り込み、参加して読む | B の履歴、本人の既読状態 |
| 同期クライアント | サーバーの能力と接続先を照合し、送受信 | 送信の応答、取り込み位置 |
| 参照サーバー | 登録、メッセージの追加・取得、既読の同期 | チーム内の確定順、保存範囲、メンバー別の既読 |

サーバーは転送用の封筒を扱う。各ランタイムへの通知、表示、返信内容の解釈は端末側にある。[境界の定義](https://github.com/fujibee/agmsg/blob/25ad5170384a02b313c536b082dda18823b63f64/docs/design/remote-sync.md#L60-L72) · [サーバーの経路](https://github.com/fujibee/agmsg/blob/25ad5170384a02b313c536b082dda18823b63f64/server/src/app.ts#L232-L306)

<a id="strategy"></a>

## 4. 解決方針

最初の端末でチームとメンバーを識別し、登録と履歴の送信を行う。二台目には同じ識別子と履歴を取り込む。個別に育った同名のチームを自動で併合しない。以後は端末ごとの取り込み位置から差分を取得する。[同一性と接続条件](https://github.com/fujibee/agmsg/blob/25ad5170384a02b313c536b082dda18823b63f64/docs/design/remote-sync.md#L190-L223)

<a id="blocks"></a>

## 5. 構成要素

| 構成要素 | 責務 |
| --- | --- |
| storage driver | SQLite、JSONL などの保存と問い合わせ |
| agent / delivery / terminal driver | ランタイムとの差異、受信の通知、セッションの操作をそれぞれ担当 |
| [同期クライアント](https://github.com/fujibee/agmsg/blob/25ad5170384a02b313c536b082dda18823b63f64/scripts/internal/remote-sync.mjs#L3783-L3834) | 能力の照合、送信対象の準備、応答の記録、差分の検査と取り込み |
| [メッセージ保存処理](https://github.com/fujibee/agmsg/blob/25ad5170384a02b313c536b082dda18823b63f64/server/src/storage.ts#L127-L205) | 同一 ID の内容を照合して新規分を選ぶ |
| [既読の保存処理](https://github.com/fujibee/agmsg/blob/25ad5170384a02b313c536b082dda18823b63f64/server/src/storage.ts#L396-L500) | メンバーの有効性、既読の位置と個別メッセージを検査 |

ドライバーの四軸は独立している。たとえば通知を無効にした端末でも、保存とリモート同期を個別に検証できる。[本家のドライバー構成](https://github.com/fujibee/agmsg/blob/25ad5170384a02b313c536b082dda18823b63f64/ARCHITECTURE.ja.md#L13-L27)

<a id="runtime"></a>

## 6. 実行時の振る舞い

```mermaid
sequenceDiagram
    participant A as 端末 A
    participant S as チームのサーバー
    participant B as 端末 B
    A->>A: ローカルに保存
    A->>S: 未確認のメッセージを送信
    S->>S: 内容照合と採番
    S-->>A: メッセージごとに応答
    B->>S: 前回の位置以後を要求
    S-->>B: 連番付きのページ
    B->>B: 順序を検査して保存
    B->>S: メンバーの既読を同期
```

**応答が途中で途切れる場合**　確認できた先頭部分の応答を記録してから失敗を返す。未確認のメッセージは同一 ID と内容で照合する。サーバーに同じ内容が残っていれば元の連番を返し、同じ ID で内容が異なれば競合を返す。[応答の記録](https://github.com/fujibee/agmsg/blob/25ad5170384a02b313c536b082dda18823b63f64/scripts/internal/remote-sync.mjs#L3932-L4010) · [照合](https://github.com/fujibee/agmsg/blob/25ad5170384a02b313c536b082dda18823b63f64/server/src/storage.ts#L160-L204) · [採番と応答](https://github.com/fujibee/agmsg/blob/25ad5170384a02b313c536b082dda18823b63f64/server/src/storage.ts#L318-L390)

**受信ページに欠落がある場合**　直前の位置の次から連続しているか、最後の番号と次の位置が合うかを調べる。欠けたページの末尾まで進めない。サーバー側の保持範囲より古ければ再同期が必要になる。[ページの検証](https://github.com/fujibee/agmsg/blob/25ad5170384a02b313c536b082dda18823b63f64/scripts/internal/remote-sync.mjs#L4017-L4077) · [保持範囲外の応答](https://github.com/fujibee/agmsg/blob/25ad5170384a02b313c536b082dda18823b63f64/server/src/storage.ts#L755-L783)

<a id="deployment"></a>

## 7. 配置

```mermaid
flowchart TD
    A[端末 A の同期クライアント] --> DA[(SQLite)]
    A -->|push / pull| S[参照サーバー]
    B[端末 B の同期クライアント] -->|push / pull| S
    B --> DB[(JSONL)]
    S --> P[(PostgreSQL)]
```

ローカルだけで使う場合は、各端末内のドライバーで完結する。リモートを使う場合は A で既存チームを接続し、B で取り込んでから参加する。図は端末の保存方式が異なる構成例で、矢印は要求の向きを示す。[接続から参加まで](https://github.com/fujibee/agmsg/blob/25ad5170384a02b313c536b082dda18823b63f64/docs/remote-setup.ja.md#L98-L173) · [異なるストア間の試験](https://github.com/fujibee/agmsg/blob/25ad5170384a02b313c536b082dda18823b63f64/server/test/sync-client.integration.test.ts#L345-L360)

<a id="concepts"></a>

## 8. 横断的な概念

| 記録 | 照合するもの | その記録から言えること |
| --- | --- | --- |
| 送信応答 | メッセージの同一性と内容 | サーバーが割り当てた順序 |
| 取り込み位置 | チームと連続して処理した範囲 | 次に取得する位置 |
| 既読 | メンバー、連続する既読位置、その先の個別既読 | 飛び越して読んだメッセージだけを区別できる |
| tombstone | 削除済みメッセージの元の連番と内容を照合する情報 | 本文を保持しなくても同じ送信の再来を判別できる |

たとえば連続する既読が10番までで12番だけを読んだ場合、12番を個別に記録できる。11番まで読んだことにする必要はない。[既読の更新](https://github.com/fujibee/agmsg/blob/25ad5170384a02b313c536b082dda18823b63f64/server/src/storage.ts#L396-L520) · [保存範囲の更新](https://github.com/fujibee/agmsg/blob/25ad5170384a02b313c536b082dda18823b63f64/server/src/storage.ts#L676-L715)

<a id="decisions"></a>

## 9. 設計判断

| 本家で観測した選択 | 得られること | 代償 |
| --- | --- | --- |
| 名前から独立したチームとメンバーの識別 | 改名時も同じ対象を追跡 | 二台目の導入時に接続先との対応が必要 |
| チーム内の連番とメッセージ ID の併用 | 順序の検査と重複検出を別にできる | サーバーは両者の対応を維持する |
| 保存と通知を分離 | ランタイムの差を吸収 | 配信確認に受信側の観測が要る |

<a id="quality"></a>

## 10. 品質要件

| 条件 | 合格条件 | 根拠 |
| --- | --- | --- |
| A から B に送信し、B から返信 | 両側の履歴にそれぞれ一回現れ順序が合う | [本家の統合試験](https://github.com/fujibee/agmsg/blob/25ad5170384a02b313c536b082dda18823b63f64/server/test/sync-client.integration.test.ts#L345-L360) |
| 同じ ID に異なる内容を送る | 既存の本文は保存したまま競合を返す | [サーバーの検査](https://github.com/fujibee/agmsg/blob/25ad5170384a02b313c536b082dda18823b63f64/server/src/storage.ts#L127-L205) |
| 次のページに欠番がある | 受信側の位置を進めない | [同期クライアントの検査](https://github.com/fujibee/agmsg/blob/25ad5170384a02b313c536b082dda18823b63f64/scripts/internal/remote-sync.mjs#L4020-L4049) |

**今回の実行結果**　本家の同期クライアントの試験を切り出して実行した。[送信応答の検査](https://github.com/fujibee/agmsg/blob/25ad5170384a02b313c536b082dda18823b63f64/tests/remote_sync_engine.test.mjs#L960-L976)では連番の逆転と重複を拒否した。[再同期の試験](https://github.com/fujibee/agmsg/blob/25ad5170384a02b313c536b082dda18823b63f64/tests/remote_sync_engine.test.mjs#L1413-L1491)では保持範囲外の応答を検証したうえで欠落を扱い、出力を失った後の再試行で記録を再利用した。[既読同期の試験](https://github.com/fujibee/agmsg/blob/25ad5170384a02b313c536b082dda18823b63f64/tests/remote_sync_engine.test.mjs#L1867-L1913)では名簿の一部欠落を区別し、同じ識別子のメンバーを改名後も照合できた。これらはクライアントの試験である。PostgreSQL を介する端末間の統合試験と受信者のランタイム通知は未実施。

<a id="risks"></a>

## 11. リスクと技術的負債

サーバーが受領していても、停止中の端末が取り込んだかは不明。保持範囲より古い端末には復旧手順が必要になる。サーバーの連番を既読として表示すると、未読の欠落が隠れる。M3E への適用では、各 local の連続した取り込み位置と、対象 scope の可視部分を分けて照合する。[M3E の追加要件](multi-device-requirements.md#coverage)

<a id="glossary"></a>

## 12. 用語集

| 用語 | この文書での意味 |
| --- | --- |
| チーム | メンバーとそのメッセージ履歴をまとめる同期単位 |
| server_seq | チーム内でサーバーが割り当てたメッセージの順序 |
| transport_cursor | クライアントが処理した転送上の位置 |
| 既読位置と個別既読 | 連続して読んだ範囲と、その先の特定メッセージの既読 |

章構成は Gernot Starke、Peter Hruschka の [arc42](https://arc42.org/overview/) を日本語にして本稿向けに調整した。テンプレートのライセンスは [CC BY-SA 4.0](https://arc42.org/license/)。
