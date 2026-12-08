# Region performance

Performance pass before release 0.3.1. It measures the region scene on a real graphics card, finds the main costs, and makes them cheaper without removing a feature.

## How it is measured

`tools/bench-scenes.mjs` runs the production build in Chromium with ANGLE on the worker's graphics card. It refuses to run on a software renderer (llvmpipe, SwiftShader). It uses a 1920x1080 view, with no frame limit (`frameLimit: 0`) and no vsync. It measures three scenes on the medium and low presets:

- **idle**: a new game at the start, standing still.
- **fight**: a loaded save with three members fighting three tough wolves that bite, close up. The fight is measured three times: before any hover, with a member hovered (the silhouette outline on), and after the hover is cleared.
- **wind**: the low view over many bushes swaying.

Each phase records 180 frames: whole frame time, CPU time, GPU time (timer query), and the draw calls of the whole frame (`RegionFrame.draws`). On a WSL worker, the browser needs `GALLIUM_DRIVER=d3d12 MESA_D3D12_DEFAULT_ADAPTER_NAME=NVIDIA` to reach the card.

`?regionProfile=full` exposes the profile, and its `scene`, to the page for in-page trials. Never return the profile from `page.evaluate`: serializing the scene crashes the page.

## Where the time goes

The figures were measured on the idle medium scene on the RTX A2000, with a CPU profile and in-page trials.

- **Frame**: about 11 ms on medium, of which about 9 ms is CPU and 4.5 ms is GPU, overlapping. Low takes about 6 ms.
- **Shadows**: half of all draws (374 of 748). Each caster is drawn once per cascade (two cascades in the region). Shrubs, stones and rocks were 75 of the draws in the far cascade, where their shadows are a few pixels.
- **Depth pass**: about 189 draws. It is shared by depth of field and the hover outline's occlusion, and draws the whole scene again. Ground cover made 66 of those draws, for grass that lies on the ground and shares its depth to a few centimetres.
- **Uniform uploads**: `uniformMatrix4fv` runs about 1,080 times a frame (one world matrix per draw) and takes about 2.6 ms of CPU. It falls with the draw count.
- **Outline layer**: about 10 draws of its own. It is cheap, but hovering starts the depth pass when depth of field is off (the low preset).
- **Layout reads**: combat floats, the loot HUD and field picking read element sizes every frame and forced a layout. They now read a size cached by a `ResizeObserver` (`cssSize` in `src/ui/dom.ts`, with a copy in `src/render/field-picking.ts`). The loot HUD also writes its title and label only when they change.

## Changes

- Shrubs, stones and rocks cast shadows only in the nearest cascade (`leaving` in `src/render/ford-light.ts`). Their shadows stay near the camera.
- Ground cover is left out of the depth pass, for depth of field and the outline.
- Element sizes are cached, as described above.

Both render lists reuse one array, so nothing is allocated per frame.

Two candidates were tried and dropped:

- **Setting the depth pass's render list explicitly to leave out ground cover and flora.** This added 220 draws, because an explicit list loses the default instance handling. The custom render list callback is used instead.
- **Running the depth pass only while something is hovered.** It showed no gain in the production build and was reverted. The first profile, on the dev server, had wrongly charged it 4 ms.

## Before and after

A WSL worker with an RTX A2000 12 GB, ANGLE on D3D12, one run each. "Before" is the bench at 7a75466; "after" is the mission branch. Values are medians in milliseconds unless noted; p95 is the 95th percentile of frame time.

| Scene | Frame | p95 | CPU | GPU | Draws |
| --- | --- | --- | --- | --- | --- |
| medium idle | 11.0 / 11.2 | 19.1 / 20.3 | 9.5 / 9.1 | 4.46 / 4.00 | 587 / 507 |
| medium fight, before hover | 11.1 / 11.1 | 18.8 / 19.5 | 8.8 / 8.9 | 4.20 / 3.92 | 602 / 514 |
| medium fight, outline on | 11.8 / 10.4 | 17.8 / 13.2 | 9.6 / 8.4 | 4.93 / 4.23 | 772 / 633 |
| medium fight, after hover | 11.4 / 10.3 | 18.8 / 15.1 | 9.5 / 8.1 | 4.87 / 4.13 | 794 / 655 |
| medium wind | 12.9 / 11.4 | 23.4 / 23.9 | 11.0 / 9.6 | 4.94 / 4.09 | 731 / 650 |
| low idle | 6.0 / 5.9 | 12.8 / 13.7 | 4.7 / 4.5 | 2.02 / 2.05 | 164 / 161 |
| low fight, before hover | 6.5 / 6.4 | 12.3 / 13.6 | 4.7 / 4.6 | 1.68 / 2.24 | 170 / 170 |
| low fight, outline on | 6.3 / 5.1 | 8.2 / 7.7 | 4.4 / 3.3 | 2.39 / 1.90 | 405 / 347 |
| low fight, after hover | 6.5 / 5.5 | 7.9 / 7.1 | 4.4 / 3.5 | 2.31 / 1.92 | 363 / 305 |
| low wind | 6.4 / 6.3 | 13.3 / 12.8 | 5.0 / 4.9 | 1.67 / 1.71 | 230 / 232 |

On medium, every scene draws 80 to 140 fewer calls, and GPU time falls by 0.3 to 0.85 ms. The fight with the outline on is 1.4 ms faster per frame on medium and 1.2 ms on low. The low idle and wind scenes have no shadows and no depth pass, so they do not change.

Each figure comes from a single run, so differences under about 0.5 ms, and every p95, are within the noise. The draw counts repeat exactly from run to run.

The first baseline, taken on another worker before the GPU variables were set, ran on llvmpipe and was discarded. The bench now refuses to run in that case.

## What is left

The CPU side, about 9 ms on medium, is the larger half. It is spread over Babylon's mesh evaluation, the matrix uploads and the animation of the rigs. Reducing it further means merging flora meshes, or freezing static world matrices, per chunk. That is a larger change than this pass.
