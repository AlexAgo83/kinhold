# Figures and interface: build and verify

How a change to the figures or the interface is built and checked before it merges.

## Platform

Kinhold is a desktop game. Interface work targets windows of 1280 × 720 and wider, checked at 1280, 1366, 1440 and 1920 px. There is no mobile layout: below 1280 × 720 a notice covers every screen and asks for a larger window (browser-test builds show it only with `?windowNotice`, so CI keeps small, fast canvases). The interface draws no focus rings; selection states that belong to the game (the selected backpack cell, the active tab, a pressed gait button) stay visible.

## Figures

- Build both figures with Blender 4.5 LTS on a machine that holds the extracted Quaternius packs, as described in [character idle and model defects](../../../docs/design/character-idle.md). The build refuses carried items that cross the legs, the cloak or the head in a core clip; `KH_ALLOW_CROSSINGS=1` only while working on a placement, never for the committed files.
- After a rebuild, record the new SHA-256 of each figure in `THIRD_PARTY.md` and in `src/render/model-manifest.ts`, and re-render item icons that come from a changed mesh with `tools/animation/render_item_icons.py`.
- Garments hide only the skin panels they cover (`garment-<name>@<cover>` and the skin rules in `src/render/figure-equipment.ts`); a unit test covers the garment combinations.

## Verification

- Look at the result from the game camera first, not only in Blender or the model viewer: captures of the region at 13 h, front, back, side and one Run frame, for both figures.
- Interface changes are played with real mouse and keyboard input in a browser on a GPU machine, with a capture at each step, at 1366 and 1920 px in both themes. The bottom band (character card, stance bar and roster, journal) must not overlap at any checked width.
- GitHub CI is the merge gate. Browser groups print each test's duration; a group that takes more than twice its usual time is investigated before merging more work.
- Remaining defects are listed in the pull request body rather than chased frame by frame; the coordinator decides whether they block.
