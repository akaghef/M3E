# 関係と履歴の読み取り

対象は [graph_reading](graph_reading.ts)、[graph_input](graph_input.ts)、[dag_rank](dag_rank.ts) の共通入力だけである。

## 向きと比較対象

fixed 2026-12-31 Codex (rule a)

[段の仕様](../../../.kiro/specs/dag-view/requirements.md)に従う。図中の線は元の端点順を保持し、段の計算だけ前提から後続へ向ける。forward は from → to、backward は to → from とし、none と both、推定、親子は段を拘束しない。閉路内は同じ段に置く。保存するマップの構造と別に、[CLI](../node/graph_reading_cli.ts)と[表示](../browser/reading_dialog.ts)で M3E.reading.v1 を読む。比較は同じ出典内の要素に限り、部分出力の外を削除として数えない。

| 入力 | 変換 | 照合 |
|---|---|---|
| [M3E の relation edge](types.ts) | sourceNodeId と targetNodeId を from と to に写す。direction は維持する | [閉路・逆向き・合流・長い鎖](../../tests/unit/dag_rank.test.ts) |
| [JSON Canvas の edge](https://jsoncanvas.org/spec/1.0/) | fromEnd 省略は矢印なし、toEnd 省略は矢印あり。group は視覚上の所属 | [矢印の全組合せ](../../tests/unit/graph_reading.test.ts) |
| [Graphify](https://github.com/Graphify-Labs/graphify) | _src と _tgt を優先する。calls、imports_from、inherits、uses は backward、その他は none。EXTRACTED 以外の線は推定として分ける | [逆転した端点と推定](../../tests/unit/graph_reading.test.ts) |
| [Lean Atlas](https://github.com/NyxFoundation/lean-atlas) | 参照元が前提を使う。宣言から依存先への線を backward にする | [宣言の鎖と折り畳み](../../tests/unit/graph_reading.test.ts) |
