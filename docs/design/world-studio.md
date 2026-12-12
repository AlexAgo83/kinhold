# Studio World tab

A page beside Models, Equipment and Combat in the Studio (`/?viewer=1`, or `&tab=world`) that shows the whole Broad
from above, so the procedural world of [world-generation.md](world-generation.md) can be explored and debugged by eye.
Decided by the operator on 2026-12-10.

## What it shows

- **The whole Broad** in the plan frame (x from -10240 to 22528, y from -16384 to 16384, north up), with zoom from the
  whole map down to one 1,024 m tile, drag to pan and the wheel to zoom.
- **Overlays**: the 1,024 m tile grid, and the start square (tiles -2 to 3 on both axes). Until M-2067 the tab also
  drew the baked coarse map (`world.bin`), deleted with the baked square.
- **A tile readout**: click the map to select a tile. It reads the tile, its region (columns A to D, rows 1 to 4, as in
  the generation note), its range in metres, whether it is in the start square, and the height under the click.
- **A seed field**, kept for comparing two worlds once the generator exists.
- **Layers**: Height, Biomes, Checksum, Seams, Tile relief.

## The generated field

The seed field is live. The tab computes the coarse field of the seed with the same functions as the horizon
(`biomeWeightsAt` and `coarseHeightAt` of `src/sim/world/coarse-field.ts`), in slices of about 24 ms between pauses,
so the page stays responsive: a 128 m preview first, then the full 1,025 x 1,025 field at 32 m (4.6 s in Node for the
full field, the browser figure is measured in step 3 of the generation note). The status line shows the progress. The
default seed is the game's own (`broadSeed`, 1), so the tab shows what the horizon shows.

- **Height** draws the generated field, as the horizon does. Until M-2067 the baked coarse map was pinned inside its
  area, with a toggle to turn the pin off.
- **Biomes** blends the four biome weights into flat colours, with a legend of the four names.
- **Seed** edits the seed A; **Compare two seeds** shows seed A on the left half of the map and seed B (its own
  field) on the right, with a divider and labels.
- The tile readout adds the dominant biome of the tile's centre, and the height is the pinned one.

## The Checksum and Seams layers

Both read the tile generator of step 3 (`generateTile`, one real 2 m tile of 513 x 513 samples). A tile costs about 90 ms
in Node, so the tab never computes the Broad: it computes a **window of 5 x 5 tiles** around the selected tile (or the
view centre when none is selected), nearest first, in a Web Worker (`world-tile.worker.ts`), and the status line reads
"Tiles computed around the selection: n / 25". The window is outlined with a dotted frame, so an uncoloured tile reads as
"not computed", never as "empty". The worker keeps only the two checksums and the four edges of each tile.

- **Checksum** colours each computed tile by the checksum of its heights (equal tiles share a colour, any change of the
  generator moves it) and, when the tile is wide enough on screen, prints the heights and ground checksums in hex. The
  reading shows both for the selected tile. They are the values the generator's golden tests pin (seed 7, tile 8,
  0: heights `355c3fc2`).
- **Seams** draws, for each pair of neighbouring generated tiles in the window, the shared edge as a green line when
  heights and ground are identical byte for byte, and a red line when they are not. The reading gives the count "red /
  compared". The start square's tiles are generated and compared like the others since M-2067.

## The Tile relief layer

The Height layer draws the 32 m coarse field, which does not pass through the biome profiles, the rivers or the roads
of the tile generator: it cannot show the relief the game will stand on. **Tile relief** draws the real generated
2 m ground of the same 5 x 5 window as the Checksum and Seams layers (same worker, same cache, same status line
"Tiles computed around the selection: n / 25"), as a shaded relief with a height tint.

- The worker keeps every second sample of each tile's heights (257 x 257 at 4 m, 132 KB), next to its checksums and
  edges. The page shades them with the same light as the Height layer (`relief` of `world-map.ts`) and draws each tile
  over the map, so the Ochre Steps mesas and ravines, the Lanternfell lake basin and terraces, the Great river and the
  roads show where the generator puts them.
- The tint is scaled to the lowest and highest ground **of the window**, not to the whole stored range, so a basin of
  forty metres reads beside a ridge of sixty. The reading line "Heights in the window" gives that range in metres.
  Selecting another tile moves the window and with it the scale: two windows are not comparable by colour.
- Shaded images are kept per tile, window range and theme (150 at most) so a pan or a zoom only redraws them.

## Layers and where they come from

| Layer | Source | Today |
|---|---|---|
| Height | the generated coarse field | drawn |
| Biomes | the generated biome weights | drawn |
| Checksum | per-tile checksums of the generated heights and ground, in a 5 x 5 window | drawn |
| Seams | byte comparison of the shared edge of neighbouring generated tiles, in the same window | drawn |
| Tile relief | the 4 m thinning of the heights of the generated tiles of the same window | drawn |

## Where it lives

`src/app/world-map.ts` holds the pure side (the frame, the view maths, the relief shading), `src/app/world-field.ts` the
generated side (the sliced field computation, the height and biome images) and `src/app/world-view.ts` is the
tab (with `world-tiles.ts`, `world-tile-store.ts`, `world-tile.worker.ts` and `world-tile-paint.ts` for the two tile layers), handed to the Studio by `bootstrap` beside the Combat tab. It reads what
`src/sim/world` exposes; it does not change either. The Studio (`src/ui/model-viewer.ts`) gained one optional
`world` page next to its `extra` Combat page.

## Limits of this first version

- **No jump into the game.** A click selects a tile and reads it; it does not move the game camera. The game starts the
  company at a fixed place and has no start parameter: a jump needs a start parameter in the region session and the tile generator, and is the next
  step of this tab.
- The height image is the coarse field at 32 m; it says nothing about 2 m detail (the Tile relief layer does, for 25 tiles).
- The Tile relief layer thins the 2 m tile to 4 m for the page, so a feature narrower than about 8 m (a track, a river bank) is drawn softened. The stored height range (-160 to 400 m) is a copy of the generator's, not an import.
- The full field is recomputed for every seed on the main thread in slices; a worker would be steadier. Up to four
  seeds stay cached.
- Heights are drawn as a shaded relief with a height tint, not as the painted ground colour.
