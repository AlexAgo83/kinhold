# File length exceptions

- `package-lock.json`: npm generates this file to record the entire dependency tree for reproducible installs.
- `tools/concept-art/manifest.json`: generated record of every concept art image (file, prompt, model, selection); one entry per image, so it grows with the art library.
- `src/ui/catalogs/en.json`: the English catalog defines the message keys for every screen in one place.
- `src/ui/catalogs/fr.json`: the French catalog mirrors the English catalog for TypeScript and localization parity checks.
- `tools/region.browser.spec.ts`: the region scenarios share navigation and input helpers, and keep the terrain pixel checks beside the camera actions that produce them.
- `tools/animation/faces/man-faces.json`: written by `tools/animation/bake_faces.py`, the centres of the 1,500 faces of the man's face patch, which the figure build cuts out by position.
- `tools/animation/faces/woman-faces.json`: written by `tools/animation/bake_faces.py`, the centres of the 1,500 faces of the woman's face patch, which the figure build cuts out by position.
- `src/app/region-session.ts`: the session closes over one selection, one clock and one view, so its dispatch, selection and frame loop share state; splitting them would mean threading that state through every helper.
- `src/ui/settings.ts`: one dialog builds every settings control from one table of choices; a control is a few lines, and splitting the table would scatter the settings across files.
- `src/app/region-pack-session.ts`: the pack session closes over one set of hostiles, members and fallen state, so combat cues, spacing and body aid share it; splitting would thread that state through every helper.
- `tools/region-capture.browser.spec.ts`: the capture scenarios share one set of helpers and one scenario table; each scenario is a few lines beside the shared drawing code.
- `src/ui/character-sheet-inventory.ts`: the backpack grid, its drag handling and the item menu share one set of cells, items and selection; splitting them would thread that state through every helper.
- `src/render/region-scene.ts`: the scene closes over one engine, one set of members and one set of loaded tiles, so its view API shares them; splitting it would thread them through every helper.
- `src/sim/world/tile-field.ts`: one generator reads the coarse lattice, the biome profiles and the start profile for each sample, so its height, ground and options paths share the lattice; splitting them would thread that state through every helper.
- `src/sim/world/polylines.ts`: the waterways, their index, the nearest-segment searches and the river routing hook share one grid and one segment layout; splitting them would thread that state through every helper.
