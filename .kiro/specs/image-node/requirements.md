# Requirements Document — 画像 node と、Assembly の構成を描く map

## Project Description (Input)

**image-node** — 画像を 1 枚持つ node を拡張として定義し、node type の measure と draw で描く。画像のバイト列は blob として保存し、push / pull で運ぶ。CAD の Assembly の構成を、画像 node と `m3e:consist-of` の relation edge で持ち、DAG View で読む。

**(a) 誰の課題か**
akaghef。Swingby の機体の CAD で、どの Assembly（CAD の組立品。部品や下位の Assembly を組み合わせたもの）がどの部品・下位の Assembly から成るかを、形の画像つきの一枚の map として読み、書きたい。手本は 2026-10-15 に保存した図「上部構造の呼出関係（共用Assemblyを同一ノードで接続）」である。左から右へ親の Assembly → 子と並び、二つ以上の親から使われる Assembly（部品構成表 BOM の where-used が 2 件以上のもの）は、一つの node に親の数だけ線が入る。人も AI agent も、この map を作れるようにする。

**(b) 現状（2026-12-21 調査）**
- nodeType の値 `image` は Data Model にあり、拡張の名前 `m3e:nodeType:image` は [Database_Spec](../../../docs/03_Spec/Database_Spec.md) 10.2 に例として出てくる。欄も描画の宣言も無い。
- dev-beta の viewer は画像を描かない。描画の作業枝 `render-direct-paint`（未統合）に、attribute `m3e:image` または `link` の URL から画像を読み、label の左に小さく描く試作がある。
- 画像のバイト列を置く場所と運ぶ経路は、どの仕様にも無い。push の本文の上限は 32,000,000 byte で（[local-mode-design](../rapid-persistence-redesign/local-mode-design.md)）、画像を Command に入れると数十枚で超える。
- MCP の `m3e_create` は、`import_structure` で拡張つきの node と relationType つきの relation edge をまとめて作れる。画像を渡す口は無い。
- DAG View（Disperse の Rank-flow）は仕様が決まり、作業枝 `codex/dag-view-impl` で実装が進んでいる。同じ枝の要件 4.5 で、node の寸法を使って矩形の重なりを解消する。

**(c) 変えたいこと**
画像 node を拡張 `m3e:nodeType:image` として定義し、node type の measure と draw で描く。画像のバイト列は blob（内容のハッシュで識別するバイト列。git の blob と同じ考え方）として保存し、既存の push / pull で運ぶ。Assembly の構成は `m3e:consist-of` の relation edge で持ち、DAG View で手本の図の形に読む。

## 決定

