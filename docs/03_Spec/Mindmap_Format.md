# Mindmap Format

Mindmap Format（MF）は、M3E の node、親子構造、relation edge、scope を目的に合った形式で出力する仕様である。M3E の読み取り結果を LLM に渡す既定の形式は MF-T（TOON）。成果物には指定された形式の構文と表現範囲を適用する。

## 形式

| 指定 | 出力 | 表すもの |
| --- | --- | --- |
| MF-H | Markdown 見出し | 兄弟順と見出し単位の本文・属性を入力または書き出す |
| MF-T | TOON | node と edge の参照・属性を表として扱う |
| MF-L | テキストの木 | `├─`、`└─`、`│` による親子構造と兄弟順 |
| MF-M | Mermaid の形式群 | 文脈に合う形式を選択する。MCP の木では MF-MM |
| MF-MM | Mermaid `mindmap` | 親子構造と兄弟順 |
| MF-ME | Mermaid `flowchart` | parent edge と relation edge および edge のラベル |
| MF-MS | Mermaid `flowchart` と `subgraph` | scope や明示された境界と、境界の内外を結ぶ edge |
| MF-SEQ | Mermaid `sequenceDiagram` | 明示された参加者、時系列、呼び出し順 |
| MF-CLS | Mermaid `classDiagram` | 明示された型、継承、合成 |
| MF-ER | Mermaid `erDiagram` | 明示されたデータ実体、関係、cardinality |

形式コードが指定された場合は、その構文を使う。内容が指定形式の前提を満たさない場合は理由を返す。形式が指定されない成果物では、木をテキストで示すなら MF-L、Mermaid の木なら MF-MM、edge のラベルが重要なら MF-ME、境界が重要なら MF-MS を使う。MF-T と MF-L はテキスト出力、Mermaid の各形式は図のソースまたはレンダリングの入力を生成する。

MF-L は兄弟順を保持し、既定で各 node を一行に置く。MF-MM の node ラベルに文字を書いても edge のラベルにはならない。MF-ME では `A -->|ラベル| B` のように edge ラベルの構文を使う。MF-MS の `subgraph` は境界を表す。M3E の scope が指定されている場合は既存の scope 所属に従う。

