# MCP 読み取りの設計

- `m3e_get` の state だけに探索オプションを加える。Core は親子順の結果を返し、MCP adapter は明示された形式を選ぶ。MCP SDK で省略された形式を MF-T に解決する。内部の Core 呼び出しは JSON の応答を使う。
- 折り畳みを考慮する読み取りでは、探索中に保存済みの `collapsed` を確認する。折り畳まれた node を追加した時点でその枝の探索を止め、同じ到達範囲からページ、子の一覧・件数、relation edge を求める。
- 整形用ページは `MindmapPage` とする。返す node、ページ外の親・edge 端点を示す `references`、表示可能な relation edge を持つ。参加情報、revision、ページ継続情報は従来の名前で別途返す。
- Cypher は構文木で対応する読み取りを識別し、サーバー生成の制約付き文を active store の既存ドライバーで実行する。利用者には Cypher の構文とパラメータを公開し、任意のプロシージャや内部レコードの読み取りは公開しない。
- Review。Grok Build の独立レビューで、探索の利用箇所の分離、ページ進行、JSON Resource の互換性、Neo4j の store と内部レコードの隔離、working store の差し替えを指摘された。既存の store 構造は使えるが read モードだけでは分離できない。ユーザーが Cypher を指定できる要件を維持し、対応構文から文を生成する。対象外の構文はエラーとする。
