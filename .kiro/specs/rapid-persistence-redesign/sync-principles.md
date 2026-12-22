# 複数端末の同期の思想

2026-11-18、akaghef との対話で決めたことと、その価値観を記録する。[brief](./brief.md) の「物理配置の原則」（2026-11-16）を更新する。食い違う場合は本書が優先する。各節の末尾に、まだ決めていないことを分けて書く。

ここから導いた検証できる要件は [同期の要件](sync-requirements.md) にある。2026-11-19 に同書 11 節の問いへの akaghef の回答を本書にも反映した。

## remote と local

Git の cloud と local の関係に倣う。

- remote は workspace ごとにちょうど一つ置く。置き場所は選べる（社内の一つの端末、外部のサービス）。特定の置き場所には固定しない。
- local は複数あってよい。どの local も server・database・viewer を持ち、編集できる。
- 確定するのは remote である。local の commit は確定ではない。
- online とは、その local がその workspace の remote と push / pull できる状態をいう。online かどうかは workspace ごとに判定する。remote に届くのに拒否される状態は、online とは別の「同期の失敗」として扱う。まだ push していない件数は、online とは別の軸で示す。
- push / pull は当面は手動で行う。挙動を確かめるためである。
- 運ぶ経路は push / pull の一本だけにする。Syncthing はやめる。
- remote の移動は明示の操作で行う。remote が止まっていても、local は commit を続けられる。
- remote を作り直すときは、届くすべての local から、連続していて検証済みの最長の部分を集める。新しい履歴 ID と世代を発行し、古い remote には二度と書かせない。どこまで保全を確認できたかを画面に出す。
- 閲覧専用の端末（iPad など）は clone を持たず、remote に接続して読む。
- branch は持たない。確定の系列は workspace ごとに一つである。
- 確定は remote の Neo4j の write transaction で成り立つ。remote の保存媒体を失えば、どの local にもまだ配られていない確定は失われうる。そのときは、復旧した地点と、欠けたかもしれない範囲を示す（複雑さを避けるための暫定。二媒体での保全は当面持たない）。

これにより、物理配置の原則の「確定者（writer）を端末に固定する」「Mac mini を集約点にする」「他の PC は確定者へ Command を送る」を、remote と local の関係に置き換える。

## データの形

- Neo4j が durability authority（永続する現在状態）と semantic authority（invariant の検査と query）を担う。map の表示も Neo4j の問い合わせから出す。
- journal は端末と remote の間で、確定した変更を確定順に push / pull するための記録である。workspace に一本で、remote が全順序を付ける。Neo4j の `Commit` node に置き、状態の保存先にはしない。
- snapshot は、ある `seq` の時点の状態という役割であり、Neo4j の状態である。別の snapshot ファイルや JSON の database は置かない。record のファイルは一度きりの移行入力、export、clone payload に限る。
- 1 件の確定は、Neo4j の write transaction の中で検査し、record の変更、`Commit` と `CommandResult` の作成、`Head.seq` の更新を同じ transaction で書く。確定後に応答する。非同期の適用や、journal より Neo4j が遅れる状態は無い。
- 兄弟順キーは parent edge の record に置く。
- confirmed と working store は同じ Neo4j の異なる `ws` に置く。outbox は Neo4j の `Outbox` node に置く。JSON は push / pull / clone の wire format と export に用いる。
- 端末の Neo4j は remote から clone して復旧し、remote は database 全体の定期 export で保全する。

## 手間は変化分に比例させる

2026-11-25、akaghef が絶対原則として決めた。そうしなければ、workspace が育つとすぐに使えなくなる。M3E は Miro の共同編集と GitHub の版管理を一つに束ねる（[Home](../../../docs/00_Home/Home.md)）。git が巨大なリポジトリでも使えるのは、diff・commit・fetch・rebase のどれもが変化分にしか触れないからで、この原則はその体現である。

- 書き込み・確定・push・pull・表示の更新の手間は、その処理が運ぶ変化分（Δ）の大きさに比例させる。Δ は、1 件の Command が変える record、pull で届く確定の行、push で送る pending、画面に要る範囲などである。workspace 全体・map 全体・journal 全体の大きさに比例する処理を、これらの経路に置かない。
- 全体に比例してよいのは、Δ そのものが全体である処理だけである。初回の clone、取り直し（reclone）、format の移行、明示の作り直し、復旧がこれに当たる。通常の起動で workspace 全体をメモリに読み込まず、Neo4j から必要な範囲を問い合わせる。
- journal を畳み込んで snapshot ファイルを作る処理は置かない。現在状態は Neo4j が保持する。
- 全体に比例する処理を見つけたら、計測を待たずに直す。正しい直し方に設計が要るものは、実装ログに無駄を名指しして記録する。
- 試験は、Δ を固定して workspace の大きさを変えたとき、処理が読み書きする record の数とバイト数が変わらないことで確かめる。

