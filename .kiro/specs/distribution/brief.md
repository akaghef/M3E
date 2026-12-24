# Brief: distribution（配布を整える）

最終更新: 2026-12-24

配布は、Final channel の公開済みタグを、開発用の端末以外の端末で、導入・起動・更新・削除できる形にして渡すことを指す（Glossary の channel と Final、Channel_Release_Policy の「公開済みタグ」で言い換えた）。この brief は、ROOT map の「M3E > Operations > 配布」の分け方（ツール／情報ポリシー／依存関係／承認関係／セキュリティ要件）と「展開」に沿って要件を並べる。

## Problem

- GA1 最初の利用者は Swingby の部内（約 15 人、開発者でない人が主）。2026-10-25 の事業化検討会議で、製品（M3E・プロジェクトOS）を売り出す前に、まず部内で使って効率化の実感を得ることに 3 人が一致し、akaghef は「少なくとも Swingby が使えること」を販売の条件にした。
- GA2 その先の利用者は、学生チームのアルファテスター（ナバ案。決定ではない）、研究者や経営層など深く使う人（akaghef の方針）、客先（Decision Pool 2026-11-28-001 が客先の Neo4j と外部通信の無い環境を想定）。Topology and Computers 2026 の招待講演（2026-12-05）の準備にも「ソフトウェア配布」があり、講演の題材に「Harness を布教する」がある。
- GA3 痛み：渡せる最新の形が無い。最後の公開済みタグ v260419-2 は 2026-04-19 の SQLite 時代の版で、会議中に大石の PC へ入れた版も古く更新が要る。現在の Beta は workspace を Neo4j に置く。installer は final/ のスナップショットから作られ、MCP の導入は repository の checkout が前提である。
- GA4 会議で出た条件：「ローカルで動きます」を一番の売りにする（クラウドに頼らずセキュリティ要件を満たす）。事業として売るなら Windows 対応は必須。企業の端末では管理者権限と証明書が論点。販売前に使用ミドルウェアと版の構造化した一覧を作る。脆弱性への対応は Swingby の信用の「至上命題」。部員が M3E を使うための認証・認可の方法は未定。root の削除で下が全部消えるなどアプリの挙動に不安があり、大々的には出せない。
- GA5 akaghef の意向（会議の作業表）：「M3E の更新・配布（Windows 対応、インストーラー更新）と、Mac mini からの配信」。GitHub でのリリースと Mac mini からの配信で、部内の皆が同じものを見られる体制を作る。

## Current State

