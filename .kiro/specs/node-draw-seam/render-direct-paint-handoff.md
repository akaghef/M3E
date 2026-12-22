# Direct paint handoff

Branch `render-direct-paint`. Worktree `/Users/akaghef/dev/M3E-worktrees/render-direct-paint`. Viewer for this run: `http://127.0.0.1:4175`. No push.

## Done

- Node draw registry: built-in kind or extension name maps to `{ measure, draw }`. `draw` returns `PaintCommand[]` in node-local coordinates. Lookup is extension name (string order), then the tree display root, then `nodeType`, then `text`. One new type is one `registerNodePainter` line. `viewer.ts` does not branch on node type to paint.
- Built-in painters: `text`, `root`, `folder`, `alias`, `image`, including status, confidence, style attributes, the alias read/write/broken frame, and the folder scope word.
- Common paint, outside node types: parent and relation edges and labels, selection frame, collapsed-child count (Tree only; Disperse keeps the count in the label), alias word, lock mark, drop target.
- Direct scene builder for Tree and Disperse: layout plus draw inputs to `PaintScene` to the existing `WebGLSceneTiles`. The SVG scene is cleared. Nothing is read back from DOM or SVG for scene content. Lane, Radial, Axial, and System still build the SVG scene.
- Hit testing on these surfaces uses layout rects, circles, collapse pills, then sampled edge segments. Selection, click, Disperse drag frames, collapse, and scope enter/exit (`[` / `]`) go through that geometry.
- `agent-icon` extension: `m3e:nodeType:agent-icon` version 1, target node, field `avatar` (`https` or `data:image`, capped). Value key `m3e:nodeType:agent-icon/avatar`. Measure/draw is a clipped circle, ring, and label. Bitmaps stay in a URL cache. Tiles invalidate when a decode finishes. Not a core `NodeType`.
- Page diagnostic `window.m3eRenderDiagnostics()` returns `{ surface, directPaint, svgSceneBuilt, sceneElementCount }`. The same fields are on `window.disperseDiagnostics()`.

## Evidence

- `npx vitest run tests/unit/direct_paint.test.ts` — 12 passed (registry, scene builder, hit testing, agent-icon, scatter collapsed group).
- `npm run build` in `beta/` — exit 0. `dist/browser/viewer.js` is the direct-paint bundle (about 490 kB).
- Picture map, Tree and Disperse, after the direct path: `m3eRenderDiagnostics()` is `{ directPaint: true, svgSceneBuilt: false, sceneElementCount: 0 }`. `#canvas` scene children (`path, rect, circle, text, image, …`) are 0. WebGL `getDebugState().active` is true. Click on node `notes` selects Field notes on both surfaces.
- Same probe on the SVG-path bundle (this branch before the viewer wiring): diagnostics are null. Picture maps hold 27 SVG scene children. Scope S holds 571. The root scope holds 726.
- Screenshots: `/tmp/m3e-paint-evidence/before/{tree,disperse}.png` (SVG path) and `/tmp/m3e-paint-evidence/after/{tree,disperse}.png` (direct path). Same nodes and parent or relation edges. Differences are listed below.
- Scope long tasks, headless Chromium, `--use-gl=angle --use-angle=swiftshader`, `largeScopedMap` scope S (snapshot 648 nodes, 647 edges; exit to root 1823 nodes). Warm in-page `[` then `]`. The pause note’s real-data copy is not in the repo. Its published before figures stay SVG scene build 170–250 ms and `buildWebGLRenderSnapshot` 135 ms.
  - SVG path on this fixture: warm exit 2 long tasks, 103 ms + 94 ms = 197 ms, `getBBox` delta 3752. Warm enter 1 long task, 52 ms, `getBBox` delta 1526. `#canvas` `innerHTML` about 0. Cold load 61 ms + 207 ms = 268 ms.
  - Direct path: warm exit 0 long tasks, warm enter 0, `getBBox` 0, `getTotalLength` 0, `innerHTML` 0. Repeated runs stayed at 0. Cold load includes JS parse and moved between 205 ms and 406 ms, so cold is not the comparable number.

## Screenshot differences

Tree (Atlas, Field notes, Sources, See notes, Plate, Packed):

