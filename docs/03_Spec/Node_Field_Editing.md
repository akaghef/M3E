# node の欄の編集（カードと項目の木）

状態: 【提案】。方向は Decision_Pool 2026-12-20-002（Task node）と 2026-12-20-003（カードと木の行き来）。最初の例は `m3e:nodeType:task`（[Database_Spec.md](./Database_Spec.md) §10.5）。描画は [Render_Pipeline.md](./Render_Pipeline.md) に従う。

## 1. 二つの形

- **カード**: node の矩形の内側に、型の欄を詰めて描く。
- **項目の木**: 同じ node の欄を、node の右に 1 欄 1 箱でほどいて描く。
- どちらも同じ attribute を読み書きする。項目は保存しない。項目のために子 node を作らない。
- どちらの形かは、見ている人の画面の状態である。map には保存しない。
- 出す項目は、型の定義（`fields`）にある欄すべてと、その順である。値の無い欄も「未記入」として出す。

## 2. 欄の範囲

- node type の登録（`NodePainter`）に、任意の `fields(input)` を足す。node の中の座標で、欄ごとの矩形と編集の種類を返す pure function である。
- 編集の種類は、型の語彙（§10.7）から決める: `enum` → 選択肢、`time` → 日付、`nodeRef`・`list<nodeRef>` → node を選ぶ、`int`・`float` → 数、`string` → 文字。
- 当たり判定は、layout の形から node を決めたあと、その node の `fields` で欄を決める。DOM に問い合わせない。

## 3. 編集

- 欄を押すと（ドラッグでなければ）その欄だけの入力欄を、描画の上に一つ重ねる。編集が終われば消す。node の本文は、今ある編集の入口を使う。
- 確定は Enter か入力欄の外を押したとき、取り消しは Esc。日本語の変換中の Enter では確定しない。
- 欄 1 つの確定が、取り消し（undo）の 1 回分である。値が変わらなければ書き込まない。
- 読み取り専用のときは、入力欄を出さない。

## 4. 行き来

- node ごとに切り替える。選んだ node のカードの右端の印を押すか、キーで切り替える。
- 編集中に切り替えたときは、その値を確定し、移った先の同じ欄で編集を続ける。
- 項目の箱は破線、本物の子 node は今までどおりに描く。項目は、移動・削除・選択・relation edge の対象にしない。
- layout は、項目の箱を本物の子より上に置き、重ならないようにする。

## 5. Task

- 欄は §10.5 のとおり。画面の語は、`open` 未着手、`in_progress` 進行中、`blocked` 停止、`done` 完了、`dropped` 取りやめ。
- `due` は、選んだ日の終わり（端末の時刻の 23:59:59.999）を UTC で持つ。fixed 2026-12-20 Claude（規則 d。「12/11 まで」はその日を含む）。
- `assignee` は node の ID の配列である。選べるのは、拡張 `m3e:nodeType:agent` を持つ node である（`agent` は AI agent と human の両方）。描くのは参照先の名前で、ID は出さない。
- **待ち**: `m3e:blocks` の relation edge の手前に、`done` でも `dropped` でもない task があること。Σ 値 `m3e:derived:taskWaiting`（`over: {relation: "m3e:blocks", direction: "in"}`、`fn: "count"`、`where` で `status` が `open`・`in_progress`・`blocked`）が 1 以上のとき。値としては保存しない。`status` が `open` の task は「未着手」の代わりに「待ち」と描く。
- **進み具合**: Σ 値 `m3e:derived:taskByStatus`（`descendants`、`count`、`by` が `status`、`nested: "all"`）。下に task がある task のカードは「完了 n / m」を出す。m は `dropped` を除く。
- **期限切れ**: `due` が今より前で、`done` でも `dropped` でもないこと。

## 6. まだしないこと

- Tree 以外の面での項目の木。Disperse ではカードだけを描く。
- 項目を本物の node に昇格する操作。
- 項目ごとの根拠・確信度・未確認の印。
- 型の定義を workspace に登録する経路。今は `money` と同じく、読む側が定数を使う。