MF-T は[Token-Oriented Object Notation 仕様](https://github.com/toon-format/spec/blob/main/SPEC.md)に従う。参照にはラベルと独立したキーを用い、node の参照表、parent edge、relation edge、選択したプロパティを別の欄に出す。任意の属性を含む成果物では、node、parent edge、relation edge の参照と属性名を割り当てる `nodeAttrs`、`edgeAttrs`、`linkAttrs` を使える。TOON は読み取りや受け渡しに使用する。

```text
format: M3E.TOON.v1
map: map_example
root: n1
ids:
  n1: n_core
  n2: n_db
  n3: n_script
tree[2]: n1->n2,n1->n3
text:
  n1: core
  n2: DB
  n3: script
```

## 成果物の指定

形式コードの後に空白区切りで指定を加えられる。`=` は必須の条件、`~` は目安。同じ項目に両方ある場合は `=` を優先する。制約が競合する場合は、形式、構造、ラベルの順に優先する。

```text
MF-L p="M:(開発)> 調査 >> 要件" d=2 n~30 qr=1 qa=2 ql=4 lang=ja
```

| 指定 | 意味 | 既定 |
| --- | --- | --- |
| `p` | M3E の起点パス。通常の段を `>`、scope 境界を `>>` で表す | 現在の話題 |
| `d` | 起点からの深さ | 2 |
| `n` | node の総数 | 30 |
| `w` | 親ごとの子の数 | 指定なし |
| `b` | 葉の数 | 指定なし |
| `qr` | root のラベル量 | 2 |
| `qa` | 枝分かれする node のラベル量 | 2 |
| `ql` | 葉のラベル量 | 4 |
| `nl` | `1` は node 内の改行を許可する | 0 |
| `lang` | `ja`、`en`、`mix`。混在時は固有名詞、識別子、パスを保持できる | `ja` |
| `o` | 出力先 | `c` |

ラベル量は、`1` が1語、`2` が約2語、`3` が約4語、`4` が約50字の1文、`5` が複数文、`6` が原文の保持を表す。`nl=0` ではラベルを一行に収める。`nl=1` の継続行は MF-L では同じ枝の字下げを使い、Mermaid では構文が許す箇所に `<br/>` を使う。

出力先は、`o=c` がチャット、`o=t` がテキストファイル、`o=m` が M3E、`o=h` が HTML、`o=svg` と `o=png` が図のファイル。`o=m` は書き込みの対象を示す。実際の map 更新には依頼と既存の Command 経路が必要。階層は parent edge、木に含まれない関係は relation edge、URL は node の外部参照へ対応づける。scope は明示された境界として扱う。

## MCP の読み取り

`m3e_get` の `kind: "state"` では、`format` 省略時に MF-T を返す。`MF-L`、`MF-M`、`MF-MM`、`MF-ME`、`MF-MS`、`json` を明示指定できる。MF-SEQ、MF-CLS、MF-ER は、その形式で表す意味や関係の指定がある成果物で使用する。

MCP の引数は、成果物を依頼する MF 指定とは別の契約を持つ。 `target` または保持中の focus を起点に、`depth` で parent edge の本数、`scope_depth` で越える scope 境界の数を指定する。既定は `depth` が無制限、`scope_depth` が `0`。`scope_depth: "all"` で scope の深さを制限せずに辿る。node の名前を言い換える指定や出力先の指定は、成果物の導線で使う。

`stop_at_collapsed: true` では、保存済みの折り畳み状態に従って探索を止める。折り畳まれた node 自身は返し、その子孫を省く。起点が折り畳まれているときは起点だけを返す。各ページの node と件数はこの範囲で算出し、relation edge は両端がこの範囲にあるものを返す。既定は `false`。折り畳み状態そのものを取得するには、MF-T または JSON で `properties` に `collapsed` を指定する。

整形本文は MCP のテキスト応答で受け取る。MF-T は `map` と `ids` に元の識別子を一度ずつ載せ、`tree` で `親->子` を兄弟順に示す。ページ内の短い参照は `n1` から始まる。map の root node を指す参照は `m`。 `scopes` に含まれる参照は scope、`r1` などは relation edge、その他の `n*` は node として、識別子を URI に戻せる。`anchors` はページ外で参照される親や端点を示す。`relations` は `r1:n1->n2` の形で端点を示す。relation edge の描画方向は `direction` を要求した場合に取得する。

MF-T で `properties` に `details` または `attributes` を指定すると、node と同じ欄に relation edge の空でない値を `r1` などの参照で返す。実体化済みのエッジがページにあれば、`properties` にかかわらず `reified: { r1: <実体化 node の永続 ID> }` を返す。該当するエッジが無ければ `reified` 欄は出さない。

`properties` の既定は `["text"]`。明示した配列の項目を返し、`[]` で構造だけを返す。本文を選んでいない図やテキストの木では短い参照を表示する。MF-L と MF-MM は本文を表示できる。MF-ME と MF-MS では edge のラベルと relation edge の描画方向も表示できる。詳細や属性を選ぶ場合は MF-T か JSON を指定する。選べる項目は `text`、`node_type`、`details`、`note`、`attributes`、`link`、`certainty`、`collapsed`、`scope`、`target_uri`、`alias_access`、`is_broken`、`edge_label`、`relation_label`、`relation_type`、`direction`。JSON で scope 付属データや従来の詳細応答が必要なら `format: "json", properties: "all"` を指定する。

revision、返却範囲の件数、継続位置は構造化応答で得る。後続ページでも同じ探索指定を使い、revision が変わったときはページを取り直す。選択したプロパティが応答上限を超える場合は、件数を黙って変えず、`limit` やプロパティを絞れるようエラーを返す。

```json
{"kind":"state","target":"M:(開発)> 調査 >> 要件","depth":2,"scope_depth":0,"stop_at_collapsed":true,"format":"MF-ME","properties":["text","edge_label"]}
```

MCP Resources の map、scope、node は JSON で取得できる。MCP 操作の手順は [MCP による Map 操作](../protocols/mcp-map-operations.md) を参照。


## MF-H と revision 固定の書き出し

`m3e_create(kind="import_mfh")` は Markdown の見出しから親子関係を作る。見出しの直後の `attributes: {"項目":"値"}` で node の属性を指定し、本文と一緒に保存できる。作成結果に `created_receipt` が含まれる場合、`m3e_get(kind="created")` で同じ Command の結果をページごとに取得する。

`m3e_get(kind="export", format="MF-H")` または `format="json"` は、指定 scope の同一 revision を一つの MCP Resource として出力する。応答に revision、件数、bytes、取得用 URI が含まれる。8 MiB を超える出力は必要なサイズを返して停止する。MF-H は見出しが6段に収まる木の読み書きに使う。全文・relation edge・Scope の付属データを保持する用途では JSON を指定する。
