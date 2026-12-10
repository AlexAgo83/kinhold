# Studio World tab

A page beside Models, Equipment and Combat in the Studio (`/?viewer=1`, or `&tab=world`) that shows the whole Broad
from above, so the procedural world of [world-generation.md](world-generation.md) can be explored and debugged by eye.
Decided by the operator on 2026-12-10.

## What it shows

- **The whole Broad** in the plan frame (x from -10240 to 22528, y from -16384 to 16384, north up), with zoom from the
  whole map down to one 1,024 m tile, drag to pan and the wheel to zoom.
- **The baked coarse map** (`world.bin`, 32 m cells) as a shaded height image, drawn at its real coordinates. It is
  offset from the plan frame by 5,120 m in x and 1,024 m in y (see the open questions of the generation note), so the
  plan frame is drawn on top as an outline: the offset is visible instead of hidden.
- **Overlays**: the 1,024 m tile grid, and the baked detail area (tiles -2 to 3 on both axes).
- **A tile readout**: click the map to select a tile. It reads the tile, its region (columns A to D, rows 1 to 4, as in
  the generation note), its range in metres, whether it is baked, and the baked height under the click.
- **A seed field**, kept for comparing two worlds once the generator exists.
- **Layers**: Height, Biomes, Checksum, Seams.

## The generated field

The seed field is live. The tab computes the coarse field of the seed with the same functions as the horizon
(`biomeWeightsAt` and `coarseHeightAt` of `src/sim/world/coarse-field.ts`), in slices of about 24 ms between pauses,
so the page stays responsive: a 128 m preview first, then the full 1,025 x 1,025 field at 32 m (4.6 s in Node for the
full field, the browser figure is measured in step 3 of the generation note). The status line shows the progress. The
default seed is the game's own (`broadSeed`, 1), so the tab shows what the horizon shows.

- **Height** draws the generated field with the baked coarse map pinned inside its area, fading out over 1,024 m, as
  the horizon does (the baked map covers x and y from -15360 to 17408, so the generated ground shows in the east and
  south strips). The **Baked map pinned** toggle turns the pin off to see the generated world everywhere.
- **Biomes** blends the four biome weights into flat colours, with a legend of the four names.
- **Seed** edits the seed A; **Compare two seeds** shows seed A on the left half of the map and seed B (its own
  field) on the right, with a divider and labels.
- The tile readout adds the dominant biome of the tile's centre, and the height is the pinned one.

## What waits for the tile generator

The per-tile **Checksum** and **Seams** layers read the tile generator of step 3 of the generation note. Until then they
draw the height and the tab says so in one line. Nothing here pretends to be generated.

## Layers and where they come from

| Layer | Source | Today |
|---|---|---|
| Height | the generated coarse field, the baked `world.bin` pinned in | drawn |
| Biomes | the generated biome weights | drawn |
| Checksum | per-tile checksum of generated heights | waits for the tile generator |
| Seams | height difference along the shared edge of neighbouring tiles | waits for the tile generator |

## Where it lives

`src/app/world-map.ts` holds the pure side (the frame, the view maths, the relief shading), `src/app/world-field.ts` the
generated side (the sliced field computation, the pin, the height and biome images) and `src/app/world-view.ts` is the
tab, handed to the Studio by `bootstrap` beside the Combat tab. It reads the baked region assets and what
`src/sim/world` exposes; it does not change either. The Studio (`src/ui/model-viewer.ts`) gained one optional
`world` page next to its `extra` Combat page.

## Limits of this first version

- **No jump into the game.** A click selects a tile and reads it; it does not move the game camera. The game starts the
  company at a fixed place and has no start parameter, and generated tiles do not exist yet outside the baked area, so a
  jump would land on nothing. It needs a start parameter in the region session and the tile generator, and is the next
  step of this tab.
- The height image is the coarse field at 32 m; it says nothing about 2 m detail.
- Baked heights above 600 m or below -200 m would clip in the image (the stored range is -200 to 600 m).
- The full field is recomputed for every seed on the main thread in slices; a worker would be steadier. Up to four
  seeds stay cached.
- Heights are drawn as a shaded relief with a height tint, not as the painted ground colour.
