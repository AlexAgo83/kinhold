# Biomes and colour script

Approved by the operator on 2026-12-02. Each biome has its geography, vegetation, weather and above all its light. The colour script shows one view per biome at four times of day; the engine's colour grading tables follow it. Days stay bright everywhere; nights are blue and readable, never black.

## Biomes

### Thistlewake: grassland and river, the temperate heart of the Broad
- Relief: gentle hills, a wide river with fords, groves.
- Vegetation: tall grass, thistles, willows, lone oaks. The weeping willows (`willow_01`, 9.9 m, and the leaning `willow_02`, 8 m, each with an orthographic impostor beyond 94 m like the pines) and the thistles (`thistle_01` in flower, `thistle_02` gone to seed) are Kinhold's own, built in Blender by `tools/animation/flora_thistlewake.py`. They are Thistlewake species kinds in `src/sim/world/dressing.ts` and, unlike the other biomes' species, also grow in the start square. A willow grows only within 35 m of a river's line: the start square's own river or the plan's waterways (`riverDistance` of the dressing, the `water` field of a plant in `src/render/biome-plants.ts`). Tall grass and lone oaks are not built yet.
- Weather: short showers, west wind, river mist at dawn.
- Wildlife: herds, birds; Wanderhills cross in spring.
- In play: starting area, water, game, Furrow villages.
- Palette: far #9fb7a3, mid #8db255, near #6f9a3e, accent #5a7d33.

### Ochre Steps: terraced canyons, dry heat
- Relief: stepped mesas, gorges, rope bridges.
- Vegetation: thorny shrubs, short grass, rare acacias. The thorn bushes (two variants) and the acacia are Kinhold's own, built in Blender by `tools/animation/flora_species.py`, and grow only in Ochre Steps.
- Weather: heat, afternoon dust wind.
- Wildlife: lizards, vultures, wild goats.
- In play: scarce water, ore, Priser hideouts.
- Palette: far #e0b58a, mid #d9a55b, near #b5603f, accent #8c4a2f.
- Generated ground (procedural Broad, `src/sim/world/biome-ochre.ts`): the first biome profile, see [world-generation.md](world-generation.md). Two shapes sit on top of the coarse field and are weighted by the biome weight, so the border with the next biome blends:
  - **Mesas.** The height is pulled onto flat treads 13 m apart, joined by short cliffs (a cubic step between 38% and 62% of each step). The ground blend reads the cliffs as steep and turns them to bare earth.
  - **Ravines.** Inside the two ravine fields of [broad-plan.md](broad-plan.md), narrow slots up to 64 m deep (plus a 10 m sink of the floor) are cut along the ridges of a 220 m noise. The outline of a field moves with the seed by up to 600 m, inside the kilometre the plan allows.
  - The gorge of the Great river (M-2001, `coarse-field.ts`): the river entered the mesas at 74 to 95 m and climbed them with the steps, up to about 100 m higher. South of y -5000 it now keeps a bed that starts at 78 m and falls 3 m a kilometre southwards; ground above the bed is cut down to it on a floor 30 m either side of the river, with walls out to 96 m, and the profile lays no steps or slots on that floor. The cut only lowers the ground and comes in with the Ochre weight, so it fades at the biome edge. Along the course, seeds 7, 11 and 1234 sampled every 8 m: the bed falls from 74 to 95 m to 38 to 42 m, with local rises of 3.4 m at most (detail noise and the channel) against 14.6 to 18.1 m before. No road reaches the gorge, and it starts 2.2 km south of the baked square and its apron. Water stays scarce elsewhere: the Ochre Steps have no other river, pool or lake. Capture: `biome-look:ochre-gorge`.
  - Not yet: the ochre and red tints (the renderer blends only its three ground layers, so the generated ground can only lean on bare earth), rope bridges across the gorge, and vegetation.

### Saltmeadow: salt flats, glare and mirages
- Relief: white expanses with almost no relief, crusts and pools.
- Vegetation: red glasswort, grey tufts at the edges. The glasswort (a red tuft and a grey-green one, its tips turning red) is Kinhold's own, built in Blender by `tools/animation/flora_species.py` from jointed succulent stem cards, and grows only in Saltmeadow, in clumps. Its sea lavender (a rosette with lilac sprays, and a dried variant, `tools/animation/flora_biomes.py`) grows with it, and its reeds line the rivers in the reed marsh (docs/design/sub-biomes.md).
- Weather: glare, mirages; Sighs visible from very far.
- Wildlife: sparse, insects, waders near the pools.
- In play: salt and trade, a Close in sight, nowhere to hide.
- Palette: far #dfe3df, mid #ecebe3, near #f4f1ea, accent #b45a4a.

