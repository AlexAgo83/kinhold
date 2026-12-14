# Sub-biome captures (M-2286)

`tools/capture.sh <branch> sub-biomes:<seed>` finds, for each sub-biome, a point where it is strong on the seed's Broad (the biome's weight, the coarse height's slope and ring mean, the river distance, the sub-biome's share) and shoots the company there at noon, on the GPU capture host. Seed 11 was shot; seed 7 was not.

Captures are in `world-map/sub-biomes/`, one per sub-biome.

## What reads

- **Badlands** (`05`): the soft slope is striped in grey and ochre bands; clear.
- **Oasis** (`07`): banded clay hills over a flat green-grey bed; reads, the scrub band is quiet.
- **Mesa tops** (`06`): flat dry earth with an acacia; reads as the plain Ochre Steps, little different from before.
- **Flood meadows** (`11`) and **birch copses** (`12`): lush meadow, thistles and birches show; the birch view stands at a lake edge, so the copse itself is not in frame.
- **Reed marsh** (`09`): reed stands and red glasswort along the shallow water; reads, small at this distance.

## What does not read yet

- **Dunes** (`08`): a pure white plane; too bright and bare for sand. The pebble layer was lowered from 0.9 to 0.6 in this change; not re-shot.
- **Creeks** (`10`): no line is visible, the flats look like plain meadow. The line width was doubled (0.035 to 0.07); not re-shot.
- **Scree** (`01`) and **dark pine hollows** (`04`): the frames show a near-black ground, with no grey stone to tell scree from soil (the view stands on a steep face in shade). Not diagnosed: the pebble layer there is itself dark under Lanternfell's tint.
- **Bog** (`02`): the chosen point is a cold lake and its bank, no wet dark earth in frame.
- **Snow** (`03`): a white slope as before (the pilot).

## Not done

Seed 7, the densities and heights of the new plants (reeds, birches, juniper, sea lavender, yucca, gorse) at human height, a second shot of the retuned dunes and creeks, and a diagnosis of the scree ground.

## The new plants at human height (M-2288)

`tools/capture.sh <branch> sub-biomes:11-plants` shoots each new species where the dressing plants it thickest (on land, on gentle ground). Captures are `world-map/sub-biomes/plants-11-0N-plant-<name>.png`.

- **Reeds** (`01`): the first shot showed one lone clump; with the density raised from 0.05 to 0.2 (second variant 0.035 to 0.14) the marsh edge carries tall brown-plumed stands at several distances. Reads well.
- **Birches** (`02`): pale trunks with oval crowns scattered over the meadow, in the right numbers. Reads well, no change.
- **Gorse** (`06`): one dark, boxy hedge shows at the right of the frame; the flowers are not readable at this distance and the shoots look black in shade. Weak.
- **Sea lavender** (`04`): a small lilac rosette at the right edge, far fewer than the glasswort beside it; it is only 0.5 m tall. Discreet.
- **Juniper** (`03`) and **yucca** (`05`): not seen. The densities were raised four times (juniper 0.01 and 0.006 to 0.04 and 0.025, yucca 0.006 to 0.02) and the patches widened (cut 0.35 to 0.15) and the frames did not change by a pixel, so the cause is not the density. The juniper frame is also blocked by a large pine. Not found: the registries (manifest, kinds, species table, planting table) list both, so a loading or weight path still has to be traced.

Not done: seed 7, a second look at the gorse's colour, a frame of the juniper off the pine, tracing why the juniper and the yucca do not draw.

### Juniper, yucca and gorse found (M-2289)

The planting was never the problem: the dressing gives non-zero weights over every chunk around the juniper, yucca and gorse capture points (juniper 1.28 to 1.55, yucca 0.80 to 1.16 of a peak of 1.17), and all three models are registered, shipped and loaded. They were drawn, but as near-black shapes: dark needle colours, strokes only 2 to 6 px wide on 256 px cards, and the 0.42 alpha cut-out of the loader drops thin strokes at a distance. Fix: thicker strokes, lighter colours (`flora_biomes.py`), alpha cut-out 0.3 for biome species (`ford-flora.ts`). After it the juniper stands out as dark green shrubs, the gorse as a green shrub with its flowers, and the yucca frame gains green, leafier shrubs. The juniper frame moved off the pines (the search skips points where the pine weight is above 0.8) and now lands on a snowy Lanternfell slope, where the shrubs read well against the snow.

