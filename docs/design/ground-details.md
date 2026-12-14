# Ground details

A fallen log, a stump, a scatter of stones and a mushroom clump (`tools/animation/ground_details.py`), planted as dressing species so the ground stops reading as a uniform carpet. Meshes are flat-coloured low-poly tubes (no painted card that could thin out in the cut-out). Weights per biome (Lanternfell, Saltmeadow, Ochre Steps, Thistlewake): log 1.2/0/0/0.8, stump 1.0/0/0/0.9, stones 0.6/0.5/1.6/0.6, mushrooms 1.4/0/0/0.9. Stones are `stones_01` (the older `stone_01` is a Poly Haven rock).

## Captures (seed 11, `ground-11-14..17-*.png`)

- **Stones**: read well on Ochre Steps, flat tan blocks with a lighter top, at the right size.
- **Stump**: visible as a pale grey cut stump among heather; its colour reads grey-blue under the cold light rather than warm wood.
- **Mushrooms**: small and pale pink at a distance; readable only close.
- **Log**: the capture point sat on a steep slope with a pine across the frame, so the log is not clearly seen; its grey-pale look under the light is the same as the stump's. A later pass should warm the bark colours and pick a level point.

## Second pass (M-2303)

Operator feedback: many details looked white and uncoloured, and there were far too many, strewn evenly.

- **Colour**: the pale grey stones turned blue-white under Lanternfell's cold light; they are now brown (`#8a7456`, `#7d6a50`, `#967c5a`). Bark, cut wood and mushroom caps are warmer and more saturated; the mushroom clump is larger (0.34 m tallest). Mushrooms now read red-capped at 10 m.
- **Density**: about ten times thinner (log and stump 0.0025 per square metre, stones 0.005, mushrooms 0.008) and gathered with a clump mask that keeps only 30 to 40 % of the ground (clump size 22 to 48 m), so they appear in a few patches. In the refreshed frames (`ground-11-14..17-*.png`) the pale blocks are gone and the ground is mostly clear.
- **Still open**: the capture points are chosen by planting weight and are now often empty of details; a later pass should search for a point that has one in view.
