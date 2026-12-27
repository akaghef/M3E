# map 単位の読込みの設計（常駐する map と、必要に応じて読む map）

server が store を開くときに workspace の全 record をメモリに読み込む今の作りを、map の単位の読込みに変えるための設計。実装はこの文書のあとに行う。

- 決定: [Decision Pool 2026-12-27-010](../../../docs/06_Operations/Decision_Pool.md)（日常的に使う map は常駐させ、それ以外は必要になったときに読み込む。細部 4 点も同日に決定）
- 原則: [同期の原則](sync-principles.md)「通常の起動で workspace 全体をメモリに読み込まず、Neo4j から必要な範囲を問い合わせる」
- 事実の記録: [実装ログ](implementation-log.md) の 2026-12-27 の項目

> **状態（2026-12-27）**: この設計の読込みの単位は map である。100 万 node の map という想定（[量の要件](quantities-requirements.md) R22、[record-schema](record-schema.md)）には、この単位では届かない。評価は 8 節。単位を scope に改めるかどうかは未決で、決まるまで 6 節の作業 4 以降には着手しない。

## 1. 範囲

- 含む: server の起動順、store を開くときに読む範囲、map の読込みの時機、常駐する map の指定、local mode の confirmed と working store の扱い、Neo4j が応答しなくなったあとの読み直し。
- 含まない: 読み込んだ map をメモリから下ろす仕組み（決定により、最初は下ろさない）。record の形と意味、journal、Command、同期の手順の変更。viewer の表示。
- 保存される record の意味は変えない。変わるのは、store がメモリに持つ範囲と、常駐の指定を置く起動設定である。

## 2. この文書での呼び名

Glossary の語ではない。この文書の中だけで使う。

| 呼び名 | 意味 |
|---|---|
| 常駐する map | server の起動時に読み込みを始め、server が止まるまでメモリに保持する map |
| 必要に応じて読む map | 最初に要求されたときに読み込む map。常駐する map 以外のすべて |
| 読込み済み / 未読込み | その map の record を store がメモリに持っているか、いないか |
| workspace の索引 | map の record を読まなくても store が答えられるように、開くときに読む小さな表の集まり（3.1 節） |

## 3. 今の実装と実測

2026-12-27、MacBook の Akaghef-personal（local mode、Final v261214-2）で測った。

### 3.1 今の読込み

- `start_viewer.ts` は `openActiveRecordStore()` が終わってから `startServer()` を呼ぶ。その間 port は開かない。
- `Neo4jDurability.load()` は `dump` で store の全 record を読み、`RecordWorkspaceStore.initFrom()` がメモリ上の表（`all`、`idIndex`、`maps`、`retired`、`mapSeq`、`commands`、`bases`）を作る。
- local mode の `LocalSync.open` は confirmed と working store の両方をこの方法で開く。

### 3.2 大きさ

| 対象 | 件数 |
|---|---|
| working store の record | 161,114 |
| confirmed の record | 109,634 |
| map | 48 |
| ROOT の map の record | 53,590（working store の 33%） |
| 研究の map の record | 41,046（25%） |
| 開発の map の record | 5,128（3%） |
| map に属さない record | commit 2,217、map 48、relationTypeDef 4、prefix 2、account 1、snapshot header 1 |
| working store の Command の結果 | 9,097（3.7 MB） |
| pending（`Outbox`） | 1,548（11.1 MB） |

record の種類別では connection 58,214、node 57,227、nodeView 16,161、decay 14,637、details 5,865 が大半を占める。decay はすべて map に属する。

### 3.3 時間

| 段階 | 所要時間 |
|---|---|
| 起動スクリプトと build の確認 | 0.6 秒 |
| node の開始から待ち受けまで（store を開く） | 11.8 秒 |
| 待ち受けから map の一覧が返るまで | 0.03 秒 |

store を開く 11.8 秒のうち、Neo4j からの読出しを個別に測った値は次のとおり。読取り専用の接続で、server と同じ query を実行した。

