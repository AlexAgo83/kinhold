# Flora in patches: one fertility field

Before this change every plant had its own single-scale clump mask, so the ground read dense and evenly clumped everywhere. Now one field (`src/render/flora-fertility.ts`) decides how lush the ground is, for all plants at once:

- **Patches**: three scales of value noise (about 1 km, 90 m, 11 m) on a warped position, so patches vary in size and have irregular edges.
- **Surroundings** (read once on a 4 m grid per 32 m chunk, from the heights, the rivers and the ground mix the renderer already has): richer near water (`exp(-river / 70)`) and in hollows or at the foot of slopes; poorer on crests, steep ground and bare earth, rock or sand (low meadow share).
- **Use**: `ford-flora.ts` multiplies a plant's own keep chance by `0.04 + 0.96 * fertility` (trees by `0.55 + 0.45 * fertility`). A plant's density stays as its ceiling; its per-plant mask stays only as its own habit. Instances per chunk can only fall.
- **Base vegetation** (grass, flowers, weeds, meadow shrubs) is a quarter as dense as before (operator, 2026-12-14: halved, then halved again on a real screen where the flowers covered everything).
- Unit tests (`flora-fertility.test.ts`): deterministic, within 0 and 1, richer by water than on a crest, bare on steep rock, both bare and thick areas exist, the grid reads the ground once a node.

## Frames (`world-map/flora-patches/`)

`before-*` is main, `after-*` this change, taken by the same scenarios (`start`, `biome-look:thistlewake`). The start area is already sparse; its blades of grass are visibly fewer. On the Thistlewake slope the after frame shows fewer grass blades and flowers in the middle ground, in loose groups with bare ground between, where before the field was even.

Not proven: the sub-biome plants sit on the same ceiling as before (only the fertility thins them), so lush patches (flowers near water) are still thick; a first plants capture at a rich point near a river looked identical before and after, as intended there. A full overview at several seeds was not captured in this slice. The operator should judge the density on their own screen; the next knob is the ceiling of the flowers (heather, poppy, cornflower), not the field.