- EA1 公開済みタグの最新は v260419-2（data schema v1、Version_Registry）。main の最後は 2026-07-21 の昇格 merge で、タグは付いていない。
- EA2 v261025 の昇格候補が branch `codex/release-candidate-261025` にある（`docs/00_Home/Release_Notes_v261025.md`）。dev-beta `385765d` 由来で、Windows Dell での checkout・起動・tutorial の編集・再起動後の保持を確かめた記録がある。main・tag・Version Registry は更新されておらず、Neo4j 化より前の内容である。
- EA3 Beta の server は、workspace が Neo4j にあれば Neo4j の store、無ければ SQLite で開く（`beta/src/node/start_viewer.ts:4153`）。Neo4j の workspace は Neo4j が応答するまで listen せず、応答が無い間の API は 503 を返す。通常 Beta の launcher は bolt `127.0.0.1:7687` を渡す（`scripts/beta/launch.sh:18`）。Final の workspace（Personal）と Swingby の workspace は SQLite である（Database_Spec 0）。
- EA4 installer：Windows は `install/setup.bat` と Inno Setup（`install/windows/m3e.iss`、`verify-distribution.ps1`）、macOS は `install/mac/setup.sh` と `build-package.sh`。どちらも final/ を build して詰める（install/mac/README.md、Distribution_Validation_Balanced_Plan）。`install/DISTRIBUTION.md` の download は GitHub の main の zip、`install/description.md` は v260419-2 の exe を案内している。
- EA5 Neo4j の端末ごとの導入 script：`scripts/neo4j/install.sh`（macOS、LaunchAgent）と `install.ps1`（Windows、ログオン時の Startup 項目）。管理者権限は不要で、password は利用者ごとに生成して file（macOS は 0600、Windows は ACL）に置き、表示しない。版は `scripts/neo4j/versions.env`（Neo4j 2026.10.2、Temurin jdk-21.0.13.1+2）。取得物の hash は配布元が出す `.sha256` を同じ配布元から取って照合し、repository には hash を固定していない。
- EA6 Decision Pool 2026-11-28-001（accepted）：installer は Neo4j と JRE を同梱せず、公式の配布元から取得して管理者権限なしで置く。M3E は設定（`M3E_NEO4J_BOLT` など）だけで接続し、利用者が用意した Neo4j（Enterprise、Aura）にもつなげる。外部通信の無い客先では file で持ち込み、そのとき M3E は GPLv3 の義務を負う。自動取得が GPLv3 の「配布」に当たるかは最初の客先案件の前に弁護士に確かめる。この entry は branch `codex/decision-neo4j-distribution` にだけあり、dev-beta に無い。
- EA7 MCP の導入：`plugins/m3e`（Codex）と `plugins/m3e-claude`（Claude Code）。導入には M3E の checkout、beta の build、`scripts/mcp/configure-plugin.mjs`、local marketplace の追加が要る。接続先は認証情報を含まない loopback の URL に限る。Skill は含めない。
- EA8 repository `github.com/akaghef/M3E` は public で、LICENSE は MIT。tracked の約 2,500 file に、`docs/research` の会話記録（raw_conversations）102 件、`docs/daily` 20 件、`projects` 223 件を含む。CI の personal-path-check は、退役した個人識別子と Windows で扱えない file 名だけを拒否する。
- EA9 待ち受け：beta の viewer の server は `M3E_HOST` が未設定だと 127.0.0.1 で listen する（`beta/src/node/remote_access.ts` の `viewerListenOptions`）。全インターフェースで待ち受けるとした 2026-10-26 の決定を、akaghef が 2026-12-24 に改めた（Decision Pool 2026-12-24-001）。beta は、状態を変える要求を、この端末からの要求か、Tailscale serve の後ろの許可された login の要求に限る。final/ の server は `server.listen(PORT)` のままで、全インターフェースで待ち受ける。MCP の HTTP は `127.0.0.1`（`start_mcp.ts:61`）。remote は Tailscale serve の後ろに置き、login gate（`M3E_TAILSCALE_USERS`）で利用者を絞る。
- EA10 Current_Status の S3 で blocked：CSRF、LAN 露出、エージェント偽装、入力バリデーション。
- EA11 DC18 と agent-orrery-map の R4-4：map を M3E の外へ配布・公開・共有する経路を作るときは、その前にデータの境界を改めて決める。
- EA12 seed：Final の新規利用の初期 map は tutorial だけ（Glossary 6.2）。新規利用のときだけ既定の workspace に seed を作る（Channel_Release_Policy）。tutorial は save format version 1 で持つ（`229d16b`）。
- EA13 外へ出るデータの経路：Flash は Mapify に取り込みを頼む（dev-beta の Mapify 関連 commit）。v260419-2 には Supabase を使う cloud sync がある（Version_Registry）。
- EA14 Channel_Release_Policy：昇格は akaghef の明示承認が要る。Final の更新は公開済みタグを選ぶだけで、タグを省いて最新 Beta を選ぶことは禁止。更新で DB のコピー・保存先の変更・schema の暗黙の変更をしない。現行のリリース更新は schema v1 同士だけで、未知の schema では止まる。Final の workspace を試験に使わない。
- EA15 Distribution_Validation_Balanced_Plan：Windows が主。Inno Setup と Windows Sandbox、利用者の種類（新規・更新・修復・企業端末）、必須の検証 5 件。コード署名は後段。

## Desired Outcome

- GB1 部内の利用者が、管理者権限なしで、clean な Windows か macOS の端末に公開済みタグから M3E を導入し、tutorial map を開いて編集し、再起動後も保持されていることを確かめられる。
- GB2 次の公開済みタグへの更新で workspace を失わない。削除のときに、残すデータを選べる。
- GB3 配布物には決めた範囲の file だけが入り、server は既定で外から届かない。外部へ送るデータの経路は既定で閉じている。
- GB4 使用ミドルウェアと版の一覧が配布物ごとにあり、脆弱性の知らせをそれに照らして判断できる。
- GB5 公開は akaghef の明示承認と、対象 commit の検証の証拠に結びつく。
- GB6 部内の皆が同じ map を見る形（QA1 で選ぶ）が、認証・認可と削除への備えを持って動く。

