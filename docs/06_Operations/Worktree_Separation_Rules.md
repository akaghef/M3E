# Worktree Separation Rules

最終更新: 2026-12-27

## 適用と責任

Akaghef の単独開発を前提とする。複数の AI が作業しても、Pull Request と人間のマージ待ちは必須にしない。この文書をブランチ・統合・通常 Beta への反映・完了判定の正本とする。過去の handoff、スキル、作業ログにある PR 必須手順より優先する。

担当 AI は承認済みの作業範囲を、調査・実装・検証・本流統合・push・必要な稼働反映まで担当する。Claude Director を使う場合も、引き継ぎ先と残作業を明示し、誰も担当しないマージ待ちを作らない。人間の判断は要件、破壊的変更、公開・release 判断に使う。

## 依頼の台帳（issue）

依頼の単位は issue であり、worktree やブランチではない（2026-12-27 あかげふ、Decision Pool 2026-12-27-006）。worktree とブランチは、issue に従う使い捨ての作業場所である。

- 台帳は GitHub Issues に置く。公開できる依頼は `akaghef/M3E`、公開しない依頼（client、個人のデータ、営業、会議の中身）は `akaghef/M3E-private` に置く。
- あかげふの指摘や依頼を受けた AI agent は、その場で本流まで届け終えるか、issue を立てる。チャットの中だけに残さない。その場で届け終えた小さな変更に issue は要らない。
- 作業を始める前に、開いている issue を見る（`gh issue list -R akaghef/M3E`）。同じ依頼の issue があれば、それを使う。
- ブランチと commit は issue の番号を示す（commit の本文に `#123`）。issue には、作業しているブランチの名前を書く。
- issue を閉じるのは、担当 AI が、変更が `dev-beta` に入り、通常の Beta で元の操作を確かめたあとである。閉じるときに、統合 commit と確かめた内容を書く。`dev-beta` は GitHub の既定のブランチではないので、commit の `Closes` では閉じない。`gh issue close` で閉じる。
- セッションを終えるとき、届いていない依頼は、すべて開いた issue になっていること。未コミットの変更を置いたまま離れない。続きがあるなら、ブランチに commit して、issue にその名前と残りを書く。
- **あかげふの決定は、言われた時点で有効である**（2026-12-27、Decision Pool 2026-12-27-007）。聞いた AI agent は、同じターンのうちに、本流（`$HOME/dev/M3E` の `dev-beta`）の Decision Pool に書いて commit する。push は、あかげふが頼んだときだけ行う（2026-12-30 あかげふ）。決定の記録を issue、worktree、ブランチ、未コミットの変更に置かない。記録するか、本流に入れるかを、あかげふに尋ねない。issue にしてよいのは、決定を実装する作業だけである。公開しない決定は、同じ扱いで `akaghef/M3E-private` の `decisions/Decision_Pool_private.md` に書く。本流に無い決定の記録を見つけた AI agent は、その場で本流に戻す。

## 作業の分離

- 通常の checkout は `$HOME/dev/M3E`、本流は `dev-beta`。
- コード変更は `$HOME/dev/M3E-worktrees/<task>`、`codex/<task>` で行う。小さなコード変更は例外で、下の項目に従う。
- **小さなコード変更は、worktree を作らず `$HOME/dev/M3E` の `dev-beta` で直接直す**（2026-12-27）。小さな変更とは、一つの指摘への数行の直しで、そのセッションの中で検査・commit・push・通常 Beta の確認まで終わるものを指す（例: Inspector を最初は閉じておく）。編集したら、その場で対象ファイルだけを commit して push する。未コミットのまま離れない。同じファイルに他者の未コミット変更がある時、または途中で大きくなると分かった時は、worktree に切り替えて issue を立てる。
- **文書だけの変更では worktree も作業枝も作らない**（2026-12-27 あかげふ）。既存文書、正典、規則の改定を含め、`$HOME/dev/M3E` の `dev-beta` で直接編集し、対象ファイルだけをその場で commit する。push は、あかげふが頼んだときだけ行う（2026-12-31 あかげふ）。同じファイルに他者の未コミット変更がある時は、worktree を作らず、その変更の commit を待つか担当と調整する。コード変更に伴う文書は、そのコードの worktree で一緒に直す。
- `scripts/ops/worktree.sh new/list/clean/rm` を使う。既存の適切な作業ツリーは再利用できる。
- 書く前に `pwd`、`git branch --show-current`、`git worktree list --porcelain` と既存差分を確認する。各書き込みに作業ディレクトリを明示する。
- 統合・通常 Beta の build/restart は一担当だけが行い、下記のタスク有効化条件に従って直列化する。
- 小さなコード変更を除き、primary でコードを直接実装しない。
- 他者の未コミット変更を stage、stash、上書き、削除しない。移行前からある未統合枝も消さない。

