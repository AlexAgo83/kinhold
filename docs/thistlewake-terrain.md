# Thistlewake terrain

Use the following command to generate the terrain offline with seed 7.

```sh
NUMBA_CACHE_DIR=.cache/terrain uv run --with numpy==2.5.5 --with numba==0.68.1 --with pillow==13.0.0 python tools/terrain/erosion.py --world assets/region/thistlewake 7
npm exec -- biome format --write assets/region/thistlewake/region.json
```

The world spans 32,768 m per side. `world.bin` contains 1,025 × 1,025 little-endian uint16 heights at 32 m spacing. `world.png` contains coarse RGB ground blend weights, including the riverbed. Rain and thermal erosion shape the base field. The generator extends Thistlewake's original channel through this field and samples it to carve the detailed river.

The 36 tiles run from grid position −2 through 3 on both axes. Each spans 1,024 m. The existing Thistlewake coordinates and starting position are preserved for saved games. The detailed area spans 6,144 m per side. Each tile uses 513 × 513 little-endian uint16 samples at 2 m spacing and an RGB blend map of the same dimensions. Each independently eroded tile has a 64-cell apron. The generator blends the aprons, then splits and quantizes the shared field. Both height and colour borders therefore repeat the same samples. All height files share the scale in `region.json`. The JSON also records the tile grid, the world assets, the starting point and the detailed river ribbon.

The renderer draws the terrain at two scales. Its distant mesh takes every fourth sample of the world map, meets the edge of the detailed terrain, and sits below the detail inside that boundary. Nearby detailed tiles load according to the shortest distance from the player to each tile. After 2,500 m a tile is evicted. If the scene reaches 16 tiles, it evicts the farthest retained tile outside the 1,500 m load radius before admitting a closer one. Vegetation instances are attached to the owning tile.

Over the photographic layers, every ground vertex carries a colour that breaks the repetition (`src/render/ground-variation.ts`), built in layers from fixed seeds:

- a broad cool to warm tint and large dry or green zones about 140 m across;
- the relief: bare rock and earth where the rise passes about 0.35 m per metre, moss in hollows (lower than the ground 6 m around) and within 14 m of the river, lush grass on flat ground;
- medium patches of dry grass, bare earth and moss, 9 to 14 m wide, where only the strongest patch tints a vertex so overlaps never darken the ground;
- a fine grain of a few percent at 2.5 m.

The near ground (the detailed patches within about 190 m) also carries surface details: pebbles on slopes and banks, grass tufts and small flowers on flat ground, dead leaves in hollows. They are small procedural shapes with no asset, placed from the same seeds by the same relief rules and drawn as thin instances, one draw per kind and quarter of a patch (128 m), which keeps each mesh to a couple of thousand instances. Nothing goes in the river. Their number scales with the quality preset's vegetation share, as the plants do: half on low.

All of it is baked once when a patch mesh is built and leaves with the patch: nothing runs per frame, nothing moves (reduced motion needs no special case), and the same place looks the same after a reload.