## Requirements

状態の記号：【満】既存で満たす、【一部】一部ある、【無】まだ無い、【決】決定済みで未実装。

### UA ツール（配布物の構成）

- UA1 配布物は、M3E の本体（viewer と server）、Node の実行環境、seed（tutorial map）、導入・更新・削除の script、MCP の plugin（Claude Code 用と Codex 用）で構成する。【一部】EA4・EA7：本体・Node・seed は installer にあるが final/ 由来。MCP は checkout が前提。
- UA2 配布物は、公開済みタグの固定 commit の beta/ から作る。稼働中の checkout と final/ のスナップショットを入力にしない（Channel_Release_Policy の昇格手順 2 と同じ）。【無】EA4。
- UA3 MCP の plugin は、checkout 無しで、導入済みの M3E に接続できる。【無】EA7。
- UA4 Skill、agent への指示、ORRERY Telemetry は配布物に入れない（DA1）。

### UB 情報ポリシー

- UB1 配布物に入る file を allowlist で決め、allowlist の外（docs、backlog、projects、会話記録、個人の workspace、secrets、log）が入っていないことを build の検査で確かめる。【無】
- UB2 新規利用の workspace は seed だけから作り、akaghef や他の利用者の workspace のデータを含めない。【満】EA12。新しい配布物でも保つ。
- UB3 map を M3E の外へ出す経路（部内の共有、export の受け渡し、公開）を作る前に、データの境界を akaghef が決める。【規則あり】EA11。部内の共有（QA1）はこれに当たる。
- UB4 外部へ送るデータの経路（Mapify を使う Flash、cloud sync）は既定で無効にし、利用者が明示したときだけ有効にする。有効にした経路と送る内容を利用者の説明に書く。【無】EA13。
- UB5 利用者の AI ホスト（Claude Code、Codex）へ MCP で渡す map の内容は、そのホストの規約に従う。この点を MCP の説明に書く。【無】
- UB6 License：M3E は MIT。同梱する第三者の component（Node、npm の依存）の license の表示を配布物に入れる。Neo4j と JRE は同梱しない（EA6）。外部通信の無い環境へ持ち込むときは GPLv3 の義務（license の文書、同じ版の source の入手先）を果たす。【一部】
- UB7 公開 repository に、配布の入口として外に見せてよくないものが無いかを点検する。最初の対象は `docs/research` の会話記録 102 件、`docs/daily`、`projects`。【無】EA8。扱いは KA1。

### UC 依存関係

- UC1 使用ミドルウェアと版の一覧を、配布物ごとに機械で作る（Node、npm の依存、Neo4j、JRE、対応 OS・browser・AI ホスト）。会議で販売前の条件とされたもの。【無】GA4。
- UC2 Node の実行環境は配布物が持ち、端末の Node に頼らない。【一部】EA4：Windows は無ければ download、macOS は payload に入れる。
- UC3 Neo4j と JRE は Decision 2026-11-28-001 のとおり、installer が `scripts/neo4j` の script で公式の配布元から取得し、利用者ごとに置く。【一部】EA5・EA6：script はあるが installer から呼ばれず、Decision は dev-beta に無い。
- UC4 取得物の hash を、版と一緒に repository に固定して照合する。【一部】EA5。
- UC5 Neo4j が端末で動く条件（heap 1 GB / 2 GB、port 7687・7474 の空き、常駐の登録）を導入時に確かめ、満たさないときは止めて理由を示す。【一部】
- UC6 利用者が用意した Neo4j（Enterprise、Aura）に設定だけで接続できる。【決】EA6。客先の段で検証する。
- UC7 対応する OS・browser・AI ホストの版を決めて書く。【一部】`install/description.md` は Windows 10/11 と Chrome・Edge だけ。

