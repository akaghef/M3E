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

## Remaining kinds (plain label on Tree and Disperse)

- meeting-card
- LaTeX / KaTeX
- agent card (`agent_node.ts`)
- tabular component
- NETWORK view

Their old measure sizes are still used so other surfaces do not jump. Draw on Tree and Disperse is the text fallback inside that box. No SVG scene path is kept for them on those surfaces.

## Out of this run

Circular layout, neighbor emphasis, MathJax, SVG export, 2D-canvas fallback when WebGL is missing, Lane / Radial / Axial / System (those stay on the SVG path).

## Open issues

- Tree and Disperse with `renderer=svg`, or with WebGL unavailable, do not build a scene SVG and have no 2D-canvas fallback, so the map surface is blank.
- A cross-origin image without CORS can taint the tile canvas.
- Disperse fast frames follow shafts that carry `scatterLinkId` and a straight `M…L…` path, plus marker arrows. A guide line and any other command do not move on that fast path.
- Inline edit’s agent-title branch still queries SVG and misses on these surfaces. The layout fallback remains.
- The selection overlay and the common-paint selection outline can both show, so a selected frame can look thicker. A selected root can show the root stroke and the selection stroke.
- Folder flow preview is not painted. NETWORK runtime nodes that are not in `state.nodes` are not drawn on Tree or Disperse.
- Scope enter selects the scope root. Undo and collapse are not preserved across an in-page scope move. That matches the previous viewer.
- Tests that assert SVG scene geometry need a new oracle (diagnostics, layout hit records, or screenshots). Thresholds were not edited to hide that.
