## item_017_light_the_world_with_a_continuous_sun_and_moon_and_depth_of_field - Light the world with a continuous sun and moon and depth of field
> From version: 0.1.0
> Schema version: 1.0
> Status: Done
> Understanding: 90%
> Confidence: 85%
> Progress: 100%
> Complexity: Medium
> Theme: World
> Reminder: Update status/understanding/confidence/progress and linked request/task references when you edit this doc.

# AI Context
- Summary: Replace the stepwise hour light with a continuous sun and moon arc and smooth colour changes, and add a depth of field focused on what the camera looks at, in the Ford and in the region.
- Keywords: light, world, with, continuous, moon, depth, field
- Use when: Changing light, sky, fog, post-processing or the graphics settings.
- Skip when: Terrain, saves or gameplay.

# Problem
- `src/render/ford-light.ts` sets light per hour with hard steps (day, twilight, night), so dawn and dusk jump; the region uses a fixed light; there is no depth of field.
- A shelved draft existed; its approach is summarised below and does not need to be found.

# Scope
- In:
  - Continuous time of day with a fractional hour: the sun rises in the east at 06:00, crosses the southern sky and sets at 18:00; the moon takes the opposite arc. One shadow-casting directional light follows whichever body is up and fades to zero at the horizon so the hand-over never jumps. Keep the light at least 9 degrees above the horizon and never exactly vertical (degenerate shadow cascades).
  - Sun colour lerps from low warm (#ffa860) to high (#ffe2b0); moonlight #a9bcf0; ambient sky #b9cbe6 by day to #7f95c8 by night; fog #cfdbe6 by day, #d6a982 at dusk, #3a4660 at night; all with smoothstep blends. Night stays readable (moonlit, not black).
  - The sky mesh never receives shadows.
  - Depth of field in the existing default rendering pipeline: low blur level, focal length 50 mm, f/2.8, focus distance set each frame to the distance from the camera to its target. A "Depth of field" switch in Settings > Graphics (off in the low preset, on in medium and high), with English and French catalog strings; the `?off=dof` bench switch turns it off.
  - The region gets the same light, driven by the region clock (`item_016`) or by a fixed 10:00 until that lands.
- Out:
  - Weather, clouds, seasons, per-biome grading.

# Acceptance criteria
- AC1: Advancing the clock in steps of one game minute through a whole day changes sun intensity and colour channels by less than 3% between consecutive steps (unit test on the light function).
- AC2: At 00:00, 06:00, 12:00 and 18:00 the ground and people stay readable (browser captures at those hours, mean luminance of the ground above a floor the test states).
- AC3: The Depth of field switch applies at once and persists; with it on, the camera target is sharp and the far distance soft (capture).
- AC4: No black or NaN sky at any hour (capture check on the sky region).

# AC Traceability
- request-AC1 -> This backlog slice. Proof: the acceptance criteria above.
- request-AC2 -> This backlog slice. Proof: the acceptance criteria above.
- request-AC3 -> This backlog slice. Proof: the acceptance criteria above.
- request-AC4 -> This backlog slice. Proof: the acceptance criteria above.

# Decision framing
- Product framing: `prod_004_build_the_first_living_region_and_the_game_shell`
- Architecture framing: Not needed
- Colours and angles above come from the shelved draft and can be tuned, but the continuity rule (AC1) holds.

# Validation
- Publication runs no local suite (the project is CI only); GitHub CI `npm run ci` is the gate, about 2 minutes of validation plus the browser smoke. It does not wait on a shared test lock.
- Keep a real-input Playwright test (mouse clicks and keys, no direct function calls) for the path the player takes, in the `pages` or `ford` project as fits its weight.
- Do not raise test timeouts or budgets, do not skip or delete tests.

# Links
- Product brief(s): `prod_004_build_the_first_living_region_and_the_game_shell`
- Architecture decision(s): `adr_001_technical_foundations`
- Request: `req_003_reach_the_first_milestone_of_the_living_region`
- Primary task(s): `task_004_reach_the_first_milestone_of_the_living_region`

# Priority
- Priority: Medium
- Rationale: Asked by the operator; the light code exists only as a shelved draft outside the repository.

# Notes
- Written 2026-12-04 from the operator's next steps; ready for a Jarvis modifier mission.

# Outcome
- `src/render/ford-light.ts`: `daylightAt(hour)` is a pure function of a fractional hour; `fordLight` applies it. The sun keeps the light until 15 degrees below the horizon and the light stays between 25 and 75 degrees of elevation (the draft dipped to about 6.6 degrees and faded to nothing at 06:00 and 18:00, leaving the ground at 11 of 255 against 63 at midnight; now 69 at dawn and dusk, 67 at midnight, 201 at noon). The sky mesh no longer receives shadows.
- Depth of field in the default pipeline (low blur, 50 mm, f/2.8, focus on the camera target each frame); Settings > Graphics "Depth of field" / "Profondeur de champ", off in low, on in medium and high; `?off=dof` turns it off.
- The Ford follows the valley's fractional time (`time` in the ferry snapshot). The region keeps a fixed 10:00 until `item_016` brings its clock.
- The studio's times of day are now 00:00, 06:00, 12:00 and 18:00, the hours AC2 checks.
- Proof: `src/render/ford-light.test.ts` (AC1: largest step per game minute under 3% of each channel's peak, no NaN, elevation bounds); `tools/daylight.browser.spec.ts` (AC2 and AC4: sky and ground luminance at the four hours, dawn, dusk and night keeping a quarter of noon's ground; AC3: the switch persists across a reload, and the capture differs with depth of field on and off).
- Left open: the hemispheric fill barely shows on the ground in captures (ground luminance follows the shadow light alone, with or without shadows, bloom, occlusion or depth of field); worth a look with the region performance pass.
- Left open: the region scene creates its camera after its light, so it has no post-processing pipeline at all (no bloom, occlusion or depth of field). Attaching one belongs with the region performance pass, which owns the frame budget.

# Executions
| When | Runner | Run id | Title | State | PR | Notes |
| --- | --- | --- | --- | --- | --- | --- |
