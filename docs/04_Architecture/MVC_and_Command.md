# MVC and Command

## 目的

この文書は、M3E を独自実装する場合の責務分離の基本線を定義する。  
現行方針では、UI shell は React コンポーネントで構築し、マップ描画は独立したレンダリング層として扱う。

## 採用方針

- Core は Model 中心
- 操作は Command パターンで表す
- Undo/Redo は Model が管理する
- ViewState を Model から分離する
- UI レイアウトは React コンポーネントで組む
- レンダリング層は React から交換可能な境界として分離する

## 責務分離

### Model

- Node / parent edge / Graph 構造
- 整合性検証
- Command 適用
- Undo / Redo
- 永続化

### UI Shell

- React によるパネル構成
- ツールバー
- 検索
- 設定
- ステータス表示

### Rendering Layer

- マップ描画
- 見た目の更新
- HitTest を支える表示情報
- Canvas / SVG など具体描画技術の実装

### Controller

- ブラウザ入力の解釈
- HitTest の利用
- Command 生成
- ViewState 更新
- UI Shell と Rendering Layer の橋渡し

### ViewState

- viewport
- 選択状態
- hover
- drag 中の仮位置
- 一時ハイライト

## 基本フロー

1. Browser event が UI Shell または Rendering Layer から Controller に入る
2. Controller が必要なら HitTest を行う
3. Controller が Command を生成する
4. `Model.apply(command)` を呼ぶ
5. Model が整合性を確認して更新する
6. Model が変更通知を出す
7. UI Shell と Rendering Layer が必要な部分だけ更新する

## Command を採用する理由

- Undo/Redo を自然に実装できる
- 変更の入口を 1 箇所に寄せられる
- 差分表示の土台になる
- データ消失や不整合の調査がしやすい

## ViewState を分ける理由

- ドラッグ中の一時表示で正本を汚さない
- viewport や選択は永続データと性質が違う
- UI 操作を軽く保てる
- React の再構成と描画面の一時状態を切り分けやすい

## Model と ViewState の分離原則

ある状態を Model に置くか ViewState に置くかは、次の基準で決める。一つの操作の中に両方の意味が混ざるときは、操作を二つに分け、それぞれを Model と ViewState に置く。

| | Model | ViewState |
|---|---|---|
| 意味 | 書き手の判断。map の内容 | 閲覧の都合。今この画面で何を見るか |
| 見える範囲 | すべての agent。別の端末、MCP で読む AI agent を含む | その画面を見ている agent だけ |
| 永続化 | する | しない |
| 変更の入口 | Command（journal に載り、Undo の対象になり、複製で写る） | Controller が直接更新する（journal に載らず、Undo の対象にならない） |

1. **判定の問い**：他の agent・別の端末・AI agent にも同じものが見えるべきか。書き手の意図か、閲覧の都合か。前者なら Model、後者なら ViewState。
2. **明示操作だけが Model を変える**：ViewState の変化が、そのまま Model に書き込まれることはない。Model への反映は、利用者の明示的な操作で生成された Command だけで行う。
3. **GUI と CUI は同じ Command に対応する**：同じ意図の GUI の操作（クリックなど）と CUI の操作（キー操作）は、同じ Command を生成する。どちらか一方だけが永続化される、ということはない。
4. **自動の変化は ViewState**：移動・検索・追従に伴ってシステムが自動で行う表示の変化（一時的な展開、viewport の追従、ハイライト）は ViewState に置く。
5. **Model と違う ViewState は見分けられる**：ViewState が Model と違う見え方を作っているときは、画面上でそれと分かる印を付ける。保存されていない状態を、保存されたものと取り違えないためである。

### 折り畳み

collapse（折り畳み）は、上の原則で Model と ViewState に分ける。

- **Model：node の折り畳み状態**。書き手が「この下は細部」と決めた状態として保存する。
  - 折り畳む・展開する操作は、GUI の開閉の印のクリックでも、キー操作でも、同じ Command（node の折り畳み状態の set）になる（原則 3）。journal に載り、Undo の対象になり、複製で写る。
  - 複数選択では、一つでも開いていれば全部を畳み、全部が畳まれていれば全部を開く。全体で 1 個の Command にする。
- **ViewState：一時的な展開**。折り畳まれた node の下にある node へ移動したとき、その途中の先祖を ViewState の中だけで展開する（原則 4）。
  - 対象になる移動：キー操作による選択の移動、検索結果への移動、relation edge をたどる移動、パンくずなどからの移動。
  - 一時的な展開は、居る scope を離れたとき、または map を開き直したときに消え、Model の状態に戻る。選択が部分木を出るたびに自動で閉じ直すことはしない。
  - 一時的に展開している node には印を付ける（原則 5）。
- **一時的な展開を Model に反映する**：
  - 一時的に展開している node に開閉の操作をすると、見えている状態を基準に開閉する。結果が Model と同じなら Command は作らず、一時的な展開を消すだけにする。
  - 見えている状態をそのまま保存したいときは、確定の操作を使う。選択している node の今の見え方を Model に書き込む。複数選択なら、全体で 1 個の Command にする。
- **他の agent から見えるもの**：他の agent の画面と、MCP で読む AI agent に見えるのは Model の折り畳み状態だけで、ある agent の一時的な展開は見えない。

## この構成を採る理由

- AI がコード生成しやすい
- 部品単位で差し替えや修正がしやすい
- 描画技術の選定を後ろに倒せる
- 初期段階の実装速度を優先できる

## 重要な設計ルール

- 正本の変更は Model 経由のみ
- Controller は最終整合性を持たない
- 明らかな不正操作の事前チェックは Controller でよい
- 最終責任は Model が持つ
- React には業務 UI を持たせ、コアロジックは持たせない
- Rendering Layer は UI フレームワークに依存させすぎない

## 関連文書

- ドラッグ操作: [./Drag_and_Reparent.md](./Drag_and_Reparent.md)
- データモデル: [../03_Spec/Data_Model.md](../03_Spec/Data_Model.md)
- 判断理由: [../09_Decisions/ADR_002_React_UI_Basis.md](../09_Decisions/ADR_002_React_UI_Basis.md)
