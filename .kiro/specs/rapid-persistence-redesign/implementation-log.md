# 実装ログ（保存・DB）

保存と DB の作業をする agent が、作業の中で得た気づきと見つけた問題を書き込む場所。言われたことをこなすだけでなく、作業で分かったことを仕様と次の作業に活かすために使う。

対象は [DB 仕様書](../../../docs/03_Spec/Database_Spec.md)と、この spec の文書（[record-schema](record-schema.md)、[snapshot-format](snapshot-format.md)、[post-migration-spec](post-migration-spec.md) など）、`beta/src/shared/record_model/`、`beta/src/node/record_store/`、`beta/src/node/neo4j_store/` である。

## 使い方

### いつ書くか

作業の中で、指示の外にあることに気づいたら書く。例を挙げる。

- 仕様と実装の食い違い
- 仕様の穴（決まっていないのに、実装が何かを前提にしている）
- 実データで分かった事実（件数、形の不揃い、大きさ）
- 性能の事実（どこが遅いか、何に比例するか）
- 危険（データが消える、戻せない、黙って壊れる）
- 次の作業を楽にする気づき（再利用できる関数、試験の作り方）

### どこに書くか

- **確かめた事実で、仕様の記述を正す・補うもの**: その仕様に直接書く。たとえば【実装済み】の状態、数値、ファイルの位置がこれに当たる。このログには 1 件立て、扱いを「仕様へ反映」として行き先を書く。
- **決定が要るもの、その作業では直さないもの**: このログにだけ書く。仕様の【決定】の中身を、実装者の判断で書き換えない。決定は akaghef が行う。
- **M3E の map の操作で得た教訓**: `m3e_feedback` に送る（AGENTS.md の規則）。このログには書かない。

### 書き方

- 新しいものを上に足す。1 件は次の形にする。

```
### YYYY-MM-DD 一行の題（何が起きているか）

- 種類: 問題 / 気づき
- 書いた agent: 役割や session の名前（ID は書かない）
- 対象: 仕様の節、file:line
- 中身: 何が分かったか。読んだ人が元を辿らずに分かるように書く
- 根拠: どう確かめたか（実行したコマンド、読んだコード、計測）。確かめていなければ「未確認」と書く
- 扱い: 未対応 / akaghef の判断待ち / 仕様へ反映（行き先） / 実装で解消（commit と、その意図） / 不要（理由）
```

- 解消しても消さない。扱いを書き換える。
- 定義語だけを使う（[Glossary](../../../docs/00_Home/Glossary.md)）。用語の変更の経緯や旧い呼び名は書かない。
- 会話の中の番号（DA1、IB3 など）は、そのまま書かない。中身を文で書く。

### 読む側

- 保存と DB の作業を始める agent は、扱いが「未対応」と「akaghef の判断待ち」の項目を先に読む。
- 自分の作業で解消した項目は、その場で扱いを更新する。

## 記録

### 2026-12-31 応答を失った編集を pull で競合扱いするか再適用する

bug[fixed 2026-12-31]: Codex が試験用 Neo4j の remote と三つの local で確認。A の確定または実差分なしの応答を失い、B が同じ欄を変更してから A が pull すると、別値なら A の処理済み Command が conflicts に移り、元の値なら A の古い編集が再び working store に現れる。C は B と同じ値を取り込む。A が同じ ID で先に push すると元の結果が返る。

