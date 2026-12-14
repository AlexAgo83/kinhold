# Ambient fauna

Render-only life in the air (no simulation, no save). First slice (M-2301), reusing the existing particle pools of `src/render/world-particles.ts` (pooled, capped by quality, none with reduced motion):

- **Birds**: the existing "birds" pool now follows the biome weights at the view centre (`BiomeLook.biomes`): crows in Lanternfell, gulls in Saltmeadow, vultures in Ochre Steps, swallows in Thistlewake. Colour and size are the weighted blend of the four, so borders change gradually. Daytime only.
- **Butterflies**: a new pool of 14 (kept the total under the 250 particle budget), two-wing sprites, low over the ground, by day (9 h to 17 h) in calm air, in the biome's colours (pale blue, white, yellow, orange).

## Captures

`fauna:<seed>` (tools/capture-fauna.ts) takes one frame per biome at 12 h, facing the horizon, with `?fauna=boost`: birds and butterflies drawn four times larger, the birds starting within a quarter of their usual width and a quarter of their height, so a frame can show them. The flag is a capture aid only. Frames of seed 11: `docs/design/world-map/fauna/fauna-11-0*.png`.

- **Seen**: a pale gull-sized bird over the Saltmeadow flats (white blob with a notch, soft) and a yellow butterfly over the Thistlewake meadow. Without the boost neither can be told apart (a few pixels at 1366 px).
- **Not seen**: the other two biomes' birds (crows, vultures) did not fall in the frame in this run; the pools are small (6 birds, 14 butterflies), so a frame often holds none.
- **Reading**: the bird sprite is a soft white-edged "v" and blurs at this size; a real model with flaps would read better.

## Left

- Bird and butterfly models (`tools/animation/fauna_ambient.py`) with wing flaps, instead of sprites.
- Birds settling on the ground, raptors circling.
- Fish rises and shadows in rivers and the sea.
- Frames that guarantee a bird in view (a longer wait, or a seeded position for the boosted pool).