### UD 承認関係（マップの語が指すものは QA2 で確かめる。ここでは候補の読みを全部含める）

- UD1 公開の承認：main・tag・Version Registry の更新と配布物の公開は、akaghef の明示承認を要し、承認の対象 commit と検証の証拠を突き合わせる。【規則あり】EA14。
- UD2 法務の確認：最初の客先案件の前に、Neo4j の自動取得が GPLv3 の「配布」に当たるかを弁護士に確かめる。【無】EA6。
- UD3 端末の許可：管理者権限なしで入る。Windows SmartScreen と macOS Gatekeeper の警告、Claude Code と Codex のフックの信頼確認と MCP ツールの許可について、利用者が何に答えるかを先に説明する。証明書（Windows の Authenticode、macOS の Developer ID と公証）を取るかを決める（KA2）。【一部】
- UD4 部内の認証・認可：部員が共有の map に入るときの本人確認と、読み書きできる範囲。会議で未定とされたもの。共有の形（QA1）を選ぶと要件になる。【無】GA4。

### UE セキュリティ要件

- UE1 server は既定で loopback（127.0.0.1）だけで待ち受ける。外から届く構成（LAN、Tailscale、Cloudflare）は、利用者が明示したときだけにする。【一部】beta は実装済み、final/ は未実装。EA9。
- UE2 loopback でも、browser の別 origin からの要求（CSRF、DNS rebinding）は届く。既定の構成で、要求の出どころの確認と入力の検証を持つ。【一部】beta は、状態を変える要求の出どころを確かめる。入力の検証は未実装。EA9、EA10。
- UE3 共有の map では、書き込んだ利用者を偽れない（エージェント偽装）。人と AI agent の書き込みを、どの利用者の権限で行ったかで記録する。【無】EA10。
- UE4 secrets（Neo4j の password など）は利用者ごとに作り、配布物・log・画面に出さない。【一部】EA5。
- UE5 利用者が配布物と更新を本物と確かめられる（公開済みタグと配布物の hash、証明書を取るならその署名）。【無】
- UE6 脆弱性への対応：UC1 の一覧に照らして知らせを判断し、修正版を公開済みタグとして出す手順を持つ。【無】GA4。

### UF 展開

- UF1 導入と不具合：導入の失敗を利用者が報告できる経路と、既知の問題の一覧を持つ。【一部】`collect_report` の script はある。送り先が無い。
- UF2 操作説明：導入、基本操作、更新、削除、データの置き場所と backup。【一部】`install/DISTRIBUTION.md` は開発者向けで古い。
- UF3 MCP ガイド：Claude Code と Codex から接続して map を読み書きする手順と、許可の求めへの答え方。【無】
- UF4 Agent の作業例と作業の様子の可視化：利用者が試せる例を tutorial か別の map として渡す。会議では AI agent の動きを map に表示する機能を見せている。【無】

### UG データの安全と更新（マップの分け方に無い。会議と Channel_Release_Policy から足した）

- UG1 node と全子孫を消す操作への備え（確認、取り消し、backup からの復元）を、部内に出す前に持つ。会議で「大々的には出せない」理由とされたもの。【未確認】AGENTS の優先順で削除確認の dialog は P1（後回し）。
- UG2 新規・更新・修復・削除の分岐（Distribution_Validation の A〜C）を、Neo4j の workspace で成り立たせる。【無】EA15 は SQLite が前提。
- UG3 Neo4j の workspace の data schema を Version Registry に載せ、更新は未知の schema で止まる。【無】EA14。
- UG4 SQLite の workspace（旧 Final、Swingby）を Neo4j へ移すのは workspace ごとに一回だけ。backup、移行、読み戻し、復元を一時データで確かめてから行う。【無】EA3・EA14。
- UG5 削除の選択肢（本体だけ、log も、データも）に Neo4j の instance と常駐の登録を含める。【一部】macOS の `uninstall.sh --mode` は Neo4j を扱わない。

## Approach

部内の皆が同じ map を使う形には三つある。

