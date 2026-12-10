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

## What waits for the generator

Biomes, the per-tile checksum and the seam differences between neighbouring tiles all read `src/sim/world`, which is
being built step by step (the kit is on main; the plan and the coarse field are the next step). Until then these
three layers still draw the baked height and the tab says so in one line. The seed has no effect, and the tab says
that too. Nothing here pretends to be generated.

## Layers and where they come from

| Layer | Source | Today |
|---|---|---|
| Height | `world.bin` | drawn |
| Biomes | the plan's polygons and the generated outline | waits for the generator |
| Checksum | per-tile checksum of generated heights | waits for the generator |
| Seams | height difference along the shared edge of neighbouring tiles | waits for the generator |

## Where it lives

`src/app/world-map.ts` holds the pure side (the frame, the view maths, the relief shading) and `src/app/world-view.ts` is the tab, handed to the Studio by `bootstrap` beside the Combat tab. It reads only the baked
region assets and, later, what `src/sim/world` exposes. The Studio (`src/ui/model-viewer.ts`) gained one optional
`world` page next to its `extra` Combat page.

## Limits of this first version

- **No jump into the game.** A click selects a tile and reads it; it does not move the game camera. The game starts the
  company at a fixed place and has no start parameter, and generated tiles do not exist yet outside the baked area, so a
  jump would land on nothing. It needs a start parameter in the region session and the tile generator, and is the next
  step of this tab.
- The height image is the baked coarse map only, at 32 m; it says nothing about 2 m detail.
- Heights are drawn as a shaded relief with a height tint, not as the painted ground colour.
