# Thistlewake terrain

Since M-2067 Thistlewake's ground is generated like the rest of the Broad: the start square (tiles -2 to 3 on both
axes, x and y from -2048 to 4096, the start at 1030, 1030 so old saves stay valid) is made by the tile generator with
Thistlewake's start profile and its own river ([world-generation.md](design/world-generation.md)). The offline baker
(`tools/terrain/erosion.py`) and the baked assets it wrote (`assets/region/thistlewake/`: 36 tiles of 513 × 513 samples at
2 m, the 32 m coarse map `world.bin` and `world.png`, `region.json`) are deleted. The measures the generated start was
tuned against (relief, slope, curvature and drainage of three tiles, plants per hectare by kind) are kept in
`tools/reference/thistlewake-baked.json`, which `tools/thistlewake-profile.mjs` and `tools/flora-density.mjs` read.

The renderer draws the terrain at two scales. Its distant mesh takes the generated coarse field (128 m cells), meets the
edge of the detailed terrain, and sits 15 m below the detail inside that boundary. Nearby generated tiles load according to the shortest distance from the player to each tile. After 2,500 m a tile is evicted. If the scene reaches 16 tiles, it evicts the farthest retained tile outside the 1,500 m load radius before admitting a closer one. Vegetation instances are attached to the owning tile.

Over the photographic layers, every ground vertex carries a colour that breaks the repetition (`src/render/ground-variation.ts`), built in layers from fixed seeds:

- a broad cool to warm tint and large dry or green zones about 140 m across;
- the relief: bare rock and earth where the rise passes about 0.35 m per metre, moss in hollows (lower than the ground 6 m around) and within 14 m of the river, lush grass on flat ground;
- medium patches of dry grass, bare earth and moss, 9 to 14 m wide, where only the strongest patch tints a vertex so overlaps never darken the ground;
- a fine grain of a few percent at 2.5 m.

The near ground (the detailed patches within about 190 m) also carries surface details: pebbles on slopes and banks, grass tufts and small flowers on flat ground, dead leaves in hollows. They are small procedural shapes with no asset, placed from the same seeds by the same relief rules and drawn as thin instances, one draw per kind and quarter of a patch (128 m), which keeps each mesh to a couple of thousand instances. Nothing goes in the river. Their number scales with the quality preset's vegetation share, as the plants do: half on low.

All of it is baked once when a patch mesh is built and leaves with the patch: nothing runs per frame, nothing moves (reduced motion needs no special case), and the same place looks the same after a reload.