| 読出し | 件数 | 時間 |
|---|---|---|
| working store の全 record | 161,114 | 3.35 秒（1 回目）。復号は 0.18 秒 |
| confirmed の全 record | 109,634 | 0.88 秒。復号は 0.14 秒 |
| ROOT の map だけ（`mapRecords` と同じ query） | 53,590 | 0.46 秒 |
| 研究の map だけ | 41,046 | 0.23 秒 |
| 開発の map だけ | 5,128 | 0.03 秒 |
| Command の結果、`RetiredId`、rebase の基点、`Outbox` | — | 合計 0.5 秒未満 |

**未確認**: 読出しの合計は 5 秒に満たない。起動中の node の CPU 時間は 8.3 秒だったので、残りの約 7 秒は node 側の処理だが、どの処理かは分かっていない。起動の CPU profile がまだ取れていないためである（6 節の最初の作業）。map 単位の読込みで確実に減るのは読出しの分で、残りの 7 秒がどれだけ減るかは profile を見るまで言えない。

### 3.4 workspace の索引に当たる読出し

未読込みの map があっても store が答えるために要る表を、個別の query で読んだときの時間。

| 表 | 件数 | 時間 |
|---|---|---|
| map に属さない record（commit を除く） | 56 | 0.3 秒 |
| commit の record | 2,217 | 0.15 秒 |
| ID と record の対応（node、connection、annotation の `id` と `rk` だけ） | 115,474 | 0.5 秒 |
| map ごとの node 数と文字数（Neo4j 側で集計） | 48 | 0.3 秒 |
| ID 200 件を索引 `rec_store_id` で引く | 200 | 0.03 秒以下 |

Neo4j には `(store, f_mapId)`、`(store, id)`、`(store, rk)` の索引がすでにある。

## 4. 設計

### 4.1 store がメモリに持つものを二つに分ける

- **workspace の索引**: store を開くときに読む。snapshot header、map の record、map に属さない record、`MapSeq`、`RetiredId`、Command の結果、現在の `seq`、ID と record の対応、map ごとの node 数・文字数・root の node の text。
- **map の record**: map ごとに、読込み済みになったときだけ持つ。`MapEntry` に読込みの状態（未読込み・読込み中・読込み済み）を持たせる。読込みは `Neo4jDurability.mapRecords(mapId)` を使う。decay と `idMap` はその map の読込みに含める。

`all`（全 record を引く表）は、読込み済みの map の record と map に属さない record だけを持つ表になる。全 record があることを前提にしている呼出しは 4.4 節で個別に扱う。

### 4.2 起動順

1. server は store を開く前に待ち受けを始める。viewer のページと静的ファイルはすぐ返す。
2. 裏で workspace の索引を読む。読み終わるまで、API の要求は待たせる（拒否しない）。
3. 索引を読み終えたら、map の一覧と、map の作成・改名・削除などの workspace 単位の操作に答えられる。
4. 続けて、常駐する map を読む。
5. ある map への要求（読み・書き・MCP）は、その map が読込み済みになるまで待つ。未読込みなら、その要求が読込みを始める。同じ map への要求が重なっても、読込みは 1 回にする。

Neo4j が応答しないときは今と同じく、応答するまで待って繰り返す。変わるのは、その間も port が開いていて viewer のページが返ることである。

### 4.3 常駐する map の指定

- 起動設定 `M3E_RESIDENT_MAPS` に、常駐する map の ID をコンマ区切りで書く。`m3e.conf` から読めるように、起動スクリプトが受け付ける key に加える。
- 設定が無いときは、server を起動するときに指定した map（`M3E_MAP_ID`）を常駐させる。
- 指定した ID の map が workspace に無いときは、警告を記録して読み飛ばす。起動は止めない。
- Akaghef-personal では ROOT の map の ID を指定する。
- 起動設定に置く理由: どの map をメモリに持つかは端末ごとの性質で、workspace の内容ではない。record に書くと、同期でほかの端末と remote にも伝わってしまう。

