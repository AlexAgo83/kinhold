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

## Slice 2 (M-2245): the game reads the ring

`coarse-field.ts` reads `ringWeights(ringOf(seed))`, so the heights, the tiles, the dressing and the looks follow the seed's layout. What the plan pinned to a biome moves with it, through `followBiome(seed, x, y, clearance?, keepFrom?)` in `biome-layout.ts` and the caches of `seed-places.ts`:

- **Places.** Each plan place keeps its distance from the core's middle and its share across its biome's sector, carried to the sector the ring gives that biome. It then moves along its ray to the nearest point on bare land (without the land kept round the places) well inside its biome. Where the ray finds none, the share turns a twentieth at a time across the sector. Over 300 seeds every place lands in its biome and on land. Places in the core (the market, the ford) stay.
- **Features.** The cold lake, the salt pan and the two ravine fields move the same way, with 1.8 km of their biome's land round them, and the lake 1.8 km from the lantern town so its rim stays clear of the terraces. The lagoon follows the salt post. Over 149 seeds three lakes still have part of their rim outside Lanternfell.
- **The lake on a slope.** A seed may lay the lake on Lanternfell's flanks. A moraine raises the ground on the low side to 1.5 m over the level for 220 m past the shore, so the water is held.
- **Sea level.** Moved, the low Saltmeadow can lie over a hollow of the macro relief. Inland ground is now held smoothly at 4 m over the sea level, so no hollow floods.
- **Roads and rivers.** The Long Road, the Wanderhills trail and the Great river keep their course. The north and south tracks from the ford run to their place through a midpoint when the place moved, and a spur joins the salt post to the nearest Long Road point. The river code and the springs keep clear of the lake where the seed puts it.
- **Visits.** The region session gives `placesOf(worldSeed)` to the exploring code, so a visit counts where the place is.

### Tests

Tests that read a plan coordinate now read where the seed puts it: places, the town, the lake, the lagoon, the ravine fields and the tiles round them. The gorge tests use seed 12, which lays the Ochre Steps on the river's southern course as the plan did. Seed 7 lays Saltmeadow on rolling ground, so its pan tile is held under 6 m of range, not 3. The coarse, river, tile, Lanternfell and Saltmeadow checksums are recorded again.

Some seeds lay the Ochre Steps on the narrow north coast, where the ravines cut lower ground: slice 4 checks it in captures.

## Slice 3 (M-2246): the rest of the plan follows

- **The Broad map.** The biome names stand where the seed's layout puts their plan anchor (`followBiome`), and the places where `placesOf` puts them; `mapLabels` takes the seed. A test checks over four seeds that each name is written inside its own biome.
- **The legend.** `seededBiome` is `biomeOf(seed, x, y)` in `biome-layout.ts`: the biome that weighs most in the seed's ring, the one the game draws.
- **The plan's polygons.** `biomePolygons` and `biomeAt` stay as the fixed plan, which `followBiome` carries from; no game code reads them any more. The coarse field's leftovers of the polygon outlines (the outline shift layers, the fade width, the polygon imports) are gone.
- **Features.** The ravine fields, the cold lake and the salt pan moved in slice 2. The dark pine woods of broad-plan.md were never drawn from coordinates: the pines grow with Lanternfell's weight (`dressing.ts`), so they follow it already, as do the looks (`biome-look.ts`) and the road grade.

## Slices to come

4. **Checks in the game.** Captures of several seeds from the GPU capture host: the Broad map and a view of each biome, the frame time on the Mac bench, and a save made before the change loaded after it.
