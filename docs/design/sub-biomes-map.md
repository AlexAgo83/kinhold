# Sub-biomes on the world map

The world map tints each cell of the coarse 128 m grid with the sub-biome that wins there (`src/app/world-map-subbiomes.ts`), pulling the biome colour 45 % toward the sub-biome's own tint (`src/ui/sub-biome-legend.ts`). A sub-biome wins a cell when its biome weight times its share function (the pure functions of `src/sim/world/sub-biome.ts`, fed with the field's height, a slope and crest read from the field and the distance to the rivers) is above 0.4; the dark pines count a little less so a rarer neighbour beats them. No change to the simulation or saves. The map's side card has a second legend, "Sub-biomes" / "Sous-biomes", with the twelve names and swatches (all twelve, not only the ones on screen).

## Frames (`world-map/sub-biomes-map/`)

`world-map-seed-11-all-fr.png` and `world-map-seed-7-all-fr.png` (whole map revealed, French):

- Readable: snow and dark pines against the grey scree in the south of Lanternfell, the pale dune ground of Saltmeadow, the orange badlands and the lighter mesa of the Ochre Steps. Roads, rivers, contours and names stay on top and legible.
- Weak: Thistlewake's flood meadows and birch copses are green on green, so they barely separate from the meadow; Saltmeadow's reed beds and creeks are narrow strips that the 128 m grid blurs.
- Open: the legend lists all twelve names rather than the ones in view; a later pass could stronger-tint the green sub-biomes or hatch narrow ones.

Measured: the grid is computed once per seed with the terrain paint; the map scenario test stays inside its time budget.
