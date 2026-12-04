# File length exceptions

- `package-lock.json`: npm generates this file to record the entire dependency tree for reproducible installs.
- `tools/concept-art/manifest.json`: generated record of every concept art image (file, prompt, model, selection); one entry per image, so it grows with the art library.
- `src/app/ferry-session.ts`: the Ferry Survivors scenario coordinates its input, simulation, localized HUD, and playtest events in one session.
- `src/app/ford-session.ts`: the Ford session keeps input dispatch, frame timing, and coordinated view updates together so their shared state has one lifecycle.
- `src/render/ford-scene.ts`: the Ford scene owns the engine, camera, render size, pawns, residents and map overlay of one valley view; they share the frame loop and its dirty flag, so they live and die together.
- `src/sim/combat.ts`: the combat tick and its encounter API share fighter and order state. Keep the optional field-order effects and recovery policy at that boundary.
- `assets/region/thistlewake/region.json`: the offline generator writes one river sample every 8 m across the detailed area. The checked-in data uses the repository JSON formatter.
