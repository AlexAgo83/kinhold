# Generated tiles in the game

Status of step 3 of [world-generation.md](world-generation.md) once the stateless tile generator is plugged into the tile streaming.

**What ships:** generated tiles stream and render beyond the baked edge. The party is **not yet playable there**.

## How it is wired

- The renderer may only import the simulation as types, so the app generates: `src/app/ground-tiles.ts` owns a worker (`ground-tile.worker.ts`) that runs `generateTile` and hands back `{heights, pixels}` in the layout of a baked tile (`world-tile-mix.ts` converts the generated layer weights to the renderer's earth and rock fractions).
- `src/render/region-tile-source.ts` decides, tile by tile, whether a tile is baked (fetched and decoded) or generated (asked of the injected `GeneratedTiles`). Baked tiles and saves are unchanged. The seed is the constant `broadSeed`.
- The generated ring is the tiles within 2 of the baked square that lie inside the plan (64 tiles: 100 within reach minus the 36 baked).
- A point exactly on the far edge of the baked square belongs to the baked tile behind it (`tileCell`): the company is held at that edge, and without this rule it stood on generated ground 85 m below the baked ground.
- If the worker stops, every waiting request fails and the streaming retries as it does for a failed fetch.

## Known defects (listed, not fixed here)

1. **The generated ground did not meet the baked ground. Fixed in the border mission.** At the border of the baked square the baked heights were 153 to 165 m and the generated ones beside it 68 to 78 m on five rows; over nine positions on each side the step reached 114 m (east 96, west 103, north 82, south 114, seed 7). The generator now takes the baked border heights as a boundary condition and gives them up over 768 m (see "Edge of the baked area" in [world-generation.md](world-generation.md)); the step on the same 36 positions is 0.0 m. Still unmeasured on a capture: how the 768 m ramp looks from the ground. The ground colour and the river are fixed in the following border mission (step 3c of world-generation.md): the generated river did continue from the baked exit point (pebbles peak within 6 m of it), what differed was its pebbles weight (255 against about 180) and, on the south side, its heading.
2. **The company cannot walk into the generated area.** The scene holds every saved position and every order point to the baked square with `clamp(..., regionMin, regionMax)` in `src/render/region-scene.ts` (saved spawn, member spawn, move orders, picked points, group formation). A company ordered east stops at x 4096. The simulation itself has no ground beyond the baked data, so lifting the clamp also needs the simulation's ground height to come from the generator.
3. **No dressing outside the baked square.** Flora and surface details are not drawn on generated tiles (step 6, L3 dressing).
4. **Unverified by a real game: a camera restored far from the company never lifts the loading screen.** The loading card waits for `groundDrawn` in `src/render/region-scene.ts`, which resolves when the first patch built by the streaming is actually drawn. The streaming builds patches around the company, the saved camera is restored as it was (`rig.restore`). When the saved camera is far from the company none of the built patches is in view, `data-ready` is never set and the load never finishes. It was seen with a save written by a test (company moved, camera kept 2.8 km away: 14 tiles built, no ready), on the branch and on main. Whether a real game can save such a camera (the free camera can be panned away) is not checked. The fix would be in the render layer: lift the gate on the first built patch, or stream round the camera as well. It deserves its own mission.

## Evidence

Captured with the `generated` scenario of `tools/region-capture.browser.spec.ts` on a worker with an NVIDIA card (renderer name checked: ANGLE D3D12 on the card, never the software one). The save is written by the test: the company is moved east, the saved camera is dropped so the game opens on the leader.

- Company at x 3900, tile ids on screen: the branch lists `4:-1 4:0 4:1 4:2` (generated) beside the baked tiles; main lists only baked tiles.
- Frame time (mean, 120 frames): 18.0 to 19.5 ms on the branch, 20.6 to 21.4 ms on main at the same view; within the noise of the measure, not a gain.
- A theme difference is not claimed: the interface does not change with the capture theme.

## Border of the baked square

Measured by `tools/bench-world-border.mjs` (nine positions on each of the four sides, seed 7, the real baked tiles against the generated tile next to them). Every figure is a `CHECK` line of the tool.

- **Height step.** Before: up to 96 m east, 103 m west, 82 m north, 114 m south. After: 0.0 m on all 36 positions. The baked border carries a river valley (baked -5.1 m on the north side at x 1792) and the generated ground follows it down to the same value.
- **Cost.** 125 ms per tile in Node before and after on the same tiles (27 tiles, one worker host at low load); only tiles within 768 m of the square pay the extra pass.
- **Data.** `src/sim/world/baked-border-data.ts` is 33 KB, generated, and `node tools/bake-border.mjs --check` fails when it differs from the baked tiles.
- **Ground blend, not fixed.** The renderer reads the green (earth) and blue (rock or pebbles) weights of the ground blend. On the 36 positions the generated earth weight is 13 to 14 of 255 where the baked one runs from 7 to 70, so a typical step is 20 to 57 of 255 (a visible but soft change of ground tone); the baked ground blend is not read by the generator. Blending it would need the baked blend border as data too (about 24 KB more) and a pixel pass, and was left out.
- **River across the border, not fixed.** Two of the 36 positions fall on a river. On the north side at x 1792 both sides have a riverbed (baked 179, generated 237 of 255 pebbles), so the river meets there. On the south side at x 256 the baked ground has a riverbed (104 of 255) where the generated ground has none: the baked river leaves the square there and the generated Great River does not continue it. The baked river course is meant to win inside the baked area (broad-plan.md); making the generated river start where the baked one ends is a separate step.