- OA1 各自の端末に導入して単独で使う：Final のタグを installer で入れ、Neo4j を取得し、server は loopback。良い点：「ローカルで動きます」と一致し、データが端末に閉じ、UB3 の判断が要らない。アルファテスターや研究者にもそのまま渡せる。悪い点：部内で同じ map を共有できない。JRE と Neo4j で導入が重い。規模：中。
- OA2 Mac mini から配信する：mini の server に部内の workspace を置き、部員は Tailscale か Cloudflare 越しに browser で開く。良い点：部員の導入が要らず、更新は mini の一か所。会議の「Mac mini からの配信」に当たる。悪い点：UB3・UD4・UE2・UE3・UG1 が全部先に要る。mini が止まると全員が止まる。MCP の plugin は loopback だけなので、部員の AI から使えない。規模：中〜大（認証・認可が大）。
- OA3 各自の端末に導入し、mini の remote と同期する：各端末が clone を持ち、push / pull で同じ workspace を共有する（akaghef の多端末で決めた形を部員に広げる）。良い点：手元で動き、共有もできる。悪い点：OA1 と OA2 の要件を全部持ち、conflict の運用が部員に及ぶ。S2 Team Collaboration は保留中。規模：大。

推奨：OA1 を先に作り、部内の共有は次に OA2 で行う。理由は四つ。公開済みタグから配布物を作る道筋（UA2・UB1・UC1・UG2・UG3）は、mini で動かす版にも要るので、どの形でも先に要る。会議の作業表の「インストーラー更新」と、大石の PC の古い版の更新に、そのまま当たる。OA2 に要る認証・認可と削除への備えは大きく、OA1 の間に並行して詰められる。OA3 は S2 の再開条件に関わるので、OA2 で部内の使い方が見えてから判断する。

## Scope

- **In**：OA1 の配布物（UA〜UC、UE1・UE2・UE4・UE5、UF、UG2〜UG5）、公開の承認と法務（UD1〜UD3）、使用ミドルウェアと版の一覧（UC1）、OA2 に向けた要件の確定（UB3・UD4・UE3・UG1）。
- **Out**：akaghef 自身の端末への導入（Beta channel と local clone で扱う）、OA3、Skill・agent への指示・ORRERY Telemetry の配布、料金と販売の仕組み、研究のソフトウェア（o-graph の計算）の配布、昇格そのものの実行（akaghef の承認による）。

## Boundary Candidates

- BA1 公開済みタグから配布物を作る：beta/ の固定 commit から build し、allowlist の検査、使用ミドルウェアと版の一覧、Windows と macOS の installer、新規・更新・修復・削除の分岐。UA1・UA2・UB1・UB6・UC1・UC2・UC7・UG2・UG3・UG5。
- BA2 Neo4j の導入を installer に組み込む：`scripts/neo4j` の呼び出し、hash の固定、資源の確認、常駐と削除。UC3〜UC6。
- BA3 checkout の要らない MCP の plugin：UA3・UF3・UB5。
- BA4 既定の構成の安全：loopback、CSRF と DNS rebinding、入力の検証、secrets。UE1・UE2・UE4・UE5。S3 の blocked 4 件と重なる。
- BA5 部内の共有（OA2）：認証・認可、書き込みの主体の記録、データの境界、削除への備え。UB3・UD4・UE3・UG1。
- 依存の順：BA2 → BA1 → BA3。BA4 は並行。BA5 は BA1 と BA4 の後。UF（説明）は各 BA の完了に合わせて書く。

## Out of Boundary

- XA1 Beta channel の更新と akaghef の端末間の同期（rapid-persistence-redesign の local mode）。
- XA2 Final の昇格の判断そのもの（Channel_Release_Policy の明示承認）。
- XA3 Neo4j を database にする実装と移行の道具（rapid-persistence-redesign）。この brief はそれを配布物から使う側。

## Upstream / Downstream

- **Upstream**：rapid-persistence-redesign（Neo4j の store、`scripts/neo4j`、移行）、Channel_Release_Policy と Version_Registry（公開の手順と schema）、Decision Pool 2026-11-28-001（Neo4j を同梱しない）、plugins/m3e と plugins/m3e-claude（MCP）、install/（既存の installer と検証）。
- **Downstream**：部内の試行（GA1）、アルファテスター、販売時の設計書の納品（会議で大石が提案）、客先の air-gap 導入。