- The SVG-path click left the selection on Atlas. The direct-path click selects Field notes, so the after shot shows the purple selection frame and the primary-label underline.
- Fit zoom is 134% before and 143% after.
- Plate with no image URL is a label on both. An earlier direct build drew an empty gray image frame; that frame is gone.
- The scope word is brown and sits to the right of the folder. When a collapse pill is present, the word steps past the pill. The SVG path drew the word and the pill at the same x, so Packed’s badge overlapped into “cope”.
- See notes keeps the dashed blue alias frame, italic label, and the word “read”.

Disperse:

- Same six nodes, the “cites” arrow, the dashed group around Paper and Sources, and Packed ×1 as a purple dashed disc (`#818cf8` / `#a78bfa`, dash 5 5). The count stays in the label. An earlier direct build covered that label with a Tree-style pill; the pill is not drawn on Disperse.
- Field notes is selected on both: pale disc, green stroke, purple square frame. Direct paint uses fill `#dff3ea` and, on the active Disperse surface, stroke `#4ade80`.
- The alias word “read” is drawn above the See notes circle. SVG scatter did not draw alias badges.
- Tree shows no “cites” edge and Disperse shows one. Paper sits in the nested Sources scope, so the root Tree omits that link. Both paths agree.

## Suite results (criteria not changed)

- Unit: 1543 passed, 14 failed, 14 skipped. 31 files failed to load because `M3E_TEST_NEO4J_BOLT` is unset (disposable Neo4j; the live store was not opened). 13 `mcp_hooks` tests failed because stderr contained the Node `NO_COLOR` warning from this process environment. New product failure: `tests/unit/viewer_scope_edit.test.ts` expects 7 `.node-hit` elements after scope exit and got 0. The keyboard assertions before that line passed (`scopeId` root, selected `child-a`). Tree no longer inserts SVG hit rects, including when the URL says `renderer=svg`.
- E2E on port 14173: 20 failed, 11 passed, 1 skipped. The failures wait on SVG `text.label-node`, `.node-hit`, or graph-link counts on Tree, Disperse, and NETWORK.
- Visual on port 14174: 181 failed, 67 passed, 6 skipped. The pause-note failures are in this run: `camera_follow.spec.js:86`, `fit_cycle.spec.js:114` (svg and webgl), most of `edge_graphlink_edit.spec.js` (8), `lane_view.spec.js` (4; the note named 2), `scope_layout_diff.spec.js` (7; the note named 3). The larger new set is viewer tests that still query SVG scene nodes on Tree and Disperse. A few status checks also saw `Local save failed (server error (HTTP 404))`. WebGL tests were run beside the unit suite, which the pause note already says can move failures around.

## Remaining kinds

Painted on Tree and Disperse in Stage 2. Lane, Radial, Axial, and System still use the SVG emitters.

## Out of this run

Circular layout, neighbor emphasis, SVG export, and Lane / Radial / Axial / System (those stay on the SVG path). The 2D canvas fallback is in Stage 1. MathJax is Stage 2.

## Stage 1 (reviewer defects)

Done on this branch, not pushed:

- Tree parent-edge labels read `m3e:edge-label` on the child, then a parent/child graph-link label. A map with `attributes["m3e:edge-label"] = "blocks"` paints the text `blocks`.
- `finishFromLayout` records a Tree parent-child line when `parent()` did not. Disperse does not invent those lines. `renderer=svg` clicks hit the paint scene from the existing canvas pointerdown handler.
- A painter may declare a connection circle. Disperse edge ends use it. `agent-icon` declares the 48px circle. `viewer.ts` has no agent-icon branch for that.
- Disperse fast frames address paint slots by the previous scene's slot handles. `WebGLSceneTiles.accepts` refuses a slot whose command is missing or whose `nodeId` changed, and the projection replaces the scene instead of throwing. A drag whose captured slots were invalidated restores the drag-start positions, recaptures, and translates by the full delta.
- The common-paint hollow selection rect is gone. The WebGL interaction outline stays, on the same hit box the pre-change snapshot used. Root selection fill is the accent-soft root box. Disperse label weight follows root 500 / selected 600 / 450. Tree graph-link labels keep the white pill and the SVG marker size. The folder "scope" word still steps past the collapse pill.
- `renderer=svg` and a lost WebGL context composite the same tiles on `#paint-canvas` through `CanvasSceneTiles`. No SVG scene is built. The resize handle, when the direct path has no SVG draw input, uses `nodeSelectionFrameRect` on the layout position.

