# Brief: Circular placement, neighbour emphasis and selection navigation in Disperse

Written 2026-12-24 by the Claude session that supervises this work. Base: branch `disperse-circular-nav` at fd8c148 (the direct paint work, merged in dev-beta e0e8c8e, plus doc commits). Paths are from the repository root.

## Goal

Build three features on the direct paint path in the Disperse Surface View, and verify them:

1. **Circular** — a Disperse placement-rule option next to Force (the current behaviour). Spec: `docs/03_Spec/map_layout_modes.md`, the paragraph that starts with "**Circular**". It is not a subtype. Visible nodes are placed evenly on one circle. Nodes in the same group derived from relation edges stay next to each other on the circle. The persisted Topology and the saved coordinates do not change.
2. **Neighbour emphasis** — on/off. When it is on, the edges incident to the selected node and the nodes at their other ends are emphasised. Everything else stays as it is. It is a Surface View option saved per map. The common side of the drawing draws the emphasis; node types do not take part (`docs/03_Spec/Database_Spec.md` §10.6, `docs/03_Spec/Render_Pipeline.md`).
3. **Selection navigation** — `docs/03_Spec/Selection_Navigation.md`, all of it. Arrow keys move in four directions. With R held, trackpad, wheel and mouse moves use the exact direction of the accumulated movement vector. Candidates are scored by a + k·b. With neighbour emphasis on, moves follow edges only. A preview highlights the target before the step completes. Tree and flow views keep their current behaviour.

Read first: `docs/06_Operations/Decision_Pool.md` entries 2026-12-24-004, 2026-12-23-003, 2026-12-19-001 and 2026-12-18-001; `docs/03_Spec/Render_Pipeline.md`; `.kiro/specs/node-draw-seam/render-direct-paint-handoff.md`. A plan that contradicts a recorded decision must stop and report the conflict.

## Constraints

- Use the existing extension points. The placement rule and the emphasis switch are options of the Disperse Surface View: put them where the existing Disperse options (`subtype`, `space`, `edge`) are normalised and saved (`beta/src/shared/layout_port.ts`, `beta/src/shared/disperse_layout.ts`), and expose them in the same UI place as the other Surface View options. Do not add surface-specific `if` branches scattered through `viewer.ts` when an option or registry already carries the choice.
- Draw only through the direct paint pipeline: layout, then draw input, then `PaintCommand[]`, then the paint scene. Do not add SVG drawing. Do not touch node-type painters for emphasis.
- Keep tuning values (the navigation weight k = 2, the 60° and 45° cones, the 48 px step) in `beta/src/browser/viewer.tuning.ts` or the existing tuning module.
- Do not change existing tests' expectations to make them pass. If an existing test conflicts with the spec, report it.
- Work only inside this worktree. Commit on branch `disperse-circular-nav` in small, described commits. Do not push, and do not merge into other branches.
- Do not start viewers on ports 4173, 4175 or 38482, and do not write to any live map or data directory. Tests use their own fixtures and ports (set `M3E_PORT`, for example 14190 or above).
- Playwright tests that check the WebGL path must launch Chromium with `--use-angle=swiftshader` and `--enable-unsafe-swiftshader`, and must assert that WebGL is active (`window.m3eRenderDiagnostics()`), as `beta/tests/visual/formula_repaint.spec.js` does. Without those flags the canvas fallback runs instead. Use the helpers in `beta/tests/paint_scene.js` (`window.m3ePaintRead()`, `clickNode`, `clickLink`) to read what was painted.

## Acceptance (owned by the supervisor; you may propose changes, not apply them)

- A1. In Disperse with Circular, the visible nodes' painted centres lie on one circle, are evenly spaced, and each relation-edge group is contiguous. Switching back to Force restores the Force layout. The map's Content, Topology and saved coordinates are unchanged, checked by reading back the saved document.
- A2. With neighbour emphasis on, selecting a node changes the painted style of exactly its incident edges and their other-end nodes. With it off, the painting matches the painting without the feature. The setting survives a reload of the map.
- A3. In Disperse (Force and Circular), with R held, a trackpad move aimed at a node up and to the right selects that node, not the node straight to the right. Arrow keys move in four directions under the 45° cone. With no candidate in the direction, the selection does not change.
- A4. With neighbour emphasis on, navigation never selects a node that is not joined to the current one by a visible edge.
- A5. While R is held, the preview highlight appears before the 48 px step and disappears when R is released.
- A6. In Tree, arrow keys and R-held moves behave exactly as before (the existing shortcut tests pass unchanged).
- A7. No new failures in the unit, visual and e2e suites compared with fd8c148. The pre-push preflight checks (`typecheck`, `lint:deps`, `lint:copy`, build, the docs index) pass.

## Report

End with a short report: the commits, what each acceptance item rests on (test name or observation), what is not done or not verified and why, and any spec conflict you found. Record the same in `.kiro/specs/disperse-circular-nav/handoff.md` and commit it.

Failure conditions: features built outside the Disperse option path; any SVG drawing; edits to existing test expectations; pushes; writes outside this worktree.
