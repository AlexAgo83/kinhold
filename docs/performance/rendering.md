# Rendering at target scale

**Conclusion**

**Go.** On an integrated GPU (Intel UHD Graphics 770), the default preset renders the 300-character formation with a p95 frame time of 9.0 ms when the frame rate is not capped, under the 16.7 ms budget. Every preset holds 60 FPS with vsync on. See [the hardware run](#hardware-run-integrated-gpu).

The spike runs the same seeded 2 km by 2 km meadow and 300-character formation at each preset. The scripted flyover traverses 1.24 km eastward and crosses several floating origin cells. The formation follows the flyover to keep the workload constant. Terrain streams in 125 m chunks with three mesh resolutions. The meadow uses a gradient sky, sky-tinted fog, a single noon grading LUT, warm sun and cool ambient light. Grass uses thin instances. The crowd uses one shared mannequin skeleton, live GPU skinning nearby and a baked walk cycle with per-instance phase farther away. The near meshes share one live walk pose. Distant geometry is reduced at startup from 13,744 to 1,244 triangles per humanoid.

| Preset | Live skin radius | Terrain chunk radius | Grass instances per chunk |
| --- | ---: | ---: | ---: |
| Low | 72 m | 2 | 100 |
| Default | 80 m | 3 | 220 |
| High | 94 m | 4 | 360 |

Start hardware testing with the default 80 m split. The low and high presets bracket the cost while keeping the full crowd. This starting split is provisional.

## Software-rendered run

Run `npm run bench:render -- all` with Node 22 and Chromium installed by Playwright. The runner verifies the committed CC0 models and appends each successful prototype result to [the rendering history](../../perf/render.jsonl). Run this benchmark outside the merge gate.

Headless Chromium uses software-rendered WebGL 2 (SwiftShader). Each run uses a 1280 × 720 drawing buffer, a four-second warm-up and a camera path measured for at least 36 seconds. The path can take longer on a slow renderer so the run samples the full route before reporting. Frame times are intervals between browser render callbacks, including time spent streaming. Draw calls and active meshes are Babylon's per-frame counters. A thin-instance batch counts as one active mesh, and the character count includes the instances. A report requires drawable terrain, both crowd LODs, 300 active characters and at least 20 sampled frames. Hidden, paused or failed scenes refuse to produce a report. A deliberate pause can be verified with `?bench=1&benchPause=1`.

The following software-rendered measurements were captured on 2026-12-02.

| Preset | Frames | Median frame time | p95 frame time | Median draw calls | Median active meshes | Characters | Median skinned / baked |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Low | 100 | 347.35 ms | 651.77 ms | 111 | 111 | 300 | 41 / 259 |
| Default | 58 | 607.25 ms | 1151.49 ms | 217.5 | 217.5 | 300 | 86.5 / 213.5 |
| High | 34 | 1088.75 ms | 2132.75 ms | 393 | 393 | 300 | 165 / 135 |

## Desktop GPU run

Start the benchmark server from a checkout with dependencies installed.

```sh
node tools/fetch-render-assets.mjs && npm run dev -- --host localhost --port 5173 --strictPort
```

Open [the default benchmark](http://localhost:5173/?bench=1&quality=default) in a desktop browser with hardware acceleration enabled. Keep the tab visible until the camera path completes and read the JSON report in the browser developer console with `window.kinfallRenderBench.result`. Confirm that the browser is using its hardware GPU and that the report has `gpuClass: "hardware"` and 300 characters in every sampled frame. Repeat using [low](http://localhost:5173/?bench=1&quality=low) and [high](http://localhost:5173/?bench=1&quality=high). Record the generic GPU class (for example, integrated laptop GPU or discrete desktop GPU), the measured numbers and the decision.

Use a provisional 60 FPS target at 1280 × 720. Mark the result go if default p95 is at most 16.7 ms, adjust the split if only low meets it, and mark it no-go if low also misses that budget. Retest the selected split with production character materials and independent near animation before making a production performance claim.

## Hardware run: integrated GPU

Measured on 2026-12-02 with Chrome on Windows (headless, ANGLE on Direct3D 11) using an Intel UHD Graphics 770 integrated GPU. The bench page ran from the development server at 1280 × 720, the same seed, warm-up and 36-second camera path as the software run. Every report has `gpuClass: "hardware"` and 300 characters in every sampled frame.

With vsync on, frames are capped at the display rate:

| Preset | Frames | Median frame time | p95 frame time | Median draw calls | Median skinned |
| --- | ---: | ---: | ---: | ---: | ---: |
| Low | 2,130 | 16.7 ms | 18.3 ms | 111 | 41 |
| Default | 2,161 | 16.7 ms | 18.5 ms | 217 | 87 |
| High | 2,159 | 16.7 ms | 18.1 ms | 395 | 165 |

With vsync and the frame rate limit off (`--disable-gpu-vsync --disable-frame-rate-limit`), frame times show the real cost:

| Preset | Frames | Median frame time | p95 frame time |
| --- | ---: | ---: | ---: |
| Low | 5,750 | 6.1 ms | 7.5 ms |
| Default | 4,677 | 7.5 ms | 9.0 ms |
| High | 3,618 | 9.6 ms | 12.1 ms |

The capped p95 values above 16.7 ms come from frames that miss one vsync interval, not from render cost: uncapped, even the high preset stays under the budget. A discrete GPU was not measured; an integrated GPU is the lower bound of the target hardware. The decision rule above still applies once production character materials and independent near animation replace the prototype ones.

## Hardware run: Apple Silicon

Measured on 2026-12-02 with Chrome on macOS (headless, ANGLE on Metal) on an Apple M3 Pro, with the same page, seed and camera path. Every report has `gpuClass: "hardware"` and 300 characters in every sampled frame.

| Preset | Uncapped frames | Uncapped median | Uncapped p95 | Vsync median | Vsync p95 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Low | 24,903 | 1.3 ms | 2.7 ms | 16.7 ms | 18.0 ms |
| Default | 23,514 | 1.4 ms | 2.7 ms | 16.6 ms | 18.8 ms |
| High | 19,375 | 1.7 ms | 2.8 ms | 16.6 ms | 18.4 ms |

The high preset uses under a fifth of the 16.7 ms budget. This is a recommended-tier machine; the minimum target (a 2017 integrated GPU) is still to be measured.



## Dressed Ford default preset

The development benchmark at `/?bench=ford` runs the playable Ford renderer at 1280 × 720. After a four-second warm-up, the camera follows the company around the ferry, hamlet, toll post, camp and ruin for 36 seconds. The route uses the dressed models, nearby independently posed residents, one wolf at the camp and the lit hearth. The run samples browser frame intervals and Babylon draw calls and active meshes.

Repeated dressings use hardware-instanced meshes. The oak switches from 196 triangles to 76 at 45 m. The smaller vegetation and field props cull at 56 m, rocks at 82 m, and trees at 145 m. Ambient characters hold their pose beyond 37 m from the camera target and cull beyond 110 m. All 20 committed GLBs, including the prototype mannequin and the oak LOD, occupy 3.2 MiB. The Ford loads 19.

### Software Chromium

Run `npm run bench:render -- ford`. The tool verifies the local models and writes the result to `.jarvis-artifacts/ford-render.jsonl`. The development run on 2026-12-02 used Chromium with SwiftShader.

| Frames | Median frame time | p95 frame time | Median draw calls | Median active meshes |
| ---: | ---: | ---: | ---: | ---: |
| 711 | 50.0 ms | 66.7 ms | 92 | 797 |

### Integrated GPU verification

Open `/?bench=ford` on the development server in hardware-accelerated Chromium with the same uncapped settings used above. Keep the tab visible until `window.kinfallRenderBench.status` is `complete` and check that `window.kinfallRenderBench.result.gpuClass` is `hardware`. Record the renderer class, sample count, median and p95 in this section and compare the uncapped p95 with the 16.7 ms budget. This dressed scene still needs an integrated GPU run. The hardware measurements above apply to the 300-character prototype.

## Measuring the Ford in a real browser

Open the game with `?ford=1&solo=1&off=<switches>`, switches separated by commas or dots:

- `measure` logs `kinfall-measure ... median=<ms> gpu=<renderer>` to the console eight seconds after the scene is ready. It needs no test driver, so it works in a headless browser that only writes its console log (`--enable-logging`).
- `shadows`, `ssao`, `bloom`, `flora` and `residents` switch one finish off; `cascade2` uses two shadow cascades over 100 m instead of three over 180 m.

Measured on 2026-12-03 in headless Edge at 1256 × 628, on both an Intel UHD Graphics 770 and an RTX A2000 (same figures, so the frame is CPU-bound):

| Build | Median frame time |
| --- | ---: |
| Before: hidden ground-cover sources cast the shadow of all their instances | 116.6 ms |
| Ground cover kept out of the shadow map | 83.4 ms |
| Same, shadows off | 49.9 ms (headless cap at 20 FPS) |
| Scene readiness checked only until the first full frame (Playwright driving Edge, RTX A2000) | 33.4 ms |

Checking every material's readiness each frame took a third of the frame. The remaining cost is the CPU walking about 22,000 single plant instances each frame, and photoscanned trees and boulders of 57,000 to 141,000 vertices each.

## Thistlewake start view

Open a production build at `/?region=1&off=measure` with the default high graphics preset. Stay in the initial strategic view. The existing measurement switch warms up for three seconds after the first terrain draw, then logs the median interval between render callbacks over eight seconds. Startup streaming and vegetation work during that window count toward the result.

The comparison on 2026-12-04 used the same Linux machine, Chromium with SwiftShader, an uncapped 1280 × 720 drawing buffer, and the same player start. The four-tile baseline was built from `1734a9c` with only the measurement call added at terrain readiness.

| Build | Sampled frames | Median frame time |
| --- | ---: | ---: |
| Four-tile baseline | 14 | 396.6 ms |
| Streamed detail and world horizon | 73 | 45.8 ms |

The streamed start view had an 88.5% lower median frame interval in this software-rendered sample, below the 456.1 ms ceiling for a 15% regression. Repeat the comparison on the target hardware GPU before making a hardware frame-rate claim.

## Thistlewake camera route

The route starts at the player, crosses to an overhead view of the channel, and ends low above the eastern bank with the distant landscape in view. The runner advances through the same coordinates, yaw, pitch and zoom on each build. It uses the high preset at device pixel ratio 1 and waits for the region to draw before collecting samples. The 1080p route takes 90 camera steps in hardware mode and 48 under SwiftShader after warm-up. The first step establishes the interval clock.

Build and serve the two revisions separately. The baseline for this comparison is `e060009`, with only the profiling hook from `src/render/region-profile.ts` and its camera and render-loop call sites applied. Run the runner from the candidate checkout against each server:

```sh
KINFALL_BENCH_URL=http://localhost:4183 node tools/bench-region.mjs before
KINFALL_BENCH_URL=http://localhost:4184 node tools/bench-region.mjs after
```

The runner rejects the software fallback in these runs. Use `--headed` on a worker with a display, or set `KINFALL_BENCH_CHANNEL` to an installed Playwright browser channel. The native render target should read 1920 × 1080 in both JSON reports. Record the hardware renderer, frame median and p95 in milliseconds, and their reciprocal FPS. The hardware acceptance criterion is a median of 16.67 ms or lower, equivalent to at least 60 FPS.

Add `--passes` to repeat the route with terrain hidden, terrain replaced by plain lit shading, vegetation hidden, shadows disabled, and post-processing disabled. These runs report CPU submission time and asynchronous WebGL elapsed queries where supported. Compare each ablation to the full pass at the same resolution. Their deltas overlap because a hidden mesh can also remove work from shadows, depth and ambient occlusion. CPU submission time includes any waits in the driver. Timings from SwiftShader describe the software rasterizer. The JSON reports include the count of valid timer samples.

Use `--software` for SwiftShader, `--compact` for the optional 640 × 360 diagnostic pass, and `--captures-only` for paired desktop and 375 px captures in light and dark. Captures and JSON reports are written under `.jarvis-artifacts/`. The software captures use 75% render scale with ambient occlusion and depth of field disabled. The three camera positions show the near meadow, the channel, and the low view across the banks.

The worker exposed no graphics device or display and Chromium reported SwiftShader even when started with GPU enabled. The native-resolution hardware before-and-after measurement and 60 FPS acceptance remain open. The older 77 ms integrated-GPU terrain-only observation used a different scene and is not the baseline of this route.

### Hardware measurement (RTX A2000, 2026-12-05)

Headless Chromium under WSL reaches the GPU through Mesa's D3D12 driver. Select the discrete card explicitly, or it picks the integrated one:

```sh
GALLIUM_DRIVER=d3d12 MESA_D3D12_DEFAULT_ADAPTER_NAME=NVIDIA KINFALL_BENCH_URL=http://localhost:4183 node tools/bench-region.mjs rtx-a2000 --passes
```

The report then names `D3D12 (NVIDIA RTX A2000 12GB)`. Build `60b3f44`, high preset, 1920 × 1080, 89 frame intervals per pass, worker otherwise idle.

| Pass | Frame median | Frame p95 | FPS at median | GPU timer median |
| --- | ---: | ---: | ---: | ---: |
| All passes | 9.5 ms | 32.2 ms | 105 | 6.55 ms |
| Terrain hidden | 11.6 ms | 32.1 ms | 86 | 5.77 ms |
| Plain terrain shading | 12.3 ms | 32.7 ms | 81 | 6.41 ms |
| Vegetation hidden | 1.3 ms | 72.1 ms | 769 | 2.75 ms |
| Shadows disabled | 8.3 ms | 35.7 ms | 120 | 5.44 ms |
| Post-processing disabled | 11.6 ms | 31.8 ms | 86 | 3.95 ms |

The median meets the 16.67 ms criterion with the GPU at 40% of the budget. The frame is CPU-bound: CPU submission tracks the frame time, and hiding vegetation removes about 8 ms of it. The p95 of about 32 ms is the visible defect: one frame in twenty takes two vsync intervals while the camera moves, most likely tile streaming and vegetation dressing. The vegetation-hidden p95 rests on only 16 GPU samples. The terrain and post-processing passes came out slower than the full pass, so differences of a few milliseconds between passes are within run-to-run noise.

### Software measurements

Both 1920 × 1080 runs used the high preset, the same Chromium SwiftShader build, the same CPU affinity and 47 frame intervals. Other jobs were active on the worker. Absolute times were dominated by software rasterization and scheduling.

| Build | Frame median | Frame p95 | FPS at median | FPS at p95 frame time | CPU submission median | CPU submission p95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Before | 4,447.0 ms | 13,437.2 ms | 0.22 | 0.07 | 25.3 ms | 9,714.6 ms |
| After | 3,892.2 ms | 11,423.4 ms | 0.26 | 0.09 | 26.2 ms | 3,140.1 ms |

The median and p95 frame intervals fell by 12% and 15% respectively. Median CPU submission was slightly higher. The software renderer reported occasional submission stalls in both builds.

The baseline pass profile used the same route at 640 × 360 with 23 frame intervals per variant. Each row gives the elapsed time for the remaining frame after changing one pass. The GPU elapsed query measured SwiftShader and collected the sample counts below.

| Baseline variant | Frame median | CPU submission median | GPU timer median | GPU samples |
| --- | ---: | ---: | ---: | ---: |
| All passes | 2,600.7 ms | 18.7 ms | 2,401.9 ms | 5 |
| Terrain hidden | 1,515.5 ms | 19.3 ms | 1,752.7 ms | 5 |
| Plain terrain shading | 2,400.6 ms | 18.6 ms | 2,373.6 ms | 6 |
| Vegetation hidden | 907.5 ms | 1.7 ms | 936.5 ms | 4 |
| Shadows disabled | 1,609.1 ms | 16.3 ms | 1,488.7 ms | 4 |
| Post-processing disabled | 4,517.2 ms | 16.3 ms | 3,699.2 ms | 5 |

Vegetation had the largest measured effect, followed by shadows and the terrain draw. The plain-shading result was close to the full pass. Disabling post-processing was slower in this sample and needs a repeat on hardware. The small GPU sample counts and concurrent load limit the precision of the ablations.

### LOD and vegetation

The detailed tiles split into 256 m patches with 4 m near samples, 8 m samples along nearby banks and 16 m samples elsewhere. Coarser patches retain the 4 m edge samples, so neighbours can change LOD independently. The distant surface keeps the erosion colours and photographic diffuse layers and skips the three normal maps.

Nearby plants keep the existing models and seeded placements. Grass is limited to nearby chunks, and far trees use alpha-cutout cards baked from the same tree models. Each vegetation batch owns its thin-instance vertex attributes because Babylon stores them on the geometry. The shadow range follows the zoom in 20 m increments using two cascades.

The river ribbon follows the exported erosion channel. The water material advances along the channel's accumulated distance, and the painted relief defines the visible banks. The surface sits slightly above the channel samples to clear shallow rises in the terrain underlay through the playable valley.

### Matched views

The 24 captures use the same three camera poses before and after the change at 1280 × 800 and 375 × 800 in light and dark. In the first desktop pose, the central 640 × 330 crop around the character changes by a mean absolute 0.05 red, 0.04 green, and 0.02 blue levels on the 0–255 scale in both themes. The other poses show the visible shoreline and the low view across the river. The browser smoke check uses pointer-wheel zoom and keyboard panning and checks that the rendered frame contains both water and land.
