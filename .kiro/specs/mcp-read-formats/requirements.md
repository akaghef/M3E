# MCP の木の読み取り、Mindmap Format、Cypher の要件

ユーザー決定（2026-12-02）。MCP で木を読むときは二つの深さを指定でき、既定で LLM に TOON を返す。別の表現を明示して取得できる。Mindmap Format（MF-*）の既存規約を M3E の製品仕様へ昇格する。グラフ検索用に読み取り専用の `m3e_cypher` を追加する。

対象は UA1 と UA10、および Mindmap Format の仕様化。UA2 の同一 revision のファイル書き出し、整形された内容の書き込み、他のフィードバックに基づく追加機能は別の要求。

## RQ1 木の探索

- `m3e_get(kind="state")` は起点と、その下にある node を parent edge の兄弟順で返す。子方向への parent edge の本数を `depth` とする。非負整数で、既定（省略）は無限。0 は起点のみ。
- 起点の scope を深さ 0 とし、辿る parent edge が載る scope を切り替えるたびに `scope_depth` が 1 増える。起点自身は既定の範囲に含む。子 scope の root が現在の scope に現れる場合、その node は入口として含め、scope 境界の累計が上限を超えるときだけ、子 scope に載る parent edge の先を範囲から外す。同じ root の下で現在の scope に載る別の parent edge は辿る。
- `scope_depth` は非負整数で既定は 0。明示値 `"all"` を従来の全境界探索に用いる。二つの深さはそれぞれ起点から数え、どちらかを超える枝は探索しない。map は root scope、scope はその root、通常 node はその parent edge が載る scope を起点とする。
- `stop_at_collapsed: true` では保存済みの折り畳み状態を探索に適用する。折り畳まれた node 自身を含め、その下の parent edge は探索しない。起点でも同じ条件を適用する。既定値は `false`。絞り込んだ範囲でページと子の一覧・件数を算出し、relation edge は両端が範囲内にあるものを返す。明示された `true` と `false` 以外の値は拒否する。
- 探索は alias 自身の子にも進み、参照先は展開しない。parent edge だけで探索し、取得範囲の兄弟順、parent edge のラベル、子 scope の入口、再指定できる参照、revision、ページ継続の情報を残す。子の一覧・件数も探索範囲内とする。整形用の relation edge は両端が探索範囲にあるものを表示する。明示の JSON は既存の relation edge（少なくとも片端が探索範囲にあるもの）と付属データの契約を維持する。検索・部分木コピー・参加時の要約・変更検知の範囲は従来の契約を使う。
- node 消失検査の全子孫取得、既存の JSON Resource と機械処理を確認する。検査は `scope_depth: "all"` を明示して以前と同じ比較範囲を維持する。MCP で JSON が必要な呼び出しは `format: "json"` を使い、従来の詳細応答が必要なら `properties: "all"` も指定する。JSON Resource は従来の範囲を維持するため `scope_depth: "all"` とする。ページを結合するときは revision を照合し、更新が挟まったときは前のページと混ぜず取り直す。node 消失検査は revision の変化を失敗として扱う。
- 検証。子 scope の入口、同じ面に残る兄弟、2 段の scope 境界、`depth: 0/1/2`、各オプションの積、`"all"`、alias、範囲の異なる relation edge、ページ継続、不正な入力を確認する。両方を省略すると起点の scope の全ての深さを辿り、子 scope の入口まで返す。境界の先を探索してから除く実装にしない。

## RQ2 応答形式と Mindmap Format の昇格

