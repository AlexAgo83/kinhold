# Broad plan

Approved by the operator on 2026-12-05. It fixes the layout of the whole world, the Broad, and where Thistlewake sits in it. [thistlewake-plan.md](thistlewake-plan.md) stays the plan for the region itself.

![Plan of the Broad](broad-plan.svg)

The Broad is 32,768 m per side (about 1,074 km²), north up. The map is generated from the seed: every game has its own map, and this layout is the rule the generator follows. Every part of it is playable: detail at 2 m is computed on demand around the party, anywhere. Thistlewake is the first region refined by hand; the others follow, one mission each.

## Frame

Coordinates are metres, `x` east and `y` north, in the same frame as the region's `start` (`src/render/region-terrain.ts`), so saved positions stay valid. The world spans x from -10240 to 22528 and y from -16384 to 16384. Thistlewake, the starting region, is the 8 × 8 km square x from -3072 to 5120 and y from -3072 to 5120; the ford stays at the current start (1030, 1030).

In `broad-plan.svg` (900 × 900, the map from 30 to 870), one pixel is 8192 / 210 = 39.01 m: `x = -3072 + (px - 213.75) × 39.01`, `y = 5120 - (py - 318.75) × 39.01`. The coordinates below come from that conversion; treat them as the layout, and let the generator vary shapes around them from the seed within about 1 km.

The [in-game map](world-map.md) keeps north up and puts east on the left. The right-handed 3D camera sees east to its left when it faces north, so the map lines up with that view.

## Biomes

See [biomes.md](biomes.md) for what each biome is. These places are the fixed plan; [biome-layout.md](biome-layout.md) moves the biomes per seed (first slice: the layout only). Polygons, corners in order:

| Biome | Where | Polygon |
|---|---|---|
| Lanternfell | highlands to the north: cold lakes, pines, the source of the river | (-10240, 16384) (22528, 16384) (22528, 12288) (14336, 9206) (12308, 6164) (4116, 7178) (-4076, 6164) (-10240, 7178) |
| Saltmeadow | salt flats to the east, the Close on their edge | (22528, 12288) (22528, -16384) (13322, -16384) (12308, -8192) (11254, -2028) (12308, 6164) (14336, 9206) |
| Ochre Steps | canyons to the south, where the river sinks into a gorge | (-10240, -6164) (-2048, -7178) (4116, -5110) (11254, -6164) (13322, -16384) (-10240, -16384) |
| Thistlewake | meadows in the centre-west: the river, the farms, the start | everything else |

Inside them: dark pine woods in Lanternfell around (-7158, 13302) (-3062, 14356) (-1034, 11274) (-5130, 9206); two ravine fields in the Ochre Steps, (6144, -10220) (10240, -9206) (11254, -13302) (7158, -14356) and (-6144, -9206) (-2048, -8699) (-1034, -13302) (-5130, -14356); a cold lake at (2048, 13825); a salt pan at (17408, -6144).

## Places

| # | Place | Anchor | What it is |
|---|---|---|---|
| 1 | Lanternfell | (3062, 12288) | the lantern town, in terraces |
| 2 | Furrow market town | (7158, 3082) | market of the Furrow farms |
| 3 | Salt post | (14336, -2575) | relay of the Compact at the end of the Long Road |
| 4 | The Close | (16364, 4096), dome radius about 1300 m | sealed Saalmun dome; the circle of the Stilled beside it |
| 5 | Prisers' hideout | (-1034, -11274) | in the canyons |
| 6 | Dust Teeth camps | (6144, -9206) | in the southern ravines |
| 7 | Thistlewake ford | (1030, 1030) | the start, with the fourteen places of the Thistlewake plan |

## Links

| Link | Control points |
|---|---|
| Great river, north to south | (2048, 16384) (2555, 13302) (1034, 9206) (2048, 6164) (527, 3082) (1034, 1014) (2048, -1014) (1541, -4096) (2555, -7178) (2048, -10220) (3062, -13302) (3062, -16384) |
| Tributary from the east | (9226, 7178) (7158, 4096) (4116, 1521) (2048, -1014) |
| Long Road, west to east | (-10240, -507) (-5130, 0) (-1034, -1014) (1346, -1248) (5130, -1014) (9226, -2028) (14336, -2575) (17418, -1014) (22528, 0) |
| North track | (1346, -1248) (527, 4096) (2048, 8192) (3062, 12288) |
| South track | (1346, -1248) (-20, -5110) (-1034, -9206) (-1034, -11274) |
| Wanderhills trail, diagonal | (-8212, -14356) (-2048, -6164) (6144, 1014) (12308, 7178) (20500, 14356) |

Inside Thistlewake, the river course of [thistlewake-plan.md](thistlewake-plan.md) wins over the coarse points above.
