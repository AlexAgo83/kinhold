## item_018_optimize_thistlewake_rendering_and_reveal_its_river - Optimize Thistlewake rendering and reveal its river
> From version: 0.1.0
> Schema version: 1.0
> Status: Done
> Understanding: 90%
> Confidence: 85%
> Progress: 100%
> Complexity: Medium
> Theme: Operator workflow
> Reminder: Update status/understanding/confidence/progress and linked request/task references when you edit this doc.
> Indicators reviewed: 2026-12-05 16:34:28

# AI Context
- Summary: Preserve photographed near-field detail while reducing the cost of the scene and making the mapped river apparent in play.
- Keywords: optimize, thistlewake, rendering, reveal, river
- Use when: Reviewing region rendering, the camera route, or the performance acceptance evidence.
- Skip when: Planning cities, NPCs, or gameplay changes outside the region renderer.

# Problem
- Thistlewake renders dense ground and individual vegetation at long distances, and its narrow water surface can disappear against the carved bed.

# Scope
- Profile and optimize the region renderer, restore a clear river surface, and document matched captures and frame timing.
- Preserve the Sunlit Ruin treatment and existing player controls.

# Acceptance criteria
- AC1: The renderer keeps near terrain and textured foliage, uses distance-based terrain and tree levels, and shows distinct water and banks in play.
- AC2: Playwright drives real mouse and keyboard input, and the same camera path yields comparable frame, CPU submission, and GPU timer samples before and after.

# AC Traceability
- request-AC1 -> This backlog slice. Proof: the rendering performance report and repeatable browser benchmark.
- request-AC2 -> This backlog slice. Proof: region terrain, foliage and shadow changes.
- request-AC3 -> This backlog slice. Proof: Playwright region view and matched captures.

# Decision framing
- Product framing: Not needed
- Architecture framing: Not needed

# Links
- Product brief(s): `prod_004_build_the_first_living_region_and_the_game_shell`
- Architecture decision(s): (none yet)
- Request: `req_004_optimize_thistlewake_rendering_and_reveal_its_river`
- Primary task(s): `task_005_optimize_thistlewake_rendering_and_reveal_its_river`

# Priority
- Priority: High
- Rationale: Native-resolution performance and a visible river are first-milestone acceptance criteria.

# Notes
- Delivered distance-based terrain patches with stitched edges, texture-only distant ground, chunked GPU vegetation batches, photographic tree impostors, and zoom-sized shadow cascades.
- The river draws a moving surface along the erosion channel and uses the relief and erosion-painted banks to define the shoreline.
- The 1080p SwiftShader route cut median frame time by 12% and p95 by 15%. The full local CI command passed. The 60 FPS hardware criterion remains open. See [the rendering report](../../docs/performance/rendering.md).
- Task `task_005_optimize_thistlewake_rendering_and_reveal_its_river` was finished via `logics-manager flow finish task` on 2026-12-05.

# Executions
| When | Runner | Run id | Title | State | PR | Notes |
| --- | --- | --- | --- | --- | --- | --- |


# Tasks
- `task_005_optimize_thistlewake_rendering_and_reveal_its_river`