## Existing Spec Touchpoints

- **Extends**：rapid-persistence-redesign（UG3・UG4：Neo4j の workspace の schema の版と、配布物の更新からの一回だけの移行）、agent-orrery-map R4-4（UB3：部内共有のデータ境界の決定）。
- **Adjacent**：source-restructure（final/ と release を対象外にしている。UA2 は final/ を入力にしないので、final/ を撤去する時期と競合しない）、mcp-read-formats・mcp-progressive-disclosure（MCP の機能は変えない）。

## Constraints

- CA1 Channel_Release_Policy：昇格は明示承認、公開済みタグの選定、Final の workspace を試験に使わない、更新で schema を暗黙に変えない。
- CA2 Decision 2026-11-28-001 の条件：Neo4j Community の機能だけで動く、版を一か所で固定して hash を確かめる、Bolt で別 process と話す、端末への配置は何度流しても同じ結果になる script を repository に置く。
- CA3 rapid-persistence-redesign の決定：Neo4j が database、SQLite は書き出しの形式（DC39、Database_Spec の【決定】）。workspace のデータ移行は一回だけ（RQ19）。
- CA4 会議の条件：Windows 対応は必須、管理者権限なし、「ローカルで動きます」、販売前の使用ミドルウェアと版の一覧、部内で使えることが販売の条件。

## Decisions Taken Here (reversible)

- DA1 Skill・agent への指示・ORRERY Telemetry は配布物に入れない。MCP の plugin の README の「Skill は含めない」と揃える。
- DA2 この段では roadmap.md と BA ごとの brief を作らず、この 1 枚に分け方まで書く。分け方は QA1 で変わるため。

## Open Questions

- QA1 部内の共有の形：OA1 を先に作り共有は OA2（推奨）か、最初から OA2 か、OA3 か。
- QA2 マップの「承認関係」が指すもの：UD1 公開の承認、UD3 端末の許可、UD4 部内の認証・認可のどれか（複数可）。
- KA1 公開 repository の扱い（UB7）：点検の結果で、外へ出す配布物を GitHub Releases に限り repository は今のままにするか、会話記録などを repository から外すか（履歴には残る）、repository を private にするかを決める。外部への影響が大きく元に戻しにくいので、点検の後に akaghef が決める。
- KA2 証明書を取るか（UD3）：費用がかかる。会議で akaghef は「事業として本気でやるならペイできる」と述べた。取る時期を決める。
- KA3 v261025 の昇格候補（EA2）の扱い：Neo4j 化の前の版を部内用に一度公開するか、Neo4j 化の後の版から配布を始めるか。

## 出典

- ROOT map「M3E > Operations > 配布」（ツール／情報ポリシー／依存関係／承認関係／セキュリティ要件）と「展開」（Agentの作業例／作業の様子の可視化／インストール、バグの解決／操作説明／MCPガイド作成）。
- ROOT map「イベント > 講演 > T&C > 準備 > ソフトウェア配布」。研究 map の講演の記録（招待講演 2026-12-05）。
- Swingby-Wiki `議事録/2026/10/261025-1_事業化検討_議事録.md`（決定事項、部内導入（M3E）、セキュリティと信用、担当者・期限が示された作業）。
- `docs/06_Operations/Channel_Release_Policy.md`、`Version_Registry.md`、`Distribution_Validation_Balanced_Plan.md`、`Decision_Pool.md`（DC18）。
- branch `codex/decision-neo4j-distribution`（Decision Pool 2026-11-28-001）、branch `codex/release-candidate-261025`（`docs/00_Home/Release_Notes_v261025.md`）。
- `install/DISTRIBUTION.md`、`install/description.md`、`install/mac/README.md`、`scripts/neo4j/`、`plugins/m3e/README.md`、`plugins/m3e-claude/README.md`。
- `beta/src/node/start_viewer.ts`、`beta/src/node/remote_access.ts`、`beta/src/node/start_mcp.ts`、`scripts/beta/launch.sh`。
- `docs/00_Home/Current_Status.md`（S3 の blocked）、`docs/03_Spec/Database_Spec.md` 0、`.kiro/specs/agent-orrery-map/requirements.md`（R4-4）。