## Stage 1 evidence

- `npx vitest run tests/unit/direct_paint.test.ts tests/unit/disperse_frame.test.ts tests/unit/edge_graphlink_selection_adapter.test.ts` — 3 files, 34 passed.
- `npm run build` in `beta/` — exit 0 after `tsc -p tsconfig.layout.json --noEmit` on `viewer.ts`.
- `repro.cjs` on port 4175, Disperse graph with an `agent-icon` node: `selected by click 1 | errors before interaction 0 | after 0 []`.
- `behave.cjs` on port 4175, this build and the read-only pre-change build at `render-baseline`, same JSON: `clickSelectsNode` false, `afterParentEdgeClick` `selected: Beta (1) `, `dropTarget` `reorder in Alpha @ 0`, `dragReparentSaved` true, `undoSaved` false, `inlineEditSaved` false, `pageErrors` []. The script's click/undo/edit misses match the pre-change build.
- Probe map (Root / Alpha `m3e:edge-label=blocks` / Alpha one / Beta / Gamma, graph link `relates`, pen annotation), port 4175:
  - `surface=tree`: diagnostics `{directPaint:true, svgSceneBuilt:false, sceneElementCount:0}`, paint texts include `blocks` and `relates`, `#canvas` scene children 0, resize handle shown, page errors [].
  - `surface=tree&renderer=svg`: same diagnostics, `#paint-canvas` visible, `#webgl-canvas` hidden, scene children 0, the map is drawn (root, parent edges, `blocks`, `relates` pill). The rectangular selection outline is the WebGL interaction layer, so this path shows the painted root box and the DOM resize handle.
  - `surface=scatter`: same diagnostics, scene children 0, `relates` without a pill.

## Stage 2

Done on this branch, not pushed. Tree and Disperse still build no SVG scene.

- LaTeX: `mathjax-full@3.2.2` loads on the first formula through `mathjax_loader.js` (literal imports, so the viewer bundle contains MathJax; TypeScript does not compile that file). SVG glyph paths become `PaintCommand` paths. The cache key is the formula and display mode. The first frame may draw the source; `onLatexReady` clears the layout metric cache and repaints. A failed formula is remembered so the listener cannot loop. KaTeX stays on Lane, Radial, Axial, and System. `ownNodeMeasure` applies the LaTeX size only when the caller passes `{ latex: true }` (Tree and Disperse).
- Closing `</path>` no longer pops the transform stack. Only `</g>` does. A later glyph keeps the outer `scale(1,-1)`.
- meeting-card: rects, pills, title, summary, and footer from the same fields. Size 356×200. Selected by the component attribute or `nodeType` `meeting-card`. The registry test that used meeting-card as the unregistered fallback now expects the `meeting-card` painter. The `unknown` type still falls back to `text`.
- tabular: rects, header text, row text, and row rules under the parent. The parent painter stays `text`. Row hits use the child id and are tested after the collapse pill. Descendants of a tabular component are not drawn as nodes. The layout box does not grow by the table, which is how the SVG `foreignObject` was placed, so the next sibling can overlap the table.
- agent card: authored cards follow `agent_node.ts` (sprite crop is one image command, so a frame tick does not change the command count; far/middle/near draw inside the stable near box). NETWORK cards follow `agent_card.ts` and are selected by `agent.network`, not a branch in `viewer.ts`. Animated authored cards repaint through `updateNodePaint` / canvas `updateNodes`. A LOD band change may replace the scene when the command count changes.
- NETWORK: runtime nodes are collected. `agentPaint` supplies the card. `paintChrome` adds the device frame and flow circles as extra commands. Pointer capture uses the paint hit when the SVG attributes are absent, and only for runtime ids. Edge samples use `pointOnPath` when the SVG element is absent. Relation selection from that hit is `f9f8382`. This finish did not attach a new live orrery; `screens/network-viewer.png` is the earlier picture.
- Folder flow preview commands are drawn by the folder painter from a payload. `buildFlowPreviewLayout` is null outside System, so Tree and Disperse folders do not grow a preview. The System SVG path still draws its own preview.
- The Tree and Disperse render returns before the SVG scene loop. Shared emitters (`renderParentChildEdges`, `renderMeetingCard`, `renderNodeSvg`, `renderLatexHtml`, `renderTabularComponent`, `renderFolderPreview`, the orrery SVG card) stay, because Lane, Radial, Axial, and System still call them.

