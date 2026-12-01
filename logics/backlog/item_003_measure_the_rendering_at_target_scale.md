## item_003_measure_the_rendering_at_target_scale - Measure the rendering at target scale
> From version: 1.0.0
> Schema version: 1.0
> Status: Ready
> Understanding: 90%
> Confidence: 85%
> Progress: 0%
> Complexity: High
> Theme: Spike B
> Reminder: Update status/understanding/confidence/progress and linked request/task references when you edit this doc.

# AI Context
- Summary: (unfilled: replace before this doc is used)
- Keywords: measure, rendering, target, scale
- Use when: (unfilled: replace before this doc is used)
- Skip when: (unfilled: replace before this doc is used)

# Problem
- The browser must show a huge streamed world and many animated characters; the frame budget is unknown.
- Character modularity and crowd animation choices depend on measured costs.

# Scope
- In:
  - A 2 km by 2 km procedural terrain from a seed, cut in streamed chunks with levels of detail and a floating origin, using the Sunlit Ruin lighting rules (gradient sky, sky-tinted distance fog, one color grading).
  - 300 animated humanoids sharing one skeleton: skinned meshes near the camera, baked vertex-animation instances farther away, thin instances for vegetation.
  - Characters from a CC0 or MIT humanoid with animations, fetched by a script from its source URL with a pinned checksum into a gitignored folder and listed in THIRD_PARTY.md; if no direct download exists, a procedurally generated skinned humanoid instead.
  - A bench mode in the URL (?bench=1) that runs a scripted camera path and reports median and p95 frame time, draw calls, active meshes and characters; npm run bench:render running it headless, appending to perf/history.jsonl.
  - Quality presets low, default and high.
  - docs/performance.md section with the measurements, the GPU class used in generic terms, and the recommended character level-of-detail split.
- Out:
  - Gameplay, simulation coupling, networking, final art, asset generation.

# Acceptance criteria
- AC1: The bench reports the listed numbers for 300 characters on the streamed terrain, refusing to report on an empty or paused scene.
- AC2: No asset binary is committed; the fetch script verifies checksums.
- AC3: docs/performance.md states go, adjust or no-go for the 300-character target with the measured numbers.

# AC Traceability
- request-AC3 -> This backlog slice. Proof: AC1: The bench reports the listed numbers for 300 characters on the streamed terrain, refusing to report on an empty or paused scene.
- request-AC4 -> This backlog slice. Proof: AC2: No asset binary is committed; the fetch script verifies checksums.

# Decision framing
- Product framing: Not needed
- Architecture framing: Not needed

# Links
- Product brief(s): `prod_002_prove_the_technical_feasibility_of_kinfall`
- Architecture decision(s): (none yet)
- Request: `req_000_prove_the_technical_feasibility_of_kinfall`
- Primary task(s): `task_001_orchestrate_the_kinfall_feasibility_spikes`

# Priority
- Priority: High
- Rationale: Set by scaffold input or defaulted for grooming.

# Executions
| When | Runner | Run id | Title | State | PR | Notes |
| --- | --- | --- | --- | --- | --- | --- |

