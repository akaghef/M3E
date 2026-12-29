# Lane view と relation edge の関係の実体化

最終更新: 2026-12-28
status: 実装した（2026-12-28、issue #116、決定 2026-12-28-003）

## 構想

Lane view は、システムを構成する孫 node を一覧し、孫 node 同士が relation edge でつながっているかを軽く見せるための View である。relation edge が多く描かれること自体が、そのシステムがどれだけ複雑かを一目でつかむ手がかりになる。そのため、線が多いことは Lane view の問題として扱わない。

各 relation edge の詳細情報は、線・ラベルのホバーで読む。図には本文を常設しない。実体化前はエッジの `m3e:details` に置き、実体化すると別の scope の node の `details` に移す。その node を起点に子 node として話題を分岐できる。線の性質（label、向き、`attributes` など）はエッジに残す。

見方を変えると、Lane view 上の relation edge は、別の scope にある実体化 node への参照窓である。alias が node を参照するのと同じように、relation edge を残して node を参照する形になる。

## 既存の検討との関係

- [Neo4j-backed Team Collaboration と relation edge 参照](./260824_neo4j_team_collaboration_graphlink.md) は、relation edge を alias の target として参照し、関係自体を別 scope で詳細化する案を、販売と返品分析の例で検討している。本メモは、その案を Lane view の閲覧体験から求めるもの。
- Lane view の正本は [Surface View 仕様](../03_Spec/map_layout_modes.md)。`GraphLink.attributes` は保存・読込に加え、MCP の merge patch と詳細情報に使う。

## 五つの未決の決着

| 論点 | 確定した契約 |
|---|---|
| alias の target | alias は node を参照するまま。エッジに拡張 `m3e:relationEdge:reified@1` を付け、欄 `node` が実体化 node を参照する。 |
| 同一性・更新 | エッジと node は別の実体。エッジから詳細と名前を読むときに参照先を使う。初期名は一度だけ作り、両端や label に追従しない。 |
| 正本 | 実体化前はエッジの `m3e:details`、実体化後は node の `details`。一つの Command で移し、線の属性は線に残す。子 node は詳細な話題を持つ。 |
| 削除・移動 | エッジ削除は node に伝播しない。node 削除はエッジを残し、再実体化可能。ID 参照なので node の移動にも追従する。 |
| 行き来 | 全 View のエッジ右クリックで実体化または実体化 node へ移動。node 右クリックで元のエッジごとに移動。部分読み込みの範囲外移動は理由付きで拒否する。 |

実装対象は Lane だけでなく全 Surface View。本文を図に常設せず、線・ラベルのホバーで既存の詳細プレビューを使う。置き場・コピー・拡張の正本は [Database_Spec 3.4](../03_Spec/Database_Spec.md#34-edge)、描画と操作は [Render_Pipeline §8](../03_Spec/Render_Pipeline.md#8-details-のホバープレビュー) を参照。
