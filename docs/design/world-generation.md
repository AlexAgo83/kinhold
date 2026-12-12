# World generation: a deterministic Broad

Decided by the operator on 2026-12-10, after reading [broad-plan.md](broad-plan.md): the Broad becomes procedural, as a **hybrid**. The layout stays fixed by hand; everything below the layout is computed from a seed. This note fixes the seed, the layers, the grid, the determinism contract, where the code lives, how the baked Thistlewake coexists with generated ground, the cost budget and the build order. It writes no code.

## What exists today

Read from the repository, not from the plans.

Since M-2067 the baked square and its assets are deleted: the start square is generated like every other tile (see
"The baked square deleted" below). The list below is the state this note was decided on.

- **Thistlewake is baked offline.** `tools/terrain/erosion.py` (numpy, numba) writes `assets/region/thistlewake/`: 36 detail tiles, a coarse world map and `region.json`. The command is in [thistlewake-terrain.md](../thistlewake-terrain.md); the seed is an argument (default 7).
- **Detail tiles.** Grid positions -2 to 3 on both axes, 1,024 m each, so the detailed area spans x and y from -2048 to 4096 (6,144 m). A tile is 513 x 513 little-endian uint16 heights at 2 m plus an RGB ground blend map of the same size. Each tile is eroded on its own with a 64-cell apron (`apron_blend`, 140,000 drops per tile).
- **Coarse world map.** `world.bin` is 1,025 x 1,025 uint16 heights at 32 m, so 32,768 m per side, drawn as the distant mesh (every fourth sample, 128 m) by `src/render/region-horizon.ts`.
- **Streaming.** `src/render/region-tiles.ts` loads a tile when it is within 1,500 m, evicts it past 2,500 m, keeps at most 16. Decoding runs in a worker (`region-tile-decode.worker.ts`) that fetches the `.bin` and `-mix.png` and returns `{ heights, pixels }`. That pair is the whole contract between terrain data and the renderer.
- **Rivers.** `region.json` holds one river polyline of `[x, z, height]` entries, stepping z by 8 m in the first rows I read. It is one-valued in z: it cannot fold back on itself.
- **Seeds.** `src/sim/random.ts` has `seededRandom(seed)`, a small seeded stream. A new game draws a world seed for its wandering bands with `Math.random` (`src/app/region-session.ts`); a save puts it back. The generated Broad has its own world seed since step 7 (below), also kept in the save. No biome is encoded in `src/`: the four biomes exist only in documents.
- **Ground looks.** `src/render/ground-variation.ts` and the surface details are already baked from fixed seeds when a patch mesh is built ([thistlewake-terrain.md](../thistlewake-terrain.md)).
- **Weight.** `assets/region` is 75 files, 26.2 MiB (measured with `git ls-tree`). Without the coarse map that is about 0.65 MiB per tile.

New, to be built: everything procedural.

## Decision: what is fixed, what is generated

| Fixed by hand, never varies with the seed | Generated from the seed |
|---|---|
| Which biome sits where, and the seven places of [broad-plan.md](broad-plan.md) | Fine terrain at 2 m, computed on demand around the party |
| Thistlewake's baked detail area, the ford at (1030, 1030), saved positions | Biome outlines, within about 1 km of the plan polygons |
| Story sites (the Close, Lanternfell): anchors and role | River and road courses, within about 1 km of the plan control points |
| Biome rules (relief, ground, flora, light) from [biomes.md](biomes.md) | Ground blend, flora and surface details of generated tiles |
| | Society: camps, cities, factions, from simulated history ([npc-life.md](npc-life.md)), last |

Why not fully generated: the dome, the Long Road and the four factions only mean something if the geography is recognisable from one game to the next. Why not fully baked: at Thistlewake's density the Broad's 1,024 tiles would weigh about 670 MiB (an estimate: 0.65 MiB per tile, scaled linearly, not measured).

## The seed and the layers

One **world seed** (uint32) per game, saved with it. Every random draw derives from it by a stateless integer hash of `(seed, layer, x, y)`, never from a stream that depends on the order of generation. A save written before this exists has no world seed: it means the baked world, seed 7 for the baked part.

| Layer | What | Resolution | When |
|---|---|---|---|
| L0 Plan | Biome polygons, places, links of broad-plan.md, as data | n/a | static |
| L1 Coarse field | Heights, biome weights, flow, river and road courses for the whole Broad | 32 m, 1,025 x 1,025 | once per seed, in a worker |
| L2 Tile detail | Heights and ground blend of one tile | 2 m, 513 x 513 plus apron | on demand per tile |
| L3 Dressing | Flora, pebbles, tufts, ground tint of a tile | per patch | when a patch mesh is built |
| L4 Places | Fixed anchors plus what the plan names | points | static |
| L5 Society | Founders, camps, cities, factions | simulation | after L1 to L3 |

L1 mirrors the existing `world.bin`: a coarse field the renderer already knows how to draw. L2 is today's tile, produced by a function instead of a fetch.

## The grid

The unit of generation is the **existing 1,024 m tile**, with the same coordinates as Thistlewake's. This is arithmetic on the plan's frame: the Broad runs from x -10240 to 22528 and y from -16384 to 16384, which are multiples of 1,024, so the Broad is 32 x 32 tiles, tile x from -10 to 21 and tile y from -16 to 15. The baked area is tiles -2 to 3 on both axes. Saved positions stay valid because no coordinate changes.

For planning and ownership, the Broad is also cut into **16 regions of 8,192 m** (8 x 8 tiles) from the corner of the plan frame. A region is an index for missions and for the biome table, not a storage unit. Share of each biome per region was computed by sampling the polygons of broad-plan.md (64 x 64 points per region; Thistlewake is "everything else"). Columns A to D run west to east, rows 1 to 4 north to south.

| Region | x range | y range | Biomes (share) | Places |
|---|---|---|---|---|
| A1 | -10240 to -2048 | 8192 to 16384 | Lanternfell 100% | |
| B1 | -2048 to 6144 | 8192 to 16384 | Lanternfell 100% | Lanternfell town |
| C1 | 6144 to 14336 | 8192 to 16384 | Lanternfell 99% | |
| D1 | 14336 to 22528 | 8192 to 16384 | Lanternfell 68%, Saltmeadow 31% | |
| A2 | -10240 to -2048 | 0 to 8192 | Thistlewake 80%, Lanternfell 19% | |
| B2 | -2048 to 6144 | 0 to 8192 | Thistlewake 83%, Lanternfell 16% | Thistlewake ford |
| C2 | 6144 to 14336 | 0 to 8192 | Thistlewake 56%, Saltmeadow 26%, Lanternfell 17% | Furrow market town |
| D2 | 14336 to 22528 | 0 to 8192 | Saltmeadow 100% | The Close |
| A3 | -10240 to -2048 | -8192 to 0 | Thistlewake 81%, Ochre Steps 18% | |
| B3 | -2048 to 6144 | -8192 to 0 | Thistlewake 72%, Ochre Steps 27% | |
| C3 | 6144 to 14336 | -8192 to 0 | Thistlewake 48%, Saltmeadow 32%, Ochre Steps 18% | |
| D3 | 14336 to 22528 | -8192 to 0 | Saltmeadow 100% | Salt post |
| A4 | -10240 to -2048 | -16384 to -8192 | Ochre Steps 100% | |
| B4 | -2048 to 6144 | -16384 to -8192 | Ochre Steps 100% | Prisers' hideout |
| C4 | 6144 to 14336 | -16384 to -8192 | Ochre Steps 77%, Saltmeadow 18%, Thistlewake 3% | Dust Teeth camps |
| D4 | 14336 to 22528 | -16384 to -8192 | Saltmeadow 100% | |

Two facts follow. The baked area sits in column B and straddles the row boundary at y 0, so Thistlewake belongs to B2 and B3. And Thistlewake's declared 8,192 m square (x from -3072 to 5120) is larger than its 6,144 m baked area, so a ring of about 1,024 m on every side is generated ground that must meet the baked edge.

## Determinism contract

The same seed gives the same world, byte for byte, on every machine and browser.

1. **No `Math.random`, no `Date`, no iteration order that depends on loading.** Draws come from `hash(seed, layer, x, y)`; the existing `seededRandom` stays for streams that are replayed in order.
2. **Exact arithmetic only in the generator.** Use `+ - * /`, `Math.sqrt`, `Math.floor`, `Math.imul` and integer operations. Do not call `Math.sin`, `cos`, `exp`, `pow`, `atan2` or `log` there: the specification lets engines approximate them differently, so a world could differ between Chromium, WebKit and Firefox. This is a rule from the language specification, not something measured in this repository. If a curve is needed, use a polynomial or a lookup table built from exact operations.
3. **Stateless per tile.** A tile is a pure function of `(seed, tx, ty)`. Generating a tile alone must give the same bytes as generating it after any other tiles.
4. **Seams by construction.** Neighbouring tiles must agree on their shared edge row and column, byte for byte.
5. **Tested.** Required tests, each within the repository budgets (unit under 100 ms, scenario under 2 s, so they run on a reduced grid such as 65 x 65):
   - golden checksum (FNV-1a over the uint16 heights) of fixed tiles for fixed seeds;
   - the same tile twice, and alone versus after others, are equal;
   - shared edges of neighbouring tiles are equal;
   - a different seed gives a different checksum;
   - the same golden checksums are checked in the browser CI job, so an engine difference fails CI.

