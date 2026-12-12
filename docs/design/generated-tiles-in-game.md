# Generated tiles in the game

Status of step 3 of [world-generation.md](world-generation.md) once the stateless tile generator is plugged into the tile streaming.

Since M-2067 there is no baked tile left: the start square is generated too, and the sections below that speak of the baked square record how it was ([world-generation.md](world-generation.md), "The baked square deleted").

**What ships:** generated tiles stream and render beyond the baked edge. The party walks onto generated ground anywhere in the plan: every tile of the plan is generated on demand and streamed in a window round the party.

## How it is wired

- The renderer may only import the simulation as types, so the app generates: `src/app/ground-tiles.ts` owns a worker (`ground-tile.worker.ts`) that runs `generateTile` and hands back `{heights, pixels}` in the layout of a baked tile (`world-tile-mix.ts` converts the generated layer weights to the renderer's earth and rock fractions).
- `src/render/region-tile-source.ts` decides, tile by tile, whether a tile is baked (fetched and decoded) or generated (asked of the injected `GeneratedTiles`). Baked tiles are unchanged. The seed is the world seed of the session (see below), no longer a constant.
- The generated tiles are every tile of the plan outside the baked square (`generatedRing` with no reach: 32 by 32 tiles minus the 36 baked, 988 tiles). It is a list of what may be built; the streaming builds the nearest ones only (see "Streaming over the whole plan" below). A `reach` in tiles still limits the list, for tests.
- A point exactly on the far edge of the baked square belongs to the baked tile behind it (`tileCell`): the company is held at that edge, and without this rule it stood on generated ground 85 m below the baked ground.
- If the worker stops, every waiting request fails and the streaming retries as it does for a failed fetch.

## Known defects (listed, not fixed here)

1. **The generated ground, its colour and its river did not meet the baked ones. Fixed in the border missions.** At the border of the baked square the baked heights were 153 to 165 m and the generated ones beside it 68 to 78 m on five rows; over nine positions on each side the step reached 114 m (east 96, west 103, north 82, south 114, seed 7). The generator now takes the baked border heights as a boundary condition and gives them up over 768 m (see "Edge of the baked area" in [world-generation.md](world-generation.md)); the step on the same 36 positions is 0.0 m. Still unmeasured on a capture: how the 768 m ramp looks from the ground. The ground colour and the river are fixed in the following border mission (step 3c of world-generation.md): the generated river did continue from the baked exit point (pebbles peak within 6 m of it), what differed was its pebbles weight (255 against about 180) and, on the south side, its heading.
2. **The company could not walk into the generated area. Fixed in the walk mission and the streaming mission** (see "Where the baked square bounded the party" below). It first stopped at the edge of a ring of 2 tiles (2,048 m) beyond the baked square; the tiles are now streamed over the whole plan and the party walks as far as the plan goes.
3. **No dressing outside the baked square. Fixed in the dressing mission** (see "Dressing of generated ground" below). Plants, rocks, stumps and trees are scattered on generated ground by the same rules as in the baked square, thicker or thinner by biome. What is still missing: the pebbles and ground tint details.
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

Changed, now bounded by the square the baked and generated tiles cover together (`detailExtent`, now x and y from -16384 to 22528, the plan; it was -4096 to 6144 for the 2 tile ring):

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
| `region-tiles.ts` flora `side` and `origin` | plants grow on every tile that has ground, baked or generated (the detail extent) |
| `region-horizon.ts` default extent | only used when no detail extent is passed; the scene passes the full one |

## Walking east, played with real input

The `walk-east` scenario of `tools/region-capture.browser.spec.ts` (`tools/capture-generated-tile.ts`), on a worker with an NVIDIA card (renderer name checked: ANGLE D3D12 on the card). The save is written by the test (company at x 3900, saved camera dropped); then the game is played as a person would: the map view (M), a right click on the ground east, the camera set to follow, the game clock stepped. Three legs of about 200 m take the company from x 3900 to x 4400, across the border at x 4096.

- Position at the shots: x 4089 (baked side), 4201 (generated ground), 4400 (300 m beyond the border). Tile ids on screen at 4400: `2:-1 3:-1 2:0 3:0 2:1 3:1 2:2 3:2` (baked) and `4:-1 4:0 4:1 4:2 5:-1 5:0 5:1 5:2` (generated).
- Feet: standing, the worst sole to ground distance is 0.000 m at the end of each leg on generated ground (0.013 m before the first leg, on baked ground); while walking it reads 0.12 to 0.25 m (the clip in motion; no baseline was taken on baked ground for the same legs).
- Frame time (mean over 120 frames at x 4400): 16.5 ms (the worker load was about 22 at the start of the run, other sessions).
- Light and dark captures differ byte for byte only by the drifting dust motes: the interface does not change with the capture theme, so no theme difference is claimed.
- What the captures show: the company standing on meadow, the camera following it, selected. On baked ground just before the border the grass is dense and dark; at x 4400 only sparse light tufts grow (no dressing on generated tiles).

## Dressing of generated ground

The flora scatter (`src/render/ford-flora.ts`) is a pure function of the position, the ground blend of the tile and the river; it was clamped to the baked square. It now covers the whole detail extent (baked plus generated tiles), so every tile that has ground is dressed with the meadow planting.

`src/sim/world/dressing.ts` (L3) says how much more or less of each plant kind a point takes: grass, flower, weed, fern, shrub, rock, wood and tree. The multiplier is a pure function of the world seed and the position: the biome weights of the point against a per-biome table (Lanternfell ferny and wooded, Saltmeadow flowery and treeless, Ochre Steps bare stone and dead wood), a slow seeded patchiness (0.7 to 1.3, cells of 220 m), and a blend with the meadow planting over the 768 m apron next to the baked square. The multiplier is exactly 1 over the baked square and on its edge, so the baked planting is unchanged and there is no wall at x 4096. The app builds it per world seed in `createGeneratedTiles` and hands it to the renderer inside `GeneratedTiles` (the renderer imports only its type).

The scatter follows the weight per kind (`src/render/dressing-tries.ts`): below 1 it keeps that share of the usual candidates; above 1 it draws extra candidates in proportion to the excess, sized by the kind's `peak`, and keeps them by it. Plants never grow in a river channel (10 m of a generated river line) or on a road bed (3.5 m); inside the baked square its own river rules stay.

Measured (GPU worker, NVIDIA card, the `dressing` scenario of the capture spec, the company teleported to x 3900, 4400, 4800 and 5600 with the camera facing east; the same route on `main` for comparison): the mean frame time is 16.4 to 16.8 ms before and after, vsync bound at 60 Hz, so the cost is below what this measure resolves; worst frames of 33 ms occur at the first stop on both sides, and twice after on the new build (4400 and 4800, light and dark runs differ). The captures show, at x 5600, dark shrubs and stumps on the ground and tree silhouettes at the horizon where `main` has grass tufts only; at x 4800 the same kinds fade in.

Not measured: the cost of building a chunk (the dressing is evaluated once per chunk and model, a handful of noise reads); a walk with real clicks beyond x 4400 (the capture route's last leg does not finish beyond x 4547 on `main` either, the walk then stops short of the stop at 4700, a limit of the route, not of the dressing).

Open: the ground tint beyond the apron is the generator's, more ochre than the baked meadow green (visible in the captures at x 4800 and 5600); pebbles are not dressed; water and lakes do not exist yet, so nothing keeps plants out of a lake basin.

## Streaming over the whole plan

The ring of 2 tiles is gone: `generatedRing` lists every tile of the plan outside the baked square and `createRegionTiles` (`src/render/region-tiles.ts`) decides which to build. The window and the limits did not change, only the list got long.

- **Window.** Tiles within 1,500 m of the party (the nearest 16) are built; a tile further than 2,500 m is released; two tiles 256 m ahead in the direction of travel are prefetched; at most four requests are in flight (one worker, in order). The camera of the map view does not ask for tiles: only the party does.
- **Cost of the long list.** A tile list of 988 entries is never walked per frame: the ranking looks at the 9 by 9 tiles round the party's tile (`tileWindow`) plus the tiles already loading, loaded or built (`held`), about 100 tiles instead of 1,024.
- **Memory held.** Measured on a walk of 2.4 km (see below): 16 tiles built and held at once, 24.1 MB of stored heights and ground weights (1.5 MB a tile, 526 KB of heights and 1.05 MB of weights); 25.6 MB at the most when a 17th tile had arrived and not yet displaced one. The meshes and the mix textures (one 513 by 513 texture a tile) come on top and are not counted; `data-detail-held` and `data-detail-held-bytes` on the canvas report the first two.
- **Never held by far tiles.** The load gate still waits for the ground under the party and the camera only, so a saved game anywhere in the plan loads: a reload at x 7606 was ready after 5.5 s, a reload at x 6051 on the old ring after 5.2 s (whole page load, one run each).
- **Unbuilt ground.** The party still waits at the edge of the built ground while the next tile builds (`walkable` is false where no ground is built).
- **Dressing and horizon.** Plants, rocks and trees follow the tiles as before; the underlay of the horizon sinks under the whole plan now, where a tile is not built the distant ground shows at its generated height.

### Evidence of the walk

`walk-broad` scenario of `tools/region-capture.browser.spec.ts` (`tools/capture-walk-broad.ts`), GPU worker, NVIDIA RTX A2000 through ANGLE D3D12, light theme only. The company of three starts at x 5200 and walks east with real right clicks on the map view (`M`, one click about 200 m ahead, 15 s of game clock a step) to x 7606, 1.5 km beyond the old limit of x 6144; at the end the game is saved from the menu and loaded again where the company stands.

| Stop | Branch: x, steps, tiles built, frame mean and worst (ms) | Main, same route |
|---|---|---|
| start (x 5200) | 19.1 and 50.1 | 19.1 and 66.7 |
| x 5600 | 5618, 20 steps, 15 built, 19.4 and 33.4 | 5602, 20 steps, 11 built, 19.0 and 33.4 |
| x 6050 | 6051, 66 steps, 16 built, 21.9 and 33.5 | 6051, 67 steps, 11 built, 17.5 and 33.5 |
| x 6700 | 6703, 124 steps, 16 built, 21.7 and 33.4 | not reachable |
| x 7600 | 7606, 230 steps, 16 built, 18.6 and 33.4 | not reachable |

- Measured: the walk reached x 7606 in 230 steps (5 min of wall time on a calm worker, load 1.4); it took 66 and 67 steps to x 6050 on the branch and on main, so building tiles ahead did not slow the walk. Frame mean 18.6 to 21.9 ms on the branch and 17.5 to 19.0 ms on main on the first stops, 1 to 3 ms apart; the worst frames are 33.4 ms (two frames of 60 Hz) in both. One run each: the difference between the two is within what this measure shows, the cost of streaming is not isolated by it.
- Measured: held tiles stayed at 15 to 17, 22.6 to 25.6 MB.
- Not measured: the time a tile takes between its request and its first drawn patch while walking, and the time to first ground at a new place apart from the reload above.
- Seen on the captures: the company standing on a rainy meadow at x 6703 with tufts, a tree and rocks at the horizon; after the reload at x 7606 the same meadow under the company at 19 h of day 3.

### Why the earlier walk stopped at x 4547

Not reproduced. The earlier route (a company of one, 5 s of clock a step from x 3900) walked on to x 5981 here before a wild pack downed the leader on day 3, a stop that the capture did not tell from a blocked path. Two things can stop such a route: the 600 step budget of the old one (5 s of clock a step is 3 m of walking), and a fight, which cancels the order (in the first run of this mission the legs ordered shorter and shorter distances between x 5915 and 6002 while the members were bleeding; read so, not proven). The walk now steps 15 s and brings the company.

### Defects and what remains

- The tables of Ochre Steps and Lanternfell, and Saltmeadow, were not walked: they are 3 km or more north, south and east of the route here, the walk by clicks takes 5 min for 2.4 km. A walk to them is the next capture.
- Saltmeadow has a salt colour, not a salt layer (see docs/design/biomes.md, 'Saltmeadow ground colour'): no polygons and no pool rims on the ground.
- A leg of the map view is one click of about 200 m: long walks are long in clicks; there is no click-to-travel across the plan.
- The 9 by 9 window is wider than the unload radius needs (2,500 m is 3 tiles): a smaller window would do and would be cheaper by half.

### The three profiled biomes walked with real clicks

`biome-walk` scenario (`tools/capture-biome-walk.ts`), GPU worker, NVIDIA RTX A2000 through ANGLE D3D12, light theme only, a company of three, clock at 7 h. The biomes are 6 to 8 km from the arrival (Ochre Steps south, Saltmeadow east, Lanternfell north) and wild packs wear a company down on the way: each walk starts from a save made by the real menu and loaded again with the company moved to a point inside the biome (a save-resume, not a walk; x 15200 y -4200 for Saltmeadow, x 2000 y -7600 for Ochre Steps, x 1000 y 8800 for Lanternfell, x 6200 y 400 for Thistlewake as the reference), and from there the company walks about 450 m east with right clicks of the map view, 15 s of clock a step. The generated Thistlewake tile at x 6200 is the reference.

| Biome | Ready after the load (ms) | Walk (m, steps) | Frame mean and worst at start, middle, end (ms) | Tiles drawn, first-patch latency mean and worst (ms) |
|---|---|---|---|---|
| Thistlewake (reference) | 11035 | 456, 151 | 45.6 and 266.7; 38.3 and 116.7; 46.8 and 149.9 | 13, 7823 and 11783 |
| Saltmeadow | 4799 | 453, 121 | 17.5 and 33.4; 18.5 and 33.4; 18.1 and 33.4 | 15, 4672 and 10522 |
| Ochre Steps | 10834 | 460, 123 | 25.4 and 50.0; 24.3 and 33.4; 22.7 and 33.5 | 13, 7338 and 10029 |
| Lanternfell | 5591 | not finished in this batch | 22.8 and 33.5; 23.0 and 33.4 | 13, 3887 and 5729 |

- Measured: the numbers above, from one run per biome. The capture machine was shared with other sessions (load 1 to 22 during the batch), so the frame times and the latencies move with it: the Thistlewake reference is the slowest, which may be the load of that moment and not the tile (load was not logged per run, so this is assumed). No biome tile made a frame worse than 66.7 ms on a calm run and the Saltmeadow, Ochre and Lanternfell frames are at the 60 Hz limit with a worst frame of 33 to 50 ms.
- Measured: the latency is the new `data-detail-latency` of the canvas, the milliseconds from asking for a tile to drawing its first patch. It is dominated by the first fill: 13 to 14 tiles are asked for at once and four are built at a time, so the mean (4 to 8 s) is the wait in that queue. A 450 m walk drew only one or two more tiles (the 15th at 10.5 s in Saltmeadow, queued behind the walk's own steps). The biome cost of a tile (2 to 3 times Thistlewake on the worker thread) is hidden by that queue: the latency does not tell the biomes apart on this data.
- Not measured: the latency of one tile alone, with nothing else queued, and the walk of Lanternfell to its end.
- Seen (the third capture, read by me): at 12 h of day 1 the pan under the company is a flat white grey field with tufts and rocks, which reads as salt flats; there is no texture on it (no polygons, no pool rims). At 21 h of day 2, in the night light, the same ground is saturated blue: the blue lift of the crust tint is too strong under a blue night light. Defect, not fixed here (one capture per iteration was the budget). The first two tints (a yellow green cream) were read on captures too and replaced.
