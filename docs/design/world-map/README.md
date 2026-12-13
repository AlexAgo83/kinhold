# World map: island and ocean

Mockups `world-A-mockup.png` and `world-B-mockup.png` (two seeds, drawn by hand for the idea): the start region near the middle, three regions round it, ocean on every side, rivers that run downhill from the mountains to the sea.

`world-A-lakes.png` and `world-B-lakes.png` are the real coarse field for seeds 4101 and 9277 (`npx tsx tools/world-top.ts <seed> <out.png>`, no browser): ground shaded by height, sea in blue, biome tint, the places marked, the rivers as lines and the basin lakes as dark discs.

## Slice 1 (M-2150): island and ocean

`src/sim/world/island.ts` gives `islandLand(seed, x, y)`: 1 over the whole inland, falling to 0 across a 600 m beach band, with the shore bent by seeded value noise (no sin or cos). Beyond the shore the ground goes to a sea floor of -60 m. Land is kept round every place, the start square and its apron, the cold lake and the salt pan. Interior ground does not move: the lake, town, lagoon and edge tile checksums are identical to main.

Known limits, for the next slices: the kept zones are circles and show as round bulges on the shore; the biome polygons are still the fixed plan, so the middle is all Thistlewake; the sea is a height only (no water plane or horizon yet); the plan woods at the north-west edge and the Ochre ravines in the far south sit partly in the sea; rivers still end at the old plan ends.

## Slice 2 (M-2153): biomes on the island

`src/sim/world/biome-layout.ts` replaces the fixed plan polygons in `biomeWeightsAt`. Thistlewake is a core round the start square (mean radius 8.3 km, bent by noise up to 20 percent; the 8 km square plus a margin and the furrow market are forced Thistlewake for any seed). Round it, three sectors cut by a pseudo-angle (a ratio, no sin, cos or atan2): Lanternfell north and west, Saltmeadow east, Ochre Steps south. The seed moves each border by up to 0.1 and noise wobbles it by 0.08 (pseudo-angle units, about 1.5 to 2 km at the shore); every border fades over 900 m. `biomePolygons` and `biomeAt` stay as the plan's data, and every place keeps its plan biome for any seed (`biome-layout.test.ts`).

Pins changed only where the layout reaches: the coarse field, the highland, lagoon and edge tiles, the full tile (8, 0) and the pinned river tile (2, 5), the Checksum-layer tile and tile (14, -9). The lake, town and pan tiles are identical. Three tests moved with it: the horizon-fit Lanternfell spot (now (4500, 11000), inland), the Long Road strip tiles (Thistlewake east: Saltmeadow ground hides the strip, as before) and the saltmeadow pan tile.

Known limits: the core is a blob close to a circle; the ravine fields, woods and the salt pan of the plan still sit at their old places and now fall into other biomes in places; the map screen labels still use the plan polygons (`biomeAt`); the Saltmeadow ground hides the road strip.

## Slice 3a (M-2158): tributaries from the chains

