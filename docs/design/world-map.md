# World map

Decided by the operator on 2026-12-11, after seeing the mockups below: the map of the Broad is a **fog of exploration**.
Only what the company has walked is drawn ("le monde se mérite à pied"). Step 1 keeps the data in the game and in the save, step 2 draws the
map (this note, below), step 3 adds the panel with its pan, zoom and key.

![The whole Broad, partly explored](world-map/map-A-1366x768-fr.png)

![A 5 km window round the company](world-map/map-B-1366x768-fr.png)

![The closed state, with the button under the bar](world-map/map-C-1366x768-fr.png)

The light-theme mockups (1366 by 768) predate the in-game map's east-left orientation. The explored area and paths
are examples. The in-game map omits the baked square's outline.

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

## What step 2 draws

The picture, in `src/app/world-map-image*.ts`. It is pixels and a list of labels; nothing puts them on a screen yet.

- **Terrain, painted once per seed.** `paintTerrain` takes the 128 m coarse field of the seed (`computeField` of the
  World tab, stride 4) and paints the whole plan at 1,024 by 1,024 pixels, 32 m to a pixel (the finest cell of the field,
  4 MB as RGBA). Each pixel blends the four biome colours by their weights, tints the high ground towards pale stone and
  multiplies by a hillshade lit from the north west; the rivers and the roads of the seed (`waterways(seed)`) are
  stroked over it, the roads dashed on a pale casing. A window of the plan can be passed
  for the zoomed windows of step 3 (a baked height map to pin in could be too, until M-2067); the baked square itself is not outlined, as the mockup says.
- **Fog, rebuilt only when the walked area grows.** `paintFog` turns the 32 by 32 explored tiles into a 256 by 256
  mask (eight samples to a tile), feathers it with two box blurs and bends the edge with a little value noise so it does
  not follow the tile grid. `composeFog` mixes terrain and parchment by that mask into one reused buffer. Exploring only
  adds tiles, so the number of tiles explored is the key: `worldMapImage(field, seed).compose(explored)` returns the
  same buffer, untouched when nothing was added.
- **Labels, drawn by the panel.** `mapLabels` lists the four biome names (spaced capitals, faint until their ground has
  been walked) and the places the company has heard of (dotted ring, italic name) or visited (filled dot, bold name),
  with their anchors in the mirrored picture. `drawMapLabels` paints the marks and text in screen space.

### Cost, measured

On a worker host (Node 22, one core, a lightly loaded host), for seeds 11 and 1: the 128 m field 78 to 89 ms, the
terrain 42 to 49 ms, the first composition 39 to 50 ms, a recomposition after a new tile 36 to 41 ms, a composition with
nothing new under 1 ms. The terrain and the field are paid once per seed, and the fog only when the company reaches new
ground. These are single runs, not a benchmark.

### Seeing it

`node tools/world-map-render.mjs --seeds 11,1 --mask demo --out captures` writes one PNG per seed (the labels are drawn
by a Chromium page with the game's serif) and prints the timings. The mask is `demo` (a made-up walk from the start to
the furrow market and south), `start`, `all`, `none` or a saved mask of 256 hex digits. Run it on a worker host.

## What step 3 adds

The panel, in `src/ui/world-map-panel.ts` (the dialog and its words) and `src/app/world-map-session.ts` (the picture, the
markers, the input). `src/app/world-map-view.ts` holds the view maths, with unit tests.

- **Opening.** The map key (`M` by default, the `,` of an AZERTY keyboard: it is the rebindable `map` action) and the
  "Carte" button under the top bar toggle a modal dialog; Escape, the key again and the Fermer button close it. The old
  600 m overview camera on that key is gone: it was lost in the fog from above. The game keeps running while the map is
  open, and it hands the keyboard back to the canvas when it closes.
- **The picture.** The terrain of the seed is painted once, on the first opening, in slices of 8 ms so no frame stalls;
  the fog is recomposed only when the walked area grows. A frame redraws only when the view, the company, its fire, the
  walked tiles or the known places changed. The panel and the PNG renderer reflect the composed raster horizontally
  and draw the labels upright at their projected anchors.
- **Pan and zoom.** A drag moves the ground with the pointer; the wheel and the + and - buttons zoom about the pointer or
  the middle, from the whole Broad to 16 m a pixel (the picture's pixels are 32 m, so the deepest zoom magnifies twice).
  Recentre puts the company in the middle at about 15 km across.
- **Markers.** The company is an arrow that points where it faces, in a dotted ring; the camp fire is an orange dot; a
  scale bar at the bottom left rounds to 100 m up to 10 km.
- **Camera cone.** A wedge from where the camera stands shows what it sees (`src/app/world-map-camera.ts`). Its opening is
  the horizontal field of view; its length is the ground the camera sees from its foot, to where the top of the picture
  meets the plane of the point it looks at, kept between 30 m and 2,000 m (the far plain once the top of the view
  reaches the horizon). That ground is drawn at the map's zoom, so a closer map or a higher camera at the same tilt
  draws a longer cone, kept between 28 and 260 pixels: readable at the widest zoom, never filling the map. Close to the
  company at a steep tilt the camera sees about a hundred metres, which stays at the shortest cone. `data-camera-cone`
  reads "x y yaw length", the length in map pixels.
- **Cards.** The share of the Broad walked, the biome the company stands in, the nearest place it knows (visited or only
  heard of, and how far), and the legend. The words are catalog keys `worldMap*`.

## Left over

The corner compass of the mockup and the place under the pointer are not built: the cards show the nearest known place.
