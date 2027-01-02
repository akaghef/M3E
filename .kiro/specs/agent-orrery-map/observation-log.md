# 観測の log

[決定](../../../docs/06_Operations/Decision_Pool.md#2027-01-02-002) に従い、観測を追記専用の log に置き、M3E は自分の位置の続きから読む。

## 考え方

- 起きた事実は log に追記し、書き換えない。今の状態は log を畳み込んだ materialized view で、いつでも作り直せる。人が与えた意味（Role、担当、task との関係）だけを Command で map に確定させる。
- 読み方は「続きを読む」と「条件で引く」の 2 つだけとする。本文のための別の口を作らない。
- 通知は合図であり、位置を運ばない。通知が落ちても重複しても、位置から読み直せば揃う。
- 連番は端末と観測元の組ごとに持つ。端末をまたぐ全順序は作らない。前後関係は送信と受信の対応で決まる。
- connector が観測元の記録を読む。M3E は観測元のファイル、配送の database、認証情報を開かない。

## log の契約

schema は `m3e.orrery.log.v1`。SQLite の file で、定義は [`ORRERY_LOG_DDL`](../../../beta/src/node/orrery_log.ts) にある。

| 表 | 内容 |
|---|---|
| `meta` | `schema`、`source`、`host`、`epoch`、`heartbeat`（ミリ秒）、`floor` |
| `entries` | `seq`（連番）、`kind`、`id`、`at`（ミリ秒）、`a` と `b`（message の両端）、`item`（JSON。無ければ取り消し） |
| `current` | `(kind, id)` の最新の `seq`。entries と同じ transaction で更新する |

- `actor` の `item`: `name`、`backend`、`rawState`、任意で `title`・`message`・`model`・`lifecycleState`・`kind`。`id` は観測元の中の参加者の識別子。
- `message` の `item`: `from`、`to`、`body`（全文）、任意で `subject`・`arrivedAt`・`deliveryState`。両端の actor を先に書く。
- 後から分かったこと（受信、受け取った session）は、同じ `id` の新しい entry として追記する。
- 上書きされた古い entry は削ってよい（log compaction）。削った最大の連番を `floor` に書く。log を作り直したら `epoch` を変える。
- connector は確定のたびに `<log>.wake` を書く。OS は、書き手が開いたままの database file への書き込みを通知しないためである。
- connector は 30 秒ごとに `heartbeat` を更新する。

M3E は不正な entry を 1 件だけ飛ばし、続きを読む。

## M3E の読み方

設定は `M3E_ORRERY_SOURCES` に次の形で書く。

```json
[{"id":"jsonl-local","hostId":"macbook","path":"/absolute/path/observations.sqlite3","format":"orrery-log-v1"}]
```

| 項目 | 受入条件 |
|---|---|
| 始まり | 1 つの `seq` の時点の現在状態を読み、その続きから追う。会話は 7 日、会話していない参加者は 24 時間を画面の範囲とする。古い entry は log に残り、条件で引ける。 |
| 変更 | 画面へ送る量は変更の量に比例し、参加者や会話の数によらない。 |
| 再接続 | 画面は `epoch:seq` の続きを受け取る。続きが無い位置では snapshot から始め直す。取りこぼしも、古い発言の新着扱いも無い。 |
| `floor` が位置を越えた、`epoch` が変わった | 現在状態を取り直す。 |
| 読めない | `source_missing`、`source_invalid`、`source_stale` を区別する。読めないことを「会話が無い」と見せない。 |
| 本文 | 流れる分は 280 文字までの抜粋。参加者か線を選んだときに、全文を `GET /api/orrery/messages?actor=&peer=&before=&limit=` で読み、Inspector に出す。 |

`GET /api/orrery/events?changes=1` は、最初に `snapshot`、以後は `delta`（`m3e.orrery.delta.v1`）を送る。`changes` の無い要求と、snapshot の file を置き換える観測元（`orrery-v1`）は、全体を送る従来の動作を保つ。

## この Mac の connector

Akaghef-System の `tools/jsonl-observer` が書く。JSONL を記録した瞬間に entry を追記する。

- 参加者は Claude と Codex の session。Claude は Desktop の session を識別子にし、続きの session を 1 人として扱う。
- 会話は、Claude の session 間のメッセージ、Codex の thread への送信、agmsg の送受信。両端が記録に明示されているものだけを扱い、時刻や題名から結ばない。送信側と受信側の記録は、両端と本文が一致するときに 1 件にする。

## 未対応

- todo: 起動（spawn）の relation edge と、Claude の subagent との会話を log に入れる。
- todo: Mac mini と Windows の connector と、端末をまたぐ log の運び方。
- todo: ORRERY Mail を log の形で読む。いまは公開 API から直近の 200 件を読み、差分にして画面へ送る。
- question: ライブ・定期処理・手動の変更を 1 つの画面で扱う filter の軸と既定値（[2027-01-02-002](../../../docs/06_Operations/Decision_Pool.md#2027-01-02-002) の未決）。