`src/sim/world/river-sources.ts` draws one river per mountain chain of the seed (`chainSprings` in `macro-relief.ts`: the highest point along each chain's spine). A spring must stand on land and outside the start square and its apron, and away from the cold lake. The river runs to the nearest control point of the Great river that lies at least 15 m lower (and is not much farther than the coast), else to the coast along a ray from the middle of the island. Control points every 2.5 km are moved sideways (at most 1.5 km, and 750 m from the previous one) onto the lowest ground, and a line whose control points would climb is dropped for the coast, or for nothing. The last point of a joined line takes the same move as the Great river's control point (`joinTargets` in `polylines.ts`), so the confluence has no gap. `waterways(seed)` appends the lines after the plan lines; the roads keep their numbering.

Measured on seeds 4101 and 9277: 3 seeded tributaries each next to the 3 plan lines (6 river lines), and the bed of all 6 never rises after its divide (`river-beds.test.ts` passes). The pins that moved: the coarse field heights only (and its copy in the handedness baseline); no tile checksum changed.

Known limits: the Great river still ends at the old plan ends, in the sea; the tributary's bed at its mouth is not forced equal to the Great river's, so a small step can show at a confluence; there are few rivers compared with the mockup (one per chain), and most reach the coast rather than the Great river; no lakes yet (slice 3b).

## Slice 3b (M-2159): higher chains, two springs per chain

The chains of `macro-relief.ts` now crest at 110 to 220 m (60 to 120 before), so they read on the map, and `chainSprings` returns the two highest points of each chain, at least 2 km apart. Measured on seeds 4101 and 9277: 4 and 5 seeded tributaries (7 and 8 river lines with the 3 of the plan; the rest of the springs stand in the sea, in the start apron or by the cold lake), and the bed of every line never rises after its divide. Pins that moved: the coarse field heights, the lake, town and highland tiles of Lanternfell, the full tile (8, 0) and the Checksum-layer tile, with their copies in the handedness baseline; the Saltmeadow and river tiles did not move. The macro-relief test now allows 400 m where two chains overlap.

## Slice 3c (M-2160): lakes in the hollows

`basin-lakes.ts` looks for hollows of the coarse ground on a 750 m lattice: a lake of 900 m radius whose level lies 0.3 m under the lowest ground of its ring (16 directions), at least 2 m over its middle, wholly on land (island and fade at 1.2 times the radius), outside the start square and its apron, 3.5 km from the cold lake and 1.8 km from any river; the six deepest at least 5 km apart. The bowls of `macro-relief.ts` are only 30 to 50 m deep and the ground of a biome moves more than that, so the lakes are found where the ground really is lowest rather than at the bowl centres. Nothing is carved: no ground height changed, no pinned checksum moved. The app gives the list to the renderer as `StillWater.lakes`, found on first use (about 0.2 s), and `region-water.ts` draws each as the cold lake is. Measured (seed 4101 / 9277): 3 and 3 lakes, levels 30 to 313 m and 63 to 387 m, 4 to 21 m and 2 to 15 m over their middle. Not yet seen in game (no capture of a lake taken), and a lake can stand on a slope of a hillside whose ring is uneven: the level follows the lowest shore, so the high side of the ring is dry bank.

## Slice 4 (M-2162): the sea in game

`island.ts` exports `seaLevel = -40` (the sea floor is -60): 20 m of water offshore, and under every inland coarse ground of the seeds tried (lowest -37.6 m on seed 7, island.scenario.test.ts), so no inland hollow is flooded. `region-sea.ts` draws one flat sheet at that level, 180 km on a side round the plan, so the sea runs on to the fog in every direction; the ground draws the shoreline by cutting it, as for the lakes. The app gives the level as `StillWater.sea`. Measured: 42.7 % (seed 4101) and 40.9 % (seed 9277) of the 32 km plan lies under the sea level. No ground height changed, no pin moved. The map labels now read the seeded layout (`seededBiome`, `layoutWeights`) and say "The company is at sea" where the island is under half land (`worldMapHereSea`). Capture: horizon scenario view `sea-east` (seed 11, Saltmeadow east shore, ground 2 m). Note: the beach slope falls from the inland height over 600 m, so a mountain coast (seed 11, south, 960 m) ends in a cliff into the sea; softening it would change heights and is a later slice.

## Map screen (M-2169): contour lines and a blue sea

`world-map-contours.ts` cuts the field heights with marching squares (no dependency; claw had suggested d3-contour). `paintTerrain` strokes, under the rivers, the coast at the sea level (blue ink), a fine brown line every 100 m of height and a stronger one every 500 m, and the sea is painted blue, deepening over 20 m, instead of the biome colours that used to show past the shore. `map-A-contours.png` and `map-B-contours.png` are `paintTerrain` of the full 32 m field for seeds 4101 and 9277. Measured: paintTerrain 554 ms before, 546 to 659 ms after (run to run noise is of that size); the contour pass visits each cell once for all levels.

## Plants and loot out of the water (M-2174)

`waters.ts` `standingWater(seed, x, y)` is true where the coarse ground lies under the sea level plus 1.5 m, or within a basin lake's radius plus 8 m and under its level plus 2 m, or likewise for the cold lake. `dressing.blocked` (trees, grass, bushes, berries) and the start-area river distance that loot, the arrival and the flora read (`startArea.river`, returned as -1 in open water) both use it. The start square is dry by construction and unchanged. Not seen in game.
## OpenSimplex2 for the macro shapes (M-2172)

`simplex.ts` is a vendored port of FastNoise Lite's 2D OpenSimplex2 and fractal sum (MIT, notice in the file and THIRD_PARTY.md; vendored because the simulation layer imports nothing outside itself, first tried as the npm package and refused by the architecture test). It replaces the value noise in the island coast (`island.ts`), the edge warp and swell of the chains (`macro-relief.ts`) and the core and borders of the biome layout (`biome-layout.ts`); the ground noise of the biomes, the start square and the rivers are as they were. Measured, seeds 4101 / 9277: land 56.9 / 56.3 percent, coast 129 / 126 km (108 / 106 km before), biome shares lanternfell/saltmeadow/ochre/thistlewake 19/26/21/34 and 18/26/21/35 percent (17/25/20/38 and 17/26/21/36 before), every place on land, every river bed never rising. The coast gains bays and islets. Pins that moved: the coarse field heights and weights, the full tile and the fixed coarse tile, the Lanternfell lake, town and highland tiles, the river tile, the Checksum-layer tile, and their copies in the handedness baseline; the Saltmeadow lagoon, pan and edge tiles did not move. The horizon-fit Saltmeadow spot moved inland to (15000, -2500) because the old one is near the new coast. Images: `world-A-simplex.png`, `world-B-simplex.png` (the previous slice's are `world-A-lakes.png`, `world-B-lakes.png`).

## Roads stop at the coast (M-2175)

The plan's road lines run to the edges of the plan, and the routing over the relief (`routeRiver` with `road`, a grade penalty of its own) was already in place; what was missing is the sea. `road-coast.ts` `cutAtCoast` keeps the stretches of a routed road that stand on land (ground at or over the sea level plus 1 m), ends a road exactly at the shore (bisection to about a centimetre) and starts a new run where it comes ashore again: a road that meets the sea is a landing, not a bridge. Roads that never meet water are unchanged, so no pinned checksum moved. Lakes of the hollows also keep 1.5 radii from any road. Measured (seeds 4101 / 9277): 70 / 65 km of road, 4 / 4 road ends at the shore, steepest segment 156 / 123 percent of grade. That steepness is real and not fixed here: the north track to Lanternfell climbs 258 to 685 m in 274 m on seed 4101 (its last stretch is not routed, being inside the 2.2 km kept round the cold lake) and the Wanderhills trail climbs 26 to 464 m in 342 m at (12222, 7963); a wider routing corridor (1.6 km) did not change them. `tools/world-top.ts` draws the roads in brown. Images: `world-A-roads.png`, `world-B-roads.png`.

## Slices to come

5. Places and roads.