### 4.4 全 record がある前提の処理の扱い

| 処理 | 今の前提 | 変更後 |
|---|---|---|
| ID の一意性（`idIndex`、`planAliases`、`opsOf`） | 全 record から作った対応表 | 段階 1: 対応表だけを軽い query で全件読む（3.4 節、0.5 秒）。段階 2: Command が新しく導入する ID だけを確定の前に Neo4j に問い合わせる |
| map の一覧の node 数・文字数・root の text（`listMaps`、`countsOf`） | map の record を数える | 読込み済みの map は今のとおり。未読込みの map は索引の値を返す。段階 1 は開くときに Neo4j 側で集計し、未読込みの map に確定が当たるたびにその差分で更新する |
| ほかの map を指す alias の検査（`satisfiedElsewhere`） | `all` から相手の node を引く | map を読み込むとき、その map の外を指す alias の相手を ID でまとめて引き（`recordsByIds`）、読取り用の写しとして持つ。未読込みの map の node に確定が当たったら、写しがあれば更新する |
| 現在の `seq`（commit の record の最大値） | 全 record を走査 | 索引として読む commit の record から求める |
| Command の結果（再送の判定） | 全件 | 全件のまま。件数と時間が小さい。伸び続ける件は実装ログの別の項目で扱う |
| store 全体の書出し（`records()`、`/api/sync/clone`、backup） | メモリの `all` | Neo4j から直接読む。全体を運ぶ処理なので、全体に比例してよい |
| map をまたぐ読出し（検索など） | メモリの全 map | 対象の map を読み込んでから答える。全 map にまたがる要求は、全 map の読込みになる。該当する入口は実装の最初に洗い出す |

段階 1 に残る「全体に比例する読出し」は、ID と record の対応（0.5 秒）、node 数と文字数の集計（0.3 秒）、map に属さない record の走査（0.3 秒）の三つである。どれも record の本体は読まない。段階 2 で無くす。

### 4.5 local mode

- **working store**: viewer と MCP が読み書きする store。常駐する map を読み、ほかの map は必要に応じて読む。
- **confirmed**: map を読み込まない。workspace の索引だけを開く。
  - pull で届いた journal の行は、Neo4j に書き、索引（`seq`、`MapSeq`、ID と record の対応、node 数・文字数）だけを更新する。
  - rebase が confirmed の値を必要とする record は、`rk` でまとめて Neo4j から引く。
- **rebase**: working store の側では、rebase が触れる record の map が未読込みなら、その map を読み込んでから当てる。
- **clone、再 clone、working store の作り直し**: 今のまま全体を扱う。原則が全体に比例してよいとしている処理である。
- **push**: `Outbox` だけを読むので変わらない。

### 4.6 Neo4j が応答しなくなったあとの読み直し

今は store 全体を読み直す。変更後は、workspace の索引と常駐する map を読み直し、それ以外の読込み済みだった map は未読込みに戻す。次に要求されたときに読む。

### 4.7 メモリから下ろさない

読込み済みの map は server が止まるまで保持する。下ろす仕組みは、メモリが問題になったときに足す。そのとき困らないように、map の読込みの状態は `MapEntry` の一か所だけで持つ。

### 4.8 remote の server

remote（Mac mini）の server も同じ store を使うので、同じ仕組みで動く。`M3E_RESIDENT_MAPS` を置かなければ、起動時に指定した map だけが常駐する。remote は `/api/sync/clone` と backup で全体を扱うが、4.4 節のとおり Neo4j から直接読む。

## 5. 受入れの条件

利用者が使う経路で確かめる。時間の目標値は置かず、読んだ record の数で判定する。