Still to do: a yucca frame where the spiky rosette and the flower stalk are clearly in view (the frame shows broad bushes, so it has to be confirmed in a close-up), seed 7.

## Scree, dark pines, dunes and creeks, second pass (M-2290)

The first pass shot the scree and the dark pines at the same point (the grid maximum of both), so the two black frames were one frame. The scenario now shoots the scree on a south-facing and a north-facing slope and the dark pines on level ground.

- **Dark pines** (level ground): read well. Tall dark pines, the pebble bed light tan under them, juniper shrubs at their feet. The black ground of the first pass was not the sub-biome.
- **Scree, north-facing slope**: dim olive-green ground, lit; the pebble layer (68 percent at the point) does not show as stone from above.
- **Scree, south-facing slope**: still near black, and the blend there is 80 percent pebble, 20 percent earth (generated tile, measured), neither photograph is dark (checked: `bed-diff.jpg` is light grey-tan, `path-diff.jpg` mid brown). Tried and reverted: keeping the pebbles on steep faces in the cliff-strata read (`ground-triplanar.ts`), the frame did not change. So the darkness is lighting or shading of that aspect, not the ground layers. The point is at the foot of a steep ravine wall. Not yet found: a capture of the same point at 9 h and 15 h would tell shadow from material.
- **Dunes** (duneBed 0.9 to 0.6): still a very pale plane with a faint blue tint; reads as sand or snow more than dunes. The ridges are low at this height of view.
- **Creeks** (width doubled): the mud bands are hard to tell from the ground at this height; no visible creek. Needs a higher viewpoint or water in the channel.

## The black south-facing scree, narrowed down (M-2294)

Same point (seed 11, -9360 400), one thing changed at a time:

- At 15 h (`world-map/sub-biomes/scree-south-15h.png`) the ground is visibly lighter and textured than at 12 h, so the darkness follows the sun. (The 9 h frame of the next day is black everywhere: the squad had fallen, not a usable frame.)
- Shadows off (`groundDebug=noshadow`, `scree-south-noshadow.png`), normal map off (`nobump`) and the steep-face photograph reads off (`planar`): all three frames stay black. So it is not the shadow map, not the normal map and not the steep-face read.
- Lifting the ground colour of the sky light (`#6b6248` to `#a09574`, `ford-light.ts`) barely changes the frame, so it was reverted.

What is left: the face receives almost no direct light (its normal is turned from the sun) and the sky fill on it is small. The next thing to check is the terrain normals on steep faces (the handedness work in `world-handedness.ts` mirrors them: a flipped normal on one aspect would give exactly a black face on one side and a dim one on the other, as the north- and south-facing frames show), or a stronger fill for steep ground in the terrain shader.

## Seed 7, and the yucca (M-2296)

The sets were run on seed 7 (`sub-biomes:7`, `sub-biomes:7-plants`); no reed marsh and no reed plant on that seed (the marsh needs a river near the coast: "not found"). Kept frames: `seed7-*.png`.

- **Scree** (`seed7-scree.png`): a lit slope, olive and golden, with juniper-like shrubs; no grey stone shows although the ground there is mostly pebble layer. So on this seed too the scree reads as grass, and the black frame of seed 11 is only its darkest case.
- **Dunes** (`seed7-dunes.png`): pale sand with a green-white wet tint, sea lavender, glasswort and the tufts around; reads as a salt shore more than as dunes.
- **Birch copses** (`seed7-birch-copses.png`): the best frame of the set: birches in two sizes, flowering gorse (yellow) and thistles in the grass.
- **Juniper** (`seed7-plant-juniper.png`): dark green shrubs and pines over snow, in good numbers; reads well after the colour fix of M-2289.
- **Yucca** (`seed7-plant-yucca.png`): small bright green rosettes among the acacias and thorn scrub; the flower stalk is too thin to see at this distance. The seed 11 frame of the yucca shows only thorn scrub: the broad dark bushes in it are the thorn, not the yucca.
- **Close-up**: the camera scroll does not draw the camera in (the frame did not change), so there is no yucca close-up; a real one needs the camera moved by the scenario, not the wheel.

