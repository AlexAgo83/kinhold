# Sub-biomes

A biome is a weight at each point of the Broad (`biomeWeightsAt`, the seed's ring of biome-layout.md). A sub-biome is a weight inside its biome, from 0 to 1, read the same way. The weight that shows at a point is the biome's weight times the sub-biome's share there, so a sub-biome fades out with its biome at the border and never shows outside it. A share is a pure function of the seed, the position and what the simulation already knows there (height, slope, distance to water): the exact operations of the determinism kit only, with no trigonometry and no state. The ground, the plants and later the creatures and the loot read the weight as they read the biome weights.

The code lives in `src/sim/world/sub-biome.ts`. Each sub-biome there gives:

- a **share** before the biome weight (`snowShare`), and a **weight** that multiplies it by its biome's (`snowWeight`);
- what it changes, as multipliers the other layers read: here the pines' density and size (`pineDensityUnder`, `pineSizeUnder`).

## Pilot (M-2248): Lanternfell's snowy ridges

- **Where.** Snow lies above a snow line of 420 m, about the upper fifth of Lanternfell on most seeds: seeds 7, 11 and 12 have their 90th percentile of Lanternfell ground at 636, 408 and 467 m. The seed's slow noise moves the line up or down by 30 m in cells of 900 m. A crest holds snow lower: where the fine ground stands over the coarse ground by up to 6 m, the line comes down by up to 60 m. The snow grows from none to full over 120 m of height, centred on the line.
- **The ground.** A generated tile computes the snow at each sample and keeps it in its own byte array (`GeneratedTile.snow`), only on a tile with some snow. The three layer weights and the salt in the alpha byte are untouched, so no tile checksum moved. The worker sends the array with the tile. The renderer writes it into the alpha of the blend map it uploads (`blendMap` in region-tiles.ts: 255 for none, 0 for full; Saltmeadow's salt stays in the CPU copy for the vertex colours, and the shader never read that byte). The terrain shader patch (`snowSource` in ground-triplanar.ts) adds snow as a fourth layer after the three photographs' blend: a cold white with the pebble photograph's grain through it, held less on faces steeper than about 45 degrees. The vertex colour multipliers (meadow tints, biome tint) give way to white under the snow, so the snow is not tinted green.
- **The pines.** The dressing reads the snow at a chunk's middle from the coarse height: under full snow pines grow at 35 percent of their density and at 60 percent of their size (`createDressing`, `Dressing.size`, ford-flora.ts).
- **Not covered.** The horizon mesh and the baked start square carry no snow (alpha 255): the start square is Thistlewake, and the far ring shows the coarse colours. The world map does not draw snow yet.

## Scree slopes (M-2271)

- **Where.** Lanternfell's steep faces: the share is a smooth step of the slope from 0.45 to 0.70 (rise over run), times a fade to zero on a crest standing 6 m over its surroundings, times Lanternfell's weight; snow lies over it (`screeWeight`).
- **The ground.** The generator raises the pebble layer of the ground blend to the scree share (up to 0.95), so loose grey stone shows through the meadow on the slopes. No new data goes to the renderer: the blend already carries it.
- **Not covered.** The plants are not thinned yet (the dressing reads a chunk's middle, where no slope is known), no lichen, the path costs no more to walk, no captures yet.

## Tarns and peat bog (M-2272)

- **Where.** Lanternfell's hollows: the fine ground standing 1 to 6 m under the coarse ground round it (the opposite of a crest), on ground gentler than 0.12 rise over run, times Lanternfell's weight; snow and scree take the ground first (`bogWeight`).
- **The ground.** The generator wears the meadow layer to the earth layer by up to 90 percent and takes the pebbles out, so the hollows read as dark wet earth.
- **Not covered.** No standing pools, no cotton grass, the pines are not removed yet (the dressing has no hollow depth at a chunk's middle), no captures.

## Badlands (M-2273)

- **Where.** The Ochre Steps' soft slopes: a band of slopes from 0.08 to 0.35 rise over run (a smooth step in and out), times the Ochre Steps' weight (`badlandsWeight`).
- **The ground.** Stripes of 3 m of height (`badlandsBand`): the even stripes take the pebble layer up to 0.85 (grey clay), the odd ones the earth layer (ochre clay).
- **Not covered.** The plants are not removed (the dressing has no slope at a chunk's middle), no gullies, no captures.

## Mesa tops (M-2274)

- **Where.** The Ochre Steps' flat high ground: slope under 0.06 rise over run, and the fine ground at or over the coarse ground round it (from 0.5 m under, fully from 1.5 m over), times the Ochre Steps' weight (`mesaWeight`).
- **The ground.** The meadow wears away and the pebble layer comes up to 0.75: bare red-brown stone and dry earth.
- **Not covered.** The plants are not thinned (the dressing reads no slope at a chunk's middle), no wide views, no captures.

## Dune belt (M-2275)

- **Where.** Saltmeadow's low land by the sea: from 1 m over the sea level, fading out at about 10 to 14 m, in ridges 72 m long and 36 m across from a slow noise (`duneShare`), times Saltmeadow's weight (`duneWeight`).
- **The ground.** The meadow wears away and the pale pebble layer comes up to 0.9: pale sand ridges.
- **Not covered.** No marram grass, no wind side, no captures; none of the golden tiles of the scenario tests lies in a dune, so no checksum moved (a test shows the ridges exist).

## Reed marsh (M-2276)

- **Where.** Saltmeadow's ground along a river: from 6 m to 45 m from the river's line (a smooth step in, a fade out over the last 15 m), times Saltmeadow's weight (`reedWeight`). The distance is the one the tile generator already computes for the river bed.
- **The ground.** The meadow wears to the earth layer by up to 80 percent and the pebbles thin out: damp dark earth beside the water.
- **The reeds (M-2283).** Reeds (`reed_01`, `reed_02`, built by `tools/animation/flora_wetland.py`) grow in this band: the dressing's reed weight (Saltmeadow 1.8 deep) is multiplied by `reedShare` of the river distance. Pale green stems with brown plumes, 16 and 18 triangles.
- **Not covered.** No standing-water edge (only rivers), no slowing or hiding of the company, no captures; no golden tile lies in a marsh, so no checksum moved.

## Flood meadows (M-2277)

- **Where.** Thistlewake's low ground along a river: 8 m to 90 m from its line (a fade over the last 30 m), on ground no more than 1.5 m over its surroundings (gone by 3.5 m), times Thistlewake's weight (`floodWeight`).
- **The ground.** The meadow layer comes to 90 percent and the pebbles thin out: lush green grass.
- **Not covered.** No extra flowers or willows (the dressing is not touched), no captures; no golden tile lies in a flood meadow, so no checksum moved.

## Tidal creeks (M-2278)

- **Where.** Saltmeadow's low flats, within 6 m of height over the sea level: thin lines where a slow noise (cells of 70 m) crosses its middle (`creekShare`), times Saltmeadow's weight (`creekWeight`).
- **The ground.** The earth layer comes to 95 percent and the pebbles go: dark wet mud in winding lines.
- **Not covered.** No water in the channels (the lines are a ground colour only, not a depression), no glasswort, no captures; no golden tile lies on a creek, so no checksum moved.

## Birch copses (M-2279)

- **Where.** Thistlewake's higher ground: patches of a slow noise (cells of 160 m, over 0.55) on ground standing from 0.5 m under to 1 m over its surroundings (a smooth step), times Thistlewake's weight (`birchWeight`).
- **The ground.** Ground side only: the earth layer comes up by 35 percent of the patch, a little leaf litter under the future trees.
- **The birches (M-2283).** Birches (`birch_01`, `birch_02`, a single and a twin-stemmed tree) grow in the patches: the dressing's birch weight (Thistlewake 1.4) is multiplied by `birchShare` taken on high ground, since the dressing reads no crest at a chunk's middle. Pale trunk with dark scars and an oval crown of leaf cards, 444 and 748 triangles.
- **Not covered.** No captures. One golden checksum moved (a Lanternfell tile with a little Thistlewake weight at its edge).

## Dry wash oasis (M-2281)

- **Where.** The Ochre Steps' river beds on low ground: within 20 m of the river's line, fading out by 40 m, on ground no more than 1 m over its surroundings (gone by 3 m), times the Ochre Steps' weight (`oasisWeight`).
- **The ground.** The meadow layer comes back by 85 percent and the pebbles thin out: a green scrub band along the dry bed.
- **Not covered.** No acacias (no model), no water found by digging, no captures; no golden tile lies on an oasis, so no checksum moved.

## Dark pine hollows (M-2282)

- **Where.** Lanternfell's valleys: full below 240 m, gone by 320 m (the snow line is 420 m), times Lanternfell's weight (`darkWeight`, read from the coarse height).
- **The ground.** The earth layer comes up by 30 percent at full weight: a darker ground under the trees.
- **The pines.** In full hollows the pines grow twice as thickly (`pineDensityOver`, used in `createDressing`; the dressing's peak, which the renderer sizes its candidates with, is raised to match).
- **Not covered.** No taller pines (size is untouched), no captures. One golden checksum moved (Lanternfell tile).

## Nothing more to come

Each is one weight inside its biome, made the same way. Ordered by biome, not by priority.

### Lanternfell

1. **Tarns and peat bog (built, see above).** In hollows of the high ground (height under the mean of its ring of coarse samples), wet dark earth, standing pools and cotton grass; no pines. Reads the coarse relief like the basin lakes.
2. **Scree slopes (built, see above).** On steep faces under the crests, loose grey stone over the rock layer, no plants but lichen; the path costs more to walk. Reads the slope the rock share already uses.
3. **Dark pine hollows (built, see above).** In the valleys below the snow line, pines at twice the density and taller, a darker ground under them; the forest of broad-plan.md made into a weight instead of the whole biome.

### Saltmeadow

4. **Reed marsh (built, see above).** Along the lagoon's and the rivers' edges, tall reeds over damp earth; the company walks slower and is hidden. Reads the distance to standing water and rivers.
5. **Dune belt (built, see above).** Near the coast (`nearSea`), pale sand ridges with marram grass; reads the distance to the shore and the wind's side.
6. **Tidal creeks (built, see above).** Shallow channels across the flats near the pan, wet mud and glasswort; a grid of thin water lines in the ground's alpha.

### Ochre Steps

7. **Mesa tops (built, see above).** On the flat high ground between the ravine fields, bare red stone with dry grass and few thorns; wide views. Reads the height over the ravine fields' floor.
8. **Badlands (built, see above).** On the soft slopes at the steps' feet, grey and ochre striped clay, gullies, no plants; reads slope and height bands.
9. **Dry wash oasis (built, see above).** Where a dry river bed of the Ochre Steps crosses low ground, a line of acacias and green scrub; water found by digging. Reads the river distance as the willows do.

### Thistlewake

10. **Flood meadows (built, see above).** On the low ground along the Great river, lush green grass and flowers, willows; the hay meadows of the farmers. Reads the river distance and the height over the bed.
11. **Birch copses (built, see above).** On the rolling higher ground of the core, small birch woods in patches; reads a slow patch noise with the height.

## Checks

- `sub-biome.test.ts`: the snow grows with height, a crest holds it lower, it is a weight inside Lanternfell, the same point gives the same snow and the seed moves the line, the pines thin and shrink under it.
- `sub-biome.scenario.test.ts`: a high Lanternfell tile of seed 7 (tile -8, -4, about 700 m) carries a full snow array, a Thistlewake tile none.
- `ground-triplanar.test.ts`: the shader patch adds the snow after the three photographs' blend and refuses a shader it was not written against.
- Captures, on the GPU capture host, with the `biome-layout:<seed>` scenario (biome-layout.md, slice 4): its Lanternfell view lies under full snow on seeds 7 (a slope at about 650 m) and 1 (flat ground at about 480 m).

## Captures and tuning

- [Seed 7 before](world-map/snow-seed-7-before.png) and [first try](world-map/snow-seed-7-first-try.png): the snow covers the slope and the pine beside the company is smaller. The first white (0.88 to 0.95, multipliers lifted all the way) blew the exposure out on seed 1's flat snowfield: the whole frame turned white, and came back in the next view.
- A second try at 0.62 to 0.68 with half the lift held the exposure but read as sand.
- Kept: a cooler white of 0.74, 0.77, 0.84, multipliers lifted 85 percent of the way. [Seed 1 before](world-map/snow-seed-1-before.png) and [after](world-map/snow-seed-1-after.png): a pale blue-white snowfield with the pebble grain, the sky and the company exposed as before. Frame times in these views (16 to 38 ms mean) stay within the spread of the slice 4 captures.
- Open: the snow is a colour, not a material (no sparkle, no snow photograph); the pines under snow keep their summer green; the far ring and the map show no snow; the brightness still depends on the camera's exposure and should be checked at dawn and dusk.
