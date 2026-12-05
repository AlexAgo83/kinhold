# Thistlewake plan

![Thistlewake plan](thistlewake-plan.png)

Approved by the operator on 2026-12-05. The plate shows the region seen from above (6 km square, north up), with the real relief of `assets/region/thistlewake/region.json` and the river polyline.

The region currently has terrain, river and a start point, but no places. This plan names eight of them, links them with tracks and dresses the empty plateaux.

## Coordinates

Region coordinates are metres, `x` east and `y` north, the same frame as `start` in `region.json` (start is at 1030, 1030). Each place is an anchor: snap it to the nearest gentle ground (slope under 15 degrees) within 80 m. Keep river places (ferry, mill, ford) on the river polyline.

| # | Place | Anchor (x, y) | Content |
|---|---|---|---|
| 1 | The ford (start) | 1030, 1030 | Crossing shallows on the meander where the party starts: stepping stones, reeds, a cart left on the bank |
| 2 | The beached ferry | 712, 1696 | Ferry wreck on the west bank, a small landing of planks and posts |
| 3 | The wheat hamlet | 1712, 1896 | Four to six huts and fences on the east terrace, wheat fields inside the polygon below |
| 4 | The toll | 1344, 256 | Gates across the riverside track, two huts and a fire |
| 5 | The Dust Teeth camp | 312, 656 | Raider camp in the western ravines: tents, hearth, crates |
| 6 | The stone ruin | 392, 2276 | Ruin on the western ridge |
| 7 | The mill | 1032, -344 | Water mill on the river downstream. No model yet: a simple placeholder (house and wheel) is accepted until one is made |
| 8 | The woods | polygons below | Denser trees on the western slope and in the north |

Wheat fields (place 3): (1432, 2216), (1992, 2296), (2072, 1856), (1952, 1496), (1472, 1536).

Woods, south-west: (-528, 16), (512, 256), (752, -624), (432, -1784), (-728, -1904), (-848, -864).
Woods, north: (352, 3856), (992, 3936), (1032, 2896), (752, 2216), (192, 2376), (32, 3096).

## Tracks

Footpaths, drawn as worn ground, linking:

- the ford to the hamlet;
- the ford to the toll, then on to the mill;
- the ford to the Dust Teeth camp;
- the ford to the ferry, then on to the ruin.

## The plateaux

All the relief sits in a band about 2 km wide along the river; four fifths of the map is flat and empty. Give the plateaux on both sides a reason to go there:

- hedgerows and copses;
- sunken lanes;
- rock outcrops;
- one secondary stream feeding the river;
- two small places to discover on each side (for example a shepherd's hut, a standing stone, a dead tree with a cairn, an abandoned well).

## Models

The place models were retired with the Ford slice and are intact at commit `e060009` (see [retired work](../retired.md#assets)): `ferry`, `wreckage`, `hut`, `gen-hut-a`, `gen-hut-b`, `gate`, `fence`, `tent`, `fire`, `ruin`, `wheat`, `cart`, `rock`, `reeds` and the unused flora props. Bring back only what the places use, with their `THIRD_PARTY.md` and manifest entries.