[Decision_Pool 2026-12-21-003](../../../docs/06_Operations/Decision_Pool.md#2026-12-21-003)（akaghef、2026-12-21「推奨で決定。仕様をまとめる」、2026-12-22「blobRef を足す」「実装はgrok xhighで」）。

- 画像のバイト列は、内容の SHA-256 で識別する blob として保存する。node は attribute に blob のハッシュだけを持つ。Neo4j の record と journal の Command には、バイト列を入れない。
- blob を指す欄の型は `blobRef` とし、拡張の型の語彙（[Database_Spec](../../../docs/03_Spec/Database_Spec.md) 10.7）に入れる。
- blob は既存の push / pull の経路で運ぶ。ファイルの同期など、別の運搬の経路は作らない。
- Assembly の構成は、relationType `m3e:consist-of` の relation edge で持つ。向きは forward（source が親の Assembly、target が子）。parent edge では持たない。手本の図の「呼出」は、親の Assembly が子を挿入して組むこの関係である。
- parent edge は、区分（翼・ブーム・ロータ・胴体のような管理のまとまり）の木に使う。
- 読む表示は DAG View（Disperse の Rank-flow）とする。
- 実装は Grok（effort xhigh）が行う。

## 他の仕様との分担

| 機能 | 定める場所 |
|---|---|
| 拡張の定義・値の置き場・型、blob の参照の形 | [Database_Spec](../../../docs/03_Spec/Database_Spec.md) 3.9・10 |
| node type の measure と draw の契約、描画命令、WebGL の経路 | Database_Spec 10.6、Render_Pipeline（作業枝 `render-direct-paint`、未統合） |
| push / pull の経路、手間を変化分に比例させる原則 | [同期の思想](../rapid-persistence-redesign/sync-principles.md) |
| relation edge の向きから段を計算する配置、collapse と集約、寸法による重なりの解消 | [DAG View](../dag-view/requirements.md) |
| 画像 node の欄と描画、blob の保存と運搬、構成の持ち方、作る操作、受入 | 本書 |

## Requirements

### 1. 画像 node の定義

1. 画像 node は、拡張 `m3e:nodeType:image@1` を持つ node である。format 2 の間は、描画器の選択子として nodeType の値 `image` も持つ（Database_Spec 3.2）。
2. 欄は次のとおりで、値は attribute `m3e:nodeType:image/<欄>` に置く（Database_Spec 10.3）。

   | 欄 | 型 | 内容 |
   |---|---|---|
   | `blob` | blobRef、required | 画像の blob |
   | `width`、`height` | int、required | 元の画像の画素数 |
   | `mime` | enum: `image/png`・`image/jpeg`・`image/webp`、required | 画像の形式 |
   | `thumb` | blobRef | 縮小版の blob |

3. node の `text` は画像の名前で、画像の下に出す。
4. 確定のとき、共通の検査器が欄の型と required を検査する。`blob` と `thumb` の形（`sha256:` に続く 64 桁の小文字の 16 進）は、型 `blobRef` の検査に含まれる。
5. 画像 node は子を持てる（芯はプレーンと同じ。Database_Spec 10.1）。
6. nodeType の値 `image` だけを持ち、拡張を持たない node は、プレーンの node として描く。移行はしない。

### 2. 描画

1. measure は、`width`・`height`・`text` だけから寸法を決める。画像を読まず、DOM を測らない。画像の枠は幅と高さに上限を持ち、縦横比を保つ。名前は枠の幅（狭い枠では 9 文字分の幅）で折り返す。
2. draw は描画命令（PaintCommand）を返す。中身は画像、名前の文字、枠である。SVG の文字列や DOM を返さない。
3. blob が手元に届くまでは、画像の枠に読み込み中の表示を描く。届いたら、その画像を含むタイルだけを描き直す。寸法は変わらない（2.1）。
4. blob が取れないとき（remote にも無い、形式が壊れている）は、画像が無いことを示す表示と名前を描く。node と欄の値は消さない。
5. 縮小して画像が小さく写る倍率では `thumb` を使い、拡大したら元の画像を使う。どちらも同じ枠に描く。`thumb` が無ければ元の画像を使う。
6. 選択の枠、近傍の強調、畳んだ子の数、alias・lock の印は共通の側が描き、画像 node は触れない（Database_Spec 10.6）。
7. 画像 node の画像は、どの Surface View でも描く。同じ measure と draw を、Tree（logic-chart を含む）、Axial、Radial、Disperse（円と箱、DAG View を含む）、System、Lane で使う。Surface View が決めるのは node と edge の配置だけで、画像が出るかどうかは変わらない（[Decision_Pool 2026-12-23-002](../../../docs/06_Operations/Decision_Pool.md#2026-12-23-002)）。カードの大きさは、その Surface View の文字の大きさに合わせる。Disperse の円の見た目では、円の中に画像を描く。
8. 画面に blob のハッシュと node の ID を出さない。

### 3. 構成の持ち方

1. Assembly の構成は、relationType `m3e:consist-of` の relation edge で持つ。source は親の Assembly、target は子（部品または下位の Assembly）、direction は forward。
2. 二つ以上の親から使われる Assembly は一つの node で、親の数だけ `m3e:consist-of` の relation edge が入る。複製の node や alias を作らない。
3. parent edge は区分の木に使い、構成を表さない。区分の node は text の node でよい。
4. where-used の件数（その node に入ってくる `m3e:consist-of` の relation edge の数）は、表示のたびに求める値で、保存しない。2 以上のとき、共通の側がその数を印として描く。
5. 構成に閉路がある入力（ある Assembly が自分を間接に含む）でも、保存は拒否しない。DAG View の閉路の表示（DAG View 要件 1.4）で知らせる。

### 4. 読む表示

1. DAG View（Disperse の Rank-flow、Node Style は箱）で、親の Assembly が左、子が右に並ぶ。二つ以上の親から使われる Assembly には、親の数だけ矢印が入る。
2. 箱の見た目でも、画像 node は自分の draw で描く。寸法は配置の入力になり、見えている node の矩形は重ならない（DAG View 要件 4.5。作業枝 `codex/dag-view-impl`）。
3. 区分の部分木を畳むと、区分をまたぐ `m3e:consist-of` の relation edge は、区分の node へ集約される（DAG View 要件 3.2）。
4. Tree では、区分の木に沿って画像 node が並び、`m3e:consist-of` は relation edge として重ねて描かれる。構成の段は Tree では読まない。

### 5. blob の保存

1. blob は、内容の SHA-256 で識別する。参照の形は `sha256:` に続く 64 桁の小文字の 16 進とする。同じ内容は一度だけ保存し、blob を書き換えない。
2. 各端末の server が、workspace ごとの blob の置き場を Neo4j とは別に管理する。置き場は server だけが書く。
3. 受け付ける形式は PNG・JPEG・WebP とする。SVG は受け付けない（スクリプトと外部への参照を持てるため）。1 件の上限は 15 MiB とする（Flash の画像の上限と同じ値）。
4. 受け付けるとき、server は内容から形式と画素数を読み、欄の `mime`・`width`・`height` に入れる。送り手が申告した値は使わない。長辺が 480 画素を超える画像には縮小版も作り、`thumb` に入れる。
5. clone の payload は blob を含めない。
6. どの node からも参照されなくなった blob は、削除の規則が決まるまで消さない（未決）。
7. remote の blob は、定期 export のときに、まだ写していないものを export 先へ写す。

### 6. blob の運搬

1. blob は、push / pull と同じ接続・同じ認証で運ぶ。ファイルの同期など、別の運搬の経路を使わない。
2. push は、送る Command が参照する blob のうち remote に無いものを、Command より先に送る。remote は、参照する blob が自分の置き場に無い Command を確定しない。Command が参照する blob は、欄の名前ではなく型 `blobRef` から求める。
3. blob は Command の本文に入れない。push の本文の上限は blob に左右されない。
4. pull は Command だけを受け取る。blob は、描画で要るときに端末の server が remote から取り（lazy fetch）、端末の置き場に保存する。次からは remote に問い合わせない。
5. 運ぶ byte 数と問い合わせの数は、新しく参照された blob に比例し、workspace の blob の総数・総量に比例しない。remote に有るかの確認は、送る Command が参照する blob のハッシュだけで行う。
6. offline の間に作った画像 node は、その端末では描ける。push のときに blob が送られる。
7. clone を持たない閲覧専用の端末は、blob を remote から直接読む。

### 7. 作る操作

1. 人: 画像のファイルを node の上に落とすと、その node の子として画像 node ができる。何もない所に落とすか貼り付けると、選んでいる node の子になる。名前はファイル名から拡張子を除いたものとする。画像 node の上に落とすと、子を作らず、その node の画像を差し替える。差し替えでは、名前、node の ID、relation edge、ほかの attribute を保つ。
2. AI agent: MCP で、自分の端末のファイルのパスを渡して画像 node を作れる。ファイルを読んで server に送るのは MCP の接続（AI agent の端末で動く process）で、server はパスを受け取らない。画像のバイト列を MCP の引数に入れない（Akaghef-System の Large IO の規則）。複数の画像は、ファイルの一覧で一度に渡せる。
3. AI agent は、`import_structure` で区分の node、画像 node、`m3e:consist-of` の relation edge を一度に作れる。画像は 7.2 と同じくファイルのパスで渡す。
4. 1 回の作る操作は 1 件の Command で確定し、undo で戻せる。undo は blob を消さない。
5. 画像 node を写して貼り付けると、画像の欄も写る（Database_Spec 12.8）。同じ blob を参照し、blob は増えない。

### 8. 受入

1. 受入例は手本の図の内容とする。Assembly 20（うち仮想候補 2）、図面 1、where-used が 2 件の Assembly 5。
2. 通常の Beta で、AI agent が MCP で受入例を作る。DAG View の Rank-flow（箱）で開き、親が左・子が右に並ぶこと、where-used が 2 件の 5 つの node それぞれに矢印が 2 本入ること、画像と名前が見えること、区分を畳むと relation edge が区分の node に集約されることを確かめる。
3. 通常の Beta で、人の操作を確かめる。画像のファイルを node の上に落とすと、その node の子に画像 node ができること。貼り付けると、選んでいる node の子にできること。画像 node の上に落とすと画像だけが替わり、名前と `m3e:consist-of` の relation edge が残ること。どれも 1 回の undo で戻ること。
4. 二つの端末と remote で、片方で作った画像 node が、もう片方で pull したあとに画像つきで描かれること。blob が remote に届く前に、その blob を参照する Command が確定しないこと。
5. 1 件の画像 node を push したときに運ぶ byte 数と問い合わせの数が、workspace の blob の総数を変えても変わらないことを試験で確かめる。
6. 受入には CAD の実際の画像を使う。Swingby の CAD の画像はリポジトリに入れない（[Decision_Pool 2026-12-23-004](../../../docs/06_Operations/Decision_Pool.md#2026-12-23-004)）。自動テストは生成した画像を使う。
7. どの Surface View に切り替えても、画像 node の画像と名前が見えることを、自動の試験と通常の Beta で確かめる。読み込み中と、画像が無いときの表示も同じとする。
8. 仮想候補の 2 件は、表し方が決まるまでふつうの画像 node として作る。図面は、Assembly とつなぐ relationType が決まるまで受入例から外す。

## 対象外

- CAD の書き出しからの取り込みと、再取り込みでの差分の反映。
- 仮想候補の表し方（未決）。
- 画像の編集（切り抜き、回転）。
- 別の workspace への画像 node の貼り付け。欄は写るが、blob は写らないので、画像が無い表示になる。

## 他の作業との調整

- todo: 作業枝 `render-direct-paint` の画像の試作（`m3e:image`・`link` の URL を読む）を、本書の欄（`m3e:nodeType:image/blob` ほか）と blob に合わせる。
- todo: DAG View の箱の見た目で、描画の宣言を持つ node type は自分の draw で描くことを、DAG View 要件 4.4 に足す。
- todo: Render_Pipeline の共通の側の受け持ちに、where-used の件数の印（3.4）を足す。
- todo: node の欄を木の形で編集する表示（Node_Field_Editing、作業枝 `codex/task-node`、未統合）は、型の定義にある欄をすべて出す案である。画像 node の欄は server が内容から入れる値なので、編集の項目に出さないことを合わせる（2.8、5.4）。

## 未決

- question: 参照されなくなった blob の削除と、端末の容量の上限。推奨: 端末では、上限を超えたら、remote に有り、しばらく描いていない blob から消す。remote では、どの確定からも参照されなくなり、journal の保持期間を過ぎた blob を消す。
- question: scope の権限と blob。推奨: blob を取る要求には、その blob を参照する node が、要求したアカウントの読める scope にあるときだけ応える。
- question: 仮想候補（図の破線の node）の表し方。推奨: 画像 node の欄にはせず、node 全般に付く印として別に決める。
- question: 図面と Assembly をつなぐ relationType。推奨: 図面も画像 node にし、relationType は図面を受入例に戻すときに決める。
- question: 図の見出しにある番号（AS028 など）を出すか。推奨: 人が付けた品番なら attribute に置いて出す。図を作るときに機械で振った番号なら出さない（画面に識別子を出さない）。
- question: 受入例の画像の出どころ（手本の図を作った CAD の画像の置き場所）。
- question: 構成の個数（同じ子を何個使うか）を持つか。推奨: 要るデータが来たときに、relation edge の欄として足す。
