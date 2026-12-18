# Direct paint handoff

Branch `render-direct-paint`. Worktree `/Users/akaghef/dev/M3E-worktrees/render-direct-paint`. Viewer port for this run is 4175.

## Done

- Node draw registry: built-in kind or extension name maps to `{ measure, draw }`. `draw` returns `PaintCommand[]` in node-local coordinates. Lookup is extension name (string order), then tree display root, then `nodeType`, then `text`. One new type is one `registerNodePainter` line.
- Built-in painters: `text`, `root`, `folder`, `alias`, `image`, including status pill, confidence bar, and style attributes.
- Common paint, outside node types: selection frame, drop target, collapsed-child count, alias word, lock mark.
- Direct scene builder: layout-shaped request to `PaintScene` plus `RenderSnapshot`. `svgSceneBuilt` is false and `sceneElementCount` is 0. No DOM read.
- Hit test from node rects/circles, collapse badges, then sampled edge segments.
- `agent-icon` extension: `m3e:nodeType:agent-icon` version 1, target node, field `avatar`. Value key `m3e:nodeType:agent-icon/avatar`. Measure/draw is a clipped circle, ring, and label. Image bytes stay in a URL cache; tiles invalidate when a decode finishes. Not a core `NodeType`.
- `PaintCommand` accepts `kind: "image"`. `WebGLSceneTiles.invalidateImage` and `WebGLRenderingProjection.repaintImage` repaint affected tiles.
- Collector `collectDirectScene` turns a layout plus hooks into a `DirectSceneRequest`. The viewer does not call it yet.

## Evidence

- `cd beta && ./node_modules/.bin/vitest run tests/unit/direct_paint.test.ts` — 10 passed (registry, scene builder, hit testing, agent-icon).
- `cd beta && npx tsc -p tsconfig.renderer.json --noEmit` — exit 0.
- `viewer.ts` does not import these modules. Tree and Disperse still build the SVG scene. Screenshots and scope timings are not measured yet.

## Remaining kinds (plain label on Tree and Disperse once wired)

- meeting-card
- LaTeX / KaTeX
- agent card (`agent_node.ts`)
- tabular component
- NETWORK view

## Out of this run

Circular layout, neighbor emphasis, MathJax, SVG export, 2D-canvas fallback when WebGL is missing, Lane / Radial / Axial / System (those stay on the SVG path).

## Open issues

- Viewer wiring is the next step: direct scene on Tree and Disperse, clear the SVG scene, hit testing, diagnostics, and delete the SVG scene path for those surfaces in the same change.
- Disperse fast frames require each graph-link shaft to carry `scatterLinkId` and a straight `M…L…` path, and arrowheads to be marker commands. The scene builder still emits world-space triangles. Fix that while wiring or the position frame falls back to a full render.
- The 647-node scope copy from the pause note is not in the repo. Before/after long tasks will use the same method (headless Chromium, software GPU, long-task observer) and will say which map was measured.
- `beta/node_modules` was installed with `npm ci --ignore-scripts` so the unit tests could run. It is gitignored.