## Stage 2 evidence

- `npx vitest run tests/unit/direct_kinds.test.ts tests/unit/direct_paint.test.ts tests/unit/disperse_frame.test.ts tests/unit/edge_graphlink_selection_adapter.test.ts` — 4 files, 41 passed. `direct_kinds` covers the MathJax path transform, meeting card, table hits, agent sprite crop, folder preview text, the LaTeX measure gate, and `pointOnPath`.
- `npm run build` in `beta/` — exit 0. The browser bundle has `mathjax_loader` and the MathJax chunks (`svg` about 1.2 MB).
- Probe on port 4175, one map with a plain node, `$E=mc^2$`, a meeting card, a compact table, an authored agent card (`black-dragon-pet`), and a scope folder. Page errors [].
  - `surface=tree`, `surface=tree&renderer=svg`, and `surface=scatter`: `{directPaint:true, svgSceneBuilt:false, sceneElementCount:0}`, `#canvas` children 0. The formula reads `E = mc²`. The meeting card shows 判断, 未決, Standup, the summary, and Ada. The table shows NAME, OWNER, Alpha, Ada. The agent card shows the sprite, title, and message.
- `repro.cjs` on the Stage 1 Disperse graph, port 4175: `selected by click 1 | errors before interaction 0 | after 0 []`.
- `behave.cjs` on port 4175: `clickSelectsNode` false, `afterParentEdgeClick` `selected: Beta (1) `, `dropTarget` `drop-target: reorder in Alpha @ 0`, `dragReparentSaved` true, `undoSaved` false, `inlineEditSaved` false, `pageErrors` []. Same misses as the Stage 1 run.

## Open issues

- The Stage 3 test conversion is accepted. Thresholds were not edited. Suite results after `730b72f` are in the f9f8382 section below. `measure.cjs` is still for the reviewer.
- A cross-origin image without CORS can taint the tile canvas.
- Inline edit reads an SVG `[data-agent-node-id] [data-field="title"]` when that element exists. On direct paint the editor is placed from the fontSize-17 title command bounds in the paint scene.
- Disperse fast frames move straight `scatterLinkId` shafts, marker arrows, and commands that are text or a non-shaft path without `sourceNodeId`. A path that cannot be rewritten still returns null and the caller full-renders.
- Scope enter selects the scope root. Undo and collapse are not preserved across an in-page scope move. That matches the previous viewer.
- NETWORK relation selection uses the paint hit (`f9f8382`). A new live orrery snapshot was not taken in this finish.
- Folder flow preview stays empty on Tree and Disperse. `buildFlowPreviewLayout` returns null outside System.
- A tabular component does not grow the layout box. The next sibling can overlap the table, as the SVG `foreignObject` did.
- An authored agent card draws the far and middle levels inside the stable near box, so the hit target stays the near size.

## Reviewer fixes after 8c58204

- MathJax `<rect>`, `<line>`, `<polygon>`, `<polyline>`, and nested `<svg>` become paint paths. An element the converter does not know throws `Unsupported MathJax SVG element <name>` from the loader catch, so the test sees `mathjax:…` instead of a missing bar. Unit tests cover `\frac`, `\sqrt`, `\overline`, `\hat`, a tall `\left(\right)` matrix, `pmatrix`, and a `<use>` throw.
- Disperse does not attach a table model and does not skip tabular children, so the table node and its rows stay circles. A LaTeX node on Disperse stays on the text painter: the disc remains and the cached formula is drawn at the label (`r * 2 + 7`, centered on the disc).
- The Tree table uses the CSS content box. Regular rows are 29px, the header is 28px, columns share the foreignObject width from the 200/150 bases, the header rule is `#dddddd` at 2px, and there is no zebra fill. The extra foreignObject 16px is not painted.
- The authored agent title is 17px. The front surface stroke keeps the semantic colour at opacity 0.38 and width 1. The folder badge is the uppercase word `SCOPE` with `0.04em` tracking, and the box uses the SVG frame pad (14px each side, 6px shorter).
- The canvas path copies the tile gutter and clips each tile to its snapped interior. It draws the same selection, drag, and drop frame as the WebGL outline. `selectionInPaint` stays unset.
- The projection test double implements `accepts: () => true`. The drag assertions are unchanged.