1. server の起動後、常駐する map の読込みが終わる前に、viewer のページと map の一覧が返る。
2. 起動時に読む record の数は、常駐しない map の大きさに依らない。常駐しない map が 10 node の workspace と 5,010 node の workspace で、起動時の読出しが同じ数になる（段階 1 では 4.4 節の三つの軽い読出しを除く）。
3. 常駐しない map を開くと、その map の record と、その map が指す alias の相手だけが読まれる。
4. 未読込みの map の record を変える journal の行を pull しても、その map は未読込みのままで、Neo4j の状態は remote と一致する。あとでその map を開くと、pull した内容が見える。
5. 未読込みの map にある ID と同じ ID を導入する Command は、今と同じく拒否される。
6. Neo4j を止めて戻したあと、常駐する map はすぐ読め、ほかの map は開いたときに読まれる。
7. 既存の試験がすべて通る。Neo4j を使う試験は、Neo4j が無ければ失敗する（skip しない）。
8. Akaghef Ops の Open から、Final が止まっている状態で ROOT、開発、研究を開ける。

## 6. 作業の順序

1. **起動の CPU profile を取る。** 3.3 節の未確認の 7 秒を特定する。日常のデータを載せた Final ではなく、試験用の Neo4j（port 7688）に remote から別に clone した workspace で測る。結果によっては、この設計より先に直すべき処理が見つかる。結果は実装ログに書き、この文書の 3.3 節を更新する。
2. 全 record がある前提の入口を洗い出す。`all`、`maps.values()`、`records()` を使う呼出しと、`start_viewer.ts`・MCP から store 全体を読む入口を一覧にし、4.4 節の表に足りない行があれば足す。
3. 起動順を変える（4.2 節の 1〜3）。store の読み方は変えず、待ち受けを先にする。これだけで、起動中も viewer のページが返る。
4. workspace の索引と map の record を分け、map を必要に応じて読む（4.1、4.2 節の 4〜5、4.4 節）。
5. 常駐する map の設定を足す（4.3 節）。
6. local mode の confirmed と rebase を合わせる（4.5 節）。
7. 読み直しを合わせる（4.6 節）。
8. 受入れの条件を試験にする。条件 2〜5 は `beta/tests/unit/` に、record を読んだ数を数える試験として置く。
9. 通常の Beta で確かめ、Final の版に入れる。Akaghef-personal の `m3e.conf` に `M3E_RESIDENT_MAPS` を書く。

3 は 4 以降と独立に届けられる。

## 7. 危険と未確認

- **CPU の内訳が未確認（3.3 節）。** 残りの 7 秒が record の数に比例する処理なら map 単位の読込みで減るが、pending 1,548 件の照合や Command の結果の処理のように map と関係のない処理なら減らない。作業 1 を先に行う理由である。
- **working store と confirmed の差。** working store は confirmed より約 51,000 record 多く、pending が 1,548 件ある。push が長く行われていない状態で、起動時の処理がこの件数に比例している可能性がある。
- **確定の経路が同期的に書かれている。** 確定の処理はメモリの表を同期的に読む。段階 2 の「導入する ID だけを Neo4j に問い合わせる」は、確定の前に非同期の準備を挟む変更になる。段階 1 で対応表を全件読むのは、この変更を後回しにするためである。
- **alias の相手の写しの鮮度。** 未読込みの map の node が変わる経路は pull と rebase だけである。この二つが写しを更新することを、条件 4 の試験に含める。
- **map をまたぐ入口の見落とし。** 見落とすと、未読込みの map が「存在しない」ように見える誤りになる。作業 2 で洗い出し、未読込みの map に触れたら読み込むか失敗するかのどちらかにして、黙って空を返す経路を作らない。

## 8. 100 万 node の想定に対する評価

2026-12-27 に、あかげふの「本当は 1M ノードクラスのデータを想定している」を受けて評価した。想定は仕様にすでにある: [量の要件](quantities-requirements.md) R22 は「100 万 node、面の大きさは通常 10・最大約 1,100、十数の同時読み込み」で検証するとし、[record-schema](record-schema.md) は「数学の map は 100 万 node 規模を見込む」としている。つまり 1 つの map が 100 万 node になる。この設計は、それを読まずに map を単位にして書いた。

### 8.1 見積り

