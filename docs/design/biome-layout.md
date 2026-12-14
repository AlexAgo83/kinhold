# Biome layout per seed

Today the outer biomes lie in the same places for every seed: `layoutWeights` (`src/sim/world/biome-layout.ts`) keeps Thistlewake as a core round the start square and cuts the rest of the island into three fixed sectors, Lanternfell north and west, the Ochre Steps south and Saltmeadow east (see [broad-plan.md](broad-plan.md)). The seed only bends the core and nudges the borders. This work lets the seed move the biomes, in four slices.

## Slice 1 (M-2241): the layout, not yet in the game

`ringOf(seed)` in `src/sim/world/biome-layout.ts` gives a ring: the pseudo-angle of three borders and the order of the three outer biomes between them. `ringWeights(ring, x, y)` draws it with the same core, fade and wobble as `layoutWeights`, so a ring can replace today's sectors without changing anything else. Nothing in the game reads a ring yet.

### The rule

- **The core stays.** Thistlewake keeps its core round the start square, bent by the seed as today, and the start square is Thistlewake for every seed.
- **The land round the core is a horseshoe.** The core nearly meets the island's west coast, so the land round it is open on the west. A sector across that gap held land on both sides of the core with sea between, and Lanternfell came out in two pieces (seeds 11 and 1019014744, among others, when the ring could turn freely). The first border is therefore put on the **west pinch**, the direction between pseudo-angles 1.4 and 2.6 where the island has least land outside the core (`westPinch`), and the three biomes follow one another along the horseshoe.
- **Each biome keeps its land.** Each sector is widened or narrowed until it holds as much of the seed's island as the biome holds with today's sectors, counted in 512 m cells. The core is off the middle of the island, so a sector facing the short west side, mostly sea, needs a wider angle than one facing east. Fitting by area over the whole plan, sea included, left the Ochre Steps a thin strip of coast on some seeds.
- **Each biome is one piece.** A ring is kept only if the largest piece of each biome's land holds at least 80 percent of it (`landPieces`, `oneLand`). Today's sectors themselves hold 83 to 100 percent over 300 seeds: the core's circle leaves a few cells of the west coast apart.
- **Saltmeadow is on the coast.** Every sector runs from the core to the sea, so this holds for every ring; the tests check that Saltmeadow has more than 20 cells of shore.
- **The seed picks the order.** It tries the six orders of the three biomes from a seeded one on and keeps the first whose biomes are each one piece. If none does, it keeps today's sectors. None of 600 seeds needed that fallback.
- **Only exact arithmetic is used.** Directions are pseudo-angles (0 east, 1 north, 2 west, 3 south), as in the rest of `src/sim/world`: no sine, cosine or arc tangent.

### Any order (M-2244)

Slice 1 also kept Lanternfell and the Ochre Steps on opposite sides, their sectors' middles at least 1.4 pseudo-angle units apart. On the horseshoe that left only two orders, Saltmeadow always in the middle on the east, and over 600 seeds one of them came out 508 times: the six rendered seeds all looked alike. The operator chose to drop the rule, so any of the six orders comes out, about equally often (56 to 71 seeds each of 400), and Lanternfell may border the Ochre Steps. The same seeds now:

![Today's layout of seed 11, then the rings of seeds 11, 1, 4101, 7922, 15841 and 1019014744](world-map/biome-layout-seeds.png)

Panels: north is up and east is right; dark green Lanternfell, pale Saltmeadow, ochre the Ochre Steps, light green Thistlewake, blue the sea; the square is the start square and the white dots are the plan's places. Rendered with `node tools/biome-layout-render.mjs --seeds 11,1,4101,7922,15841,1019014744 --out docs/design/world-map`, which also prints, for each seed, the order, the separation and the land of each sector against today's as CHECK lines. It needs no browser.

### Tests

`src/sim/world/biome-layout.scenario.test.ts` checks the rules over 24 seeds and the reported ones: the first border on the west pinch, all six orders come out, each biome's land within 2 percent of today's for the fitted sectors and within 15 percent once drawn (the core's bent edge, which a moved sector meets elsewhere, moves it by up to 12 percent), one piece of land per biome, the start square in Thistlewake, Saltmeadow on the coast. The suite is a scenario test: fitting a ring samples the island, about 3 ms a seed.

## Slices to come

2. **The game reads the ring.** `coarse-field.ts`, and through it the heights, the tiles, the dressing and the map, read `ringWeights(ringOf(seed))` instead of today's sectors. The plan's places keep their biome today (`biome-layout.test.ts`); once the biomes move, either the places move with their biome or they are placed per seed, and the roads with them. The determinism checksums change and are recorded again.
3. **The rest of the plan follows.** The fixed polygons of `world-plan.ts` (`biomePolygons`, `biomeAt`) and their readers (`biome-lantern.ts`, `road-grade.ts`, `dressing.ts`) and the map's label anchors (`world-map-image-labels.ts`) read the seed's layout.
4. **Checks in the game.** Captures of several seeds from the GPU capture host: the Broad map and a view of each biome, the frame time on the Mac bench, and a save made before the change loaded after it.