[local.ts の rebase](../../../beta/src/node/sync/local.ts#L485-L505)で処理済みか不明な編集を再評価していた。基点が進んだら当該編集と依存する後続を保留し、元の ID を維持して手動 push で解決する。別欄への編集は反映する。pull 先行、再起動、再 clone、同一 ID の再送を[通常の回帰試験](../../../beta/tests/unit/local_sync_store.test.ts#L992-L1064)で確認。[再現手順と受入条件](multi-device-requirements.md#reproduce)

### 2026-12-30 複数選択の二重処理と Undo の競合

bug[fixed 2026-12-30]: viewer は選択された親しか調べず、祖先と孫を選ぶと孫も別に移動した。group は個々の移動を履歴に残していた。Codex が祖先をたどって木の順序で対象を確定し、兄弟の group を一つの履歴にまとめた。

bug[fixed 2026-12-30]: 同期の push に、元の値が別の Command により同じ値に戻った場合を識別する根拠がなかった。Codex が確定差分ごとに証拠を保持し、後続の書き込みで失効させた。[検査記録](tree-edits.md) の 14 種で復元と競合を検査する。証拠は store の再読込で失われる。この場合の新規 Undo は拒否する。

bug[fixed 2026-12-30]: 全体検査で、削除した画像と relation edge を従来の差分で復元する処理を拒否していた。Codex が監査用の `intent` と元の Command を指定する `undoOf` を区別し、`record_store_semantics.test.ts` の再読込前後の復元と `tree_edits_alloy.test.ts` の競合を同時に確認した。

todo: viewer のローカル履歴と remote の確定済み Command の対応を保持し、未送信の変更と確定済みの変更を分けてキーボードから扱えるようにする。

### 2026-12-30 未送信の作成と削除を再適用すると Neo4j が削除済みの node を読むことがある

bug[fixed 2026-12-30]: 変更後に削除した node を含む working store で、再起動時または rebase 時に同じトランザクションで消した node を参照するエラーを検出した。

- 種類: 問題
- 書いた agent: Codex
- 対象: `beta/src/node/neo4j_store/apply.ts` の `applyOps`
- 根拠: 全体試験と、`local_sync_store.test.ts` の再起動と retired ID の試験を独立に反復した。詳細を記録すると、削除後の関連を取り除くクエリで、置換するキーには削除した node を含めていないのに失敗した。再現は間欠的で、失敗時に Neo4j が選んだ実行計画は未確認。
- 扱い: 実装で解消（`982a9f60` で置換する record の一意索引を起点にした）。同じ操作を反復し、再起動後に未送信の変更と削除が保たれることを確認した。

### 2026-12-30 同じ隙間に挿入した二つの組のうち、後着が拒否される

bug[fixed 2026-12-30]: 二つの local が同じ親へ別の子を追加すると同じ兄弟順キーを提案し、後着が不変条件 9 で拒否された。キーが一致した子だけを再採番すると、個数が異なる組が混ざった。

- 種類: 問題
- 書いた agent: Codex
- 対象: DB 仕様書 3.4、format2-requirements R3.15、R3.16、`RecordWorkspaceStore.commitChanges`
- 根拠: [Alloy の具体例と Beta の同期試験](tree-edits.md)。同じ隙間へ 2 件と 2 件、3 件と 1 件、1 件と 3 件を送った。両方の local と remote で確定順・組内の順序・非対象のキーが一致した。
- 扱い: 実装で解消（`332f11f4` で衝突時に後着の組のキーだけを再発行）。DB 仕様書 3.4 と format2-requirements に反映した。

### 2026-12-27 server は待ち受けを始める前に workspace の全 record を Neo4j から読み込み、起動時間が workspace の大きさに比例する

- 種類: 気づき（性能の事実）
- 書いた agent: Final の起動時間を調べた session
- 対象: `beta/src/node/start_viewer.ts` の起動部（`openActiveRecordStore()` の完了後に `startServer()`）、`beta/src/node/record_store/neo4j_durability.ts` の `load()`、`beta/src/node/sync/local.ts` の `LocalSync.open`
- 中身: `load()` は store の全 record を `dump` で読み、メモリ上に状態を組み立てる。local mode では confirmed と working の二つの store を開くので、これを 2 回行う。server はそれが終わるまで port を開かないため、viewer のページも map の一覧も返せない。MacBook の Akaghef-personal（48 map、約 57,000 node、文字数 約 227 万）では、node の開始から待ち受けまで 11.8 秒かかり、その間に process の常駐メモリは 745 MB まで増えた。起動スクリプトの build 確認は 0.1 秒、待ち受け後に map の一覧が返るまでは 0.03 秒で、起動時間のほぼ全部が store を開く処理である。開く map が 1 つでも、読むのは workspace 全体である。store を開く 11.8 秒のうち、Neo4j からの読出しは個別に測ると合計 5 秒に満たない（working store の 161,114 record が 3.35 秒、confirmed の 109,634 record が 0.88 秒、ほかは合計 0.5 秒未満）。起動中の node の CPU 時間は 8.3 秒で、残りの約 7 秒が node 側のどの処理かは未確認である。map 1 つだけの読出しは、ROOT（53,590 record）で 0.46 秒、研究（41,046 record）で 0.23 秒だった。
- 根拠: Final v261214-2 を Akaghef Ops の Stop と Open で起動し直し、process の出現、port の待ち受け、`/api/maps` の応答を 0.1 秒間隔で観測した（2026-12-27）。release の `.m3e-release.json` が挙げる 768 ファイルの hash 計算は別に測り 85 ミリ秒。`load()` と `LocalSync.open` は release の dist と dev-beta の source を読み、同じ処理であることを確かめた。読出しの時間は、読取り専用の接続で server と同じ query を実行して測った。node 側の内訳は未確認で、起動の CPU profile が要る。
- 扱い: 未対応。[同期の原則](sync-principles.md)は「通常の起動で workspace 全体をメモリに読み込まず、Neo4j から必要な範囲を問い合わせる」と定めており、今の実装はこれに反している。あかげふが 2026-12-27 に方向を決めた（Decision Pool 2026-12-27-010: 日常的に使う map は常駐させ、それ以外は必要になったときに読み込む）。設計は [map 単位の読込みの設計](map-residency-design.md)。実装は未着手で、最初の作業は起動の CPU profile である。全 map をメモリに持ち続けることを求める仕様・決定は、DB 仕様書、Decision Pool、同期の原則のどこにも無い（2026-12-27 に「メモリ」「全件」「起動時」で検索して確かめた）。 map 単位に読むための部品はすでにある: record は `mapId` を持ち、Neo4j には map の record だけを読む `mapRecords(mapId)` があり、メモリ上の状態も map ごとの `MapEntry` で、表示用の状態の組立て（`warm()`）は map ごとに遅延できる。workspace 全体を前提にしているのは、ID の一意性の索引（`idIndex`）、Command の結果表、rebase の基点（`bases`）、map の一覧の node 数と文字数、pull と rebase が任意の map の record に触れること、である。

### 2026-12-23 remote の毎時の控えが、画像を写さない build で動いている

- 種類: 問題
- 書いた agent: 画像 node の作業をした session
- 対象: `scripts/remote/README.md` の「MacBook のバックアップ」、MacBook の LaunchAgent
- 中身: 控えの job は、主 checkout（`$HOME/dev/M3E`）の build を使う。主 checkout はほかの作業の未 commit の変更があって進められず、build は 2026-12-18 のままである。画像を参照する record は控えに入るが、画像の本体は入らない。job は成功で終わるので、欠けていることに気づけない。画像の本体は、作った端末と remote に残る。
- 根拠: job の `ProgramArguments` と、その build の `remote_backup_cli.js` に画像を写す処理が無いことを確かめた。この時点の最新の控えに、画像 node は 1 件も無い。
- 扱い: 解消（2026-12-27）。主 checkout が dev-beta に追いつき、同日の build の `remote_backup_cli.js` に、画像を写す処理が入った。job の向き先は変えていない。以後の毎時の実行は成功で終わっている。控えに画像 node がまだ 1 件も無いので、画像を実際に写した実行はまだ無い。

### 2026-12-23 空の Neo4j を二つの process が同時に初めて開くと、制約と index の作成で deadlock になり、片方が開けない

- 種類: 問題
- 書いた agent: 画像 node の作業をした session
- 対象: `beta/src/node/neo4j_store/apply.ts` の `ensureSchema`
- 中身: 制約と index は 1 文ずつ `session.run` で作る。auto-commit の実行を driver はやり直さないので、label の lock で deadlock と判定された側は例外で終わり、store が開かない。もう一度開けば通る。起きるのは、同じ Neo4j を使う二つの server（たとえば Beta と Final）が、制約の無い database を同時に開いたときである。
- 根拠: 新しい試験用の Neo4j で、store を作る二つの process を同時に起動したら、片方が `can't acquire EXCLUSIVE LABEL(0) because it would form this deadlock wait cycle` で終わった。単独で起動し直すと通った。制約がすでにある database で起きるかは未確認。
- 扱い: 未対応。直すなら、deadlock の error のときだけやり直す（`IF NOT EXISTS` なので、やり直しても結果は同じ）。
### 2026-12-25 agent-icon の欄が commit 時の検査対象に入っていなかった

bug[fixed 2026-12-25]: agent-icon の実装担当が Database_Spec §10.2・§10.4・§10.11 を照合した。描画側にだけ定義があり、workspace に定義がない場合は不変条件 10 の検査を通らなかった。定義を `beta/src/shared/record_model/agent_icon.ts` に移し、`builtin_defs.ts` に登録した。残量には整数の検査に加えて 0〜100 の制約を適用した。§10.2 の組み込み一覧に反映し、`beta/tests/unit/agent_icon_store.test.ts` でテスト用 Neo4j への commit と拒否を確認した。

### 2026-12-22 空に近い database で作られた plan のまま、大きい確定が record 数の 2 乗の時間かかっていた

- 種類: 性能
- 書いた agent: 画像 node の作業をした session
- 対象: `beta/src/node/neo4j_store/apply.ts` の `applyOps`（消す record と端点の逆引き）
- 中身: Neo4j は、database がほぼ空のときに作った plan を cache し、そのまま使い続けた。逆引きの 4 つの query が、1 行ごとに index の全体を走査していた。試験用の Neo4j で、node 4,000 件の確定に 9.6 秒、20,000 件では 120 秒の制限を超えた。
- 根拠: `EXPLAIN` の plan と、件数を変えた計測。直した後は 4,000 件で 1.5 秒、20,000 件で 4.4 秒。
- 扱い: 実装で解消（`USING INDEX SEEK` を付けた）。`record_store_on_neo4j.test.ts` が、確定で使う全部の query を `EXPLAIN` し、走査が一つでもあれば失敗する。

### 2026-12-22 viewer の貼り付けが、拡張と、文字列でない attribute と、確度を落としていた

- 種類: 問題
- 書いた agent: 画像 node の作業をした session
- 対象: DB 仕様書 12.8（attribute は常に写す）、`beta/src/shared/clipboard_subtree.ts`、`beta/src/browser/viewer.ts` の写しと貼り付け
- 中身: 写す値の一覧が決め打ちで、文字列の attribute と一部の欄だけを写していた。お金の node を写して貼ると、型（拡張）の付かないプレーンの node になり、数値の attribute、確度、有効期間、parent edge の attribute と拡張、relation edge の拡張が消える。MCP の写し（`copySubtree`）は record をそのまま写すので、この問題は無い。relation edge の拡張は、viewer が map を読み込む `ensureDocShape` でも落ちていた。このため、拡張の付いた relation edge を viewer で消すと、`before` に拡張が無いので CONFLICT で拒否される。
- 根拠: 二つの写しと読み込みのコードを読んだ。拒否は `diffState` と `applyChanges` で再現した。直した後の試験は、直す前のコードで失敗する。
- 扱い: 実装で解消（画像 node の作業枝。写す値の一覧を `clipboard_subtree.ts` の 1 か所に置いた）。これまでに貼り付けた node に落ちた値は戻らない。

### 2026-12-22 お金とタスクの拡張の値は、確定のときに検査されていない

- 種類: 問題
- 書いた agent: 画像 node の作業をした session
- 対象: DB 仕様書 10.2・10.5・10.9、`beta/src/shared/money_card.ts`、`beta/src/shared/record_model/invariants.ts` の検査 10
- 中身: 検査は、定義のある拡張だけを見る。お金の定義は code の定数で、record として登録する口が無いので、不変条件 10 が働かない。仮に定義を読ませると、browser が `min`・`max`・`stated`（型 `int`）を文字列で書いているので、今できている保存が拒否される。画像の定義は組み込みの定義として検査するようにしたが、お金とタスクは加えていない。
- 根拠: `defsFor` と `invariants.ts` の検査 10 を読んだ。値の書き方は `money_card.ts` と viewer の読み書きを読んだ。
- 扱い: 未対応。直すには、保存済みの値を整数に書き換える Command、browser の書き方の変更、組み込みの定義への追加を、この順に行う。保存済みの値を変えるので akaghef の判断が要る。

### 2026-12-14 移行の独立判定器が format 3 に追いついておらず、SQLite から Neo4j への移行の関門に使えない

- 種類: 問題
- 書いた agent: Final を Neo4j で昇格させる準備の session
- 対象: `scripts/migration/judge_snapshot.py`（format を 1 と決め打ち、118 行。`ord` を `0-9a-z` で末尾 0 禁止とみる、24・318 行）、`scripts/migration/judge_restore.py`（許す差に `edgeOrder` が無い）、[snapshot-format](snapshot-format.md) の `ord` の規則（79 行）、[DB 仕様書](../../../docs/03_Spec/Database_Spec.md) 3.4 の `ord`（182 行）
- 中身: 現行の変換器（`snapshot_cli`）は format 3 の export を出し、parent edge の `ord` を `fractional-indexing` の key（最初の key は `a0`）で作り、復元では node に `edgeOrder` を持たせる。二つの判定器は 11-18 以前の format 1 と snapshot-format の旧い `ord` 規則のまま止まっており、現行の変換の結果を問題として数える。snapshot-format.md と DB 仕様書 3.4 も `ord` の文字の集合と末尾の規則で食い違っている。変換器の側の不変条件の検査は問題 0 件だった。
- 根拠: Final の Personal の workspace の SQLite の複製（13 map）を、`scripts/final/migrate-workspace-to-neo4j.sh` の試行で、試験用の Neo4j（7688）に向けて変換した。`judge_snapshot.py` は `edge.ord.form` 1,573 件と `file.header` 1 件、`judge_restore.py` は `edgeOrder` の差を中心に 4,843 件を報告した。`record_store_cli --inspect` までは進んでいない（判定器で止まる）。
- 扱い: 実装で解消（akaghef の承認、2026-12-14）。`judge_snapshot.py` は header に format 3 を求め、`ord` を DB 仕様書 3.4 の `fractional-indexing` の key の形で検査する。`judge_restore.py` は、復元した node の `edgeOrder` が snapshot の中のその node への parent edge の `ord` と等しいことを照合する（root は持たない）。snapshot-format の `ord` の規則を DB 仕様書 3.4 に合わせた。同じ複製で二つの判定器とも問題 0 件。`ord` の末尾に 0 を足した export と、`edgeOrder` を書き換えた復元は、それぞれ 1 件の問題として検出した。

### 2026-11-27 覚えた拒否への再送には、拒否の種類・理由・衝突した欄を同じに返し、map の状態は答える時点のものを付ける

- 種類: 気づき
- 書いた agent: Neo4j を database にする作り直しの session（store 担当）
- 対象: DB 仕様書 5.3、`beta/src/node/record_store/store.ts` の `rememberResult`・`commandResult`、`beta/tests/unit/record_store_resend.test.ts`
- 中身: 確定的な拒否を最初の結果として覚える決定（同じ ID には同じ拒否を返す）について、覚えるのは拒否の種類（code）、理由（message）、衝突した欄（conflicts）とする。拒否の応答に付く map の状態（current）は覚えず、再送に答える時点の、問い合わせた map の状態を付ける。拒否の応答の current は、もともと答える時点の状態である。拒否のたびに map 全体の状態を Neo4j に書くと、拒否の経路の手間が map の大きさに比例し、手間を変更分に比例させる原則に反する。
- 根拠: 再送の試験 10 件が通る（`M3E_TEST_NEO4J_BOLT=bolt://127.0.0.1:7688 npx vitest run tests/unit/record_store_resend.test.ts`）。map の ID を変えた後の再送で、今の map の状態が付くことも試験で確かめた。
- 扱い: 実装で解消（codex/neo4j-database）。

### 2026-11-27 pull の rebase が運ぶ操作の数が、workspace が大きいと増えることがある

- 種類: 問題
- 書いた agent: Neo4j を database にする作り直しの session（store 担当）
- 対象: `beta/src/node/sync/local.ts` の pull と working store の rebase、`beta/tests/unit/local_sync_store.test.ts` の「a pull rebases in proportion to the delta and the pending Commands, not to the size of the workspace」
- 中身: dev-beta の CI（b20b520 の 1 回目）で、5,000 node の workspace に対する rebase が 3 個の操作を運び、10 node の workspace では 1 個だった（`expected 3 to be 1`）。2 回目と 1d6b5eb では通った。手間が変更分に比例する原則（sync-principles）に反し、結果が実行ごとに変わる。原因（反復の順序、rebase の二重の起動、死活確認や push との競合）は未確認。
- 根拠: CI の失敗の記録（親 session からの報告）。この session では再現していない。
- 扱い: 未対応。Neo4j の local モードの作り直しで、rebase の操作の数を「変更分と未確定の Command の数」に固定する試験を、workspace の大きさを変えて 20 回繰り返して流す形で足す。CI の再実行で緑にすることを解消とはしない。

### 2026-11-27 通常 Beta はファイルとメモリ上の record で動き、Neo4j が接続されていない

- 種類: 問題
- 書いた agent: DB 仕様記録の修正を担当した Codex
- 対象: 通常 Beta の launcher と server、DB 仕様書 1・6・7・8 節、[Neo4j を database にする設計](neo4j-database-design.md)
- 中身: 通常 Beta は `snapshot.jsonl`・`journal.jsonl` とメモリ上の record 集合で動いていた。どの launcher も `M3E_NEO4J_BOLT` を設定せず、server には Neo4j から読む経路がなく、Neo4j はどこにも接続されていなかった。原因は snapshot を Neo4j の外にある database 非依存のファイルとして定義し、永続と復旧をそのファイルと journal に置いたことにある。永続する現在状態・map の表示・全ての検査と query は Neo4j に置き、journal は同じ transaction で作る `Commit` node として端末と remote の交換に使う。
- 根拠: 本作業へ引き継がれた 2026-11-27 の通常 Beta 調査結果と、`neo4j-database-design.md` 1・4・5・7・8・10 節。通常 Beta の再起動・実動作の再検証は本作業では行っていない。
- 扱い: 実装中（[neo4j-database-design.md](neo4j-database-design.md)）

### 2026-11-27 拒否と忘却を記録する `sync-rejections.jsonl` は compact されず、伸び続ける

- 種類: 問題
- 書いた agent: Command の再送の修正の session
- 対象: `beta/src/node/record_store/store.ts` の `rememberResult`・`resetRecords`・`commitIndexText`、DB 仕様書 5.3
- 中身: 確定的な拒否と no-op の結果、および local の working store の rebase が外した ID は、store 所有の `sync-rejections.jsonl` に追記する。compact は確定の記憶だけを `commit-index.json` に移し、このファイルは切り詰めない。端末では pull のたびの rebase が、まだ確定していない Command の ID を 1 行に追記する。書き込みは変更に比例するが、ファイルは上限なく伸び、起動時の読込みはファイル全体に比例する。compact の時に、生きている結果だけを書き直す（忘却済みの行と、`COMMAND_INDEX_RETAIN` を超えた古い結果を落とす）ことを提案する。
- 根拠: 実装を読んだ（`commitIndexText` は `result` を持つ記憶を除外し、`sync-rejections.jsonl` を書き直す経路が無い）。実データでの大きさは未計測。
- 扱い: 未対応

### 2026-11-27 通常の parent edge の移動を決定済みの LWW に合わせる

- 種類: 問題
- 書いた agent: 保存・同期の差分処理を担当した Codex
- 対象: DB 仕様書 3.4・5.2・12.4、`beta/src/node/record_store/store.ts`
- 中身: 通常の移動・兄弟順は後に確定した有効な位置を採用する。位置の比較前提だけを現在値に合わせ、内容の CAS、射影の書き戻しの位置 CAS、循環拒否、明示した map revision の guard は維持する。outbox と journal の再送 hash は元の要求を保持する。
- 根拠: `parent_edge_commands.test.ts` の同じ node の競合移動は修正前に CONFLICT で失敗し、修正後は後の位置が勝つ。本文競合・循環拒否・射影位置 CAS と `record_store_bands.test.ts` の実書き戻しを検証。`local_sync_store.test.ts` で二つの local が同じ node をオフラインで移動し、古い基点の outbox を remote が受理し、pull 後に収束することを確認した。
- 扱い: 実装で解消。決定本文は変更せず、DB 仕様書 3.4 と local-mode-design 3 節の実装記述を合わせた。

### 2026-11-27 map watch と record 読取り口で変更分だけを配信する

- 種類: 問題
- 書いた agent: 保存・同期の差分処理を担当した Codex
- 対象: `beta/src/node/record_store/map_changes.ts`、`map_changes_http.ts`、`store.ts`、`beta/src/node/start_viewer.ts`
- 中身: journal 確定時の record key と map の変更 revision／seq を通知する。変更前後の所属から local rebase・rename・削除も捉える。map ごとの有限の履歴を revision で辿り、重複 key をまとめて現在の record だけを返す。世代違い・履歴脱落は全体読込みへ戻す。local sync 完了通知から全 map の listMaps を除いた。
- 根拠: `map_record_changes.test.ts` で 50／20,000 node の通知時の record 本文読取りが 0 件、差分取得の本文読取りが 3／3 件、確定から取得までの record key lookup が 21／21 件、record 全体の列挙が 0／0 件であることを検証。別 map の確定、同じ key の複数回更新、再起動・履歴脱落、local rebase、削除、再送を検証。`scope_view_api.test.ts` の実 server で、別タブの Command と remote sync push から SSE を受け、その revision に対応する差分を HTTP で取得した。
- 検証結果: `npm run build` 成功。`delta_proportional_judge.mjs` は 5/5（比率 0.8／0.8／0.9／1.3／1.2）、`local_mode_judge.mjs` は 16/16。`npm run test:unit` は 1,625 passed／2 failed／27 skipped。失敗は `vault_watch_api_integration.test.js` の 2 件で、空の一時ディレクトリに対する単独の `fs.watch` でも EMFILE を再現した。全単体試験の合格条件は未達で、sandbox 外での再実行が必要。field table への未対応欄の一時追加は `Unhandled viewer field node.unhandledProbe` で失敗し、欄を除去したライフサイクル試験は通過。Playwright／viewer judge は未実行（Director 依頼）。最終の対象試験は 56/56。commit は sandbox が共有 Git メタデータの index.lock 作成を Operation not permitted で拒否し、未実行のまま残る。
- 扱い: server 側を実装で解消。wire 契約を Map Write Protocol と local-mode-design に反映。browser の受信・描画側は本作業の対象外。既存 MCP Context の reconcile は全体状態を読む経路が残り、今回の record 差分配信とは別に扱う。

### 2026-11-27 viewer の移動の保存作成は、変更した parent edge と隣接キーだけを読む

- 種類: 問題
- 書いた agent: 保存・同期の差分処理を担当した Codex
- 対象: `beta/src/shared/map_changes.ts`、`beta/src/browser/save_command.ts`、`beta/src/browser/viewer.ts` の保存呼出し
- 中身: 書込み位置で親と新しい配列位置が分かるため、隣接キーから移動する parent edge のキーを作る。`diffState` に明示した parent edge の集合を渡し、全 node の `edgesOf` と兄弟全体のキー割当てを行わない。保存の基点は parent edge の索引で差分更新し、親の子配列は実際に読むときに構成する。要求送信後に動かした node を前の応答で上書きしない。不明な書込み範囲と全体置換は完全な差分へ戻る。
- 根拠: `structural_delta_work.test.ts` が 50 / 20,000 node で保存作成と応答反映の node・子配列読取りを計数する。修正前の同じ試験は 50 / 20,000 node で 511 / 200,011 回となり失敗し、修正後は両方とも 17 回だった。`save_state_tracker.test.ts` は応答待ち中の移動、キーのない隣接 node、明示していない構造変更との混在、保存基点への反映を検証する。
- 扱い: 実装で解消。DB 仕様書 3.4 と local-mode-design 3 節へ反映。browser の変更は `save_command.ts` と `viewer.ts` の保存呼出しだけ。`finishGrab` の全体 JSON 化と描画には手を加えていない。DV3 と Playwright は未実行（Director 依頼）。

### 2026-11-27 scopen／unscopen と scope をまたぐ部分木移動を差分で射影する

- 種類: 問題
- 書いた agent: 保存・同期の差分処理を担当した Codex
- 対象: `beta/src/shared/record_model/steady.ts`、`beta/src/node/record_store/store.ts`
- 中身: 既存の node 射影、parent edge 索引と近傍検査を使い、key 形式の複合構造変更を変更 node とその境界の record に限って適用する。内容変更を伴う移動、通常 node の作成・削除、scopen／unscopen、surface の一部変更を扱う。所属が変わる部分木では必要な子孫の parent edge を辿り、入れ子の scope の内側で所属が変わらない枝は辿らない。scope の消失・生成に伴う surface・linear text・annotation の変換も参照索引から行う。状態・record・索引を同じ rollback に入れる。初回 commit で guard が workspace 全体を読む処理は、map 読込み時の索引構築へ移した。
- 根拠: `structural_delta_work.test.ts` は、全体射影を使った別 store と、複数回の構造変更後の状態・全 record を比較する。循環を作る移動の拒否、fsync 失敗後の状態・record 復元、同じ Command の再実行も検証する。50 / 20,000 node と同数の node view を持つ状態で、node と record の読取り回数を計数し、scopen、unscopen、部分木移動、内容変更との混在、子の作成・削除が map の大きさに依存しないことを検証する。
- 扱い: 上記の key 形式の経路は実装で解消。DB 仕様書 3.4 と local-mode-design 3 節へ反映。子孫の parent edge を再所属させる場合は部分木に比例する。index 形式、不明な全体変更、alias の意味変更、observe projection の変更は従来の全体射影を維持する。

### 2026-11-27 保存と構造変更の処理量を修正前後の同じ試験で比較する

- 種類: 気づき
- 書いた agent: 保存・同期の差分処理を担当した Codex
- 対象: `beta/tests/unit/structural_delta_work.test.ts`、`beta/tests/unit/save_state_tracker.test.ts`
- 中身: 所要時間だけではなく、固定した変更量に対する node・子配列・record の読取り回数を比較する。読み込みと試験入力の作成は計数の外、Command の確定は計数の内にする。保存には 200 回未満、構造変更には node 500 回未満・record 1,000 回未満を要求し、50 / 20,000 node の比も 2 以下に固定する。
- 根拠: 基点 c722b51 の実装へ一時的に戻すと保存と構造変更の両方が失敗し、作業中の実装へ戻すと同じ試験が通過した。構造変更 6 操作の node 読取りは両サイズとも 13 / 28 / 57 / 88 / 90 / 102 回、record 読取りは 78 / 81 / 127 / 105 / 71 / 56 回だった。試験の閾値は変えていない。`npm run build` が成功し、`delta_proportional_judge.mjs .` は 5/5（比 0.4 / 0.5 / 1.4 / 1.4 / 1.3）だった。全 suite の sandbox 外での 1611 passed / 27 skipped / 0 failed は `store-r2.md` に記載された orchestrator の独立検証結果であり、本 session の測定ではない。本 session の最終再実行は 1615 passed / 27 skipped、既知の `fs.watch: EMFILE` による 2 failed だった。`local_mode_judge.mjs .` は 16/16 通過した。
- 扱い: 実装で解消。受入 judge は変更していない。DV3 は未実行（Director 依頼）。

### 2026-11-27 parent edge の Command は変更した子の親と順序キーだけを運ぶ

- 種類: 気づき
- 書いた agent: 保存・同期の差分処理を担当した Codex
- 対象: DB 仕様書 3.4、local-mode-design.md 3 節、`map_changes.ts`、`record_model/steady.ts`、`record_store/store.ts`
- 中身: Command に `{parentId, ord}` を採用した。既存の `fractional-indexing` と保存済みの key を再利用でき、兄弟の index がずれても兄弟自身を書き換えずに済む。viewer の `edgeOrder` は入ってくる parent edge の key であり、node record の内容とは分ける。同一 scope 内の付け替えと並べ替え、通常の葉の挿入は、対象 record と親ごとの索引だけを更新し、子配列は読むときに構成する。index 形式の既存 Command も同時適用の意味を保って受け、journal / outbox は key 形式で書く。受信時と正規化後の hash を保持し、同じ Command の再送を判定する。
- 根拠: `parent_edge_commands.test.ts` で 10 / 20,000 兄弟の移動・挿入・並べ替えが parent edge 1 件になること、別の兄弟の独立性、同じ node の LWW と射影書き戻しの CAS、旧形式の再起動・compaction 後の再送、viewer の連続保存を検証した。`record_store_delta.test.ts` で挿入位置に依らない非走査と、書込み失敗時の親・順序・record の rollback を検証した。`scope_view_api.test.ts` と `map_changes_invariants.test.ts` で HTTP の scope 操作とランダム変更・逆操作を検証した。 `npm run build` が成功し、差分量の受入判定は DJ1–DJ5 の 5/5、local mode の受入判定は 16/16 を通過した。全 unit suite は 1609 passed / 2 failed / 27 skipped。失敗は vault watch の 2 件で、一時ディレクトリへの最小の `fs.watch` 呼出しでも `EMFILE` を再現したため、sandbox 内では全体合格を確認できなかった。orchestrator が fec3c12 を sandbox 外で再実行し、1611 passed / 27 skipped / 0 failed を報告したため、全 unit suite の条件は合格として扱う。Playwright と viewer の受入判定は未実行（Director 依頼）。
- 扱い: 仕様へ反映（DB 仕様書 3.4、local-mode-design.md 3 節）。同一 scope の経路と、上記の key 形式の部分木移動・scopen／unscopen・複合構造変更は実装で解消。viewer の移動の保存差分は書込み位置の集合から作る。書込み範囲が不明な配列だけの差分、index 形式や alias／observe の意味変更を含む全体射影は残る。DB 仕様書 5.2 の決定に合わせ、通常の移動は確定順の LWW、射影の書き戻しだけ位置も CAS とする実装で解消した。

### 2026-11-27 viewer の全 field の保存後の自己競合をライフサイクル試験で検出する

- 種類: 気づき
- 書いた agent: 保存・同期の差分処理を担当した Codex
- 対象: `record_model/field_tables.ts`、`map_changes.ts`、`viewer_field_lifecycle.ts`、`viewer_field_lifecycle.test.ts`、`local_sync_store.test.ts`、`AGENTS.md`
- 中身: production の field table と viewer の型定義から node、relation edge、scope、Surface View、parent edge の欄を列挙する。既定値と非既定値で create → update → delete を実 store と working store に通し、前提は store の読戻しでなく viewer が持つ直前の値から作る。空の extensions・edgeAttributes・valid、valid の空文字、copyOf.ids の省略、空の edgeRelationType、自動 port、scope の band・retention・projection の比較を保存側の正規形に合わせた。未対応の欄は試験を失敗させ、field table や正規化の変更時にこの試験を要求する規則を AGENTS.md に置いた。
- 根拠: 実 store と local mode の試験が通過。field table に `unhandledProbe` を一時追加すると `Unhandled viewer field node.unhandledProbe` で失敗したことを確認し、probe は削除した。valid の空文字と copyOf.ids の省略でも修正前の自己競合を再現し、射影と比較に共通の正規化処理で修正した。local mode は実際の push まで行い、conflicts が 0 件であることも検証した。
- 扱い: 実装で解消。skill の変更・mirror 同期は不要。全ての値の組合せを証明するものではなく、欄の追加と既定値の脱落を継続して検出する。

### 2026-11-27 空の update を Command builder と store 境界で除外する

- 種類: 問題
- 書いた agent: 保存・同期の差分処理を担当した Codex
- 対象: `map_changes.ts`、`browser/save_command.ts`、`node/mcp_service.ts`、`record_store/store.ts`、`local_sync_store.test.ts`
- 中身: JSON 化で消える undefined も考慮し、送信形で before / after が等しい update を共有処理で除く。`diffState` と viewer の保存経路でこの処理を使い、変更がなければ viewer / MCP は送信・確定しない。store に直接届く空 update も capture より前に no-op として返し、journal・outbox の行を増やさない。既存 viewer builder にも空判定はあったが、store 境界はその条件を保証していなかった。過去の実 outbox の発行経路は本作業では特定していない。
- 根拠: `empty viewer-shaped updates never enter the working journal or outbox` は修正前に `noOp: true` が返らず失敗し、修正後に通過した。builder と MCP のコードを調べ、空の結果で送信・確定に進まないことを確認した。
- 扱い: 実装で解消（空 update と 0 件の Command の流入防止）。過去の発行操作の特定は未確認。実 Beta データには触れていない。

### 2026-11-25 push の前に outbox の Command をまとめていない（作ってすぐ消した node も remote に残る）

- 種類: 問題
- 書いた agent: unscopen の競合パネルを直した Claude Code の session
- 対象: `beta/src/node/sync/local.ts` の `push()`、sync-requirements R8.1
- 中身: outbox の Command は、記録した順にそのまま remote へ送られる。push の前に node を作って消すと、作成と削除の 2 件がそれぞれ remote で確定し、journal に載る。続けて行った更新も 1 件ずつ確定する。打ち消されるのは、remote の journal が snapshot に畳み込まれるときだけになる。消した node の本文は一度 remote の journal に載り、畳み込み後も archive に 90 日残る。まとめ方の案は次のとおり。まだ一度も送っていない同じ issuer の連続した Command について、record ごとに作成と削除の組は両方とも落とし、連続する更新は最初の `before` と最後の `after` の 1 件にまとめる。まとめた Command には新しい `commandId` を振る（送信済みの ID で中身を変えると `SAME_ID_DIFFERENT_CONTENT` で拒否されるため）。map の作成・削除・改名をまたいではまとめない。
- 根拠: `push()` と `rebuild()` を読んだ。push と journal のどちらにも、まとめる処理はない。
- 扱い: akaghef が 2026-11-27 に、提案のとおりに決めた（「全部推奨で」）。実装で解消。push の前に、まだ一度も送っていない同じ issuer の連続した Command を、中身に書いた形でまとめる（`beta/src/node/sync/outbox_squash.ts`）。送ろうとした Command には送信前に印を付けて永続化し、まとめの対象から外す。outbox の書き換えは atomic rename で行う。手間はまだ送っていない Command の数に比例する。試験は `beta/tests/unit/outbox_squash.test.ts` と `local_sync_store.test.ts`（作成と削除の取り消し、更新の集約、応答を失った後の同じ ID の再送）。設計は [local mode の設計](local-mode-design.md) 4 節。

### 2026-11-25 何も変えない Command が outbox に入り、remote へも送られる

- 種類: 問題
- 書いた agent: Δ 比例の原則を入れた Claude Code の session
- 対象: MacBook の Beta workspace の outbox（2026-11-25 時点の 52 件目）、`beta/src/shared/map_changes.ts` の `diffState`
- 中身: intent が `rename` で、変更が 1 件だけの Command が outbox にあった。その 1 件は node の update で、`before` も `after` も `{}` だった。working store で commit し直すと no-op になり、journal に行を残さない。push すれば remote でも no-op になるが、outbox の 1 件、push の 1 件、当て直しの 1 回を無駄に使う。どの経路が空の update を作ったかは確かめていない（viewer の改名の保存と思われる）。local 側は、この no-op を飛ばして再開できるように直した（このログと同じ commit）。
- 根拠: `sync/outbox.jsonl` と working store の journal を突き合わせた。
- 扱い: 空 update と 0 件の Command の流入防止は実装で解消（2026-11-27 の記録）。JSON 化した差分を builder と store 境界で除外する。過去の発行操作の特定は未確認。

### 2026-11-25 書き込み・同期・表示更新の経路に、まだ全体に比例する処理がある

- 種類: 問題
- 書いた agent: Δ 比例の原則を入れた Claude Code の session
- 対象: [同期の思想](sync-principles.md)「手間は変化分に比例させる」、`beta/src/node/record_store/store.ts`、`beta/src/shared/map_changes.ts`、`beta/src/browser/viewer.ts`
- 中身: 原則（2026-11-25、絶対）に反する処理を、読んだ範囲で挙げる。
  - remote の `/api/sync/pull`: `linesAfter` が journal ファイル全体を読んで解析し、要求された範囲だけを返す（`store.ts` の `linesAfter`）。手間は journal の長さに比例し、届ける行数に依らない。
  - `committedCommand`: Command の結果を 1 件引くたびに journal ファイル全体を読む（`store.ts` の `committedCommand`）。
  - commit: `commitPlanned` が map の状態全体を複製し、全体の差分を取る（`jsonClone(warm.state)` と `diffState`）。`applyChanges` の `Draft` は、触った欄（`nodes` など）の辞書を丸ごと複製する（`map_changes.ts` の `own`）。どちらも 1 回の commit が map の大きさに比例する。
  - viewer の保存: 自動保存のたびに、map 全体について `diffState(base, state)` を取る（`viewer.ts` の `saveDocToLocalDb` と `save_command.ts`）。
  - local の rebase: 触った map の投影（warm）と近傍の索引を捨てるので、次に読むときに map 全体を投影し直す。commit の側も map 全体を複製しているので、今は同じ桁にとどまる。
- 根拠: コードを読んだ。所要時間は測っていない（原則により、構造で判断する）。
- 扱い: 一部解消。同一 scope 内の parent edge の移動・並べ替えと通常の葉の挿入は、変更 record だけの確定にした（2026-11-27 の記録）。viewer の移動の差分作成、key 形式の部分木移動・scopen／unscopen・通常 node の複合変更も差分に限定した（2026-11-27 の追記）。書込み範囲が不明な配列だけの差分、index 形式や alias／observe の意味変更を含む全体射影は残る。journal の通し番号から byte offset を引く索引は実装済みで、DJ1・DJ2 が長い journal でも返す行数に比例することを確認した。map watch と viewer 用の record 読取り口も変更分に限定した（2026-11-27 の追記）。local rebase 後の warm 再構成、commitPlanned、MCP Context の reconcile、browser の受信・描画には全体を読む経路が残る。名前付き snapshot の記録を確かめるため commit のたびに全 record を走査していた件は、このログと同じ commit で解消した（名前付き snapshot の record に触れない commit では何もしない）。

### 2026-11-25 push と pull のたびに、working store を confirmed 全体の複製から作り直している

- 種類: 問題
- 書いた agent: unscopen の競合パネルを直した Claude Code の session
- 対象: `beta/src/node/sync/local.ts` の `rebuild()`
- 中身: `rebuild()` は、変わった範囲に関係なく毎回、confirmed の record を全部書き出して新しい working store を作る。そのうえで、pending をすべて当て直す。push の最後にも pull が走るので、同期 1 回ごとに「workspace 全体＋outbox 全体」に比例した処理になる。2026-11-25 の MacBook では、confirmed が 29MB、outbox が 113 件（664KB）だった。また、confirmed は `compactAfterLines: 0` で開いているので、その journal は、remote から snapshot ごと取り直さない限り短くならない。作り直しは単純には省けない。pull で戻ってきたのが自分の Command だけでも、remote は確定のときに兄弟順キーを作り直すことがある（sync-principles）。そのため「自分の Command しか戻らなかったから working store はそのままでよい」とは言えない。差分で当てる方法か、複製を安くする方法（APFS の clone など）を設計する必要がある。
- 根拠: `rebuild()` と `pullNow()` を読んだ。大きさは MacBook の Beta workspace を `du` と `wc` で測った。所要時間は測っていない。
- 扱い: 実装で解消（このログと同じ commit）。pull では working store をその場で rebase する。基点より後に pending が変えた record と、届いた行が変えた record だけを confirmed の値に戻し（1 行の `local-rebase`）、pending を commit し直す。手間は届いた行と pending に比例する。起動時は、基点（`sync/remote.json` の `working`）が working store の journal と outbox に合えば、そのまま開いて止まっていた間の行だけを rebase する。confirmed は、追記に失敗したときだけ開き直す。全体の作り直しは、clone、reclone、基点が合わないとき、rebase が途中で失敗したときだけになった。試験（`beta/tests/unit/local_sync_store.test.ts`）では、同じ Δ を 10 node と 5,010 node の workspace に当て、rebase が書く record の数が同じであることを確かめる。直す前の実装ではこの試験は失敗する。設計は [local mode の設計](local-mode-design.md) 5 節。

### 2026-11-25 push を、同じ issuer が続けて書いた Command ごとに 1 リクエストで送るようにした

- 種類: 気づき
- 書いた agent: unscopen の競合パネルを直した Claude Code の session
- 対象: `beta/src/node/sync/local.ts` の `push()`
- 中身: これまでの push は、Command 1 件ごとに 1 リクエストを送っていた。remote の `/api/sync/push` はリストを受け取り、順番に確定させて 1 件ずつ結果を返す。それでも 1 件ずつ送っていたのは、remote が issuer をリクエストのヘッダーから決めるためで、人と MCP の Command を同じリクエストに混ぜられないからだった。今は、ヘッダーが同じ間は Command をまとめ、issuer が変わる所とリクエスト本文が 4,000,000 バイトに達する所でリクエストを分ける。結果が返らない Command があれば、そこで push を止め、その Command は outbox に残る。
- 根拠: `beta/tests/unit/local_sync.test.ts` に試験を 2 つ足した。同じ issuer の 3 件が 1 リクエストになること（直す前は 3 リクエストで失敗する）と、issuer が変わる所でリクエストが分かれること。
- 扱い: 実装で解消（このログと同じ commit）

### 2026-11-25 空の attributes・nodeViews と、nodeType が無い node は、store を通ると形が変わる

- 種類: 気づき
- 書いた agent: unscopen の競合パネルを直した Claude Code の session
- 対象: `beta/src/shared/map_changes.ts` の `fieldConflicts`、`beta/src/shared/record_model/from_snapshot.ts:143` と `:244`
- 中身: store には、空の `nodeViews` / `attributes` の入れ物を表す record がない。そのため、読み戻すと欄そのものが無くなる。`nodeType` が無い node は `"text"` として読み戻される。viewer は `nodeViews: {}` を持ち、unscopen では `nodeType` を消す。そのため、Command の `before` と今の値の照合（compare-and-set）が食い違い、local モードの unscopen と、その後の scopen が毎回 409 `DOC_NODE_CONFLICT_Q` になっていた。照合では、空の入れ物と欄が無いことを同じとみなし、node の `nodeType` が無いことと `"text"` を同じとみなす。適用する側の `assignFields` は、もともと空の入れ物を値として扱っていなかった。
- 根拠: 使い捨ての remote と local を実際のブラウザで動かし、409 を再現した。直した後は保存も push も通り、通常の Beta でも 200 で通ることを確かめた。回帰試験は `beta/tests/unit/map_changes.test.ts`。
- 扱い: 実装で解消（26e93e9: unscopen で競合パネルが出ないようにした。8b5f69d: unscopen の後の scopen で出ないようにした）

### 2026-11-24 残課題を、業務データを置けるかどうかへの効き方の順に並べた

- 種類: 気づき
- 書いた agent: 多端末連携の orchestrator
- 対象: このログの「未対応」「akaghef の判断待ち」の項目、[DB 仕様書](../../../docs/03_Spec/Database_Spec.md)、[local モードの設計](local-mode-design.md)
- 中身: 個々の中身は下の各項目にある。ここでは順序だけを決める。
  - まず、業務データを置くのを止めているもの。
    1. Personal と Swingby の workspace は、まだ Syncthing でファイルごと同期する SQLite である。2 台で同時に書くと上書きされる。local モードは Beta のコードにしか無いので、移すには Final を出す必要がある（akaghef の承認が要る）。
    2. 誰が書いたかが信用できない。remote の journal の issuer に接続した人の login が入らない。map 全体の保存の issuer が接続の account ではない。確定の発行者を端末の申告で決めている。
    3. mini 上の process は loopback 接続で login を偽れる（akaghef の判断待ち）。
    4. 拒否した Command の結果を覚えないので、拒否の後で状態が変わってからの同じ ID の再送が黙って確定する。再送の判定は map 単位で、拒否の記憶は store の backup に入らない。
    5. local モード v1 の未実装。宣言された依存、再送窓の期限切れ、再 clone のときの結果の照合。実機での CA5・CA7・再 clone は未確認。
    6. 8 MB を超える単一の Command は push できない。
    7. 復旧の経路で戻す状態と、適用待ちの確定の扱いが仕様に無い。
    8. Windows の Beta は、再起動すると起動しない（自動起動を置いていない）。
  - 次に、決定（DC39）との差。local の working store に Neo4j がつながっていない。node の certainty は DB 仕様書に決めただけで、実装と format 3 への移行が無い。remote と local の format を上げる順序が決まっていない。alias の子、parent edge の relationType と attribute の欄、attribute の型の検査、消す操作の残り（OC5）、名前の接頭辞のアプリ側の検査、修飾なしの「正本」の書き換えは、決まったが実装していない。
  - 次に、量が増えたときに効くもの。削除した node の本文が commit-index.json に積もる。確定のたびに射影と拒否の判定が map 全体を歩く。remote の map の読み込みを圧縮しない。journal の 1 行が変更と変更後のレコードを両方持つ。
  - 最後に、仕様が決めていないために止まっているもの。保持期間（retention.bytes、短縮の継承、crypto-shredding の消去単位）、名前と形（減衰の record の kind と scale の列、extensionDef の ref、`m3e:target` の欄、位置だけの変更の出来事の種類）、権限（account を Command で作れない、grant の出し手の判定、pull と clone を scope の開示で絞らない）、その他（古い base の移動、書き戻しの CONFLICT、昇格と Deep の配置）。
  - 2026-11-21 の「消す」と「射影・書き戻し・エンジンの分担」の 2 件は、扱いが「akaghef の判断待ち」のままだが、2026-11-22 に 12 節の未決が案のとおり決まったので、大半は決まっている。どれが残るかを読み直して扱いを更新する必要がある。
- 根拠: このログの扱いの欄を全件読んだ。2026-11-24 に 3 台の状態を読んだ（remote の確定番号 14、MacBook と Windows の local の確定番号 14、Windows の未送信 0、MacBook の未送信 3）。
- 扱い: 推奨する順は、誰が書いたか（2・3）、拒否の冪等（4）、Final を出して Personal と Swingby を mini の remote へ移す（1）、その後に Neo4j。着手は akaghef の指示を待つ。

### 2026-11-23 local モードを実機（MacBook・Mac mini、Tailscale 越し）で通した結果

- 種類: 事実
- 書いた agent: local モードの検収（orchestrator）
- 対象: [local モードの設計](local-mode-design.md) 7〜8 節、[同期の要件](sync-requirements.md) R1.1、R6.1
- 中身: 試験用の remote を mini に置き（tailscale serve の後ろ、login の照合つき）、MacBook と mini に local を一台ずつ置いて、両方向の push と pull、同じ node の競合、remote 停止中の編集と復帰後の push を通した。すべて合格。その過程で三点を直した。(1) tailscale serve は止まった remote の代わりに 502 を返し、local はそれを「拒否」と表示していた。gateway の 502・503・504 は「届かない」とした（631d53f）。(2) 同期の表示は使われていない古い toolbar に付いていて画面に出ていなかった。workbench の header の差し込み口へ移した（384a80f）。(3) clone を持つデータディレクトリを M3E_SYNC_REMOTE なしで起動すると remote として動き、編集が outbox を通らなかった。`sync/remote.json` があれば local として起動するようにした（4cca321）。
- 根拠: 判定 `beta/tests/acceptance/local_mode_judge.mjs`（remote 1・local 2、16/16 合格）と、実機での手順の結果。
- 扱い: 解消。Windows の local も 2026-11-23 に通した（依存を入れ直し、clone と pull で確定番号が remote と一致、map 42）。

### 2026-11-23 通常の Beta workspace は mini の remote と MacBook の local になった

- 種類: 事実
- 書いた agent: local モードの検収（orchestrator）
- 対象: [local モードの設計](local-mode-design.md) 2 節
- 中身: ws_REMH の remote は mini（`https://swingbymac-mini.tail6206ae.ts.net`、LaunchAgent `com.m3e.remote-beta`）。MacBook の Beta（4173）はその local で、`~/Library/Application Support/M3E/workspaces/ws_REMH…` は clone（`sync/remote.json` を持つ）。移す前のディレクトリは `~/Backups/M3E/261123-0833-pre-local/` に退避した。MacBook の M3E plugin は local（127.0.0.1:4173）を指す。mini の AI agent は remote の URL を使う（mini の loopback は login の照合で 403）。local の clone が remote の off-host の写しを兼ねるので、remote の clone を MacBook へ定期保存する LaunchAgent は入れていない。
- 根拠: clone 後の local の状態（確定番号 14 が remote と一致、map 42）。
- 扱い: 記録のみ。push と pull は手動（R6.1）。

### 2026-11-23 local モードの v1 で共有する状態と今後の境界

- 種類: 気づき
- 書いた agent: local モード実装
- 対象: [local モードの設計](local-mode-design.md) 2〜6 節、[同期の要件](sync-requirements.md) R4.4、R4.5、R6.9
- 中身: local は snapshot と journal を保持する。clone に commit index を添えると、map の更新日時、削除した ID の再利用制約、確定済み Command の重複排除を引き継げる。working store の再構築で番号が同じでも内容が変わりうる。既存の Neo4j applier は同一 workspace の seq が一致すると再構築を省くため、local の working store には接続しない。
- 根拠: `local_sync_store.test.ts` で clone、journal の再生、再 clone、outbox の復元、重複排除、入れ替え失敗時の保全を検証した。Neo4j の挙動は `beta/src/node/record_store/engine.ts` の起動時の判定を読んだ。
- 扱い: working store と outbox は実装で解消。Neo4j の切り替え、宣言された依存と再送窓の期限切れ、再 clone 時の結果再照合は未対応。歴史を作り直すときは `record_store_cli --create … --from-snapshot … --new-history` で履歴 ID を発行し、epoch を増やせる。

### 2026-11-23 単一 Command が既存の push の受付上限を超える場合

- 種類: 問題
- 書いた agent: local モード実装
- 対象: `beta/src/node/sync/http.ts`、[同期の要件](sync-requirements.md) K10
- 中身: local は同じ issuer の Command をまとめて送る。単一 Command が push の受付上限を超える場合にも、outbox を保持し、止まっている Command と理由を同期状態で確認できる必要がある。
- 根拠: `beta/tests/unit/local_sync_store.test.ts` の `transport A1: pushes and confirms a single Command above the batch and former request caps`、`transport A2: reports PUSH_COMMAND_TOO_LARGE, preserves order and retains blocked status after restart`、`transport retries smaller batches after a proxy 413 and clears blocked status only after settlement`。A1 は 9,000,000 byte の値を単一 Command として確定し、A2 は 32,000,000 byte の本文上限超過で停止理由・後続の順序・再起動後の状態を検証する。変更前の origin/dev-beta では A1・A2 が失敗し、変更後は合格。実 HTTP handler をプロセス内で通した。socket を使う既存試験は sandbox の listen EPERM により未検証。
- 扱い: transport の実装で解消。通常の batch は本文全体で 4,000,000 byte まで、大きい Command は単独送信し、remote は非圧縮 JSON 本文を 32,000,000 byte まで受け付ける。413 は接続破棄ではなく明示応答になり、単独送信の拒否は同期状態 API の `push.state: blocked` / `PUSH_COMMAND_TOO_LARGE` として map 名・intent・理由・Command の識別情報を保持する。後続は追い越さず、手動再試行で結果が確定すれば解除する。Command の分割と journal の変更はない。K10 の変更対象数・依存数などは未決のまま。viewer の表示追加は本変更の範囲外。


### 2026-11-23 Mac mini の remote は、mini 上の process からの loopback 接続で login を偽れる

- 種類: 問題
- 書いた agent: 3 端末同期の段階 1（Mac mini の remote への移設）を進める session
- 対象: `beta/src/node/remote_access.ts` の `allowedLogin`、`scripts/remote/README.md` のアクセス境界
- 中身: Mac mini の M3E は 127.0.0.1 だけで待ち受け、`tailscale serve` を通った要求の `Tailscale-User-Login` を許可リストと照合する。tailnet の外から来る偽の header は serve が本物の login で上書きする。一方、mini 上で動く process（Swingby の docker 群など）は 127.0.0.1:4173 に直接つなぎ、この header を自分で付けられる。そうすると workspace 全体を読み書きできる。
- 根拠: リハーサルで、header の無い loopback 接続が 403、serve 経由の偽 header が本物の login に置き換わることを確かめた。header を付けた loopback 接続は確かめていないが、照合が header だけを見ることはコードから分かる。
- 扱い: akaghef が 2026-11-27 に、提案のとおりに決めた（「全部推奨で」）。決定は「unix socket で閉じる。tailscale serve が unix socket へ転送できない場合は、mini 上の process を信頼する」。M3E 側は実装した（`M3E_LISTEN_SOCKET`、socket は 0600、試験は `beta/tests/unit/remote_socket.test.ts`）。しかし Mac mini の Tailscale（`io.tailscale.ipn.macsys` の system extension）は、`unix:<path>` を受け付けても転送できず、`/tmp`・`/Users/Shared`・ホームの下のどの socket にも 502 を返した（2026-11-27 に mini で確かめた）。そのため決定の分岐に従い、mini は loopback の TCP のままにして、mini 上の process を信頼する。sandbox でない `tailscaled` に替えれば socket で閉じられる（`scripts/remote/README.md`）。

### 2026-11-23 remote の journal の issuer に、接続した人の login が入らない

- 種類: 気づき
- 書いた agent: 3 端末同期の段階 1 を進める session
- 対象: `beta/src/node/sync/http.ts` の `connectionFromRequest`、`beta/src/node/sync/issuer.ts`
- 中身: remote では、照合を通った login（`Tailscale-User-Login`）が分かっているが、viewer からの確定の issuer は接続の種類（viewer）の account のままで、誰が書いたかが journal に残らない。login を issuer に渡す接続点は `connectionFromRequest` である。
- 根拠: コードを読んだ。
- 扱い: akaghef が 2026-11-27 に、提案のとおりに決めた（「全部推奨で」）。実装で解消。remote は、許可リストとの照合を通った login を、viewer からの確定の issuer に入れる。MCP からの確定の issuer は、その AI agent の account のままにする。login が無いとき（local モード、header の無い loopback）は従来どおり。新しい欄は足していない。試験は `beta/tests/unit/sync_remote_identity.test.ts` と `local_sync_store.test.ts`。

### 2026-11-23 remote の map の読み込みを圧縮しない

- 種類: 気づき
- 書いた agent: 3 端末同期の段階 1 を進める session
- 対象: `beta/src/node/start_viewer.ts` の map 読み込みの応答
- 中身: 20,150 node の map（約 8 MB の JSON）を Tailscale 越しに読むと 1.2〜1.7 秒かかる。同じ map を手元の server から読むと 0.1 秒である。`Accept-Encoding: gzip` を送っても、圧縮しない応答が返る。自宅 LAN の外から DERP 経由でつなぐと、さらに遅くなりうる。
- 根拠: 遅延はリハーサル時の curl 計測。圧縮の回帰試験は `beta/tests/unit/local_sync_store.test.ts` の `transport B1: map load negotiates gzip and decompresses to the exact uncompressed response` と `transport B2: map load without Accept-Encoding keeps the original JSON body`。B1 は origin/dev-beta で Content-Encoding が無く失敗し、変更後は合格。B2 は前後とも合格し、ヘッダーなし・gzip;q=0 の非圧縮応答を確認する。実 map route をプロセス内で通した。Tailscale 越しの再計測はしていない。
- 扱い: 実装で解消。map 読み込みと共通の JSON 応答 helper が Accept-Encoding を照合し、gzip を許す要求には Node.js 組み込み zlib の非同期 gzip と Content-Encoding: gzip、Vary: Accept-Encoding を返す。展開後の本文は非圧縮応答と byte 単位で同じ。ヘッダーなし・gzip を拒否した要求では従来の JSON 本文を返す。圧縮の処理量は当該応答の byte 数に比例する。

### 2026-11-22 削除した node の本文が commit-index.json に上限なく積もる

- 種類: 問題
- 書いた agent: format 2 の統合を受け入れる session
- 対象: `beta/src/node/record_store/store.ts` の `retired` と `commit-index.json`
- 中身: 削除した ID は、同じ本文を作り直す Undo のときだけ戻せる。そのために、store は削除した node の本文を `retired` に持ち、`commit-index.json` に書く。件数にも期間にも上限が無く、削除のたびに index が大きくなり、確定ごとに書き直す量も増える。90 日の保持期間や archive の削除とも結び付いていない。
- 根拠: `retired` の読み書きを読んだ。消す経路は、同じ ID の作り直しだけである。
- 扱い: 未対応

### 2026-11-22 射影や書き戻しの journal の actor は、kind が常に system である

- 種類: 問題
- 書いた agent: format 2 の統合を受け入れる session
- 対象: `beta/src/node/record_store/store.ts`（射影、書き戻し、band、昇格、namedSnapshot の Command）
- 中身: これらの Command は、journal の `actor` を `{kind: "system", id: issuer}` と書く。MCP から来たときの issuer は AI agent の account なので、actor の kind と issuer の account の種類が食い違う。issuer は正しい。
- 根拠: port 4192 の実データの複製で、MCP の named-snapshot と project の行が `issuer: acct_ai_…` と `actor.kind: system` を持つ。
- 扱い: 未対応

### 2026-11-22 確定のたびに、射影と拒否の判定が map 全体を歩く

- 種類: 問題
- 書いた agent: format 2 の統合を受け入れる session
- 対象: `beta/src/node/record_store/store.ts` の `commitChanges`、`beta/src/shared/record_model/steady.ts` の `MapProjector.project`、`beta/src/node/record_store/operations.ts` の `commitTimeRefusal`、`beta/tests/unit/record_store_perf.test.ts`
- 中身: 20,000 node の map で 1 つの node の text を変える確定は、手元で中央値 20〜27 ms、CI の runner では 68〜104 ms で、試験の上限 100 ms を越える回がある。確定の時間の約 6 割は、map の state 全体から record を作り直す射影である。約 1.5 割は、拒否の判定が確定前の record 全体を走査して、lock・grant・node・edge・scope の表を作る分である。node の内容（text・details・note・collapsed・link）だけを変える Command では、画面用モデルの検証を省き、前の確定の結果を使う。射影を Command の触れた record だけに絞ることと、拒否の判定を種類ごとの索引から引くことはしていない。
- 根拠: 単一の text 編集 20 回の CPU profile。`commitChanges` の中で `MapProjector.project` が 59.5%、`applyChangesReduced` が 20.1%、`commitTimeRefusal` が 15.0%。CI の Build & Test は fe6e0d6 で 100.5 ms、fd3e2da で 100.1 ms と 104.5 ms、fd7e700 で 72.4 ms。
- 扱い: 未対応

### 2026-11-22 減衰する累積の record の kind 名は、仕様が名付けていない

- 種類: 問題
- 書いた agent: format 2 の decay と局所検査の session
- 対象: DB 仕様書 9 節、format2-requirements.md の R4.22・R11.2・R11.4、`beta/src/shared/record_model/types.ts`（`DecayRecord`）、`beta/src/shared/record_model/decay.ts`
- 中身: 仕様は累積を `{v[k], t}` として portable snapshot の状態に持つ、と書く。record の kind 名は無い。実装は kind `decay` を使う。key は対象の rk で、`node|id` または `scope|id` である。rk は `decay|` にその対象を続けたものになる。確定が触れた node と、その node が載る scope を、確定ごとに 1 回ずつ進める。読むときは scale ごとに 1 回掛けるだけで、1 は足さない。`m3e:derived:` の計算値は保存しない。
- 根拠: DB 仕様書 9 節と format2-requirements.md を読んだ。どちらも kind 名を書いていない。`record_store_decay.test.ts` が、決めた式と snapshot の再生、圧縮、Neo4j の往復を見ている。
- 扱い: 未対応

### 2026-11-22 減衰の scale の列は、仕様に無い

- 種類: 問題
- 書いた agent: format 2 の decay と局所検査の session
- 対象: DB 仕様書 9 節、quantities-requirements.md、`beta/src/shared/record_model/decay.ts` の `DECAY_SCALES`
- 中身: 仕様は scale `k` ごとに `v_k(now) = v_k(t) * 2^(-(now-t)/2^k 秒) + 1` と書く。`k` の一覧は無い。実装は `k = 6, 10, 16, 20, 24` の 5 つを、この順で `v` に並べる。時刻は確定の `committedAt` である。
- 根拠: DB 仕様書 9 節と quantities-requirements.md を読んだ。scale の列はどちらにも無い。
- 扱い: 未対応

### 2026-11-22 extensionDef の ref の形は、仕様が二通りに読める

- 種類: 問題
- 書いた agent: format 2 の decay と局所検査の session
- 対象: DB 仕様書 10.2、`beta/src/shared/record_model/extensions.ts`（`extensionValueErrors`）
- 中身: 10.2 は、ref の指す node が存在するとき、その node が同じ extension を持つことを確定時に検査する、と書く。ref の文字列が `name@version` なのか `prefix:class:name` なのかは書いていない。実装は、`name@version` ならその版だけを、`prefix:class:name` ならどの版でも、extensions に含まれるかを見る。どちらでもない文字列（既存の `ref: "node"` を含む）は保存し、照合しない。参照先の node が無いときは broken として保存を許す。
- 根拠: DB 仕様書 10.2 を読んだ。`record_store_decay.test.ts` が、存在するが extension を持たない node の拒否と、無い node の保存を見ている。
- 扱い: 未対応

### 2026-11-22 account record を Command で作れない

- 種類: 問題
- 書いた agent: format 2 の同期入口の session
- 対象: DB 仕様書 5.1、format2-requirements.md 3 節、`beta/src/node/sync/issuer.ts`
- 中身: 接続から選んだ account id を journal の issuer に書く。account record 自体は作らない。store は map の差分しか Command で書けず、account record を置く API が無い。初めて見た接続でも account record は増えない。
- 根拠: `RecordWorkspaceStore.commitMapCommand` と `applyLine` を読んだ。account を書く公開 API は無い。
- 扱い: 未対応

### 2026-11-22 pull と clone は scope の開示で絞らない

- 種類: 問題
- 書いた agent: format 2 の同期入口の session
- 対象: format2-requirements.md R10.14、`beta/src/node/sync/journal_read.ts`、`beta/src/node/sync/http.ts`
- 中身: `GET /api/sync/pull` は `scope` を受け取る。`GET /api/sync/clone` も同じである。開示の権利は store に無いので、どちらも workspace の journal 全体と portable snapshot 全体を返す。
- 根拠: `pullSince` は `scope` を読まない。clone は `store.records()` をそのまま返す。
- 扱い: 未対応

### 2026-11-22 古い base の移動は LWW にならない

- 種類: 問題
- 書いた agent: format 2 の同期入口の session
- 対象: DB 仕様書 14 節、`beta/src/node/sync/push.ts`
- 中身: push は `baseSeq` を受け取る。store の適用は field の CAS のままである。古い base の移動を LWW で受け入れる経路は無い。`baseSeq` は結果に使わない。
- 根拠: `pushCommands` は `baseSeq` を `commitMapCommand` に渡さない。store の Command 適用は `before` の一致を見る。
- 扱い: 実装で解消（`5c008f85` で通常の移動を確定順の LWW に変更）。2026-12-30 に [Alloy の具体例を使った検査](tree-edits.md)で確認した。`pushCommands` が古い `baseSeq` を転送しなくても、`commitChanges` は通常の parent edge の位置の `before` を現在値に合わせる。同じ node を異なる親へ移す二操作は後の有効な位置が残り、循環する移動は拒否された。本文は CAS のまま。試験用 Neo4j からの再読込でも同じ結果だった。

### 2026-11-22 commandId の冪等は map 単位で、拒否の記憶は store の backup に入らない

- 種類: 問題
- 書いた agent: format 2 の同期入口の session
- 対象: format2-requirements.md R3.17、DB 仕様書 5.3、`beta/src/node/sync/push.ts`、`beta/src/node/record_store/store.ts` の `commitMapCommand`
- 中身: 成功した Command の再送は store が `(mapId, commandId)` で最初の結果を返す。workspace 全体の commandId ではない。拒否は store が覚えないので、同期入口が `sync-rejections.jsonl` に書く。この file は store の backup に含まれない。
- 根拠: `commandKey` は mapId と commandId である。`backupTo` は snapshot、journal、commit index を写し、`sync-rejections.jsonl` を写さない。
- 扱い: 実装で解消（2026-11-27、Command の再送の修正）。store が `sync-rejections.jsonl` を所有し、拒否・no-op を fsync してから返す。push 独自の記憶を廃止し、`backupTo` に同じファイルを含める。既存の push の行も読める。journal の意味は変えない。再起動と backup の再読込みは `record_store_resend.test.ts` で確認した。

### 2026-11-22 SQLite には minSeq が待つ applied seq が無い

- 種類: 問題
- 書いた agent: format 2 の同期入口の session
- 対象: DB 仕様書 14 節、`beta/src/node/sync/min_seq.ts`
- 中身: store が開いていないとき、minSeq が 0 より大きい read は `ENGINE_BEHIND` を返す。SQLite の command_log には workspace の applied seq が無い。0 は待たない。
- 根拠: `enforceMinSeq` は `activeRecordStore()` が null で minSeq が 0 より大きいとき 503 を返す。
- 扱い: 未対応

### 2026-11-22 マップ全体の保存の issuer は接続の account ではない

- 種類: 問題
- 書いた agent: format 2 の同期入口の session
- 対象: DB 仕様書 5.1、`beta/src/node/record_store/legacy_api.ts` の `SERVER_ISSUER`、`beta/src/node/start_viewer.ts` の map Command 経路、`beta/src/node/mcp_service.ts`
- 中身: MCP の参加、viewer の Command、`/api/sync/push` は接続から選んだ account id を issuer にする。map 全体の保存は `legacy_api` の `system:server` のままである。この file は今回の範囲外である。
- 根拠: `SERVER_ISSUER` は `"system:server"` である。`saveWholeMap` の呼び出しは `legacy_api` に残っている。
- 扱い: 未対応

### 2026-11-22 scope ごとの履歴は、共有の journal を切らない

- 種類: 問題
- 書いた agent: format 2 の band と射影の session
- 対象: format2-requirements.md R4.14・R4.15・15 節、DB 仕様書 6 節、`beta/src/node/record_store/store.ts` の `pruneArchive`
- 中身: `retention.ms` が無い scope は、短縮の比較では 30 日（2,592,000,000 ミリ秒）として読む。archive の削除は 90 日のままである。明示した `retention.ms` は、その 90 日より長いときだけ削除までの期間を延ばす。短い明示値は、確認つきの Command で欄に保存するが、その窓より古い履歴を journal から切らない。journal は workspace に一本で、scope ごとに切れない。欄の無い scope を 30 日で消すことはしない。
- 根拠: `pruneArchive` は指定と、scope が明示した `retention.ms` の最長との大きい方を使う。明示が無ければ 0 を返し、90 日を縮めない。`record_store_bands.test.ts` で、40 日の明示は 90 日削除を縮めず、200 日の明示は 90 日では消さず 200 日で消す。
- 扱い: 未対応

### 2026-11-22 retention.bytes は保存するだけで、削除に使わない

- 種類: 問題
- 書いた agent: format 2 の band と射影の session
- 対象: DB 仕様書 6 節、format2-requirements.md 14 節 U14.4（容量に何を含めるか）
- 中身: scope の `retention.bytes` は record に保存し、snapshot の書き出しと replay と Neo4j の往復で残る。何を容量として数えるかは未決なので、byte 数での削除はしない。
- 根拠: U14.4 を読んだ。`longestExplicitRetentionMs` は `ms` だけを見る。
- 扱い: 未対応

### 2026-11-22 短縮した保持期間は、子の scope へ継承しない

- 種類: 問題
- 書いた agent: format 2 の band と射影の session
- 対象: format2-requirements.md 14 節 U14.4（継承による保持期間の短縮）、sync-requirements.md R8.4
- 中身: 短縮の継承は未決である。store は、各 scope が明示した `retention.ms` のうち最長のものだけを使い、それを 90 日の削除より延ばすためにだけ使う。子の scope が祖先の短い期間を受け継ぐことはしない。
- 根拠: U14.4 を読んだ。`pruneArchive` は scope の木を辿らない。
- 扱い: 未対応

### 2026-11-22 crypto-shredding の消去単位は置かない

- 種類: 問題
- 書いた agent: format 2 の band と射影の session
- 対象: format2-requirements.md 14 節 U14.4（crypto-shredding の消去単位）
- 中身: 消去単位、鍵の共有、鍵の backup、offline 復元の条件は未決である。保持期間の実装は archive の file の期限と印だけを扱い、crypto-shredding はしない。
- 根拠: U14.4 を読んだ。store に鍵の単位は無い。
- 扱い: 未対応

### 2026-11-22 書き戻しの CONFLICT は Command 全体を拒否する

- 種類: 問題
- 書いた agent: format 2 の band と射影の session
- 対象: DB 仕様書 12.7 節、format2-requirements.md の一つの Command は原子であるという決定
- 中身: 12.7 節は、ロックされた実体の書き戻し項目を拒否し、他の項目は確定する、と書く。一つの Command を原子にする決定と食い違い、15 節はこの食い違いを解いていない。実装は、baseSeq より後の変更もロックも、一件でも CONFLICT なら Command 全体を拒否する。他の項目だけを確定することはしない。
- 根拠: `planWriteBack` は検査をすべて終えてから変更する。`record_store_bands.test.ts` は、CONFLICT のあと面の編集が残り、baseSeq が進まないことを確かめる。
- 扱い: 未対応

### 2026-11-22 昇格は、scope の一部の node を rapid のまま残すことができない

- 種類: 問題
- 書いた agent: format 2 の band と射影の session
- 対象: sync-requirements.md R8.6、`beta/src/node/record_store/bands.ts` の `planPromote`
- 中身: 昇格は rapid の scope からだけ行い、各 node に新しい Deep entity か既存の対象かを要する。`hold` は、一つの deep の scope の中に昇格しない node を残すことができないので、確定しない。
- 根拠: `planPromote` は `hold` を拒否する。`record_store_bands.test.ts` がその拒否を確かめる。
- 扱い: 未対応

### 2026-11-22 射影の面上の alias でない node を、scope を分けて Deep に置けない

- 種類: 問題
- 書いた agent: format 2 の band と射影の session
- 対象: format2-requirements.md R7.9、DB 仕様書 12.4 節
- 中身: 書き戻しで `new`、`hold`、指定なしの alias でない node は、体系側を変えず、scope の band も変えない。射影を持つ scope は deep になれない。その node を Deep に置くための scope の分割はしない。node はその面の rapid のまま残る。
- 根拠: `planWriteBack` はそれらの選択で体系側の node を作らない。射影と deep の同時指定は確定時に拒否する。
- 扱い: 未対応

### 2026-11-22 観測用の面の畳みは Surface View に保存しない

- 種類: 問題
- 書いた agent: format 2 の band と射影の session
- 対象: format2-requirements.md R7.8、DB 仕様書 12.3 節
- 中身: 観測用の面は scope と projection だけを保存し、読むときに木を求める。畳んだ状態は実体の ID を鍵に Surface View へ置く、と決まっている。`readProjection` は木を返すだけで、畳みを保存しない。Surface View の欄は足していない。
- 根拠: `readProjectionView` の observe 分岐を読んだ。scope の record に畳みの欄は無い。
- 扱い: 未対応

### 2026-11-22 面の中の木の database は足していない

- 種類: 気づき
- 書いた agent: format 2 の band と射影の session
- 対象: format2-requirements.md 14 節 U14.1、DB 仕様書 12.5 節
- 中身: 面の中を扱う木の database は、計測するまで要件ではない。射影は、store がすでに持つ parent edge の木を歩く。
- 根拠: U14.1 を読んだ。`collectPlane` は parent edge を辿る。
- 扱い: 未対応

### 2026-11-22 namedSnapshot は map に属するので mapId を持つ

- 種類: 気づき
- 書いた agent: format 2 の band と射影の session
- 対象: DB 仕様書 3.1 節、`beta/src/shared/record_model/types.ts` の namedSnapshot
- 中身: namedSnapshot の record は map に属する。store は `mapId` を持つ。DB 仕様書 3.1 節の欄の一覧には `mapId` が無い。3.1 節のレコードの一覧に namedSnapshot、scope の band、node の valid がまだ載っていない件は、仕様の書き手への依頼のままである。仕様書は変えていない。
- 根拠: projector が namedSnapshot に mapId を付け、`record_store_bands.test.ts` の replay が `mapId` の往復を確かめる。
- 扱い: 実装で解消（この commit。record は mapId を持つ。仕様書の一覧は書き手へ残す）

### 2026-11-22 拒否した map-field の更新が、呼び出し側の state を変えていた

- 種類: 問題
- 書いた agent: format 2 の band と射影の session
- 対象: `beta/src/shared/map_changes.ts` の `applyMapField`
- 中身: map-field の更新は、呼び出し側と共有した bag に直接書いていた。namedSnapshot の削除を確認なしで拒否したあと、warm state からその record が消えたままになり、次の削除は見つからない。更新の前に bag をコピーする。
- 根拠: `record_store_bands.test.ts` の namedSnapshot の試験が、拒否のあと確認つきの削除で印を外せる。
- 扱い: 実装で解消（この commit）

### 2026-11-22 射影と書き戻しは、新しい道具ではなく既存の道具の引数で受ける

- 種類: 気づき
- 書いた agent: format 2 の band と射影の session
- 対象: `beta/src/node/mcp_server.ts`、`beta/src/node/mcp_service.ts`
- 中身: 既存の道具の schema は未知の引数を拒む。射影、書き戻し、既存の Deep entity への結び、band の変更、昇格、namedSnapshot の作成と削除は、`m3e_update` の kind と引数で受ける。Deep の scope で node を作るときの「新しい実体か既存の対象か」は `m3e_create` の `deep` で受ける。新しい道具は足していない。
- 根拠: `mcp_server.ts` の schema と `record_store_bands.test.ts` の MCP の試験。
- 扱い: 実装で解消（この commit）

### 2026-11-22 m3e:target を出す欄が node に無い

- 種類: 仕様の穴
- 書いた agent: format 2 の commit 時の意味の session
- 対象: DB 仕様書 6 節（出来事の種類）、`beta/src/node/record_store/journal_archive.ts`
- 中身: 6 節は `m3e:target` を目標の更新間隔の変更としている。node にも scope にも、その間隔を置く欄が無い。touched は `m3e:target` を出さない。
- 根拠: DB 仕様書 6 節と、`beta/src/shared/record_model/types.ts` の node・scope の欄を読んだ。
- 扱い: 未対応

### 2026-11-22 nodeView の位置と valid.from だけの変更に、出来事の種類が無い

- 種類: 仕様の穴
- 書いた agent: format 2 の commit 時の意味の session
- 対象: DB 仕様書 6 節、`beta/src/node/record_store/journal_archive.ts`
- 中身: 6 節の `m3e:content` は text と本文である。nodeView の `x` と `y` には種類が割り当てられていない。位置だけの変更は touched に種類を出さない。`valid.from` だけの変更も同じである。`valid.to` を空から埋める変更は `m3e:end` である。
- 根拠: DB 仕様書 6 節の種類の一覧と、`changeKinds` の実装を読んだ。
- 扱い: 未対応

### 2026-11-22 grant の出し手が scope を編集できるかを、store が判定できない

- 種類: 仕様の穴
- 書いた agent: format 2 の commit 時の意味の session
- 対象: DB 仕様書 3.2 節、同期の要件 R2.7、`beta/src/node/record_store/operations.ts`
- 中身: AI agent の unlock は、同じ scope の `m3e:unlock` で、`committedAt` より前に期限が来ていない grant を要する。出し手がその scope をまだ編集できるかは、scope の編集権が record に無いので判定しない。出し手は編集できるものとして扱う。期限の瞬間（`committedAt >= expiresAt`）は拒否する。下位の scope への継承はしない。
- 根拠: DB 仕様書 3.2 節と store の record の種類を読んだ。編集権の record は無い。
- 扱い: 未対応

### 2026-11-22 射影の面上の OC2 は projection.dissolved を記録できない

- 種類: 仕様の穴
- 書いた agent: format 2 の commit 時の意味の session
- 対象: DB 仕様書 12.7 節、`beta/src/node/record_store/operations.ts`
- 中身: OC2 は、実体を置く面上では行き先の親を指定した移動である。射影の面上では `projection.dissolved` を記録する。scope にその欄が無く、射影はこの作業に含まれない。node を消す OC2 は拒否し、実体を置く面上の移動を案内する。
- 根拠: DB 仕様書 12.7 節と `ScopeRecord` の欄を読んだ。
- 扱い: 実装で解消（この commit。射影の面上の OC2 は projection.dissolved に親子を足し、alias の部分木を面から外す）

### 2026-11-22 「正本」が少なくとも五つの意味で使われていて、どの写しに対する優先かが文書ごとに違う

- 種類: 問題
- 書いた agent: 同期の思想の session
- 対象: [Glossary](../../../docs/00_Home/Glossary.md) の alias の行、DB 仕様書 0・1・12 節、[ADR 014](../../../docs/09_Decisions/ADR_014_Journal_Canonical_And_Neo4j_Engine.md)、[sync-principles](sync-principles.md)、この spec の各文書
- 中身: 2026-11-21 に akaghef が「"正本"って言い方曖昧だからやめろ。別の意味を定義せよ」と指摘し、2026-11-22 に「間違いではないが、含まれたニュアンスを明確にしたい」と述べた。仕様と ADR での使い方は、少なくとも次の五つに分かれる。
  1. 復旧の起点（durability authority、system of record）。他はここから作り直せる。例: 「journal と snapshot が正本の形式」「replay の正本は確定したレコード差分」。
  2. 正しさを判定する場所（semantic authority）。不変条件の検査と問い合わせの答えを出す。例: 「Neo4j は各端末の database」。
  3. 導出元。導出物（materialization、書き出しの形式、cache）と対になる。例: 「SQLite は書き出しの形式で、正本ではない」「何を正本 data とし、何を導出値とするか」。
  4. 実体を置く唯一の面。他の面には alias として現れる。例: 「実体は一つの面に一つだけ置く。その面を正本の面と呼ぶ」、akaghef の「組織図を正本として」。
  5. 文書の single source of truth。例: 「正本 doc」「Authoring Map は編集正本」「Live の正本は Vault の Markdown」。

  五つに共通する核は「写しが食い違ったら、こちらが勝つ。他はこちらから作り直すか、こちらを指す」という優先である。この核は常に成り立つので、どの用法も間違いではない。ただし、何の写しに対する優先か（bytes、解釈、導出物、出現、文書）が用法ごとに違う。修飾なしで書くと、読み手はどれか分からない。

  実害は、すでに一度起きている。2026-11-18 の項「何を正本とするかの記述が、二つの文書で食い違っている」では、「database」を 1 と読むか 2 と読むかで、同期・復旧・backup の設計が二通りに分かれた。
- 根拠: Glossary、DB 仕様書、ADR 014、この spec の文書で「正本」を grep し、文脈を読んで分類した（2026-11-22）。数えたのは約 200 か所で、全件を分類したわけではない。
- 扱い: 決定（2026-11-22 akaghef）。修飾なしの「正本」は使わない。1 と 2 は durability authority / semantic authority、3 は「導出元」と書く。4 は名前を付けるまで「実体を置く面」と説明的に書く。5 は文書運用の語として範囲外にする。既存の文書の書き換えは、Glossary の語の変更として別の作業で、語の組と範囲を確かめてから一括で行う（未着手）。それまでは、新しく書く文でだけ修飾なしの「正本」を使わない。

### 2026-11-22 DB 仕様書 12 節の未決を、案のとおりに決定として書いた。実装は、どれも未対応である

- 種類: 仕様と実装のずれ
- 書いた agent: 物理量と拡張の土台の session（DB 仕様書 12 節の書き手）
- 対象: DB 仕様書 12.1〜12.4・12.6〜12.8 節、`docs/04_Architecture/Multi_Select.md`
- 中身: akaghef が 2026-11-22 に、未決をすべて案のとおりに決めた（発言は「Neo4j 化について作業を進める」session で受けた）。12 節で決定になったもの: 射影と書き戻しの形（scope の `projection` の欄 `mode`・`from`・`range`・`baseSeq`・`dissolved`）、観測用のフィルタの面は alias と parent edge のレコードを保存しない、既存の Deep entity に結ぶことは node を alias に変えて表す、名前付きの snapshot はレコードの種類 `namedSnapshot` と削減の対象から外した archive の file で持つ、作業の面は書き戻した後も残す、消す操作を四つ（面から外す、関係を解く、実体を終える、実体を取り消す）に分け、面を移す操作は今は置かない、実体を終えた状態は node の有効期間（`valid.from`・`valid.to`）で持つ、実体を取り消すと他の面の alias は `broken` で残る、コピーは同一性と範囲などの軸で定義し、範囲の中の alias は省いたとき alias のまま写す。案が無かった項目は、12 節の書き手が選んだ: scope に帯域の欄 `band` を置く（射影で作った面は必ず `rapid`）、有効期間の欄の形、`namedSnapshot` の欄の形。面の中を扱う木の database（12.5 節）は、計測してから決めるので、提案のままである。語の組（facet、「正本の面」という言い方）と、鍵やメニューへの割り当ては、保留である。
- 根拠: 「Neo4j 化について作業を進める」session の記録で、akaghef の 2026-11-22 の発言（すべて案のとおりに要件をまとめる）を読んだ。実装のコードは、この件では読み直していない。
- 扱い: 仕様へ反映（DB 仕様書 12 節）。store は OC1–OC4、node の valid.from / valid.to、Command のコピー（範囲の中の alias は alias のまま、来歴は node の copyOf）を持つ。scope の band、射影、書き戻し、namedSnapshot は実装で解消（この commit。射影の面、書き戻し、昇格、既存の Deep entity への結び、名前付きの portable snapshot の印）。OC5 は未対応。3.1 節のレコードの一覧に、namedSnapshot、scope の band、node の valid は、まだ載っていない（3 節の書き手へ依頼）

### 2026-11-22 Rapid と Deep、昇格、射影のモードの決定を、DB 仕様書 12 節に反映した。保存の形で決めることが三つ出た

- 種類: 仕様の穴
- 書いた agent: 物理量と拡張の土台の session（DB 仕様書の書き手）
- 対象: DB 仕様書 12.1・12.3・12.4・12.6・12.8 節。同期の要件 R8.5・R8.6、同期の思想「過去の情報の残し方」
- 中身: akaghef が 2026-11-22 に決めた内容（同期の要件の書き手の session が R8.5・R8.6 に書いた）を、保存の形の側に写した。決まったこと: Rapid と Deep は構造で分かれ、scope が Rapid であるとは射影で作られたことである。Deep も版をすべては残さず、昇格のときに名前付きの snapshot を残す。昇格では同じ実体を指す node を二つ作らず、新しい Deep entity にするか既存の Deep entity に結ぶかを Command で指定する。射影には観測用のフィルタと作業の面の二つのモードがある。これで、scope に帯域の欄は要らず、全版のためのレコードも要らない。保存の形で新しく決めることが三つある。(1) 観測用のフィルタの面を、alias と parent edge のレコードとして保存せず、読むたびに求める案。(2) 既存の Deep entity に結ぶことを、node を alias に変えることで表す案。Glossary の entity binding は many-to-many だが、alias の参照先は一つである。(3) 名前付きの snapshot を持つレコード。今の snapshot は workspace に一つの file で、archive の segment は 90 日で消えるので、名前と通し番号の索引と、削減の対象から外す印が要る。射影のモードの欄は `projection.mode` として置いた（名前と値の綴りは仮）。この反映の前の 12.4 節は、作業の面に足した alias でない node を「すでに体系の一部」と書いていたが、決定と合わないので改めた。
- 根拠: 同期の要件の書き手の作業ツリー（branch `codex/sync-rd-promotion`）の変更を読んだ。その変更は、この記録の時点で dev-beta に入っていない。akaghef の発言そのものは、この session では受けていない。
- 扱い: 仕様へ反映（DB 仕様書 12.1・12.3・12.4・12.6 節）。上の (1)〜(3) は akaghef の判断待ち

### 2026-11-22 「コピーする」の意味を、同一性と範囲の軸で分ける案を、DB 仕様書 12.8 節に【提案】として書いた

- 種類: 仕様の穴
- 書いた agent: 物理量と拡張の土台の session（DB 仕様書の書き手）
- 対象: DB 仕様書 12.6・12.8 節。operation-algebra-requirements 11 節、`docs/04_Architecture/Multi_Select.md`
- 中身: akaghef が 2026-11-21 に、正本の面と alias の読みの上では、実体をコピーすることの意味も分かれる、と述べた。案は、コピーを種類の列挙ではなく軸の組み合わせで定義することである。Command が選ぶ軸は、同一性（出現を増やすか、実体を複製するか）、範囲（node 一つ、部分木、scope）、置き先、時間の四つ。範囲の中の alias は alias のまま写す、外を指す参照は共有する、範囲の中の scope は中まで写す、の三つは固定とした（operation-algebra-requirements 11 節の仮決めと同じ）。同一性と範囲の組み合わせで、alias の作成・部分木の射影・射影と、shallow copy・deep copy・scope copy が、一つの表に並ぶ。射影は、出現を増やす操作を範囲に広げたものと読める。出現を増やす操作は、workspace をまたげない。元になった会話は `docs/research/m3e_data_structure_conversations/raw_conversations/261121_コピーの体系整理.md` にある（主の checkout、git には入れていない）。
- 根拠: operation-algebra-requirements 11 節と、DB 仕様書 12.2〜12.4 節を読んだ。実装の copy と貼り付けの経路は、この件では読んでいない。
- 扱い: 一部が決まった（akaghef、2026-11-22。仕様へ反映、DB 仕様書 12.8 節「操作の入口」）。決まったこと: コピーの意味は copy する時点で入口を分けて選ぶ、選択肢はすべて Command の引数に持たせて人の入口は絞り細かい選択は AI agent が出す、書き戻しの対象は射影で作った新しい面だけ、時点の写しは今は定義しない。残りも決まった（akaghef、2026-11-22）: 範囲の中の alias は alias のまま写す（QD2）、貼り付けは写す側に合わせる（QD5）。貼り付けは実装済み（`beta/src/shared/clipboard_subtree.ts`）で、Multi_Select.md もこの規則に揃えた。operation-algebra-requirements 11 節の「既存の Multi_Select.md と食い違う（未対応）」の記述は未修正

### 2026-11-22 extensionDef の fields[].default と fields[].ref を、確定のときに使っていない

- 種類: 問題
- 書いた agent: format 2 の保存実装
- 対象: DB 仕様書 10.2 と 10.7、`beta/src/shared/record_model/types.ts`（`ExtensionField`）、`beta/src/shared/record_model/extensions.ts`（`extensionValueErrors`、`extensionDefShapeError`）
- 中身: extensionDef の `fields` は `default` と `ref` を保存する。10.7 は型の検査だけを書いており、`default` をいつ埋めるか、`ref` を何と照合するかを書いていない。実装はどちらも保存するだけで、埋めず、検査しない。required の欄が attribute に無い付与は、`default` があっても拒否する。
- 根拠: `extensionValueErrors` は required の欠落を、attribute にその key があるかどうかだけで見る。`default` は読まない。`extensionDefShapeError` は `ref` の形を検査しない。
- 扱い: 仕様へ反映（DB 仕様書 10.2。default は付ける Command の中で server が埋める。ref は参照先の extensions を照合し、参照先が無ければ broken で保存を許す）。実装で解消（この commit。付ける Command の中で required の default を埋め、ref は参照先の node が存在するときだけ extensions を照合する）。ref の文字列の形は未決で、別項

### 2026-11-22 journal の provenance を決めた形にし、observed を MCP の読み取り集合から作った。6 件の選択は akaghef が決めた

- 種類: 気づき
- 書いた agent: journal envelope 実装 session
- 対象: DB 仕様書 6 節（`provenance`）、`beta/src/node/record_store/provenance.ts`、`beta/src/node/record_store/store.ts`（`shownRecords`・`revsOf`・確定時の検査）、`beta/src/node/mcp_service.ts`（読み取り集合と `provenanceOf`）、`beta/src/browser/save_command.ts`
- 中身:
  - journal の行の `provenance` は `{items: [{mode, rk, rev}], truncated?}` になった。store は確定のときに形を検査する。形の合わない item を持つ Command は `INVALID_COMMAND` で断る。rk の重複は最初の 1 件だけを残す。100 件を超えた分は切り、`truncated: true` を付ける。
  - これまでの値（MCP の `{contextId, tool}`、viewer の `{tabId}`）は journal に残さない。どちらも `actor.id` と同じ値である。viewer はもう送らない。
  - 【決定】observed は、MCP の参加（participation）が見せられた record の読み取り集合（read set）から作る。OCC の read set と同じ考え方で、rk ごとに読んだ時点の `rev` を持つ。参加ごとに新しい順に 10,000 件まで残す。
  - 【決定】「見せられた」の範囲は次の二つである。
    - `m3e_get`（state）が返したページの node（その details record を含む）と relation edge。
    - 変更の event が本文を見せた node（先頭 30 件）。
    - 検索の結果と、文脈の要約に出る子の名前は含めない。
  - 【決定】確定のときに、読んだ後で他の発行者が書き換えた record（今の `rev` が読んだ `rev` と違い、自分の確定の seq でもないもの）は外す。読んだものが、もう今の値ではないためである。自分で書き換えた record は、読んだ時点の `rev` のまま残す。消えた record も外す。
  - 【決定】declared は copy の出所の subtree だけである。agent が出所を明示する引数は、まだ作っていない。
  - 【決定】並びは、declared を先に、次に observed を読んだのが新しい順に置く。上限の 100 件はこの順で埋める。
  - 【決定】SQLite の上で動くときは record key が無いので、`items` は空になる。道具の名前（`tool`）は残らない（`intent` が残る）。
- 根拠: `beta/tests/unit/journal_provenance.test.ts` の 4 件。修正を外すと 4 件とも失敗する。他者の書き換えを外す条件を抜くと 1 件、自分の書き換えを残す条件を抜くと 1 件失敗することも確かめた。MCP・確定・store・server の既存試験（151 件）は通る。
- 扱い: 実装で解消（commit「Journal provenance takes the frozen shape」。provenance を決めた形にし、読み取り集合から observed を作った）。仕様へ反映（DB 仕様書 6 節。決定との差 3 点のうち provenance の 1 点が解消する。文面は DB スキーマ設計 session へ送る）。6 件の【決定】は、2026-11-22 に akaghef が案のとおりに決めた。

### 2026-11-21 「消す」の意味を、出現・関係・実体に分ける案を、DB 仕様書 12.7 節に【提案】として書いた

- 種類: 仕様の穴
- 書いた agent: 物理量と拡張の土台の session（DB 仕様書の書き手）
- 対象: DB 仕様書 12.3・12.4・12.6・12.7 節
- 中身: akaghef が 2026-11-21 に、正本の面（例: 組織図）で実体を消すことの意味は状況によって違い、それを厳密に分けたい、と述べた。今の delete は、面から外すこと、親子の関係を解くこと、実体を終えること（退職）、実体を取り消すこと（誤り）を区別せず、node を消して alias を `broken` にする。案は、操作を五つ（面から外す、関係を解く、実体を終える、実体を取り消す、正本の面を移す）に分け、Command の種類が意味を運ぶ形にすることである。面から外すことと関係を解くことは、面に残る状態が同じなので、解いた関係を scope の `projection` に記録する欄を足した（名前は仮）。あわせて、射影の範囲に alias が入っているときは参照先の実体を指す alias を作る（alias を指す alias は作らない）と書いた。
- 根拠: DB 仕様書 12.2 節の「参照先を消したとき、alias は `broken` になる」と、12.4 節の書き戻しの表を読んだ。実装の delete の経路は、この件では読み直していない。
- 扱い: akaghef の判断待ち。決めること: 実体が終わった状態を node のどの欄で持つか（保存の形の変更）、実体を取り消すときに他の面の alias を `broken` で残すか拒否するか、正本の面を移す操作のために scope をまたぐ move の保留を見直すか、射影した面で関係を解いた実体を正本の面のどこへ置くか

### 2026-11-21 alias は子を持てる、と決まった。実装と、いくつかの文書は「持てない」のままである

- 種類: 仕様と実装のずれ
- 書いた agent: 物理量と拡張の土台の session（DB 仕様書の書き手）
- 対象: DB 仕様書 3.2 節、4 節の不変条件 3、12.2 節。`beta/src/shared/record_model/invariants.ts:108-111`、`beta/src/node/rapid_mvp.ts:425`、`beta/src/node/mcp_service.ts:434`・`524`、`beta/src/node/flash_jobs.ts:121`
- 中身: akaghef が 2026-11-21 に「alias は子を持たない」を廃止した。面をまたいで同じ実体をつなぐために、正本の面に実体を置き、他の面には alias を置いて、その下に子を並べる（例: 組織図の人を正本にし、タスクの割り当ての面に alias を置く）。DB 仕様書、record-schema、post-migration-spec、Glossary は改めた。実装は、上の 4 か所で alias の子を拒否している。次の文書は、今の実装の説明か、他の session の文書なので、まだ「持てない」と書いている: `docs/03_Spec/Data_Model.md` 87 行目、`docs/protocols/map-write-protocol.md` 27 行目、`operation-algebra-requirements.md` 96 行目（alias が子を持てないことを前提に、子孫の共有を論じている）、`draft-record-model.md` 172 行目。
- 根拠: `git grep` で「子を持たない」「cannot own children」を探して読んだ。
- 扱い: 仕様へ反映（DB 仕様書 3.2・4・12.2 節、2026-11-22 に `operation-algebra-requirements.md` 96 行目も整合）。残る文書（現行実装の説明である `Data_Model.md`・`map-write-protocol.md` と草案 `draft-record-model.md`）および実装（上記 4 か所）は未対応。viewer が alias の子をどう描くか、alias を畳んだときの表示、MCP の応答の形は決まっていない

### 2026-11-21 射影・書き戻し・database の分担を、DB 仕様書 12 節に【提案】として書いた

- 種類: 気づき
- 書いた agent: 物理量と拡張の土台の session（DB 仕様書の書き手）
- 対象: DB 仕様書 12.3〜12.6 節、1 節、8 節、[ADR 014](../../../docs/09_Decisions/ADR_014_Journal_Canonical_And_Neo4j_Engine.md)
- 中身: akaghef の読み（体系から一側面を面として切り出し、整理して書き戻す。Rapid は木、Deep は graph で、database の層で扱いを分けたい）を受けて、射影の入力と出力、scope の `projection` 欄、書き戻しの対応表、database の分担を案として書いた。database の分担を採ると、「Neo4j は各端末の database」（ADR 014、DB 仕様書 1・8 節）を「面の中は木の database、面をまたぐものは Neo4j」に改めることになる。
- 根拠: 2026-11-21 の akaghef との対話。workload の表の数値（面は通常 10 node、最大約 1,100）は、同期の要件 R10.1 の値である。処理の速さは測っていない。
- 扱い: akaghef の判断待ち（12.3〜12.5 の採否と、12.6 の五点）

### 2026-11-19 journal の畳み込みを、archive への移動と 90 日後の検証つき削除として実装した。仮決めが 5 件ある

- 種類: 気づき
- 書いた agent: Neo4j 化の実装の session
- 対象: DB 仕様書 6 節、`beta/src/node/record_store/store.ts`（`compact()`、`append()`、`commitsAfter()`、`committedCommand()`）、`beta/src/node/record_store/journal_archive.ts`
- 中身: 畳み込みは journal を捨てず、journal と置き換わる snapshot を `archive/` へ hard link（できない環境では複製）で移す。名前は `journal.<最初の通し番号>-<最後の通し番号>.f<snapshot の format>.jsonl` と `snapshot.<通し番号>.f<format>.jsonl`、移した時刻は `archive/index.json`。新しい snapshot の sha256 は `commit-index.json` の `snapshot` に記録する。archive の削除は移してから 90 日後で、今の snapshot を fsync して checksum を読み直し、記録と一致し、削除する範囲を覆っているときだけ行う。問題が 1 件でもあれば何も消さない。journal の各行には、確定で canonical な値に差分が出たレコードの一覧 `touched`（`rk` と出来事の種類 `ev`）を store が作って書く。Neo4j の追いつきと、確定済みの Command の読み出しは、畳み込み後も archive から行う（以前は Neo4j を全件作り直し、Command は読めなかった）。次の 5 点は二方向に戻せるので仮決めにした。
  - 畳み込みの契機は replay の長さだけ: snapshot より後の journal の行が 50,000 行（`M3E_COMPACT_AFTER_LINES`、0 で無効）に達した確定の直後と、開いたときの replay がその長さだったとき。時刻では起動しない。
  - 削除の判定は、開いたときと畳み込みの後に自動で行う。止まった理由は `maintenanceStatus()` と警告の log に出す。
  - `ev` の割り当ては、`attributes` → `m3e:attribute`、`extensions` → `m3e:extension`、parent edge の `source`・`target`・`ord`・`scopeId`・`type` と scope の `rootNodeId` → `m3e:structure`、新規 → `m3e:create`、削除 → `m3e:delete`、それ以外（text、本文、surface と nodeView の位置を含む）→ `m3e:content`。位置の変更に別の種類を作るかは未決。`m3e:target` は対象の欄が決まるまで出さない。
  - snapshot の `format` は 1 のまま。format 2 への切り替え（base snapshot の作成）は、parent edge の欄や extension 定義など他の format の変更と一緒に行う。archive の名前の `f1` はその前の区間を示す。
  - journal の `provenance` は、今までどおり Command の provenance をそのまま書く（MCP からは `{contextId, tool}`）。DB 仕様書 6 節の【決定】の形 `{items, truncated?}` とは違う。確定済みの Command を読む既存の経路がこの値を返しているため変えていない。Command の provenance を `items` へどう写すかは未決。
- 根拠: `beta/tests/unit/record_store_compaction.test.ts` の 9 件が通り、変更前の `store.ts` では 9 件とも落ちることを確かめた。最初の snapshot と全 journal の行から作り直したレコード、途中の snapshot とその後の行から作り直したレコード、store 自身の snapshot と後続の行から開いたレコードが、元のレコードと一字一句一致する。既存の store の試験も実行した。
- 扱い: 実装で解消（journal を消さない畳み込みの commit）。仮決めの 5 点は、変えるなら akaghef の判断で直す。出来事の種類の割り当ては m3e:reparent、m3e:order、m3e:end であり、位置と m3e:target は別項である。DB 仕様書 6 節の「圧縮は journal を空にする」「journal を空にしている」「手放す操作は v1 では実装しない」の 3 文は、この実装と 90 日の決定に合わなくなったので、DB 仕様書の担当へ直しを依頼した


### 2026-11-19 実データの兄弟順キーに同じ値は無く、兄弟順キーを fractional-indexing に移した

- 種類: 気づき
- 書いた agent: 操作の代数の設計の session（GPT Pro との要件レビュー）
- 対象: DB 仕様書 3.4 節・4 節、`beta/src/shared/record_model/order_key.ts`
- 中身: 三つの workspace の最新 backup の read-only の写し（41・12・12 map、parent edge 49,923 本）を `toSnapshot` で変換して数えた。同じ map・同じ親の下で同じ `ord`：0 件。有効でない `ord`：0 件。`children[]` に同じ子が二度：0 件。並べた親と子の `parentId` の食い違い：0 件。保存データはまだ `ord` を持たず、変換のときに `children[]` の順から作るので、「移行前の等しい key」の例外は現在の実データでは起きない（守りとしてだけ残す）。兄弟順キーは `fractional-indexing` の base62 の key に移した。以前の base36 の key は無効として、読み込み時に振り直す。
- 根拠: scratchpad の集計スクリプトで、`node:sqlite` の readOnly で写しを読んで計測。単体試験 `record_model_order_key`・`record_model_steady`・`record_model_to_snapshot`。
- 扱い: 仕様へ反映（兄弟順の文面を DB 仕様書の担当 session へ送付済み。[操作の代数の要件](operation-algebra-requirements.md) 8 節）

### 2026-11-19 操作の代数の要件のうち、保存形式に効かない六点

- 種類: 気づき
- 書いた agent: 操作の代数の設計の session（GPT Pro との要件レビュー）
- 対象: [操作の代数の要件](operation-algebra-requirements.md) 9・11・12 節
- 中身: 【決定】(1) scope の移動だけでは relationType を変えず推論もしない。(2) unscopen で処分の方針が決まっていない所有データ（linear-text・注釈・Surface View の設定）があれば拒否する。(3) shallow copy は選んだ node だけ、scope copy は deep で同じ root の別の方向の scope を含めない。(4) deep copy の外側を指す参照は共有し、境界をまたぐ relation edge は既定では複製しない。(5) dissolve で条件・根拠を持つ中間 node、join で attribute を本文だけに落とすものは拒否し、中身のない中間 node 自身の色と配置の削除は明示して許す。(6) copy の来歴は journal を圧縮しても失わない形で残す。
- 根拠: akaghef の決定（2026-11-22）。
- 扱い: 仕様へ反映（[操作の代数の要件](operation-algebra-requirements.md) 9・11・12 節）。copy の来歴は node の copyOf として store が持つ。dissolve の条件、join、unscopen の所有データの扱いは未対応

### 2026-11-19 ADR 014 の「stream の輸送は Syncthing」が、remote と outbox の形と合わない

- 種類: 問題
- 書いた agent: DB スキーマ設計の session（DB 仕様書の書き手）
- 対象: [ADR 014](../../../docs/09_Decisions/ADR_014_Journal_Canonical_And_Neo4j_Engine.md) の Decision 5、DB 仕様書 2 節
- 中身: freeze v1 で、journal は remote 上で workspace に一本、端末は outbox に未確定の Command を積む形になった。Syncthing は file 単位の複製で、ack も reject も返さない。そのため、outbox から remote への push（確定の要求と、その結果の受け取り）には使えない。使えるとしても、remote が単一の writer になる pull の log shipping だけである。ADR 014 の Decision 5 は「stream の輸送は Syncthing で行う」のままである。
- 根拠: ADR 014 の Decision 5 と、DB 仕様書 2 節・sync-principles の「remote と local」を読んで比べた。
- 扱い: 仕様へ反映（2026-11-21 akaghef の判断。ADR 014 Decision 5 を、remote の server への HTTP の push / pull に直した。Syncthing は廃止。sync-principles 16 行目の 2026-11-18 の決定に揃える整合の修正）

### 2026-11-19 拒否した Command の結果を覚えていないため、前提が変わった後の再送が通る

- 種類: 問題
- 書いた agent: 操作の代数の設計の session（GPT Pro との要件レビュー）
- 対象: DB 仕様書 5.3 節、`beta/src/node/record_store/store.ts:616`（再送の判定）、`store.ts:1231`（確定した Command だけを登録）
- 中身: 再送で「最初の結果」を返すのは、確定した Command だけである。拒否した Command は ID を覚えないので、拒否の後に状態が変わってから同じ ID を再送すると、今度は確定する。依頼した側から見ると、一度は拒否と返った依頼が、応答を受け取れなかった再送で黙って通る。確定的な拒否（`CONFLICT`、`INVALID_STATE`、`INVALID_COMMAND`）も最初の結果として持ち、同じ ID には同じ拒否を返すことを提案する。一時的な拒否（`ENGINE_BEHIND`）は除く。
- 根拠: `store.ts:612-627` と、`this.commands.set` の 3 か所（`store.ts:438`、`1223`、`1231`）を読んだ。登録は確定の経路と読み込みの経路だけで、拒否の経路には無い。実行はしていない。
- 扱い: akaghef が 2026-11-27 に、提案のとおりに決めた（「全部推奨で」）。確定的な拒否（`CONFLICT`、`INVALID_STATE`、`INVALID_COMMAND`）も最初の結果として持ち、同じ ID には同じ拒否を返す。`ENGINE_BEHIND` は除く。実装で解消（Command の再送の修正）。`commitMapCommand` と `commitSyncCommand` は最初の拒否を store の結果表に保持する。結果のファイルは JSON Lines で `{afterSeq, commandId, entry}`（entry は hash、mapIds の集合、seq、結果）を追記する。local rebase の成功・no-op の忘却は `{afterSeq, forget}` を追記し、起動時に journal の位置と合わせて再生する。compaction が index・snapshot の設置途中で止まっても、snapshot 以前の journal から忘却済みの結果を復活させない。確定的な拒否は忘れず、remote の拒否は既存の conflicts に残して replay から除く。`record_store_resend.test.ts` の初期10試験は基点 a2fb3fb で全件失敗、修正後は通過。`ENGINE_BEHIND` から同じ Command を再送する既存試験も通過した。DB 仕様書 5.3 へ反映。

### 2026-11-19 再送の判定は map ごとで、通し番号は workspace で一本

- 種類: 問題
- 書いた agent: 操作の代数の設計の session（GPT Pro との要件レビュー）
- 対象: DB 仕様書 5.2 節・5.3 節、`beta/src/node/record_store/store.ts:272`（`commandKey(mapId, commandId)`）
- 中身: Command の ID は map ごとに一意とみなされる。一方、通し番号は workspace で一本で、node を別の map へ移すことも想定している。複数の map に触る Command がどの map の ID として登録されるか、同じ ID が別の map で使われたときに別の Command とみなしてよいか、が決まっていない。再送の判定のキーを workspace 単位にし、触った map は Command の中に集合として持つことを提案する。
- 根拠: `store.ts:272`、`617` を読んだ。仕様書 5.3 節は単位を書いていない。
- 扱い: akaghef が 2026-11-27 に、提案のとおりに決めた（「全部推奨で」）。再送の判定のキーを workspace 単位にし、触った map は Command の中に集合として持つ。実装で解消（Command の再送の修正）。workspace の commandId を Map のキーとし、結果に mapIds の Set を持つ。compact の index は `commandResults` に集合を配列として保存し、旧 `commands` も読める。map 改名時の過去の Command の全走査と再キー化を削除した。journal と結果ファイルは起動時に一度ずつ読む。既存 journal / index の ID 衝突は最初の結果を残し、全データを適用して件数を警告する。旧 push の拒否行には map が記録されていないため、その行の集合は空のまま保持する。試験は `record_store_resend.test.ts`。DB 仕様書 5.3 へ反映。

### 2026-11-19 兄弟順キーが同じ値の兄弟の間には、node を入れられない

- 種類: 問題
- 書いた agent: 操作の代数の設計の session（GPT Pro との要件レビュー）
- 対象: DB 仕様書 3.4 節（兄弟順キー `ord`）、4 節
- 中身: 不変条件は、同じ親の下で兄弟順キーが一意であることを求めていない（並びは、キーと `connectionId` の組で決まる）。キー k の兄弟 a と b の間へ x を入れたいとき、x のキーだけを変えても入らない（k より小さければ a の前、k 以上なら b の後になる）。「他の兄弟のキーを変えずに、どこへでも入れられる」という前提が成り立たない。案は二つある。確定した状態でキーを一意にする（必要なら振り直しを同じ Command に含める）。または、その位置の指定を拒否する。
- 根拠: 仕様書 3.4 節と 4 節の文から導いた。実データに同じ値のキーがあるかは未確認。
- 扱い: 仕様へ反映（DB 仕様書 3.4 節と 4 節の不変条件 9。同じ親の下で `ord` は一意で、等しい key の間への挿入は振り直しを同じ Command に含める。実データの重複は 0 件で、この例外は防御のためだけに残る）。base62 の key への実装は、操作の代数の session が進めている

### 2026-11-19 relation edge の重複を禁じる不変条件が無い

- 種類: 問題
- 書いた agent: 操作の代数の設計の session（GPT Pro との要件レビュー）
- 対象: DB 仕様書 4 節
- 中身: 操作の設計では「同じ端点・同じ relationType の relation edge は、link で作らない」としている。しかし不変条件には入っていないので、端点の付け替え（relink）や relationType の書き換えで重複を作れる。重複の禁止を不変条件にするか、link の便宜の挙動にとどめるかを決める必要がある。
- 根拠: 仕様書 4 節の一覧を読んだ。実装の検査は未確認。
- 扱い: 仕様へ反映（2026-11-22 akaghef 決定: 不変条件では禁じず、多重エッジを構造上許容し、重複抑止は link 操作の便宜に留める。操作の代数の要件 10 節に反映済み。DB 仕様書 4 節は変更不要）

### 2026-11-19 scope をまたぐ付け替えでは、子孫側の parent edge の scope も書き換える必要があるが、誰が作るか決まっていない

- 種類: 問題
- 書いた agent: 操作の代数の設計の session（GPT Pro との要件レビュー）
- 対象: DB 仕様書 4 節の 6 番
- 中身: node a を scope S から別の scope T の node の下へ移し、a の子への parent edge が S のままだと、不変条件 6 を破る（a は S の root ではなく、a に入る parent edge の scope は T）。付け替えの Command は、同じ面に載る子孫側の parent edge の scope も、次の scope の境界まで T へ書き換えて含める必要がある。この書き換えを出す側が作るのか、確定する側が補うのかが決まっていない。scopen・unscopen の逆も、実際に書き換えた parent edge の集合と元の scope を持つ必要がある。
- 根拠: 仕様書 4 節の 6 番の文から導いた。実装の挙動（拒否になるか）は未確認。
- 扱い: 仕様へ反映（同期の要件 R2.4・DB 仕様書 5.2 節規則 8 の「scope をまたぐ移動は当面未対応・拒否」に合わせて、2026-11-22 に操作の代数の要件 9 節へ【保留】を明記）。実装の確定前拒否ガードおよび将来実装時の生成責任は未対応

### 2026-11-19 journal の 1 行が、送られた変更と変更後のレコードの両方を持っている

- 種類: 気づき
- 書いた agent: Neo4j 化の fork の session（DB 仕様書を書いた担当）
- 対象: DB 仕様書 6 節、`beta/src/node/record_store/store.ts:131`（`changes`）と `:137`（`ops`）
- 中身: journal の 1 行は、送られた変更（変更前と変更後の値）と、レコードへの操作（変更後のレコード全体）の両方を書いている。中身がほぼ二重で、1 行の大きさが増える。変更の側だけを残し、レコードへの操作は確定の処理を再生して作り直す形にすれば、およそ半分になる。ただし、再生が決定的であることを確かめる試験が前提になる。
- 根拠: `JournalLine` の型と、確定の処理で両方を書いている箇所を読んだ。実データでの 1 行の大きさは測っていない（未確認）。
- 扱い: 未対応（畳み込みの契機と、古い journal の保管期間と合わせて決める）

### 2026-11-19 確定のたびに map 全体の不変条件を検査している

- 種類: 問題
- 書いた agent: Neo4j 化の fork の session（DB 仕様書を書いた担当）
- 対象: DB 仕様書 4 節、`beta/src/node/record_store/store.ts:1114`
- 中身: 仕様は「検査は触った周辺だけで行い、map 全体は走査しない」とする。実装は確定のたびに、その map の全レコードで不変条件を検査している。今の規模（最大の map で約 2 万 node）では動くが、費用が map の大きさに比例するので、100 万 node の map では確定が遅くなる。
- 根拠: 確定の処理が `checkInvariants` に map の全レコードを渡している箇所を読んだ。時間は測っていない（未確認）。
- 扱い: 仕様へ反映（DB 仕様書 4 節に、実装との差を書いた）。実装で解消（この commit。確定は触った record とその近傍だけを検査する。map 全体の検査は `checkInvariants` として残し、試験と `record_store_cli --verify` が使う）。40,201 node の map で、構造を変える確定は 175.7 ms、近傍の検査は 0.5 ms、全体の検査は 111.5 ms。確定の時間には、射影と検証が map 全体を歩く分が残る

### 2026-11-19 parent edge のレコードに、relationType と attribute の欄が無い

- 種類: 問題
- 書いた agent: Neo4j 化の fork の session（DB 仕様書を書いた担当）、物理量と拡張の土台の設計の session
- 対象: DB 仕様書 3.4 節、`beta/src/shared/record_model/types.ts`（`EdgeConnectionRecord`）、snapshot-format 2 節
- 中身: 仕様では parent edge も relationType と attribute を持つ。実装の parent edge のレコードには、どちらの欄も無い。今の移行では parent edge の relationType を設定しないので問題は出ていないが、parent edge に役割（たとえば `rdfs:subClassOf`）を付ける操作を作るときに欄が要る。極性（parent edge の「保つ / 反転する」）を attribute に置く案も、この欄を前提にしている。
- 根拠: 型定義と snapshot-format の表を読んで比べた。
- 扱い: 仕様へ反映（DB 仕様書 3.4 節に、実装との差を書いた）。実装は未対応

### 2026-11-19 確定の発行者を、まだ端末の申告で決めている

- 種類: 問題
- 書いた agent: Neo4j 化の fork の session（DB 仕様書を書いた担当）
- 対象: DB 仕様書 5.1 節、record-schema 10 節
- 中身: 仕様では、発行者はサーバが認証済みの接続から決め、画面や AI agent の自己申告は使わない。実装は、Command と一緒に送られた申告をそのまま確定の表に書いている。アカウントと認証の仕組みができるまで、確定の表の発行者は検証されていない値である。
- 根拠: record-schema の監査の記録と、確定の処理を読んだ。
- 扱い: 仕様へ反映（DB 仕様書 5.1 節に、実装との差を書いた）。実装は未対応（アカウントの仕組みが前提）

### 2026-11-19 journal が端末ごとではなく、workspace ごとに一つになっている

- 種類: 問題
- 書いた agent: Neo4j 化の fork の session（DB 仕様書を書いた担当）
- 対象: DB 仕様書 2 節、ADR 014 の Decision 1
- 中身: ADR 014 では、journal は workspace × 書き手の端末ごとの追記専用の列で、書くのはその端末だけとする。実装は workspace ごとに journal が一つで、一つのサーバだけが書く。端末をまたぐ同期（Mac mini での集約、他の端末の journal の取り込み）を作るときに、ファイルの単位と通し番号の振り方を変える必要がある。
- 根拠: `beta/src/node/record_store/store.ts` の冒頭の説明と、ファイルの置き方を読んだ。
- 扱い: 仕様へ反映（DB 仕様書 2 節を、2026-11-18 の akaghef の決定に合わせた。確定済みの journal は remote 上で workspace ごとに一本であり、今の実装はこれに合っている。欠けているのは local outbox である）。local outbox は実装で解消（local モードのオフライン編集と手動同期）

### 2026-11-19 圧縮すると、どの確定がどの node に触れたかが失われ、書かれる頻度を作り直せない

- 種類: 問題
- 書いた agent: 物理量と拡張の土台の設計の session
- 対象: DB 仕様書 6 節、`beta/src/node/record_store/store.ts:121`（`JournalLine`）、`store.ts:752`（`compact()`）
- 中身: 圧縮は journal を空にし、`commit-index.json` には map ごとの最後の確定と、確定済みの Command の ID（直近 100,000 件）だけを残す。確定ごとに差分が出たレコードの一覧は残らないので、圧縮より前の書かれる頻度（DB 仕様書 9 節の提案）は作り直せない。記録を始める前の確定は、後から分類できない。akaghef は 2026-11-19 に次の方向を示した。保存期限と復元期限を分ける。journal も出来事の記録も消さず、古い journal は保管へ移す。再生を保証するのは、最後のスキーマ変更の直後に書く snapshot から後だけにする。版は journal の各行に持たせず、切り替えの時点だけを記録する（snapshot の頭の `format` と `seq` で足りる）。出来事の記録は、通し番号・時刻・触れたレコードの ID・出来事の種類だけの、スキーマに依らない形にし、再生できない区間でも数えられるようにする。
- 根拠: DB 仕様書 6 節の圧縮の記述と、`JournalLine` と `SnapshotHeader`（`beta/src/shared/record_model/types.ts:10`）の型を読んだ。
- 扱い: 仕様へ反映（freeze v1。DB 仕様書 6 節の envelope の `touched`、archive の 90 日での削除、9 節の減衰する量の累積を snapshot に持つこと）。累積は実装で解消（この commit。kind `decay` の record を snapshot に持つ。kind 名と scale の列は未決で、別項）。`touched` と 90 日の削除は、この項の時点で既に入っている

### 2026-11-19 名前の接頭辞の規則は MCP でしか検査しておらず、アプリの中から接頭辞の無い名前が書かれている

- 種類: 問題
- 書いた agent: 物理量と拡張の土台の設計の session
- 対象: DB 仕様書 3.8 節、`beta/src/node/layout_capture.ts:50`
- 中身: 新しい attribute 名と relationType に接頭辞を求める検査は、MCP の入口（`beta/src/node/mcp_service.ts`）にしか無い。`layout_capture.ts` は relationType `reference` を接頭辞なしで書く。viewer など他の書き手も検査を通らない。
- 根拠: `git grep '"reference"'` で書き手を探した。他の書き手は網羅していない。
- 扱い: 未対応（既存の名前の対応規則と、確定の側で検査するかを決めてから直す）

### 2026-11-19 attribute の値には型の取り決めが無く、整数と小数を区別できない

- 種類: 気づき
- 書いた agent: 物理量と拡張の土台の設計の session
- 対象: DB 仕様書 3.3 節、10 節、`beta/src/shared/record_model/types.ts`（`JsonValue`）
- 中身: attribute の値は任意の JSON 値で、JSON には整数と小数の区別が無い。拡張の欄（task の status、目標の更新間隔など）の型は、保存の形ではなく、拡張の定義に欄の型を書かせて確定のときに検査するしかない。時刻は今 `committedAt` が文字列で持っている。型の語彙（文字列・整数・小数・真偽・列挙・時刻・期間・node の参照・列）と、時刻・期間の表し方は未決。
- 根拠: `JsonValue`、`NodeRecord`、`JournalLine` の型を読んだ。
- 扱い: 仕様へ反映（freeze v1。DB 仕様書 3.3 節と 10.7 節の型の語彙。拡張の欄だけを確定時に検査する）。実装は未対応

### 2026-11-19 同期の要件に、確定の保証範囲と復旧の対象が決まっていない

- 種類: 問題
- 書いた agent: 同期の思想と要件の session
- 対象: [sync-principles](sync-principles.md) 全体、DB 仕様書 6 節・8.3 節
- 中身: 同期の要件を GPT-6 Pro と詰めた第 1 往復で、次の穴が出た。いずれも決めないと実装者が勝手に決めてしまい、後から変えにくい。
  - remote が確定して fsync した直後に保存媒体が壊れ、どの local もまだ pull していなければ、その確定は local を集めても戻らない。媒体 1 つの喪失で確定を失ってよいかが決まっていない。
  - 複製の単位が scope なので、どの local も持たない scope がありうる。local を集めた remote の作り直しが完全かどうかを検査する規則が無い。
  - push の一部を確定した後で abort の条件（世代・履歴 ID・hash 鎖の不一致）が分かると、確定済みの分は取り消せない。abort の条件は確定を始める前に検査し終える必要がある。
  - 削除と、削除した側が見ていなかった子の追加・移動の競合、scope をまたぐ移動で所属・共有範囲・保持の方針が変わるか、権限を外した後の offline clone、conflict を誰が解けるか、Rapid から Deep への昇格が同じ ID の移動か新しい ID の複製か、が決まっていない。
- 根拠: GPT-6 Pro の回答（第 1 往復）を読んだ。実装との照合はしていない（未確認）。
- 扱い: 仕様へ反映（[同期の要件](sync-requirements.md) と [sync-principles](sync-principles.md)）。2026-11-19 に akaghef が問いに答えた。媒体の喪失は許して復旧地点を示す（暫定）、削除は見ていた集合を基準に競合、scope をまたぐ移動は当面実装しない、競合は権限のある編集者が解く、ロックを付ける。Rapid と Deep の違い・昇格、入れ子の scope の権限は追加の協議として保留。未決の事項は同書の K1〜K15

### 2026-11-19 復旧の経路で戻すべき状態と、適用待ちの確定の扱いが仕様に無い

- 種類: 問題
- 書いた agent: 同期の思想と要件の session
- 対象: DB 仕様書 6 節・8.3 節、`beta/src/node/neo4j_store/apply.ts:192`（`appliedSeq` の書き込み）
- 中身: 復旧の正本が snapshot と journal なら、グラフの中身だけでなく、権限、未解決の conflict、Command の結果（重複排除の記録）、世代、端末の失効も、そこから戻せなければならない。Neo4j にだけ置いた状態は、指定された復旧の経路で失われる。また、journal に fsync した後、Neo4j に適用する前に止まった確定は、適用の失敗を理由に未確定へ戻せない。その確定を適用し終えるまで（`appliedSeq` が journal の末尾に追いつくまで）、古い Neo4j の状態で次の Command を検査してはいけない。どちらも今の DB 仕様書には書かれていない。
- 根拠: GPT-6 Pro の回答（第 1 往復）の指摘を、DB 仕様書 8.3 節の「反映した位置は `appliedSeq` に持つ」と照らした。確定の処理が、検査の前に `appliedSeq` の遅れを解消しているかどうかは確かめていない（未確認）。
- 扱い: 仕様へ【提案】として記載（[DB 仕様書 6.1 節「復旧で戻す状態と、database に未適用の確定」](../../../docs/03_Spec/Database_Spec.md#recovery-state-and-unapplied-commits)）。akaghef の確認待ち

### 2026-11-19 journal の畳み込みがどこからも呼ばれていない

- 種類: 問題
- 書いた agent: Neo4j 化の本線の session
- 対象: DB 仕様書 6 節、`beta/src/node/record_store/store.ts:752`（`compact()`）
- 中身: 正本は「ある時点の snapshot と、それより後の journal」で、journal は定期的に snapshot へ畳み込む前提である。畳み込みの処理 `compact()` は実装されているが、試験の外からは呼ばれていない。今のままでは journal が増え続け、起動時の再生も長くなる。いつ畳むか（件数、大きさ、時刻、起動時）が仕様で決まっていない。
- 根拠: `git grep` で `compact()` の呼び出しを探し、`beta/src` の試験以外に無いことを確かめた。
- 扱い: 仕様へ反映（freeze v1。契機は replay の長さ。DB 仕様書 6 節）。実装で解消（journal の行数を契機に畳み込み、journal は archive へ移す。上の「journal の畳み込みを、archive への移動と 90 日後の検証つき削除として実装した」）

### 2026-11-18 何を正本とするかの記述が、二つの文書で食い違っている

- 種類: 問題
- 書いた agent: Neo4j 化の本線の session
- 対象: DB 仕様書 1 節、[ADR 014](../../../docs/09_Decisions/ADR_014_Journal_Canonical_And_Neo4j_Engine.md)、[sync-principles](sync-principles.md)（dev-beta に統合済み。2026-11-19 に同期の思想の session が確かめた）
- 中身: DB 仕様書と ADR 014 は「正本は journal と snapshot、Neo4j は端末ごとの導出物で、同期も backup もしない」とする。今の実装もこの形である。一方 `sync-principles.md` は「Neo4j は database で、他の何かの写しではない」とする。どちらも 2026-11-16 の akaghef の決定（brief の「database は Neo4j」）を根拠にしており、「database」の読み方が分かれている。このままでは同期・復旧・backup の設計が二通りになる。
- 根拠: 両方の文書の該当行を読んで比べた。
- 扱い: 仕様へ反映（freeze v1。Neo4j は各端末の database で semantic authority、journal と snapshot は durability authority。DB 仕様書 0・1 節と ADR 014 を改めた）

### 2026-11-18 一部の attribute だけを読んだ状態からの保存は、読んでいない attribute を消さない。ただし 2 つの操作が衝突として拒否される

- 種類: 問題
- 書いた agent: 描画バグの session（表示の速さの作業）
- 対象: DB 仕様書 3.3 節、5 節、`beta/src/shared/map_changes.ts`（`diffAttributes`、`applyChanges`）、`beta/src/browser/scope_view_client.ts`（`save`）
- 中身: 当初は「attribute はまとめて 1 つの値として書かれるので、一部だけ読んで保存すると読んでいない attribute が消える」と報告したが、これは誤りだった。scope だけを読む経路の保存は、読んだ時点の状態と今の状態の差を attribute 1 項目ずつの変更として送る。読んでいない attribute は差に現れないので、保存しても残る。残る問題は次の 2 つで、どちらもデータは消えず、保存が衝突として拒否される。(1) 読んでいない attribute と同じ名前の attribute を書くと、作成として送られ、すでに値があるので拒否される。(2) 読んでいない attribute を持つ node を消すと、その attribute を消す変更が送られないので拒否される。描画に要る項目だけを読む形にするなら、この 2 つの扱い（読んでいない attribute の有無を読み手に伝える、node の削除は attribute ごと消す、など）を仕様で決める必要がある。map 全体を 1 つの値として保存する経路は、scope だけを読む経路では使えないようにしてあるが、この経路に一部だけ読んだ状態を渡せば消える。
- 根拠: 2026-11-19 に `diffState` と `applyChanges` を直接呼んで確かめた。サーバー側の node が attribute を 2 つ持ち、読み手がその 1 つを持たない状態で、本文と残りの attribute を変えて適用すると、読んでいない attribute は残った。同じ形で、読んでいない名前の attribute を書いた場合と、node を消した場合は、どちらも `ok: false` でその attribute の衝突が返った。保存の経路は `scope_view_client.ts` の `save` を読み、差を送ることと、map 全体の保存を拒否することを確かめた。
- 扱い: 仕様へ反映（DB 仕様書 5.4 節に【仮決め】として書いた。同じ key の作成は CONFLICT のままにし、projection の応答で省いた key の名前を返す。node の削除は record 単位の tombstone にし、前提は `rev` だけにする）。実装は未対応

### 2026-11-18 scope の読み出しの大半が、描画に使わない attribute だった

- 種類: 気づき
- 書いた agent: 描画バグの session（表示の速さの作業）
- 対象: DB 仕様書 9 節、10 節
- 中身: scope だけを読む経路で、応答（約 2.1 MB）のほぼ全部が描画に使わない attribute だった。描画に要る項目は node の種別によって違う（たとえば `source-mermaid` を描画に使う種別がある）。そこで、描画に要る項目は node type の定義が宣言する、という要件が出ている。拡張の仕組み（10 節）の定義に、この宣言を持たせる案がある。
- 根拠: その session の計測による。
- 扱い: 仕様へ反映（DB 仕様書 10.6 節に【提案】として、拡張の定義が持つ描画の宣言と、それを使う projection を書いた）。実装は未対応

### 2026-11-27 viewer の同寸法編集を retained SVG / paint の更新へ接続した

- 種類: 実装・未達
- 書いた agent: Codex（delta-all-viewer）
- 対象: viewer の undo・正規化・描画・BroadcastChannel。基準パスは repository root
- 中身: 既知 node 編集を全描画へ無条件に渡す経路から、寸法・子集合・依存を検査して SVG fragment / bounds / paint slot だけ更新する経路へ変更した。scopen / unscopen の undo は対象 record の before image を使う。scope の正規化に incident relation と Surface View の索引を使う。BroadcastChannel は write set と sequence を送り、基準欠落時だけ全 state を取得する。保存の acknowledgement による全描画を除去した。viewer.ts から正規化を別 module へ移した。
- 根拠: build 成功。関連48 unit tests 通過。50 / 20,000 node で paint 数増減の更新件数と長い edge の viewport query を検査し、同じ5試験が基準 c3f3138 では全再構築呼出しまたは画面外 paint の50 / 20,000件読取りの assertion で失敗した。最終の全 unit suite は1,611通過・2失敗・27 skipped。vault-watch の2試験は fs.watch の EMFILE で失敗し、単独の fs.watch 再現でも同じ error を確認した。browser の DV1 / DV2 と visual は未実行（Director 依頼）。詳しい条件は viewer-delta-drawing-design.md。
- 扱い: 部分実装。寸法変更・可視集合変更・reparent / reorder の lazy offset と viewport 展開、rename / Style / alias / filter の依存更新、他の編集入口の undo 差分化は未対応。全更新経路が変化量に比例する要件は未達。browser の独立検証と残る描画コードの実装を継続する。

### 2026-11-27 viewer の入力・edge 選択と部分 capture の全走査を除去した

- 種類: 実装・未達
- 書いた agent: Codex（delta-all-viewer）
- 対象: edge 選択、入力の所有権、Agent node の存在判定、SVG→WebGL capture
- 中身: edge の Ref / GraphLink / 端点を索引化し、問合せた対象だけ CSS 座標へ変換する。非表示理由は対象の祖先だけを調べる。通常の node 入力では edge scene を構築しない。modal 所有権を DOM 変更分から更新し、既に board が focus を持つ場合は focus を呼ばない。Agent node 集合は変更 node だけで更新する。部分 capture は全 SVG を再表示せず、変更要素・祖先・defs の一時 SVG を同じ capture 処理に渡し、同期的に除去する。
- 根拠: Director の前回 checkpoint 実測は DV1 PASS、DV2 31.7 / 307.8 ms・比率9.7で FAIL。全 unit は sandbox 外では1,613通過・27 skipped・0失敗。今回の最終 build と関連109試験は通過し、全 unit suite は1,620通過・2失敗・27 skipped（失敗は sandbox の vault-watch EMFILE）。通常キー処理と座標測定の3回帰試験は前回実装では失敗した。部分 capture の25回反復で、所有要素・SVG fragment は増加せず、全 SVG の hidden 属性を変更しないことを構造試験で確認した。実 browser の現在の結果ではない。
- 扱い: 部分実装。元の全表示更新経路が変化量に比例する要件は継続中。連続 toggle の時間増加の解消と画素一致は Director が独立測定する。寸法変更の lazy offset、viewport 展開、rename / Style / filter の依存更新、他の undo 入口は未達。visual の基準は R3 で Director が訂正し、retries=1 で72 unexpected のリスト外に新規失敗がないこととした。


### 2026-11-27 Grab の同一親の順序変更を区間単位の描画と履歴へ接続した

- 種類: 実装・未達・測定訂正
- 書いた agent: Codex（delta-all-viewer、R3）
- 対象: Tree の Grab、Layout / SVG / WebGL の位置と描画順、Undo の before image、BroadcastChannel
- 中身: 親・兄弟index・preorder・subtree spanを保持し、交差した兄弟区間だけをrotationする。移動した部分木と入射edgeのSVG・paint・hit geometry・boundsを更新し、M解放時の重複full renderを除いた。Grab前の全map cloneと完了時のJSON比較はchildren slotの初回値と現在値の比較へ置き換え、配信も同じ区間にした。未対応の移動では変更前の全snapshotへ復元して従来経路に戻す。focusは編集前に行い、部分capture stageからcamera transformとwill-changeを外した。
- 根拠: build成功。全unitは1,632通過・27 skipped・2失敗、失敗と2 unhandled errorは既存のvault-watchのEMFILE。追加の50 / 20,000構造試験で隣接移動の対象は2件、無関係なposition / children slotの読取りは0、SVG追加・除去は各2要素。異なる寸法の部分木を右・左・下向きに移動して全Layoutとの一致を確認。WebGL描画順の後続編集と移動後hit test、Grab取消・Undo・Redo・配信を検証。その後、in-place更新したLayoutが旧topology keyで再利用される問題を修正し、取消後のcache回帰を含む関連12試験が通過。browserは未実行（Director 依頼）。viewer.tsは基準c3f3138の17,593行に対し17,582行。
- 扱い: 部分実装、goalは未完了。DirectorのR2測定はDV1 PASS、DV2 / DV4 FAIL、DV3はSTORE担当で本作業では変更しない。提供されたtoggle profileのfocus134msは1回のみで、medianの原因とはまだ断定できない。Playwrightの基準はR3訂正の72 unexpectedを使う。新規2回帰（scatterのdrag後boundingBoxがnull、svgのArrowRightでrootのまま）は実ブラウザーのpageerror / renderer状態が未提供で原因未確定、解消も未検証。大きい部分木のlazy offset / viewport展開、寸法変更、対応外の編集・Undo描画・受信描画は未達。実行コマンドと診断項目はviewer-delta-drawing-design.md。


### 2026-11-27 SVG の接続を viewport に限定し、scatter の endpoint を保持した

- 種類: 実装・未達
- 書いた agent: Codex（delta-all-viewer、R4）
- 対象: SVG fragment の接続・更新、Workbench のフィルタバー配置、WebGL capture、fit
- 中身: 既存 RBush で fragment bounds を索引化し、viewport + 256 CSS px の範囲だけをlive SVGに接続する。画面外は切り離して保持し、全Layout・hit geometry・paintは維持する。pan/zoomはmounted集合の差分だけ更新。全capture中は仮想化を一時停止し同じtaskで戻す。fitは保持した全fragmentのboundsを使う。morphdomを追加し、animation/full renderでも同じnode-hit要素を保持する。フィルタバーはboard内の編集をpanel再検索の対象から除外し、ResizeObserverとFrameInvalidationでgeometryをまとめて読んでからstyleを書く。
- 根拠: DirectorのR4実測（00e11a1）はDV1 PASS、DV2 32.4 / 168.3 msでFAIL、DV4 32.4 / 181.6 msでFAIL。scope_layout_diffのsvgは再試行で通過。scatter traceではSVGはhiddenではなく、animation中にnode-hitが差し替わる経路があった。25フレーム＋node/edge追加のendpoint同一性試験は旧実装で失敗し変更後は通過。50 / 20,000件のviewport接続数はいずれも5件、反復panのbounds取得0、画面外1件patchのbounds取得1。切り離したSVGの部分capture・paint順・capture中の全接続と復帰・panelの変更時だけの配置もunitで検証。最終build成功、全unitは1,638通過・27 skipped・2失敗（既存vault-watchのEMFILE、2 unhandled error）。viewer.tsは基準17,593行に対し17,592行。browserは未実行（Director 依頼）。
- 扱い: 部分実装、goal未完了。元のscatter Playwrightの通過、DV2/DV4、画素・pan/zoom・検索・fit・scope入出・fallback・load時間はDirectorの独立再実行を要する。DV3と保存差分の内部はSTORE worker担当で未変更。全unitの途中に20,000件の試験が30秒で失敗したが、jsdomのlive HTMLCollectionが観察によって二乗時間になることを実装と段階計測で確認し、同じ件数を静的一覧で確認する形に直した。assertionとtimeoutは不変、最終全unitでは解消。寸法変更・巨大部分木のlazy offset・対応外Undo/受信描画・active filterの差分化は未達として継続する。


### 2026-11-27 parent edge の保存経路を viewer の履歴・配信・描画へ統合した

- 種類: 実装・未達・他担当への依存
- 書いた agent: Codex（delta-all-viewer、R5）
- 対象: codex/delta-all の統合、Grab / Undo / peer配信、camera移動中のSVG接続、rename
- 中身: store側のmarkParentEdgeとedges hintをretained geometry / range undoと統合。order keyのfield履歴、受信時の保存基準索引更新、同一親の区間順序をUndo / Redo・取消・受信描画へ接続した。camera移動開始時に現在位置と移動先を別々の空間queryで接続する。同寸法rename、alias参照索引、nodeのfield履歴、親・scopeの状態が変わらない正規化の子孫走査省略を実装。viewer.tsは17,561行（基準17,593、前回17,592）。
- 根拠: R5外部測定では前回checkpointのDV1 / DV2 / DV4がPASS、DV3がFAIL。今回buildは成功。50 / 20,000でorder keyの取消・Redo・保存・peer反映、遅延基準getterの読取り0、区間Layoutの全再計算一致、camera移動先接続数7/3、field履歴・alias参照・正規化・同寸法描画のwork countを検査する。全unitの最終値は同節の追記参照。browserは未実行（Director 依頼）。部分capture試験のlive HTMLCollectionによるjsdomの二乗時間を静的観察へ修正し、assertion・件数・30秒制限は維持。
- 扱い: 部分実装、goal未完了。scope復帰の元のPlaywright、全visual、全4judgeはDirectorの独立再測定が必要。寸法変更・巨大部分木のlazy offset、構造操作などの残るUndo入口は未実装。server同期通知はsavedAt等だけで差分recordがないため、編集禁止のbeta/src/node/でcommit / sync差分と連続性revisionを通知する契約が必要。未達をunknown fallbackへ分類し直して合格扱いにしない。


R5 checkpoint のローカル検証: `npm run test:unit` の build:test / 全typecheckは成功、unitは1,675通過・27 skipped・2失敗（vault_watch_api_integration.test.jsの既存EMFILE、2 unhandled error）。autosaveの新規8失敗は、抽出したviewer関数へ新しいAliasIndex依存を渡していなかった試験setupを実クラスへ接続して解消した。部分captureのtimeoutも最終runでは解消。最後の正規化のmetadata fast pathについて、変更後に関連42試験を再実行し通過した。server-side同期の差分通知とlazy offsetの未達は上記のまま。受入判定を合格へ変更していない。


### 2026-11-27 scope移動中の追加と挿入Undoの局所化

- 種類: 回帰修正・部分実装・未解決
- 書いた agent: Codex（delta-all-viewer、R6）
- 対象: scope退出直後のTab、子/兄弟追加の履歴とorder key、scope_layout_diffの右矢印
- 中身: scope移動中のノード追加はcameraを予定移動先へ確定してから既存のanchor/nudgeを行う。追加履歴は新規leaf record、親collapsed、childrenの挿入slot、keyが付く新規隣接leafだけ。既存markParentEdgeを使い、無keyの旧baselineとConcretenessは従来snapshot。追加共通処理をまとめviewer.tsを17,561→17,555行に縮小。
- 根拠: scope_planeと同じ操作を実viewerのjsdom起動で実行し、新規nodeは存在するがrootが切り離されることを確認。固定frameの回帰試験はcamera確定を外すとroot欠落で失敗する。50 / 20,000の履歴・逆操作・peer反映で無関係なslot読取り0。作成保存前後のUndo/Redo Command適用、隣接leafのkey復元を検査。最終build/unitは本節の追記参照。
- 扱い: R6の2回帰中、最初の右矢印でrootが残る件は原因未確定。正規化fixture/Workbench付きのjsdomでも再現しなかった。Directorのtrace/pageerrorが必要。browserは未実行（Director 依頼）、元Playwrightの通過は未確認。寸法変更・巨大部分木のlazy offset、挿入時の全正規化/全Layout/全配信、残る構造Undoは未達。server通知はstore worker待ち。goalは完了していない。

R6 checkpoint の検証: 最終 `npm run build` は成功。`npm run test:unit` の build:test / 全typecheckは成功、unitは1,682通過・27 skipped・2失敗（既存vault-watchのEMFILE、2 unhandled error）。Concreteness/異なるstateの挿入を従来履歴へ戻すguardの追加後、関連30試験を再実行して通過。最終のnegative controlでもcamera確定を外した場合だけroot欠落で失敗し、修正を戻した試験は通過した。`git diff --check` 成功。ブラウザー受入は未実行（Director 依頼）。

## 2026-12-31 多数端末の追加要件を製品で検証する

[追加要件第8章](multi-device-requirements.md)の範囲で、既存の手動同期、Neo4j の確定順、PJ08 の観測境界を維持する。pstack feature / architect。単一の同期済みフラグは、応答消失後の別端末の確定や遅延した画面を区別できないため採用しない。remote は Command の結果・有効な登録と目標、local は永続化した到達地点と outbox、viewer は実際に反映した地点、外部の実行先は依頼の結果をそれぞれ管理する。計画切替を先に実装し、旧機を隔離できない場合は切替を止める。

todo[done]: TA1 UA1〜4。途中失敗時の結果照会、依存関係と再起動。VA1〜4 の反例を実機で再現する。
todo[done]: TA2 UB1〜5。対象固定、現在の認可、端末報告と画面反映。未応答・旧世代・権限外を到達に数えたら棄却する。
todo[done]: TA3 UC1〜3。計画切替、再起動後の書込み拒否、連続性の証拠。旧機でも確定できたら棄却する。
todo[done]: TA4 UD1〜3。実行先での競合・効果、PJ08 での版照合。画面更新で二重実行または map 編集が起きたら棄却する。


2027-01-01　[判定と実機の結果](multi-device-requirements.md#remaining)。送信対象の固定は既存の squash 制約を保ち、実際に送信を始めた事実とは別に記録する。旧 remote の隔離と同じデータベースで検証できる計画切替を採用した。OT の実行先は変更していない。

bug[fixed 2027-01-01]: 失効の検査で snapshot を kind だけで絞ると、通常の書込みごとに走査が発生した。既存の (store, rk) 複合インデックスで snapshot の接頭辞を検索し、同じトランザクションの marker 更新での重複検査を除いた。[既存の EXPLAIN 回帰試験](../../../beta/tests/unit/record_store_on_neo4j.test.ts)で変更前の走査と変更後の解消を確認した。

todo: 同じデータベースを共有しない remote の切替、外部操作の一回性を証明できない送信先、端末の媒体を失ったときの管理記録は別に扱う。
