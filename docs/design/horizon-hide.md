# Horizon hidden under the detailed ground

The horizon is one coarse grid over the whole Broad, sunk 24 m under the detailed square. It stayed fully drawn under every detailed tile (double drawing, and its relief could show through the detail). Now `src/render/horizon-cover.ts` finds the cells lying wholly inside a ground patch that is drawn, and `region-horizon.ts` rebuilds its index list without their triangles (`cover`, called from `region-tiles.ts` each time a patch is built or a tile is released). A tile's ground comes patch by patch (4 by 4 a tile), so coverage follows the patches: the cells under a patch still to come stay drawn, and nothing leaves a hole while a tile loads. Cells cut by a patch edge stay drawn. A plain index cut cannot fade, but the removed cells are always under opaque ground, so nothing can pop; there is no fade.

## Frames (`world-map/horizon-hide/`)

`before-*.png` (main) and `after-*.png` (this change), the same points of the horizon scenario: `thistlewake-east`, `sea-north-wide`. They are identical to the eye, as expected: the cut cells were already hidden under the detail. No hole, no seam, and the horizon still shows beyond the tiles and where a tile is not yet drawn.

Not measured: the frame time gain (the capture reports none) and the number of triangles saved; `canvas.dataset.horizonHiddenPatches` carries the patch count for a later measure. The result is proven by the unit tests of the coverage (`horizon-cover.test.ts`) and these frames, not by a timing.
