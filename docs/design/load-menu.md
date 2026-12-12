# Load screen

The "Charger une partie" screen follows variant A of the approved mockup:

- [1366 x 768](load-menu-a-1366.png)
- [1920 x 1080](load-menu-a-1920.png)
- [interface scale 1.5](load-menu-a-1366-scale150.png)
- [delete confirmation](load-menu-a-1366-delete.png)
- [empty state](load-menu-a-empty-1366.png)

The mockup's drawn landscapes are placeholders only. The game shows no landscape illustration anywhere on this screen.

## Layout

The save list sits on the left, about 420 px wide, and the selected save's detail sits on the right. The list is sorted newest first. A sort button cycles through Récentes, Anciennes and Nom, and saves without a date always come last.

Each row is a link: Enter loads the save at once, while a click only selects it. The arrow keys move the selection, F2 renames the selected save and Delete asks for an inline confirmation in the detail panel. Escape closes the dialog.

The list and the detail scroll internally, so the screen always fits the window. When the dialog is narrower than 860 CSS px, which happens at interface scale 1.5 on a 1366 px window, the compact mode hides the row screenshots, the play time and the detail preview.

The pause menu opens the same dialog without actions, so a save can only be loaded from there.

## Save metadata

Every field the screen adds to a slot is optional, so old saves load unchanged and show "–" for what they do not know:

- `playSeconds`: the play time.
- `preview`: a 480 x 270 JPEG screenshot.
- `placeName`: a named place; the region name shows without one.
- `fromVersion`: the version an older save was written in. It is set when the save is upgraded on load and drives the "Ancienne version" badge.

The member initials come from the company stored in the save itself.

A save without a screenshot shows a plain parchment block tinted by its place, with the place name in the detail panel.

## Screenshot

Each save renders one extra frame and reads the canvas in the same task, so the engine needs no `preserveDrawingBuffer` and no frame pays for it (`src/render/frame-capture.ts`). The frame is cropped to 16:9, scaled to 480 x 270 and encoded as JPEG at quality 0.7.

Only the 12 newest saves keep their screenshot, so local storage stays within its quota. If the storage is still full, the save is written again without any screenshot, and a failed capture leaves a save without one. A screenshot never costs a save.

Play time is the wall-clock time of each session, added to the loaded save's play time.
