## item_015_stream_an_edgeless_world_around_thistlewake - Stream an edgeless world around Thistlewake
> From version: 0.1.0
> Schema version: 1.0
> Status: Done
> Understanding: 90%
> Confidence: 85%
> Progress: 100%
> Complexity: High
> Theme: World
> Reminder: Update status/understanding/confidence/progress and linked request/task references when you edit this doc.
> Owner: Codex
> Indicators reviewed: 2026-12-04 21:07:43

# AI Context
- Summary: Turn the 2 by 2 km Thistlewake square into a place inside a larger world: a coarse world map gives the horizon to the world edge, and detailed 1 km tiles load and unload around the player.
- Keywords: stream, edgeless, world, around, thistlewake
- Use when: Changing terrain generation, region loading, tile streaming or the world horizon.
- Skip when: Lighting, saves, NPCs or the city.

# Problem
- Thistlewake is four 1 km tiles in a void: the camera sees where the world stops, which breaks the Kenshi-like premise (`prod_004`, Terrain and vegetation: one continuous world at two scales, never a patchwork).
- `tools/terrain/erosion.py` already makes blended 1 km tiles from a base field with a 64-cell apron; `src/render/region-scene.ts` loads a fixed list of four tiles.

# Scope
- In:
  - World map: extend `tools/terrain/erosion.py` with a world mode that writes a 32 by 32 km height field at 32 m per point (1025 by 1025, uint16) plus a coarse colour map, eroded at that scale, with Thistlewake's 2 by 2 km placed at its centre; rivers come from this map.
  - Detailed tiles: regenerate tiles of 1 km (513 by 513, 2 m) from the world map for a 6 by 6 km area centred on Thistlewake (36 tiles, Thistlewake's four included and regenerated so they match), with the existing apron blending; the existing river carries on across tiles.
  - Streaming in `src/render/region-scene.ts` (or a new `region-tiles.ts`): build tiles within 1.5 km of the player, dispose those beyond 2.5 km, never more than one tile built per frame; flora follows its tile.
  - Horizon: one low-resolution mesh of the whole world map, drawn under and beyond the detailed tiles, so no camera position inside the 6 by 6 km area shows an edge or void.
  - Region metadata (`region.json`) lists tiles by grid position, the world map file and the player start.
  - The player cannot walk past the 6 by 6 km area for now (stop at its border).
- Out:
  - Tile generation in the browser at runtime, floating origin, other biomes, roads and cities, level of detail beyond the two scales.

# Acceptance criteria
- AC1: Walking from the start in any direction for 2 km loads new tiles with no visible seam: height and ground colour match along every shared border (unit test on the generated data: max height step across a border under 0.05 m).
- AC2: From any camera position inside the area (strategic and free camera), the horizon shows land up to the world edge, never a void or a cut edge (browser test capturing the four cardinal views).
- AC3: Memory stays bounded: at most 16 detailed tiles alive at once (test reads a counter the scene exposes in a data attribute).
- AC4: Frame time in the start view is within 15% of the current four-tile region on the same machine (measured with the existing bench switches, numbers recorded in `docs/performance/rendering.md`).
- AC5: All new assets are listed in `THIRD_PARTY.md` and the generator is documented (command, seed, outputs) in the region's README or `docs/`.

# AC Traceability
- request-AC1 -> This backlog slice. Proof: the acceptance criteria above.
- request-AC2 -> This backlog slice. Proof: the acceptance criteria above.
- request-AC3 -> This backlog slice. Proof: the acceptance criteria above.
- request-AC4 -> This backlog slice. Proof: the acceptance criteria above.

# Decision framing
- Product framing: `prod_004_build_the_first_living_region_and_the_game_shell`
- Architecture framing: Not needed
- World size 32 by 32 km and detailed area 6 by 6 km are this slice's choices; change them only with the operator.
- Tiles are generated offline and committed; total new asset weight should stay under 40 MB (store the colour maps as WebP or PNG, heights as uint16).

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
- Priority: High
- Rationale: First in the operator's order after characters; the region must stop being a square.

# Notes
- Written 2026-12-04 from the operator's next steps; ready for a Jarvis modifier mission.

# Outcome
- Generated a 32,768 m world and a centred 6,144 m playable area from seed 7. The 36 detail tiles, horizon maps and metadata total 27,431,434 bytes. Existing saves retain their coordinates.
- Detail tiles stream one per rendered frame, with 1,500 m admission, 2,500 m eviction and a 16-tile cap. Vegetation instances belong to their tiles, and move orders stop at the playable perimeter.
- The generated data check found 60 identical RGB borders and a maximum shared height step of 0.000 m. Playwright covers a real move across a streaming threshold and records both camera modes in the four cardinal directions at the region perimeter.
- The SwiftShader start-view median was 45.8 ms against the four-tile baseline of 396.6 ms at 1280 × 720. See `docs/performance/rendering.md` for the setup and `docs/thistlewake-terrain.md` for generation and asset formats.
- Local `npm run ci` passed, including the complete browser smoke suite. All eight cardinal camera captures were recorded.
- Follow-up checks are the published GitHub CI gate, the full 2 km walks from the start in all four directions, and a repeat of the comparison on target graphics hardware.

# Executions
| When | Runner | Run id | Title | State | PR | Notes |
| --- | --- | --- | --- | --- | --- | --- |
