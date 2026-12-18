# agmsg connector 契約

最終更新: 2026-12-18

agmsg の mailbox を、M3E の NETWORK が読む orrery snapshot へ写す connector の契約。
snapshot は projection であり、mailbox の正本は agmsg にある。

## 置き場所

実装は `beta/src/node/agmsg_orrery_connector.ts`。
M3E が持つのは観測契約（source、Actor Instance、relation edge、transport evidence）であり、その projector は製品の source である。
`scripts/` は repo の起動と検査の置き場なので、ここには置かない。
snapshot ファイルと cursor の state は設定した絶対パスへ書く。再生成できる projection なので commit しない。

connector は out-of-process で、依存は Node の標準モジュールだけである。
サーバは snapshot ファイルを読むだけで、agmsg には触らない。

## 読み取り

読むのは設定した agmsg team に対する次だけである。

```text
bash "$M3E_AGMSG_DIR/scripts/api.sh" get teams <team> messages --limit <page> [--before-id <id>]
bash "$M3E_AGMSG_DIR/scripts/api.sh" get teams <team> observations [--limit <n>] [--id <id>]
```

messages は JSONL `{id, team, from, to, at, body, type}`。
observations は JSONL `{id, from_device, to_device, arrived_at, read_at}`。未知の値は null。message の field としては読まない。id で message に結合する。

`observations` が非 0 で終了する agmsg は、その resource が無いものとして扱う。cycle は失敗にしない。装置は本文先頭の route prefix に戻る。時刻は置かない。
messages の失敗はこれまでどおり cycle を失敗させ、書けている snapshot は上書きしない。

`inbox.sh`、`watch.sh`、`check-inbox.sh` は read cursor を動かすので呼ばない。
SQLite も開かない。配送状態の更新もしない。

message の取得は page（既定 32、最大 100）に比例する。
cursor は team ごとの最新 message id で、state ファイル（`<snapshot>.state.json`）に残す。
履歴全体を読み直さない。

observations は、新しく取り込んだ message については 1 回の `--limit` で結合する。
短い page は、それ以上の observation が store に無いことを意味する。
`read_at` は、message を取り込んだ後に現れる。既に snapshot にある evidence が未読のままなら、その id だけを `--id` で問い合わせる。
1 cycle の `--id` は未読の件数までであり、上限は 32。message の履歴は読み直さない。

動いている connector は `M3E_AGMSG_STORE_DIR` の filesystem event で cycle を起こす。
名前が `-shm` で終わる entry は無視する。event は約 50ms で debounce する。
安全のための再確認は 45 秒に 1 回で、30 秒より頻繁にはしない。
変化の無い再確認は newest page を 1 回読むだけで、observations は呼ばない。
新しい message は、store directory への書き込みから 1 秒以内に snapshot へ入る。
書き込みは一時ファイルからの rename で原子的に行う。
内容が同じ snapshot の書き換えは 30 秒に 1 回までである。`readAt` が増えたときは、evidence の件数が同じでも書き直す。

## 時刻

`sentAt` は、message id が UUIDv7 のとき、その先頭 48 bit を送信側の時計のミリ秒として使う。`at` は 1 秒分解能なので、UUIDv7 として読めない id だけ `at` を残す。
version nibble が 7 でない id は UUIDv7 ではない。

`arrived_at` は、connector が動いている装置の store にその行が入った時刻である。
受信側の到着として出してよいのは、受信装置がこの装置のときだけである。
この装置は `M3E_AGMSG_THIS_DEVICE`（例: `mac`）。`to_device` がこれと一致する message だけ `arrivedAt` と `readAt` を出す。それ以外は field を置かない。

装置が違う時計は、およそ 0.1 秒ずれ得る。connector はその差を補正しない。

## snapshot

schema は `m3e.orrery.v1`。source id は 1 つ（既定 `agmsg`）。host は、メッセージが示した装置ごとに 1 つ。装置が無いときは host `unknown`。

agmsg の mailbox `(team, agent)` が送信側または受信側に現れると、Actor Instance になる。