## Where the code lives

- **`src/sim/world/`**: pure and deterministic, no Babylon, no DOM. The plan as data (`world-plan.ts`: polygons, places, links, copied from broad-plan.md and covered by a test against it), the hash and noise kit, the coarse field, the tile generator, the checksum helper. `sim` is self-contained, so the plan lives here and is not imported from `content/`.
- **`src/render/`**: only consumes. The tile decode worker gains a second source: for a tile in the baked set it fetches as today; for any other tile it calls the generator and returns the same `{ heights, pixels }`. `region-tiles.ts` and the horizon change as little as possible.
- **`src/app/`**: reads and writes the world seed in the save, and passes it down. Saves gain a format version.
- **`tools/terrain/`**: stays the offline tool for the baked Thistlewake. It is not the runtime generator: its random streams (numpy, numba) cannot be reproduced in the browser, so the runtime generator is a new implementation, not a port that must match it.
- Keep each file under 500 lines; the generator splits by layer.

## Baked region next to generated ground

- **Pinning.** Inside the baked area, the baked data wins. L1 is generated for the whole Broad, then pinned to the baked coarse values inside the baked area and blended outward over a margin, the way the horizon already tucks the distant mesh under the detail (`inset` in `region.json`). The horizon pins to `world.bin` only inside the square of the 36 baked detail tiles (-2048 to 4096, `bakedZone` in `src/render/region-horizon.ts`), not over the 32 km the old map spans: kept there, its heights stood 70 to 230 m over the generated ground of Thistlewake east and Saltmeadow and up to 640 m under Lanternfell (`src/app/horizon-fit.scenario.test.ts`, seeds 1, 7 and 11). Beyond the baked tiles the coarse field lies within 3 m of the tiles at Thistlewake and Saltmeadow and 13 m at Ochre Steps, never above them by the 15 m inset; Lanternfell's relief profile is not in the coarse field, so its peaks still stand up to 160 m over the horizon.
- **Edge of the baked area (built, step 3b).** Generated tiles next to it take the baked edge heights as a boundary condition. `tools/bake-border.mjs` reads the real baked tiles and writes one row or column of heights per side of the baked square (3,073 samples at 2 m per side, 33 KB as a TypeScript module, `src/sim/world/baked-border-data.ts`); `src/sim/world/baked-border.ts` finds, for any world position, the nearest point of the border and the baked height there, and `tile-field.ts` adds to each sample the difference between that baked height and its own raw height at that border point, weighted by `falloff` over an apron of 768 m (3/4 of a tile; the 64-cell apron of `erosion.py` was too short for a step of up to 114 m). The shift is a pure function of the world position, so two generated tiles still agree on their shared edge, and a tile whose rectangle is not within 768 m of the square is not touched (`touchesApron`): its pinned checksums stay as they were. Measured on nine positions per side, seed 7: the step across the border went from up to 114 m (east 96, west 103, north 82, south 114) to 0.0 m at the printed precision; the cost per tile is unchanged (125 ms in Node on a worker, 27 tiles). The steepest slope the blend adds is about 0.3 (an estimate from the shape of the falloff and the largest difference, not measured on a capture).
- **Ground, river and road at the baked border (built, step 3c).** The border data now also hold the baked ground blend on each side (the green earth and blue pebbles weights, two bytes per sample, read from the baked `tile-X-Z-mix.png` by `tools/baked-ground.mjs`; the module grows from 33 KB to 67 KB) and the two points where the baked river leaves the square with the direction it leaves in. `tile-field.ts` moves the generated earth and pebbles weights toward the baked ones with the same weight as the heights, over the same 768 m, and recomputes red as what the other two leave. `polylines.ts` starts the Great river on the baked exit point and bends it away from the baked heading over four knots of a quadratic curve before it joins the plan's next control point. Measured on seed 7: the worst ground mix step across the border on the same 36 positions went from 151 of 255 to 0; on the five road and tributary crossings the generated earth and pebbles weights equal the baked ones on the border (23/0, 35/0, 48/0, 23/0, 42/0; before 255/0 for the roads and 0/255 for the tributary); the river's pebbles peak on the border row is 181 (south) and 179 (north), the baked values, where it was 255; the heading of the generated river between 100 and 400 m is -6.5 degrees south and 19.8 north against baked -11.9 and 17.0 (before +10.6 and 24.4: the south river turned the wrong way). The pinned checksums of the four coarse copies beside the square (heights unchanged) and of the river tile of `polylines.scenario.test.ts` changed on purpose. The cost per tile is unchanged (123 ms against 126 ms). What was not measured: how the roads continue beyond 100 m; the Long Road row reads 23 at 100 m and 0 at 200 m, because the plan's road wanders sideways there, which is the plan and not the blend.
- **Between generated tiles.** L2 is built from functions of world coordinates (a global noise lattice, the coarse field bilinearly sampled), so neighbours agree on shared edges without extra work. Droplet erosion per tile would break that, because each tile erodes alone. So the first version erodes only at L1 (coarse, once per seed) and keeps L2 stateless. A per-tile erosion or thermal pass with an apron is possible later, only if the measurement below shows room and the seam test still passes.
- **Rivers and roads.** The Great river, the tributary, the Long Road, the north and south tracks and the Wanderhills trail are generated as polylines from the plan's control points, shifted by at most about 1 km, then carved at L1 and again at L2 from the same polyline so the channel is continuous across tiles. The Thistlewake river course of [thistlewake-plan.md](thistlewake-plan.md) wins inside the baked area, as broad-plan.md already says. The current river format is one-valued in z, so it needs a general polyline form first.

## Cost budget and measurement

Measured by `tools/bench-world-tile.mjs` on an idle worker host (load about 1.3), commit of step 3, seed 7. Every figure is a `CHECK` line of the bench. A tile is the 513 x 513 tile at 2 m (heights and ground blend); the coarse field is 1,025 x 1,025 at 32 m, as step 2 built it. The tile median is over 5 tiles after one warm-up tile.

| Where | One tile, median | One tile, max | Coarse field, full | Coarse field, stride 4 |
|---|---|---|---|---|
| Node 22 | 90 ms | 96 ms | 1,048 ms | 72 ms |
| Chromium 159 worker | 57 ms | 60 ms | 855 ms | 60 ms |
| WebKit 27.2 worker | 23 ms | 25 ms | 492 ms | 34 ms |
| Firefox 159 worker | 105 ms | 110 ms | 1,656 ms | 104 ms |

- **Determinism across engines (measured).** The FNV-1a checksums of the fixed tile (seed 7, tile 14, -9: heights 2173730016, ground 4279987813) and of the full coarse field (1240456492) were identical in Node, Chromium, WebKit and Firefox. That tile lies in Saltmeadow, which now has a profile that reshapes it, and a profiled tile costs up to twice as much on a CI runner, so the full-tile golden tests moved to the pure Thistlewake tile 8, 0 (heights 895238082, ground 202872371, the same bytes before and after the Saltmeadow profile, measured in Node only). The coarse tile 14, -9 keeps its golden checksums at 16 m spacing, re-pinned for the profile. The agreement of the new values across the three browsers has not been replayed.
- **GPU.** Tile and field generation is plain CPU work in a worker; the card is not involved. The Chromium run used the card all the same (`ANGLE (Microsoft Corporation, D3D12 (NVIDIA RTX A2000 12GB), OpenGL ES 3.1)`) so the browser matches the capture setup. WebKit and Firefox report no usable renderer string here (WebKit names a generic one), so the claim for them is the timing and the checksums only.
- **L1 at world load.** The earlier figure of 4,597 ms for the full coarse field came from step 2 and is not confirmed: on an idle worker it is 1.0 s in Node and 0.5 to 1.7 s in the browsers. Step 2 does not say which machine or load it ran under, so the likely reading is a loaded host, but that is not proven here. At about 1 s the target "a few seconds behind the loading screen" holds, even on the slowest engine. Whether to cache it in the save stays open; at this cost recomputing it at load is acceptable.
- **A tile.** 23 to 105 ms in a worker, against a budget of a worker second or two, so a tile is ready long before the party can reach it. The tile generator is cheap enough that there is room for a richer relief, a per-tile pass or the biome profiles of step 4.

Not measured yet:

- Memory of the coarse field and of the tile buffers (about 0.5 MiB of heights and 1 MiB of ground per tile, from the array sizes, not measured in the browser).
- The cost of the main thread when a generated tile is uploaded to the renderer: the generator is not plugged into the decode worker yet.
- A mid-range laptop or a phone-class machine: the host is a workstation-class machine.
- Frame time with generated tiles on screen (the repository measures the existing scene in `tools/bench-region.mjs`).
- More than one tile and one field per engine: the checksum agreement is for those, not for the whole Broad.

