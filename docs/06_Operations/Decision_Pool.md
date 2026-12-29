# Decision Pool

会話や作業中に出た判断を、正式文書に昇格する前にためる場所。
新しい項目を上に追加する。

---

## 2026-12-30-009

- DA1 あかげふの指定（2026-12-30）「すべてについて、実装をする、または既存の公開されている実装やソフトをいかに連携させるかについて考慮してください」「単発のツールとして書き散らすのではなく、統合して実装の複雑度を下げる上での提案も含めてください」「どのようにすれば共通化できるか考慮してください」
- DA2 対象は今回の GUI 改善候補 25 件。すべてについて、既存実装を生かす方法、公開ソフトとの連携、M3E 側に残る実装を検討し、複数の候補で処理を共通化する案を示す。
- KA1 個々の機能の採否、依存の追加と実装順は未決。記録者の Codex は、同じデータを複数の表示から読めるところを先に共通化する案を推奨する。[25 件の検討結果](../ideas/261230_gui_integration.md)

## 2026-12-30-008

- Date: 2026-12-30
- Topic: 分類が持つプロパティ（真偽値・整数）を整理する
- Status: あかげふの希望。プロパティの一覧と保存の形は、記録者の Claude の推奨で未確定。実装は未着手。
- あかげふの言葉: 「M3Eのプロパティ(bool、整数)として考えられるものを整理したい」「例えば選択肢がそれ以上増えないこと、直交しているか、default(misc)を許すか」「あとanchorか否か、だ」「こんなもんかな」
- 読み取れる方向: 親 node とその子（選択肢）の集まり、および [factor tree](#2026-12-30-002) の因子どうしについて、真偽値か整数で表せる性質を決めて持たせる。
- 記録者の Claude の推奨（ここでの「分類」は、親 node とその子の集まりを指す作業用の呼び名）:
  - **宣言するプロパティ。** 分類ごとに、閉じている（子がこれ以上増えない）、残余の子（misc）を許す、子の順序に意味がある、の 3 つの真偽値と、1 つの対象が選ぶ子の数の下限・上限の 2 つの整数。
  - **排他と網羅は独立のプロパティにしない。** 排他は上限 1、必須は下限 1 で表す。下限 1 かつ残余の子なしは、子が対象の全体を覆うという主張になる。
  - **直交は因子の組の性質。** 「使えない組」（[2026-12-30-002](#2026-12-30-002)）が 0 個であることとして構造から求め、宣言は「使えない組を作らせない」という制約としてだけ持つ。
  - **anchor か否かは node ごとの真偽値。** anchor は、子を括るためにある node で、それ自体は選択肢にならない（[2026-12-21-002 の Source](#2026-12-21-002) にある 2026-11-25 の「"anchor"の役割を情報として持つ」と同じ意味、という記録者の読み）。factor tree では因子の名前の node（Device）が anchor、値の node（Mac）は anchor でない。展開木は anchor を落として値だけを並べる。分類のプロパティ（閉じている、残余の子、順序、選ぶ数）は anchor に付ける。保存は既存の `m3e:synthetic` の値 `anchor`（[Data_Model.md](../03_Spec/Data_Model.md)）と揃えるかを確かめてから決める。
  - **構造から求める量は保存しない。** 子の数、選択肢の総数（因子ごとの子の数の積）、使えない組の数。
- 未決:
  - question: プロパティを持つのは親 node か、親 node と scope の組か。推奨: 親 node と scope の組。同じ node の子は scope ごとに別に持てるため。
  - question: 宣言に反する編集（閉じた分類への子の追加など）を拒否するか、警告にとどめるか。推奨: 警告にとどめ、宣言を外す操作を同じ場所に出す。
  - question: 範囲を分類に限るか、node・edge・scope の全般に広げるか。
- Source: 2026-12-30 あかげふ（上記の言葉）

## 2026-12-30-007

- Date: 2026-12-30
- Topic: M3E のダークの配色
- Status: あかげふが決定。各役割の色の値は、記録者の Claude が決めた。
- Decision: **ダークは紺を地にする。** 紺・今の色・無彩色の 3 案を同じ map の画面で見比べて選んだ。
- 記録者の Claude が決めたこと:
  - 地と面は紺、文字と支えの線は明るいベージュ、操作中はマゼンタ、つながりと行き先はシアン。色の意味はライトと同じにし、テーマを切り替えても読み方が変わらないようにする。
  - 地図に保存された色と、会議・金額・画像のカードを明るい紙として描くことは変えない。
- 範囲: 通常 Beta まで。Final は変えない。
- Source: 2026-12-30 あかげふ「紺にする」（3 案の比較ページを見たうえでの、選択肢からの回答）
- Promoted: [Visual_Design_Guidelines.md](../04_Architecture/Visual_Design_Guidelines.md) の「色の考え方」

## 2026-12-30-006

- Date: 2026-12-30
- Topic: Alloy による操作のモデル化の出発点
- Source: あかげふ「モデル化を、この一覧を起点にする」（「M3E 操作の分子：Before / After 一覧」を確認した会話での発言）
- Decision: [pstack と Alloy の導入](#2026-12-30-004)にあたり、12 月 26 日の一覧（`git show b15b2b37:output/m3e-operation-molecules.html` で取得）の操作前後、逆操作、触る範囲、原子への展開、複数選択の例を起点にする。
- 記録者の推奨: [操作の代数の要件](../../.kiro/specs/rapid-persistence-redesign/operation-algebra-requirements.md)と照合し、一覧内の未決の案と現行の決定を分ける。モデル化の対象にしたことだけで実装や保存形式の変更を決めない。

## 2026-12-30-005

- Date: 2026-12-30
- Topic: M3E の GUI 全体を Figma で作り、MCP を導入する
- Source: あかげふ「FigmaでGUI関係を全部作ってください」「MCPの導入および体系的な整理も行ってください」
- Decision: 今回の GUI 設計の作成先は Figma。GUI 全体を体系的に整理し、MCP で扱えるようにする。
- 記録者の推奨: 開発 map の front にある viewer と action を基準に、画面・部品・操作・遷移を対応づける。現行の Beta と提案中の画面を区別する。
- 未決: 今後の全案件での設計ツールの統一。今回の作成に製品の画面変更は含めない。

## 2026-12-30-004

- Date: 2026-12-30
- Topic: M3E の開発に pstack と Alloy を導入する
- Source: あかげふ「pstack, Alloy導入して作業しろや」
- Decision: pstack と Alloy を導入し、M3E の実作業で使う。
- 記録者の推奨: 最初の対象を木の並行編集とする。pstack で検証すべき主張を絞り、Alloy で操作列を探索し、同じ操作を Beta の確定処理に通す。
- 未決: 適用を必須にする変更の範囲。Kiro の適用条件や保存・同期の意味の変更は含まない。

## 2026-12-30-003

- Date: 2026-12-30
- Topic: 展開木を category chain から素早く編集する
- Status: 方向はあかげふの希望。操作と保存の形は、記録者の Claude の推奨で未確定。実装は未着手。
- あかげふの言葉: 「展開木をcategory chainからパパっと編集できるといいよね」
- 読み取れる方向: category chain を操作すると、[展開木](#2026-12-30-002)がそれに合わせて変わる。
- 記録者の Claude の推奨:
  - **操作。** chain の項を並べ替えると因子の順序が変わる。項を外すとその因子をまとめ、足すとその因子で分ける。どれも表示の変更で、factor tree は変えない。
  - **node の同一性。** 展開木の node は、根からの道ではなく「因子 = 値」の集合で決める。例えば {Device = Mac, AI agent = Codex} は、どちらの展開木でも同じもの。組に付けた内容は、並べ替えても失われない。
  - **保存。** 保存するのは factor tree と、内容を付けた組・使えない組だけ。展開木は毎回生成し、因子の順序は ViewState とする。
  - **置き場。** 常設の欄を作らない決定（[2026-12-28-001](#2026-12-28-001)）に従い、factor tree の根の右クリックのメニューから開き、編集する間だけ chain を出す。
  - **`j` / `k` との関係。** `j` / `k` は chain の上の移動、chain の編集は chain 自体の変更として分ける。
- 未決:
  - question: 展開木の途中の node（例: Codex の下の Mac）を消したときの意味。推奨: その組だけを「使えない組」にする。因子の値そのものを消すのは factor tree で行う。
- Source: 2026-12-30 あかげふ（上記の言葉）

## 2026-12-30-002

- Date: 2026-12-30
- Topic: 用語「factor tree」と「展開木」
- Status: 名前はあかげふが決定。定義の文と帰結は、会話をもとにした記録者の Claude の整理（下記）。
- Decision:
  - **互いに独立な因子（factor）の名前の下に、その値を並べた木を「factor tree」と呼ぶ。** 例は、委任 >「Device」>「Mac」のような木。
  - **factor tree の因子の順序を 1 つ決めて展開した木を「展開木」と呼ぶ。**
- 例（AI agent への作業委任）:
  - factor tree: 委任の下に Device（Mac, Windows）と AI agent（Claude, Codex, Grok）が並ぶ。category chain は「委任 > 因子 > 値」。
  - 展開木: 「委任 > Device > AI agent」と「委任 > AI agent > Device」の 2 本。葉は値の組で、どちらも同じ 6 個。
- 記録者の Claude の整理:
  - 1 つの選択肢は、factor tree の各因子から値を 1 つずつ選んだ組である。選択肢の全体は因子の直積になる。
  - 使えない組や組ごとの相性は factor tree には書けないので、組についての情報として別に持つ。
- 未決:
  - 展開木の切り替えは、[2026-12-30-003](#2026-12-30-003) で扱う。
- Why: あかげふの理由は「概念を因数分解してる感じがする」。候補の facet tree は、M3E で facet を「プロジェクト観点」の意味に使っているため、選んでいれば衝突していた。
- Source: 2026-12-30 あかげふ「"Device">"Mac"といったかんじの木0があるよね」「category chainがちがうよね」「木0をなんと呼ぶことにしよう？」「factor treeで決定する。概念を因数分解してる感じがするので」、展開した木の呼び名を問われて「展開木」
- Promoted: [Glossary.md](../00_Home/Glossary.md) §1 の factor tree と展開木

## 2026-12-30-001

- Date: 2026-12-30
- Topic: node の閲覧の統計を記録し、変更の判断に使う
- Status: あかげふの案。採否と実装は未定。
- あかげふの言葉: 「M3Eでnodeの統計値を出して、たとえば閲覧数が多いとかの情報を記録する、とかに使えそうよな？」「良く見られてるノードだから変更を控える、とか。agentのidを全記録するのは無駄だと思ってたから」
- 読み取れる方向: node ごとに閲覧の統計を持つ。閲覧した agent の ID を全件は記録しない。用途の例は、よく見られている node の変更を控えること。
- 未決と、記録者の Claude の推奨:
  - **数え方。** HyperLogLog（ID を残さずに、重複を除いた人数を推定する手法）が話題の発端。推奨は、日ごとの閲覧回数と最終閲覧日時から始め、重複を除いた人数が要るときに HyperLogLog を足すこと。
  - **閲覧の定義。** 推奨は、node を名指しして読んだときだけ数え、scope の一括取得に含まれただけの node は数えないこと。人間と AI agent は分けて数える。
  - **置き場。** 推奨は、map の本体と変更履歴の外に置くこと。閲覧で revision を進めない。
  - **使い方。** 推奨は、変更を禁止せず、変更の前に影響の大きさとして見せること。

## 2026-12-28-004

2026-12-28 あかげふ「なんでしりとり専用とかにすんの？」

[Agent Network](#2026-12-27-002) は、任意の作業で agent 間の通信を観測するための表示とする。しりとりは動作確認の一例。参加人数、手番、定型文、特定の話題を表示や観測の前提にしない。

具体的な表示は未指定。記録者の推奨は、[既存のアイコンと通信グラフ](#2026-12-27-004) に送信元、宛先、内容、時刻、観測できた通信の状態を示すこと。

## 2026-12-28-003

- Date: 2026-12-28
- Topic: エッジにも、詳細情報と、実体化（reification）を作る
- Status: あかげふが指定。形と画面の細部は、記録者の Claude の推奨（下記）のとおりに実装する。違っていれば直す。
- Decision:
  - node の details をホバーで表示する機能（[2026-12-27-016](#2026-12-27-016)）に続けて、エッジにも詳細情報を持たせ、エッジを実体化できるようにする。
- 記録者の Claude の推奨:
  - **対象。** node どうしを結ぶエッジ（relation edge）とする。2026-12-27-012 で「リレーション」の正しい用語を「エッジ」と決めたので、あかげふの言う「edge」をこれと読んだ。親子の線（parent edge）は、この段階に含めない。
  - **詳細情報の置き場と表示。** エッジの組み込みの attribute `m3e:details` に置く（issue #116 の実装のとおり）。線かラベルにポインタを置くと、node と同じ枠に、同じ時間で出す。詳細情報を持つエッジには、node と同じ印を付ける。
  - **実体化。** エッジを代表する node を 1 つ作り、エッジからその node を参照する。図の上のエッジは、別の面にある実体化 node への参照窓になる（2026-10-17 の構想のとおりで、alias が実体を指すのと同じ向き）。参照は、エッジの拡張 `m3e:relationEdge:reified` の欄 `node` に持つ。保存の形式は変えない。
  - **正本の分担。** 実体化したあとの詳細情報は、実体化 node の `details` だけに置く。実体化するときにエッジの `m3e:details` を移し、両方には持たない。線を描くのに使う値（両端、relationType、label、向き、線種、色、port、そのほかの attribute）はエッジに残す。詳しい話題は、実体化 node の子に置く。
  - **消したとき。** エッジを消しても、実体化 node とその子は消さない。実体化 node を消すと、そのエッジは実体化していないものとして扱い、もう一度実体化できる。
  - **置き場。** 図を変えないために、実体化 node は、いまの面の隣に作る面「〈面の名前〉のエッジ」に置く。参照は ID なので、あとでどこへ移してもよい。
  - **行き来。** エッジの右クリックのメニューから実体化 node へ、実体化 node の右クリックのメニューから元のエッジへ移れる。
  - AI agent は MCP で、詳細情報の読み書きと実体化を行える。
- 追記（2026-12-29、記録者の Claude の判断）: エッジの印は、node の当たり範囲・node の印・Lane の見出し・ラベル・ほかの印と重ならない場所にだけ置く。最初はラベルの左（ラベルが無ければ線の中ほどの上）を試し、塞がっていれば線の上を中ほどから端へ順に探す。空きが無いエッジには印を置かず、線とラベルのホバーで読む。理由: node の当たり範囲は描かれた箱より広く、そこに重なった印は、指しても node の説明が出てしまうため。規則は [Render_Pipeline §8](../03_Spec/Render_Pipeline.md#8-details-のホバープレビュー)。
- 関連: 構想 [Lane view と relation edge の関係の実体化](../ideas/261017_lane_view_graphlink_reification.md)、issue #116。
- Source: 2026-12-28 あかげふ「あとedgeたちにもreification、詳細情報を作る」

## 2026-12-28-002

2026-12-28 あかげふ「画面だけ見て状況が分かる状態を目指して」

Agent Network では、画面を見た時点で[作業の種類を問わず](#2026-12-28-004)通信の状況が分かることを目標とする。[既存のアイコンと通信の表示を使う決定](#2026-12-27-004)に従う。

具体的な表示内容は未指定。記録者の推奨は、途中から見ても、誰が誰に何を伝え、どこまで進んだかを、履歴を開かずに読めるようにすること。観測できていないことは推測で補わない。

## 2026-12-28-001

- Date: 2026-12-28
- Topic: 常設の欄を作らず、ノードの追加などの編集操作はノードの右クリックのメニューで行う
- Status: あかげふが指定。メニューの中身とスライダーの置き場所は、記録者の Claude の推奨（下記）のとおりに実装する。違っていれば直す。
- Decision:
  - **常設の欄を作らない。** Disperse の常設欄（`ScatterToolbar`）を無くす。
  - **ノードの追加などの編集操作は、ノードの右クリックのメニューで行う。** これは「開発」map の front の整理で、Panel の actions に書かれた「選択対象に対して、子の追加などの編集操作を行う」に当たる。
  - 2026-12-27-011 の Open の 2 点は、これで決まる。
- 実装の中身（記録者の Claude の推奨）:
  - ノードの右クリックのメニュー（すべての surface で同じ）: 子ノードを追加・ここから線を引く・色を変える・折り畳み・展開（子があるとき）・削除。今あるパスのコピーと scope の Lock は残す。
  - Disperse で何も無い所の右クリック: ここにノードを追加。
  - Disperse で edge の右クリック: 色を変える・削除。
  - 常設欄にしか無かった Repel と Length のスライダーは、Progressive Navigation の Disperse に、それぞれ 3 段の選択肢（反発: 弱い・標準・強い、辺の長さ: 短い・標準・長い）として移す。
  - キー（v・e・c・d・a・Esc）はそのまま残す。
- Why: Disperse の常設欄は、2026-05-21 の commit `367b1eb8` で旧 viewer の toolbar として作られ、2026-06-07 の `5157eea7` で今の workbench に移された。そのとき、Progressive Navigation と同じ道具を二重に出す形のまま残った。編集操作は選択したものに対する操作であり、そのノードのメニューに置けば、常に出しておく欄は要らない。
- Source: 2026-12-28 あかげふ「ノードの右クリックのメニューでノードを追加するとかやればいい話で、常設する欄を作る意味が全く理解できない」

## 2026-12-27-016

- Date: 2026-12-27
- Topic: details がある node は、ホバーで details を表示する
- Status: あかげふが指定。表示の細部は記録者の Claude の推奨で実装した。2026-12-28 に、本流への取り込みと通常の Beta への反映をあかげふが承認した（「はい」）。
- Decision:
  - node に `details` がある場合は、それを表示する機能を付け加える。
- 表示の細部（記録者の Claude の推奨）:
  - 今のホバー表示（400 ミリ秒で開き、300 ミリ秒で閉じ、クリックで固定する）を使う。`markdown:true` の指定は要らない。
  - `details` とローカルの Markdown ファイルの両方がある node では、`details` を先に出し、ファイルは「文書を開く」で同じ枠に出す。
  - `details` がある node の端に、小さな印を出す。
- Why: Akaghef-System の全体構成図の HTML は、node と edge のホバーで説明を出す。M3E のホバー表示は、ローカルの Markdown ファイルを指す node でそのファイルの中身を出すだけで、`details` を出さなかった。
- Source: 2026-12-27 あかげふ「機能を付け加える。detailがある場合はそれが表示されるようにしたい。」
- この決定の記録は作業枝にだけあり、本流に無かった。2026-12-28 に本流へ戻した。作業は issue #114。

## 2026-12-27-015

- Date: 2026-12-27
- Topic: scope を単位に読み込む場合の、キャッシュと、関連の高い scope の先読み
- Status: あかげふが対策の案を提示。採否と細部は未決。読込みの単位を scope に改めるか（2026-12-27-010 の未決）と一緒に決める。
- Decision:
  - 案: scope を単位にすると開くのに時間がかかるので、あらかじめキャッシュしておき、関連性の高いものは事前に読み込んでおく。
- 記録者の Claude の推奨（決めるのはあかげふ）:
  - 読込みの単位を scope に改め、server のメモリに、上限つきの scope のキャッシュ（LRU）を置く。
  - 先読みは、待ち受けを始めた後に裏で行う。順は、前回開いていた scope、開いている scope の親と子の scope、最近よく開く scope とする。件数と量に上限を置き、利用者の要求を常に優先する。
  - ディスクにはキャッシュを置かない。Neo4j の page cache と役割が重なり、無効化の対象が増えるため。
  - 常駐の指定は、キャッシュから追い出さない scope の指定（pin）として残す。
  - 2026-12-27-010 で決めた「最初はメモリから下ろさない」は、上限つきのキャッシュに改める。100 万 node では、下ろさないと使うほどメモリが増えるため。
- 設計: [map 単位の読込みの設計](../../.kiro/specs/rapid-persistence-redesign/map-residency-design.md) の 9 節
- Source: 2026-12-27 あかげふ「スコープ単位にしてしまうと起動に時間がかかるため、あらかじめキャッシュしておいて、関連性が高いものに関しては事前に読み込んでおく対策が考えられるが、どうか？」

## 2026-12-27-014

- Date: 2026-12-27
- Topic: M3E の色味と、色の値の置き場所
- Status: light の配色と、直書きをやめることは、あかげふが指示。dark の色味は [2026-12-30-007](#2026-12-30-007) で決定。
- Decision:
  - **M3E の色味と風合いを、Swingby デザインシステムに合わせる。** 使う組は青赤系（紺・マゼンタ・シアン・ベージュ）とした。組の選択は記録者の Claude による。
  - **色の値を CSS や描画コードに直接書かない。** 色は「何のための色か」という役割の名前で参照し、値は 1 つの表だけが持つ。
- 記録者の Claude が決めたこと: 紺は文字と構造、マゼンタはいま操作しているもの、シアンはつながりと行き先、ベージュは地と支えに使う。状態の色は、色の意味規約の 7 色に合わせる。地図に保存された色（node や relation edge に付けた色、ペンの色）は変えない。
- 未決:
  - question: 書体を、デザインシステムの BIZ UDPGothic に合わせるか。node の幅が変わり、書体の入手が要るため、今回は変えていない。
- Source: 2026-12-27 あかげふ「Swingby design systemに従って、M3Eの色味、風合いを変える」「直書きをやめて、思想とかで統一感のあるコードにしてください」「ダークモードに関しては、ちょっとまだ色味に関する意見がわからないので迷っている」
- Promoted: [Visual_Design_Guidelines.md](../04_Architecture/Visual_Design_Guidelines.md) の Source of Truth

## 2026-12-27-013

- Date: 2026-12-27
- Topic: 用語「category chain」
- Status: あかげふが決定。level の向きと「>」の向きの対応は、記録者の Claude の読み（下記）。
- Decision:
  - **M3E の 3D ビューの表示を、カテゴリごとにチェインで表したものを「category chain」と呼ぶ。** 例は、生物の分類の「界 > 門 > 綱」のような列。
  - **category chain は、Concreteness Axis の level を並べた列である。** 「3D ビュー」は Concreteness Axis（通常の map を level 0 とする仮想 z 軸）の表示を指す。列の各項は 1 つの level に当たる。
- 向きの読み（記録者の Claude）: 「>」の左が大きい区分、右がその中の区分である。Concreteness Axis では負の level ほど scope をまとめた表示になるので、左が負の側、右が正の側に当たる。
- 未決:
  - question: 先祖 chain（ある node から root までの親の列）との違い。推奨: 先祖 chain は 1 つの level の中の node の列、category chain は level の列として区別する。
- Why: この列を指す用語が M3E の用語集・Decision Pool・仕様のどこにも無かった。Claude が近い既存の用語（Concreteness Axis・先祖 chain・Lane・Progressive Navigation）を挙げ、あかげふが新しい用語として決めた。
- Source: 2026-12-27 あかげふ「M3Eの3Dビューにおける表示をカテゴリごとにチェインで表したものを、用語として何て言う？」「category chainと決定する。界>門>こう　みたいな」（「こう」は「綱」と読んだ）、Claude の「『3D ビュー』は Concreteness Axis のことですか？」に対して「そう」「category chain を Concreteness Axis の level の列として定義を確定する」
- Promoted: [Glossary.md](../00_Home/Glossary.md) §1 の category chain、[Concreteness_Axis.md](../03_Spec/Concreteness_Axis.md) の冒頭

## 2026-12-27-012

- Date: 2026-12-27
- Topic: 本流と食い違っていた 7 本のブランチの扱いと、Inspector の初期非表示のテスト
- Status: あかげふが指定。読みを加えた箇所は、各項にそう書いた。
- Decision:
  - **生の HTML の保持は非推奨とし、禁止しない。** セキュリティ上の考慮である。2026-11-27-002 の「生の HTML を置いてよい」を、「置けるが勧めない」に改める。対象のブランチは `codex/html-node-types`、作業は issue #123。
  - **Network 風の表示は、まだ決めない。** レビュー用のページを作り、見た目を並べて比べてから決める。対象のブランチは `codex/ot-style-agents`。
  - **用語を GraphLink へ揃えた変更は消す。** 対象のブランチは `codex/scope-terminology`。
  - **「リレーション」の正しい用語は「エッジ」である。** 記録者の Claude の読み: 本流の文書とコードにある「relation edge」「リレーション」という呼び方を「エッジ（edge）」に改める、という意味。parent edge と区別する必要がある箇所の書き方は、置き換えの作業で決める。
  - **進行ボードは、ORRERY Telemetry のシステムと合わせて実装する。** 単独では進めない。対象のブランチは `codex/orchestration-board-seam`。
  - **Inspector は初めから閉じておく。** それで落ちるテストは、テストの手順がおかしい。Inspector を開く操作を、検証の手順に加える。作業は issue #111。
- Why: 2026-12-27 の worktree の整理で、7 本のブランチが本流と食い違っていた。Claude がその一覧を示し、あかげふが 1 本ずつ扱いを指定した。Inspector は、Claude が「1 行の変更でテストが 55 本落ちるので小さな変更ではない」として戻していた。
- Source: 2026-12-27 あかげふ「生のHTMLの保持に関しては非推奨に格下げし、禁止とはしない」「これはセキュリティ的な考慮事項である」「ネットワーク風の表示に関しては、レビュー用のページを作ってサイトの見た目を比較しないと決められない」「グラフリンクへ揃えた部分に関しては消す」「リレーションはエッジが正しい用語」「進行ボードに関しては、オーレリテレメトリーのシステムと合わせて実装していく必要がある」（「オーレリテレメトリー」は音声入力で、ORRERY Telemetry の意と記録者の Claude が読んだ）「Inspectorの初期非表示でテストが落ちるのはテストの仕方がおかしい」「Inspectorを開くという操作をテストの検証手順に加えればいいだけの話」

## 2026-12-27-011

- Date: 2026-12-27
- Topic: 「Add Node」のような編集操作のボタンを常に出すことを禁止し、GUI は「開発」map の整理に従う
- Status: あかげふが指定。どこまでを「Add Node のような」ボタンとするかの線引きは、記録者の Claude の読み（下記）。
- Decision:
  - **「Add Node」のようなボタンは全面禁止とする。**
  - **GUI は、M3E の「開発」map にある整理に従う。** 正本は front ノード（`m3e://maps/map_BG9BZP6NRDTEH1JYNDFGS6S3T5/nodes/n_1792114117819_ro2juq`）の下の 2 つの scope である。
    - viewer: window > tab の下に、Panel（inspector・actions・detail・minimap・legends・home・colab・zoom・chat・player・annotation・Conflict・shortcuts）、surface、viewport、Pane、dialog、modal、popup を置く。Panel の actions の意味は「選択対象に対して、子の追加などの編集操作を行う」。
    - action: Menu の下の Progressive Navigation に、Board・View と、Scatter・Mindmap・Annotation・Panel の道具をまとめる。親を押すと子が出る（1 UI = 1 click）。
  - **2026-12-25-004（Disperse の操作欄を常に見せる）を取り消す。** これは監督の Claude のレビューで、上の整理に反していた。
- 線引き（記録者の Claude の読み）: 「Add Node のような」ボタンとは、選択とは関係なく画面に常に出ていて、押すと node・edge の追加、接続、色付け、削除などの編集の状態に切り替わるボタンを指す。Disperse の常設欄の Normal・Add Node・Add Edge・Colorize・Delete の 5 つがこれに当たる。これらの操作は、キー（v・e・c・d・Esc）と、選択したものに対する操作（Panel の actions）で行う。同じ操作は、2026-10-22 の commit `f70e9240` で Progressive Navigation の Disperse から「置き場所の誤り」として外し、テスト `beta/tests/visual/workbench_progressive_nav.spec.js` もそれが無いことを確かめている。常設欄にだけ残っていた。
- Why: Disperse の常設欄は、Progressive Navigation と同じ道具を二重に出していた。そのうえ、Progressive Navigation から外した編集操作のボタンも残していた。2026-12-25 に Codex がこの欄の道具を畳んだが、監督の Claude は「依頼の範囲の外」として常に見せる形に戻し、2026-12-25-004 に記録した。GUI の整理は map の中にしか無かった。repository の規則（`AGENTS.md`）からも仕様からも参照されていなかったので、viewer を直す AI agent はそれを読まなかった。
- Open（Claude の推奨）:
  - 常設欄の残りも、Progressive Navigation の Disperse と重なっている（Force・Circular・近傍の強調・Animate・Reflow、Repel と Length の 2 本のスライダー）。推奨: 常設欄そのものを無くし、2 本のスライダーを Progressive Navigation の Disperse に移す。
  - 「折り畳み・展開」も選択したものに対する操作で、同じ種類に当たる。ただし Disperse ではこのボタンのほかに入口が無い。推奨: Disperse でもキーで折り畳めるようにしてから、ボタンを外す。
- Resolved: Open の 2 点は 2026-12-28-001 で決まった（常設欄を無くし、折り畳み・展開はノードの右クリックのメニューに移す）。
- Promoted: [../../AGENTS.md](../../AGENTS.md) の GUI Design Order
- Source: 2026-12-27 あかげふ「[Add Node]のようなクソボタンは前面禁止とする。イライラする。」「過去にGUIについてM3E上で整理したものがあり、それが全然守られていない」（「前面禁止」は「全面禁止」の意と記録者の Claude が読んだ）

## 2026-12-27-010

- Date: 2026-12-27
- Topic: 日常的に使う map（`ROOT`）は server に常駐させ、それ以外の map は必要になったときに読み込む
- Status: あかげふが指定。細部の 4 点も同日に決定。設計は [map 単位の読込みの設計](../../.kiro/specs/rapid-persistence-redesign/map-residency-design.md)、実装はその後。
- Decision:
  - **常駐する map と、必要に応じて読む map を分ける。** 日常的に使う `ROOT` の map は、既定で server のメモリに常駐させる。それ以外の map は、要求されたときに Neo4j から読み込む。
  - **起動時に workspace の全 map を読み込むことはやめる。** これは [同期の原則](../../.kiro/specs/rapid-persistence-redesign/sync-principles.md)（2026-11-25）の「通常の起動で workspace 全体をメモリに読み込まず、Neo4j から必要な範囲を問い合わせる」を、map の単位で具体化したものである。
- Why: 今の server は、待ち受けを始める前に workspace の全 record を読み込む。MacBook の Akaghef-personal（48 map、約 57,000 node）では、起動から待ち受けまで 11.8 秒かかり、開く map が小さくても同じだけ待つ。起動時間とメモリは workspace の大きさに比例して増え続ける。計測と該当箇所は [実装ログ](../../.kiro/specs/rapid-persistence-redesign/implementation-log.md) の 2026-12-27 の項目にある。
- 細部の決定（あかげふが 2026-12-27 に、記録者の Claude の推奨のとおりに決めた）:
  - **常駐する map の指定。** `ROOT` という名前をコードに書かず、workspace ごとに常駐する map を設定で指定する。Akaghef-personal では `ROOT` を指定する。
  - **常駐する map を読む時機。** server は先に待ち受けを始め、常駐する map を裏で読む。読み終わる前でも viewer のページと map の一覧は返す。
  - **メモリから下ろす時機。** 必要に応じて読んだ map は、最初は下ろさない（server を止めるまで保持する）。メモリが問題になった時点で、使われていない map から下ろす仕組みを足す。
  - **local mode の confirmed store。** confirmed store には常駐する map を置かず、pull と rebase が触れる record だけを読む。
- 未決（2026-12-27 に追記）: 読込みの単位を map のままにするか、scope に改めるか。あかげふは同日「本当は 1M ノードクラスのデータを想定している」と述べた。この想定は仕様にすでにあり（量の要件 R22、record-schema の「数学の map は 100 万 node 規模を見込む」）、1 つの map が 100 万 node になる。記録者の Claude の見積りでは、100 万 node の map を丸ごとメモリに読み込むと store 1 つで約 5 GB になり、node の heap の上限（4.4 GB）を超えて起動できない。scope を単位にすれば、読出しは scope の大きさだけで決まる（最大の scope で 28〜69 ミリ秒）。評価は設計の 8 節。推奨: 単位を scope に改め、起動順の変更と起動の CPU profile だけを先に進める。
- Source: 2026-12-27 あかげふ「日常的に使う`ROOT`マップに関してはデフォルトで常駐しておくことにし、それ以外のマップに関しては必要に応じて読み込まれる仕組みにしたらどうだろうか」、細部の 4 点について「全部推奨で進める」

## 2026-12-27-009

- Date: 2026-12-27
- Topic: M3E の URL 仕様を破壊的に刷新し、安定運用版を `/m3e/viewer/...`、`beta` を `/m3e/beta/viewer/...` に固定する
- Status: あかげふが指定。実装・検証は issue #125 で追跡する。
- Decision:
  - **Path prefix で製品名と channel を統一する。** 安定運用版（`final`）の base path は `/m3e`、`beta` を使う時だけ `/m3e/beta` とする。API も同じ base path 配下（`/m3e/api/...`、`/m3e/beta/api/...`）にまとめ、ローカルと Tailscale Serve で同一のパス規則を使う。`validateM3eApiUrl` も base path 付き URL を扱えるように改める。
  - **viewer の明示。** Home は `/m3e/`（既定 `workspace`）または `/m3e/ws/{wsId}`、viewer は `/m3e/viewer/...` とし、安定運用版が M3E の viewer であることを URL に明示する（`beta` は `/m3e/beta/`、`/m3e/beta/viewer/...`）。
  - **対象階層はパス、一時的な表示状態だけ query parameter。** `.html` の露出と旧クエリ別名（`workspaceId`・`localMapId`・`scopeId`・`mode`・`linkMode` 等）を廃止する。
    - Viewer（`workspace` 明示）: `/m3e/viewer/ws/{wsId}/maps/{mapId}`、`/m3e/viewer/ws/{wsId}/maps/{mapId}/scopes/{scopeId}`
    - Viewer（既定 `workspace` 省略形、MCP URI と対称）: `/m3e/viewer/maps/{mapId}`、`/m3e/viewer/maps/{mapId}/scopes/{scopeId}`
    - 一時的な表示状態の query parameter: `?node={nodeId}`、`?surface=agent-network`、`?access=view` 等
  - **旧 URL からの移行互換。** 旧 `/viewer.html?...`、`/home.html?...` へのアクセスはサーバー側で HTTP 308 / 302 リダイレクトにより新 canonical URL へ転送する移行期間を設ける。アプリ内リンク・ランチャー・アドレスバー（`history.replaceState`）はすべて新 URL に統一する。
- Why: 従来の `http://localhost:38482/viewer.html?...` や `4173` は、URL を見ただけで M3E の viewer であることや `final` / `beta` の区別がつかず、`.html` 露出とクエリ別名の乱立も生じていた。`beta` は `beta` を使う時だけ意識し、安定運用版が M3E の viewer であることが明示される URL に揃えるため。
- Source: 2026-12-27 あかげふ「そもそもURLの仕様について、破壊的な仕様は変更検討しているのだがどうしようか。今のところ、betaはbetaを使う時だけ意識すればよくて、安定的に運用する版がM3Eのビューアであることが明示されているURLの方がいいと思うんだよね」「案1で仕様を固定し、Claude Codeをorchestrationして変更を実施して、検証まで行ってください」

## 2026-12-27-008

- Date: 2026-12-27
- Topic: Task node を入れて、時系列の並べ替えと重要度順の列挙をできるようにする
- Status: あかげふが指定。
- Decision:
  - M3E でタスクを取り扱うには、Task node の追加が要る。いまは、時系列で並べ替えることも、重要度の順に列挙することもできない。
  - これについて整理を行い、実装を進め、検証を行う。
  - 作業は、Task node の担当セッション（「専用NodeType作成」）で行う。依頼は 2026-12-27 に「261225全体整理」のセッションから送った。
- Why: あかげふが抱えている内容（Dominion ごとの目標、締切、判断待ち）を ROOT の map の `USER > Akaghef` に入れても、ふつうの node のままでは日付や重要度で並べられず、タスクとして扱えない。
- 未決だった 2 点（並べ替えと列挙に使う欄の持ち方、並べ替えを見せる場所）の答え。2026-12-27 に担当セッションの Claude が決めた設計で、あかげふの言葉ではない。仕様は [Task_Node.md](../03_Spec/Task_Node.md)、作業は issue #115:
  - 欄: 期限は `due`、重要度は `priority` で持つ。どちらも [Database_Spec.md](../03_Spec/Database_Spec.md) §10.5 の【決定】にある欄で、並べ替えのための欄も「緊急度」も足さない。
  - 見せる場所: 専用の画面は作らない。まとめの node に node type「タスクの一覧」（`m3e:nodeType:taskList`）を付けると、その下の Task が、何段下にあっても一つの順で並ぶ。期限順と重要度順は一覧の見出しで切り替え、選んだ順を map に保存する。木の順と親子は変えない。
  - 付け方: 選んだ node の Node Progressive Navigation の「Node type」から付ける。2026-12-27-011 に従い、常に出るボタンは置かない。
  - AI agent: MCP の `m3e_get(kind="tasks")` で、画面と同じ順に読む。
- 関連: 2026-12-20-002（Task node）、2026-12-20-003（カードと木の行き来）、2026-12-27-004（専用の画面を作らない）。
- Source: 2026-12-27 あかげふ「ビザ的にはタスクノードの追加がしないと取り扱いができないため、時系列にかざるソートとか重要度順に列挙するみたいなことができないので、それに関する整理を行うとともに、実装を進め、検証を行う必要がある」「それは別セッションで行うため、関連するセッションを特定した上でメッセージを送る」（「ビザ的」は音声入力の誤変換で、「M3E 的」の意と記録者の Claude が読んだ）
- Promoted: [Task_Node.md](../03_Spec/Task_Node.md)、[Database_Spec.md](../03_Spec/Database_Spec.md) §10.12

## 2026-12-27-007

- Date: 2026-12-27
- Topic: あかげふの決定は、言われた時点で有効とし、同じターンで本流の記録に入れる
- Status: あかげふが指定。
- Decision:
  - 決定は、言われた時点で有効である。「反映するかしないか」という段階は無い。
  - 聞いた AI agent は、同じターンのうちに、本流の Decision Pool に書いて commit する。issue、worktree、ブランチ、未コミットの変更に置かない。記録するか、本流に入れるかを、あかげふに尋ねない。
  - push は、あかげふが頼んだときだけ行う。2026-12-30 あかげふ「pushはおかしいから消す」。この項目には当初「commit し、push する」とあったが、push は記録者の Claude が足した手順で、下の Source のあかげふの言葉には無い。
  - issue にしてよいのは、決定を実装する作業だけである。
- Why: 2026-12-20〜25 の決定 13 件が、未コミットのまま退避ブランチに置かれ、本流に無かった。Claude はそれを見つけたあとも、本流に戻さずに issue #112 にし、「どれから片付けるか」とあかげふに尋ねた。決定が記録に無いので、あかげふは同じことを何度も言わされた。
- 実施: 同じ commit で 13 件を本流に戻した（2026-12-20-001〜004、2026-12-21-002、2026-12-21-004、2026-12-22-001、2026-12-23-001、2026-12-24-001〜003、2026-12-25-001〜002）。会議の画面に関わる 4 件（2026-12-22-002、2026-12-24-005、2026-12-25-007、2026-12-25-008）は、非公開の repository `akaghef/M3E-private` の `decisions/Decision_Pool_private.md` に記録した。番号は通しで、公開側で同じ番号を使わない。
- Source: 2026-12-27 あかげふ「決定を本流にもどすか戻さないか、って矛盾してるくね」「決定を反映するかしないか、ではなくて決定した時点でそうなるべきなんよ。そのせいで何度も同じことを言わせられ続ける」
- Promoted: [Worktree_Separation_Rules.md](./Worktree_Separation_Rules.md)、[../../AGENTS.md](../../AGENTS.md)

## 2026-12-27-006

- Date: 2026-12-27
- Topic: 依頼を GitHub Issues で管理し、worktree を依頼に従う使い捨てにする
- Status: あかげふが指定（台帳を GitHub Issues に置くこと、漏れを issue に起こすこと、公開できない分を非公開側に置くこと）。規則の細部は Claude の設計で、あかげふがその案を選んだ。
- Decision:
  - 依頼の台帳は GitHub Issues に置く。公開できる依頼は `akaghef/M3E`、公開しない依頼は `akaghef/M3E-private` に置く。
  - 依頼の単位は issue であり、worktree とブランチは issue に従う使い捨てにする。issue は、本流に入り、通常の Beta で確かめてから閉じる。
  - 小さなコード変更は、worktree を作らず本流で直接直す。
  - セッションを終えるとき、届いていない依頼は、すべて開いた issue にする。
- Why: 指摘がチャットの中にしか残らず、受けた AI agent の worktree が閉じると、本流に届いたかを追えなかった。2026-12-27 の整理で、Inspector を最初は閉じておく変更と、2026-12-20〜25 の決定 17 件が、退避ブランチに埋もれて本流に無いことが分かった。
- Open（Claude の推奨）: タスクを M3E で持つ意向（2026-12-25-002）との関係。推奨: Task node が本流に入り、並列書き込み（issue #113）が直ったら、台帳を M3E に移すかを決める。
- 最初の issue: `akaghef/M3E` #111〜#124、`akaghef/M3E-private` #1〜#2。
- Source: 2026-12-27 あかげふ「ワークツリーが分かれるせいで、全然細かい指摘とかが反映されずに分裂してしまう　　　作業管理が悪すぎる」「これはissueベースで立て直した方がいいのか」「GitHub Issuesで」「漏れた変更と決定をissueに起こし、規則を直す。公開できない分は非公開側に置く」
- Promoted: [Worktree_Separation_Rules.md](./Worktree_Separation_Rules.md)、[../../AGENTS.md](../../AGENTS.md)

## 2026-12-27-005

- Date: 2026-12-27
- Topic: worktree の片付けを、使った担当 AI の完了条件にする
- Status: 担当 AI（Claude）の是正。あかげふの指摘を受けた再発防止で、文言はあかげふの指定ではない
- Decision: worktree は使った担当 AI が、統合と稼働確認のあと同じ作業の中で片付ける。片付けの要否や分類の判断を、あかげふに回さない。
- Why: 片付けが完了条件に入っておらず、担当も書かれていなかったため、使い終わった worktree が残り、整理の判断があかげふに回った。
- Source: 2026-12-27 あかげふ「なんで俺の貴重な時間を奪う馬鹿みたいな作業工程なのか？」
- Promoted: [Worktree_Separation_Rules.md](./Worktree_Separation_Rules.md)

## 2026-12-27-004

- あかげふ「icon表示でコミュニケーショングラフとか作ったやんな」「完璧に作れ　お前のゴミUIは求めていない」
- 決定。Agent Network は既存の agent-icon と M3E の共通描画、操作を使う。専用の画面を作らない。
- 実装判断。観測を一時的な Disperse の node と relation edge に投影する。Circular は配置の選択肢にとどめる。

## 2026-12-27-003

- Date: 2026-12-27
- Topic: 文書だけの変更で worktree を作らない
- Status: あかげふが指定
- Decision: 文書だけの変更では worktree も作業枝も作らず、通常の checkout の `dev-beta` で直接編集する。worktree はコード変更に使う。
- Why: これまでの規則が「競合し得る文書変更」と既存文書の編集にも worktree を必須としていたため、文書改定のたびに worktree が増え、65 本まで溜まった。
- Source: 2026-12-27 あかげふ「文書改定だけでworktree作るのは馬鹿なので即刻変えろ」
- Promoted: [Worktree_Separation_Rules.md](./Worktree_Separation_Rules.md)、[Documentation_Rules.md](./Documentation_Rules.md)、[../protocols/persistent-rule-change-protocol.md](../protocols/persistent-rule-change-protocol.md)、[../../AGENTS.md](../../AGENTS.md)

## 2026-12-27-002

- Date: 2026-12-27
- Topic: Agent Network を一時的な表示として選び、通信をライブで見る
- Status: あかげふが指定
- Decision: 通常 Viewer の表示モードから Agent Network を選べるようにする。通信の発生をその場で表示し、実際の通信を目視で確認する。
- Open: 既存の配置との関係。推奨は View の選択肢に並べ、保存する Surface View の配置規則を変えず、観測中だけ表示すること。
- Source: 2026-12-27 あかげふ「view modeとしてagent networkも用意して、ad hocなビューとして動的な通信を実際にライブ的に表示 するところまで実装、目視確認まで行って」

## 2026-12-27-001

- Date: 2026-12-27
- Topic: 公開しないものの置き場
- Status: あかげふが指定
- Decision:
  - 公開しないものは、この repository に入れず、非公開の repository `M3E-private`（checkout は `$HOME/dev/M3E-private/`）に置く。対象は、client の絡む情報、あかげふ個人のデータ、営業情報である。
  - `M3E-private` は Git の管理に入れ、非公開の repository にする。これまでは Git の管理に入っていないフォルダだった。
  - この規則を `AGENTS.md` にも書く。
- Open（agent の推奨を併記）:
  - 認証情報の扱い。推奨: 公開・非公開のどちらの repository にも入れない。
- Source: 2026-12-27 あかげふ「clientの絡む情報とか私個人のデータとか、営業情報とか、公開しないものをそこに置く」「M3E本体側 agents.md にもその旨を書く」
- Promoted: [../../AGENTS.md](../../AGENTS.md)、[../protocols/repository-canon-values.md](../protocols/repository-canon-values.md)
## 2026-12-25-006

- Date: 2026-12-25
- Topic: agent と会話のグラフを読むための pane を多種用意し、改善策を考える
- Status: open（設計の提案まで）
- Decision:
  - **グラフのまわりに、多種多様な pane を用意する。** 改善策を合わせて考える。
- Open（Claude の推奨）:
  - 推奨: 最初に pane の置き場を決める仕組み（右と下の dock、タブ、浮かせるのは一時的なものだけ）を作る。今の pane はそれぞれが自分で位置を決めていて、Disperse の操作欄・Agent Pane・NETWORK・絞り込みの欄が互いに重なる（2026-12-25、4177 の検証用 viewer で確認）。
  - 推奨: pane も node type と同じく、登録表に 1 行で登録する拡張点にする（置き場・開く合図・読むデータを宣言する）。viewer に pane ごとの分岐を足さない。
  - 推奨: 選択と hover を全 pane で共有し、グラフで選んだ node や線に合わせて pane の中身が変わるようにする。
  - 推奨の順: 置き場の仕組み → agent の詳細と 2 者間の pane → 名簿と判断待ちの pane → 時間の pane（線に時刻を持たせる仕組みが要る）→ 集計の pane。
  - Agent Pane（ORRERY の実行時の状態を読む）と、map の agent-icon の node は、別々の情報源から agent を出している。名簿の pane でどちらを正にするかは、あかげふの判断が要る。
- Source: 2026-12-25 akaghef「多種多様なpaneを用意して、改善する策について考えて」
- Promoted: なし

## 2026-12-25-005

- Date: 2026-12-25（Codex が 002 として書いた記録を直した。001・002 は別の session の記録と重なる）
- Topic: 選択中の node が描かれていないときの移動
- Status: accepted
- Decision: [選択の移動 §3.5](../03_Spec/Selection_Navigation.md#35-選択中の-node-が描かれていないとき)に従う。描画時には選択を変えず、矢印と `R` held の 1 歩目で、描かれている最初の子へ移る。
- Why: 既存の実装とテスト（`edge_graphlink_selection.spec.js` の scatter）がこの動きを持っていた（rule a）。
- Source: 監督の Claude のレビュー（2026-12-25）。あかげふの発言ではない。Codex が初めにあかげふの発言として書いたので直した。

## 2026-12-25-004

- Date: 2026-12-25（Codex が 001 として書いた記録を直した）
- Topic: Disperse の操作欄
- Status: 取り消し（2026-12-27-011。「開発」map の GUI の整理に反していた）
- Decision: Disperse の既存の操作と 2 本のスライダーは常に見せ、同じ欄に Force・Circular・近傍の強調を置く。フィルタと重なるときは、折り畳まずに報告する。
- Why: 依頼の範囲は新しい 3 つのボタンを足すことだけで、既存の道具を畳むのは範囲の外だった。
- Source: 監督の Claude のレビュー（2026-12-25）。あかげふの発言ではない。Codex が初めにあかげふの発言として書いたので直した。

## 2026-12-25-003

- Date: 2026-12-25（001・002 は別の session の記録と重なるので 003 にした）
- Topic: ORRERY Telemetry（OT）の NETWORK と比べて M3E に足りないもののうち、agent の見た目を先に作る
- Status: accepted（Open の項目を除く）
- Decision:
  - **agent の見た目を、生きたデータへの接続より先に作る。** 対象は、系統の輪と凡例、状態の描き分け、残りの作業メモリの円弧、provider の印、詳しい情報の表示の 5 つ。
  - **すべて node type `m3e:nodeType:agent-icon` の欄と描画で作る（[Database_Spec](../03_Spec/Database_Spec.md) 10.11）。** viewer に agent 用の分岐を足さない。凡例と、判断待ちの agent を最前面に出す描画の順は、共通の側が持つ。
  - **系統は保存せず、relation edge から求める。** 起動した親子を relationType `m3e:spawned`（source が起動した側）の relation edge で持ち、輪の色は共通の側が求めて node type に渡す。同じ事実を attribute と edge に二重に持たない。
  - **色と状態の分け方は OT に合わせる（rule b）。** 系統の輪は親が橙 `#ff9d2e`、子が紫 `#9d7bff`、両方が緑 `#3fd6a0`。
  - **実装と検証は、引き続き Codex（model gpt-6.3-astra）に任せる。** 合格条件は Claude が持つ。
- Open:
  - 線の太さを件数で変えること（OT の FK6）と、起動の線を種類から自動で描き分けること（FK7）。推奨: agent の見た目の次に、relationType ごとの線の描き方として作る。
  - provider の印に OT のロゴ画像を使うか。推奨: 使わず、頭文字と色の円で描く。ロゴは各社の商標で、OT も第三者の部品として扱っている。
  - 作業中・待機中の動き（OT のアニメーション）。推奨: 最初の版は静止した印にし、動きは描画の再描画の仕組みを決めてから足す。
- Source: 2026-12-25 akaghef「Agent appearance first」（M3E に足りないものの一覧 FK1〜FK14 と、「agent の見た目を先に」「生きたデータを先に」の選択肢への答え）
- Promoted: [Database_Spec.md](../03_Spec/Database_Spec.md) 10.11

## 2026-12-25-002

- Date: 2026-12-25
- Topic: タスクを溜めておくカードを M3E で持つ
- Status: 方向のみ（あかげふの意向）。形は未決。
- Decision:
  - あかげふのタスクを溜めておくカードは、別のアプリを作らず、M3E で持つ。
- 背景: 2026-12-25 に、Mac と Windows の Claude セッション 172 件を `ROOT > sessions` に 1 件 1 scope で整理した。そこから判断待ち 726 件、本人にしかできない操作 139 件、未完 1,007 件が出た。あかげふは、これを読んで速く処理し、日々の大量のタスクをこなせる形を求めている。
- Open（agent の推奨を併記）:
  - カードの型。推奨: 新しい型を作らず、Task node（2026-12-20-002、`m3e:nodeType:task`、[Database_Spec.md](../03_Spec/Database_Spec.md) §10.5）をそのまま使う。欄（`status`・`assignee`・`due`・`priority`・`doneCondition`）と、待ち合わせの `m3e:blocks` が、溜める・並べる・止まっている理由を出す、に足りる。
  - 判断待ちの扱い。推奨: 判断待ちも Task として持つ。担当をあかげふにし、完了条件を「答えが出る」にする。答えが止めている作業は `m3e:blocks` でつなぐ。判断だけのための別の型は作らない。
  - 溜める場所。推奨: `ROOT > sessions` の隣に、あかげふの受け箱の scope を 1 つ置く。Task の実体はそこに置き、元のセッションの scope からは alias で指す。Dominion ごとの並びは Lane（Surface View）で見る。
  - Task node が Final に入るまでのつなぎ。`codex/task-node` は dev-beta に入っていない（2026-12-25 時点で 28 コミット先）。推奨: 先に、通常の node に Task の欄と同じ attribute を付けて溜め始める。Task node が入ったら型を付けるだけで移れるようにする。attribute の key は、branch の実装と照合してから決める。
  - 入れる口。推奨: AI agent はセッションが止まるときに MCP で Task を足し、あかげふは画面から足す。並列に足せることが前提なので、2026-12-25-001 の解消が先に要る。
- Source: 2026-12-25 あかげふ「とりあえずタスクを溜めておくカードみたいなのが必要だと思うんだけど、それはM3Eでやればいいんじゃないかな」
- Source: 2026-12-25 あかげふ「整理したやつを全部読んで最速で処理していきたい。構造的にすべてを整理して認知負荷を下げて日々、圧倒的なタスク量をこなしたい」

## 2026-12-25-001

- Date: 2026-12-25
- Topic: 複数の AI agent が MCP で並列に書いても競合で止まらないこと。未達は不具合として扱う
- Status: あかげふが要件として指定（繰り返しの指定）。**未達。2026-12-25 の実運用で再発した。** 直すまで、AI agent を並列に使う作業の受入条件に入れる。
- Decision:
  - 複数の AI agent が同じ map に並列に書き込むとき、内容が衝突しない書き込みは、止めずに通す。「衝突しない」とは、別々の scope への書き込み、同じ親への別々の子の追加、別々の node の内容の変更を指す。
  - 書き込みを止めてよいのは、同じ欄を別の値に変える、削除された対象に書く、focus が消えた、のように内容が実際に衝突するときだけである。そのとき返すエラーには、衝突した対象と、次に取る操作を含める。
  - この要件は hook の側の検査にも適用する。hook は、通信の遅れや一時的な失敗を理由に書き込みを拒否しない。
  - 受入条件: 20 の AI agent が、同じ親 scope の下の別々の子 scope に、1 agent あたり 5 回以上の `m3e_create` を並列に送る。同時に、別の 1 agent が親 scope に子を追加する。拒否と再試行が 0 件で、すべての書き込みが送った順に入る。親 scope に書く agent は、子 scope の中の変更で止められない。
- Evidence（2026-12-25、Final、Mac。Claude Code の統括 1 と Sonnet の subagent 約 40 で、`ROOT > sessions` の下に 171 の scope を書いた）:
  - `m3e_create` が `M3E could not verify pending context changes. The write was stopped.` で 21 回拒否された。どれも、agent が自分専用の scope に書いていて、ほかの agent と内容は衝突していない。scope に入り直して再試行すると通った。失われた書き込みはない。
  - 再試行で節の順序が入れ替わった scope が 16 あった。あとで `batch_move` で並べ直した。
  - 親 scope（sessions）に書く統括の書き込みが、子 scope の中への書き込みのたびに `M3E has unread changes affecting this context` で止められた。子 scope への書き込みが続く約 4 分間、統括は親 scope に 1 件も書けなかった。
  - 並べ直しのための `m3e_update` kind `move`（今の親への移動）は `The requested operation violates the Core invariants.` で拒否された。エラーは代わりの操作を示さない。
- Cause（コードで確かめた分。計測はしていない）:
  - `beta/src/node/mcp_service.ts` の `scopeChanged` は、scope の変化を判定するとき、入れ子の scope を深さの制限なしにたどる（`walkState` の 2 つの深さがどちらも `Number.MAX_SAFE_INTEGER`）。このため、子 scope の中の変更が、親 scope を購読する context の `map_changed` になる。`docs/protocols/mcp-map-operations.md` の「無関係な Scope の変更では通常の作業を停止しない」に反する。
  - `plugins/m3e/scripts/hook.mjs` は、未読の通知が 1 件でもあると、内容が衝突するかを見ずに書き込みを拒否する。同じ親への別々の子の追加のように、順序を入れ替えても結果が同じ書き込みも止まる。
  - `plugins/m3e/scripts/hook-state.mjs` の `fetchJson` は 1.4 秒で打ち切る。`hook.mjs` は、検査の途中の例外をすべて書き込みの拒否に変える。並列の書き込みで通知の取得が遅れると、内容に問題がなくても拒否される。subagent は親と同じ session の識別子を使うので、session ごとのロックも全 subagent で 1 本になる。この 2 つが 21 回の拒否の原因だと推定する（どちらが効いたかは切り分けていない）。
- Open（agent の推奨を併記）:
  - 直す順。推奨: 一つ目に、`scopeChanged` が入れ子の scope の中をたどらないようにする（scope の入口の node までで止める）。二つ目に、hook の検査を「衝突するときだけ止める」に変える。未読の通知の対象と、これから書く対象が重ならなければ通す。三つ目に、hook の一時的な失敗を拒否にせず、短い間隔で再試行する。最後の判定は server の revision の検査に任せる。
  - 衝突の判定をどこに置くか。推奨: server（Core）の側。hook は通知を agent に見せる役だけにし、書き込みの可否を決めない。可否を 2 か所で決めると、今回のように hook の側だけが厳しくなる。
  - 兄弟の順序を変える操作。推奨: 順序の変更を `m3e_update` の操作として明示するか、今の親への `move` を拒否するときに `batch_move` を案内する。
  - 受入条件の試験の置き場。推奨: M3E の試験に、上の受入条件をそのまま入れる。並列の度合いと拒否の件数を記録する。
- Source: 2026-12-25 あかげふ「なんべんも並列書き込みで競合しないことを要件にしてるのに、未だに解消されないのマジでイライラするな」「repoに強めに要望を書いて」
- 記録の経緯: この要件は、これまで Decision Pool に項目がなかった（2026-12-25 に検索して確認）。あったのは `docs/protocols/mcp-map-operations.md` の一文だけで、受入条件も試験もなかった。繰り返し指定されても直らなかった原因の一つは、要件が検査できる形で記録されていなかったことである。同じ日の運用の記録は、M3E の feedback にも送ってある。

## 2026-12-24-004

- Date: 2026-12-24（001〜003 は main checkout の別の session の記録と重なるので 004 にした）
- Topic: 円形配置と近傍の強調の要件に、キーボードと trackpad の操作を含める。選択は画面上の向きで移す
- Status: accepted
- Decision:
  - **円形配置と近傍の強調の要件には、キーボードと trackpad の操作を含める。** 描画と配置だけを要件にしない。
  - **選択の移動は、どの表示でも画面上の向きで決める。** 配置の規則ごとに操作を変えない（円形配置は配置の規則にすぎない、2026-12-23-003）。Tree では親が左、子が右、兄弟が上下にあるので、今の動きと変わらない。
  - **矢印キーは上下左右の 4 方向で移す。**
  - **trackpad とマウスでは、4 方向に丸めず、指やポインタを動かした向きそのもので移す先を選ぶ。** `R` を押しながらの 2 本指の移動（`R` held mode）がこれに当たる。
  - **移る先の選び方:** 1 歩ぶん（48 px）たまった移動のベクトルの向きを使う。選択中の node から見て、その向きの半直線に沿った距離と、半直線からの横のずれの重み付きの和が最小の node を選ぶ。向きから約 60° より外れた node は候補にしない。1 回ごとの wheel event の向きは使わない。
  - **マウスでは、`R` を押している間のポインタの移動を向きとして使う。** wheel は縦の 1 軸しか出さないため。
  - **近傍の強調が on のときは、候補を選択中の node と edge でつながる node に限り、edge をたどって移る。**
  - **移る前に、狙っている移る先の候補を強調して見せる。**
  - **実装と検証は Codex（model gpt-6.3-astra）に任せる。**
- Source: 2026-12-24 akaghef「例えばキーボード操作に関する要件が含まれていないんだけど R+２本指移動でどうなるべき？」「矢印はそうなんだけど、マウス、トラックパッド操作はもっと正確な方向に移れるでしょ？」「推奨どおりで」「実装、検証までCodex astra使ってやれ」
- Promoted: [Selection_Navigation.md](../03_Spec/Selection_Navigation.md)、[Scope_Routing_Shortcuts.md](../03_Spec/Scope_Routing_Shortcuts.md)（方向）

## 2026-12-24-003

- Date: 2026-12-24
- Topic: 日程（ガントチャート）は既存のライブラリで表示だけを作り、ロジックは M3E の側に置く
- Status: 2 点をあかげふが指定。表示の置き場（M3E の中か、別アプリか）と、表示のライブラリは未決。
- Decision:
  - ガントチャートの表示は自作せず、既存のものを使う。
  - 日程のロジック（依存と所要日数から開始日と終了日を出す計算など）は M3E の側に置く。[グラフ計算ソフトの構想](../ideas/261218_graph_calculation_software.md) に沿う。ガントチャートは表示としてだけ作り、計算を持たせない。
- Open（agent の推奨を併記）:
  - 表示の置き場。あかげふは、別アプリとして作り M3E との連携機能を作る形も選択肢に挙げた（採否は未決）。推奨: 置き場より先に、表示が M3E から受け取るもの（行、期間、依存、節目。期間は計算で求まった値）と、表示が M3E に返すもの（選択。のちに Command）を一つの契約として決める。その契約だけを使う画面にすれば、同じ画面を別アプリとして単体で開くことも、M3E の specialized view（2026-12-22-002（会議の画面に関わる記録。公開していない））として開くこともできる。最初は別アプリとして作り、読むだけにする。viewer に手を入れずに動くものを出せるためである。
  - 連携の口。推奨: 読み出しと変更の通知は、今ある HTTP の MCP の口（呼び出しと、event の配信）を使う。別アプリは M3E と別の origin になるので、書き込みの口の接続元の検査（2026-12-24-001、保留）が決まるまで、書き込みは扱わない。
  - 表示のライブラリ。条件は、M3E（MIT）に同梱できるライセンスであること、React で動くこと、依存の矢印・木での折り畳み・節目・読むだけの表示を無償の範囲で持つこと。推奨: 第一候補を SVAR React Gantt（MIT）、第二候補を DHTMLX Gantt 10 の Community edition（MIT）とし、同じ工程のデータを両方に入れて比べてから決める。DHTMLX Gantt の 9 以前の無償版は GPL v2 なので使わない。どの候補でも、日程の計算は有償版の機能か、持っていない。ロジックを M3E の側に置くので、これは支障にならない。
  - 日程の計算の中身。推奨: 依存だけで決まる計算（開始日と終了日、クリティカルパス）を M3E の関数として先に作る。人数や共用の設備の制約つきの計算を、M3E の関数として書くか、既存の計算器を関数の中から呼ぶかは、要るときに決める。実績の日程は保存された日付をそのまま描くので、計算を待たずに出せる。
  - 画面からの編集（棒を動かす、矢印を引く）。推奨: 最初は読むだけにし、編集は次の段で Command を通す。
- Source: 2026-12-24 あかげふ「ガントチャートは既存のを使いたいが、どうなんだろうか？　なんか絶対あるはずなんよな。いいやつが」
- Source: 2026-12-24 あかげふ「ロジックはM3E側に置けばいいので(excel構想参照）、ビューとして作れればOK」「別アプリとして作って連携機能を作る、でもいいかもね」

## 2026-12-24-002

- Date: 2026-12-24
- Topic: M3E の公開範囲（agent の関係グラフ、拡張との契約）
- Status: 4 点をあかげふが決定。agent への実行の依頼の呼び名と、公開の画面に実行のボタンを描くかは未決。
- Decision:
  - 稼働中の agent の関係グラフ（agent を node、やり取りを edge として表す表示）は公開の側に置く。ORRERY とは別のシステムで動いているためである。
  - 拡張との契約は公開する。非公開にするのは、GUI を持つ統合的なアプリケーションとして使う場合のオーケストレーションだけである。
  - 境界の上にある操作の置き場。承認待ちでの絞り込みと、役割のラベルの書き込みは、公開の側に置く（読むだけの表示と、map への書き込み）。agent のターミナルを開く・フォーカスする操作と、退出した agent の再開は、非公開の側に置く。基準は、agent のプロセスやターミナルに触るかどうかである。
  - 最初の実装の形。[ADR 011 DC1](../09_Decisions/ADR_011_Agent_Orrery_As_M3E_Map.md) を維持して登録 API を作らず、公開した形式の記述子を第三者も同じように置けるようにする。
- Open（agent の推奨を併記）:
  - agent への実行の依頼の呼び名。Glossary の Command は map の変更要求を指すので、同じ語を使うと意味が重なる。名前は未決。
  - 公開の画面に実行のボタンを描くか。推奨: 描かない。実行できる拡張があるときだけ、その操作を出す。
- Source: 2026-12-24 あかげふ「エージェントの関係グラフ自体はORRERYとはまた別のシステムで動いているため問題ないと思う」「公開側に置いていいと思う」
- Source: 2026-12-24 あかげふ「契約は公開する」「GUIとして統合的なアプリケーションとして使う場合、orchestrationの場合のみ非公開とする」
- Source: 2026-12-24 あかげふ「何を決めればいいのか明確にして？　　推奨で。」（agent が推奨を付けて示していた未決への答え。この項目では、境界の上にある操作の置き場と、最初の実装の形が当たる）
- 参照: 調査の記録と、非公開にする理由は、Akaghef-System（非公開）の `state/261223-m3e-public-boundary/README.md` と `docs/adr/0001-m3e-public-boundary.md` にある。

## 2026-12-24-001

- Date: 2026-12-24
- Topic: サーバーの待ち受けと、書き込みの口の接続元の検査
- Status: あかげふが決定。2026-10-26 の決定を改める。実装は origin の dev-beta に統合済み（commit `f8e49c6`、2026-12-24）。稼働中のサーバーへの反映は未実施（2026-12-25 時点）。
- Decision:
  - 公開範囲の設計より先にこの件を扱う。
  - 2026-10-26 の決定（全インターフェースで待ち受け、LAN と tailnet の人からのアクセスを許可する）を改め、待ち受けの既定を loopback にする。遠隔は Tailscale Serve と login gate（2026-11-23 以降に用意された経路）か、`M3E_HOST` の明示で届く。
  - map の読み書き以外の、端末そのものに作用する口はローカルに限る。書き込みの口には接続元の検査を付ける。
- 経緯: [Team Collaboration のセキュリティ検討事項](../03_Spec/Team_Collaboration.md#セキュリティ検討事項) は、全インターフェースで待ち受け、LAN と tailnet の人からのアクセスを許可する、と記録していた（2026-10-26 akaghef 決定）。agent の最初の問いはこの決定を示していなかったので、実装の前で止め、改める案と保つ案を示して聞き直した。仕様書の記述は、実装と同じ commit（`f8e49c6`）で改めた。この primary の作業ツリーはその commit をまだ取り込んでいないので、ここから開く仕様書は 10/26 の記述のままである。
- Open（agent の推奨を併記）:
  - final と他の端末への反映の時期。推奨: beta で確認した後、release と各端末の更新で反映する。
  - 認証トークンの導入。推奨: 今回の変更とは別に設計する。
- Source: 2026-12-24 あかげふ「先に直す」（agent の問い「M3E の待ち受けと書き込み口の検査を先に直しますか？」への答え。この問いは 2026-10-26 の決定を示していなかった）
- Source: 2026-12-24 あかげふ「何を決めればいいのか明確にして？　　推奨で。」（agent の問い「10/26 の決定を改めて、M3E の待ち受けの既定を loopback にしますか？」と、推奨「改めて、既定を loopback にする」への答え）
- 参照: 詳細は、Akaghef-System（非公開）の `state/261223-m3e-public-boundary/README.md` にある。

## 2026-12-23-004

- Date: 2026-12-23（2026-12-27 に記録）
- Topic: CAD の画像は機密として扱い、公開の repository に置かない
- Status: accepted
- Decision:
  - **CAD の画像は機密情報であり、公開の repository（`akaghef/M3E`）に置かない。** 公開の repository に画像が無ければよく、端末の中のファイルはそのままでよい。
- 読み（記録者の Claude）: 公開の repository には、commit のほか、そこに付く issue・Pull Request・release も含む。CAD の画像が写った画面の写しも同じに扱う。画像 node の画像は blob として端末と remote の置き場にあり、repository には入らないので、実際の CAD の画像を map に使ってよい。
- Why: 画像 node の受入は、手本の図を作った実際の CAD の画像で行う。その画像や画面の写しが、試験の材料や記録として公開の場所に出ないようにする。
- Source: 2026-12-23 akaghef「CADの画像は機密情報なので出してはならないデータだ...。」「いや、repoとしてpublicなところに画像がなければいいんだけど。」
- Promoted: [画像 node の要件](../../.kiro/specs/image-node/requirements.md) 8.6。置き場は [2026-12-27-001](#2026-12-27-001)

## 2026-12-23-003

- Date: 2026-12-23（001・002 は別の session の記録と重なったので 003 にした）
- Topic: 直接描画の未決を決め、円形配置を配置の規則とし、dev-beta に取り込む
- Status: accepted
- Decision:
  - **WebGL が使えない環境では、同じタイル（2D canvas で描いたもの）を 2D canvas で並べて表示する。** SVG には戻らない。描画の実装は一つのまま（2026-12-19-001 の Open を確定）。
  - **HTML を画像にした canvas を WebGL に渡せるかの確認は、高機能な HTML の node を作るときまで保留する。** 今の部品は描画命令だけで描き、HTML を画像にしていない。
  - **円形配置（Circular）は、Disperse の配置の規則であり、subtype ではない。** subtype（座標を人が置くか、計算するか）とは別の軸の option として、Force・Rank-flow と並べる。Rank-flow の「force の内側の option」という説明は Rank-flow に限る。
  - **近傍の強調（選んだ node につながる edge と node の強調）の on/off は、Surface View の option として map に保存する。**
  - **次に作るのは円形配置と近傍の強調。** Lane・Radial・Axial・System の直接描画と、高機能な HTML の node はその後。
  - **直接描画の branch（render-direct-paint）を dev-beta に取り込む。Final へのリリースはまだしない。**
- Why: 直接描画の検証では、変更前に通っていた visual・e2e・単体のテストに新しい失敗が無く、scope を出る操作の long task は約 200 ms から約 60 ms になった（[render-direct-paint-handoff.md](../../.kiro/specs/node-draw-seam/render-direct-paint-handoff.md)）。
- Source: 2026-12-23 akaghef「DI3 これはただの配置に関する規則なので、サブタイプとはまた別だと思う」「リリースはまだしない」「それ以外は推奨で」。
- Promoted: [map_layout_modes.md](../03_Spec/map_layout_modes.md)（Disperse の配置の規則）、[Render_Pipeline.md](../03_Spec/Render_Pipeline.md) §7

## 2026-12-23-002

- Date: 2026-12-23
- Topic: Surface View は node と edge の配置の規則だけを定め、node の中身の描画を制限しない
- Status: accepted
- Decision:
  - **Surface View（Tree・Axial・Radial・Disperse・System・Lane）が定めるのは、node と edge の配置の規則だけである。** node の中身は node type の draw が描き、どの Surface View を選んだかで、描かれる・描かれないは変わらない。
  - **画像 node の画像は、どの Surface View でも描く。** 画像を描く範囲を Tree と Disperse に限っていた画像 node の設計を改める。
  - Disperse の円の見た目で円の中に画像を描くのは、今のままでよい。円に入れる使い方としては、キャラクターのアイコンなどを想定していた。
- Why: 新しい描画の経路（描画命令とタイル）がまだ Tree と Disperse にしか無いことを、そのまま画像 node の仕様の制限として書いていた。実装の途中の状態は、仕様の制限の理由にならない。
- 実現（agent の判断）: Lane・Radial・Axial・System と、Tree の logic-chart は、直接描画に移るまで（2026-12-23-003）画面を SVG で組む。その間は、拡張が登録した描画器の描画命令を SVG に写して描く。viewer に node type ごとの分岐は足さない。写す処理は、描画命令からの SVG の書き出し（2026-12-19-001）にも使える。
- Source: 2026-12-23 akaghef「一枚目はキャラクターのアイコンなどを入れる想定だったので、やや想定外の使い方ではあるが、まあいいでしょう」「TreeとかDisperseというのはノートエッジの配置規則を規定するというだけであって、別にそれで画像が出てくるものに対して制限がかかるというのはおかしいと思うんだが」。
- Promoted: [map_layout_modes.md](../03_Spec/map_layout_modes.md)、[Database_Spec](../03_Spec/Database_Spec.md) 10.6、[Render_Pipeline.md](../03_Spec/Render_Pipeline.md) §6、[画像 node の要件](../../.kiro/specs/image-node/requirements.md) 2.7

## 2026-12-23-001

- Date: 2026-12-23
- Topic: M3E の公開基盤と Akaghef-System の agent session 管理
- Status: 公開境界の方向はあかげふが指定。機能ごとの分類と実装は未決。
- Direction: M3E は plugin を受け入れる基盤を公開し、agent の session 管理などはその上の plugin として Akaghef-System に置く方向を検討する。AI-native な mind map アプリを中心に掲げるため、Claude・Codex 等の AI agent との接続は公開上問題ない。ORRERY Telemetry と競合するオーケストレーションツールは非公開にする。
- Direction: cockpit の操作などを specialized view として実現する案を検討する。専用 UI を含む機能をどのように分離できるかは未検証。
- Open（agent の推奨を併記）:
  - AI agent との公開可能な接続と、非公開のオーケストレーションの具体的な機能境界。session の観測・表示・起動・指示・委任・複数 agent の協調は一括りにせず、機能ごとに分類する。個人データや運用設定の公開可否も別途整理する。
  - 観測・操作・配送の責任分担、plugin の実行方式、契約の版管理、導入方法は未決。
  - specialized view の表示定義、操作の接続先、オーケストレーション実装の公開境界。推奨: M3E が汎用の表示と操作の接続契約を提供し、具体的な cockpit と操作実装の配置は機能ごとに分類する。表示だけでなく外部の操作に対応できるかは要件として検証する。
  - [ADR 011 DC1](../09_Decisions/ADR_011_Agent_Orrery_As_M3E_Map.md) の当該実装で plugin kernel を作らない決定との関係と、観測 backend の正本の食い違いを整理する。今回の提案は既存 ADR を自動的に変更しない。
- Source: 2026-12-23 あかげふ「プラグインとして受容できる基盤を公開しておき、それの上位プラグインとしてエージェントのセッション管理などをa-sysに置くか？」
- Source: 2026-12-23 あかげふ「AI-nativeなmind mapアプリというのを中心に掲げているので、そこに関しては問題ない」「orchestrationツールがalready telemetryとバッティングするため、そこを非公開とするということだ」
- Source: 2026-12-23 あかげふ「GUIがソフトウェアに組み込まれる以上、コックピットなどの専用UIすらも外されてしまうのはどうなんだろうか」「思ったのはのspecialized viewとしてコックピットの操作などを実現することだ」

## 2026-12-22-001

- Date: 2026-12-22
- Topic: 文中の言及から実体への参照を、scope ごとの中継点を経由させる
- Status: 方向のみ（あかげふの意向）。中継点の名前と保存の形は未決
- Decision:
  - 言及（「それ」「先方」、名前）から実体への参照の単位は、ある程度まとまった文章、つまり scope とする。
  - scope ごとに、参照を中継する点（hub）を置く。言及は中継点を指し、中継点が Entity Registry の実体を指す。論文の参考文献欄と同じ形にし、外への参照の数（記述長）を下げる。
- Open（agent の推奨を併記）:
  - 中継点の名前。推奨: referent（DRT の discourse referent、談話指示対象）。
  - agent に記述長の短い形を選ばせる方法。推奨: 出力の形式と書き込みの操作で強制し（言及から実体へ直接結ぶ操作を置かない）、後段で機械が正規化し、検査で差し戻す。指示文だけでは守られない（2026-12-14 の確定表で確認）。
  - 中継点をまとめる範囲。推奨: scope をまたがない。迷うときは分けたまま残す。
- Source:
  - 2026-12-22 akaghef「確かに。global参照を置きすぎると参照関係が散らかるので、論文のreferenceのように、ハブを用意してそれを間接的に参照する形にしたほうがいいか？」
  - 2026-12-22 akaghef「外部参照が減るということはMDLが下がるということだな」
  - 2026-12-22 akaghef「ある程度まとまった文章を単位とする(m3e rapid scope)」「そしてその参照を中継するhub(name?)を用意したいわけだ」

## 2026-12-21-004

- Date: 2026-12-21（対話は 2026-11-23 と 2026-12-21）
- Topic: node の本文の中の相対参照 `.>`（本文から、木でつながった node と attribute を指す書き方）
- Status: 方向のみ（あかげふの意向）。2026-11-23 の意向はその時点で記録されていなかったので、ここで記録する。記法の細部は未決
- Decision:
  - 本文は手書きできる Markdown のままにし、参照は地の文と混ざらない形で書く。相対参照を持つ（絶対の経路だけでは、移動で切れるため）。
  - `.` は attribute を引き、`>` は edge でつながった node を引く。
  - 開始記号は `.>`（`./` と同じ感覚）。あかげふの提案に agent が賛成した。あかげふの確定の言葉はまだ無い。
  - `>` がたどる edge は、当面 parent edge に限る（あかげふの決定）。
  - label は `"` で囲む。あかげふの提案に agent が賛成した。
  - M3E が評価するもの（型を持つもの）は `` ` `` で、生の文字列は `"` で書く。あかげふの提案に agent が賛成した。
  - 使い道は数学の文書に限らず、定款やタスクカードなどに広げて考える。
- Open（agent の推奨を併記）:
  - label で指すか、attribute に持たせた参照用の名前で指すか。推奨: 参照用の名前を主にし、label は予備にする。
  - 既存の `./子`・`../兄弟`（[Node_Path_Notation.md](../03_Spec/Node_Path_Notation.md) §4）を `.>子`・`..>兄弟` に置き換えるか。推奨: 置き換える。
  - `"` の中の `"` の書き方は規約として決める。見込みは `\"` と `\\`。
  - 要件の一覧と、ほかの未決の項目は [261221_relative_reference_requirements.md](../ideas/261221_relative_reference_requirements.md) の 7 節。
- Source:
  - 2026-11-23 akaghef「一応手書きできるようにしたいので、md形式で書けることは守り、埋め込み参照が地の文？と混ざらないようにしたい。相対参照できないと、url破損リスクがあるため。`.`はプロパティを引く、　`>`はedgeでつながったnodeを引くってことにしようかね」
  - 2026-11-23 akaghef「`.>`を(`./`みたいなノリで)開始記号とするのはどう？」
  - 2026-11-23 akaghef「KD2　とりあえずparent edgeに限定 labelを生で書くと微妙だから""で囲ったほうがいいのかな」
  - 2026-12-21 akaghef「メモフォレストだけじゃなく、定款とかタスクカードとか色々有効な利用策が考えられると思う。」
  - 2026-12-21 akaghef「型は``でやり、生の文字列は""でやるスタイルどうだろう？」「リテラルは""に包まれるので問題ないかと思ってるがどうだろうか？ あ、""の中の"はマズいか」
- Note: 退避ブランチでの番号は 2026-12-21-001 だった。本流では同じ番号を別の決定が使っているので、2026-12-27 に戻すときに振り直した。

## 2026-12-21-003

- Date: 2026-12-21
- Topic: 画像 node と、Assembly の構成を描く map：画像は blob で持って push / pull で運び、構成は `m3e:consist-of` の relation edge で持つ
- Status: accepted
- Decision:
  - 画像のバイト列は、内容の SHA-256 で識別する blob として、server が workspace ごとに管理する置き場に保存する。node は attribute に blob のハッシュだけを持つ。Neo4j の record と journal の Command には、バイト列を入れない（[Database_Spec](../03_Spec/Database_Spec.md) 3.9・10.10）。
  - blob は既存の push / pull の経路で運ぶ。ファイルの同期など、別の運搬の経路は作らない。push は remote に無い blob を Command より先に送り、pull は Command だけを受け取って、blob は描画で要るときに取る（[同期の思想](../../.kiro/specs/rapid-persistence-redesign/sync-principles.md)「大きいバイナリ（blob）」）。
  - Assembly（CAD の組立品）の構成は、relationType `m3e:consist-of` の relation edge で持つ。向きは forward（source が親の Assembly、target が子）。parent edge では持たない。二つ以上の親から使われる Assembly は一つの node で、親の数だけ relation edge が入る。手本の図の「呼出」はこの関係である。
  - parent edge は、区分（翼・ブーム・ロータ・胴体のような管理のまとまり）の木に使う。
  - 読む表示は DAG View（Disperse の Rank-flow）とする。
  - （2026-12-22 追加）拡張の型の語彙に `blobRef` を足す。画像 node の `blob`・`thumb` はこの型とし、Command が参照する blob は欄の名前ではなく型から求める（[Database_Spec](../03_Spec/Database_Spec.md) 10.7）。
  - （2026-12-22 変更）実装は Grok（effort xhigh）が行う。2026-12-21 の決定では Codex（Astra high）としていた。model は [SUBAGENTS.md](../../SUBAGENTS.md) の `grok-4.7-build-fast` のままとする（agent の判断。指示は effort だけを変えている）。
- Why: 一つの node に複数の線が入る手本の図の形を、そのまま持てるのは relation edge だけで、部品構成（BOM）はもともと木ではなく DAG である。主たる親を一つ選んで parent edge にすると選び方が恣意的になり、SortedTaskView が定着しなかったのと同じ形になる。DAG View の段は relation edge だけから計算するので、後で移し替えずに済む。画像を Command に入れると push の本文の上限（32,000,000 byte）に当たり、Neo4j の export と clone も膨らむ。
- Open（agent の推奨は [画像 node の要件](../../.kiro/specs/image-node/requirements.md) の「未決」に書く）:
  - question: remote の blob の置き場と保全。
  - question: 参照されなくなった blob の削除と、端末の容量の上限。
  - question: scope の権限と blob。
  - question: 仮想候補（図の破線の node）の表し方、図面と Assembly をつなぐ relationType、受入の画像の出どころ。
- Source: 2026-10-29 akaghef「M3Eで画像ノードを用意し、添付のような形のマインドマップを書けるようにしてください。実装にはCodexAstraを用いてください。」。2026-12-21「大きいファイルはファイルベースの同期をまた作る？」（作らずに push / pull に載せる推奨への問い）、「BA2にうつる。呼び出し？」（BA2 は構成の線の持ち方の問い）、「推奨で決定。仕様をまとめる」。2026-12-22「blobRef を足す」（型の語彙に足すかの問いへの答え）、「実装はgrok xhighで」。
- Promoted: [画像 node の要件](../../.kiro/specs/image-node/requirements.md)、[Database_Spec](../03_Spec/Database_Spec.md) 3.9・10.7・10.10、[同期の思想](../../.kiro/specs/rapid-persistence-redesign/sync-principles.md)「大きいバイナリ（blob）」

## 2026-12-21-002

- Date: 2026-12-21（対話は 2026-11-25、2026-12-11、2026-12-14）
- Topic: 括る node と framework（同じ関係の子を括る書き方、framework を背後に置く構造、印、新設への圧力、framework でない木をベースにすること）
- Status: 方向のみ（あかげふの意向と選択）。その時点で記録されていなかったので、ここで記録する。保存の形は未決
- Decision:
  - 書き方は、同じ関係の子をまとめる node（括る node）を挟む形と、parent edge のラベルの形の二つのままにし、どちらも同じ triple に読めるようにする（agent の案にあかげふが同意）。括る node の役割は、情報として持つ。
  - framework に名前を付けて保存し、資産にする。枠の名前は `fw:5w1h:what` の形（接頭辞 `fw`、framework、枠）。
  - 括る node であることを示すものを「印」と呼ぶ。
  - 括る node は、保存された node と一対一にする。parent edge のラベルの形では、同じ関係が続く区間をまとめて描く（選択肢 OH1）。
  - 括る node は、普通の text の node と同じ見た目にする。
  - framework を背後に置き、それを具体化したものを前面に置くデータ構造にする。
  - 前面（具体の側）で枠を新設してよい。前面から背後の framework への参照が印になる。見せ方は、背後を透かして描くのではなく、node の描画規則の上書きで考える。
  - データ構造は、簡単に導出できるものにする。
  - framework を不用意に増やさない圧力と、自由に増やす段階の切り替えは、温度で決める。
  - framework ほど厳密でない運用も許す。framework に沿って具体化した木（例: 法人化）を土台にして、相似な形の木を作れる。特定の範囲の木が、framework でなくてもベースになれる。
- Open（agent の推奨を併記）:
  - 印の保存の形。推奨: 括る node を背後の枠 node の alias にし、印は alias の参照先とする（[Database_Spec.md](../03_Spec/Database_Spec.md) §12.2 の実体と alias と同じ形）。両端の scope が違う relation edge は、表示も配送もしない（同期の要件 R3.4、暫定）ので、relation edge では前面に届かない。
  - 型を node で持つときの定義の正本。2026-12-20-001 と同じ問いである。推奨: 2026-12-20-001 の推奨に揃え、定義のレコード（`relationTypeDef`、`extensionDef`）を正本にし、背後の枠 node はその編集口と置き場にする。表示ラベルを定義に置くことは決定済み（record-schema DA23）。仕様案の「名前と表示ラベルは背後の枠 node だけが持つ」という推奨は、これで改める。
  - framework でない木をベースにするときの追従。推奨: 追従しない。実体を複製する copy の来歴（`copyOf`）で、ベースとの対応だけを残す（§12.8「写した後も元の変更に追従する選択肢は置かない」のまま）。形だけを写す使い方と、内容ごと写して書き換える使い方の両方を許す。2026-12-20-004 の「ABox が TBox として使われる場合がある（punning）」の一つの場合として扱う。
  - 温度の入れ方。推奨: 面の温度から圧力の段（何もしない、候補を出す、仕分けを促す、確定時に断る）を導き、温度から段への写し方は agent を動かすときの設定に置く。温度の式が決まるまでは、段を設定で与える。
  - 背後の scope の置き場。推奨: 当面は前面と同じ map。今の viewer は、alias の参照先を同じ map の中から引く。
  - 拡張の欄の「項目の木」（2026-12-20-003。`codex/task-node` の `docs/03_Spec/Node_Field_Editing.md`）との関係。推奨: 値が一つの文字や数で足りる枠は拡張の欄、子の木を持つ枠は括る node とし、項目を本物の node に昇格する操作で二つをつなぐ。
  - 仕様案と、ほかの未決の項目: [08_bracket_node_and_framework.html](../ideas/60_workflow/structure_snippets/08_bracket_node_and_framework.html) の 10 節。
- Source:
  - 2026-11-25 akaghef「機械学習時にはっきりしとかないと困るけど、UXとの兼ね合いで二重基準が発生せざるをえなくてむずい。最初から多数を書くことを想定してるなら"括る"nodeを作ってぶら下げることになる。"anchor"の役割を情報として持つと良いのかな。」
  - 2026-11-25 akaghef「そう。あとframeworkに積極的に名前付けて資産化したいね。`5w1h:what`とか」
  - 2026-11-25 akaghef「"印"でいいんだけど、まず宣言してくれ」「fw:5w1h:whatにしようか。」
  - 2026-11-25 akaghef「`A -(fw:5w1h:what)-> ⊕`とすれば保存が効きそう。framworkを保存するというアイデアがあったはず。」
  - 2026-11-25 akaghef「OH1」「見た目的にはMUX nodeは普通のtextと変わらん感じにしたいと思ってる」（MUX node は括る node のこと）
  - 2026-12-11 akaghef「もう一つ案があり、FWが背後にあり、それを具体化したものが前面にある、っていうデータ構造かな。表示は特に考えていないが。」
  - 2026-12-11 akaghef「RL1 新設を具体側で許す。FWへのedgeは引かれるし、何らかの形でそれが印になれば良いなとは思っている。透かして見せる、というよりは node描画規則を上書きする、など？」
  - 2026-12-11 akaghef「KM1　簡単に導出出来るデータ構造でゃありたい。DM13　不用意にフレームワークを増やして混乱を来さないようにする圧力もどうやって履行するかが難しいところ。かといって自由に増やすフェーズもある。これを決めるのが温度なるパラメータだ」
  - 2026-12-14 akaghef「思ったのは、フレームワークほど厳密でない運用も許すということだ　例えば法人化に関して、フレームワークに沿って具体化したものをさらに土台として、相似な形のツリー構造を作るということが挙げられる　背景にタイプがあるというフレームワークの管理の仕方をさらに発展させて、特定の範囲のツリーがフレームワークでなくてもベースとなりうるやり方も許容したいと思っている」

## 2026-12-21-001

- Date: 2026-12-21
- Topic: 試験用 Neo4j に使い捨ての印を付け、試験データを掃除する
- Status: accepted
- Decision:
  - 試験用 Neo4j の残りデータを掃除する機能を付ける（2026-12-21 akaghef「じゃぁテストデータを掃除する機能もつけよう」）。
  - 掃除は消す操作なので、相手が使い捨ての試験用 Neo4j だと確かめてからにする。port の番号では確かめない。試験用 Neo4j に印を 1 つ置き、印の無い相手には、テストも掃除も何も書かない。
  - 印を付けられるのは、port 7687 ではなく、認証なしで接続できる相手だけ。本番の Neo4j は認証が必須なので、別の port に転送しても印は付かない。
  - テストは走っている間、実行中の目印を出す。掃除は、ほかの実行の目印が新しいあいだは何も消さない。
  - push 前の検査は、単体テストの前に掃除を 1 回行う。CI は、毎回新しく立てる試験用 Neo4j に、テストの前に印を付ける。
  - 実装: `scripts/neo4j/test-instance.mjs`（status・mark・clean）、`beta/tests/unit/neo4j_test_store.ts`。
- Open（agent の推奨を併記）:
  - 試験用 Neo4j を、資源（ディスク・メモリ）まで本番から分けるか。推奨: 今は分けず、ディスクが逼迫したら、大きさを制限したコンテナか別のディスクに移す。
  - Windows など、試験用 Neo4j がある他の端末に 1 回ずつ印を付ける。付けるまで、その端末の Neo4j を使うテストは止まる。
- Source: 2026-12-20 akaghef「それって本番データと隔離はできないからNeo4jの使い方間違えると本番にひびくよね？」、2026-12-21 同「じゃぁテストデータを掃除する機能もつけよう」

## 2026-12-20-004

- Date: 2026-12-20（対話は 2026-12-19〜20）
- Topic: M3E 設計対話録の決定事項
- Status: あかげふが対話で明言したものとして対話録に載っている 9 項目。文面は対話録の再構成で、発言そのままではない
- Decision:
  - M3E は Neo4j Community Edition ベース。認証と閲覧・編集の権限を自前で持たせ、権限は scope ごとに設定する。
  - Web の LLM アプリ向けのリモート MCP コネクタとして公開を検討する。経路は Tailscale を想定する。
  - 秘匿度の高い情報（住所など）は別の安全なストアに分け、鍵は管理された場所に置き、他メンバーの許可のもとで参照する。
  - AI エージェントには機密情報の生の値を渡さない。
  - 議決の基本は多数決。否決後の再審は強く禁止しない。
  - ルールの側をオントロジー（TBox）、実体を証拠（ABox）として区別する。ABox が TBox として使われる場合がある（punning。2026-12-20-001）。
  - 複数の文書を正本にせず、グラフを正本とする。
  - ファセットは scope として実装し、複数 scope にまたがる統一エンティティを導入する。名簿と組織図を代表例とする。
  - クリティカルシンキングの作法をハードコードし、AI エージェントがフレームワークに従って情報を並べることを M3E のコンセプトとする。
- Open: 対話録の「未決論点」11 件。
- Source: あかげふが 2026-12-20 に渡した「M3E設計対話録（整理版）– 論点順」の第 10 節

## 2026-12-20-003

- Date: 2026-12-20
- Topic: node の欄を、node の中でも、分解した木でも編集し、行き来する
- Status: 方向はあかげふが指定。細部は 2026-12-27 に Claude が設計した（下記）
- Decision:
  - node をさらに分解した木で、項目ごとに編集できるようにする。
  - node の中でも、そのまま編集できるようにする。
  - この 2 つの形を行き来できるようにする。
- Open（agent の推奨を併記）:
  - 分解した項目の持ち方。推奨: 保存する子 node を作らず、拡張の欄（[Database_Spec.md](../03_Spec/Database_Spec.md) §10.3）を木の形で見せる。値は欄の一か所だけに置く。
  - 出す項目。推奨: 型の定義にある欄をすべて出し、空の欄も見せる。
  - 項目の木と、本物の子 node の見分け。推奨: 枠の線を変え、項目は移動・削除の対象にしない。
  - 項目を本物の node に昇格する操作（完了条件を複数の小さな task に分けるなど）。推奨: 明示の操作にする。
- Open の扱い（2026-12-27、担当セッションの Claude の設計）: 初めの 3 点は推奨のとおりに作った。昇格の操作はまだ作っていない。仕様は [Node_Field_Editing.md](../03_Spec/Node_Field_Editing.md)。
- Source: 2026-12-20 akaghef「UXを考えて欲しいんだけど、nodeをさらに分解した木で項目ごとに編集できたらいいし、node内で編集できたらいいし、それを移りあえたらなーという」

## 2026-12-20-002

- Date: 2026-12-20
- Topic: Task node を作る
- Status: 方向はあかげふが指定。範囲は 2026-12-27-008 で決まった
- Decision:
  - money の次に Task node を作る。
  - money と Task node は別のものとして扱い、つなげて設計しない。
  - 実装は Grok に任せ、Beta で触れるようにする。branch は `codex/task-node`（`render-direct-paint` に dev-beta を入れたもの）、仕様案はその branch の `docs/03_Spec/Node_Field_Editing.md`。
- Open（agent の推奨を併記）:
  - 定義。推奨: [Database_Spec.md](../03_Spec/Database_Spec.md) §10.5 の `m3e:nodeType:task` をそのまま使う。
  - 親の進み具合。推奨: Σ 値（9.1【提案】）で数え、人に書かせない。
  - `blocked`。推奨: 先行 task が終わっていないことは `m3e:blocks` から求め、状態の `blocked` は外の事情で止まっているときだけ人が付ける。
  - 既存の `m3e:status` との対応。
- Open の扱い（2026-12-27、担当セッションの Claude の設計）: 初めの 3 点は推奨のとおりにした。`m3e:status` は文章の出来具合を示す別の欄で、Task は読み書きしない。仕様は [Task_Node.md](../03_Spec/Task_Node.md)。
- Source: 2026-12-20 akaghef「次はTask nodeを作りたい。意味分かる？」「moneyはまた別。task nodeのGUIを見た覚えがないのでみたい」「とりあえずgrokに実装させてbetaで触りたい」

## 2026-12-20-001

- Date: 2026-12-20
- Topic: 型の定義（TBox）を土台に punning していく
- Status: 方向のみ（あかげふの意向）。仕様は未決
- Decision:
  - スライダーの目盛りのような設定は node ごとに持たせず、型の側（TBox）に持つ。その型を、型としてだけでなく map の上の個体としても扱う（punning）方向で進める。
- Open（agent の推奨を併記）:
  - 型を表す node と `extensionDef`（[Database_Spec.md](../03_Spec/Database_Spec.md) §10.2）の関係。今は別のレコードである。推奨: 名前を共有する node を一つ置き、定義の正本は `extensionDef` のまま、node はその編集口と置き場にする。
  - 型の値が個体に効く規則。OWL 2 の punning では、個体としての記述はその class の instance に伝わらない。推奨: 「個体の欄が無ければ型の既定値を読む」という読み方を、継承とは別の規則として書く。
  - parent edge を分類と読まない。推奨: 分類は既にある `rdf:type` と `rdfs:subClassOf` の relation edge で書く。
- Source: 2026-12-20 akaghef「スライダーってスケールとか個別に設定するとなるとダルいね？　1~100(万円)とかならラクだけど。」「っていうTBoxをもとにpunning(ontology用語)していきたいよな？」

## 2026-12-19-001

- Date: 2026-12-19
- Topic: 画面全体を SVG で組む処理を今なくす。node type は node 単位の処理、全体の配置と合成は WebGL
- Status: accepted
- Decision:
  - **画面全体を SVG の scene として組み、それを WebGL に写す処理を今なくす。** 2026-11-22 に止めた描画トラックを再開する。2026-12-18-001 の Open は下のとおり決める。
  - **役割の分担。** node type（[Database_Spec.md](../03_Spec/Database_Spec.md) §10）は node 1 個の処理（measure と draw）だけを持つ。全体の配置は layout、配置した node・edge・選択などの合成と表示は WebGL が持つ。
  - **node type の draw の出力は、描画に依らない描画命令（`PaintCommand`）にする。** SVG 文字列や DOM を返さない。
  - **画面の描画は WebGL だけにする。** SVG は書き出し専用とし、描画命令から作る。
  - **当たり判定は、layout が返す形から計算する。** DOM・SVG 要素に問い合わせない。
  - **部品の描き方は、中身で分ける。**
    - 文字・四角・画像（アイコン）は、描画命令を直接作る。
    - 数式は MathJax の path 出力を描画命令の `path` にする。KaTeX の HTML は使わない。
    - `meeting-card` は、用意した部品の組み合わせ（§10.6）に置き換え、HTML を使わない。
    - 部品で表せない HTML は、部品 1 個ずつ画像にして使い回す（SVG の `foreignObject` を画像化の材料として使うのはこの場合だけ）。ページに差し込む SVG の scene は作らない。
  - **画像にした部品は、数式・部品の中身と倍率の段階の組ごとに 1 回だけ作り、使い回す。** パンでは作り直さない。倍率の段階が変わったときと中身が変わったときだけ作り直す。
  - **`agent-icon` を node type として足す。** データは §10 の拡張（`m3e:nodeType:agent-icon@1`、欄 `avatar` など）とし、描画は登録した measure / draw の pure function で行う。中核の `NodeType` の値にはしない。`meeting-card` の追加経路をまねない。
  - **近傍の強調（選んだ node につながる edge と node の強調）は on/off の 2 値。** 強調は共通の描画の側が持ち、node type は触れない（§10.6）。
- Open（agent の推奨を併記。2026-12-23-003 で決めた）:
  - WebGL が使えない環境の扱い。推奨: SVG に戻さず、同じタイル（2D canvas で描いたもの）を 2D canvas で並べて表示する。描画の実装は一つのまま。
  - HTML を画像にした canvas を WebGL に渡せるか（ブラウザが外部の内容を含むものとして扱わないか）。M3E を動かすブラウザで最初に確かめる。
  - Circular を Disperse の subtype にするか、配置戦略にするか。推奨: subtype。
  - 近傍の強調の on/off を置く場所。推奨: Surface View の option として保存する。
- Supersedes: [.kiro/specs/node-draw-seam](../../.kiro/specs/node-draw-seam/requirements.md) の「node を SVG/DOM fragment に描く」出力。[Incremental_Viewer_Updates.md](../03_Spec/Incremental_Viewer_Updates.md) の「WebGL 非対応時にも SVG 側の更新を維持する」。
- Why: 画面全体の SVG の scene を組む処理と WebGL へ写す処理が二度手間で、647 node の scope でそれぞれ約 170〜250 ms と約 135 ms かかる。描画機能ごとに SVG と WebGL の二つの実装が要る。node type を用意したのは、node 単位の処理を差し込めるようにし、全体の配置と表示を WebGL に任せるためである。
- Source: 2026-12-19 akaghef「FO1　ずーーっと俺無駄って言ってるのに改善されないよなー。今潰すぞ(決定)」「nodeTypeを用意したのは、ノード単位で処理し、全体配置などはwebGLに任せるためだ」「色々意見に同意する」。2026-12-18 akaghef「`agent-icon`ノードとしてデータ構造および描画ロジックを追加する」「on/off　でいいよ」。
- Promoted: [Render_Pipeline.md](../03_Spec/Render_Pipeline.md)、[Database_Spec.md](../03_Spec/Database_Spec.md) §10.6

## 2026-12-18-004

- Date: 2026-12-18
- Topic: akaghef の普段のデータを Final に置き、Beta を試験用にする
- Status: accepted
- Decision:
  - この Mac では、普段のデータの workspace（Akaghef-personal、Mac mini の hub の複製）を Final（38482）で開く。Beta（4173）は試験用の workspace（sandbox）で開く。
  - Final は短い周期で更新する。CI を通った dev-beta の commit から版を出し、版ごとに akaghef が承認する。
  - 2026-11-24 の「当面は Beta で本人のデータと試験の書き込みを分けない」運用はここで終える。
- Conditions:
  - hub の複製を開く workspace は、一つの端末で同時に一つの server だけが開く（store に server の間の排他がない）。
  - 切り替えの前に端末の Neo4j を dump して backup を取る（2026-12-18 は `~/Backups/M3E/pre-final-switch-20261218/`）。
  - Windows（Dell）は別に移す。それまで Windows 用の起動スクリプトの既定は変えない。
- Why: dev-beta の変更が速く、普段の利用がその速さに引きずられるため。開発の速さ（Beta）と使う速さ（Final）を分ける。
- Trade-off: 新しい機能が普段のデータに届くのは、Final の版を出した後になる。
- Canon: [Beta / Final の運用方針](Channel_Release_Policy.md#データの置き場)

## 2026-12-18-003

- Date: 2026-12-18
- Topic: multi agent の仕組みと M3E の線引き：メッセージを読む機能は M3E 側に置く
- Status: accepted（線引きの原則のみ。保存の有無と契約の置き場は Open）
- Decision:
  - 送受信のメッセージを Viewer で見る機能は M3E が持つ。M3E が読み取りの契約（返す項目と問い合わせの形）と表示を持ち、メッセージそのもの・配送・受領・端末間の運搬・AI agent の起こし方は Akaghef-System 側（agmsg のハブ）が持つ。Akaghef-System 側は M3E の契約に合わせた読み取りの口を実装する（port は M3E、adapter は Akaghef-System）。
  - M3E のコードに agmsg の名前を出さない。契約は agmsg 以外の送り元（AI agent のセッション間のやり取り、Discord など）でも実装できる形にする。送り元につながらないときは「読めない」と表示し、空の履歴として見せない。
  - Viewer から出す指示は map の状態として確定させ、Akaghef-System 側の中継がその確定を拾って届ける。
  - （2026-12-19 追記）メッセージは観測として扱う。観測源は AI agent の会話の履歴（Claude・Codex の session の JSONL、agmsg の送信の記録）で、M3E はそれを外部の記録として観測する。読み取りの契約は観測の snapshot の形 `m3e.orrery.v1` であり、既に M3E のコード（`validateOrrerySnapshot`）が持っている。
- 実物（2026-12-19 確認）: Akaghef-System の `tools/jsonl-observer` が Claude・Codex の JSONL と agmsg の送信の記録（agmsg の DB は読まない）を常時観測し、`m3e.orrery.v1` の snapshot を作っている。同じ場所の `m3e_sync.mjs` が、その結果を M3E の map「Agent nodes」へ、map の状態全体の POST で書き込んでいる。観測を正本に書く作りで、PJ08 の「観測は表示に重ね、保存しない」と逆になっている。
- Open（agent の推奨を併記）:
  - 観測した結果のうち、何を map に確定させ、何を見るたびに観測から読むか。推奨は、agent の node と relation edge（誰と誰、根拠となる記録の範囲への参照）だけを確定させ、メッセージの本文と稼働の状態は観測から読む。確定させる分は Command の経路で差分として書き、map 全体の POST はやめる。
  - 契約の置き場は既存の `m3e.orrery.v1` を使い、足りない項目（メッセージの件名・本文の参照・受領の状態）を足す。
  - 最初に一往復を通す実例。推奨は M3E 自身の開発タスク（担当の枠と Agent Pane が動いているため）。
- Source: 2026-12-18 akaghef「線引が難しい。だってmsgデータを閲覧する機能をM3E側においておかないとビューワで見れない。」、2026-12-19 akaghef「今本当に議論する必要あるのここだけだな。あとは一方的に進む要件ばかりだ。」「QC1 他のsessionだと逆になる。観測源をagent chat履歴とすると外部ストレージをobserveする形でかける。」

## 2026-12-18-002

- Date: 2026-12-18
- Topic: money node type と Σ（集計値）を Final に入れ、Swingby のチーム workspace で使う
- Status: accepted
- Decision:
  - money を Final に実装し、Swingby として使えるようにする。実装は Grok（fast）に任せる。
  - 描画は今回に限り、meeting-card と同じ SVG の `foreignObject` で出す。2026-12-18-001 への例外であり負債として扱う。2026-12-18-001 の Open（draw の出力、当たり判定、HTML を含む node）が決まったら WebGL に移す（2026-12-18 akaghef「OF1で、今回は例外として出して」）。
  - 公開の範囲は dev-beta の全体（origin/main より先の 17 件を含む）。money だけを切り出さない（2026-12-18 akaghef「取り込む」。OG1 money だけ／OG2 dev-beta 全部 の問いへの答え）。
  - 中身は branch `codex/money-node-mock` の試作に従う。money は拡張 `m3e:nodeType:money`（Database_Spec 10.9【提案】）、合計は Σ 値（9.1【提案】。正本に保存しない）。
- Open（agent の推奨を併記）:
  - 9 節・9.1 を【決定】にするか（あかげふの判断）。
- Source: 2026-12-18 akaghef「finalでswingbyとして使えるように実装して。 grok fastで」

## 2026-12-18-001

- Date: 2026-12-18（方針は 2026-08-26 に表明済み。記録が漏れていた）
- Topic: 描画の本筋は WebGL。SVG を元にして WebGL に写す作りをやめる
- Status: accepted（方針）。Open は 2026-12-19-001 で決めた
- Decision:
  - **WebGL を描画の本筋にする。代替経路ではない。** 新しい描画機能は WebGL の経路で作り、SVG 経路に先に作って写すことをしない。
  - 今の作り（SVG の scene を組んでから `buildWebGLRenderSnapshot` で WebGL に写す projection。2026-08-23-002 の「既存の自前 WebGL projection を使う」）は移行の途中の形であり、目標ではない。
  - [ideas/40_data/performance_scale/02_rendering_strategies.md](../ideas/40_data/performance_scale/02_rendering_strategies.md) §15 の「長期は Canvas+SVG 併用が本命、WebGL は不採用でも構わない」は、この決定で置き換える。
- Why: SVG の scene を組む処理と WebGL へ写す処理が二度手間で、647 node の scope ではそれぞれ約 170〜250 ms と約 135 ms の long task になり、scope の出入りの fps を落としている（[render-track-pause-note.md](../../.kiro/specs/node-draw-seam/render-track-pause-note.md)）。描画機能ごとに SVG と WebGL の二つの実装が要り、片方だけ直る食い違いも生む。
- Open（agent の推奨を併記。決まったら Decision に移す）:
  - SVG の扱い。推奨: 画面の描画は WebGL のみ。SVG は書き出し専用。WebGL が使えない環境の予備として残すと、二つの描画の保守が続く。
  - node type の draw（[Database_Spec.md](../03_Spec/Database_Spec.md) §10.6）の出力。推奨: SVG 文字列ではなく、描画に依らない描画命令（今の `PaintCommand` / `PaintScene`）にする。WebGL と SVG の書き出しはそこから作る。
  - 当たり判定。推奨: DOM ではなく layout の形から計算する。
  - HTML を含む node（`meeting-card`、tabular、KaTeX の LaTeX）と agent カード・NETWORK は今 SVG の `foreignObject` に頼り、WebGL を外す理由になっている。DOM の重ね表示にするか、画像にして貼るかを決める。
  - 2026-11-22 に止めた描画トラックを再開するか。止めた条件は「データ構造が固まるまで」で、§10 は 2026-11-19 に freeze v1 になった。
- Source: 2026-08-26 akaghef「WebGLは描画の代替経路ではなく、本筋にしたい」。2026-08-24「昨日、WebGLに実装をかえることをした」、2026-09-15「描画ロジックをwebGL使って改善したはずなのに今の開発版はそれが反映されてない」、2026-12-18「SVGが重いからwebGLにしようかな、と思ってたんだけど、なんでずっとその意図がないのか？」。2026-08-26 の表明が Decision_Pool に入らなかったため、その後の作業は 2026-08-23-002 の projection を前提にし続けた。

## 2026-11-28-001

- Date: 2026-11-28
- Topic: M3E を配るとき、Neo4j を同梱せず、installer が公式の配布物から導入する
- Status: accepted
- Decision:
  - M3E の installer に Neo4j と JRE を入れない。installer は、Neo4j Community の配布物（tar.gz / zip）と JRE（Eclipse Temurin）を公式の配布元から取得し、M3E 用の場所に管理者の権限なしで置き、設定（Bolt の port、パスワードを置く file、heap の上限）と自動起動を書く。
  - M3E は Neo4j に設定（`M3E_NEO4J_BOLT`、`M3E_NEO4J_USER`、`M3E_NEO4J_PASSWORD_FILE`、`M3E_NEO4J_DATABASE`）だけでつなぐ。利用者や客先が用意した Neo4j（Enterprise 版、Aura を含む）にもつなげる。
  - 外への通信が閉じた客先（air-gap）では、同じ配布物を file で持ち込んで同じ手順で置く。このときは M3E の側が GPLv3 の配布の義務（license の文書、同じ版の source の入手先）を負う。
- Conditions:
  - M3E は Neo4j Community 版の機能だけで動く。止めずに取れる backup、複数の database、RBAC に頼らない。
  - 対応する Neo4j の版を 1 か所で固定し、取得した配布物の hash を確かめる。CI の試験用 Neo4j も同じ版を使う。
  - M3E は Bolt で別 process の Neo4j と話す。Neo4j を改変して配らず、JVM の中に library として組み込まない。
  - 端末への配置は、何度でも流せる script として repository に置き、installer はそれを使う。
- Why: M3E が GPL の software の配布者になる範囲を最小にし、客先が自分の Neo4j を使える形を残すため。Neo4j Enterprise 版の商用 license は個別見積もりで、個人や小さな配布では費用が合わない。Community 版は GPLv3 で、商用の利用に料金はかからない。
- Trade-off: 導入が Neo4j の配布元と入れる先の環境（配布元の URL、Java、proxy、権限）に左右され、導入の失敗と問い合わせが増える。配る相手が増えて問い合わせが重くなったら、同梱する形を見直す。
- Open: 自動で取得して置く形が GPLv3 の「配布」に当たるかは、最初の客先案件の前に弁護士に確かめる。
- Source: akaghef の 2026-11-28 の決定（「同梱せず、間接導入で確定」）。

## 2026-11-27-002

- Date: 2026-11-27（本流への記録は 2026-12-27）
- Topic: HTML を載せる node の種別と、射影の役割
- Status: あかげふが決定。仕様と実装は本流に入っていない（issue #123）。
- Decision:
  - HTML を載せる node の種別は `m3e:nodeType:html`（生の HTML）、`m3e:nodeType:component`（登録済みの component）、`m3e:nodeType:browser`（URL のページ）の三つである。生の HTML を node に保存することを禁じない。開発の速さを優先するためである。
  - 射影が作るのは、組み替えるための面だけである。構造の変更は下書きであり、書き戻しで確定する。射影はモードを持たない。体系を読むためだけの面は extract で作る。
- 本流との食い違い: 本流の `Database_Spec.md` は「生の HTML は node に保存しない」「射影のモードは observe と work」のままで、実装も observe モードを使っている。この決定に合わせて直す（issue #123）。
- Source: ブランチ `codex/html-node-types` の `docs/03_Spec/Database_Spec.md` 10.5 節と 12 節の【決定】（akaghef、2026-11-27）、`.kiro/specs/rapid-persistence-redesign/record-schema.md` DA41。あかげふの発言そのものは、この記録に写していない。

## 2026-11-27-001

- Date: 2026-11-27
- Topic: M3E の database と永続・検査・query は Neo4j
- Status: accepted
- Decision: Neo4j が永続する現在状態・map の表示・全ての検査と query を担う。確定は 1 回の Neo4j の write transaction で行う。journal は Neo4j の `Commit` node に置く端末と remote の交換記録であり、状態の保存先ではない。snapshot はある seq の時点の Neo4j の状態で、別の snapshot ファイルや JSON の database は置かない。JSON は push / pull / clone の wire format と export に用いる。
- Why: 永続する現在状態と確定・検査・読み出しを同じ database で扱うため。
- Next: `neo4j-database-design.md` に従い、通常 Beta の保存・検査・読取りと clone / export を Neo4j に接続する。
- Source: akaghef の 2026-11-27 の決定、[Neo4j を database にする設計](../../.kiro/specs/rapid-persistence-redesign/neo4j-database-design.md)。
- Promoted: [DB 仕様書](../03_Spec/Database_Spec.md)、[ADR 014](../09_Decisions/ADR_014_Journal_Canonical_And_Neo4j_Engine.md)

## 2026-11-18-001

- Date: 2026-11-18
- Topic: node などが表示する短い名前を label と呼ぶ（Neo4j label との区別）
- Status: accepted
- Decision:
  - node、scope、relation edge、map、workspace が表示する短い名前を、M3E では label と呼ぶ。text とは呼ばない。
  - Neo4j の分類の札を指すときは、必ず「Neo4j label」と書く。M3E の nodeType や tag は Neo4j label に写せる。
  - tag は分類の印を指す。
- Why: text は nodeType の既定値 `text` と同じ語になり、details や note の本文とも紛れる。relation edge・scope・map・workspace はすでに label を使っている。RDF の `rdfs:label`、Wikidata、Graphviz など、表示名を label と呼ぶ用法が主流で、分類の札を label と呼ぶ Neo4j は少数派である。
- Next: Glossary に label と tag を載せる。node の record の欄名 `text` を `label` にそろえるかは保存データの schema の変更なので、一度きりの data migration に含めるかを別に決める。
- Source: akaghef の 2026-11-18 の決定（「labelのままでよい」）。

## 2026-10-17-001

- Date: 2026-10-17
- Topic: Lane Surface View の追加と relation edge の任意属性
- Status: accepted
- Decision:
  - `Lane` を Surface View の第6種として追加する。root 直下の子 node を `children[]` の兄弟順序に従って並行するレーンへ投影し、孫 node 間の relation edge を主線として表示する。
  - `System` はレーンに整列できないフローチャート様の構造を扱い、既存 subtype `containment / module / architecture` を維持する。
  - `GraphLink.attributes` に任意の key-value data を持たせる。実現段階などの情報は Content、`LinkStyle` への写像は Style として扱う。
  - レーン順、孫 node の所属、relation edge の親 node ごとの集計、レーンを飛び越す関係、relation edge のない異なるレーンの孫 node の組は導出値とし、保存しない。選択から計算する内訳の線は relation edge とせず、Lane view の Topology に含めない。
  - 図式内の孫 node に識別コードを付けない。
  - 2026-10-25 変更: Lane は scope の Surface View で、root はその scope の root node とする。scope でない node を root にする操作と保存は廃止した（akaghef）。
- Why: 層状の図式を既存の tree と relation edge で保持しながら投影する方式を定義し、フローチャート様でレーンに整列できない System view と区別するため。
- Next: beta の `GraphLink` 型への属性追加と Lane view 実装は別タスク。
- Source: akaghef の 2026-10-17 の決定。
- Promoted: [../03_Spec/map_layout_modes.md](../03_Spec/map_layout_modes.md), [../03_Spec/Data_Model.md](../03_Spec/Data_Model.md), [../09_Decisions/ADR_013_Lane_Surface_View.md](../09_Decisions/ADR_013_Lane_Surface_View.md)

## 2026-09-03-001

- Date: 2026-09-03
- Topic: Radial Surface View の復活（ADR_010 を supersede）と Disperse との関係確定
- Status: accepted
- Decision:
  - **Surface View 正本を5種に戻す: `Tree / Axial / Radial / Disperse / System`。**
  - **Radial と Disperse は同一の力学による配置の計算（WebCola）を共有し、親子関係の投影方式だけが異なる**: Radial は親子を **parent edge** で描画（relation edge も表示）。Disperse は親子を **入れ子（group/包含）** で描画（画面の線は relation edge のみ）。
  - ADR_010 が指摘した「角度系（clockwise/counterclockwise/balanced）の実装実体が無かった」という事実認定は維持し、**角度系 option は正本から削除したまま**にする。Radial 概念自体を無効とした結論のみを撤回する。
  - Radial / Disperse の subtype は `scatter`（人が置いた座標をそのまま使う）/ `force`（力学配置）の2つに統一。**`cluster` subtype は廃止** — tree の group 投影は Disperse の切替可能な subtype ではなく、Disperse の既定の親子表現そのものであるため。
  - **全 Surface View は同じ tree（+ relation edge）構造の上に立つ**、という前提を正本の「意味上の分離」に明記した。View 間の違いは構造の有無ではなく投影方式の違い。「自由配置」はレイアウトアルゴリズムの性質であり、データ構造が自由という意味ではない。
  - Radial に group 投影は無いため、collapse した部分木は縮約されて単なる1ノードになる（Disperse と同じ「縮約」操作だが footprint を持たない）。
- Why: ADR_010 は「Radial は Tree と実体を共有していた」という正しい観察から、「Radial 概念自体が無効」という誤った結論に踏み込んだ。akaghef が Radial(parent edge)/Disperse(group) という固有の意味を与えたことで、角度系に依らない正当な区別が成立する。また「木だから自由配置という説明はおかしい」という指摘により、Surface View 全体の構造記述を「構造の有無」から「同一構造の投影方式」へ訂正した。
- Next: seam lab（layout-lab）に Radial の scatter/force コントロールを追加。Disperse の実装（`disperse_layout.ts` 等）と配置の計算を共有させる形で Radial を再導入する。角度系コードは復元しない。
- Source: 2026-08-27 akaghef「radial, disperseの違いがわからないという話だったが、両者を復活させたい。ラディアルは親子のエッジを表示する。グラフリンクも表示する。一方でディスパースは、親子同士はエッジではなく、入れ子のカテゴリとして表す」+「構造としては木だから[Radial/Disperseが自由配置で構造を持たないかのような]説明は変だ」
- Promoted: [../03_Spec/map_layout_modes.md](../03_Spec/map_layout_modes.md), [../09_Decisions/ADR_012_Radial_Surface_View_Restoration.md](../09_Decisions/ADR_012_Radial_Surface_View_Restoration.md)
- Superseded in part by [2026-10-17-001](#2026-10-17-001): Surface View の種別一覧と layered architecture 図の対応のみ。Radial / Disperse の決定は維持する。

## 2026-08-29-001

- Date: 2026-08-29
- Topic: Agent Orrery — 公開範囲の緩和 / 色規約 / vault 往復 A / field 単位所有権 / Agent Card / connector
- Status: accepted
- Decision:
  - **session 本文の公開制限を緩和する（DC18）。** これは akaghef の目が行き届いている PC 全体の情報を集約するツールであり、`Title` / `msg` の生テキストを M3E map に出してよい。A-sys `data-classes.md` の fail-closed 分類は、A-sys が個人のメール・ノートを抱える文脈のものであって、自分の agent の session を自分で観測する文脈には適用しない。残す境界は「map を M3E の外へ配布・公開・共有する経路を作るときに改めて判断する」の1点のみ。
  - **色は7色の統一規約に従う（DC19）。** 正本 `.kiro/steering/color_semantics.md`。**map 全体の規約であり agent 固有ではない。** 青=正常稼働 / 黄=判断待ち / オレンジ=停滞・要注意 / 緑=完了 / 赤=異常 / 灰=アーカイブ / 白=未配色。色数を増やさず、表せない区別は文字・形・線種で表す。lifecycle state 10種はこの7色へ写像する（`unobservable`=白、`disconnected`=赤、`completed`=緑）。
  - **vault 往復は「同じ map を保つ」（DC20、A 案）。** export → 編集 → import は同じ node を更新する。`md_writer` / `md_reader` が既に持つ `m3e.nodeId` 方式を vault 経路へ適用する。現行実装は毎回新規採番であり、**Orrery に限らず vault 往復するすべての map で node 同一性が失われている**。Agent Orrery とは独立のデータ整合性の欠陥として本 ADR のスコープ内で直す。
  - **所有権は node 単位ではなく field 単位（DC21）。** body=人 / `m3e:actor.*`=connector（毎観測で上書き）/ `m3e:role.*`=人（connector は初回のみ提案）/ Realm・Name=connector / prefix なし attribute=人。node 全体に持ち主を1つ割り当てる設計では「connector が生やした node に人が書き足す」が解けない。**Agent Card に出るものは全部 connector のもの、カードに出ない本文が人のもの。**
  - **Agent Card の表示要素（DC22）。** icon / Realm, Role, Name / Title / msg / model, time, state。icon は Role 層に付ける。`Realm` を出し `team` は出さない。`time` は表示時に計算し保存しない。外枠は attention（色・太さ）+ Actor 多重度（重なり）を提案、最終決定は seam lab で目視。
  - **用語: `connector`。** backend で session データと M3E データをつなぐスクリプトをこう呼ぶ（akaghef 命名）。旧称「観測スクリプト」「observer」は使わない。
- Why: Codex draft と Director が A-sys の fail-closed 分類を過剰適用し、`msg` が読めないカードを要求していた。attention routing の判断に使えないため可読性を優先する。色は規約が存在せず spec ごとに決まる恐れがあったため map 全体の規約として先に固定した。vault 往復 A は akaghef 決定（「A 側に決定する。ある程度大胆な変更を加えて良い」）。field 単位所有権は、node 単位 provenance では「connector が生やした node に人が書き足す」が上書きか放置の二択にしかならないため。
- Next: Codex 2本を dispatch 済み — (1) `codex/vault-node-identity` で vault 往復の identity 保存を実装、(2) `codex/agent-orrery-map` で requirements を DC1〜DC22 へ改訂。`model` 名が実データから取得可能かは (2) で調査させる。残る未解決は IS5（agmsg endpoint の session 解決）、IS8（replay の扱い）、IS9（未配置の受け皿の表現）、IS13（edge type 語彙）、IS14（attention の観測条件）、IS15（human agent への lifecycle 適用）。
- Source: 2026-08-29 akaghef「なぜ session 情報の漏洩を懸念するのかがよくわからない…漏洩の懸念は完全に過剰」「色に関しては規約を統一したいため、規約に追加してほしい」「A 側に決定する。ある程度大胆な変更を加えて良い」「バックエンドでセッションデータと M3E データをつなぐ役割のスクリプトをコネクタと呼ぶことにする」、および Agent Card の手描き設計
- Promoted: [../09_Decisions/ADR_011_Agent_Orrery_As_M3E_Map.md](../09_Decisions/ADR_011_Agent_Orrery_As_M3E_Map.md) / [../../.kiro/steering/color_semantics.md](../../.kiro/steering/color_semantics.md)

## 2026-08-27-001

- Date: 2026-08-27
- Topic: Agent Orrery 設計の改訂（2026-08-26-001 を更新）
- Status: accepted
- Decision:
  - **plugin kernel は今回作らない。ただし後から抽出できる形にする。** `260808_agent_mapping_plugin_boundary.md` の AC1〜AC5（Surface / Schema / Command / Event / Adapter registration）を後から抽出できるよう、agent 固有の語彙・状態・描画規則を viewer 本体に直接埋め込まない。ADR_009 §3 の凍結の解除条件を「実需 query 3件」から「抽出可能性の確保」へ置き換える。
  - **粒度は2層ではなく3層。** Role / Contract（永続・Authoring Map）+ Actor Instance（runtime）+ Telemetry（ephemeral・正本に混ぜない）。`Role CRUD` と `Actor CRUD` を別操作として扱う（Delete Role = 組織再編、Delete Actor = プロセス終了）。
  - **scope owns binding, plugin owns realization.** Role は実行体ではなく `callable-ref`（`hermes://` / `codex://` / `exec://`）への binding を持つ。Role の記述に runtime 実装の知識を入れない。Role を node と scope のどちらで持つかは IS11 で決める。
  - **UX の中心は agent 一覧ではなく Attention Routing。** 目的は監視 dashboard ではなく externalized executive function。自走 agent は薄く、人間への attention が立ったものだけ前景化する。人間と全 agent を常時 edge で結ばない。「人間の判断待ち」は state の一つではなく最上位の軸として扱う。
  - **edge に type を持たせ、edge-type 射影を初回から入れる。** 全 edge を常時表示しない。prototype が既に 89 nodes / 163 links であり、Goal Graph 同居で確実にスパゲッティ化するため後回しにできない。「同じ map に置く ≠ 同じ hierarchy に押し込む」。
  - **agmsg との境界を6条で規定（DC16）。** agmsg の agent は destination であって Role ではない。team は transport 境界であって project ではない。delivery state（`queued/delivered/read/handled/failed`）と agent lifecycle state を別体系にする。unread は attention ではない。read-only 観測は agmsg の SQLite を直接読み、`inbox` / `watch` / `check-inbox`（read cursor と `read_at` を変更する）を使わない。agmsg が既に持つもの（destination identity、roster、inbox/history、read cursor、delivery state、watcher/actas lock、spawn/despawn）を Orrery 側で作り直さない。また agmsg message には provenance が無い（35件中 `session_id` column なし、`thread` 0/35、`message_id` 0/35）ことを前提にする。DC7 の「polling しない」は M3E 自身の session 観測に対する規定であり、agmsg 内部の5秒 polling は対象外。
  - **Role は node / scope の二択ではない（DC17）。** Role の定義域は **role 定義 scope**（role 一覧がそこにある）、Role の実体はその scope 内の **node**（`callable-ref` binding を持つ）、agent からの参照は agent node の**属性**であり構造上は agent node 配下の **alias node** が Role 実体を指す。その alias は通常 agent node に **collapse** されて見える。Role ごとに個別のネットワークが集計・射影される。既存の scope / alias 仕様（実体ノードは単一 scope 所属、他 scope からの再利用は alias 経由のみ、alias は read-only 参照ノード）の素直な適用。
  - **今回の主語は Agent、完成形の主語は PJ。** 最終形は Why(GOA) → What(Work) → Who(Org) → Now(Runtime) → With what(Resource) を typed edge で接続し、任意の稼働 agent から Actor → Role → Task → Objective → Goal を逆に辿れる状態。GOA 側の語彙定義は今回行わない。
- Why: 2026-08-26-001 は ADR_009（2026-07-19）を根拠に plugin を out-of-process と確定したが、その後に akaghef から提示された設計会話2本（2026-08-08 / 2026-08-24）はいずれも「M3E 側に受け口を作る」方向を向いていた。**最も古い ADR を最新の意思として扱っていた**ため改訂する。3層分割・Role/Actor CRUD 分離・attention routing・typed edge 射影は 08-08 の会話に含まれていたが、26-001 の時点では入力に無く欠落していた。
- Next: agmsg の思想と実データ構造を調査中（IS12）。agent が個体か宛先か役割か、team が何かが DC3 の3層と衝突しないかを確認してから requirements draft を再発注する。worktree `agent-orrery-map` は作成済み、初回 draft は前提不足のため発注を取り消した。
- Source: 2026-08-27 akaghef「設計会話を話し忘れてたので追加」（`docs/ideas/260808_agent_mapping_plugin_boundary.md`）、および「agmsg の思想はチェックすべき」
- Promoted: [../09_Decisions/ADR_011_Agent_Orrery_As_M3E_Map.md](../09_Decisions/ADR_011_Agent_Orrery_As_M3E_Map.md)

## 2026-08-26-001

- Date: 2026-08-26
- Topic: Agent Orrery を M3E の map として実装する
- Status: accepted
- Decision:
  - **`plugin` は out-of-process に確定。** viewer 内 plugin API（`renderNode` 等）は作らない。agent node の管理は out-of-process スクリプトが行い、`CodexAppServer` による M3E 駆動（実装済み）を使う。M3E の背後にエージェント1体が総合判断を持つ。
  - **Orrery は map のデータであり Surface View ではない。** Surface View は ADR_010 の4種のまま。Tree でも Disperse でもいずれの view mode でも見られる。既定は Disperse の force。
  - **node 粒度は「役割」。** project node 配下に agent（役割）node を置いて担当を可視化し、session は子 node または属性として束ねる。ADR_009 §2 の `Agent = Session 1:1` は**観測層の粒度としてのみ**維持し、map の node 粒度には適用しない。map には agent 機能を持つ node と普通の node が混在する。
  - **初期は read-only。** 既存の会話セッションを観測して node を生やす。node は固定であり mutation の対象ではない。操作は役割配置 / メッセージ送信 / 確認 / セッションを開く。
  - **「終了」と「観測不能」を別ステータスにし、どちらも node を残す。**
  - **Goal Graph を同スコープに含む。** agent に対応しない node を inner node として同じ map に置く。
  - **polling せず、agent セッションのファイル変更検知で観測する。** ただし現行 prototype の Claude セッション過剰カウントを M3E へ移す前に精査する。
  - **provenance（誰がこの node を生やしたか）は day-1 で入れる。** データ置き場自体は後決めでよい。
  - **project 配下への配置は規則ではなくエージェントが判断する。** 観測スクリプトは未配置の受け皿に node を生やすだけ。cwd / gitBranch はヒントとして渡す。（使える手がかりが `cwd` のみで粒度が混在しており、repo と project も 1:1 ではないため。DC10 の「役割配置」がここで実体を持つ）
  - **state 語彙は M3E 側で一本化して切り直す。** backend 9種 / UI 10種の二重体系は引き継がない。「正常終了」「観測不能」「切断」を分離し、live projection が生成しない `speaking` / `listening` / `negotiating` は採用しない。
  - **コードの canonical owner は M3E repo。** prototype は参照実装として引き継ぎ、dedup / state 判定 / projection 生成は M3E 側で書き直す。プロセスとしては out-of-process のまま。
  - スコープ外: port / anchor、trace 保存、L1〜L4 介入操作、WebGL 前提の LOD 設計。
- Why: ADR_009 は凝集先・Disperse 解釈・out-of-process plugin を決めたが、plugin 契約 / runtime 観測契約 / map 登録手続きが未確定だった。そこへ引き継いだ設計会話（viewer 内 capability plugin 前提）が入り、`plugin` が二義になっていた。node 粒度を役割にするのは、session 単位だと resume / fork / subagent による JSONL 分裂がそのまま node 増殖になるため（prototype の Claude 過剰カウントがその症状）。provenance だけ後決めにできないのは、script が生やす node と人が書く node が混在する map で、所有者の区別が事後に復元できないため。
- Next: IS1 / IS2 / IS3 / IS7 は解決済み（Claude 過剰カウントの原因は fork / clone lineage を session ID 単位で別登録していたこと。7 family / 22 files が registry 上 19 ID、logical family 換算で12件の余剰）。残る IS4（描画要素語彙）、IS5（agmsg endpoint 解決）、IS6（公開範囲）、IS8（replay の扱い）、IS9（未配置の受け皿の表現）、IS10（provenance の具体形）は spec 段階で決める。次は Codex に requirements draft を発注する。
- Source: 2026-08-26 akaghef「agent mapping の M3E plugin 化を施行する。map のひとつを agent orrery として稼働する」および UD1〜UD15 への回答、稼働中 prototype の画面（AGENTS 88 / 89 nodes / 163 links / 72.0h window）
- Promoted: [../09_Decisions/ADR_011_Agent_Orrery_As_M3E_Map.md](../09_Decisions/ADR_011_Agent_Orrery_As_M3E_Map.md)

## 2026-08-25-001

- Date: 2026-08-25
- Topic: Radial Surface View を廃止し Tree へ畳む
- Status: accepted
- Decision:
  - **Surface View 正本は `Tree / Axial / Disperse / System` の4種**とする。Radial を廃止する。
  - 旧「Mind Map」「`balanced-tree`」は **Tree の両側 preset**（`direction: left/right`）として扱う。
  - 現況のコード・UI・seam lab から Radial / 内部 mode key `mindmap` の実体を削除する。**残す痕跡は git 履歴と ADR_010 のみ。**
  - 保存スキーマ上の legacy 値としての読み取り互換は維持し、Tree の両側 preset へ移行する。移行実装は D2 に合わせる。
- Why: canon の Radial は `clockwise / counterclockwise / balanced` という角度系を規定していたが、**実装は一度も角度配置を持たず**、direction は Tree と同じ `left/right` / `left` / `right` だった。実ブラウザで描画すると両側 Tree そのものであり、port 選択の経路も Tree と共有されていた。固有の幾何を持たないまま実体を共有し、同じものに名前が2つある状態だった。`03d1fc3` で Tree の direction 規則が Radial へ流入し接続線がノード矩形を貫通した不具合は、この重複の症状（Logic Chart = Tree preset では同条件で発生しない）。
- Next: viewer / PN / adapter / edge port / seam lab / テストから Radial を削除。`map_layout_modes.md` の正本規定を4種へ改訂。非正本のアルゴリズムカタログと legacy スキーマ節の `balanced-tree` は履歴として残す。
- Source: 2026-08-25 akaghef「OP2に決断。残骸は履歴とADRだけでいいので、現況からはRadialは消し去って。seam labも含め」
- Promoted: [../09_Decisions/ADR_010_Radial_Surface_View_Removal.md](../09_Decisions/ADR_010_Radial_Surface_View_Removal.md)

## 2026-08-23-003

- Date: 2026-08-23
- Topic: Disperse の配置の計算に WebCola を採用
- Status: working-agreement
- Decision:
  - **Disperse の配置の計算は WebCola**（cola.js）。理由は思想の適合であり、ベンチマークによる選定ではない（akaghef 指示「実測はしない。思想で決める」）。
  - 要件3つ（**矩形の非重複** / **group が第一級** / **collapse で縮約**）に対し、WebCola は制約ベースで「傾向でなく保証」を与え、矩形非重複と group を第一級に持つ。ほぼ一対一で対応する。
  - **d3-force は不採用**: 衝突が円で矩形の非重複を保証できず、group を自作することになる。
  - **elkjs は不採用**: compound は native だが思想の重心が層化（Sugiyama）された図であり、「近接と密度で読む」Disperse の主眼と向きが違う。既存決定 2026-06-06-001 の elkjs 優先は `Axial.subtype=pipeline` / `System.subtype=architecture` の文脈で、Disperse には射程が及ばない。
  - **renderer 一体型ライブラリ（sigma.js / cosmograph 等）は採らない**。描画は既存の自前 WebGL projection を使い、layout は headless で座標のみ返す。
  - 既知リスク: WebCola は開発が停滞気味。思想の適合と保守性は別問題として認識する。
  - **実装より先に layout を決める**（akaghef 指示「レイアウトを決めるのが seam lab の優先だ」）。group 境界の描画有無 / group 間分離量 / collapse 時の super-node footprint / 縮約時の edge 集約規則の4点は、seam lab のコントロールとして出し目視で決定する。
- Why: 自作は既に劣化コピー（viewer の `runScatterSimulation`）として存在しており、規律（焼きなまし・衝突・決定論）を欠いている。ライブラリ選定を実測で行うと、決めたい対象（どう見えるべきか）ではなく数値に引きずられる。
- Next: `disperse-lab` を seam lab として立て、上記4問をコントロールとして出す。受け入れ条件は `synthetic-100-varied-boxes` で 重なり0 / アスペクト比上限 / 充填率下限。
- Source: 2026-08-23 akaghef「web colaに決定して、まとめて、seam labとして実装を作り上げてください」
- Promoted: [../04_Architecture/Disperse_Layout_Design.md](../04_Architecture/Disperse_Layout_Design.md)

## 2026-08-23-002

- Date: 2026-08-23
- Topic: Disperse の目的と、tree を group 階層として使う粗視化設計
- Status: working-agreement
- Decision:
  - Disperse の主眼は正本どおり **空間的近接・クラスタ・関係密度**（[map_layout_modes.md](../03_Spec/map_layout_modes.md) 意味上の分離）。
  - **tree は Disperse の配置ではなく group の階層を担う。** collapse が graph の縮約になり、粗視化レベルを人間が選べる。tree の深さ = 繰り込みの梯子。
  - 力学配置の対象は **collapse 状態で縮約された可視グラフ**。collapse した部分木は 1 super-node へ縮約し、edge は super-node へ集約する。
  - subtype `cluster` は tree の group に対応づける。
  - **現行実装は Disperse ではない**: `layout_port.ts` の Disperse 分岐は leaf を Y に等間隔で並べ depth を X に送る rank-flow tree seed（横倒しの Tree）。近接・密度を一切表現していない。「直す」ではなく「未実装なので実装する」が正しい認識。
  - **rank-flow seed を残して衝突緩和だけ足す案は目的違反として却下**（整った Tree が増えるだけ）。
  - **自作しない**。力学配置・group 対応 layout は既製ライブラリに寄せる（全体規則 + Decision 2026-06-06-001「新規の大規模 graph layout を自作しない」）。group / compound 対応が選定基準に入る。
  - Disperse は `layout_port.ts` の seed と viewer の `runScatterSimulation()`（収束条件なし）に **二重実装**されている。Tree と同様に単一 seam へ寄せる。
- Why: 目的（近接・密度）を定義しないままパラメータ調整すると、Tree の別表現を作り込むだけになる。tree を group 階層に使う設計は M3E の spine をそのまま多重解像度の梯子に転用でき、collapse という既存操作が粗視化の操作子になる。
  - **粗視化の操作子は既存の collapse をそのまま使う**（Disperse 専用のレベル概念を別に持たない）。
  - **subtype の対応**（正本 line 67 の「自由配置・クラスタ・力学配置」に対応）: `scatter`=自由配置（座標は人が置く。計算しない）/ `cluster`=tree group を空間的まとまりとして見せる / `force`=edge の張力と斥力で座標を決める。**各 subtype の定義文は正本に未記載**（列挙のみ）。
  - **renderer と layout を分離する**: 描画は既存の自前 WebGL projection（`beta/src/browser/webgl_projection.ts`、branch `codex/webgl-rendering-projection-phase1`、735行、外部ライブラリなし）をそのまま使う。layout は **headless で座標だけ返すライブラリ**に限る。sigma.js / cosmograph のような renderer 一体型は自前 WebGL と二重になるため採らない。
  - ライブラリ候補は group 対応を基準に: `webcola`（group が第一級）/ `elkjs`（compound、既存決定 2026-06-06-001 で優先指定）。`d3-force` は平坦なので今回は不利。
- Next: subtype は `force` 1本から着手する案を検討。`space` を Disperse に通す（密度が主眼である以上、本質パラメータ）。`MapSurface` に `subtype` / `space` が無く kind が legacy `scatter` のため migration が要る。受け入れ条件は `synthetic-100-varied-boxes` で 重なり0 / アスペクト比上限 / 充填率下限。WebGL なら大 N を描けるので、force を worker で回し座標を stream する構成を検討できる。
- Source: 2026-08-23 akaghef「そもそもDisperseはどういう目的か？」「groupの階層をtreeで記述しておくと、collapseで粗視化が自然にできる。graphの縮約がよくわかる」+ Codex read-only 診断
- Promoted: [../03_Spec/map_layout_modes.md](../03_Spec/map_layout_modes.md)（意味上の分離に「Disperse と tree の関係（粗視化）」を追加）

## 2026-08-23-001

- Date: 2026-08-23
- Topic: layout 用語の統合（direction 一語化、`both` 廃止、space と数値の一本化）
- Status: working-agreement
- Decision:
  - **`direction` は1語**。値は `left/right` / `left` / `right` / `up/down` / `up` / `down`（+ view 固有: Radial の clockwise / counterclockwise / balanced、System の free）。
  - **`both` は廃止**。分かりにくいため、水平両側 = `left/right`、垂直両側 = `up/down` と明示する。
  - `branchDirection` は廃語。`direction` へ統合する（コードが正本を2語に割った drift）。
  - **`space` は1語**（tight / normal / loose）。`density` は廃語。`spacing{nodeGap,levelGap,padding}` は `space` の展開値であり、独立入力チャネルにしない。
- Why: 正本 [map_layout_modes.md](../03_Spec/map_layout_modes.md) に元から1語で定義されていたが、実装が `LayoutDirection`/`LayoutBranchDirection`、`LayoutDensity`/`spacing` に分割し drift した。`density` の `balanced` は Radial の `direction=balanced` と衝突していた。
- 実測（layout-lab, 2026-08-23）: Tree では nodeGap 14→200 も density balanced→spacious も `2579 x 882` で不変。同設定で Radial は `3454 x 4384`。原因は [layout_port.ts:254](../../beta/src/shared/layout_port.ts) 等の `config.mode === "tree" ? LAYOUT.columnGap : config.columnGap` ハードコード分岐。**最優先 view の Tree で間隔設定が無効**。
- Next: 用語確認フェーズ完了後にコード reconcile（`branchDirection`/`density` 廃止、Tree ハードコード撤去、`space`→数値の一本化）。`direction` 変更後に `branchSide` が再計算されない件も同時に扱う。
- Source: 2026-08-23 akaghef 指示「bothは分かりにくい。bothをleft/right, up/downとせよ」「gapとdensityがダブってそう。数値と連動するようにすべき」
- Promoted: [../03_Spec/map_layout_modes.md](../03_Spec/map_layout_modes.md), `.kiro/steering/ui_view_taxonomy_and_ports.md`

## 2026-07-19-001

- Date: 2026-07-19
- Topic: general graph editor の Surface View 帰属（Disperse。System は別系譜のまま凍結）
- Status: working-agreement
- Decision:
  - **general graph editor（一般 property graph の編集 UI）は Disperse に載せる**。新しい Surface View 名は増やさない（steering 拘束規則1）。
  - **System view は LangGraph 的 system diagram の系譜**（PJ04 / MDD / Template System 線）であり、general graph editor とは全く別物。**凍結を維持**する。general graph 需要を理由に System を解凍しない。
  - これは 2026-07-18-002（Tree 最優先 / Disperse 最大エフォート / 他凍結）と整合: general graph editor は Disperse 主戦場の中身になる。
  - コンセプト正本 = playground 成果物群: LLM Graph Conversation Protocol（`04_Architecture/`、Phase 0 / federated 版）+ Agent Orrery（`docs/tasks/agent_network_dashboard_reference_260707/`）。
- Why: System と general graph は「ノードとエッジがある」見た目が似るだけで、System = 実行系 diagram（LangGraph 的 flow）、general graph editor = 知識・関係の property graph 編集と意味論が異なる。混ぜると表示意味が衝突する（2026-06-06-001 の教訓と同型）。
- Next: spec 設計は Federated_Semantic_Source + ADR_008 + LLM Graph Conversation Protocol（graph ops / owner routing）前提。表示・編集は Disperse(force-link) + `@xyflow/react` / `elkjs` 優先（2026-06-06-001 準拠）。kiro-discovery で枠切り後、Codex に spec ドラフト dispatch。
- Source: 2026-07-19 akaghef 指示「system diagramはlanggraph的な方向性なので(ぜんぜん違う 凍結したままにする)、disperseが正しい」
- Promoted: （未）

## 2026-07-18-003

- Date: 2026-07-18
- Topic: S16 — federated canonical source と Neo4j role の concern 分離
- Status: accepted-for-phase-0。Rapid の database は [2026-11-27-001](#2026-11-27-001) と [ADR 014](../09_Decisions/ADR_014_Journal_Canonical_And_Neo4j_Engine.md) により Neo4j で確定。この項目の Demand Gate は cross-source query 用の shadow materialization に適用する。
- Decision:
  - repository、Obsidian、M3E-local、external provider は durable concern ごとに局所 canonical source を持ち、同じ concern の canonical owner は一つにする。
  - 外部 source が所有する content / assertion を Neo4j に載せた record は materialization とする。
  - M3E が所有する accepted Deep entity / assertion は、activation gate 通過後の Neo4j canonical runtime 対象とする。portable recovery evidence を別 failure domain に維持する。
  - proposal、pending assertion、ownership transfer は journal を canonical source とし、Mermaid / TOON は会話用 projection とする。
  - UI、human、AI、bot、CI の確定 write は共通 Command boundary で owner へ route する。M3E-owned accepted graph だけが Neo4j owner adapter に到達する。
  - Rapid occurrence と Deep entity は別 identity とし、many-to-many entity binding で接続する。
  - Neo4j shadow は、実運用由来の cross-source query 3 件を input、expected result、source revision 付きで固定するまで開始しない。
  - SQLite は M3E-native Rapid local persistence として継続し、PostgreSQL / collaboration state / global graph を別 concern として選定する。
- Why: 単一 SQLite へ repository 情報を複製すると Git / bot / CI から正本が見えず、双方 write で dual-canon になる。一方、Neo4j を全 source content の唯一の正本にすると局所 ownership、diff、offline recovery、provider responsibility を失う。既存の「Neo4j 正本」判断は M3E-owned accepted graph concern に限定すれば両立する。
- Next: repository-local semantic source の file-read use case を先に実証し、3 件の query evidence が揃った時点で Neo4j deployment / edition / canonical-subgraph recovery ADR を起票する。Principle への昇格は現時点では行わない。
- Source: 2026-07-18 の本スレッド、PR #74、Claude Fable review、同日 Decision `2026-07-18-001`
- Promoted: [../01_Vision/Strategy.md](../01_Vision/Strategy.md), [../03_Spec/Federated_Semantic_Source.md](../03_Spec/Federated_Semantic_Source.md), [../04_Architecture/Federated_Semantic_Graph.md](../04_Architecture/Federated_Semantic_Graph.md), [../04_Architecture/LLM_Graph_Conversation_Protocol.md](../04_Architecture/LLM_Graph_Conversation_Protocol.md), [../09_Decisions/ADR_008_Federated_Canonical_Sources.md](../09_Decisions/ADR_008_Federated_Canonical_Sources.md)

## 2026-07-18-002

- Date: 2026-07-18
- Topic: Surface View の投資優先度（Tree → Disperse、他は凍結）
- Status: working-agreement
- Decision:
  - **Tree = 最優先**。ほぼ出来ているので、仕上げ（完成度・検証固定）に最初のリソースを充てる。
  - **Disperse = 次点。最大のエフォートを割く**主戦場。
  - **Axial / Radial / System = 放置（凍結）**。新規の実装・spec・検証投資をしない。non-regression（既存挙動を壊さない）だけ守る。
  - 検証直積（Development_System.md §2.4）の第3軸はこの優先度で剪定する: golden 表・lab・目視ゲートの対象行は Tree / Disperse のみ。凍結 view のセルは台帳上 `frozen` として明示し、空欄と区別する。
- Why: 5 view 全部に検証・実装投資すると直積が爆発する。価値が集中している Tree（主力・完成間近）と Disperse（次の主戦場）に絞ることで、乗算→加算の分解が実効化する。
- Next: 検証マトリクス台帳・seam spec 起案時は Tree / Disperse 行のみ展開。凍結 view に触る変更が必要になったら Decision_Pool で解凍を判断。
- Source: 2026-07-18 akaghef 指示「Treeを最優先(ほぼ出来てる)、Disperseを次(一番エフォート割く)。他は放置。という思想も刻んで」
- Promoted: [../06_Operations/Development_System.md](Development_System.md) §2.4 / `.kiro/steering/ui_view_taxonomy_and_ports.md` 拘束規則4

## 2026-07-18-001

- Date: 2026-07-18
- Topic: LLM ↔ property graph の会話プロトコル（Neo4j 正本 / Mermaid+TOON projection / graph ops 正規化）
- Status: working-agreement
- Decision:
  - Neo4j を正本、Mermaid + TOON を会話用 projection とする（Neo4j → context projection → LLM edit → graph operations → Neo4j）。
  - LLM の出力を Mermaid や TOON そのものとして保存せず、必ず graph operation（`ops{op,target,key,value}`）へ正規化してから DB に反映する。
  - 役割: CR1 Mermaid=局所 topology（認知的構造把握）/ CR2 TOON=属性・provenance・state・schema / CR3 Neo4j=完全な property graph と query / CR4 graph ops=会話→DB の正規化境界。
  - 会話 context は全グラフでなく `Expand(V_focus, k, relation filter)` の k-hop 部分グラフを射影する。
  - Mermaid edge label を識別子として解析しない。edge ID はコメント（`%% edge:E41`）等で明示する。
  - この構成では JSON を会話面から排除する合理性がある。
  - Scope note (`2026-07-18-003`): `Neo4j 正本` は M3E-owned accepted Deep graph concern に限定する。Git / Obsidian / provider-owned record は materialization、proposal / pending transfer は journal、Mermaid + TOON は `context projection` とする。
- Why: これはファイルフォーマットでなく LLM と property graph の間の会話プロトコル。projection を正本化すると往復で drift するため、正規化境界（ops）を唯一の書き込み経路にする。
- Next: M3E データ層 / agent graph 系の新規 spec はこのプロトコルを前提に設計する。
- Source: 2026-07-18 akaghef 指針（stow 指示）
- Promoted: [../04_Architecture/LLM_Graph_Conversation_Protocol.md](../04_Architecture/LLM_Graph_Conversation_Protocol.md)
## 2026-06-06-001

- Date: 2026-06-06
- Topic: pipeline / system graph UI reference asset の M3E 取り込み
- Status: working-agreement
- Decision:
  - X post の可視化 UI は、Markdown renderer ではなく、M3E の pipeline / system graph surface 参考 asset として扱う。
  - 適用先は `Axial.subtype=pipeline` と `System.subtype=architecture`。新しい Surface View 名は増やさない。
  - M3E へ移植する要素は typed card、port、left-to-right flow、selected-path focus、right inspector、minimap、trace replay。
  - 実装に進む場合は `@xyflow/react` + `elkjs` を優先し、新規の大規模 graph layout を自作しない。
  - 既定の Rapid tree viewer は置換しない。dark palette / saturated node color は system / workflow surface 限定の候補とする。
- Why: 大規模 AI system を文書だけで追うより、GraphSpec / Contract Tree / Run trace を可視化する surface として有用だが、既存の calm Rapid tree 方針と混ぜると表示意味が衝突するため。
- Next: read-only preview route で AppState + GraphSpec から flow UI を表示する adapter を切り出す。実装時は selection inspector と label overlap の Playwright 検証を先に置く。
- Source: https://x.com/GianMattya/status/2062294853464265004 とこのスレッドでの UI 取り込み指示
- Promoted: [../04_Architecture/Pipeline_UI_Reference.md](../04_Architecture/Pipeline_UI_Reference.md), [../03_Spec/map_layout_modes.md](../03_Spec/map_layout_modes.md)

## 2026-04-14-001

- Date: 2026-04-14
- Topic: batch review (17 件) の決定と両立案採用
- Status: working-agreement
- Decision:
  - **Cloud Sync**: auth=email magic link (OAuth 追加は未決) / Q2 DTO=`shared/types.ts` / Q3 conflict=scope-level (subtree 単位で CRDT 差し替え可能な抽象を残す / 未解決) / Q4 Supabase=既存プロジェクト / Q5 暗号化=**user 明示要求まで放置** (no encryption initially)
  - **Alias Impl**: Q1 write-alias scope = everything incl metadata (将来 per-alias mode toggle で独立保持も両立) / Q2 named wrappers = skip (reparentNode + deleteNode で足りる) / Q3 scoped-API × alias = API 引数で挙動制御 (default 可視、引数で隠す)
  - **Markdown Viewer**: 基本方針=**軽量** (見出し・強調のみ、表なし、フォントサイズ切替) / Q1 lib=hand-written renderer 継続 / Q2 Mermaid=`beta/public/vendor/mermaid.min.js` vendor / Q3 preview=ノード属性 `markdown:true` で opt-in
  - **Red Team**: Q1 branch=`dev-red` ベース + `audit/<date>-<domain>` トピック併用 / Q2 autonomy=read-only audit / Q3 初回 scope=full security sweep (CSRF / LAN / 偽装 / 入力検証 / 公開URL / Supabase / APIキー)
  - **Rapid Deep Binding**: Q1 domain=hierarchical (`math.topology.knot`) / Q2 role=固定リスト (object/representation/move/invariant/theorem/method) / Q3 syntactic=専用テーブル / Q4 span=char offset (v1、将来 token range 昇格) / Q5 encoder=明示ボタンのみ
  - **Node Decoration**: 保存キー=`attributes['m3e:style']` / swatch=mlx 配色 (importance=yellow tints / urgency=blue tints) / color matrix=mlx Method 2 + ステータス色 (未実行=緑 / 完了=グレー) の重ね合わせ / precedence=view-mode 切替 (`U*I view`=mlx 自動 / 通常=手動) ← 未解決 / hotkey=ノード編集モード内で `r`/`b`/`g` 単打 + テンキーで U*I 一発入力 (要追加議論) ← 未解決
  - **Link API**: Q1 API shape=dedicated REST endpoints / Q2 duplicate=allow / Q3 self-link=allow (ループ描画ロジックは follow-up)
- Why: 17 件の review Q を一括解決し、実装を止めずに dispatch を継続するため。両立可能な選択肢は片方を排除せず per-mode / per-arg トグルで将来拡張を残す設計にした
- Next: map の `reviews/*/Qn` に `selected="yes"` 反映済 (22 Q 削除 + 未解決 5 件残置)。for-akaghef サマリ [../for-akaghef/260414_review_options_summary.md](../for-akaghef/260414_review_options_summary.md) 参照。Node Decoration の未解決 2 件は U*I view mode 実装時に再議論
- Source: 2026-04-14 の batch レビュー会話、PR #48-#53 dispatch
- Promoted: （未）

## 2026-04-14-002

- Date: 2026-04-14
- Topic: X (Twitter) を Tech Radar として M3E に取り込む方針
- Status: working-agreement
- Decision:
  - 用途 = akaghef が like/bookmark した投稿から新ツール情報を吸い上げ、M3E への統合適合性を評価 (adopt/trial/assess/hold rating)
  - 公式 X MCP は**存在しない** → community `chrislee973/twitter-bookmark-mcp` サイドカー経由で P1 実装 (credential は MCP 側、M3E は API key を持たない)
  - P2 以降は X API v2 直接 (~$5/月, PPU tier)。scraping は ToS リスクで却下
  - Entity 抽出 = haiku で post→tool 名抽出、sonnet で統合適合性評価
  - Storage = map primary (`DEV/Tech Radar/<tool>`)、SQLite cache
  - Poll = P1 manual trigger、P2 は 6h cron
  - Scope = P1 bookmarks のみ、likes は P2
- Why: X が akaghef のツール発見チャネルであり、手動コピペを自動化する価値が高い
- Next: Q1-Q7 を map `reviews/X Tech Radar/` に pool 済。codex brief [../../backlog/codex-x-tech-radar.md](../../backlog/codex-x-tech-radar.md) 作成済。P1 実装は Q レビュー後に codex dispatch
- Source: 2026-04-14 PR #53 の team 設計作業
- Promoted: [../03_Spec/x_tech_radar.md](../03_Spec/x_tech_radar.md)

---

## 2026-04-02-002

- Date: 2026-04-02
- Topic: Linear 変換 UI は Tree 右側パネルで提供する
- Status: working-agreement
- Decision: Rapid では Tree の右側に current scope 用 Linear テキストパネルを配置し、Tree 選択と行選択を同期する。Linear 編集は即時反映せず Apply 時に一括反映し、失敗時は fail-closed で中断する。
- Why: 構造と文章の対応を見やすくしつつ、曖昧入力による部分破壊を防ぐため
- Next: parser/reconcile の回帰テストを追加して誤変換の再発を防止する
- Source: 2026-04-02 の UI 仕様確定と実装作業
- Promoted: [../03_Spec/Linear_Tree_Conversion.md](../03_Spec/Linear_Tree_Conversion.md)

## 2026-04-02-001

- Date: 2026-04-02
- Topic: Linear <-> Tree 変換を scope 基準で設計する
- Status: working-agreement
- Decision: 正本は Tree のまま維持し、Linear は入出力インターフェースとして扱う。既定の変換単位は `currentScopeId` の部分木とし、L1（インデント）を可逆優先、L2（Markdown）を準可逆として段階導入する。
- Why: 入力速度を上げつつ、主構造（親子）と認知境界（scope）を壊さないため
- Next: L1 export/import の最小実装と round-trip テストを追加する
- Source: 2026-04-02 の Linear/Tree 変換ビジョン確認
- Promoted: [../03_Spec/Linear_Tree_Conversion.md](../03_Spec/Linear_Tree_Conversion.md)

## 2026-04-01-003

- Date: 2026-04-01
- Topic: graph-level `Link` の Beta 実装前提仕様
- Status: working-agreement
- Decision: relation edge は parent edge と別の overlay relation として `AppState.links` に保持し、node-level `link` 文字列とは分離する。relation edge は Tree の部分木配置に参加せず、force 配置への寄与は Surface View 仕様に従う。source/target node ID を参照し、broken endpoint を含む状態は保存時に拒否する。
- Why: 構造木と非木関係線を混同せず、将来の relation line 実装を最小データ構造から始められるようにするため
- Next: `03_Spec/Data_Model.md` と import/export 境界文書へ graph-level `Link` の型と保存制約を追加する
- Source: このスレッドでの `Link` 実装状況確認と仕様追記依頼
- Promoted: [../03_Spec/Data_Model.md](../03_Spec/Data_Model.md), [../03_Spec/Import_Export.md](../03_Spec/Import_Export.md)

## 2026-04-01-002

- Date: 2026-04-01
- Topic: `scope` / `alias` 仕様の訂正
- Status: working-agreement
- Decision: target 実体 delete は alias 残存を理由に拒否せず、alias 側を broken 状態へ遷移させて表示名を `元の名前 (deleted)` とする。alias には write 権限設定を持てるようにし、同一 scope 内 alias も許可する。
- Why: delete を過度に阻害せず参照喪失を分かりやすく残し、将来の alias 経由編集や同一 scope 内参照の用途を塞がないため
- Next: `03_Spec/Scope_and_Alias.md` の delete / 権限 / 同一 scope 制約を訂正し、Beta model での最小表現に落とす
- Source: このスレッドでの仕様修正指示
- Promoted: [../03_Spec/Scope_and_Alias.md](../03_Spec/Scope_and_Alias.md)

## 2026-04-01-001

- Date: 2026-04-01
- Topic: `scope` と `alias` の Beta 実装前提仕様
- Status: working-agreement
- Decision: `folder` は子 scope の入口ノードとして扱い、実体ノードは単一 scope 所属、他 scope からの再利用は `alias` 経由のみとする。`alias` は read-only 参照ノードで、`alias -> alias` は禁止し、対象実体の削除は alias 解消前は拒否する。
- Why: 認知境界を UI とモデルの両方で一貫して扱い、複製による整合崩壊と削除事故を防ぐため
- Next: `03_Spec/Scope_and_Alias.md` を Beta 実装に使える粒度へ拡張し、後続で model/save-load への反映単位を切り出す
- Source: このスレッドでの `scope` / `alias` 仕様整理依頼
- Promoted: [../03_Spec/Scope_and_Alias.md](../03_Spec/Scope_and_Alias.md)

## 2026-03-30-004

- Date: 2026-03-30
- Topic: MVP テストレイヤーと CI 段階導入方針の運用基準化
- Status: working-agreement
- Decision: MVP 期間は Test and CI/CD Guide を基準として、Model/SaveLoad/Layout-HitTest を優先しつつ CI Stage A を先行導入する
- Why: 操作品質の検証とデータ安全性の検証を分離して運用し、壊れ込みの早期検知を可能にするため
- Next: Stage A の最小 CI ジョブを実装し、PR 前ゲートを運用に組み込む
- Source: このスレッドでのテスト/CICD 文書拡充依頼
- Promoted: [Test_and_CICD_Guide.md](./Test_and_CICD_Guide.md)

## 2026-03-30-003

- Date: 2026-03-30
- Topic: Freeplane-first から独自の描画の仕組みを使う方針へ転換
- Status: accepted
- Decision: Freeplane は参考実装および `.mm` 互換入力形式として扱い、描画の仕組みと操作系は M3E 側で自作する
- Why: M3E 固有の研究思考支援 UI は Freeplane の外側の補助レイヤーではなく、表示と操作の設計そのものに宿るため
- Next: MVP 定義、方針文書、ADR を独自描画前提へ更新する
- Source: このスレッドでの方針転換の会話
- Promoted: [../09_Decisions/ADR_003_Freeplane_Informed_Custom_Engine.md](../09_Decisions/ADR_003_Freeplane_Informed_Custom_Engine.md)

## 2026-03-30-001

- Date: 2026-03-30
- Topic: 会話ベースの決定を集約する文書運用を先に作る
- Status: accepted
- Decision: 会話で出た決定や仮決めは、まず `06_Operations/Decision_Pool.md` に記録してから、必要に応じて `Spec` `Architecture` `ADR` へ昇格させる
- Why: 開発初期は会話量に対して正式文書化が追いつきにくく、決定の散逸と重複が起こりやすいため
- Next: 以後の会話判断はこのプールへ記録し、反映先ができたら `Promoted` を更新する
- Source: このスレッドでの運用方針決定
- Promoted: [Documentation_Rules.md](./Documentation_Rules.md)

## 2026-03-30-002

- Date: 2026-03-30
- Topic: SVG を先に使う方針
- Status: working-agreement
- Decision: MVP 立ち上げでは SVG を優先候補とし、レイアウト・モデル・描画を分離した構成で進める
- Why: 初期実装速度と UI デバッグ容易性を優先しつつ、将来の Canvas 移行余地を残すため
- Next: `04_Architecture` 側に描画インターフェースの境界を整理する
- Source: このスレッドでの MVP 実装方針の会話
- Promoted: -
