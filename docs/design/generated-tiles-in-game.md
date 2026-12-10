# Generated tiles in the game

Status of step 3 of [world-generation.md](world-generation.md) once the stateless tile generator is plugged into the tile streaming.

**What ships:** generated tiles stream and render beyond the baked edge. The party is **not yet playable there**.

## How it is wired

- The renderer may only import the simulation as types, so the app generates: `src/app/ground-tiles.ts` owns a worker (`ground-tile.worker.ts`) that runs `generateTile` and hands back `{heights, pixels}` in the layout of a baked tile (`world-tile-mix.ts` converts the generated layer weights to the renderer's earth and rock fractions).
- `src/render/region-tile-source.ts` decides, tile by tile, whether a tile is baked (fetched and decoded) or generated (asked of the injected `GeneratedTiles`). Baked tiles and saves are unchanged. The seed is the constant `broadSeed`.
- The generated ring is the tiles within 2 of the baked square that lie inside the plan (64 tiles: 100 within reach minus the 36 baked).
- A point exactly on the far edge of the baked square belongs to the baked tile behind it (`tileCell`): the company is held at that edge, and without this rule it stood on generated ground 85 m below the baked ground.
- If the worker stops, every waiting request fails and the streaming retries as it does for a failed fetch.

## Known defects (listed, not fixed here)

1. **The generated ground does not meet the baked ground.** At the east border of the baked square the baked heights are 153 to 165 m and the generated heights of the tile beside it are 68 to 78 m, on the 5 rows measured (row 0, 128, 256, 384, 512 of the tile at x 3, y 1): a step of about 85 m, a cliff or a void for anyone looking east. Matching the border needs its own step: a blend ring, or a generator that matches the baked border heights. The ring between baked and generated ground is the open question of [world-generation.md](world-generation.md). The ground mix has the same kind of seam; none of it is measured.
2. **The company cannot walk into the generated area.** The scene holds every saved position and every order point to the baked square with `clamp(..., regionMin, regionMax)` in `src/render/region-scene.ts` (saved spawn, member spawn, move orders, picked points, group formation). A company ordered east stops at x 4096. The simulation itself has no ground beyond the baked data, so lifting the clamp also needs the simulation's ground height to come from the generator.
3. **No dressing outside the baked square.** Flora and surface details are not drawn on generated tiles (step 6, L3 dressing).
4. **Unverified by a real game: a camera restored far from the company never lifts the loading screen.** The loading card waits for `groundDrawn` in `src/render/region-scene.ts`, which resolves when the first patch built by the streaming is actually drawn. The streaming builds patches around the company, the saved camera is restored as it was (`rig.restore`). When the saved camera is far from the company none of the built patches is in view, `data-ready` is never set and the load never finishes. It was seen with a save written by a test (company moved, camera kept 2.8 km away: 14 tiles built, no ready), on the branch and on main. Whether a real game can save such a camera (the free camera can be panned away) is not checked. The fix would be in the render layer: lift the gate on the first built patch, or stream round the camera as well. It deserves its own mission.

## Evidence

Captured with the `generated` scenario of `tools/region-capture.browser.spec.ts` on a worker with an NVIDIA card (renderer name checked: ANGLE D3D12 on the card, never the software one). The save is written by the test: the company is moved east, the saved camera is dropped so the game opens on the leader.

- Company at x 3900, tile ids on screen: the branch lists `4:-1 4:0 4:1 4:2` (generated) beside the baked tiles; main lists only baked tiles.
- Frame time (mean, 120 frames): 18.0 to 19.5 ms on the branch, 20.6 to 21.4 ms on main at the same view; within the noise of the measure, not a gain.
- A theme difference is not claimed: the interface does not change with the capture theme.