The bench is `node tools/bench-world-tile.mjs [--tiles 5] [--engines chromium,webkit,firefox]`. It serves the sources through a Vite dev server, so it needs a worker host with the three Playwright browsers installed, and exits with an error if a browser checksum differs from the Node one.

## Build order, one mission per step

1. **Determinism kit.** Hash, noise from exact operations, checksum helper, the tests of the contract above. No render change.
2. **World plan and L1.** `world-plan.ts` and the coarse field for the whole Broad, in the plan frame, drawn as the distant mesh outside the baked area; pinned to the baked data inside it. The existing `world.bin` covers x and y from -15360 to 17408, which does not match the plan frame (x -10240 to 22528, y -16384 to 16384): this step regenerates the coarse map in the plan frame.
3. **L2 tile generator and bench.** Stateless tiles with seam tests, plugged into the decode worker for non-baked tiles, with the timing bench.
4. **Biome profiles**, one mission per biome, Ochre Steps first because it differs most from Thistlewake and tests the profile mechanism hardest; then Lanternfell, then Saltmeadow.
5. **General polyline rivers and roads**, including the tributary and the Long Road, replacing the one-valued river. Done: see "Rivers and roads" below.
6. **L3 dressing for generated tiles** (done for plants: `src/sim/world/dressing.ts`, see generated-tiles-in-game.md), deriving the planting of each kind from the world seed, the biome and the distance from the baked square. Besides the kinds shared with the meadow, a biome can have its own species (`speciesKinds`): 0 over the baked square and in every other biome, it grows only as far as its biome reaches. Lanternfell's pines and Ochre Steps' thorn bushes and acacias are built by `tools/animation/flora_species.py`. Pebbles and ground tint remain.
7. **Save format (built).** The world seed is drawn at a new game (`src/app/world-seed.ts`, pinned by a browser test through `kinfallTestClock.worldSeed`), kept in the save (format version 9, field `worldSeed`) and put back on loading; a version 8 save has none and loads with seed 1, the world every game had before, so it does not change. A seed outside 0 to 2^32 - 1 in a damaged save falls back to 1 without costing the save. The studio opens on the seed of the latest save. See [generated-tiles-in-game.md](generated-tiles-in-game.md).
8. **Society (L5)**, following [npc-life.md](npc-life.md), only after steps 1 to 7.

Steps do not chain with `--after` unless they share data; steps 1 and 2 touch different files.

## Rivers and roads

`polylines.ts` holds the Great river (north and south of the baked square), the tributary from the east, the Long Road (west and east of the square), the north and south tracks and the Wanderhills trail (two pieces) as general polylines, so a line may bend back on itself. Control points come from the plan; the seed moves each by up to 1 km and makes the inner points of every 256 m piece wander a little. Both moves fade to nothing within 2 km of the baked Thistlewake square, and the lines end exactly where the baked river leaves and enters it, so the baked river wins inside the square and the join is clean.

The index keeps every segment in 512 m cells; a point reads only the segments within reach (river 100 m, road 14 m), and a tile with no line within 40 m of its box skips every water test and keeps its old bytes. Distances stay squared, so no square root is used and the determinism contract holds.

- L1 sinks a shallow valley (6 m, 96 m wide) along rivers; roads are too narrow for a 32 m lattice.
- L2 cuts the channel (5 m, 24 m wide) and lays pebbles (blue) within 14 m of a river; a road levels the ground to the coarse height and wears it to bare earth within 4 m (fading out at 12 m). The three ground weights keep summing to the full byte.
- Pinned checksum changes of this step: the coarse field heights (`3581699111`). Tiles away from every line, including the golden full tile at (14, -9), keep their checksums.
- Cost, measured on a worker with an idle host (`node tools/bench-world-tile.mjs`, lines with the `CHECK` prefix), before and after, one 513 x 513 tile in milliseconds: Node dry 103 to 96, river 105 to 131, road 105 to 130; Chromium worker dry 60 to 59, river 58 to 70, road 59 to 68. A tile far from every line pays nothing (the box test skips the water pass); a tile on a line is about 20 to 25 percent dearer. The coarse field takes 1.11 s to 1.18 s in Node and 0.89 s to 0.91 s in Chromium. Checksums are identical in Node and Chromium.
- Every test of `src/sim/world` and the studio World tests stays under 40 ms (unit) and under 480 ms (scenario) with coverage on a worker.
- Seam tests cross a river and the Long Road in `polylines.scenario.test.ts`.

## Open questions

- **Frame registration.** The existing coarse map is offset from the plan frame (x by 5,120 m, y by 1,024 m). Regenerating it in the plan frame is the proposal; the alternative is to move the plan, which would invalidate saved positions, so it is not proposed.
- **Thistlewake's extent.** broad-plan.md calls Thistlewake an 8,192 m square; the baked and documented detailed area is 6,144 m. The ring between them is generated; is that acceptable, or should it be baked by hand too?
- **Per-tile erosion.** Is a stateless L2 enough to look like Thistlewake's eroded tiles, or does the Broad need a per-tile erosion pass? To be judged on captures from step 3, in light and dark themes.
- **Cost of L1.** Recomputed at every load, or cached? Decided by the measurement.
- **What is playable at first release.** The plan says every part is playable, but generated ground has no places, bands, loot tables or story yet; each biome mission has to say what lives there.
- **Apron of a generated tile.** The stateless L2 of step 3 needs no apron to agree with its neighbours; it reads a one-sample margin only to compute the slope of its edge samples. The 64-cell apron of the baked tiles comes back in the blend with the baked edge, a later step. The apron next to the baked square is now built (see "Edge of the baked area"): the generated heights meet the baked ones exactly on the border and give them up over 768 m.
- **Axis order of a tile.** A generated tile is row-major with row 0 at its south edge and column 0 at its west edge, the same reading the renderer applies to a baked tile (`(worldZ - z * tileSize) / cell` is the row). The border extraction and the border tests read the baked tiles that way, and the generated border equals the baked one on all four sides, so the two orders agree.
- **Seed choice (decided, 2026-12-11).** A new game draws its seed and the save keeps it; the plan (4 biomes, 7 places) is the same for every game and the fine relief and the courses of rivers and roads vary by less than about 1 km. The player never sees the seed outside the studio.
- **Rivers and roads at region borders.** Crossing between a baked and a generated tile at the river was the most likely visible seam; heights and the ground blend now meet (see step 3c); the water surface itself is still not compared.

## Open question: cost of a profiled tile

Measured in Node on a worker at load about 3.6, two runs, one 513 x 513 tile: Thistlewake 97 ms in both, Lanternfell 242 to 268 ms (about 2.5 times; the Ochre Steps profile costs about 1.9 times). The Lanternfell profile already skips its ridge noise where the highland mask is zero and uses one warp octave and two ridge octaves. Options to go lower: sample the ridge field on the 32 m lattice and read it back bilinearly (cheapest, softer crests), drop the warp (straighter crests), or generate heights for a profiled tile at 4 m and upsample (halves every per-sample cost for all profiles). Not decided.

## Saltmeadow profile cost

Saltmeadow is the third profile (`biome-saltmeadow.ts`). Measured in Node on a worker at load about 1, one 513 x 513 tile, median of five runs, the same bench on main and on this branch: the old fixed tile 14, -9 (Saltmeadow, no profile on main) 91 ms on main against 207 ms with the first version of the profile and 157 ms with the final one (a pan 157, the lagoon 182, an edge with dunes 185 ms); Thistlewake tiles 8, 0 and 9, 0 are 93 to 96 ms on both. On a CI runner a tile costs about 14 to 17 times its worker time, so 157 ms is about 2.5 s, over the 2 s test budget, and the full-tile golden tests moved to the Thistlewake tile 8, 0. The final profile reads its slow relief (pools, dunes) from the 32 m lattice like the mask, with one octave of cracks per sample; with the cracks off the tile costs 135 ms, so they cost 23 ms; the other 44 ms over main are, by elimination and not profiled, the three bilinear lattice reads per height and the profile call. The options of the open question above apply to Saltmeadow unchanged.

## Streaming the whole plan

The generated tiles are no longer a ring of 2 tiles round the baked square: every tile of the plan may be generated and the party walks across the plan (see generated-tiles-in-game.md, "Streaming over the whole plan"). Open: the tile cost differs by biome (Thistlewake 104 ms, Saltmeadow 231 to 281, Ochre Steps 225, Lanternfell 282 on a worker), so walking into a profiled biome builds tiles two to three times slower; the walk of the mission stayed in Thistlewake.

## Saltmeadow ground colour and the biome walks