### Lanternfell: cool highlands, a town of lanterns
- Relief: plateaus and ridges, cold lakes, a terraced town.
- Vegetation: pines, heather, lichen on rock. The pines are Kinhold's own (three variants built in Blender by `tools/animation/flora_species.py`) and grow only in Lanternfell; heather and lichen are not modelled yet. A second plant, the juniper (a low dark conifer shrub, two variants, `tools/animation/flora_biomes.py`), grows there too, below the pines.
- Weather: fog, drizzle, first snows.
- Wildlife: wolves, deer, raptors.
- In play: timber, shelter, spill trade; long nights.
- Palette: far #8c96a6, mid #6e7a6c, near #4f5a4a, accent #2f3634.

## Times of day

| Time | Sky top | Horizon | Sun or moon | Grading tint (strength) |
|---|---|---|---|---|
| Dawn | #e7b9a1 | #f6dcc0 | #ffd9b0 | #f0c9a8 (0.25) |
| Noon | #7fb6d6 | #eae4cc | #fff6dc | none |
| Dusk | #6f6f9a | #efa874 | #ffc483 | #e89a6a (0.30) |
| Night | #1f2a44 | #43557a | #e9eef5 (moon) | #3a4a6e (0.62) |

The sun and the moon are glowing discs (`src/render/ford-light.ts`) that hang just inside the camera's far plane, so any ground, hill or horizon mesh in front of them hides them as they rise and set. Clouds sit on their own layer (`src/render/sky-dome.ts`, `src/render/sky-clouds.ts`): a dome of soft banks baked once from fixed-seed noise into vertex colours, drawn after the discs and tinted by the hour's fog colour, thinning toward the horizon. A disc behind a bank is dimmed by the cover there. The clouds do not drift yet.

### Light by biome

Each biome now changes the light it is seen in (`src/sim/world/biome-look.ts`, values from the operator-approved study v3 of 2026-12-11): RGB multipliers on the ground's vertex colours, on the plants and on the rocks (one colour per 64 m flora chunk, a thin-instance colour), a fog colour that the engine's own fog moves to by day and a density `(dry + add) * mul` on the region's base 0.00055, sun and sky fill multipliers, and a ColorCurves grading (hue, density, saturation, exposure). Light, fog and grading each go from their noon value to their dusk one by the engine's dusk term. The look is a pure function of the world seed and the position: the four biomes are blended by their weights, so borders fade, and the whole look fades to nothing over the 768 m apron, so the baked start square keeps the engine's light exactly. The renderer reads it where the camera stands, again once the camera has moved 8 m (`src/render/world-life.ts`, `src/render/biome-light.ts`); the ground reads it on a 3 by 3 grid per patch. The engine's evening was retuned with it (`daylightAt` in `src/render/ford-light.ts`): the sun warms from 16 h instead of 16 h 30, the dusk term starts at 16 h instead of 17 h, the sky fill turns gold with the dusk instead of staying blue, and a twilight fill keeps the ground light above the night's own through sunset. Ground light (sun and sky fill on a level surface, red over blue): 17 h 1.26 before, 1.64 after; 18 h 0.98, 0.96, 1.06 before (blue), 1.55, 1.27, 1.09 after; the lowest point from 15 h to 21 h was 0.36 at 19 h, now 0.46 at 19 h 30, under the 0.57 of 20 h, which is unchanged with the rest of the night. The sun disc takes the colour of its light times the biome's sun and swells by half at sunset. Captures of these biome looks taken before the horizon fix (M-1998) showed the horizon mesh, not the tiles, at the Thistlewake, Saltmeadow and part of the Ochre Steps study spots: judge the looks on captures taken after it. Known weak points left for the next slice: Ochre Steps still reads too orange, Thistlewake too lime, Saltmeadow yellow rather than white, the engine's dusk is weak (17 h close to noon, 18 h ground nearly black, the sun disc stays white) and the photographic sky cannot be recoloured per biome. Captures: `biome-light` and `biome-light-dusk` in `docs/captures.md`.

## Wind and motion

One wind blows over a region (`src/render/world-wind.ts`): each game day draws its bearing and breeziness from the day number, the change from one day to the next is eased over the first hour, and gusts of a few game minutes come and go. The same value drives what is seen and what is heard: `src/app/region-session.ts` passes its strength to the ambience, so the wind in the grass swells with the gusts on screen.

