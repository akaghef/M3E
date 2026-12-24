# Disperse の円形配置、近傍の強調、選択の移動

2026-12-24。パスはリポジトリルート基準。[依頼](brief.md)に従い、作業ブランチ `disperse-circular-nav` にだけ実装と検証を記録した。比較元は選択移動の仕様を含む `fd8c148`。push、他ブランチへの統合、通常の Beta と実データの操作は行っていない。

## 変更

| ID | コミット | 内容 |
|---|---|---|
| DA1 | `8b9f17a` | Disperse の Surface View に配置と強調を保存。Circular は relation edge の向きを無視して表示中の node を連結成分にまとめ、成分ごとに連続して円に置く。Force の保存座標を保持する。 |
| DA2 | `663b6d7` | 共通描画で接続先と edge を強調。選択時は変更した node と edge の描画命令を更新する。 |
| DA3 | `a5a6d50` | 矢印と R 押下中のベクトルで移動し、候補を予告。操作欄はフィルタと重ならない左下に置いた。 |
| DA4 | `a764eb2` | Chromium での描画と入力の検証、テストサーバーを通す保存・再読込の検証を追加。 |
| DA5 | `a7e34d1` | 強調と予告の線を円とラベルの間に収めた。 |
| DA6 | `e35005f` | Circular で親子の group の枠を維持。枠が欠けることを再現してから、既存の Disperse の枠計算を共用した。 |

## 判定根拠

[WebGL 試験](../../../beta/tests/visual/disperse_circular_nav.spec.js)を Chromium の SwiftShader で実行。`--use-angle=swiftshader` と `--enable-unsafe-swiftshader` を使い、[共通 fixture](../../../beta/tests/disperse_fixture.js)で WebGL と direct paint がともに有効、SVG scene が未構築であることを確認した。座標は `m3ePaintRead()`、線と強調は提示された PaintCommand で比較した。

| ID | 条件 | 観察と根拠 |
|---|---|---|
| VA1 | A1 | `Circular centres` で各中心の半径が等しく、角度差が 60°、連結成分がそれぞれ連続。再読込時も同じ配置で、Force 復帰時は元の中心と一致。[実サーバー試験](../../../beta/tests/e2e/disperse_options.spec.js)で各切替後に保存済み state 全体を取得し、差分が対象の Surface View の設定だけであることを確認。別 map は不変。 |
| VA2 | A2 | `only incident shafts` で A の選択時に変わるのは AC、EA とその先の C、E だけ。D に移すと元の強調が消え、off で元の描画に戻る。再読込時も設定を保持。 |
| VA3 | A3 | 両配置の `exact wheel vector` と `arrows` で、右上・真上・右の候補を分け、合成した右上の入力とポインタ移動で右上を選択。四方向、候補なし、画面外への追従、Undo と保存への非干渉を検証。[単体試験](../../../beta/tests/unit/selection_navigation.test.ts)で 45°・60° と a + 2b、反転、端数を検証。 |
| VA4 | A4 | 両配置の `navigation follows visible edges only` で接続のない方向は移らず、接続方向では B へ移動。[単体試験](../../../beta/tests/unit/direct_selection.test.ts)で表示された parent edge を含め、非表示の線を除外。`Circular keeps tree groups` で親子の枠が描かれても、線がなければ on で移動せず、off で移動することを確認。 |
| VA5 | A5 | 両配置で 48 px 未満の wheel 入力中は選択元を保持し、候補だけに予告が出る。R を離すと入力前の描画に一致。日本語ラベルと強調を同時表示して重なりも確認した。 |
| VA6 | A6 | [既存ショートカット試験](../../../beta/tests/visual/shortcuts.spec.js) の上下左右と `R held routes trackpad movement` は両版で成功。既存の全項目成功には未達。folder 化のステータス期待で停止するため、別途同じ fixture の Child A を folder にして右・右・左を入力。両版とも root で Child A 選択、child-a に入る、root に戻る、の順になった。 |
| VA7 | A7 | `typecheck`、`lint:deps`、`lint:copy`、`build`、docs index を確認。全体試験と再実行の内訳は下記。 |

