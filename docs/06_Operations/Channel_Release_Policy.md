# Beta / Final の運用方針

2026-10-11 合意。チャネル運用・起動・更新・昇格の正本。

| 対象 | 意味 | ソース・更新 | データ |
|---|---|---|---|
| Beta | 検証済み最新版の試験、4173 | dev-beta に統合・pushした beta/。担当 AI が稼働確認まで届ける | 試験用 workspace（sandbox）。本人の普段のデータは置かない（下記「データの置き場」） |
| Preview | 未統合変更の試験 | 独立作業ツリー、独立ポート | 一時 workspace のみ |
| Final | 明示選定して固定した安定版、38482 | main 到達・Version Registry 記載の公開済みタグ | 起動設定に指定された既存 workspace を保持。この Mac では akaghef の普段のデータ（Akaghef-personal） |

## 開発と完了

開発ソースは beta/ を正本とし、Final 独自開発はしない。現存 final/ は移行期間の互換用スナップショットとして保持する。ソース二重配置の撤去は別の移行として行う。通常変更は Worktree Separation Rules に従い、PR 必須・人間のマージ待ちは設けない。

通常 Beta は dev-beta と origin/dev-beta の一致、ソース・依存・起動入力の clean を共通検査する。起動時は入力内容と配信 bundle のハッシュ、Node 版を build 記録と照合し、古ければ再生成する。更新は fetch → fast-forward → npm ci → build →通常起動。失敗した build のために既存サーバーを先に停止しない。npm ci が失敗した場合も、退避した既存の依存を元に戻す。起動成功やハッシュ一致と、元の症状の動作確認は別。担当 AI が対象操作・保存・再読込を確認して初めて完了とする。

Mac で通常 Beta を所有する launchd job が読み込まれている場合は、WorkingDirectory の実パスと M3E_PORT が対象と一致することを確認し、既存設定を保つ launchd 経由で再起動する。

icon 検査は M3E_AGENT_ICON_PYTHON の指定を優先し、未指定の Unix 環境では PATH 順に import PIL が成功する python3 の絶対パスを build に渡す（Windows は従来の Python 解決を維持する）。

## Final 更新と昇格の分離

日常の Final 更新は `scripts/final/update-and-launch.sh --release <公開済みタグ>`（Windows は .bat）。タグを省略して最新 Beta を選ぶことは禁止する。main 到達と Version Registry のタグ・データ schema を検査し、M3E_HOME/releases/<tag>-<commit> に選定版の final/ を構築して起動する。元の checkout、旧リリース、個人 DB は上書きしない。展開された scripts/final/launch を次回起動にも使用できる。

