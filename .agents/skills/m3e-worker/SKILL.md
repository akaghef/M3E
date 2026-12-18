---
name: m3e-worker
description: Scoped worker execution through verified direct dev-beta integration, the area-selected pre-push checks, and applicable runtime delivery. Use when receiving or preparing bounded worker tasks in M3E / Akaghef-System, and when an M3E request asks for recurrence prevention, durable rule changes, worker guardrails, or agent instruction updates.
---

<!-- generated from agent_instructions/skills_canonical/m3e-worker/SKILL.md; do not edit mirror directly -->

# M3E Worker Skill

## Delivery

Read `docs/06_Operations/Worktree_Separation_Rules.md`. The task owner verifies, commits, integrates directly into dev-beta, pushes, and verifies applicable normal Beta behavior. PRs and a separate Director merge are optional. Pushes to dev-beta pass `.githooks/pre-push` (`scripts/ops/preflight.sh --commit <sha>`; enable once with `scripts/ops/install-git-hooks.sh`; never `--no-verify`), which runs only the checks of the changed areas (`scripts/ops/ci-areas.json`); dev-beta pushes trigger no GitHub Actions, so a passed pre-push completes delivery. Never copy unmerged build outputs into normal Beta. Draft-only or review-only requests stay within their scope.

## Worker rule

Do only the assigned task inside the assigned path/scope.

For recurrence-prevention requests, treat the task as a durable rule-system change. Do not satisfy it with a chat-only promise.

## Forbidden without explicit handoff

- redefine scope/facet/layout policy
- create cross-facet alias or relation edge
- restructure outside assigned path
- decide M3E storage shape
- mutate M3E maps by direct API / SQLite / runtime file write
- create test maps, fixture maps, or temporary maps in the active beta personal workspace for verification
- edit `Current_Status.md` unless Manager
- invent path notation

## Escalate when

- target path is ambiguous
- scopen/unscopen is needed
- task crosses scope/facet
- alias vs move vs relation edge is unclear
- layout/display intent is unclear
- MF / WMF / Mermaid / Markdown writeback semantics are unclear

## Persistent rule changes

When the user asks to prevent recurrence after an agent failure:

1. Read `docs/protocols/persistent-rule-change-protocol.md` when available.
2. Update a durable target such as `AGENTS.md`, `docs/protocols/`, `docs/protocols/contracts/`, `agent_instructions/skills_canonical/`, checked-in hooks, or guard scripts.
3. Use `skill-creator` if any skill or skill trigger is created or updated.
4. Update skill frontmatter `description` for trigger changes.
5. Run `scripts/ops/check-persistent-rule-gate.sh` when available.
6. Report uncommitted state explicitly if the durable change has not been committed.

## Report

1. Assigned scope/path
2. Files/nodes changed
3. Verification performed
4. Ambiguities/blocked decisions
5. Next smallest task

## Agent node icon imports

For Agent node icon assets, frame definitions, or playback changes, read `docs/protocols/agent-node-icon-import.md` and run `npm --prefix beta run check:agent-icons`. Dimensions alone are not verified frame geometry.

## Beta / Final channel policy

Follow `docs/06_Operations/Channel_Release_Policy.md` for launch, update, release, data, rollback, and per-device evidence. Beta delivery does not authorize Final promotion. Final updates select an already published tag; never copy current Beta into the daily Final runtime.
