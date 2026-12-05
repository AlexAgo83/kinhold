## req_004_optimize_thistlewake_rendering_and_reveal_its_river - Optimize Thistlewake rendering and reveal its river
> From version: 0.1.0
> Schema version: 1.0
> Status: Done
> Understanding: 90%
> Confidence: 85%
> Complexity: Medium
> Theme: Operator workflow
> Reminder: Update status/understanding/confidence and linked backlog/task references when you edit this doc.
> Indicators reviewed: 2026-12-05 16:34:28

# AI Context
- Summary: Preserve photographed near-field detail while reducing the cost of the scene and making the mapped river apparent in play.
- Keywords: optimize, thistlewake, rendering, reveal, river
- Use when: Reviewing region rendering, the camera route, or the performance acceptance evidence.
- Skip when: Planning cities, NPCs, or gameplay changes outside the region renderer.

# Needs
- Reduce Thistlewake frame cost at native resolution and reveal the river as the player explores with the existing camera.

# Context
- The milestone records about 77 ms for terrain alone on an integrated GPU. The target is a 60 FPS median on a mid-range desktop GPU.

# Acceptance criteria
- AC1: Measure terrain, material, vegetation, shadows, and post-processing on a repeatable camera route.
- AC2: Keep full detail near the player while reducing distant terrain, ground, foliage, and shadow costs.
- AC3: Make the river and banks visible with real camera controls and compare paired captures before and after the change.

# Definition of Ready (DoR)
- [x] Problem statement is explicit and user impact is clear.
- [x] Scope boundaries (in/out) are explicit.
- [x] Acceptance criteria are testable.
- [x] Dependencies and known risks are listed.

# Companion docs
- Product brief(s): `prod_004_build_the_first_living_region_and_the_game_shell`
- Architecture decision(s): (none yet)

# References
- [Region rendering measurements](../../docs/performance/rendering.md)

# Backlog
- `item_018_optimize_thistlewake_rendering_and_reveal_its_river`

# Executions
| When | Runner | Run id | Title | State | PR | Notes |
| --- | --- | --- | --- | --- | --- | --- |
