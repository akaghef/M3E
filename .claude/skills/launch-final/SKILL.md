---
name: launch-final
description: |
  M3E の dev-beta の固定した commit を、新しい Final の版（main への merge、vYYMMDD のタグ、
  Version Registry の行）として昇格させるスキル。docs/06_Operations/Channel_Release_Policy.md の
  手順1–5（commit の固定 → 独立の release 作業ツリーで final/ を作り直す → 検証 → 明示承認 →
  公開済みタグを通常の更新経路で入れて端末ごとに記録）に沿って進める。
  次の場面で必ず使う: 「/launch-final」「/majorupdate」「Final に昇格」「final に反映」「beta を final に」
  「リリースしたい」「タグを打って main に入れたい」「Final 更新」、または final/ や scripts/final/、
  Version Registry、main ブランチを変える話になったとき。公開済みのタグを端末に入れ直すだけ
  （update-and-launch --release）の依頼にも、手順5の部分として使う。
---

# launch-final — Final の昇格

正本は [Beta / Final の運用方針](../../../docs/06_Operations/Channel_Release_Policy.md)。この skill はその手順を実行の形にしたもので、食い違ったら運用方針が勝つ。

Final は「明示して選んだ、検証済みの dev-beta の commit」を固定した版である。dev-beta の先頭を流し込むものではない。昇格は公開の操作（main、タグ、GitHub）を含むので、akaghef の明示の承認が要る。承認は手順4の直前に、対象の commit と証拠を添えて一度だけ求める。

## 手順1 commit を固定して、何を出すかを示す

1. `git fetch origin`。dev-beta の対象 commit を一つ選ぶ。既定は CI が green の origin/dev-beta の先頭。`scripts/ops/watch-ci.sh <sha>` か `gh run list --branch dev-beta` で green を確かめる。
2. 前の公開タグからの変更点、既知の制限、対象 OS、data schema を一覧にする。
   - data schema は [Version Registry](../../../docs/06_Operations/Version_Registry.md) の履歴から選ぶ。v1 は SQLite、v2 は Neo4j の store。v2 の版は端末に Neo4j が要る。
   - 既存の workspace の移行は版の導入とは別の作業（`scripts/final/migrate-workspace-to-neo4j.sh`）で、昇格には含めない。
3. 散らばった作業枝の成果を入れたいときは、ここより前に dev-beta へ統合し、commit を選び直す。

## 手順2 独立の release 作業ツリーで final/ を作り直す

稼働中の checkout（`~/dev/M3E`）や通常 Beta をコピー元・出力先にしない。

```bash
SHA=<手順1の commit>
git worktree add -b release/<vYYMMDD> ~/dev/M3E-worktrees/release-<vYYMMDD> "$SHA"
cd ~/dev/M3E-worktrees/release-<vYYMMDD>
rsync -a --delete \
  --exclude node_modules --exclude dist --exclude .env --exclude Beta_Policy.md \
  --exclude prompts --exclude tmp --exclude public \
  --exclude e2e_test_server.js --exclude playwright.e2e.config.js \
  --exclude 'data/M3E_dataV1.sqlite' --exclude 'data/backups' --exclude 'data/audit' \
  --exclude 'data/conflict-backups' --exclude 'data/.m3e-launched' \
  beta/ final/
git checkout -- final/FINAL_POLICY.md final/README.md
```

- 除外リストの正本は [references/sync_manifest.md](references/sync_manifest.md)。
- Version Registry に `| vYYMMDD | v<schema> | <日付> | <主な変更> |` の行を足す。リリースノートは `docs/06_Operations/` の慣例に従う。
- これらを release ブランチに commit する。dev-beta にはまだ入れない。

## 手順3 検証

release 作業ツリーの中で、本物の Final の workspace や通常 Beta の workspace を使わずに検証する。

- `cd final && npm ci && npm run build`、`npx tsc --noEmit`、`npx vitest run`、`node --test scripts/ops/channel-runtime.test.mjs`。
- 起動の確認: 一時の `M3E_HOME` と `M3E_DATA_DIR`、空いている port で `final/dist/node/start_viewer.js` を動かす。map を開き、編集し、保存し、再読込して残ることを確かめる。
- データの互換性: Final の workspace の SQLite の複製を一時のディレクトリに置き、新しい版で開く。同じ複製を前の公開タグでも開けるかを確かめる。v2 の版なら、`migrate-workspace-to-neo4j.sh` の試行（`--apply` なし）を、複製と試験用の Neo4j（7688）で通す。
- 対象 OS ごとに確かめる。Mac の結果を Windows の結果として扱わない。
- 失敗したら release ブランチで直すか、dev-beta で直して手順1からやり直す。

## 手順4 承認と公開

akaghef に次を一つの質問で示し、明示の承認を得る: 対象の commit、タグ名、data schema、変更点、既知の制限、手順3の証拠（何を実行して何を観察したか）。承認の前に main・タグ・push に触れない。

承認の後:

```bash
git checkout main && git pull --ff-only origin main
git merge --no-ff release/<vYYMMDD> -m "merge(release): <vYYMMDD> を Final として公開"
git tag <vYYMMDD>
git push origin main && git push origin <vYYMMDD>   # pre-push の preflight を通す。--no-verify は使わない
```

- 同じ日のタグがあれば `-2`、`-3` を付ける。
- release ブランチを dev-beta にも merge して push する。そうしないと、main にしかない commit が残り、次の昇格で食い違う。
- 衝突したら止めて報告する。force-push や reset で押し通さない。却下されたら、main に触れる前ならそのまま止める。

## 手順5 端末に入れて記録する

```bash
scripts/final/update-and-launch.sh --release <vYYMMDD>    # Windows は .bat
```

- `M3E_HOME/releases/<tag>-<commit>` に組み立てて起動する。元の checkout、旧リリース、個人の DB は上書きしない。
- v2 の版で Neo4j が無い端末では、何も入れずに止まる。`scripts/neo4j/install.sh --instances main` で入れてから再実行する。
- 端末ごとに、チャネル、tag と commit、起動先、workspace、配信 hash、確かめた操作を記録する。

## してはいけないこと

- dev-beta の先頭を、固定と検証なしに main へ merge する（旧 `majorupdate` の手順）。
- 作業中の checkout で `beta/` を `final/` に同期して dev-beta に commit する。
- 廃止済みの `scripts/final/migrate-from-beta.*`、`sync-beta-to-final.*`、`daily-sync --with-final` を使う。これらは何もせずに終わる。
- 定期処理や通常の Beta 更新のついでに昇格する。