## 統合手順

文書だけの変更は primary で直接 commit するので、手順 2 の作業枝と手順 4 の枝の取り込みを省く。

1. 元の症状・期待動作・通常起動先を定義する。文書だけの変更は稼働反映を不要と記録できる。
2. 作業枝で最小の変更と関連試験を行い、対象ファイルだけを commit する。`git add -A` や定期処理で他の作業を一括回収しない。
3. 統合排他を取り、`git fetch origin dev-beta`。本流と remote の進みを確認する。remote に新しい変更がある場合は取り込み、重なりをレビュー・再検証する。
4. primary が `dev-beta` であることを確認する。未コミット差分は所有者と範囲を確認し、統合と干渉するなら止める。無関係な差分は保持する。作業枝へ最新本流を通常の merge で取り込み、検証した上で primary を `git merge --ff-only codex/<task>` で進める。競合解決は作業枝で行う。失敗時に reset や force-push で押し通さない。
5. `git push origin dev-beta` で pre-push hook を実行する。hook は remote が提示した更新前の SHA を `--base` で渡し、統合 SHA の commit を検査する。未コミット差分は検査対象外。push 後は remote の SHA と統合 SHA を照合する。remote が進んで拒否されたら fetch して 3 へ戻る。
6. pre-push の検査が通ったことを完了条件とし、下記の通常 Beta 反映を実施する。dev-beta への push では GitHub Actions を回さない（2026-12-18 あかげふ決定、速度を優先）。push CI と `scripts/ops/watch-ci.sh` は main に適用する。
7. 必要な task / map 状態を更新する。戦略の変更がある時だけ Current_Status を更新する。完了証拠を残し、排他を解放する。

初回のみ `scripts/ops/install-git-hooks.sh` で `core.hooksPath=.githooks` を設定する。別の既存設定がある場合は installer が停止する。共有 Git 設定を使う worktree でも各 checkout の `.githooks/pre-push` が実行されるため、hook を含む枝を使う。worktree 固有設定がある場合は別途照合する。`git push --no-verify` は使用しない。

- 検査は領域で選ぶ。領域の正本は `scripts/ops/ci-areas.json`。変更したファイルが当たる領域の検査だけを回し、単体テストもその領域の分だけを回す（データの中心・製品の設定は全件、サーバーの入口とテストの共通部品は、そのファイル名を含むテストだけ）。個人パスとファイル名の検査は毎回回す。
- どの領域にも当たらないファイルを含む push と、remote の更新前の commit が確定できない push は全件検査を実行する。`scripts/ops/preflight.sh --commit <sha>` の手動実行と、引数なしの `scripts/ops/preflight.sh` も全件検査になる。新しいフォルダやファイルの種類を足したら、`ci-areas.json` に領域を足す。
- 領域は粗く区切ってあり、領域をまたぐ影響は見落としうる。それは main への push の CI（全件）で見つける。

全件検査の依存導入は検査と分ける。commit 検査では push 元と対象 SHA の lockfile が一致する時だけ `beta/node_modules` を複製し、不一致または未導入なら `npm --prefix beta ci` を求めて停止する。ローカルは導入済みの Node で検査し、CI との版の差は main への push の CI で確認する。Pillow は agent-icon 検査（build に含まれる icon gate を含む）に必要。preflight は Beta build と同じく `M3E_AGENT_ICON_PYTHON` を優先し、未指定なら PATH 順で `import PIL` できる python3 を使う。shellcheck は `install/setup.sh` がある場合に必要になる。Final build と Windows 専用検査は main への push の CI で確認する。実時間の性能閾値は `npm --prefix beta run test:perf` で明示実行する。

main の CI 待機（`watch-ci.sh`）は push event の run を再取得し、追加 run がない状態を 60 秒確認する。未登録・登録が収束しない場合は 180 秒、完了は 1800 秒で失敗にする。調整は `M3E_CI_DISCOVERY_SECONDS`、`M3E_CI_REGISTRATION_TIMEOUT_SECONDS`、`M3E_CI_TIMEOUT_SECONDS`、`M3E_CI_POLL_SECONDS`（既定 10 秒）。登録窓より遅れて出現する run は検出保証外なので、GitHub の障害時は対象外扱いで完了せず再確認する。