Still open: the scree does not read as stone on either seed; the yucca stalk is too thin to show; a close-up of the yucca.

## Dune ripples and creek pools (M-2295)

Two changes in `tile-field.ts`: the dunes' pale layer now varies in contour bands of 1.6 m of height (a triangle wave, 72 to 100 percent of `duneBed`), and a creek's channel is written as a pool in the ground blend's alpha, so the shader darkens it like a salt pool. The scenario shoots dunes and creeks twice (`-high` after a scroll). Frames: `dunes-ripples.png`, `dunes-ripples-high.png`, `creeks-pools.png`.

- **Dunes**: the near ground turns grey and damp (the point sits where a creek crosses the dune belt, so the new pool darkening shows there), and a white band of dune lies beyond it. The ripple bands are not visible at this height of view: the contour bands are too wide to read from a foot-level camera.
- **Creeks**: the frame is unchanged; no channel reads. The creek weight at that point is small.
- **High frame**: the scroll does not raise the camera in the feet view, so `-high` equals the normal frame. A real aerial view needs the scenario to move the camera (a saved camera in `reloadAt`), as the walk scenarios do.

Not solved: dunes and creeks still do not read as such from a foot-level view; the next step is an aerial frame by a saved camera, then tuning bands and creek width on it.

## Cottongrass, lichen, marram grass and marsh iris (M-2299)

One plant for each of four sub-biomes, built by `tools/animation/flora_lot1.py` and planted where the sub-biome's share function says (cottongrass: `bogShare`, lichen: `screeShare`, marram: `duneShare`, iris: `creekShare` in Saltmeadow and `floodShare` in Thistlewake, all read from the coarse ground in `dressing.ts`). Frames: `plants-11-07..10-plant-*.png` (seed 11).

- **Cottongrass**: white cotton-headed clumps beside the bog tarn; reads, but sparse in the frame (the bog is small).
- **Lichen**: first build was small dark teal patches, unreadable; lightened and enlarged, it now shows as pale grey-green crusts on the scree slope. Still small from a distance, as lichen is.
- **Marram grass**: tall straw-coloured tufts over the dune and shallows; the best of the four.
- **Marsh iris**: big green fans with yellow flowers on the flood meadow; close in look to the gorse (both are green clumps with yellow), so a later pass could give the iris blue-violet flowers.

The capture search for these kinds takes the best point of the planting weight; the lichen needs a slope up to 0.8 and the pine filter now applies only to the juniper frame.

## Heather, poppy and cornflower (M-2300)

Three plants for Thistlewake (and Lanternfell's understory for the heather), built by `tools/animation/flora_lot2.py`, planted as second plants by biome weight (heather 1.0 Lanternfell and 0.8 Thistlewake, poppy 1.6 and cornflower 1.4 Thistlewake). Frames: `plants-11-11..13-plant-*.png` (seed 11).

- **Poppy and cornflower**: the best result of the plant work so far: drifts of scarlet and blue flowers on the green meadow, at the right size and density, readable from the feet to the horizon.
- **Heather**: the first build was small dark purple blobs, almost black on the slope; lighter pink-purple and larger mounds (0.6 m by 1.2 m) now read as violet heather on the golden hillside, in loose patches.
- **Render glitch seen once**: in one capture run the heather frame showed the ground as a purple and blue normal map (the bump texture drawn as colour). The same point rendered normally in the two other runs, so it is a texture-binding race of the terrain, not of this change. It may be related to the black ground of the south-facing scree (M-2294): worth checking the terrain material's texture loading order.