The generated ground blend carries one more thing for Saltmeadow tiles: the salt in the alpha byte (255 elsewhere), read by the renderer as a vertex colour, and the crust of a pan lays the pale pebble layer in the weights; the golden checksums of the Saltmeadow tiles changed for that reason (their heights did not) and those of Thistlewake, Ochre Steps and Lanternfell tiles did not. The first-patch latency of a streamed tile is exposed as `data-detail-latency`. The walks of the three profiled biomes are in docs/design/generated-tiles-in-game.md.

The company's exploration of the Broad (walked tiles and the places it has heard of or visited) is kept in the save beside the seed: see [world-map.md](world-map.md).

## Thistlewake profile (M-1951, stage 1 of generating the start area)

Thistlewake used to have no biome profile, so the generator gave a smooth plain where the baked start square is hill country. `src/sim/world/biome-thistlewake.ts` adds one: the mask is the hilliness, full around the ford and falling to a gentle prairie with the distance (its reach wandering with the seed), and below it the hills and valleys of a few hundred metres (slow relief), the gullies of the valley sides and the eroded grain of a few metres.

**It is off by default.** `generateTile(seed, tx, ty, spacing, { startProfile: true })` turns it on; without the option every tile is byte for byte what it was, which the unchanged pinned checksums prove (Thistlewake is the default biome, so the profile would otherwise change every generated tile beyond the baked square). Nothing in the game passes the option yet: baked data stays the default, with no save or render change.

`node tools/thistlewake-profile.mjs` (run on a worker host) compares baked and generated tiles with the option on, on relief per kilometre, mean slope, curvature at 2 m, relief in 64 m blocks and the drainage cells of a D8 flow at 4 m. Measured on tiles 1,1, 0,0 and 2,-1 with seeds 7, 11 and 1234, ratio generated over baked, target 0.75 to 1.25:

| Tile | Seed | relief | slope | curvature | 64 m blocks | drainage |
|---|---|---|---|---|---|---|
| 1,1 | 7 | 0.93 | 1.53 | 1.03 | 1.42 | 0.35 |
| 1,1 | 11 | 0.91 | 1.39 | 1.05 | 1.16 | 0.22 |
| 1,1 | 1234 | 1.00 | 1.39 | 1.05 | 1.14 | 0.20 |
| 0,0 | 7 | 0.97 | 1.16 | 0.95 | 1.18 | 0.39 |
| 0,0 | 11 | 0.57 | 1.05 | 0.95 | 0.97 | 0.24 |
| 0,0 | 1234 | 1.07 | 1.17 | 0.96 | 1.14 | 0.38 |
| 2,-1 | 7 | 2.22 | 0.85 | 0.86 | 0.91 | 0.66 |
| 2,-1 | 11 | 1.44 | 0.70 | 0.85 | 0.68 | 0.47 |
| 2,-1 | 1234 | 4.58 | 1.50 | 1.71 | 1.50 | 0.89 |

21 of 45 measures are outside the tolerance. Generation costs about 180 ms per tile on a worker (204 ms at most), against about 94 ms without the profile and the 23 to 105 ms budget. No capture of a generated tile against the baked one has been taken yet, and no river channel is carved.

What the next slice must fix: channels for the drainage (it sits at 20 to 45 percent of the baked network on the hilly tiles, which noise alone does not give), the stability of the extent mask (the calm tile 2,-1 gets 141 m of relief under seed 1234 against 31 m baked), the slope of the hilly tiles (40 to 50 percent high on tile 1,1), the cost per tile, and a capture comparison with the baked tile on a GPU worker.

### Tuning against the baked square (M-1999)

Swept one change at a time with the same tool, then measured on a worker host (two runs):

- **The 60 m folds went.** Their ridged gullies left a hollow in every fold, and a D8 flow that does not fill pits stops in each: without them the drainage of the hilly tiles went from 0.2 to 0.4 of the baked network to 0.5 to 0.9, and one noise call per 2 m sample is saved.
- **The hills are creased, not ridged.** The valley floors follow the middle isoline of the noise (`|2n - 1|`), a connected line, where the ridged noise left round hollows. The floor is rounded (softness 0.06): a sharp V, sampled on the 32 m lattice, drew steps along every floor in the hillshade.
- **The hill country is shorter and steadier.** It fades from 900 m to 1600 m from the ford with a 60 m wander (was 1100 m to 2300 m and 250 m), so the calm tile 2,-1 no longer takes hills under some seeds (seed 1234: relief 4.58 times baked before, 0.97 after).
- **The prairie has swells.** It keeps 0.22 of the hilliness (was 0.12) and 16 m swells at 220 m in the slow relief, so the calm tiles have the baked slope instead of half of it.
- **The grain is finer and lower:** 0.75 m at 4.6 m (was 1.1 m at 6 m), fading as the hilliness to the power 1.45.

| Tile | Seed | relief | slope | curvature | 64 m blocks | drainage |
|---|---|---|---|---|---|---|
| 1,1 | 7 | 0.94 | 1.18 | 0.87 | 1.19 | 1.17 |
| 1,1 | 11 | 0.94 | 0.94 | 0.90 | 0.79 | 0.62 |
| 1,1 | 1234 | 0.94 | 0.86 | 0.89 | 0.77 | 0.67 |
| 0,0 | 7 | 0.94 | 0.90 | 0.81 | 1.06 | 1.08 |
| 0,0 | 11 | 0.80 | 0.75 | 0.80 | 0.86 | 0.98 |
| 0,0 | 1234 | 1.10 | 0.92 | 0.83 | 1.03 | 1.26 |
| 2,-1 | 7 | 1.12 | 1.10 | 0.91 | 1.22 | 0.81 |
| 2,-1 | 11 | 1.15 | 1.06 | 0.90 | 1.16 | 0.87 |
| 2,-1 | 1234 | 0.97 | 1.06 | 0.90 | 1.18 | 0.84 |

3 of 45 measures are outside the tolerance, all drainage and all near its edge (0.62, 0.67, 1.26), against 21 before. The sharp crease reached 1 of 45 but drew the steps; the rounder 0.12 gave 6. Generation costs 176 to 187 ms per tile on that worker (max 219), against 237 to 259 ms for the previous profile on the same host, still above the 23 to 105 ms budget.

`node tools/thistlewake-profile.mjs --shade DIR` writes a hillshade of every baked and generated tile (257 x 257 grey PGM, light from the north-west). [The sheet](thistlewake-profile-hillshades.png) shows tiles 1,1, 0,0 and 2,-1 from top to bottom; in each row the baked tile, then seed 7 before and after, then seed 1234 before and after. Read side by side, the numbers do not tell the whole story: the baked hills are cut by branching gullies a few metres deep, which neither profile draws (the old one drew a maze of square folds, the new one smooth slopes with a fine grain), and the prairie swells show the facets of the 32 m lattice. A straight step on tile 0,0, along one row and one column of the field, is there before and after the change and does not come from the profile.

Still to do: branching gullies (an erosion-like pass, which noise alone does not give), the cost per tile, the lattice facets of the swells, then part B, the generated river and ford anchored across the square. The river and the ford wait until the ground matches.

### Ravines, cost and the river across the square (M-2033)

Same tool and tiles, the start profile on (`startProfile`, still off by default: every pinned checksum holds).

- **Cost.** `generateTile` takes an optional `mark(stage)` callback and the tool prints a `CHECK` line per stage (lattice, heights, height-border, ground, ground-border) and the same tile without the profile, after one untimed tile of each seed. A CPU profile put most of the profile's cost in the lattice reads, not in the noise: each 2 m sample redid the cell arithmetic for four arrays and the smooth read built a closure per call. The cell is now located once per sample. Where the profile owns the ground, its relief and grain replace the four octaves of generic detail, and a 4 m middle relief at 200 m moves onto the 32 m lattice. Without the river, a profiled tile then cost 244 to 247 ms on one capped core against 260 to 293 ms for the same tile without the profile (416 against 333 before).
- **Facets.** The Thistlewake relief is read with a Catmull-Rom curve instead of a bilinear one, so the prairie swells no longer show the 32 m lattice. The lattice keeps two points beyond the tile for it; the other biomes keep their bilinear read.
- **Ravines.** Channels 4 m deep at full hilliness along the middle isoline of a 300 m noise, read on axes turned by 0.65 rad so they do not draw the rounded squares of a value noise along its grid. They branch and join, but they are noise, not carved by a flow: the baked gullies, a few metres deep and finely branched, are still richer.
- **The river and the ford (part B).** The river exits are fixed constants (`riverExits` in `polylines.ts`) instead of values read from the baked data; a test checks they are still where the baked river crosses the border. `start-river.ts` draws the Great river across the square: from the south exit along its own direction, bending to the ford and on to the north exit, with a wander that fades to nothing at both exits and at the ford, so it meets the generated river outside without a kink. The ford moves with the seed by at most 85 m from (1030, 1030). The channel keeps 15 percent of its 5 m depth within 25 m of the ford and reaches its full depth at 90 m. The hills open into a 320 m valley along the river: the slow relief gives way on its floor, the grain and the ravines stay. A 2 m sample searches the river only where a corner of its lattice cell lies within the valley.