## Reviewer-fix evidence

- `npx vitest run tests/unit/direct_kinds.test.ts tests/unit/webgl_projection.test.ts` — 2 files, 20 passed.
- `tsc --noEmit` on `tsconfig.renderer.json` and `tsconfig.layout.json`, then `npm run build` — exit 0.
- Port 4175, `kinds.json`, page errors [] once WebGL has activated. Tree WebGL nodes are root, plain, c1, tex, meet, table, agent, fold (the rows are not nodes). Texts include `NAME`, `OWNER`, `STATE`, `Alpha`, `SCOPE` at 18, `Agent task` at 17. No command text contains `\int`. Disperse nodes include `table`, `r1`, `r2`, and `tex`, and the table headers are absent. `renderer=svg` keeps `#paint-canvas` visible, `#webgl-canvas` hidden, and `svgSceneBuilt: false`.
- Screenshots `/tmp/shot-a-fix-surface_tree.png`, `shot-a-fix-surface_scatter.png`, and `shot-a-fix-surface_tree_renderer_svg.png`. The fraction bar and the square-root overline are drawn on Tree for both renderers. The rectangular selection frame is on both. Disperse keeps discs, including the table rows, and draws the formula beside the formula disc.

## Reviewer result for f9f8382

Commit `730b72f`. Not pushed. The test conversion stays accepted.

- A resolved formula clears the layout metric cache and schedules one render. That render publishes the scene, and an already-active WebGL projection presents the same generation. `render()` writes the resize handle when the outer render finishes, so a selection refresh that skipped the handle while a render was queued lands on the scene that just painted. Fonts use the same cache clear (`document.fonts.ready` and `loadingdone`). A decoded image repaints the existing tile or projection and does not rebuild layout. Label width is measured during layout; a late font is the path that changes it.
- Saves still POST `/commands` and, on 404, POST the whole map. The 404 is not remembered, and load does not GET `/commands`. `nodeWidth` returns null while the paint scene is unpublished, so the long-label poll retries instead of waiting on an SVG hit Tree never creates. Expectations are unchanged.
- Context menu, double-click, and hover use `paintNodeId`: the DOM id when an element has one, otherwise the paint hit. Drop uses `findNodeAtCanvasPoint` on the layout. Pointer down uses `directPointerHit` after the attribute read. Lane, the entity list, the filter scene, the graph-link adapter, and the workbench still query SVG, on surfaces that still build it.
- Agent LOD writes the view zoom onto network cards only. Authored cards keep zoom 1.
- The folder badge literal in the unit test is `SCOPE`.
- `formula_repaint.spec.js` covers tree and scatter, WebGL and the canvas path.

### Suite results against baseline-results.json

- Visual, port 14174, `--workers=1`: 214 passed, 38 failed, 6 skipped (17.6m). Thirty-seven failures were already `unexpected`. The one that was `expected` is `render_interaction_updates.spec.js :: webgl Tree multi-selection moves together and one Undo restores both`. Alone, `--workers=1 --repeat-each=2`: 2 passed. Counted as a flake. `formula_repaint.spec.js`: 4 passed.
- E2E, port 14173, `--workers=1`: 26 passed, 5 failed, 1 skipped (2.2m). All five were already `unexpected`: root displayed after load, Tab adds a child, Enter edits text, the orrery connector snapshot, and reorder/undo/reparent stored. No test failed that baseline recorded as `expected`.
- Unit, `NO_COLOR` and `FORCE_COLOR` unset, `npm run test:unit`: 1571 passed, 14 skipped, no failing test. 31 files failed to load because `M3E_TEST_NEO4J_BOLT` is unset.

### Port 4175 scripts