- `backend` は `agmsg`
- `mailPrincipalRef` は `team/agent`
- `observationState` は `observed`
- `lifecycleState` は置かない。lifecycle は観測していない
- host は、その mailbox の装置。同じ mailbox でも装置が違えば Actor Instance は別である

装置は、結合した observation の `from_device` / `to_device` があればそれを使う。null または空なら本文先頭の `[to <realm>:<team>/<role> from <device>]` に戻る。どちらも無ければ `unknown`。本文の途中や、別の team / role からは装置も mailbox も作らない。
observations が使えないときも、同じ prefix に戻る。
delivery state も attention も、この record からは立てない。

relation edge は、向きのある (送信 Actor Instance, 受信 Actor Instance) ごとに `conversation` が 1 本。evidence id はその message である。画面には id を出さない。

サーバは、そのファイルの source id が設定と一致し、host が複数なら、設定の hostId がその中に無くても受け入れる。host が 1 つのファイルは、これまでどおり設定の hostId と一致しなければならない。identity、endpoint、provenance、時刻の逆行拒否は維持する。

## 手渡し時間

message `m` を A が B へ送ったとき、手渡し時間は `sentAt(m の後に B が送った次の message) − sentAt(m)` である。
次の message は、受信者 B が次に送ったものであれば、宛先は問わない。
二つの `sentAt` は、それぞれの送信者の時計である。装置が違う時計はおよそ 0.1 秒ずれ得る。この差は補正しない。
後続が無いときは手渡し時間を出さない。

relation edge には、その edge が運ぶ message の件数、最新の `sentAt`、そして手渡し時間が付いている message のうち最新のものの手渡し時間を、秒の小数 1 桁で出す。
detail では message ごとに、分かっている sent / arrived / read と、その message の手渡し時間を出す。

## 起動

```sh
M3E_AGMSG_DIR=/path/to/agmsg \
M3E_AGMSG_TEAMS=exchange \
M3E_AGMSG_SNAPSHOT=/absolute/path/agmsg.json \
M3E_AGMSG_STORE_DIR=/absolute/path/agmsg-store \
M3E_AGMSG_THIS_DEVICE=mac \
M3E_AGMSG_SOURCE_ID=agmsg \
M3E_AGMSG_POLL_MS=45000 \
M3E_AGMSG_PAGE_SIZE=32 \
node beta/dist/node/agmsg_orrery_connector.js
```

`M3E_AGMSG_POLL_MS` は安全再確認の間隔である。30 秒未満は 30 秒に切り上げる。未設定のときは 45 秒。api.sh を周期的に叩き続ける値ではない。
`M3E_AGMSG_ONCE=1` で 1 cycle だけ書いて終了する。このときは store directory を要求しない。
NETWORK 側は、同じ snapshot を `M3E_ORRERY_SOURCES` の `format: "orrery-v1"` で指す。host が複数あるファイルでは、設定の `hostId` はファイルの識別であり、装置名と一致しなくてよい。

## 画面

NETWORK の既存の board と detail だけを使う。新しい Panel や Pane は置かない。配置は仮であり、画面で確認する。

同じ装置のカードは、その装置名をラベルにした 1 つの境界の中にまとめる。`unknown` も同様である。
分かっている装置の境界は正常の青（`--agent-normal`）、装置が unknown の境界は未配色の白（`--agent-unset`）である。

snapshot の更新で新しい message evidence が入ったとき、その relation edge を送信側から受信側へ印が 1 回だけ渡る。
`prefers-reduced-motion: reduce` のときは移動の animation をせず、印は受信側に置く。印の要素自体は出す。
色は正常の青である。

カード、edge のラベル、detail の既定の文には、message id、session id、hash を出さない。出すのは名前、装置、時刻、message の本文である。

本文の先頭行が `[to <device>:<team>/<agent> from <device>]` であるときは、その行を除いた本文だけを detail、tooltip、label に出す。evidence に保存した body は変えない。
時刻は viewer のローカルタイムゾーンで `HH:MM:SS.mmm` と出す。その日付が今日でないときだけ、前に `YYYY-MM-DD` を付ける。既定の画面に ISO の時刻文字列は出さない。