- Grasses, flowers, nettles, ferns and shrubs bend in their material's vertex shader (`src/render/flora-sway.ts`): the higher a vertex stands above the plant's foot, the further it leans, with a sway phase from where the plant stands. Rocks, stumps and trees stand still.
- Gusts cross the ground cover as a band of lighter tint moving along the wind (`gustAt`).
- Light life rides the wind around the view (`src/render/world-particles.ts`): leaves and blades on gusts, dust and pollen by day, fireflies from dusk to dawn, a few birds by day. Each kind is one pooled particle system with a fixed cap (half on the medium preset, none on the low preset).
- Reduced motion keeps the plants at a fixed lean, with no sway or gust passing, and removes the particles.

`src/render/world-life.ts` updates the light of the hour and all of this once a frame.

## Weather and its effect on play

- **Shower**: reduced view and covering noise; the squad is heard less, bows lose range.
- **Dust wind**: ochre and opaque, about 30 m of view; good for ambushes, bad for navigation.
- **Mirage**: the salt lies; distant silhouettes double and float, so a troop can look bigger than it is.
- **Fog**: Lanternfell disappears and only the lanterns guide; Tenders see through it.

## Seasons

Operator decision, 2026-12-02. The year of about 150 in-game days has four seasons of about 37 days. Seasons change play, not only the picture:

- **Harvests and stores.** Crops grow and are harvested by season; food must be stored for the lean season, and spoilage makes stores a choice.
- **Weather and roads.** Each season shifts the weather table of its biome; mud, floods and snow slow or close routes for caravans and travel.
- **Migrations and pressure.** Wanderhills and the Hillwake move with the seasons; raids grow hungrier at the end of the lean season, through the director's need term, never as a scripted attack.
- **Each biome has its own cycle.** Thistlewake: spring rains and a harvest season. Ochre Steps: a dry season of heat and dust and a short wet season. Saltmeadow: a white season of glare and a grey season of salt winds. Lanternfell: a real winter of snow, short days and cold that needs fire and clothing.
- **Sound and image follow.** Grading, foliage, ground cover and ambience change with the season, within the colour script of each biome.
- **Not in The Ford slice.** Milestone 0.2 runs a few in-game days in one season; seasons arrive with the world scale.

## Production rules

- **One grading table per biome and time.** Four gradings per biome (dawn, noon, dusk, night), interpolated by the hour and blended across biome borders.
- **Fog takes the sky colour.** Distance pales and blues far planes; this creates immensity far more than draw distance does.
- **Night stays readable.** A strong cold moon, crisp silhouettes, warm fires and lanterns. Teal from Sighs and spill is the only cold light that glows.
- **Vegetation is planted by rules.** Each biome declares its species, densities by slope and altitude, and tints; everything is instanced, never placed by hand.

## Lanternfell ground profile

The generated Lanternfell ground (`src/sim/world/biome-lantern.ts`) adds three shapes to the coarse field, weighted by the biome weight so borders blend. Ridges: domain-warped ridged noise raises steep pine slopes where a slow highland band is strong and leaves plateaus where it is weak. Basin: a round hollow at the cold lake of the plan, pulled onto one flat bed that the lake fills (see "Still water" above). Terraces: within about 500 m of the lantern town the ground is pulled onto 6 m treads. The lake and the town move with the seed by up to 300 m. The ground blend leans towards bare earth (0.35 instead of 0.15), which reads as grey rock and dark soil under the cold palette.

## Still water: Saltmeadow's pools and Lanternfell's cold lake

Both are drawn by `src/render/region-water.ts`, per generated tile, the way the river is: a sheet that runs
into the relief so the ground draws the shore (a dry corner of a wet cell drops just under the ground and
the depth test cuts the sheet at the bank). A Saltmeadow pool fills its hollow to 8 cm below the brim; how
far down the hollow a sample lies is the pool share already packed in the ground's alpha byte, times the
pool depth (0.45 m), so the pools need no new data. They are a pale, glossy sheet that mirrors the glare.

The cold lake is worked out by the simulation (`coldLake` in `biome-lantern.ts`). The coarse ground under
its basin is not level (up to about 120 m of fall across it on seed 1), so the basin pulls the ground onto
one flat bed 42 m below the lowest coarse ground of its shore circle, and the water fills it up to that
lowest shore less 3 m. `biome-lantern.scenario.test.ts` measures it on seeds 1, 7 and 11: 0.94, 0.92 and
1.18 km2 of water, 26 to 30 m deep, the shore at least 0.9 m above the water everywhere, and no ground
under the level within 200 m past the drawn radius. The water is dark and cold. At dawn a soft, patchy mist lies
1.5 m over its open water (`lakeMist`): it rises from 4 h 30, is thickest from 5 h 30 to 7 h 30 and is gone by 9 h.