`measure.cjs` was not run. Screens are in `.kiro/specs/node-draw-seam/render-direct-paint-baseline/screens/`.

- `repro.cjs` on `/tmp/m3e-disperse-graph.json`: paint `selected by click 1 | errors before 0 | after 0 []`. Baseline build: the same.
- `behave.cjs`, both builds: `clickSelectsNode` false, `afterParentEdgeClick` `selected: Beta (1) `, `dropTarget` `drop-target: reorder in Alpha @ 0`, `dragReparentSaved` true, `undoSaved` false, `inlineEditSaved` false, `pageErrors` [].
- `latex.cjs` from the baseline folder, this build, 6 of 6 loads. Tree read and GPU tex boxes `607,97,287,92`, root boxes `80,308,280,104`, `gpuStillSource` false (1199 ms, 473 ms, 1338 ms). Scatter tex boxes `678,107,48,48`, `gpuStillSource` false (946 ms, 1350 ms, 940 ms). The pre-change build has no `m3ePaintRead`, so the script timed out at 30 s and wrote no baseline latex shots.
- `shot.cjs` on `kinds.json`: this build, tree, scatter, and `renderer=svg`, diagnostics `{directPaint:true, svgSceneBuilt:false, sceneElementCount:0}`, page errors 0. The pre-change build returns null diagnostics and page errors 0. The Tree shot shows the fraction, the square-root bar, the meeting card, the table, `SCOPE`, and the selection frame on the root.

## dev-beta merge, money card and font check (2026-12-21)

- `68ebf0f` merges origin/dev-beta (d726deb). Disperse node size is the painter's own measure, then the card size, then the agent card.
- The money extension has its own painter, `beta/src/rendering/money_card_paint.ts`, registered by extension name. Reference images from dev-beta are in `render-direct-paint-baseline/money-reference/`, the direct ones in `screens/shot-s5-money-*.png`. Remaining difference: the text uses the map's label font, not `system-ui`, so digit shapes and widths differ slightly.
- Σ values reach painters as `NodePaintInput.derived` (`Record<string, NodeDerivedValue>`), filled for any node whose types or own list define them. `codex/task-node` uses the same name and type.
- Layout passes the attributes an extension painter declares to its `measure`. `labelWidth` takes a font weight.
- An alias is always drawn by the alias painter, also when it carries an extension.
- A finished font load repaints only when it changed the label widths the last render used. Before, every load caused one extra render. `render_updates.spec.js` and `formula_repaint.spec.js` passed 60 of 60 with `--repeat-each=10`.
- Found by the `codex/task-node` session: the direct path publishes an active projection without the activation step, so the memo panel kept its old place when the tree changed size without an edit or a camera move. `renderDirectSurface` now places it after every render. `overlay_follow.spec.js` fails on fc90036 (737 px off) and passes now.
- `formula_repaint.spec.js` and `overlay_follow.spec.js` start Chromium with software WebGL and assert that the projection is active. Without that, their `webgl` variants ran on the canvas path.
- After the dev-beta merge (0996b73): the paint hit test returned the first link within reach. It now returns the nearest, and at equal distance the one painted on top, as the SVG hit did.
- `tests/paint_scene.js`: `clickNode` waits until the node's screen box holds still for two frames, as a locator click does. `clickLink` presses a spot on the link, clear of every node, where that link is the nearest. Two NETWORK relations between the same devices lie within about 1.3 px of each other; the old SVG test sent the event to the link's own element and so never met the overlap.
- Dark scheme (reported by the image node session): root, folder, styled and alias boxes, the Disperse label halo, tables, the authored agent card on Disperse, parent edges and relation links, and Disperse outlines now take the colours that viewer.css gives them under `:root[data-theme="dark"]`. The theme carries `nodeFill`, `nodeStroke`, `folderStroke`, `labelHalo`, `labelHaloWidth`, `dark` and `edgeOverride`.
- One press with the Disperse add-node tool added two nodes: the `#canvas` handler added one and let the press bubble, and `handleDirectBoardPointer` on the board added another. The board handler now skips a press another handler already took (`defaultPrevented`). `scatter_surface.spec.js` "renders descendants and edits visible edges" failed 3 of 3 on 53eac4a and f7bc7f2 and passes now.