| Tile | Seed | relief | slope | curvature | 64 m blocks | drainage |
|---|---|---|---|---|---|---|
| 1,1 | 7 | 0.81 | 1.05 | 0.89 | 1.01 | 0.70 |
| 1,1 | 11 | 0.86 | 0.82 | 0.91 | 0.61 | 0.17 |
| 1,1 | 1234 | 0.91 | 0.97 | 0.89 | 0.91 | 0.77 |
| 0,0 | 7 | 0.95 | 1.12 | 0.82 | 1.30 | 1.04 |
| 0,0 | 11 | 0.92 | 0.99 | 0.81 | 1.12 | 1.02 |
| 0,0 | 1234 | 1.06 | 0.91 | 0.84 | 0.94 | 0.95 |
| 2,-1 | 7 | 1.09 | 1.12 | 0.80 | 1.24 | 0.91 |
| 2,-1 | 11 | 1.23 | 1.08 | 0.79 | 1.18 | 0.91 |
| 2,-1 | 1234 | 1.01 | 1.09 | 0.79 | 1.22 | 0.99 |

4 of 45 measures are outside the tolerance, all on the two tiles the river crosses: the drainage of tile 1,1 under seeds 7 and 11 (0.70 and 0.17), its 64 m blocks under seed 11 (0.61), and the 64 m blocks of tile 0,0 under seed 7 (1.30). Before the river the table had 2 out (the drainage of tile 1,1, 0.54 and 0.59). On the valley floor the D8 flow, which does not fill pits, stops in the hollows of the grain; a floor falling 12 or 24 m towards the river did not change the count.

Cost on a worker host, two runs under some load: 151 and 158 ms per profiled tile against 108 and 126 ms without the profile; on the idle host before the last change, 115 ms against 91 ms. The remaining difference is the river: the profiled tiles carry a river that the same tiles without the profile do not, and a tile with a river costs about a quarter more anywhere in the world (see the cost of the waterways above). The profile itself is now cheaper than the generic detail it replaces. The 105 ms budget therefore holds for a tile without the river and not yet for a tile with it.

[The sheet](thistlewake-start-river-hillshades.png) shows tiles 1,1, 0,0 and 2,-1 from top to bottom: the baked tile, seed 7 at the end of M-1999, then seeds 7, 11 and 1234 now. The river and its valley cross tiles 1,1 and 0,0; the ravines run every way; the prairie of tile 2,-1 has no facets left. Only hillshades compare baked and generated tiles so far: the game cannot show a generated start square yet, so no in-game capture pair exists.

### The generated square in game, and ravines carved by the water (M-2035)

