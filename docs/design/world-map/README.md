# World map: island and ocean

Mockups `world-A-mockup.png` and `world-B-mockup.png` (two seeds, drawn by hand for the idea): the start region near the middle, three regions round it, ocean on every side, rivers that run downhill from the mountains to the sea.

`world-A-biomes.png` and `world-B-biomes.png` are the real coarse field for seeds 4101 and 9277 (`npx tsx tools/world-top.ts <seed> <out.png>`, no browser): ground shaded by height, sea in blue, biome tint, the seven places marked.

## Slice 1 (M-2150): island and ocean

`src/sim/world/island.ts` gives `islandLand(seed, x, y)`: 1 over the whole inland, falling to 0 across a 600 m beach band, with the shore bent by seeded value noise (no sin or cos). Beyond the shore the ground goes to a sea floor of -60 m. Land is kept round every place, the start square and its apron, the cold lake and the salt pan. Interior ground does not move: the lake, town, lagoon and edge tile checksums are identical to main.

Known limits, for the next slices: the kept zones are circles and show as round bulges on the shore; the biome polygons are still the fixed plan, so the middle is all Thistlewake; the sea is a height only (no water plane or horizon yet); the plan woods at the north-west edge and the Ochre ravines in the far south sit partly in the sea; rivers still end at the old plan ends.

## Slice 2 (M-2153): biomes on the island

`src/sim/world/biome-layout.ts` replaces the fixed plan polygons in `biomeWeightsAt`. Thistlewake is a core round the start square (mean radius 8.3 km, bent by noise up to 20 percent; the 8 km square plus a margin and the furrow market are forced Thistlewake for any seed). Round it, three sectors cut by a pseudo-angle (a ratio, no sin, cos or atan2): Lanternfell north and west, Saltmeadow east, Ochre Steps south. The seed moves each border by up to 0.1 and noise wobbles it by 0.08 (pseudo-angle units, about 1.5 to 2 km at the shore); every border fades over 900 m. `biomePolygons` and `biomeAt` stay as the plan's data, and every place keeps its plan biome for any seed (`biome-layout.test.ts`).

Pins changed only where the layout reaches: the coarse field, the highland, lagoon and edge tiles, the full tile (8, 0) and the pinned river tile (2, 5), the Checksum-layer tile and tile (14, -9). The lake, town and pan tiles are identical. Three tests moved with it: the horizon-fit Lanternfell spot (now (4500, 11000), inland), the Long Road strip tiles (Thistlewake east: Saltmeadow ground hides the strip, as before) and the saltmeadow pan tile.

Known limits: the core is a blob close to a circle; the ravine fields, woods and the salt pan of the plan still sit at their old places and now fall into other biomes in places; the map screen labels still use the plan polygons (`biomeAt`); the Saltmeadow ground hides the road strip.

## Slices to come

3. Rivers by flow, with lakes. 4. Map screen and horizon with the sea. 5. Places and roads.
