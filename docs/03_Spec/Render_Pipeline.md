# 描画の経路（Render Pipeline）

決定: [Decision_Pool 2026-12-19-001](../06_Operations/Decision_Pool.md#2026-12-19-001)（akaghef、2026-12-19）、[2026-12-18-001](../06_Operations/Decision_Pool.md#2026-12-18-001)。

## 1. 目的

画面の描画を WebGL の一本の経路にする。画面全体を SVG の scene として組み、それを WebGL に写す経路は持たない。node の中身は node type が node 単位で描き、全体の配置は layout、合成と表示は WebGL が受け持つ。

## 2. 経路

```text
map の状態（Model）
→ layout（位置と大きさ。node type の measure を使う）
→ draw input（node ごとの芯・宣言した attribute・共通の状態）
→ node type の draw（node 1 個の描画命令 PaintCommand[]）
  ＋ 共通の側の描画命令（edge、選択の枠、近傍の強調、畳んだ子の数、alias・lock の印）
→ PaintScene（全体の描画命令の列）
→ タイル（2D canvas に描く）→ WebGL が並べて表示する
```

- 各段は、前の段の出力だけを入力にする。DOM を測らず、DOM に問い合わせない。
- 描画命令は、どの描画方式にも依らない。画面は WebGL が表示し、SVG の書き出しは同じ描画命令から作る。

## 3. 受け持ち

| 受け持つもの | 中身 |
|---|---|
| node type（[Database_Spec.md](Database_Spec.md) §10.6） | measure（intrinsic size）と draw（node の矩形の内側の描画命令）。pure function。拡張の名前から引く登録表に一行で登録する |
| 共通の側 | edge の経路と描画、選択の枠、近傍の強調、畳んだ子の数、alias・lock の印、drop 先の強調 |
| layout | 位置。Surface View とその subtype・option（[map_layout_modes.md](map_layout_modes.md)）で決まる |
| WebGL | タイルの合成、camera（パン・ズーム）、表示 |
| 当たり判定 | layout が返す形（矩形・edge の経路）から計算する |

## 4. 部品の描き方

| 中身 | 描き方 |
|---|---|
| 文字・四角・線・画像（アイコン） | 描画命令を直接作る |
| 数式 | MathJax の path 出力を描画命令の `path` にする。KaTeX の HTML は使わない |
| `meeting-card` などのカード | 用意した部品の組み合わせ（§10.6）で描く。HTML を使わない |
| 部品で表せない HTML | 部品 1 個ずつ画像にし、その画像を描画命令で貼る。画像化の材料に SVG の `foreignObject` を使ってよいのはこの場合だけで、ページには差し込まない |

画像にした部品と数式は、中身と倍率の段階の組ごとに 1 回だけ作って使い回す。パンでは作り直さない。倍率の段階が変わったときと、中身が変わったときだけ作り直す。

## 5. しないこと

- 画面全体の SVG の scene を組むこと。SVG・DOM を WebGL の元データにすること。
- node type の draw が SVG 文字列や DOM を返すこと。
- viewer に node type ごとの分岐を足すこと。新しい node type は登録表への一行で足す。
- 新しい node type を中核の `NodeType` の値として足すこと（§10.1）。`meeting-card` の追加経路をまねない。

## 6. 移行

- 1 つの責務を新しい経路へ移すときは、旧い経路を同じ変更で消す。
- 移行の途中で新しい経路に移っていない部品は、一覧にして残りの作業として記録する。
- まだ画面を SVG で組む Surface View（Lane・Radial・Axial・System と、Tree の logic-chart）でも、拡張が登録した描画器の描画命令を SVG に写して描く（[Decision_Pool 2026-12-23-002](../06_Operations/Decision_Pool.md#2026-12-23-002)）。写す処理は `beta/src/rendering/paint_svg.ts` で、描画命令からの SVG の書き出し（§2）にも使える。その Surface View が直接描画に移ったら、画面の側の呼び出しを消す。
- 新しい経路への移行は、scope の出入りの long task（[render-track-pause-note.md](../../.kiro/specs/node-draw-seam/render-track-pause-note.md) で計った、SVG の scene を組む約 170〜250 ms と WebGL へ写す約 135 ms）が、同じデータで消えたことを計測で確かめる。

## 7. 未決

2026-12-19-001 の Open は [2026-12-23-001](../06_Operations/Decision_Pool.md#2026-12-23-001) で決めた。WebGL が使えない環境では、同じタイルを 2D canvas で並べて表示する。残る未決は、HTML を画像にした canvas を WebGL に渡せるかで、高機能な HTML の node を作るときに確かめる。
