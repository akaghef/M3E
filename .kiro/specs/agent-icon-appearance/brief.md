# Brief: agent appearance for `m3e:nodeType:agent-icon`

Written 2026-12-25 by the supervising Claude session. Base: branch `agent-icon-appearance` at 8f63ae0, stacked on `disperse-circular-nav` (Circular, neighbour emphasis, selection navigation; still under review). Paths are from the repository root.

## Goal

Implement and verify the agent appearance specified in `docs/03_Spec/Database_Spec.md` §10.11, all of it: the new fields (`state`, `activity`, `contextRemaining`, `provider`, `model`, `role`, `task`, `lastActive`), the lineage ring derived from `m3e:spawned` relation edges, the marks drawn inside the node, and the common-side parts (legend, draw order, hover and Inspector details).

Read first: Database_Spec §10 (10.2–10.6, 10.11), `docs/06_Operations/Decision_Pool.md` entries 2026-12-25-003, 2026-12-19-001 and 2026-12-24-004, `docs/03_Spec/Render_Pipeline.md`, and the existing `beta/src/rendering/agent_icon.ts`. A plan that contradicts a recorded decision must stop and report the conflict.

## Constraints

- The node type draws only inside its rectangle, through `PaintCommand`s (10.6). No SVG, no DOM in the painter, no viewer branches per node type. Register through the existing painter registry.
- Lineage is not stored on the node. The common side derives it from visible `m3e:spawned` relation edges and passes it as a derived value (see how Σ values reach painters through `NodePaintInput.derived`).
- Field definitions go where extension definitions are checked (`beta/src/shared/record_model/`), so out-of-range values are rejected at commit (10.4, invariant 10). Unknown or absent values draw as if absent.
- Do not use vendor logo images for providers; draw initials on coloured circles.
- No animation in this version.
- Legend: common side, shown only when the displayed scope has agent-icon nodes, collapsible, closed by default. Hover/Inspector details never show IDs.
- Keep the existing agent-icon look unchanged when none of the new fields are present.
- Do not change existing tests' expectations. Work only in this worktree; commit on `agent-icon-appearance`; no push, no merge. Do not start viewers on 4173, 4175, 4176 or 38482; tests use their own ports and fixtures.
- WebGL tests need `--use-angle=swiftshader` and `--enable-unsafe-swiftshader` and must assert WebGL is active; read painted output via `window.__m3eWebGLProjection.getSnapshot().paintScene.commands` or `window.m3ePaintRead()`.

## Acceptance (owned by the supervisor)

- B1. Each field value produces the mark §10.11 describes (ring colours per lineage, faded `gone`/`retired`, `!`/`?` for `ask`/`question`, working/waiting marks, arc length proportional to `contextRemaining` with 0 → none and 100 → 270°, warning colour below 20, provider initial circle).
- B2. Adding or removing an `m3e:spawned` edge changes the ring colours of both ends without any attribute change; edges hidden by the view do not count.
- B3. An agent-icon without the new fields paints exactly as on 8f63ae0.
- B4. Out-of-range values (`contextRemaining` 101, unknown `state`) are rejected on save and paint as absent.
- B5. With agent-icon nodes on screen, the legend exists, starts closed and opens; on a scope without them it does not appear.
- B6. `ask`/`question` nodes paint above overlapping nodes; `running` above non-running.
- B7. Hover and Inspector show the fields in readable form, no IDs.
- B8. No new failures in unit, visual and e2e against 8f63ae0; typecheck, lint:deps, lint:copy, build and docs index pass.

## Report

End with a short report: commits, the evidence for each acceptance item, what is not done or not verified, and any spec conflict. Record the same in `.kiro/specs/agent-icon-appearance/handoff.md` and commit it.

Failure conditions: viewer branches per node type; lineage stored as an attribute; vendor logos; edits to existing test expectations; pushes; writes outside this worktree.
