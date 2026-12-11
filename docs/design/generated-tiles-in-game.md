# Generated tiles in the game

Status of step 3 of [world-generation.md](world-generation.md) once the stateless tile generator is plugged into the tile streaming.

**What ships:** generated tiles stream and render beyond the baked edge. The party walks onto generated ground, up to the edge of the generated ring (2 tiles beyond the baked square).

## How it is wired

- The renderer may only import the simulation as types, so the app generates: `src/app/ground-tiles.ts` owns a worker (`ground-tile.worker.ts`) that runs `generateTile` and hands back `{heights, pixels}` in the layout of a baked tile (`world-tile-mix.ts` converts the generated layer weights to the renderer's earth and rock fractions).
- `src/render/region-tile-source.ts` decides, tile by tile, whether a tile is baked (fetched and decoded) or generated (asked of the injected `GeneratedTiles`). Baked tiles are unchanged. The seed is the world seed of the session (see below), no longer a constant.
- The generated ring is the tiles within 2 of the baked square that lie inside the plan (64 tiles: 100 within reach minus the 36 baked).
- A point exactly on the far edge of the baked square belongs to the baked tile behind it (`tileCell`): the company is held at that edge, and without this rule it stood on generated ground 85 m below the baked ground.
- If the worker stops, every waiting request fails and the streaming retries as it does for a failed fetch.

## Known defects (listed, not fixed here)

1. **The generated ground, its colour and its river did not meet the baked ones. Fixed in the border missions.** At the border of the baked square the baked heights were 153 to 165 m and the generated ones beside it 68 to 78 m on five rows; over nine positions on each side the step reached 114 m (east 96, west 103, north 82, south 114, seed 7). The generator now takes the baked border heights as a boundary condition and gives them up over 768 m (see "Edge of the baked area" in [world-generation.md](world-generation.md)); the step on the same 36 positions is 0.0 m. Still unmeasured on a capture: how the 768 m ramp looks from the ground. The ground colour and the river are fixed in the following border mission (step 3c of world-generation.md): the generated river did continue from the baked exit point (pebbles peak within 6 m of it), what differed was its pebbles weight (255 against about 180) and, on the south side, its heading.
2. **The company could not walk into the generated area. Fixed in the walk mission** (see "Where the baked square bounded the party" below). It stops at the edge of the generated ring, 2 tiles (2,048 m) beyond the baked square; widening the streaming moves that edge.
3. **No dressing outside the baked square.** Flora and surface details are not drawn on generated tiles (step 6, L3 dressing).
4. **A camera restored far from the company never lifted the loading screen. Fixed in the walk mission.** The loading card waits for `groundDrawn` in `src/render/region-scene.ts`, which resolved only when a built patch was drawn; a save whose camera is far from the company (a free camera left behind) never had one in view. The gate now also lifts after a frame once patches exist when none of them is in the camera frustum. Reproduced and fixed with the `far-camera` scenario: on the sources of main the loading card was still up at the 120 s limit, on the branch the game loaded in 6.6 to 7.7 s (same save, same worker).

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

## Where the baked square bounded the party

Eleven places used the baked square (`regionMin`, `regionMax`) or its far edge to bound a position, a spawn, a camera or a tile lookup. The simulation has none: it asks the renderer whether a point is `walkable` (a built ground patch), so it follows the streaming.

Changed, now bounded by the square the baked and generated tiles cover together (`detailExtent`, x and y from -4096 to 6144):

| Where | What it bounds |
|---|---|
| `region-scene.ts` saved spawn | the start position taken from a save |
| `region-scene.ts` member spawn | each member's position at load |
| `region-scene.ts` camera rig | how far the free camera can pan |
| `region-scene.ts` `walkToGround` | order points of a fight |
| `region-scene.ts` `walkTo` (picked point) | the point a right click picks |
| `region-scene.ts` `walkTo` (formation ring) | the places of a group around the picked point |
| `region-tiles.ts` `tileAt` | the far edge of the last tile: a point on the baked edge now belongs to the generated tile beside it (heights agree since the border mission) |

Left on purpose:

| Where | Why |
|---|---|
| `region-scene.ts` arrival `inside` | a new game arrives 30 m inside the baked square, in Thistlewake |
| `region-river.ts` `startGround.inside` | wild loot is laid out round the arrival, inside the baked square |
| `region-tiles.ts` flora `side` and `origin` | plants grow inside the baked square only: no dressing outside it, defect 3 |
| `region-horizon.ts` default extent | only used when no detail extent is passed; the scene passes the full one |

## Walking east, played with real input

The `walk-east` scenario of `tools/region-capture.browser.spec.ts` (`tools/capture-generated-tile.ts`), on a worker with an NVIDIA card (renderer name checked: ANGLE D3D12 on the card). The save is written by the test (company at x 3900, saved camera dropped); then the game is played as a person would: the map view (M), a right click on the ground east, the camera set to follow, the game clock stepped. Three legs of about 200 m take the company from x 3900 to x 4400, across the border at x 4096.

- Position at the shots: x 4089 (baked side), 4201 (generated ground), 4400 (300 m beyond the border). Tile ids on screen at 4400: `2:-1 3:-1 2:0 3:0 2:1 3:1 2:2 3:2` (baked) and `4:-1 4:0 4:1 4:2 5:-1 5:0 5:1 5:2` (generated).
- Feet: standing, the worst sole to ground distance is 0.000 m at the end of each leg on generated ground (0.013 m before the first leg, on baked ground); while walking it reads 0.12 to 0.25 m (the clip in motion; no baseline was taken on baked ground for the same legs).
- Frame time (mean over 120 frames at x 4400): 16.5 ms (the worker load was about 22 at the start of the run, other sessions).
- Light and dark captures differ byte for byte only by the drifting dust motes: the interface does not change with the capture theme, so no theme difference is claimed.
- What the captures show: the company standing on meadow, the camera following it, selected. On baked ground just before the border the grass is dense and dark; at x 4400 only sparse light tufts grow (no dressing on generated tiles).