今の Akaghef-personal からの外挿。record は node 1 つにつき約 2.8 件（161,114 record / 57,227 node）、メモリは record 1 件につき約 1.8 KB（Final の process が 270,748 record で 492 MB）。

| 項目 | 今（約 57,000 node） | 100 万 node の map 1 つ |
|---|---|---|
| store 1 つの record | 161,114 | 約 280 万 |
| 全 record の読出し（実測 毎秒 4.8 万〜11.6 万 record） | 0.9〜3.4 秒 | 24〜58 秒 |
| メモリ（store 1 つ） | 約 290 MB | 約 5 GB |
| メモリ（local mode、confirmed と working store） | 492 MB | 約 10 GB |
| node の V8 の heap の上限（この端末の既定） | 4.4 GB | 4.4 GB |
| ID と record の対応（段階 1 で全件読む） | 115,474 件、0.5 秒 | 約 200 万件、約 9 秒 |

100 万 node の map をメモリに読み込むと、store 1 つで heap の上限を超える。遅くなる前に、process が起動できなくなる。これは今の実装でも、この設計（常駐する map を丸ごと読む）でも同じである。

### 8.2 scope を単位にした場合

parent edge は scope に載る（Glossary）。working store の parent edge を scope ごとに数えた。

| 範囲 | scope の数 | parent edge の数の中央値 | 95% 点 | 最大 |
|---|---|---|---|---|
| workspace 全体 | 2,118 | 17 | 82 | 1,973 |
| ROOT の map | 256 | 43 | 100 | 1,973 |
| 研究の map | 674 | 24 | 29 | 646 |

- 最大の scope（1,974 record）を索引 `(store, f_scopeId)` で読むと 28〜69 ミリ秒だった。この時間は scope の大きさで決まり、map と workspace の大きさに依らない。
- [record-schema](record-schema.md) の 100 万 node での計測も同じ結論である（scope に属する node を引くのに、11 node で 0.01〜0.04 ミリ秒、1,141 node で 0.3〜1.1 ミリ秒）。
- 実データの scope の大きさは、R22 の想定（通常 10、最大約 1,100）と同じ桁にある。

### 8.3 この設計のうち、100 万 node でも使える部分と使えない部分

| 部分 | 100 万 node で |
|---|---|
| 起動順（待ち受けを先にする、4.2 節の 1〜3） | 使える。単位に依らない |
| 起動の CPU profile と、全 record がある前提の入口の洗い出し（6 節の作業 1、2） | 使える。単位を scope にしても同じ作業が要る |
| 起動設定で常駐を指定する考え方（4.3 節） | 使えるが、指定する対象は map ではなく scope になる |
| map を丸ごと読む（4.1 節） | 使えない。map が大きいと 8.1 節のとおり破綻する |
| ID と record の対応を全件読む、node 数を開くときに集計する（4.4 節の段階 1） | 使えない。workspace の大きさに比例する。最初から、導入する ID だけの問合せと、確定のたびに更新する集計にする必要がある |
| 表示用の状態の組立てと不変条件の検査が map 全体を対象にしていること（`warm()`、`projectMap`） | 使えない。scope とその周辺だけを対象にする必要がある。実装ログの「確定のたびに map の全レコードで不変条件を検査している」項目と同じ問題である |
| viewer が map 全体を 1 回で受け取る読出し（研究で 8.3 MB） | 使えない。scope ごとの読出しにする必要がある |

### 8.4 結論

- 100 万 node に届く読込みの単位は scope である。store は「メモリ上の状態が本体」ではなく、「Neo4j が状態を持ち、server は使っている scope だけをメモリに置く」形になる。
- 「常駐する map」は、map が小さいうちは今日の決定のとおりに働く。ROOT が育つと、常駐そのものが起動できない原因になる。
- 未決: 読込みの単位を scope に改めるか。改める場合、今日の決定（Decision Pool 2026-12-27-010）の「常駐する map」を「常駐する scope」に読み替えることになる。決めるのはあかげふである。

