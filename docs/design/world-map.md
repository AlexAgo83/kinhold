# World map

Decided by the operator on 2026-12-11, after seeing the mockups below: the map of the Broad is a **fog of exploration**.
Only what the company has walked is drawn ("le monde se mérite à pied"). This is step 1 of 3: the data kept in the
game and in the save. Step 2 draws the map, step 3 adds the panel with its pan, zoom and key.

![The whole Broad, partly explored](world-map/map-A-1366x768-fr.png)

![A 5 km window round the company](world-map/map-B-1366x768-fr.png)

![The closed state, with the button under the bar](world-map/map-C-1366x768-fr.png)

The mockups are light theme, 1366 by 768. The explored area and the paths in them are made up for the demonstration, and
the baked square's outline would not be drawn in the game.

## What step 1 keeps

- **Explored tiles.** `src/sim/world-explored.ts`: one bit per 1,024 m tile of the plan (32 by 32 tiles, 128 bytes, 256
  hex digits in the save). A tile is marked when a member of the company stands in it or within 300 m of its edge, so a
  member near a corner marks up to four. The mask is boolean; the soft edge of the fog is a rendering matter.
- **Places.** `src/sim/world-places.ts`: each of the seven places of the plan is `unknown`, `heard` or `visited`. A
  member within 60 m visits a place and the journal says so (`hudEventPlaceVisited`, names `worldPlace*`). The places
  heard from the start are a constant of the plan, the same for every seed: the three nearest the start beyond the baked
  square (the furrow market, Lanternfell and the Dust Teeth camps).
- **Who counts.** Only the company, and only members who stand: a fallen member and the resident by its fire explore
  nothing (`src/app/region-exploring.ts`, called every frame, a handful of integer operations per member).
- **The save.** `session.explored` (`src/app/ford-save.ts`), optional, so no version change: an older save has none and
  starts with nothing explored but the tile the company arrives in, which the first frame marks. A damaged field is
  replaced by the start knowledge, never costing the save. Walking on is progress, so an unsaved walk shows as unsaved.

## Left for steps 2 and 3

The relief, river and road layers drawn once per seed, the fog and its edge, the panel, the key (`,` is already the
overview key), the zoom and pan, and a real-input test of opening and closing it.