## 大きいバイナリ（blob）

2026-12-21、akaghef が決めた（[Decision_Pool 2026-12-21-003](../../../docs/06_Operations/Decision_Pool.md#2026-12-21-003)）。最初の利用は画像 node（[画像 node の要件](../image-node/requirements.md)）。

- 画像のような大きいバイト列は、内容の SHA-256 で識別する blob として保存する。record と journal の Command には、ハッシュだけを入れる（[Database_Spec](../../../docs/03_Spec/Database_Spec.md) 3.9）。
- blob は push / pull と同じ経路で運ぶ。ファイルの同期など、別の運搬の経路は作らない（「運ぶ経路は push / pull の一本だけにする」）。
- push は、送る Command が参照する blob のうち remote に無いものを先に送り、そのあとで Command を送る。remote は、参照する blob を持っていない Command を確定しない。Command が参照する blob は、拡張の欄の型 `blobRef`（Database_Spec 10.7）から求める。
- pull と clone は Command だけを運ぶ。blob は、描画などで要るときに取る（lazy fetch）。
- 運ぶ量は新しく参照された blob の大きさに比例し、workspace の blob の総量には比例しない。

未決（推奨は画像 node の要件の「未決」に書く）：remote の blob の置き場と保全、参照されなくなった blob の削除と端末の容量、scope の権限と blob。

## 権限

- 権限の単位は scope とする。workspace では広すぎる。scope の権限が、人の閲覧範囲だけでなく agent の視界も決める。
- 複製の単位も scope とする。local は、権限のある scope だけを clone する。物理配置の原則の「複製の単位は workspace」を改める。

ここから導かれ、まだ確かめていないこと：

- scope ごとに番号と hash の鎖を持ち、local は scope ごとに pull して照合する。
- 権限の無い scope を指す alias や relation edge は、中身を出さない参照として表示する。
- 二つの scope にまたがる変更には、両方の scope への書き込み権限が要る。scope をまたぐ移動は、当面は実装しない。
- relation edge は、両端が同じ scope にあるときだけ可視化する（暫定。後から変える前提）。
- 権限の変更も journal に記録する。外した後の local には消去を指示するが、すでに渡ったデータは回収できない。

未決：入れ子の scope の権限の規則。全体を非公開にして一部だけを公開する使い方もあるため、祖先の拒否と子の許可のどちらを優先するかは追加で協議する。

## merge の価値観

- node が存在することは、並び順より優先する。並び順を理由に、node の作成を拒否したり競合にしたりしない。別々の端末が作った子どうしの並びは、規則で機械的に決めてよい。
- 挿入とは、足してから並べ替えることである。挿入と並べ替えは別の操作として扱う。
- 並べ替えどうしがぶつかったら、後から確定した方を採る。並べ替えた node が削除済みなら、その並べ替えは消える。
- 同じ兄弟順キーが二つできたら、remote が確定の時に後から来た方のキーを作り直す。人には知らせない。端末がキーを作ってよいという record-schema の DA27 はそのまま保つ。
- merge の方針は、「操作の種類 × 操作の種類」の表として書き切る。各マスには「自動で合わせる」「規則で片方に決める」「競合として人に返す」のどれか一つを入れる。迷うマスはまず人に返し、実際に使ってうるさかったマスから自動にしていく。

- 競合の判定は欄ごとの compare-and-set とする。Command に変更前の値を持たせ、remote で今の値が変更前と一致すれば適用し、変更後と一致すれば実差分なしとし、どちらとも違うときだけ競合にする（途中で値が一周して元に戻っていても通す）。Undo だけは、その Command が作った値がまだ残っている証拠を要求する。
- 削除は、削除する側が見ていた node の集合を基準にする。見ていなかった追加や移動を巻き込むなら、削除全体を競合にする。
- 競合は、関わる scope すべての権限を持つ編集者なら誰でも解ける。解決は独立した Command として記録する。
- root の削除のような危険な操作を防ぐため、node と scope にロックを付ける（Miro の普通のロックに倣う）。ロックは権限の代わりではなく誤操作の防止である。
  - 掛ける・外すのは、その scope を編集できる human である。外すのは確認を挟んだ明示の操作一回で、承認を要しない。掛ける・外すはどちらも記録し、Undo できる。
  - ロックは対象に付き、掛けた人が権限を失っても残る。これで、誰も外せないロックと、承認待ちで止まることを作らない。
  - ロックは掛けた node（出現）だけに効き、消すことと parent edge の変更を止める。祖先の削除で巻き込むことも止める。内容の編集・子の追加・兄弟順・祖先の付け替えは止めない。判定は確定のときの `touched` で行う。
  - AI agent はロックを掛けられる。外せるのは、その scope で human から許可を受けたときだけである。許可は継承せず、許可した human がその scope を編集できなくなると効かなくなる。
  - 特定の人しか外せないロックは作らない。必要になったら scope の権限で扱う。

## 過去の情報の残し方

過去の情報は目的ごとに要る期間が違う（復旧、同期、Undo、由来）。残し方は領域ごとに分ける。

- Flash：ほぼ残さない。
- Rapid：作業のしやすさを優先する。journal は保持期間（時間か件数）の分だけ残し、手放す前に、Neo4j の現在状態と必要な履歴・再送結果・定期 export の保全を検証する。remote は local の追いつきを待たない。保持期間より遅れた local は snapshot から clone し直し、未確定の Command は前提条件つきで push し直す。重複排除の記録は保持期間より長く残す。死んだ端末は明示の操作で登録から外す。
- Deep：Git のように積み上げる。版ごとに誰が・いつ・なぜを持つ。私的な情報だけは読めなくする手段を用意する。遅れた local も差分を pull できる。
- Deep も journal の版をすべて残すことはしない。journal の保持は Rapid と同じ仕組み（時間と容量の上限）に従う。transaction time の履歴（いつ何が記録されたか）を残す目的は復旧・Undo・監査で、それは保持期間と snapshot で足りる。as-is と to-be、退職の前と後のような意味のある状態の違いは、版の履歴に頼らず、データとして明示的に置く（別の面にする、有効期間を持たせる、など）。
- Rapid と Deep の違いは保持の方針ではなく、その scope を何として扱うかという態度である。Rapid は作業の文書（木）で、同じ実体が別々の node として現れてもよく、名寄せは昇格のときに行う。Deep は面が重なり合った体系の graph で、node を作る時点で既存の実体かどうかを判断する。態度は構造から導けないので、scope に band（rapid / deep）として宣言する。欄が無ければ Rapid とし、Deep だけに印を付ける。Deep から射影した面は常に Rapid だが、Flash で取り込んだものや手で作ったものも Rapid である。
- Rapid から Deep への昇格が、Git の commit に当たる。それまでの細かい編集を意味のある一つの版にまとめ、理由を付けて Deep に積む。その時点の snapshot に名前を付けて残し（Git の tag に当たる）、名前付きの snapshot は保持期間で手放さない。価値のある歴史を残すかどうかは、昇格のときに人か agent が判断する。
- 昇格で、同じ実体を指す node を二つ作らない。Deep にまだ無いものは新しい Deep entity にし、すでに有るものはその Deep entity に entity binding で結ぶ。同じ実体の写しが増える状態は denormalization による不整合の温床である。alias から作ったものは参照先で機械的に分かるが、Flash で取り込んだものや手で作ったものが同じ実体かどうかは、人か AI agent が状況を総合して判断するしかない。この判断が昇格の本質的な費用である。system は候補を示してよいが、規則で自動的に結び付けない。判断は誰がしたかの残る Command として記録し、誤りは entity binding を外す Command で直す。
- 射影には二つの使い方がある。観測用のフィルタ（読むための面。構造は Deep を即時に映す）と、作業の面（組み替えるための面。構造の変更は下書きで、書き戻しで確定する）。どちらで作ったかは射影を作る Command で指定し、面に記録する。
- 値コピーはその時点の値を固定した写真で、新しい ID の実体を作るので、同じ実体の写しを生む。使うのは別のものの雛形と、外への持ち出しに限る。時点の姿を残したいときは、意味のある状態として明示的に置くか、名前付きの snapshot を参照する。参照コピーは窓で、常に今の値を映す。

- 保持の方針は scope に付ける。scope ごとの log の保持期間を、時間と容量の二つの設定可能なパラメータで持つ（Kafka の topic ごとの `retention.ms` と `retention.bytes` に当たる）。どちらかの上限に先に達した分から手放す。既定値は領域ごとに使ってから決める。
- この保持期間は履歴に掛かる。期限を過ぎて手放すのは過去の op と版で、今の状態は残す。node そのものを期限で消す設定は、別の属性として、明示的に有効にした scope にだけ付ける。
- 保持の方針は権限と同じ継承と上書きの規則で解決する。
- 複数の scope に関わる op は、関わる scope のうち最も長い保持期間で残す。
- 重複排除の記録は scope の保持期間に連動させず、workspace 単位で再送が来うる期間より長く持つ。
- journal の保持対象外の確定記録は、Neo4j の現在状態、必要な履歴・再送結果・名前付き snapshot・定期 export の保全を検証してから削減する。journal の archive は置かない。
- 保持期間の短縮は、過去を即座に捨てる破壊的な操作なので、確認つきの明示の操作にする。
- 古すぎる local の判定と clone し直しは scope ごとに行う。

未決：各領域の保持期間の既定値（使ってから決める。Rapid の初期値の目安は 30 日）。scope をまたぐ relation edge の履歴をどの scope に属させるか（推奨：source の scope）。scope ごとの snapshot が参照先の欠けを許すか、scope 間の一貫した切断面を保証するか（推奨：参照先の欠けを許す）。
