# money と Σ の試作

Database_Spec 9.1（Σ 値）、10.8（Σ 定義の置き場）、10.9（`m3e:nodeType:money`）の試作である。節はどれも【提案】。

## 中身

- `src/shared/derived_values.ts`: Σ 値を求める関数。server（MCP の読み出し）と viewer（カードの描画）が同じ関数を呼ぶ。
- `src/shared/money_card.ts`: `m3e:nodeType:money` の定義（Σ 定義を含む）と、カードの中身。
- `seed.mjs`: Swingby の作業場移転と法人化のモック（96 node）。枠はチームのマップ「Swingby将来」の経費ブレスト、数字は 2026-09〜12 の議事録から取った。推測の値は `試算`・`不明` にしてある。

## 動かし方

基準は `beta/`。

```bash
npm run build
M3E_DATA_DIR=<空のフォルダ> M3E_PORT=4391 M3E_WORKSPACE_ID=ws_money_mock M3E_FORBID_LIVE_DATA=1 node dist/node/start_viewer.js
node prototypes/money-mock/seed.mjs > /tmp/money_seed.json
```

できた JSON を、MCP の `m3e_create`（`kind: "import_structure"`）で map に流し込む。MCP は `M3E_API_URL=http://127.0.0.1:4391` で、この branch の `dist/node/start_mcp.js` を起動する。

## 仕様との差

- todo: `m3e:nodeType:money` の extensionDef を workspace に登録する経路が無い（MCP は extensionDef を書けない）。今は `money_card.ts` の定数を読む側が使う。そのため、確定のときの型の検査（4 節の不変条件 10）と `default` の埋め込みは働かない。
- todo: MCP の attribute は文字列しか受けないので、`int` の欄（`min`・`max`・`stated`）も文字列で入っている。登録した定義で検査すると、型が合わない。
- todo: server は Σ 値を確定のときに求めて持たず、MCP の読み出しのたびに求めている。Neo4j にも置いていない（9 節）。値は 9.1 規則 3 により同じになる。
- todo: viewer は描画のたびに Σ 値を求め直している。大きな map では、変わった部分だけを求め直す必要がある。
- todo: `owner` は人の node ではなく、呼び名の文字列で入っている（10.9 では list<nodeRef>）。
- todo: Σ 値の画面（Inspector に定義を文で出す、合計に含まれる node を強調する、複数選んだ node の合計を出す）は未実装。
