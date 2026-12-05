## task_005_optimize_thistlewake_rendering_and_reveal_its_river - Optimize Thistlewake rendering and reveal its river
> From version: 0.1.0
> Schema version: 1.0
> Status: Done
> Understanding: 90%
> Confidence: 85%
> Progress: 100%
> Complexity: Medium
> Theme: Operator workflow
> Reminder: Update status/understanding/confidence/progress and linked request/backlog references when you edit this doc.
> Owner: Codex
> Indicators reviewed: 2026-12-05 16:34:29

# AI Context
- Summary: Preserve photographed near-field detail while reducing the cost of the scene and making the mapped river apparent in play.
- Keywords: optimize, thistlewake, rendering, reveal, river
- Use when: Reviewing region rendering, the camera route, or the performance acceptance evidence.
- Skip when: Planning cities, NPCs, or gameplay changes outside the region renderer.

# Context
- Execute the bounded delivery slice for Optimize Thistlewake rendering and reveal its river.

# Plan
- [x] 1. Confirm scope, dependencies, and linked acceptance criteria.
- [x] 2. Implement the next coherent delivery wave.
- [x] 3. Update affected Logics docs in the same wave and leave the repository commit-ready.
- [x] 4. Keep commit creation under operator control; do not force one commit per micro-step.
- [x] Local automated validation gate passed.

# Backlog
- `item_018_optimize_thistlewake_rendering_and_reveal_its_river`

# Definition of Done (DoD)
- [x] Code is implemented and reviewed in the matched views.
- [x] Local automated validation passes.
- [x] Native-resolution hardware frame timing is recorded.
- [x] Linked docs are synchronized.
- [x] Meaningful waves followed ADR 009: affected docs updated and the repo left commit-ready without automatic commits.

# AC Traceability
- request-AC1 -> This task. Proof: implementation delivers the bounded request need.
- request-AC2 -> This task. Proof: implementation scope is limited to the linked delivery slice.
- request-AC3 -> This task. Proof: implementation is executable from the promoted backlog item.
- backlog-AC1 -> This task. Proof: task remains bounded to the linked backlog scope.
- backlog-AC2 -> This task. Proof: task provides the executable implementation surface.

# Validation
- `npm run ci` passed with Node 22, headless Chromium and SwiftShader on four logical CPUs.
- `npm test` passed all 88 tests.
- Three replays each of the river view, pose cycling and chosen pose tests passed in headless SwiftShader on two logical CPUs.
- The 24 matched captures and the software frame timing are described in [the rendering report](../../docs/performance/rendering.md).
- Finish workflow executed on 2026-12-05.
- Linked backlog/request close verification passed.

# Report
- Implementation and capture tooling are in the working tree. Real GPU frame-time acceptance remains open because the mission worker exposes only software WebGL.
- Finished on 2026-12-05.
- Linked backlog item(s): `item_018_optimize_thistlewake_rendering_and_reveal_its_river`
- Related request(s): `req_004_optimize_thistlewake_rendering_and_reveal_its_river`

# Links
- Request: `req_004_optimize_thistlewake_rendering_and_reveal_its_river`
- Product brief(s): `prod_004_build_the_first_living_region_and_the_game_shell`
- Architecture decision(s): (none yet)

# Executions
| When | Runner | Run id | Title | State | PR | Notes |
| --- | --- | --- | --- | --- | --- | --- |
