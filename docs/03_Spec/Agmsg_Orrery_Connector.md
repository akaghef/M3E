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
```

`inbox.sh`、`watch.sh`、`check-inbox.sh` は read cursor を動かすので呼ばない。
SQLite も開かない。配送状態の更新もしない。

1 回の取得は page（既定 32、最大 100）に比例する。
cursor は team ごとの最新 message id で、state ファイル（`<snapshot>.state.json`）に残す。
履歴全体を読み直さない。新しい message は、入ってから 1 秒以内に snapshot へ入る（poll 既定 400ms）。
変化が無い cycle は API を 1 page 呼ぶだけで、snapshot の書き換えは 30 秒に 1 回までである。
書き込みは一時ファイルからの rename で原子的に行う。

## snapshot

schema は `m3e.orrery.v1`。source id は 1 つ（既定 `agmsg`）。host は、メッセージが示した装置ごとに 1 つ。装置が無いときは host `unknown`。

agmsg の mailbox `(team, agent)` が送信側または受信側に現れると、Actor Instance になる。

- `backend` は `agmsg`
- `mailPrincipalRef` は `team/agent`
- `observationState` は `observed`
- `lifecycleState` は置かない。lifecycle は観測していない
- host は、その mailbox の装置。同じ mailbox でも装置が違えば Actor Instance は別である

装置は、record の `from_device` / `to_device` があればそれを使う。無ければ本文先頭の `[to <realm>:<team>/<role> from <device>]` から取る。どちらも無ければ `unknown`。本文の途中や、別の team / role からは装置も mailbox も作らない。
`arrived_at` / `read_at` が日付としてあるときだけ transport evidence の `arrivedAt` / `readAt` にする。無ければ置かない。`sentAt` は `at`。
delivery state も attention も、この record からは立てない。

relation edge は、向きのある (送信 Actor Instance, 受信 Actor Instance) ごとに `conversation` が 1 本。evidence id はその message である。

サーバは、そのファイルの source id が設定と一致し、host が複数なら、設定の hostId がその中に無くても受け入れる。host が 1 つのファイルは、これまでどおり設定の hostId と一致しなければならない。identity、endpoint、provenance、時刻の逆行拒否は維持する。

## 起動

```sh
M3E_AGMSG_DIR=/path/to/agmsg \
M3E_AGMSG_TEAMS=exchange \
M3E_AGMSG_SNAPSHOT=/absolute/path/agmsg.json \
M3E_AGMSG_SOURCE_ID=agmsg \
M3E_AGMSG_POLL_MS=400 \
node beta/dist/node/agmsg_orrery_connector.js
```

`M3E_AGMSG_ONCE=1` で 1 cycle だけ書いて終了する。
NETWORK 側は、同じ snapshot を `M3E_ORRERY_SOURCES` の `format: "orrery-v1"` で指す。host が複数あるファイルでは、設定の `hostId` はファイルの識別であり、装置名と一致しなくてよい。

## 画面

NETWORK の既存の board と detail だけを使う。
カードのヘッダに host（装置）を出す。
relation edge を選ぶと、その transport evidence を `sentAt` の順に並べ、あるものだけ `arrivedAt` と `readAt` を出す。
逆向きの、より後の transport evidence があるとき、その `sentAt` との差を reply interval として出す。差を作れないときは出さない。