## 比較と未達

テスト専用のポートと作業ツリー内の一時データを使用。全体試験は比較元の git archive と実装版で実施。最終調整後には、配置・描画・選択と関連する単体試験、Disperse の WebGL 試験、既存の scatter 操作、実サーバーへの保存と再読込を再実行した。既存の期待値とタイムアウトは変更していない。

bug: Tree の既存試験では Tab 後の座標、folder 化後の表示文言を待つ 2 項目、M での付け替え開始の期待が両版で失敗する。folder 化後の実表示は `Marked as scope: Child A` で、試験は `Marked as folder scope` を期待し、後にテストサーバーの保存が HTTP 404 になる。

bug: E2E は両版で同じ 4 項目が失敗。`beta/tests/e2e/e2e.spec.js` では初期読み込みが `No data loaded` のまま、`beta/tests/e2e/persistence_feel.spec.js` の付け替えでは HTTP 409 が返った。

bug: Visual は全体実行で比較元 94 件、実装版 54 件が失敗した。比較元は 4 並列で高負荷時のタイムアウトが多く、実装版は 2 並列。件数差から改善は判定できない。実装版だけで失敗した次の 3 項目は、同じ 1 並列で各 3 回ずつ再実行した。

| ID | 差が出た既存試験 | 比較元と最終版での再現 |
|---|---|---|
| EA1 | `beta/tests/visual/lane_graphlink_layers.spec.js:43` | 両版で 3 回中 1 回、交差する線のクリック対象が取れなかった。 |
| EA2 | `beta/tests/visual/shortcuts.spec.js:1066` | 両版で 3 回中 2 回、Ctrl+G 前の複数選択が 1 node に留まった。 |
| EA3 | `beta/tests/visual/workbench_progressive_nav.spec.js:356` | 両版で 3 回とも成功。別の比較元単独の反復では同じ N6 の表示待ちが失敗した。 |

全体実行の失敗集合には差がある。差が出た全項目で比較元にも同じ失敗があり、実装版に固有の再現はなかった。断続的な失敗の根因は未特定。全体実行と別に行った再試験を合格への置き換えには使っていない。

bug: 単体試験の全体再実行では比較元と同じ 3 件が失敗した。`beta/tests/unit/orrery_agmsg_connector.test.ts` の通知時間の判定と `beta/tests/unit/vault_watch_api_integration.test.js` の監視状態・取り込みである。初回に実装版だけで失敗した `beta/tests/unit/blob_sync.test.ts` は 30 秒の上限を超えており、制限を維持した単独実行と全体再実行で成功した。使い捨て Neo4j での field lifecycle とローカル同期の往復も確認した。

## 判断と残る範囲

[選択移動の仕様](../../../docs/03_Spec/Selection_Navigation.md)と[配置の仕様](../../../docs/03_Spec/map_layout_modes.md)、[決定記録](../../../docs/06_Operations/Decision_Pool.md)の間に、今回の実装を止める矛盾はなかった。既存 map で設定がない場合は Force、近傍の強調は off。root が描画されない Disperse では最初の表示 node を移動の起点にした。

仕様には Rank-flow があるが、比較元の Beta に選べる実装は見当たらない。移動は Disperse の描画済み中心を使うため配置規則への依存はない。Rank-flow 自体の追加と実動確認は範囲外。trackpad 相当の入力は Chromium の二軸 wheel で検証し、物理デバイスによる操作は未確認。親子の group が複数の連結成分にまたがる場合は、円周上の連続性を relation edge で決めるため矩形の枠が重なることがある。

todo: 次の検証では既存の Tree の folder 化後の表示と保存応答、断続的なクリック判定を個別に切り分ける。今回の検証では既存試験の期待値を維持した。