## 9. scope を単位にした場合のキャッシュと先読み（案）

2026-12-27 のあかげふの案（Decision Pool 2026-12-27-015）に対する設計案。8 節の未決で scope を選んだ場合に使う。採否は未決である。

### 9.1 待ちが出る場所

scope を単位にすると、起動時に読む量は workspace の大きさに依らなくなる。待ちは、キャッシュに無い scope を初めて開くとき（cache miss）に移る。

2026-12-27 に working store で、scope の parent edge、その両端の node、node に付く record を、索引を使う 3 回の query で読んだ時間。load average が 37 の状態で測ったので、空いているときより遅い。

| 対象 | node | record | 時間 |
|---|---|---|---|
| 異なる 265 個の scope を 1 回ずつ | — | — | 中央値 7.5 ミリ秒、95% 点 52.5 ミリ秒、最大 172.5 ミリ秒 |
| 95% 点の大きさの scope | 83 | 167 | 1 回目 95 ミリ秒、以後 7 ミリ秒 |
| 2 番目に大きい scope | 1,142 | 2,754 | 72〜108 ミリ秒 |
| 最大の scope | 1,974 | 5,922 | 1 回目 1,099 ミリ秒、以後 127〜368 ミリ秒 |

- 3 回の query を 1 つにまとめた書き方では、最大の scope の最初の 3 回が 1〜5.9 秒かかった。遅い初回が、page cache に無いためか、端末の負荷のためかは分けられていない。
- 測ったのは Neo4j からの読出しだけである。表示用の状態の組立て、viewer への転送、描画は含まない。
- 大半の scope は先読みが無くても待ちを感じない大きさである。先読みが効くのは、大きい scope と、初回の読出しである。

### 9.2 キャッシュ

- 置き場は server のメモリだけとする。量の上限を決め、超えたら最も長く使われていない scope から下ろす（LRU）。
- ディスクには置かない。Neo4j の page cache がすでにディスクとメモリの間のキャッシュであり、別のファイルを足すと、同じ状態の写しがもう一つ増えて無効化が要る。この端末の page cache は 256 MB で、database は 725 MB ある。初回の遅さが page cache の不足によると分かれば、先にこの値を上げる。
- 常駐の指定（4.3 節）は、下ろさない scope の指定（pin）になる。
- 整合: working store に書くのは server だけなので、確定のたびにキャッシュも同じ変更で更新する（write-through）。pull と rebase は、変えた record が載る scope だけを更新するか、下ろす。
- 先読みの途中で確定が進むと、古い値をキャッシュに入れてしまう。読み始めたときの `seq` を覚え、その後の確定がその scope に触れていたら、読んだ結果を捨てる。

### 9.3 先読みの対象と順

隣の scope は、同じ node を共有する scope として数えた（scope の root の node を介した親と子がこれに当たる）。

| 量 | 中央値 | 95% 点 | 最大 |
|---|---|---|---|
| 隣の scope の数 | 1 | 3 | 647 |
| 隣の scope すべての node の数 | 201 | 647 | 16,428 |

1. 起動の直後: 前回開いていた scope と、pin した scope。
2. scope を開いたとき: その親と子の scope。
3. 余裕があるとき: 最近よく開く scope。
4. alias の相手と relation edge の先は、最初は含めない。開かれる割合を測ってから決める。

- 隣が 647 個ある scope があるので、1 回の先読みの数と量に上限を置く。上限を超えるときは、最近開いた scope を優先する。
- 利用者の要求を先読みより優先する。利用者が別の scope に移ったら、始めていない先読みは取り消す。
- 先読みの手間は scope の大きさと上限で決まり、workspace の大きさに依らない。[同期の原則](sync-principles.md)に反しない。

### 9.4 進め方

キャッシュは scope を単位に読む作りの一部として最初から入れる。先読みは後から足す。先読みが無くても正しく動き、効果は「開いた scope がすでにキャッシュにあった割合」（hit 率）と開くまでの時間で判定できるからである。
