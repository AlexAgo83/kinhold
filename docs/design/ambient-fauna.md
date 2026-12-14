# Ambient fauna

Render-only life in the air (no simulation, no save). First slice (M-2301), reusing the existing particle pools of `src/render/world-particles.ts` (pooled, capped by quality, none with reduced motion):

- **Birds**: the existing "birds" pool now follows the biome weights at the view centre (`BiomeLook.biomes`): crows in Lanternfell, gulls in Saltmeadow, vultures in Ochre Steps, swallows in Thistlewake. Colour and size are the weighted blend of the four, so borders change gradually. Daytime only.
- **Butterflies**: a new pool of 14 (kept the total under the 250 particle budget), two-wing sprites, low over the ground, by day (9 h to 17 h) in calm air, in the biome's colours (pale blue, white, yellow, orange).

## Captures

The plants frames of seed 11 were taken with the change in place. Neither birds nor butterflies can be told apart in them: the birds fly 45 m up and the butterflies are 0.3 to 0.5 m sprites at foot-level distance, so at 1366 px they are a few pixels. This slice is therefore proven by unit tests (blend, levels, caps) and not yet by a frame.

## Left

- Bird and butterfly models (`tools/animation/fauna_ambient.py`) with wing flaps, instead of sprites.
- Birds settling on the ground, raptors circling.
- Fish rises and shadows in rivers and the sea.
- A dedicated capture scenario that frames the sky and a meadow close up.