- **In game.** The developer setting `?start=generated` (off by default until M-2005; the generated start is the game's start since then, and `?start=baked` brings back the baked square) generates the start square's tiles too, with the Thistlewake start profile, in place of the baked ones (`createGeneratedTiles` in `src/app/ground-tiles.ts`): no baked tile is loaded, the baked river's water is not drawn, the horizon is not pinned to the baked coarse map, and a generated tile meets no baked border. The capture `biome-look:start-pair` loads the same save on seed 11 as shipped and with the setting (see [captures](../captures.md)).
- **Ravines by flow.** The noise ravines are gone. `start-drainage.ts` samples the hill country around the ford once per seed on a fixed 32 m grid from -1024 to 3072 m (coarse field plus the Thistlewake slow relief in its valley), fills its pits (priority flood), routes the water down the steepest of eight neighbours (D8) and counts what each cell gathers. A ravine starts where a cell gathers at least 24 cells of water and 1.6 times its neighbours' average, on ground the filling left as it was, and follows its water down to the edge of the grid. Its depth grows with the root of the water (1.1 m a root, at most 9 m) and fades where it crosses a pit filled deeper than 2 m, so the straight lines D8 draws over a flat cut nothing. Each segment, its joints rounded, is cut as a rounded trough 10 m to 30 m wide into an 8 m grid that the 2 m samples read bilinearly: cut at the 32 m lattice points, the ravines drew stairs.

- **Cost.** A 2 m sample reads the ravine grid only in lattice cells a ravine cuts, and searches the start river only where every corner of its cell keeps no more of the hills than a point within the river's 100 m carving reach and a cell diagonal would (`carvingValley`). Measured on a worker with `tools/thistlewake-profile.mjs`, each tile the median of three runs, over two runs: the river tiles 1,1 and 0,0 cost 92 to 102 ms with the profile (budget 105 ms) against 78 to 82 ms without it; tile 2,-1 about 61 ms against 80 ms. Stages: lattice 3 ms, heights 59 to 63 ms, ground 21 ms. The ravine routing costs 43 to 101 ms once per seed, paid by the first profiled tile.
- **Measures** (ratio to the baked tile; relief, slope, curvature, block64, drainage; out of the 0.75 to 1.25 band in bold):

| Tile | Seed 7 | Seed 11 | Seed 1234 |
|---|---|---|---|
| 1,1 | 0.81 1.03 0.88 0.99 0.86 | 0.85 0.84 0.91 **0.64** **0.16** | 0.91 0.95 0.89 0.90 0.86 |
| 0,0 | 0.93 1.10 0.81 **1.29** 1.14 | 0.90 0.97 0.80 1.11 1.10 | 1.06 0.91 0.83 0.94 1.05 |
| 2,-1 | 1.09 1.13 0.79 **1.26** 0.87 | 1.23 1.09 0.79 1.19 0.94 | 1.01 1.11 0.80 1.23 0.96 |

- **Limits.** Four measures of 45 are still out. The drainage of tile 1,1 seed 11 is held by the start river's bed: cut along a line drawn over the ground, it rises over the swells, by about 8 m upstream of the ford on seed 11, and the shallow ford rises about 4 m on every seed, so water ponds behind them. A bed that only falls downstream is the next step. The generated rivers draw no water surface, so the generated side of the capture pair shows a dry channel.

### A falling bed and water on the generated rivers (M-2047)

- **Bed.** The start river's bed is set every 16 m along its line (`startBedAt` in `start-river.ts`): the coarse ground less the channel's depth, shallow at the ford, then fitted to the closest profile that falls all the way from the higher exit to the lower (pool adjacent violators). The channel floor within the channel's reach (24 m) is laid on it: cut through a swell, raised over a hollow. Keeping instead the lowest point upstream cut up to 8.5 m into the ground at the ford of seed 11. The ford stays where it was put.
- **Water.** A generated tile a river reaches carries the water every 8 m (`water` of `generateTile`): the level and the distance to the river's line. The start river fills 60 percent of its channel's depth over its bed (0.45 m at the ford), within half its reach; another river 60 percent below the ground it was cut from, only where it cut, and never over its banks. `region-water.ts` draws it where it stands over the ground, never on a dry bed, with the baked river's material and moving current (`riverMaterial` and `riverFlow` in `region-river.ts`, one texture per scene), brighter towards the channel's edge. No mist: it stays over open water. The river sheets face the sky; the pools and the cold lake keep the reversed winding they were tuned under in M-2000, since lit from above the pools blow out to white.
- **Cost.** The start river is searched only within its channel's reach. Measured on a worker, each tile the median of three runs, over two runs: the river tiles 1,1 and 0,0 cost 94 to 104 ms (budget 105 ms) against 80 to 85 ms without the profile; tile 2,-1 56 to 62 ms against 80 to 84 ms. Stages: lattice 3 ms, heights 62 to 65 ms, ground about 20 ms. The ravine routing costs 41 to 77 ms once per seed.
- **Measures** (ratio to the baked tile; relief, slope, curvature, block64, drainage; out of the 0.75 to 1.25 band in bold):

| Tile | Seed 7 | Seed 11 | Seed 1234 |
|---|---|---|---|
| 1,1 | 0.81 1.01 0.85 0.99 0.88 | 0.85 0.84 0.88 **0.63** **0.16** | 0.91 0.94 0.86 0.89 0.88 |
| 0,0 | 0.93 1.09 0.79 **1.29** 1.15 | 0.90 0.94 0.78 1.10 1.10 | 1.06 0.91 0.81 0.94 1.05 |
| 2,-1 | 1.09 1.13 0.79 **1.26** 0.87 | 1.23 1.09 0.79 1.19 0.94 | 1.01 1.11 0.80 1.23 0.96 |

- **Limits.** The falling bed did not move the drainage of tile 1,1 seed 11: the river was not what held it. That tile lies on a broad crest of the Thistlewake hill noise, nearly flat: 3,191 hollows of the 4 m grid hold 84 percent of its cells (seed 7: 1,600 hollows, 50 percent), and too little water gathers anywhere for a ravine to form. Shallow rills from less water did not move it either (0.17). Its fix is in the relief itself (the broad crests of the hill noise), which moves every other measure too: the next step. Block64 stays out on seed 7 (1.26 to 1.29).

### The generated start becomes the game's start (M-2005)

Operator decision (2026-12-11): the Thistlewake start square is generated from the world seed, so each game starts on different ground, and the two measures still out of band (the plateau of tile 1,1 on seed 11, block64 on seed 7) are settled after the switch, in the Thistlewake relief.

- **Switch.** `generateTile` applies the Thistlewake start profile by default; `startProfile: false` keeps the ground of the baked square's border, which the pinned golden tests of the generator still check. The game generates the start square in place of the baked one; `?start=baked` draws the baked square, to compare them (`biome-look:start-pair`). The baked data stay in the repository for now.
- **Arrival.** A new game's arrival is chosen as before (`chooseArrival`), on the generated ground before the waterways cut it (`generatedGround`), away from the start river (`startRiverNear`) and above its water (`startWaterAt`). The browser tests' crossing point is the nearest point of the river past the ford's shallows (`startDeepWater`): the ford itself is waded.
- **Old saves.** Version 10 saves stood on the baked square. They load as version 11, marked `moved`: the company arrives at the generated arrival as a new game would (one code path), its orders and saved camera are dropped with the places they pointed at, and the campfire, the residents and the pack move by the leader's own move (`moveSession`), so the camp stays round the company. Inventories, needs, wounds and stock are kept. The journal says the land has changed and the camp followed. Loot left on the ground keeps its old offsets from the start.
- **Horizon.** The Thistlewake profile now reaches every Thistlewake tile in game. Its creases go deeper than its crests rise: on tile 6,0 the ground lay 8 to 12 m under the coarse field on average, and up to 17.7 m, over the 15 m the horizon sinks under the detail tiles. The horizon's field adds the profile's slow hills (`horizonHeightAt`): the horizon then stands at most 7 m over the ground and lies on it on average (-0.5 to 0.1 m on seeds 1, 7 and 11), but its 128 m cells cannot hold the 220 m swells, so it stays up to 10 m under their crests; the horizon test checks the mean within 5 m and the lowest point within the swells' 16 m swing there, instead of 5 m at every point.

### Grain, shore and the plateau of tile 1,1 (M-2049)

- **Grain without a grid.** The 4.6 m grain was one value noise on the axes, whose cells drew square patches and figures of eight in the ground's colour, which follows the slope. It is now the sum of two value noises on lattices turned against each other and 1.2 times apart in size, scaled by 1.15 so the sum keeps the slope of one noise. A first try 1.47 times apart raised the 2 m curvature to 1.24 to 1.29 times the baked one; at 1.2 it stays at 0.78 to 0.89.
- **The horizon back on the ground.** The distant horizon added only the slow hills of the profile, so its 128 m samples stayed up to 16 m under the 220 m swells. It now adds the whole slow relief (`thistlewakeRelief`: hills, swells and the mid roll): on tile 6,0 the horizon stands within 1 m of the ground on seeds 1, 7 and 11 (mean -0.1 to 0.0 m), and the horizon test holds Thistlewake to the 5 m bound of every point again, as Saltmeadow. Building the horizon field (stride 4) took 297 to 312 ms after the change and 309 to 405 ms before on the same desktop under a CPU quota, a printed `CHECK horizon field` line in `coarse-field.scenario.test.ts` (1142 ms on a worker under a load of 34 to 41, so the line is printed, not bounded).
- **A shore that follows the ground.** A river's water was drawn on whole 8 m cells, and the dry corners of an edge cell sank under their ground, so the shore ran along cell diagonals in steps. A dry corner beside a wet one now takes the mean level of its wet neighbours when its ground stands above it: the sheet stays flat and the ground cuts it along its own contour (`region-water.ts`, tested).

Measured on a worker host, under a load of 27 to 37 (ratios to the baked tile):

| Tile | Seed | relief | slope | curvature | 64 m blocks | drainage |
|---|---|---|---|---|---|---|
| 1,1 | 7 | 0.81 | 0.97 | 0.85 | 0.98 | 0.95 |
| 1,1 | 11 | 0.84 | 0.77 | 0.89 | 0.63 | 0.22 |
| 1,1 | 1234 | 0.91 | 0.89 | 0.87 | 0.89 | 1.03 |
| 0,0 | 7 | 0.93 | 1.07 | 0.79 | 1.28 | 1.20 |
| 0,0 | 11 | 0.90 | 0.92 | 0.78 | 1.09 | 1.14 |
| 0,0 | 1234 | 1.06 | 0.88 | 0.82 | 0.94 | 1.10 |
| 2,-1 | 7 | 1.09 | 1.13 | 0.78 | 1.26 | 0.88 |
| 2,-1 | 11 | 1.23 | 1.08 | 0.78 | 1.19 | 0.93 |
| 2,-1 | 1234 | 1.01 | 1.10 | 0.78 | 1.22 | 0.96 |

4 of 45 measures are outside the tolerance: the plateau of tile 1,1 on seed 11 (64 m blocks 0.63, drainage 0.22) and the 64 m blocks of seed 7 on tiles 0,0 and 2,-1 (1.28, 1.26). The costs of that run (127 to 224 ms per tile; heights 152 ms, ground 39 ms) are not a measure of the profile: the host was loaded.

Captures (`biome-look:start-pair-<place>`, a worker host with an NVIDIA card, light theme), read by eye, not measured: on the fords of seeds 7 and 11 the generated shore follows the ground in curves, with no step along the 8 m cells, where the baked square shows a sharp bend in its river; no square patch shows in the ground's colour from 150 m on any of the three seeds or on the plateau, whose colour reads as round blotches. Two defects seen there are not from this change and stay open: on seed 1234 a flat, untextured khaki surface covers the ground west of the ford and the river's sheet shows over a crest behind it (the same surface is on the M-2005 arrival captures, and the horizon change does not move it); and the generated plateau shows no plants in the human view, where the baked one has them.

Five changes were measured against the plateau and none moved its drainage past 0.29: creases on the broad crests of the hills, a valley floor falling 4 percent towards the river, a creased grain (curvature 1.5 to 1.7 times baked), finer folds on the broad crease floors, and ravine nodes moved off the lattice. Read on the hillshades, the cause is not a parameter: the baked hills are cut by a branching network of gullies every 30 to 60 m, and the generated ones are smooth slopes with a grain. Seeds 7 and 1234 drain because their slopes are steady; the plateau of seed 11 drains only through such a network. The straight lines at right angles on the seed 11 hillshade do not move with the ravine nodes; where they come from is not checked. Bringing the plateau in band needs an erosion pass at that scale, a step of its own.

### Planting of the generated start (M-2064)

The generated start looked bare beside the baked square. Both are planted by the same rules (`src/render/ford-plants.ts`): every plant is at home in proportion to the meadow share of the ground mix, its clumps and the river banks. The plants were not missing; the meadow was. A slope wore the generated ground to bare earth at the plain rate (squared slope times 4), so the four start tiles kept a meadow share of 0.47 to 0.81 with 10 to 38 percent of the ground under 0.3, where the baked tiles keep 0.79 to 0.83 and none under 0.3. Thistlewake's meadow now wears at half that rate (`thistleSteepRate` 2 in `tile-field.ts`, weighted by the Thistlewake profile; heights unchanged, the ground checksum of the fixed tile re-pinned). The generated start also hands its own river to the plants and the ground: the region scene passed the baked river to both, so plants kept off a river that is not there and grew on the generated one.

Measured with `node tools/flora-density.mjs` on a worker (load under 1), tiles 0,0 to 1,1, expected plants per hectare (a 100 m square) with the patchiness of each kind (spread of its count between the 100 m squares, over its mean):

| Kind | Baked | Seed 7 | Seed 11 | Seed 1234 |
|---|---|---|---|---|
| Grass | 90.7 (0.18) | 85.1 (0.26) | 91.0 (0.24) | 95.7 (0.20) |
| Flowers | 1.8 (0.25) | 1.6 (0.34) | 1.8 (0.32) | 1.9 (0.25) |
| Weeds | 1.9 (0.31) | 2.1 (0.45) | 1.9 (0.47) | 1.7 (0.37) |
| Ferns | 0.2 (0.57) | 0.2 (0.63) | 0.2 (0.61) | 0.2 (0.58) |
| Shrubs | 3.3 (0.34) | 3.1 (0.42) | 3.3 (0.39) | 3.6 (0.35) |
| Rocks | 8.9 (0.38) | 10.7 (0.60) | 8.8 (0.66) | 7.4 (0.50) |
| Wood | 0.1 (0.75) | 0.1 (0.81) | 0.1 (0.80) | 0.1 (0.75) |
| Trees | 0.1 (0.44) | 0.1 (0.52) | 0.1 (0.48) | 0.1 (0.44) |

Every kind of every seed lands within 25 percent of the baked density, from 0.83 (rocks, seed 1234) to 1.20 (rocks, seed 7); the tool exits 1 otherwise. A rate of 1.5 left the rocks of seed 1234 at 0.74, and 1.8 at 0.79 with the rocks of seed 7 at 1.14. The same plants are built as on the baked square, so the build cost per 100 m is the baked one. The generated ground is a little patchier (rocks 0.50 to 0.66 against 0.38): its slopes vary more than the baked ones.

Captures of seed 11 (light, NVIDIA A2000, plants built: `data-flora-pending` false at each shot): at the ford the generated meadow carries its tufts, flowers and shrubs like the baked one. At the place named the plateau (800, 768) the generated ground is a hillside 30 to 60 m below the baked plateau with a slope near 0.5, and the human camera faces it: flowers show as specks, but grass blades are not told apart from the olive ground there, where the baked shot sees its tufts against the light. The rules plant it (meadow share 0.35 to 0.55 on that slope, no river, no block), so it is the view, not the planting, that differs; not proven on screen.

### Gullies between the ravines (M-2056)

The generated hills were smooth between the 32 m ravines, hundreds of metres apart, where the baked ones are cut by gullies every 30 to 60 m. The water now runs twice over the start hills (`erosion.ts`, shared by both passes): the ravines on the 32 m lattice as before, then the gullies on a 16 m grid. The gullies' ground is the 32 m ground less the ravines already cut, with a 48 m roll of 2 m that gathers the water of an even slope into branches; a gully forms where about a fifth of a hectare drains through one line (6 cells of 256 m²), cuts up to 2.5 m with the root of its water, and its nodes are moved up to 5 m off the grid by a hash, so its runs read as curves and not as a circuit board of 0, 45 and 90 degree steps. The grain is calmed by up to 60 percent on the floor of a ravine or gully, where its bumps left pits.

Measured on a worker host (load 9 to 14, ratios to the baked tile):

| Tile | Seed | relief | slope | curvature | 64 m blocks | drainage |
|---|---|---|---|---|---|---|
| 1,1 | 7 | 0.81 | 1.01 | 0.79 | 1.01 | 0.85 |
| 1,1 | 11 | 0.84 | 0.80 | 0.81 | 0.66 | 0.23 |
| 1,1 | 1234 | 0.91 | 0.90 | 0.86 | 0.89 | 1.03 |
| 0,0 | 7 | 0.93 | 1.07 | 0.79 | 1.28 | 1.22 |
| 0,0 | 11 | 0.90 | 0.92 | 0.78 | 1.10 | 1.15 |
| 0,0 | 1234 | 1.06 | 0.90 | 0.77 | 0.96 | 0.97 |
| 2,-1 | 7 | 1.09 | 1.14 | 0.79 | 1.27 | 0.85 |
| 2,-1 | 11 | 1.23 | 1.10 | 0.79 | 1.20 | 0.84 |
| 2,-1 | 1234 | 1.01 | 1.12 | 0.80 | 1.23 | 0.91 |

The same 4 of 45 measures as before stay out: the plateau of tile 1,1 on seed 11 (64 m blocks 0.66, drainage 0.23) and the 64 m blocks of seed 7 on tiles 0,0 and 2,-1. A tile costs what it did: 117 to 126 ms on the hilly tiles and 78 to 81 ms on the prairie, against 122 to 128 and 80 to 82 ms for main on the same host minutes apart (heights 84 ms per tile); the hilly tiles were over the 105 ms budget before this change too. The routing paid once per seed goes from 43 to 81 ms to 90 to 146 ms.

Tried and dropped, measured on the same tool: gullies on an 8 m grid (a circuit board of straight runs; with their floors held falling on the real ground they sawed canyons through the crests the filled pits let the water cross, relief up to 5.6 times baked); the grain combed down the slope as rills in the frames of the four cell corners (the plateau's drainage rose to 0.35 to 0.40, but the curvature fell to 0.4 to 0.7 and the blended frames drew a woven pattern on the 32 m cells); narrow furrows over the round grain (no change: the grain hid them).

Read on the hillshades, the baked hills carry far denser rills, 5 to 10 m apart and combed down the slopes in fans, than the gullies drawn here; the plateau of seed 11 is flat at the 64 m scale (its 64 m blocks are two thirds of the baked ones), which no carving of a few metres changes. Still open: that plateau and the 64 m blocks of seed 7, the cost budget, and the defects M-2049 noted on seed 1234 and the plateau's plants.

Two defects showed on the captures of seed 1234 and are fixed. The distant horizon kept the Thistlewake hills where the tiles fade them into the start valley, so a flat khaki sheet stood over the valley at 150 m: `horizonHeightAt` now multiplies the hills by `startValley` like the tiles do (pins of `coarse-field` re-pinned). The start river's bed is raised over the hollows of the valley floor and its water stood up to 6.8 m above the dry bank beside it (tile 0,0), a sheet hanging over a crest: `holdUnderBanks` in `tile-field.ts` lowers each water point inside a tile to the ground of its dry neighbours, edge points left so two tiles agree. `start-water.scenario.test.ts` fails at 6.8 m without it and passes under 1 m with it; the human capture of seed 1234 shows no sheet over the crest any more.

The generated plateau of seed 11 looked bare in the M-2049 captures because they were taken before the plants were built: the flora wait of the start-pair capture gave up after 10 s (it now waits up to 60 s and logs `flora pending`). With the plants built the generated plateau shows its rocks but still almost no grass, where the baked one has tufts: not fixed here, left to a follow-up (the ground cover planting reads the ground mix and stops 150 m from the start).

### The baked square deleted (M-2067)

The generated start has been the game's start since M-2005; M-2067 deletes what it replaced.

- **Deleted:** the baked assets (`assets/region/thistlewake/`: 36 tiles, `world.bin`, `world.png`, `region.json`, 27 MB),
  their offline baker (`tools/terrain/`), the baked border data and its tools (`baked-border.ts`, `baked-border-data.ts`,
  `tools/bake-border.mjs`, `tools/baked-ground.mjs`, `tools/bench-world-border.mjs`), the tile decoder worker that
  fetched baked tiles, the baked river ribbon, the horizon's baked coarse map and the `?start=baked` developer setting.
- **The start square's rules stay, by geometry.** The planting and the look keep the start square's own rules inside it
  and give way to the biome's over 768 m outside it, measured from the square's sides (`start-square.ts`, x and y from
  -2048 to 4096) instead of the baked border's distance: the same values, so every pinned checksum is unchanged
  (world-tiles, tile-field, start-river, start-water, start-meadow). The region (`region-terrain.ts`) is a constant: the
  36 tiles of the square, 512 cells of 2 m, the start at 1030, 1030, so old saves load where they were.
- **The comparisons keep their numbers.** The baked measures the start was tuned against (relief, slope, curvature,
  64 m block relief and drainage of tiles 1,1, 0,0 and 2,-1; plants per hectare and patchiness by kind) are stored in
  `tools/reference/thistlewake-baked.json`, read by `tools/thistlewake-profile.mjs` and `tools/flora-density.mjs`.
- **The river is heard from the start river:** the nearest point of its line, at its water's level
  (`startRiverNear`), replaces the nearest point of the baked ribbon.
- **The Studio's World tab** draws the generated field alone, outlines the start square and compares its seams like any
  other tile's.

## Biome relief: Lanternfell and Ochre Steps double their amplitudes (M-1958)

The written intent ([biomes.md](biomes.md)) is terraced canyons with very high relief for the Ochre Steps and highland mountains for Lanternfell. Measured on main with `node tools/biome-relief.mjs` (12 tiles of 1024 m well inside each biome, seeds 7, 11 and 1234, one 513 x 513 tile each), the generator delivered hills:

| Biome | Relief per tile, median / max | Ground over 35 degrees, median / max | Jump over 16 m, median / max | Altitude of the tiles |
|---|---|---|---|---|
| Lanternfell before | 57.0 / 88.9 m | 0.00 / 0.0 % | 6.8 / 11.2 m | 108 to 282 m |
| Lanternfell after | 112.7 / 172.8 m | 0.70 / 13.6 % | 12.0 / 22.8 m | 121 to 453 m |
| Ochre Steps before | 41.2 / 118.9 m | 0.00 / 13.5 % | 9.4 / 53.2 m | -31 to 142 m |
| Ochre Steps after | 59.6 / 197.5 m | 0.41 / 25.2 % | 12.3 / 91.8 m | -69 to 244 m |
| Thistlewake, Saltmeadow | unchanged to the decimal | | | |

The knobs, doubled: the Lanternfell coarse amplitude `240 * relief^2` is `480 * relief^2` (`coarse-field.ts`) and its crest `crestHeight` is 38 then 90 (`biome-lantern.ts`); the Ochre coarse step 26 is 52 (`coarse-field.ts`), the mesa `stepHeight` 13 is 26 and the ravine `slotDepth` 64 is 128 (`biome-ochre.ts`). The cost of a tile does not move (Ochre about 190 to 200 ms, Lanternfell about 245 to 250 ms, measured on a worker, before and after).

**The stored height range is wider.** The doubled Lanternfell summits reach 453 m in the tiles sampled and the coarse field alone reaches 434 m for seed 11, so the old 400 m top clipped them into flat summits. A stored height now covers -160 m to 640 m (`heightRange` of `tile-field.ts`, `generatedHeightRange` of `coarse-field.ts`, `storedRange` of `world-relief.ts`; the renderer and the Tile relief layer read it). A step of the 16-bit scale is 12.2 mm instead of 8.5 mm. Because every stored height is rescaled, the pinned height checksums of every generated tile changed, Thistlewake and Saltmeadow included; their metres did not: the pixel checksums of those tiles are byte for byte what they were, and `tools/biome-relief.mjs` prints the same relief, jumps and altitudes for them before and after.

**Rivers and roads of the plan** (coarse field, one segment is about 256 m, measured with the same seeds): the slope along the Lanternfell rivers went from a median of 1.1 degrees (max 7.1) to 2.2 degrees (max 13.2), the Lanternfell roads from 1.0 (max 6.1) to 2.2 (max 9.8), the Ochre rivers and roads from a median 0.4 to 1.1 degrees (max 2.6 to 5.9); no segment is over 15 degrees. The fine ground, the mesas and the ravines cut across these routes at a finer scale than the coarse field and was not measured.

**Saves.** A game that already stands in Lanternfell or the Ochre Steps sees different ground there after this change: heights are a pure function of the seed, so a camp built on the old slope may now sit on a cliff or in a hollow. The Thistlewake start square, which is baked, does not move.

## Biome relief 2: Lanternfell massifs (M-1985)

Lanternfell grows from hills into massifs. Knobs, old to new: coarse amplitude `480 * relief^2` becomes `1250 * relief^2` (`coarse-field.ts`); `crestHeight` 90 becomes 200 (`biome-lantern.ts`); the stored range max 640 becomes 1400 in `coarse-field.ts`, `tile-field.ts`, `src/app/world-field.ts` and `src/app/world-relief.ts` (the min stays -160). Other biomes keep their formulas, so their heights stay the same in metres; only the encoded integers change, so every pinned height checksum was re-pinned (pixel checksums did not move, except Lanternfell's).

Quantisation step of the stored Uint16: 0.0122 m (800 m span) becomes 0.0238 m (1560 m span), far below what a person can see.

Measured (`node tools/biome-relief.mjs`, 12 tiles x 3 seeds), main then now: Lanternfell relief median 112.7 to 246.2 m, max 172.8 to 401.3 m; share above 35 degrees median 0.70 to 14.07 percent, max 13.6 to 39.7 percent; altitude 121..453 to 158..961 m; tile cost about 265 ms. Ochre, Thistlewake and Saltmeadow real heights are identical inside their areas (worst difference 0.018 m, quantisation). Tiles in the blend zone along the Lanternfell border do change, up to about 177 m, because the blend now carries the taller Lanternfell ground.

Re-pinned height checksums: coarse field seed 7, the fixed tile (`world-tiles`, `tile-field`), the coarse tile golden, Thistlewake tiles (0,0) and (-1,0), the Ochre ravine tile, the pinned river tile, the baked-border blended tile, three Lanternfell tiles (heights and pixels) and three Saltmeadow tiles (heights only).

Slopes on plan routes through Lanternfell (3 seeds, 124 river and 157 road segments, coarse field): rivers median 2.2 to 5.3 degrees, max 13.2 to 30.2; roads median 1.8 to 4.3, max 9.8 to 22.8. A few road segments pass 20 degrees; they are a known defect, not lowered here.

Saves: camps already placed in Lanternfell see different ground under them.

## Biome relief 3: graded roads in Lanternfell (M-1988)

The massifs of M-1985 left some plan roads steeper than a road can be. `road-grade.ts` grades the ground along them. For each chain of road segments it samples the highland ground (coarse field plus the ridges of the Lanternfell profile) eight times per segment, smooths it lightly and limits the climb between samples to a grade of 0.25 (about 14 degrees; forward and backward passes settle it). Where the ground is gentler the profile is the ground; where it is steeper the road cuts into the hill or rides above it. `generateTile` then blends each sample of a Lanternfell tile towards the graded height: fully within 6 m of the road, fading to nothing at 64 m (`roadGradeReach`), multiplied by the Lanternfell weight so every other biome keeps its exact heights. A second road index with the 64 m reach (`wideRoads`) feeds it; `roadDistanceSquared` and the 14 m bed keep their meaning. The waterway test margin of a tile grows from 40 to 72 m, which only makes more tiles run their (unchanged) water tests.

Measured on the 2 m tiles (`node tools/road-slope.mjs`, 32 m steps along every road piece that lies inside Lanternfell, seeds 7, 11 and 1234), before then after: steps over 20 degrees 0.0, 0.0 and 3.0 percent, then 0 on all three; steepest step 19.6, 16.5 and 24.5 degrees, then 15.1 on all three; steps over 14 degrees 9.6, 1.0 and 7.0 percent, then 30.3, 19.1 and 20.5 percent (the graded road rides at its limit on the steep stretches, by design). Tile cost of the tiles a road crosses, median 276, 279 and 283 ms before and 291, 282 and 291 ms after on a loaded worker. Hashes of the 2 m heights of seven sample tiles of Thistlewake, Ochre Steps and Saltmeadow (seed 7) are identical before and after.

Not measured: how the cut and fill read on screen away from the captured crossing, and rivers (left as they are; gorges may stay steep). Saves: camps and positions near a Lanternfell road see ground that moved by tens of metres at most.

## Biome relief: the town terraces stop at their fade (M-1991)

After the Lanternfell massifs (M-1985) a camera 120 m up over the ridge foot at (3896, 11960), seed 11, showed parallel yellow lines across the slope. The cause is in the generator, not the shader: the lantern town pulls the ground onto 6 m treads inside a fade that ran out to 1000 m, and on a massif face those treads are a scarp every 30 to 40 m. A scarp is steeper than 0.5, which is where the ground blend (`steep` in `tile-field.ts`) turns to full trodden earth, so each riser is drawn as one thin yellow line. An earth-weight map and a hill shade of the 800 m square round the spot (`tools/m1991-profile.mjs` while diagnosing, not kept) show about twenty of those lines before the change.

The fix: `townFade` is 700 m (it was 1000 m), so the treads stay in the ring they were written for, and inside the fade the riser band spreads over the whole tread as the pull weakens (`cliffFrom * tame`, `1 - (1 - cliffTo) * tame`; at full pull it is the old 0.45 to 0.55 band). Measured on the stored tiles, seed 11, along the uphill line through the spot over 300 m: the slope standard deviation is 0.148 before and 0.093 after, the autocorrelation peak of the slope at 30 m (the lines) is 0.44 before and none after. Share of ground with a full earth weight on the four tiles round the town: 3.5, 6.4, 2.9 and 10.1 percent before, 2.1, 2.7, 1.7 and 6.8 after; the two tiles farther out are identical. The town tile's golden checksums are re-pinned on the tree that holds both this change and the graded roads (M-1988): heights 3564237231 to 1044998866, pixels 1229378699 to 1997514233; the lake and highland tiles keep theirs. Road steps over 20 degrees after the merge stay at 0.0 percent for seeds 7, 11 and 1234 (`node tools/road-slope.mjs`), so the shorter fade and the road bed do not fight.

## Rivers that run downhill and a seeded large relief (M-2118, M-2119)

- **Routed rivers.** Between two control points away from the start square (and at least 2.2 km from the Lanternfell cold lake) a river is routed by `src/sim/world/river-route.ts`: a least-cost path over an absolute 256 m lattice of the ground, within a 640 m corridor of the straight line, where climbing costs 60 m per metre and going down is cheap, smoothed twice. The plan's rivers keep their course on the start square and near the lake.
- **River beds.** `riverBeds(seed)` in `coarse-field.ts` gives each river line a divide (its highest node) and lets the bed fall both ways from it, so no river climbs a ridge. The coarse field blends toward the bed within 96 m (floor 30 m), and not within 1.5 km of the lake. The horizon field is capped under a river so a gorge is not filled.
- **Known limits.** The Ochre Steps keep gorges of 120 to 150 m; the lake zone keeps the plan's course, where a river may still climb.
- **Large relief.** `src/sim/world/macro-relief.ts` draws from the seed four mountain chains (crests of 90 to 180 m, tapered at both ends) and four basins (25 to 50 m deep) and adds them to the coarse field, faded to nothing over the start square and its 2 km apron. Only exact operations are used (segments and smoothsteps). The biome regions are still the plan's: giving each seed its own regions is the next slice of M-2119.
- **Roads.** The roads are routed by the same code with a grade cost (the square of the climb over the run, times 40, both ways): they follow contours and take gentle slopes. Each road is routed once for both its indexes. Fords and bridges where a road crosses a river are the next slice of M-2120.
- **Tests.** `river-beds.test.ts`, `macro-relief.test.ts`, `road-route.test.ts`; the pinned checksums of the coarse field, the tiles and the handedness baseline moved with the terrain. Test files that read the rivers build them once in `beforeAll`, because a first build costs about 25 ms and the per-test budget is 100 ms.