- 公開 MCP の `m3e_get(kind="state")` は省略時に MF-T（TOON）を返す。`format` で `MF-T`、`MF-L`、`MF-MM`、`MF-ME`、`MF-MS`、`json` を指定できる。`MF-M` は Mermaid のファミリー名で、MCP の木では `MF-MM` を選ぶ。形式は表示するデータを新たに推定しない。その他の値や、state 以外に渡された探索・形式引数は明示的に拒否する。
- 同じ探索順と offset を用いる。プロパティ選択でページの構造と継続位置は変わらない。選択した頁の応答上限超過時は理由付きで失敗する。従来の詳細 JSON 応答は実際に消費した位置を返す。TOON テキストを MCP の `content` に置き、`structuredContent` には`ok`、`format`、`target`、revision、件数、継続位置と、参加中の場合の context 情報だけを返す。モデルに同じ node 情報を JSON で重ねない。明示の `json` では従来の構造化データを返す。MCP Resource と内部の JSON 経路は構造化形式を維持する。
- MF-T は既存の TOON エンコーダーで生成する。map の識別子と各 node の元の識別子はページ内に一度ずつ載せる。元の識別子は `ids` の `n1`、`n2` などの短い参照へ割り当て、parent edge は兄弟順を保持する `tree` の文字列 `n1->n2` で表す。map の root 自体は短い参照 `m` を使う。scope の入口と relation edge は別の欄で区別する。正規 URI は map、元の識別子、対象の種別から復元できる。
- `properties` は返すプロパティ名の配列。既定の MF 形式は `text` だけを返す。指定値が空配列なら構造と参照のみを返す。未指定の `node_type`、本文以外の詳細、属性、URL、確度、折りたたみ、edge ラベルや relation edge の属性は省く。要求された値の空文字や既定値は実値として保持する。不正なプロパティ名は拒否する。公開 MCP の明示の JSON も同じ選択を反映する。従来の詳細応答と scope 付属データは `format: "json", properties: "all"` で選ぶ。既存 JSON Resource はこの指定で読む。
- LLM 向けの構造化メタデータには node と edge の本文を重複させない。本文を選んでいない MF 表示では短い参照を表示名として使う。図やテキストの木で表せないプロパティが指定された場合は、MF-T または JSON で取得できることを案内する。出力頁を替えたときは、その頁の対応表を用いる。
- ページの途中からでも、そのページに含まれる親参照と子の関係が分かる。返却範囲と切り詰めの有無は形式ごとに黙って変えない。階層用の MF-L / MF-MM は parent edge、MF-ME は edge ラベル、MF-MS は scope 境界を主に表す。
- 製品仕様を `docs/03_Spec/Mindmap_Format.md` に置く。既存の形式コード一覧、MF-T、MF-L、Mermaid の各形式、`p/d/n/w/b/qr/qa/ql/nl/lang/o` と `= / ~` の意味を掲載する。人が成果物を指定する MF の `d=2` と、MCP の探索深度の既定値は適用する導線が異なる。MF-SEQ / MF-CLS / MF-ER は対象の意味が明示された場合の成果物形式として仕様化する。MCP の木から時系列や型を推定しない。`o=m` の書き込みは既存の権限・操作経路で扱う。
- 検証。製品仕様に全形式コード・指定子と MCP の二つの既定値が載っていることを照合する。実際の MCP クライアントから形式省略で TOON を取得し、復号して node と edge が元の値と一致することを確認。異なる形式、JSON 機械経路、特殊文字、ページ継続、狭い探索範囲、大きい付属データを含む例で検証する。提示された core → DB / script では元の ID が 1 回ずつ、parent edge が短い参照で 2 本出る。既定で本文のみ、`properties: []` で構造のみ、明示指定では指定した値だけを確認する。

## RQ3 読み取り専用 Cypher

- `m3e_cypher` を独立した MCP ツールとして公開する。引数は `query`、型付き値を渡す `params`、必要なら `minSeq` と `format`。Neo4j への読み取りを実行し、列・行と切り詰め有無を返す。既定の結果本文は TOON、明示の `json` も提供する。
- 同一 workspace の読み取りを許された working store（remote ではその workspace の store）に限定する。confirmed、write-back の基点、他 workspace、非公開の内部レコードは対象外。クライアントが指定した store 名や自身で書いた条件を認可に使わない。サーバーは、実行する全パターンと結果が範囲内と保証できる条件を持つ。
- 初回は単一の MATCH・任意の WHERE・RETURN からなる読み取りの構文を列挙し、それ以外は型付きエラーにする。最低限、map をまたぐ node の検索と長さを指定できる経路検索を Neo4j の Cypher として実行する。経路を辿る場合は途中の全 node と connection にも同じ store 制約を適用する。公開対象は map、node、scope、connection と、公表した属性に限る。parent edge は Neo4j の SOURCE と TARGET の組であり、経路長はこの組を 1 と数える。単一文とし、書き込み、管理文、処理の呼び出し、外部入力、別 database、検査範囲外の副問い合わせを拒否する。実行時間・行数・応答バイト数の上限をサーバーで強制する。通常の読み取りと同様、Neo4j が応答せず、指定した seq に到達できない場合は理由が分かる失敗とする。
- 認可できない場合は拒否する。複数 store が同じ Neo4j database 内にあるため、ドライバーの read モード、EXPLAIN、または `$store` の注入だけでは分離条件を満たさない。既存権限を変えずに、サーバー側で範囲を強制する。既存の Neo4j 用パーサーで対応構文を判定し、ユーザー文を無加工で実行経路に渡さず、検証済みの構文から制約付きの問い合わせを作る。対応構文の拡張は検証を伴う。問い合わせ前後で active store が入れ替わった場合は結果を破棄する。
- 検証。使い捨て Neo4j に working、confirmed、別 workspace の識別可能な実データを入れ、通常の MCP 接続から両方の利用例を実行する。結果の範囲、操作拒否、行・サイズ制限、Neo4j 不通時を確認する。store の上書き、別 store を通って戻る経路、制約外の副問い合わせ、複数文、内部レコードの指定、書き込み・管理・外部入力を拒否するケースを含める。検査対象を繰り返し検索して照合するテストでは、期待値を独立した fixture の明示データから定義する。