リリース更新は Version Registry の data schema が v1 か v2 の版だけを導入し、未知の schema は停止する。v2 の版は端末の Neo4j を前提にし、Neo4j が入っていなければ何も導入せずに止まる（Neo4j は `scripts/neo4j/install.sh` が公式の配布物から入れる。[Decision Pool 2026-11-28-001](Decision_Pool.md#2026-11-28-001)）。明示タグを指定する更新は公開済み版の利用であり、新しい Final への昇格ではない。

### Final の workspace を Neo4j に移す

版の導入はデータを移さない。v2 の版を入れた後も、store を名指ししない workspace は SQLite のまま開く。移行は workspace ごとに、Final を止めて、導入した版の中から `scripts/final/migrate-workspace-to-neo4j.sh --workspace <id>` を実行する。

- 引数なしは試行で、試行用の名前の store を作って検査し、消す。`--apply` で本番の store を作る。
- export は SQLite の検査済みの backup の複製から取り、元の SQLite は書き換えない。backup・export・復元・`m3e.conf` の写しは `M3E_HOME/backups/neo4j-migration-<workspace>-<時刻>/` に残る。
- 変換器と code を共有しない判定器（`scripts/migration/judge_snapshot.py`、`judge_restore.py`）と、Neo4j 側の不変条件の検査、record 数の照合が、すべて問題 0 件のときだけ、`m3e.conf` に `M3E_RECORD_STORE=<store>` を足す。一つでも問題があれば止まり、`m3e.conf` は変わらない。
- 切り替えの印は端末ごとの `m3e.conf` に置き、workspace のフォルダ（`neo4j-store.json`）には置かない。`workspaces/` は端末の間で共有されうるため、他の端末がその印を読むと、自分の Neo4j に無い store を開こうとする。
- 戻すときは `M3E_RECORD_STORE` の行を外す。workspace は書き換えていない SQLite から開く。移行の後で Neo4j に書いた分は、その時点では見えなくなる。
- 他の端末と共有している workspace を移すと、その端末からの SQLite の変更は移した端末に届かなくなる。移す前に、その workspace を他の端末で書かないことを決める。

昇格は別途明示承認が必要。担当者は次を順に行う。

1. 特定の dev-beta commit を選び、変更点・既知制限・対象 OS・データ schema を提示する。
2. 独立した release 作業ツリーで、その固定 commit の beta/ から Final 候補を生成する。稼働中 checkout をコピー元・出力先にしない。移行期間は final/ に生成するが、開発は行わない。
3. build、対象 OS の起動、主要操作、保存・再読込、データ互換性を検証する。必要な migration はバックアップ・移行・読戻し・復元を一時データで試験する。
4. 明示承認の対象 commit と証拠を照合して main / tag / Version Registry を更新する。公開操作にはその承認が必要。
5. 公開済みタグを通常更新経路で構築し、端末別に稼働版と動作確認結果を記録する。

旧 migrate-from-beta / sync-beta-to-final は副作用なしで終了する。daily-sync の --with-final も拒否する。定期更新から昇格を行わない。

## データ・復旧・端末

アプリの版と workspace の保存先は別の軸。環境変数を優先し、Final は既存 m3e.conf の設定を保持する。更新による DB コピー、保存先変更、schema の暗黙変更は禁止。Beta と Final の同時利用時は同じ SQLite を共有させない。

新規利用時のみ既定 workspace に seed を作る。既存利用では現在の M3E_DATA_DIR / workspace を記録し、同じ設定を渡す。リリース更新コマンドはデータ移行コマンドではない。

Final の復旧は保持済みリリースの launch を同じ設定で実行する。schema が異なる版への復旧は自動実行せず、検証済みのデータ復元を先に行う。Beta の復旧は不具合変更の通常 revert を検証・統合して再配信する。データ破壊を含む場合はアプリだけ戻して完了扱いしない。

端末ごとにチャネル、source commit / release tag、起動先、workspace、配信 hash、確認した操作を記録する。Mac の検証を Windows や別端末の完了として報告しない。

## データの置き場

2026-12-18 akaghef 決定。Final を akaghef の普段のデータに、Beta を試験用にする。2026-11-24 の決定（更新が多い間は Beta で本人のデータと試験の書き込みを分けない）はこれで終えた。

- この Mac では、普段のデータの workspace（Akaghef-personal、Mac mini の hub の複製）を Final で開く。Beta は試験用の workspace（sandbox）で開き、Beta の起動スクリプトの既定もこの workspace にする。Windows（Dell）はまだ移しておらず、Windows 用の起動スクリプトの既定は変えていない。
- AI agent の実機の確認（多端末の同期など）は Beta の試験用 workspace で行い、Final の workspace に書かない。
- hub の複製を開く workspace（local mode）は、一つの端末で同時に一つの server だけが開く。端末の Neo4j の store の名前は workspace だけで決まり、server の間の排他がない。
- local mode の Push と Pull は手で行う。hub が受け付けなかった操作は手元の表示からも外れ、競合として残る。送る前に、続けて行った同じ issuer の操作は1件にまとめられ、そのうち1か所の不一致で全体が受け付けられないことがある（2026-12-18 に全体構成図の作成で起きた）。大きな変更は区切って送り、受け付けを確かめる。
- 自動の試験（unit・acceptance）は、これまでどおり `M3E_FORBID_LIVE_DATA=1` と一時ディレクトリで動かす。
- データを壊しうる操作（移行、削除、store の作り直し）は、これまでどおり backup を取り、検証の結果に応じてだけ行う。

## 自動検査

`node --test scripts/ops/channel-runtime.test.mjs` が拒否条件、固定版選定、失敗時の保持を検査する。OS 固有ラッパーの実機確認は別に必要。規則変更だけで Final を昇格したり、Final の個人データを試験に使ったりしない。

起動前 build と更新の共通処理は Git common directory の `m3e-channel.lock` で排他する。担当 AI が統合から再起動確認まで行う場合も同じローカル排他を用いる。処理途中で強制終了された lock は自動削除しない。owner.json のホストと PID の終了を確認してから復旧する。
