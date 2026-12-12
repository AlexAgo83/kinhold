# Thistlewake plan

Approved by the operator on 2026-12-05. It replaces the first plan, which only dressed the existing terrain: one straight valley with flat plateaux on four fifths of the map.

## Thistlewake in the Broad

![The Broad](broad-map.jpg)

Thistlewake is the hinge of the four biomes in [biomes.md](biomes.md): Lanternfell to the north, the Ochre Steps to the south, Saltmeadow to the east with a Close on its edge, and the Long Road of the Wheelwrights' Compact crossing from west to east. Each edge of the region announces the biome beyond it, and the horizon shows where the company will go: lantern lights to the north, ochre cliffs to the south, the pale dome of the Close to the east.

## The region

![Thistlewake plan](thistlewake-plan.jpg)

The illustration is the target layout (north up, about 6 km across). Mood views: [the ford at dawn](thistlewake-ford-dawn.jpg) and [the hills at dusk](thistlewake-hills-dusk.jpg). They set tone and perspective, they are not captures.

Coordinates are metres, `x` east and `y` north, in the frame of the region's `start` (`src/render/region-terrain.ts`). The detailed area spans x and y from -2048 to 4096. The ford stays at the current start (1030, 1030), so existing saves stay valid. Anchors are approximate: snap each to suitable ground within 100 m.

### Relief

The terrain was regenerated with `tools/terrain/erosion.py` (deleted with the baked square in M-2067) so that each quarter has its own shape:

| Zone | Where | Shape |
|---|---|---|
| North gorge | river above y 2900 | Rock walls 60 to 120 m high on both banks, a waterfall near (580, 3500) |
| North-east marsh | basin around (2110, 3260), radius about 600 m | Low, flat and wet: reeds, pools, mist at dawn |
| West butte and wood | butte top near (-1160, 3140), about 80 m above the valley; wood west of x 500 between y 1200 and 4000 | A rocky hill with the ruin on top, wooded slopes down to the river |
| South-west ravines | x below 0, y below 800 | Eroded ochre badlands, gullies and small cliffs, the first sign of the Ochre Steps |
| East hills | x above 2400 | Rolling hills 20 to 40 m high, hedgerows, lone oaks |
| Stone-circle hollow | around (3130, -610), radius about 250 m | A closed hollow, ringed by a hedge |
| Centre | around the ford | The meander and the terraces, kept gentle and readable |

River control points, north to south: (580, 4096), (730, 2900), (1150, 2300), (610, 1580), (1030, 1030), (1570, 1220), (610, 380), (910, -460), (1150, -700), (550, -2048). The meander loops east of the ford, with the stepping stones on its neck.

A tributary stream comes down from the east hills to join the river below the mill: (3430, 2600), (2710, 1400), (2350, 380), (1630, -460).

### Places

| # | Place (French name) | Anchor (x, y) | Content |
|---|---|---|---|
| 1 | The ford (Le gué) | 1030, 1030 | Start. Stepping stones on the meander neck, reeds, the company cart |
| 2 | The beached ferry (Le bac échoué) | 310, 1580 | Ferry wreck on the west bank, broken landing |
| 3 | The wheat hamlet (Le hameau des blés) | 2290, 2180 | Furrow hamlet: five or six gabled huts, fences, golden wheat fields around it |
| 4 | The stone bridge and toll (Le pont et son péage) | 1150, -700 | Stone bridge carrying the Long Road, timber toll gate on it |
| 5 | The caravan waystation (Le relais des caravanes) | 1810, -1300 | Shed, carts and a corral on the Long Road |
| 6 | The Dust Teeth camp (Le camp des Dents de Poussière) | -770, -700 | Tents round a hearth, hidden in the ravines |
| 7 | The ruined keep (La tour en ruine) | -1160, 3140 | Broken stone keep on the butte, with a view over the region |
| 8 | The gorge and waterfall (La gorge et sa cascade) | 580, 3500 | Where the river leaves the highlands |
| 9 | The reed marsh (Les roselières) | 2110, 3260 | Reed beds and pools, Reedrunners |
| 10 | The mill (Le moulin) | 2260, 410 | Water mill on the tributary. No model yet: a simple placeholder (house and wheel) until one is made |
| 11 | The stone circle (Le cercle de pierres) | 3130, -610 | Standing stones in the hollow, a faint teal glow: a Sigh site with spill, the first mystery |
| 12 | The hills (Les collines) | 3610, 1280 | Lone oaks, Ploddock herds, a trampled Wanderhill trail crossing diagonally |
| 13 | The Thistle wood (Le Bois-Chardon) | -590, 2120 | Dense oaks and willows: game, timber, cover |
| 14 | The ochre ravines (Les ravines ocre) | -1250, 380 | Gullies and small cliffs |

### Tracks

- The Long Road crosses the region west to east over the stone bridge, past the toll and the waystation.
- Footpaths: ford to hamlet; ford to ferry, then up to the ruined keep; ford to the bridge; bridge to the Dust Teeth camp; hamlet to the mill, then to the stone circle; hamlet to the marsh.
- Hedgerows and sunken lanes on the east hills.

### Horizon

Beyond the detailed area the distant world shows the neighbours: blue highlands with lantern lights to the north, ochre mesas to the south, and to the south-east a large pale dome with a teal seam, visible from the ford.

## Models

The place models retired with the Ford slice are intact at commit `e060009` (see [retired work](../retired.md#assets)): `ferry`, `wreckage`, `hut`, `gen-hut-a`, `gen-hut-b`, `gate`, `fence`, `tent`, `fire`, `ruin`, `wheat`, `cart`, `rock`, `reeds` and the unused flora props. Bring back only what the places use, with their `THIRD_PARTY.md` and manifest entries. The stone bridge, the keep, the standing stones, the mill and the dome are simple placeholders until art is made.