作業枝への commit、通常の merge、`dev-beta` への fast-forward と push、既存設定を保つ通常 Beta の build/restart は、承認された実装を届ける工程として追加確認不要。force-push、`reset --hard`、履歴破壊、main/release操作、秘密情報の変更は別途明示承認が必要。

## 通常 Beta への反映

- 通常 Beta は **統合済み dev-beta のソースだけ**から build する。作業枝の dist だけを通常環境にコピーすることは禁止する。
- build 対象に未コミットのソース・設定・依存定義・生成スクリプト変更があれば、通常配信を止める。無関係な文書差分は保持できる。
- `npm --prefix beta run build` を実施し、既存の起動方式で必要な restart を行う。既存の workspace、データ、認証、同期、観測設定を維持する。データ移行や final 更新は含めない。
- build 対象 SHA、稼働プロセスの checkout、起動先 URL/port、配信 bundle と build 成果物の hash を確認する。hash 一致だけでは元ソースの正しさを証明しないので、build 時の SHA と clean な入力も残す。
- GUI の修正は通常起動先を reload して元の再現操作を試す。ブラウザの cache / Service Worker と SVG / WebGL など対象経路を確認する。fixture の成功だけで通常画面の修正完了としない。
- ブラウザ試験では利用者の作業中のウィンドウを維持する。可視確認は既存ウィンドウ内のタブで行い、作成・終了は試験用タブに限定する。自動試験は原則 headless で実行する。可視ウィンドウの新規作成・終了は利用者が明示的に依頼した場合だけ行い、別ウィンドウが必要な確認は実行前にその必要性を報告する。
- 保存設定の変更は必要に応じ reload/restart 後の保持も確認する。API・データ変更は readback で結果を確認する。個人 workspace に試験マップを作らない。
- 能力・環境の制約で確認できない時は `本流統合済み・稼働未確認` と具体的な残条件を報告する。人間へ検収を黙って転嫁しない。

## プレビュー

未統合のものを見る時は、作業ツリーの独立 port と一時 workspace を使う。通常の 4173 / personal workspace を使わない。依存が不足する場合はその環境を整えるか停止し、通常環境へのコピーで代用しない。
旧 `scripts/beta/preview-worktree.sh` は通常環境を汚すため廃止した。呼び出しは理由付きで失敗する。

## 完了と beta_update

`beta_update` は **検証 → commit → dev-beta 統合 → push → 必要な通常 Beta 反映 → 対象操作の確認 → 使った worktree の片付け**を意味する。PR 作成は完了条件ではない。issue から始めた作業は、確認のあとに issue を閉じるまでを含む。

報告には、変更の意図、統合 commit、remote 状態、実施した試験、稼働反映の証拠、未確認事項を書く。文書・指示だけなら `稼働反映: 対象外` とし、正本・ミラー・guard の整合を確認する。

次は区別する: `実装済み` / `本流統合済み` / `稼働反映済み` / `動作確認済み`。途中段階を「直った」と呼ばない。

## 任意の Pull Request と既存成果

外部レビューや明示的な PR 依頼には従う。レビュー専用依頼から自動で merge はしない。承認された実装の任意 PR は担当 AI がレビュー・検証・統合まで扱える。
既存の PR / 作業枝は、目的・依存・統合済み部分・未統合差分を確認して個別に回収する。PR が閉じた、古い、競合するという理由で成果を破棄しない。今回の規則変更だけでは未マージ機能の一括統合を許可しない。

## 作業ツリーの終了

worktree は、それを使った担当 AI が片付ける。担当変更が本流へ到達し、必要な稼働確認が終わったら、同じ作業の中で `worktree.sh rm` まで行う。未コミット・未追跡・無視対象の必要な成果物を確認し、必要なものは先に worktree の外へ移す。片付けの要否や分類の判断を、あかげふに回さない。残す必要がある時は、理由と次の担当を issue に書く。`--force` は使わない。branch 削除は取り込みを確認したものに限る。

## チャネルと稼働版

起動・更新・Final 昇格・データ・復旧は [Beta / Final の運用方針](Channel_Release_Policy.md) に従う。Beta 反映は Final 昇格を含まない。

ORRERY の登録・予約はユーザーが `OT使用` を明示したタスクだけに適用する。非有効時に予約サービスを要求しない。統合・build・restart の直列化には Git common directory 内のローカル排他を使用し、他の担当が取得中なら待つ。
