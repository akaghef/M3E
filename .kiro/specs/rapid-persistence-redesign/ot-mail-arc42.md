# ORRERY Telemetry Mail の端末間配送

**送信元で成功しても、宛先ごとに結果が違う。** 同じ送信に、手元への保存済み、別の端末への配送結果不明、期限までに送れなかった宛先が同居する。結果不明の相手に機械的に送り直すと、同じ依頼が二度届き得る。

2026-12-31 に取得した [本家の Peer Mail 仕様](https://github.com/gyroid-eth/orrery-telemetry/blob/33e37c53a99fea628174f2142cb567a63cecc437/docs/peer-mail.md#L409-L455)と実装を対象とする。付箋の返信・閉鎖は第8章に分けた。[M3E の確定と取り込み](multi-device-requirements.md) · [agmsg のチーム同期](agmsg-arc42.md)

| 目的と境界 | 構成と動作 | 判断と検証 |
| --- | --- | --- |
| [1 目的と目標](#goals) | [5 構成要素](#blocks) | [9 設計判断](#decisions) |
| [2 制約](#constraints) | [6 実行時の振る舞い](#runtime) | [10 品質要件](#quality) |
| [3 コンテキストと範囲](#context) | [7 配置](#deployment) | [11 リスクと技術的負債](#risks) |
| [4 解決方針](#strategy) | [8 横断的な概念](#concepts) | [12 用語集](#glossary) |

<a id="goals"></a>

## 1. 目的と目標

送信する human と AI agent は、別の端末で動く相手にも Mail を送る。受信側は自分の Mail DB に届いたメッセージを読む。運用者は、どの相手への配送が失敗したか、再試行してよいかを宛先単位で判断する。

| 知りたいこと | 根拠 | ここからは判断できないこと |
| --- | --- | --- |
| 相手先の Mail が受領したか | その宛先についての受領応答 | 受信者が内容を読んだか |
| 同じ配送を受けたことがあるか | 受信 DB の配送記録 | 他の端末にも届いたか |
| 付箋が処理済みか | 発行元の該当版の台帳 | cockpit に返信が一度だけ届いたか |

<a id="constraints"></a>

## 2. 制約

Peer Mail は既定で無効。ペアごとに接続とアクセス範囲を設定する。「メールだけ」は Mail の配送と宛先確認を許し、Dashboard の中継と起動要求を拒む。「全部」の場合も、操作範囲は受信側の設定に従う。接続可能であることと操作権限を分ける。[接続前の条件](https://github.com/gyroid-eth/orrery-telemetry/blob/33e37c53a99fea628174f2142cb567a63cecc437/docs/peer-mail.md#L34-L55) · [受信経路](https://github.com/gyroid-eth/orrery-telemetry/blob/33e37c53a99fea628174f2142cb567a63cecc437/docs/peer-mail.md#L413-L441)

<a id="context"></a>

## 3. コンテキストと範囲

対象は送信元の Mail、接続相手を選ぶ Peer Mail、受信側の Mail DB。Dashboard の観測結果、端末上の対話、Mobile や Reader からの返信は外部との接点である。Mail の到着だけを根拠に、AI agent の作業完了を報告できない。

| 境界 | 受け渡す情報 | 失敗時の観測 |
| --- | --- | --- |
| 送信者 → Mail | 宛先、件名、本文 | 未登録または引退済みの宛先 |
| 送信元 → peer | 宛先別の配送要求と配送 ID | 接続不能、未送信、結果不明 |
| peer → 送信元 | 受領結果 | 応答消失。受信 DB は更新済みの可能性がある |

<a id="strategy"></a>

## 4. 解決方針

手元宛てを先に処理し、残りを相手のコンピューターごとに分ける。別の相手には並行して送り、同じ相手には一件ずつ送る。最初の相手の停止が他の相手の配送を占有しない。全宛先を一括で取り消す経路はない。[配送処理と結果の集約](https://github.com/gyroid-eth/orrery-telemetry/blob/33e37c53a99fea628174f2142cb567a63cecc437/packages/agentstack_mail/src/agentstack_mail/app.py#L5321-L5466)

<a id="blocks"></a>

## 5. 構成要素

| 構成要素 | 責務 | 保持する状態 |
| --- | --- | --- |
| [Mail の送信処理](https://github.com/gyroid-eth/orrery-telemetry/blob/33e37c53a99fea628174f2142cb567a63cecc437/packages/agentstack_mail/src/agentstack_mail/app.py#L5029-L5079) | 宛先を解決し、手元と各 peer に振り分ける | 送信ごとの結果 |
| [Peer Mail](https://github.com/gyroid-eth/orrery-telemetry/blob/33e37c53a99fea628174f2142cb567a63cecc437/docs/peer-mail.md#L434-L455) | 登録済みの相手を照合し、宛先を確認して送る | 接続先、許可、共通の期限 |
| [受信処理](https://github.com/gyroid-eth/orrery-telemetry/blob/33e37c53a99fea628174f2142cb567a63cecc437/packages/agentstack_mail/src/agentstack_mail/app.py#L5467-L5555) | 要求の種類を識別し、通常の Mail の宛先や本文を検証する | 認証した送信元と要求 |
| [受信 DB](https://github.com/gyroid-eth/orrery-telemetry/blob/33e37c53a99fea628174f2142cb567a63cecc437/packages/agentstack_mail/src/agentstack_mail/app.py#L3916-L3980) | 本文、受信者と重複排除用の対応を同じ transaction で記録する | 端末内のメッセージと配送記録 |

<a id="runtime"></a>

## 6. 実行時の振る舞い

送信元から、手元の一人と別の二台に送る。端末 B の応答が失われても、端末 C の成功はそのまま返せる。

```mermaid
sequenceDiagram
    participant A as 送信元 Mail
    participant D as 手元の DB
    participant B as 端末 B
    participant C as 端末 C
    A->>D: 手元宛てを保存
    A->>B: 配送を開始
    A->>C: 別の相手にも送信
    B->>B: 本文と配送記録を保存
    C-->>A: 受領を確認
    A->>A: B の応答がなく期限到達
```

| 期限までの事実 | 返す状態 | 次の処理 |
| --- | --- | --- |
| POST 前に一時的な接続障害 | 回復しなければ接続不能 | 時間が残れば同じ配送 ID で一度再試行 |
| POST を開始できない | 未送信 | 当該宛先を特定してから再送を判断 |
| POST 開始後に受領を確認できない | 結果不明 | 再送を促さず、受信側を確認 |
| 相手の受領応答あり | 受領確認済み | 他の宛先は個別に判定 |

リモート配送の共通期限は5秒。接続不能の peer で未処理の宛先と、単に期限切れで開始できなかった宛先でも返す理由が異なる。[本家の期限と再試行規則](https://github.com/gyroid-eth/orrery-telemetry/blob/33e37c53a99fea628174f2142cb567a63cecc437/docs/peer-mail.md#L445-L455)

<a id="deployment"></a>

## 7. 配置

```mermaid
flowchart LR
    A[端末 A の Mail] --> B[端末 B の Mail]
    A --> C[端末 C の Mail]
    B --> D[(B の DB)]
    C --> E[(C の DB)]
```

三台以上でも必要な組をペアにする。図では A と B、A と C が接続し、B と C の間の経路は仮定していない。同じ相手を再登録すると古い登録が置き換わる。削除は設定の変更とサービスの再起動を伴う。[参加と離脱](https://github.com/gyroid-eth/orrery-telemetry/blob/33e37c53a99fea628174f2142cb567a63cecc437/docs/peer-mail.md#L214-L222)

<a id="concepts"></a>

## 8. 横断的な概念

通常の Mail は、認証した送信元と配送 ID の組を受信側で照合する。本文の一致から重複を推測しない。既存の DB が照合の範囲になる。[受信記録](https://github.com/gyroid-eth/orrery-telemetry/blob/33e37c53a99fea628174f2142cb567a63cecc437/packages/agentstack_mail/src/agentstack_mail/app.py#L3958-L3978)

付箋では表示、返信、閉鎖を別々に追う。表示の確認で質問は解消しない。返信先の処理と発行元台帳の更新には別々の transaction がある。版と操作 ID を照合しても、先に外へ送った文面までは取り消せない。解消後に他の表示先の閉鎖を試み、同名の相手を再登録した場合も元の経路を再検証する。[表示と返信](https://github.com/gyroid-eth/orrery-telemetry/blob/33e37c53a99fea628174f2142cb567a63cecc437/docs/peer-mail.md#L389-L403) · [台帳の更新と閉鎖](https://github.com/gyroid-eth/orrery-telemetry/blob/33e37c53a99fea628174f2142cb567a63cecc437/docs/mobile.md#L62-L92)

<a id="decisions"></a>

## 9. 設計判断

| 本家で観測した選択 | 得られること | 代償 |
| --- | --- | --- |
| ペアごとの直接配送 | 受信側が独立して保存できる | 全台共通の確定順や全台到達は得られない |
| peer 間は並列、peer 内は直列 | 他の peer が応答できる | 同じ peer の後続宛先は期限切れになり得る |
| 配送記録と本文の同時確定 | 既知の配送の重複保存を防ぐ | 応答が消えると送信者側の不明状態は残る |

<a id="quality"></a>

## 10. 品質要件

| シナリオ | 合格条件 | 根拠 |
| --- | --- | --- |
| 同じ配送が二度到着 | 受信側の Mail が二重に生成されない | [本家の重複処理](https://github.com/gyroid-eth/orrery-telemetry/blob/33e37c53a99fea628174f2142cb567a63cecc437/packages/agentstack_mail/src/agentstack_mail/app.py#L3958-L3978) |
| 一台が遅延、他の一台は応答 | 成功・結果不明・未送信を宛先ごとに保持 | [本家の試験](https://github.com/gyroid-eth/orrery-telemetry/blob/33e37c53a99fea628174f2142cb567a63cecc437/tests/test_peer_mail.py#L2078-L2122) |
| 付箋が表示された直後に切断 | 表示だけで返信済みにしない | [付箋の状態](https://github.com/gyroid-eth/orrery-telemetry/blob/33e37c53a99fea628174f2142cb567a63cecc437/docs/peer-mail.md#L389-L395) |

**今回の実行結果**　同じ Mac で本家の試験を一時 DB と隔離した通信経路で実行した。[同じ配送を二回送る試験](https://github.com/gyroid-eth/orrery-telemetry/blob/33e37c53a99fea628174f2142cb567a63cecc437/tests/test_peer_mail.py#L1674-L1711)で同じ受領結果が返り、受信箱と通知はいずれも一件だった。期限の試験では、受信処理に届いても応答を待ち切れなかった宛先が「結果不明」、後続で送信を開始できなかった宛先が「未送信」となった。[返信の集計](https://github.com/gyroid-eth/orrery-telemetry/blob/33e37c53a99fea628174f2142cb567a63cecc437/tests/test_peer_mail.py#L2125-L2168)でも未確認の宛先は成功数に含まれなかった。物理端末間の経路と付箋の同時操作は未検証。

<a id="risks"></a>

## 11. リスクと技術的負債

宛先名の一致は端末の継続性を証明しない。送信結果の集計で未応答の相手を除外すると誤った成功になる。付箋を複数画面で同時に操作する場合、台帳に勝者が一人だけ残っても外部の返信は複数あり得る。[M3E の外部操作モデル](shared_action.als)はこの境界を題材にした追加要件の検査である。

<a id="glossary"></a>

## 12. 用語集

| 用語 | この文書での意味 |
| --- | --- |
| peer | 接続を登録した相手のコンピューター |
| delivery_id | 通常の Mail で一つの配送を照合する値 |
| 受領確認 | 受信側の応答を送信側が確認した状態 |
| 付箋 | 発行元で版と処理状態を管理し、複数の表示先に出せる依頼 |

章構成は Gernot Starke、Peter Hruschka の [arc42](https://arc42.org/overview/) を日本語にして本稿向けに調整した。テンプレートのライセンスは [CC BY-SA 4.0](https://arc42.org/license/)。
