# 多数端末の連携と同期の完了条件

2027-01-01　仕様案・Beta 検証結果。[同期の思想](sync-principles.md)と[同期の要件](sync-requirements.md)を前提に、ORRERY Telemetry（OT）と agmsg の本家実装から取り込める条件を示す。

**一つの workspace に、確定順を決める remote が一つ、編集できる local が複数ある。** 「自分の編集がどう処理されたか」「各端末がどこまで取り込んだか」「画面に何が出ているか」は別々に判定する。

[3システムの比較](#compare) · [応答消失の修正](#reproduce) · [追加要件と受入条件](#concepts) · [Alloy の検査範囲](#alloy) · [12項目の検査結果](#gaps) · [実装の範囲](#remaining)

| 目的と境界 | 構成と動作 | 判断と検証 |
| --- | --- | --- |
| [1 目的と目標](#goals) | [5 構成要素](#blocks) | [9 設計判断](#decisions) |
| [2 制約](#constraints) | [6 実行時の振る舞い](#runtime) | [10 品質要件](#quality) |
| [3 コンテキストと範囲](#context) | [7 配置](#deployment) | [11 リスクと技術的負債](#risks) |
| [4 解決方針](#strategy) | [8 横断的な概念](#concepts) | [12 用語集](#glossary) |

<a id="goals"></a>

## 1. 目的と目標

編集する human と AI agent は、切断中も作業を続け、再接続後に各編集の結果を追跡できるようにする。閲覧者にはどの時点の状態を表示しているか、復旧を担当する人にはどこまで保全できたかが分かるようにする。

最優先の品質目標は、編集の消失と二重適用の防止、到達状況の正確な表示、障害後も一つの確定順を維持すること。次の問いごとに判定に必要な証拠を分ける。

| 何を知りたいか | 完了を認める証拠 | 不十分な証拠 |
| --- | --- | --- |
| 自分の編集はどうなったか | [元の Command に対応する remote の結果](#command) | 同じ本文、outbox が空、送信成功 |
| 誰がどこまで取り込んだか | [固定した対象端末と範囲ごとの検証済み到達地点](#coverage) | 返事のあった端末だけの最大番号、接続中 |
| remote を切り替えてよいか | [旧世代が再起動しても確定できないこと](#switch) | 新しい世代番号、旧機の停止を一度観測 |
| 別画面の依頼に対応済みか | [依頼の結果・外部実行・各画面の反映を個別に確認](#action) | 表示成功、一つの台帳行、一画面が閉じたこと |

<a id="constraints"></a>

## 2. 制約

**適用範囲。** 1 workspace に remote は一つ。確定点は remote の Neo4j の write transaction。複数の local が offline で編集し、手動の push / pull で交換する。閲覧専用端末は clone を持たない。[local モードの現行設計](local-mode-design.md)では全範囲を複製する。以下の scope ごとの条件は部分複製を導入するときにも必要になる。[PJ08 の契約](../../../projects/PJ08_M3E_OT_Fusion/docs/2026-09-22_integration-contract.md#L18-L40)に従い、OT の観測だけで保存・Undo・同期・外部実行を起こさない。

通常の書込み・同期・表示更新の費用は変更分に比例させる。全履歴の走査や workspace 全体の再作成を通常の pull に要求しない。remote の媒体を失うと、どの local にも届いていない確定を失う可能性がある。復旧の保証は確認できた地点までとする。[同期の原則](sync-principles.md)と[同期の要件 R5.1](sync-requirements.md#L195-L200)を参照。

<a id="context"></a>

## 3. コンテキストと範囲

対象は一つの workspace の同期と、その進捗を複数端末から判断する仕組み。隣接する OT の観測・外部操作は、同期との境界を明示するために扱う。

| 接続元と接続先 | 境界を越えるもの | どこで判断するか |
| --- | --- | --- |
| 編集者の viewer・MCP と local | 編集内容、保存結果、競合、手動同期の指示 | local の保存と remote の確定を区別する |
| 各 local と remote | HTTP の clone、push、pull。Command ごとの結果と確定順の差分 | remote が確定し、各 local が取り込みを検証する |
| 閲覧専用端末と remote | 許可された範囲の読取り | 接続できない間は新たな取得を保証しない |
| OT と M3E の viewer | 観測元、host、Actor Instance、観測時点 | M3E は最後の正常値と現在の観測可否を区別する |
| 複数の画面と外部の実行先 | 同じ依頼への操作、受付、結果、閉鎖通知 | 依頼元が解消を判定し、実行先が外部効果を確認する |

<a id="ot"></a>

<a id="compare"></a>

### 三つのシステムは何を確定するか

| 対象 | 順序と同一性 | 応答消失後に照合するもの | なお別に観測するもの |
| --- | --- | --- | --- |
| [ORRERY Telemetry Mail 本家](ot-mail-arc42.md) | 宛先ごとの配送。受信側では送信元と配送 ID | 当該 peer の受領。POST 後に不明なら再送を促さない | 閲読、付箋への返信、他画面での閉鎖 |
| M3E | workspace ごとの確定順と Command ID | 元の処理結果。実差分なしも含む | 各 local の永続化、各 viewer の表示 |
| [agmsg 本家](agmsg-arc42.md) | チーム内の連番とメッセージ ID | サーバーが受理した内容と元の連番 | 端末別の取り込み、メンバー別の既読 |

agmsg の連続した取り込み位置と個別の既読を分ける考え方は、M3E の確定地点と各 viewer の反映を区別するのに役立つ。M3E では一つの Command が複数の scope に及ぶので、その端末に必要な断片の検証も要る。

### OT から何を取り入れるか

OT の参照版は各リンクに固定した。[Mail 本家の配送試験](ot-mail-arc42.md#quality)と [agmsg 本家の同期クライアント試験](agmsg-arc42.md#quality)を隔離環境で実行した。物理端末間の送受信は実施していない。

| 根拠 | OT で起きること | M3E への適用 |
| --- | --- | --- |
| EA1 [接続の追加・置換・解除][join]、[接続先の権限][peer]、[表示経路の再登録][binding] | 相手ごとに接続と許可がある。同名の別機体に以前の経路を引き継がない | 端末登録、発行者、送信した機体、閲覧権限、編集権限を分ける。OT の相互接続を map の確定経路には持ち込まない |
| EA2 [観測元の検証][fresh]、[曖昧な宛先の除外][roster]、[機器別の失敗][partial] | 古い情報・重複した識別情報を直接返信に使わない。拒否・非対応・期限切れ・到達不能を分ける | 最後の正常値は表示できる。現在の宛先や全台到達の根拠には再確認が要る |
| EA3 [配送の重複排除と順序][mail]、[同じ送信で受領・結果不明・未送信が混在する試験][deadline] | 一台の失敗と他の成功が両立する。送信前の失敗と受領応答の消失は異なる | 通信の成否を一括で Command 全件に適用しない。確定順は workspace の remote が付ける |
| EA4 [表示・返信・依頼の同一性][shown]、[台帳と各画面の閉鎖][close] | 複数画面に同じ依頼が出る。表示、返信、却下、閉鎖通知の受領は別 | 編集の確定、local の取り込み、viewer の反映も別々に観測する |
| EA5 [版・操作の照合と再試行][reply] | 返信の配送と台帳の比較更新は別 transaction。遅れた照合結果で閉鎖済みの表示を開き直さない | 外部実行の再送と結果照会を分離する。古い通知は取り込み済みの状態を戻せない |

<a id="strategy"></a>

## 4. 解決方針

| 守りたいこと | 採る方針 | 位置付け |
| --- | --- | --- |
| 切断しても編集を失わない | local の working store と outbox を一緒に保存し、remote が確定順を付ける | [現行設計](local-mode-design.md) |
| 応答が失われても結果を誤認しない | 元の結果が分かるまで、結果不明の Command を通常の再適用から外す | [追加案 UA2](#command)。[修正と残る範囲](#reproduce) |
| 一部の応答で全台完了としない | 対象端末、範囲、目標地点を先に固定し、不明な端末も残す | [追加案 UB1〜UB5](#coverage) |
| 切替後に確定先が二つ生じない | 新 remote を有効にする前に旧側の確定権限の失効を確認する | [既存の要求と追加試験 UC1〜UC3](#switch)。失効手段は未決 |
| 外部操作を重複させない | 一回性が必要な操作だけは、実行前の排他と実行先の重複排除を組み合わせる | [追加案 UD1〜UD3](#action)。OT の現行保証には含めない |

<a id="blocks"></a>

## 5. 構成要素

### 5.1 local と remote の責務

| 構成要素 | 保持する状態・責務 | コード上の入口 |
| --- | --- | --- |
| local の同期処理 | confirmed、working store、取り込み地点を管理し、pull 後に再適用する | [LocalSync](../../../beta/src/node/sync/local.ts) |
| local の outbox と競合記録 | 元の Command と送信履歴を保持し、返された結果を一件ずつ照合する | [DeviceOutbox と結果処理](../../../beta/src/node/sync/outbox.ts)、[未送信分の集約](../../../beta/src/node/sync/outbox_squash.ts) |
| remote の同期処理 | workspace・履歴・世代を照合し、Command を順に処理する | [HTTP の受付](../../../beta/src/node/sync/http.ts)、[pushCommands](../../../beta/src/node/sync/push.ts) |
| remote の store | 既知の結果を照合してから新しい変更を検査し、永続化する | [結果の照合](../../../beta/src/node/record_store/store.ts#L1288-L1308)、[Neo4j への保存](../../../beta/src/node/record_store/neo4j_durability.ts) |
| OT の観測処理 | 観測元ごとに識別と鮮度を確認し、表示用データを供給する | [観測の受付](../../../beta/src/node/orrery_runtime.ts#L68-L148) |

### 5.2 local 内のデータ

`confirmed` は remote の確定状態の複製。`working store` は編集者が読む状態で、未確定の編集も含み得る。両者は端末の同じ Neo4j に別の store として存在する。working store の番号を remote の取り込み地点として報告してはならない。[保存先と起動処理](local-mode-design.md#L11-L29)

<a id="runtime"></a>

## 6. 実行時の振る舞い

### 6.1 通常の編集と取り込み

```mermaid
sequenceDiagram
    participant A as local A
    participant R as remote
    participant B as local B
    A->>A: 編集と outbox を保存
    A->>R: 手動 push
    R->>R: 前提を検査して変更を確定
    R-->>A: 処理結果と確定地点
    A->>R: push に続く pull
    R-->>A: 確定順の差分
    A->>A: 確定分を取り込み、保留分を除き再適用
    B->>R: 手動 pull
    R-->>B: B が未取得の差分
    B->>B: 保存と検証を終えて viewer に通知
```

A が確定応答を受けた時点では、B の取り込みは未確認である。B が差分を保存した後でも、viewer に表示されたことを判断するには画面側の証拠が要る。

<a id="reproduce"></a>

### 6.2 応答を失った A が、B の更新を先に取り込む

**本文が全台で一致しても、編集の処理結果が誤っていることがある。** 修正前は A の編集を remote が処理した直後に応答が失われ、B が同じ欄を更新した。C も A も B の値を取り込めたが、A は処理済みの編集を競合と判定した。B が元の値に戻した場合は A だけに古い編集が再び現れた。どちらも Beta の同期処理と試験用 Neo4j で再現した。

[操作の分子の一覧と対応表](tree-edits.md)の OPA1、本文の `SetField` を使った。試験用 Neo4j の一つの remote と独立した三つの local を同一 Mac に用意した。実際の [push 処理](../../../beta/src/node/sync/http.ts#L157-L171)が永続化を待って返した Command ID と結果を試験側で読み、A にだけ応答を渡さなかった。通信はプロセス内。観測したのは working store の本文と競合一覧である。

| 時点 | A | remote | B と C |
| --- | --- | --- | --- |
| VA1 | `Root → X` を保存 | 初期値 `Root` | 同じ初期値から開始 |
| VA2 | push の応答を失い、元の ID が outbox に残る | A を確定。別試行では B が先に X を確定し A は実差分なし | B は X を取り込む |
| VA3 | まだ結果不明 | B による変更を確定。初期地点からの増分は計 2 件 | B が X を Y または Root に変更。C も pull する |
| VA4 | 先に pull する | B の確定値を維持 | B と C は一致 |

| VA4 の前後で変えた条件 | 修正前の観測 | 修正後の観測 |
| --- | --- | --- |
| Y へ変更し、A が pull を先に実行 | A の本文も Y。A の確定済み／実差分なしの Command が conflict になり outbox から外れ、続く push は送信 0 件 | A は Y を維持し、同じ ID で元の結果を回収 |
| Root に戻し、A が pull を先に実行 | A だけに X が再出現。remote・B・C は Root。確定済み／実差分なしの両方で発生 | A も Root を維持。再起動後にも X は現れない |
| Y へ変更し、A が元の ID で push を先に実行 | 元の結果を回収し、全端末は Y。競合なし。A の変更行は確定なら 1 件、実差分なしなら 0 件 | 従来どおり成立 |

**原因。** 修正前の [local の rebase](../../../beta/src/node/sync/local.ts#L485-L505) は確定値を取り込んだ後、結果不明の Command も一律に再適用していた。Y では現在値が前後どちらにも一致せず競合扱いになり、Root では前提が再び成立して X を載せ直す。[remote の既知結果の照合](../../../beta/src/node/record_store/store.ts#L1288-L1308)を先に通ると、初回の結果が優先される。実差分なしは journal に変更行がないため、変更行の検索だけでは直らない。

**Beta で実装した処理。** confirmed が作成時の基点を越えたら、[結果不明と依存する後続](../../../beta/src/node/sync/local.ts#L20-L57)を [replay から外す](../../../beta/src/node/sync/local.ts#L411-L423)。同じ欄、作成・削除対象、map 操作、Undo の依存をたどる。無関係な欄は引き続き反映する。基点が進む前の編集中の状態を維持し、元の ID は outbox に残す。解決には同じ remote に対する手動 push を使う。

[ストアの回帰試験](../../../beta/tests/unit/local_sync_store.test.ts#L992-L1087)では確定・実差分なしについて、pull 先行、再起動、再 clone、同一 ID の再送を確認した。[別プロセスの HTTP 試験](../../../beta/tests/unit/local_sync.test.ts#L361-L393)では、同じ Mac 上の remote と三つの local に対して MCP から編集し、確定応答だけを中継で失わせた。B が元に戻した後、A・B・C の map API と remote の値は一致し、再送で確定地点は進まなかった。これは API の観測である。

<a id="viewer-proof"></a>

**開いたままの viewer でも確認した。** 同一 Mac の隔離環境で A の Push の応答を失わせ、B の更新を A の Pull ボタンで取り込んだ。確定済みの編集を B が元に戻す場合は Root、実差分なしの後に B が書き換える場合は Y が A に描画された。いずれも結果不明は1件、競合は0件。A が Push で同じ ID を再送すると本文と確定地点を維持して結果不明が解消した。これは Playwright で行った個別の確認であり、通常 Beta や物理端末間での確認は含まない。

[送信対象の記録](../../../beta/src/node/sync/local.ts#L700-L714)は最初の batch の前に後続分にも `attempted` を立てる。集約の禁止には使えるが、実際の送信の証拠にはならない。[状態表示](local-mode-design.md#L81-L91)は未送信、送信対象だが結果不明、依存による保留、競合に分けた。旧 API の `unsent` は従来どおり競合を除く合計。別端末の取り込みや保留した本文そのものを表示する機能は含まない。

### 6.3 分断・再接続時の判定

| 発生したこと | 判定すべきこと | 根拠 |
| --- | --- | --- |
| A と B は取り込み済み、C は切断中 | C の最終確認地点を時点付きで残し、今回の到達は未確認とする | [端末別の報告](#coverage) |
| 旧 remote と旧 local が分断中も通信できる | 旧側が再起動しても確定できないことを確認するまで切替を完了させない | [切替の受入条件](#switch) |
| 一画面で解消した後、別画面に古い通知が届く | 解消済みの画面を開き直さず、再接続した画面は依頼元の結果と照合する | [共有する依頼](#action) |

<a id="deployment"></a>

## 7. 配置

一つの workspace に対する論理的な配置例。remote を置く機体と各端末の種類は固定しない。

```mermaid
flowchart LR
    A["編集端末 A<br/>local と Neo4j"] -->|push / pull| R["remote<br/>server と Neo4j"]
    B["編集端末 B<br/>local と Neo4j"] -->|push / pull| R
    C["編集端末 C<br/>local と Neo4j"] -->|push / pull| R
    V["閲覧専用端末<br/>clone なし"] -->|読取り| R
```

各編集端末は自身の viewer と server を持つ。[現行の起動設定](local-mode-design.md#L11-L17)では local が `M3E_SYNC_REMOTE` で接続先を指定する。図の矢印は要求を送る向きを示す。push と pull はどちらも local が開始する。OT の peer 間の経路を map の配送経路に追加しない。

**試験配置と実機の差。** [第6章の再現](#reproduce)は同一 Mac 上で独立した store を使い、プロセス内で同期要求を処理した。物理端末間で必要な切断、再接続、各画面への反映の試験は[第11章](#remaining)に残す。

<a id="concepts"></a>

## 8. 横断的な概念と追加要件

以下の15件は追加案または既存要件を具体化した受入条件である。モデルの検査結果と製品での達成状況は[第10章](#quality)で区別する。

<a id="command"></a>

### 8.1 Command の結果を守る

既存の R4.2〜R4.6、R5.2〜R5.4、R6.2〜R6.4、R7.1〜R7.3、R10.3 と [format 2 の R3.17〜R3.18](format2-requirements.md#L385-L395) は同じ ID の再送と結果の保持を要求する。**追加するのは、再送より先に pull・再構築が走る場合の順序と判定**である。

| 要件案 | 条件と必要な動作 | 受入条件 |
| --- | --- | --- |
| UA1 | push が途中で止まったら、Command ごとに送信前と証明できるもの、結果不明、結果を取得済みのものを分ける。送信対象に選ばれたことだけでは送信の証拠にならない | 同一 push の先頭だけ成功、次の応答消失、末尾は未送信。先頭の結果を保ち、証拠のないものは結果不明に留める。別端末の push は進む |
| UA2 | 結果不明のまま pull・起動・再 clone したら、検証済みの変更を取り込む。元の結果を特定できるまで当該 Command を通常の再適用から外し、意図と元の内容を別に表示・保持する。依存する後続だけを保留する | A の結果不明中に B が別値へ変更しても A を conflict にしない。B が変更前の値に戻しても A の古い値を再適用しない。無関係な変更の取り込みは進む |
| UA3 | 履歴・世代と現行権限を検証し、元の `(workspaceId, commandId)` と内容・由来を対応付けて照合する。結果照会は更新を発生させない。同じ内容の手動再送は再送窓内に限る。ID 流用は拒否する | 結果があれば現在値の再評価より先に返す。結果記録なし、権限拒否、別世代、期限切れを未実行と断定しない。新 ID による自動再発行なし |
| UA4 | 再起動を挟んでも、結果の保全と outbox の整理の間で追跡不能にしない。照合と再構築の通常費用は変更分と関係する pending に比例させる | 結果保存直前・直後で停止させる。元の ID で再開でき、同じ実差分を二度確定しない。履歴全走査を要求しない |

| 照合で分かったこと | local の扱い |
| --- | --- |
| 確定済み、または同じ確定の再応答 | 元の確定地点を残す。その地点の取り込みまでは取り込み待ち。それ以後の別の編集を上書きしない |
| 実差分なし（`no-op`） | その結果で完了。自分の変更行も Undo の根拠も作らない。他者の変更と同じ値であることだけからは判定しない |
| 確定的な拒否・競合 | 元の内容と理由を保全する。再評価には明示的な解決操作を要する |
| 送信前の失敗が確実 | 未送信のまま残す。通常の前提検査を適用できる |
| 不明、照会不能、依存未解決 | 不明と依存による保留を区別して保持する。結果が分かるまで確定状態の上に載せない |

R7.1 の compare-and-set は**初めて評価する**代入に有効である。値が元に戻る ABA があっても、未送信の新しい代入なら前提を満たし得る。すでに処理された同じ Command の再実行を許す根拠にはならない。

<a id="coverage"></a>

### 8.2 端末ごとの取り込みを判定する

既存の R1.1〜R1.3、R3.1・R3.5、R6.5〜R6.9、R9.4、R10.4 に、問い合わせの対象と全称判定を加える。

| 要件案 | 条件と必要な動作 | 受入条件 |
| --- | --- | --- |
| UB1 | 判定開始時に workspace、履歴、世代、対象の編集用 local 集合、必要な範囲、目標の確定地点を固定する。対象が空なら対象なしとする。追加・解除・再登録は別の判定として扱う | A・B が到達し C が切断中なら C は未確認。C と同名の別機体、閲覧専用端末、OT の観測元では埋めない |
| UB2 | 各端末は永続化と連続性検証の済んだ到達地点を報告する。remote が差分を返した時点では取り込みを認定しない。発行者、作成端末、実際の送信端末を区別する | 応答直後、local 保存前に停止した端末は未確認。復元先から元の Command を送るときも由来を保存する。古い報告や他の履歴の大きな番号では進めない |
| UB3 | 有効な報告を一意に確認できた対象について、必要範囲ごとの到達地点を目標と比較する。不足があれば未到達。報告がない、古い、矛盾する、権限を確認できない場合は未確認とし理由を残す | 一範囲だけ遅れた端末と応答しない端末を分ける。拒否・非対応・期限切れ・到達不能を他端末の結果に波及させない。閲覧権限外の情報を返さない |
| UB4 | 登録世代、現在の権限、役割、接続状態、観測時点を別々に検証する。閲覧専用は remote への読取りに限る。OT の Actor Instance は source・host・external ID で識別する | 同名別 host、再登録前の報告、曖昧な識別情報は操作先に採用しない。切断は終了を意味しない。offline 中の権限失効は再接続時に検査する |
| UB5 | 到達判定と別に未送信・結果不明・競合・viewer への反映を示す。対象の一部が不明でも判明分を返す | 全端末が目標まで取り込んだ後に B が一件編集したら、目標への到達と B の未送信が同時に分かる。「現在も全台同一」と表示しない |

**判定式。** 対象集合を D、同じ履歴と世代に対する必要範囲を S、目標を h とする。D と S が空でなく、すべての d ∈ D に現在有効な報告が一つあり、すべての s ∈ S についてその報告が h までの可視部分を検証・保存済みなら「全対象が h まで取り込み済み」とする。部分複製では、権限の異なる主体を同じ S で集計しない。非公開の変更による欠番と可視部分の欠落を区別する。切断中の端末の最後の既知地点は時点付きで残せる。

**収束条件。** 新しい編集を止め、既存の全 Command の処理結果が決まり、各 local が最後の確定以後に手動 pull を完了したとき、同一範囲の確定状態が一致する。競合の記録は残ってよい。切断したまま、あるいは pull しない端末に到達期限を保証しない。

<a id="switch"></a>

### 8.3 remote の切替と復旧

R9.1〜R9.4 は、旧 remote の確定を止めることと復旧範囲の確認をすでに要求する。次の条件はその受入試験を具体化する。

| 要件案 | 条件と必要な動作 | 受入条件 |
| --- | --- | --- |
| UC1 | 新 remote の有効化に先立ち、旧 remote の確定権限が失効したことを確認する。確認できなければ切替を完了させず、local の編集と未送信分を保全する | 分断した旧 remote と旧 local が同じ履歴・世代のまま通信でき、旧機を再起動しても、切替後の確定は新側だけで成功する |
| UC2 | 同期時に workspace・履歴・世代の不一致や後退を拒否する。世代を提示しない互換経路にも失効を適用する | 新側への古い要求、旧側への新しい要求、旧側への世代なし要求を試す。どれも失効を迂回して書けない。誤った応答を取り込まない |
| UC3 | 復旧時は範囲ごとの連続性と管理記録を照合し、復旧地点、欠けた可能性のある範囲、照会不能の Command を報告する | 最大番号だけが新しく必要範囲を欠くコピーで完全復旧としない。再 clone 後も結果不明を保持し、履歴をまたいで自動再発行しない |

現行の[同期要求の照合](../../../beta/src/node/sync/http.ts#L118-L125)は相手が提示した組と自分の組を比較し、未提示の互換要求も区別する。旧機と旧 local の組が一致する場合、これだけで旧機の失効は示せない。**旧機の再起動後に書けたという製品の実測はない。** ここで検出したのは、照合だけを頼るモデルの反例である。

<a id="action"></a>

### 8.4 同じ依頼を複数の画面で扱う場合

対象は PJ08 の外部操作と観測。OT の返信機能や新しい台帳の M3E への移植は要求しない。既存の実行先が判断と配送を担う。

| 要件案 | 条件と必要な動作 | 受入条件 |
| --- | --- | --- |
| UD1 | 同一依頼の同じ版への競合操作は、依頼元で最初の一つだけを確定する。操作 ID の再利用は元の内容と一致する場合だけ元の結果を返す | A の返信と B の却下を競合させる。敗者は先行結果を取得する。却下・表示・返信を承認や作業完了へ読み替えない |
| UD2 | 外部効果を一度に制限する必要がある場合、実行前に権利を一つに絞り、実行先で同じ操作の重複を抑止する。結果不明時は照合だけを許し、外部操作を自動再送しない | 2 画面が同時に操作し、一方が送信直後に切断する。外部効果は高々一度。途中停止して結果が取れなければ不明とする。実行先が保証できなければ一回性を表示しない |
| UD3 | 受付、送信、終了の観測、結果検証、端末別の表示更新を別々に記録する。起動・再接続時は現在の版と照合する | A で解消した後、B の閉鎖が遅れ、C に古い未解決通知が届く。解消済みの画面は再表示せず、B は再接続後の照合で閉じる。map の編集履歴は増えない |

<a id="decisions"></a>

## 9. 設計判断

| 確定していること | 理由と帰結 | 正本 |
| --- | --- | --- |
| workspace ごとに一つの remote が確定順を決める | offline 編集を許しつつ確定系列を一本に保つ。local の保存と remote の確定を利用者が区別できる必要がある | [同期の思想](sync-principles.md#L7-L21) |
| Neo4j の write transaction で確定し、journal で確定した変更を交換する | 現在状態、検査、問い合わせを同じ database が担う。端末間では変更分を運ぶ | [ADR 014](../../../docs/09_Decisions/ADR_014_Journal_Canonical_And_Neo4j_Engine.md)、[DB 仕様書](../../../docs/03_Spec/Database_Spec.md#L65-L74) |
| 現段階の push と pull は手動とする | 切断中にも編集を続けられる。収束を述べるときは最後の pull を条件に含める | [同期の要件 R6.1](sync-requirements.md#L239-L243) |
| OT の観測と map の編集を分離する | 古い観測が編集・再送・完了判定を引き起こさないようにする | [PJ08 の統合契約](../../../projects/PJ08_M3E_OT_Fusion/docs/2026-09-22_integration-contract.md#L18-L40) |

**未決の事項。** 結果照会の有効期間と同一性の証拠、権限ごとの到達地点、旧 remote の失効手段、復旧できた範囲の証拠が残る。[同期の要件の未決事項](sync-requirements.md#L465-L478)と[第11章](#remaining)に対応する。Alloy で置いた仮定を設計の決定として扱わない。

<a id="quality"></a>

## 10. 品質要件

### 10.1 障害を与えたときの受入条件

| 品質目標 | 条件と刺激 | 合格を判定する観測 | 現時点の証拠 |
| --- | --- | --- | --- |
| 結果の正確性 | A の応答を失い、B の後続変更を A が先に pull | A の誤った競合と古い編集の再適用がともに 0 件。元の結果を追跡できる | [Beta で修正・回帰確認](#reproduce)。本文の個別表示は未実装 |
| 到達判定の正確性 | 3 台のうち 1 台が応答しない | 到達 2 台、未確認 1 台。全台完了を報告しない | [UB1〜UB3](#coverage) の端末集合と失効・断片到着をモデルで検査 |
| 確定権限の一意性 | 新 remote の有効化後に旧機が再起動 | 旧機が受け付けて確定した変更が 0 件 | [UC1](#switch) の失効が永続する仮定で検査 |
| 外部効果の一回性 | 同一依頼に 2 画面から同時に返信 | 一回性を要求する場合、実行先で効果が高々 1 回。証拠がないときは不明 | [UD2](#action) の排他を仮定。外部実行先は未検証 |
| 復旧範囲の正確性 | 媒体喪失後に一部の scope が欠けたコピーを集める | 復旧地点と欠落の可能性を表示し、完全復旧と判定しない | [UC3](#switch) を[復旧モデル](history_recovery.als)で検査。製品の復旧画面は対象外 |

<a id="alloy"></a>

### 10.2 Alloy の検査範囲

[通信の110項目と組み合わせの制約](communication.md)は、以下の個別モデルを補い、ORRERY Telemetry Mail、agmsg、M3Eを同じ参加者・端末・タスクで結ぶ。宛先ごとの受領、メンバーの既読、編集の確定、各端末の保存と描画を一つの例で検査できる。

pstack の形式検証手順に沿って、反例となる動作を先に置き、弱い規則で反例が現れることと、提案する条件でも正常な実行例が存在することを検査した。[検査コード](../../../beta/tests/unit/tree_edits_alloy.test.ts)は、反例が必要な check、反例を許さない check、具体例を要求する run を分ける。複数の条件を同じ履歴に載せた範囲は第11章に示す。

| モデル | 反例が出た条件 | 提案条件で反例なしの範囲 |
| --- | --- | --- |
| [編集・応答消失・収束](multi_device.als) | `LegacyReceipt` は誤った競合、`LegacyEcho` は ABA による再適用。3 local・初期を含む 7 状態。実差分なしの例は 9 状態 | 最大 3 local、本文 1 欄・3 値、端末ごとに 1 Command。結果の保留と再適用防止は 9 状態、一度だけの確定と prefix は 8 状態、最終 pull 後の収束は 11 状態。3 者が書き、送信前失敗と再起動を挟む例は 12 状態 |
| [端末と観測](device_observation.als) | `VisibleIsEnough` は未応答端末を除外。`SameNameIsEnough` は同名の再登録を誤認 | 1 時点、各集合最大 5。現行の登録と有効な報告を照合し、対象を到達・未到達・未確認に分割。端末と範囲が揃わない限り全台到達にならない |
| [remote の切替](remote_fence.als) | `MatchingTuple` は分断後の二重確定、`OneStop` は旧機の停止後の再起動 | 2 世代、最大 4 local、8 状態。失効を確定時に強制し、再起動後も維持する仮定で旧側の新規確定なし。異世代宛ての要求は成立しない |
| [複数画面での操作](shared_action.als) | `LedgerAlone` は台帳の勝者が一人でも返信が二つ届き得る。`twoReplies` はその具体例 | 1 依頼・1 版、最大 4 画面、8 状態。実行前の排他と各画面一度までの送信を仮定すると外部効果は高々一度。閉鎖後の遅延通知で再表示しない |
| [配送・障害・切替](batch_transport.als) | 一括成功の仮定、重複処理、旧世代・失効済み許可の受理 | 最大3端末、3 Command、8状態。実行例は最大4 Command、9状態。受領の逆転と重複、依存解決、切替と失効を含む |
| [操作の分子の配送](operation_sync.als) | 再送時の再評価、他者の変更も戻す Undo | 3 node、5状態。全14種に個別の配送例。1 Command と他端末からの干渉1回。複数選択と原子の展開は既存の一覧を参照 |
| [参加・権限・部分複製](membership_sync.als) | 同名の報告流用、旧権限、一断片で公開、異なる版の混用 | 登録2件、2 scope、2版、検査6状態。切断中の失効と再接続は7状態の実行例 |
| [保持・復旧・停止](history_recovery.als) | 証拠欠落で新規発行、最大番号の採用、早すぎる outbox 整理 | 2 local と backup、2 scope、基点と次の確定、最大7状態。最終地点の証拠がない場合を区別 |
| [workspace と表示](workspace_view.als) | 共通キャッシュ、取り込み即描画と解釈、古い通知で巻き戻し | 1端末、2 workspace、8状態。通知喪失、逆順、照合による追いつき、片側だけの拒否 |

`multi_device` は、送信前失敗、未到達だが結果不明、処理後の応答消失、再送、pull、再起動を区別する。push の応答と後続の pull は別ステップ。結果記録は検査中保持され、再起動では永続状態を失わない。実装試験では B が二度書く場合がある。モデルの実差分なしの例では、先に X を書く端末と後で Y を書く端末を分けて同じ順序条件を作った。

**限界。** 各 check は表の有限範囲に限る。モデル間の全組合せ、任意台数・任意長の収束、実時間の期限、故障した媒体の読出し、実際の失効機構、画面のピクセル、物理端末間の通信はこの結果から保証できない。観測モデルは報告の検証と永続化を前提とする。外部操作の排他は追加案で、現行 OT で成立すると主張しない。

### 10.3 再実行

M3E リポジトリのルートから、専用の試験用 Neo4j を使用する。[実装試験](../../../beta/tests/unit/local_sync_store.test.ts)に pull 先行の再現ケースを常設し、先に再送する対照例と一緒に検査する。

```sh
node scripts/ops/pstack-alloy.mjs check
cd beta
export M3E_TEST_NEO4J_BOLT=bolt://127.0.0.1:7688
npm run build:test
node node_modules/vitest/vitest.mjs run tests/unit/local_sync_store.test.ts tests/unit/local_sync_toolbar.test.ts tests/unit/local_sync.test.ts
```

<a id="risks"></a>

## 11. リスクと技術的負債

**残るリスク。** remote に結果が残る場合は同じ ID で照合できる。喪失した媒体だけに記録されていた結果は再現できない。切替時は、移せた証拠と現在の許可を両方確認する。応答がなければ新規に再発行せず、結果不明とする。

<a id="gaps"></a>

### 11.1 追加した12項目と反例

実行例と意図的に弱い規則の反例を分けて確認した。以下は有限モデルの結果であり、製品への反映範囲は[11.2](#remaining)に示す。R は[既存の同期要件](sync-requirements.md)、U は[第8章の追加要件](#concepts)を指す。

| 項目 | 実行例・検査 | 避けたい動作 | 関係する要件 |
| --- | --- | --- | --- |
| FC1 複数 Command | [partialBatch / dependentReleased](batch_transport.als) | 一部の応答を全件の成功とみなす。独立した未送信分と依存する後続を区別できない | [UA1・UA2](#command)、R4.4・R6.3 |
| FC2 操作の分子と同期 | [14種の reach / NaiveReplay / BlindUndo](operation_sync.als) | 移動・削除・複数選択を再送し、Undo で他端末の変更まで戻す | [UA2・UA3](#command)、R7.1〜R7.7 |
| FC3 通信障害 | [reordered / duplicateReply / WithoutDedup](batch_transport.als) | 再接続後の遅延・逆順・重複で同じ Command を再確定する | [UA1〜UA3](#command)、R6.4 |
| FC4 端末の参加・離脱 | [sameNameReplacement / rejoinSame](membership_sync.als) | 判定中に端末を紛失・交換・再登録し、旧機の報告で新機が到達済みになる | [UB1・UB4](#coverage)、R9.4 |
| FC5 権限の変更 | [revokedReconnect / StalePermission](membership_sync.als) | offline 中に権限が失効した端末から、再接続時に旧権限で取得や確定ができる | [UB4](#coverage)、R3.1・R3.5 |
| FC6 部分複製 | [restrictedScope / CrossVersion / PartialPublication](membership_sync.als) | 可視範囲の一部だけ、または異なる版の断片を合わせて同じ確定を公開する | [UB2・UB3](#coverage)、R6.5〜R6.8 |
| FC7 履歴の保持と期限 | [keptAfterReclone / reissuedUnknown](history_recovery.als) | 確定記録の削減や再送期限切れで結果が見つからず、新 ID で再発行する | [UA3](#command)、R4.5・R4.6・R6.9 |
| FC8 媒体喪失からの復旧 | [coveredUnion / missingAdmin / unprovenHead](history_recovery.als) | 複数の local と backup から最大番号だけを選び、欠落した確定や管理記録を見逃す | [UC3](#switch)、R5.1・R9.2 |
| FC9 永続化途中の停止 | [crashBeforeDurable / crashAfterDurable / earlyCleanup](history_recovery.als) | 結果保存と outbox 整理の間で停止し、再起動後に意図を失うか二重適用する | [UA4](#command)、R4.1・R6.4 |
| FC10 viewer への反映 | [missingNotice / reverseNotices](workspace_view.als) | local 保存後の更新通知を失い、古い本文のまま画面に反映済みと判定する | [UB5](#coverage)・[UD3](#action)、R10.3 |
| FC11 複数 workspace | [isolatedRefusal / GlobalCache](workspace_view.als) | 一方の接続拒否や未送信分を別の workspace の状態に混ぜる | [UB1](#coverage)、R1.1 |
| FC12 複合障害 | [lostRevokedAndSwitched / lostAcrossSwitch / recoveredProof](batch_transport.als) | 応答消失と remote 切替・権限変更が重なり、別世代に同じ変更を重ねて確定する | [UA3](#command)・[UB4](#coverage)・[UC1〜UC3](#switch) |

<a id="remaining"></a>

### 11.2 実装の範囲と残る要件

| 要件案 | Beta で確認した範囲 | まだ製品として検証できていない範囲 |
| --- | --- | --- |
| UA1・UA2 | 送信候補の固定と batch ごとの通信開始を Neo4j で分離。応答消失後は元の本文と依存分を保留し、別端末の確定を取り込む。[再起動・未送信末尾の試験](../../../beta/tests/unit/local_sync_store.test.ts) | 任意の拡張機能が内部に持つ参照の推論 |
| UA3・UA4 | 発行者・履歴・世代と元の内容を照合。読取り専用照会の結果保存と outbox からの削除は同じトランザクション。[実装](../../../beta/src/node/sync/outbox.ts) | 媒体そのものを失った場合の照合、物理的な電源断 |
| UB1〜UB4 | [対象集合を固定](../../../beta/src/node/sync/cohort.ts)し、世代、失効、期限、範囲ごとの遅延を判定。閲覧専用の [scope 取得](../../../beta/src/node/sync/scope_read_cli.ts) は本文と木だけを取り出す | 制限した scope 内での部分書込みは扱わない。編集用 local は全体の連続した prefix を保持する |
| UB5 | [同期表示](../../../beta/src/browser/local_sync_toolbar.ts)は端末別の保存、未送信、結果不明、競合、viewer の反映を別々に示す | viewer は表示中の map ごとの申告。全タブが同時に同じ内容を表示していることは保証しない |
| UC1・UC2 | [計画切替](../../../beta/src/node/sync/fence.ts)。停止後の失効、再起動、同じ Neo4j 内の別 store への昇格、旧世代の拒否を[検査](../../../beta/tests/unit/remote_recovery.test.ts) | 別の物理データベースとの分断中の自動切替 |
| UC3 | [復旧報告](../../../beta/src/node/sync/remote_recovery_cli.ts)が管理記録と全必要範囲の連続性、欠番、結果不明の Command を返す | 証拠は入力 manifest に依存する。失われた媒体からの自動復元は行わない |
| UD1〜UD3 | OT の既存の実行先で同一操作の再照会、二重返信、返信と却下の競合を隔離試験。PJ08 で版・受付・配送・終了・検証・表示を[照合](../../../beta/tests/unit/orrery_request_observation.test.ts) | OT の実アカウントへの送信や、任意の外部実行先での一回性は検証対象外。版を提供しない観測元の結果は推測しない |

#### 2027-01-01 の実機検証

同じ Beta を macOS 2 台と Windows 1 台で動かし、各端末の試験用 Neo4j へ保存した。remote は最初の Mac の別プロセスと別 store。端末間は SSH 転送。各端末で Chromium の描画内容を読み、API の保存結果と照合した。通常の workspace は変更していない。

| 条件 | 実際に観測した結果 |
| --- | --- |
| VA1〜VA4、初回は A が X を確定し、応答をテストで破棄 | B の Y を取り込むと全画面が Y になり、A は結果不明を維持。照会は元の committed を返し、追加の確定なし |
| B が X を先に確定し、A の結果は実差分なし。B が Root に戻す | C も A も Root を描画。照会は元の no-op を返し、X は復活しなかった |
| Windows から子 node を更新し、取り込み前に目標を固定 | 報告前は未確認、古い local の報告後は未到達。pull 後に全画面で更新を確認。目標到達後も B の未送信分は独立して残った |
| Windows の登録を外してから再接続 | Windows は拒否され、残りの端末は到達済みのまま。登録を戻して B が push し、A と C が pull すると全画面が B の本文になった |

Windows からの変更と再接続後の変更について、3台それぞれの同期表示で、全端末の保存・描画の報告が目標と一致することを確認した。別途 Windows で閲覧専用の資格情報を使った。通常の子 node を指定すると取得は拒否され、scope の起点を指定するとその本文だけが届いた。親 node は含まれず、全体の clone、pull、push はいずれも拒否された。

計画切替は同じ試験用 Neo4j の別 store で検証した。稼働中の旧 remote は失効できず、停止してから失効と昇格を実行した。旧 remote は再起動後も世代の有無を問わず push を拒否した。新 remote は世代を省略した要求と旧世代の要求を拒否し、新世代の要求を確定した。両方を停止して読み直すと変更は新側だけに残っていた。

#### 運用時の入口

既存の単独運用はそのまま使える。端末登録を有効にする場合は専用の同期用 remote で `M3E_SYNC_ROSTER_FILE` に非公開の JSON ファイルを指定する。内容は `workspaceId`、`historyId`、`epoch`、`members`。[型と検証](../../../beta/src/node/sync/cohort.ts)のとおり、端末ごとに `device`、`generation`、表示名 `name`、`role`（editor または reader）、十分な乱数から作った端末固有トークンの SHA-256 を小文字の16進数で `tokenHash` に入れる。再登録時は世代とトークンを両方更新する。設定はリクエストごとに読まれる。登録を有効にした remote は同期経路以外の直接操作を拒否する。

local では `M3E_SYNC_REMOTE` と `M3E_SYNC_DEVICE_TOKEN` を設定する。昇格後の初回 clone は `M3E_SYNC_EXPECTED` に期待する3項目の JSON を渡す。接続先は HTTPS かループバックに限定する。閲覧範囲を絞る場合は reader の `scopes` に map と root の組を列挙する。編集用 local の `required` は判定に必要な範囲の名前で、既定は workspace 全体。全体の連続した確定地点を各範囲の下限に使う。

| 入口 | 効果 |
| --- | --- |
| `POST /api/sync/local/assessment` | 現時点の remote の目標と編集用 local を固定する。remote 再起動後は新規判定。申告は30秒を超えると未確認 |
| `GET /api/sync/local/status` | 保存後の到達地点を報告し、端末別の結果を取得する。viewer の同期表示にポインタを置くと詳細を読める |
| `GET /api/sync/local/pending` | 元の Command と保留理由を取得。`?commandId=…` で個別の確定結果も読める |
| `POST /api/sync/local/reconcile` | 元の内容で結果を照会し、取得した結果だけを整理して pull する。push は行わない。手動再送は初回の送信開始から7日間に限定し、過去の記録に開始時刻がなければ作成時刻を使う |
| `node beta/dist/node/sync/remote_recovery_cli.js report <manifest.json>` | リポジトリ直下で実行。[入力例](../../../beta/tests/unit/remote_recovery.test.ts)の requiredScopes、trustedHead、copies を使い、0 から連続した範囲、管理記録、照会不能の操作を返す |
| 同 CLI の `retire <旧store>` と `promote <旧store> <新store>` | 旧プロセス停止後に失効を記録する。停止中の新 store に同じ履歴・世代・内容のコピーがある場合にだけ昇格し、世代を一つ上げる。失効した store への書込みは再起動しても拒否する |

### 11.3 remote 切替の二つの実装案

停止許容時間と独立した権限管理の運用条件が未指定である。計画切替だけで運用を満たせるという設計上の見積もりは likely 65%。実測値ではない。どちらも[実行できるモデル](remote_fence.als)にした。今回の実装では OE1 を選択した。OE2 を必要とする独立したデータベースの分断は扱わない。

| 案 | 実装と採用条件 | 失敗時の扱い |
| --- | --- | --- |
| OE1 計画切替 | 旧機を停止し、以前のプロセス・再起動経路の双方から書込み先を永続的に切り離した証拠を取得してから新側を有効化する。停止できる運用ならこれを推奨。`retireThenPromote` で検査 | 旧機の隔離を証明できなければ切替を待つ。単なる停止では `OneStop` の反例がある |
| OE2 分断中の切替 | 共通の権限管理で世代を更新し、永続化先が確定と同じ境界で古い fencing token を拒む。旧機を直接操作できない状況で切替が必要な場合に使う。`restartAfterFence` で検査 | 現行権限の検証ができない間、remote での確定を止める。local の保存と outbox は維持する |

todo: K1〜K3 に沿い、期限、結果の同一性、許可された可視範囲と復旧完了の証拠を保存契約に定める。モデルでは期限をイベントとして与え、媒体喪失前の最終地点の証拠がある場合だけ全量の復旧を認める。

todo[done]: 2027-01-01 物理端末3台での VA1〜VA4 と OT の隔離試験の結果を[実装範囲](#remaining)に記録した。

<a id="glossary"></a>

## 12. 用語集

| 用語 | この文書での意味 |
| --- | --- |
| workspace | 永続化・backup・同期の対象をまとめる単位。確定系列を一つ持つ |
| remote / local | workspace の確定順を決める側と、その確定状態を複製して編集できる側 |
| confirmed / working store | local が取り込んだ確定状態と、編集者が読み書きする状態 |
| journal / outbox | 確定した変更を順に交換する記録と、local が未送信・結果不明の Command を保持する場所 |
| seq / confirmedSeq | remote が付ける確定順の番号と、local が取り込んだ確定地点。working store 内の番号とは独立 |
| no-op / 結果不明 | 実差分がなかったという処理結果と、処理結果をまだ特定できない状態 |
| fencing | 旧 remote に以後の確定を成立させないこと。相手との世代照合だけでは不足し得る |

用語の正本は [M3E の用語集](../../../docs/00_Home/Glossary.md)と[同期の要件](sync-requirements.md)。章構成は Gernot Starke、Peter Hruschka の [arc42](https://arc42.org/overview/) に沿い、見出しを日本語にして M3E の同期に合わせた。テンプレートのライセンスは [CC BY-SA 4.0](https://arc42.org/license/)。

[join]: https://github.com/gyroid-eth/orrery-telemetry/blob/33e37c53a99fea628174f2142cb567a63cecc437/docs/peer-mail.md#L214-L222
[peer]: https://github.com/gyroid-eth/orrery-telemetry/blob/33e37c53a99fea628174f2142cb567a63cecc437/docs/peer-mail.md#L34-L40
[binding]: https://github.com/gyroid-eth/orrery-telemetry/blob/33e37c53a99fea628174f2142cb567a63cecc437/docs/mobile.md#L86-L92
[fresh]: https://github.com/gyroid-eth/orrery-telemetry/blob/33e37c53a99fea628174f2142cb567a63cecc437/dashboard/server.py#L20592-L20600
[roster]: https://github.com/gyroid-eth/orrery-telemetry/blob/33e37c53a99fea628174f2142cb567a63cecc437/dashboard/server.py#L20905-L20952
[partial]: https://github.com/gyroid-eth/orrery-telemetry/blob/33e37c53a99fea628174f2142cb567a63cecc437/dashboard/worktree_peers.py#L224-L242
[mail]: https://github.com/gyroid-eth/orrery-telemetry/blob/33e37c53a99fea628174f2142cb567a63cecc437/docs/peer-mail.md#L438-L455
[deadline]: https://github.com/gyroid-eth/orrery-telemetry/blob/33e37c53a99fea628174f2142cb567a63cecc437/tests/test_peer_mail.py#L2078-L2122
[shown]: https://github.com/gyroid-eth/orrery-telemetry/blob/33e37c53a99fea628174f2142cb567a63cecc437/docs/peer-mail.md#L389-L395
[close]: https://github.com/gyroid-eth/orrery-telemetry/blob/33e37c53a99fea628174f2142cb567a63cecc437/docs/peer-mail.md#L401-L403
[reply]: https://github.com/gyroid-eth/orrery-telemetry/blob/33e37c53a99fea628174f2142cb567a63cecc437/docs/mobile.md#L62-L82