## Planting by biome on generated ground

`src/sim/world/dressing.ts` holds the first planting table, as a multiplier on Thistlewake's meadow planting per plant kind (grass, flower, weed, fern, shrub, rock, wood, tree): Lanternfell 0.8, 0.7, 0.6, 2.2, 1.6, 1.3, 1.2, 1.9; Saltmeadow 1.1, 1.6, 1.6, 0.2, 0.4, 0.5, 0.3, 0.15; Ochre Steps 0.2, 0.15, 0.8, 0, 0.5, 2.6, 2.4, 0.12. The values are a first guess from the descriptions above, not tuned by eye: the Ochre Steps and Lanternfell are beyond the walkable ring today (the company reaches 2 km beyond the baked square), so only the Thistlewake meadow and the blend at its edge have been seen in game.

## Saltmeadow ground profile

The generated Saltmeadow ground (`src/sim/world/biome-saltmeadow.ts`) adds four shapes to the coarse field, weighted by the biome weight so borders blend. Pans: where a slow pan band is strong the ground is level apart from a crust cut by a network of cracks 4 cm deep (ridged noise on a 6 m wavelength). Pools: round hollows 45 cm deep with a flat bed, so a later water pass can fill each to one level. Dunes: where the band is weak, at the edge towards the neighbouring biomes, ridges up to about 3 m high. Lagoon: a hollow 1.4 m deep and about 400 m across beside the salt post, moving with the seed by up to 300 m. There is no salt texture yet: the ground leans towards bare earth (0.6 instead of 0.3), the palest of the three existing layers, and a salt layer is a later asset.

### Saltmeadow ground colour

A generated tile that Saltmeadow reaches (and only such a tile: every other tile keeps its alpha byte at 255 and its bytes as they were, checked by the pinned checksums of Thistlewake tile 8, 0, of the Ochre Steps and Lanternfell tiles) carries the salt of each sample in two ways. The white crust of a pan lays up to 0.85 of the pale pebble layer (`bed-diff`, grey beige) in the ground weights, in place of the earth the profile leans on. The alpha byte, which the ground shader never reads, packs the crust and the damp edge of the pools in two nibbles (255 minus crust times 16 plus pool, `src/sim/world/salt-ground.ts`), and the renderer reads them back (`src/render/salt-tint.ts`) as a vertex colour that multiplies the ground: the crust brightens it, with the blue lifted most because the meadow tints it multiplies are yellow green, and a pool edge darkens it to a damp grey brown. No texture file was added and no layer: this is the cheapest way that keeps the baked square and the other biomes exactly as they were. The cracks are 4 cm deep and are not shown by colour: a vertex is 2 m apart, so the crust reads as one pale field, not as polygons. Open: a real salt texture with its own normal map would show the polygons and the pool rims; the tint values were read on three captures by eye, not tuned against the palette (far #dfe3df, mid #ecebe3, near #f4f1ea): in daylight the pans read white grey, but at night the lifted blue turns the ground saturated blue, so the tint needs a pass that keeps the blue lift to the day light (a tint from the light, or a retint of the layer in the shader).

The blue of the salt follows the light (`src/render/salt-light.ts`, `src/render/salt-tint.ts`). The crust lifts the ground chain's blue by 2.5 to turn the yellow green of the meadow tints into white under the yellow noon light; under the moon, whose light on the ground is about 1.9 times bluer than at noon (`groundCooling` in `src/render/ford-light.ts`), the same lift painted the salt a saturated blue (measured on seed 1 at the spot of the walk, mean of a salt patch: 85, 107, 142 at 21 h, blue over red 1.68; 110, 133, 169 at 2 h, 1.53). The patches that carry salt now rewrite the blue of their vertex colours when the light cools or warms, by `cooling ** -0.35` of the noon lift and never below the red and green lift, a couple of patches a frame: 85, 107, 107 at 21 h (1.27) and 109, 133, 134 at 2 h (1.22), a pale cold grey where it was blue. The day is as it was: 208, 208, 208 at 12 h and 162, 158, 159 at 18 h, before and after, because the scale stays 1 whenever the light is as warm as noon or warmer. Ground without salt carries no salted vertex and is untouched.

