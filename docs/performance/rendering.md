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

Use `--software` for SwiftShader, `--compact` for the optional 640 × 360 diagnostic pass, and `--captures-only` for desktop and 375 px captures. Captures use the light theme by default. Set `KH_THEMES=light,dark` to capture both themes. Captures and JSON reports are written under `.jarvis-artifacts/`. The software captures use 75% render scale with ambient occlusion and depth of field disabled. The three camera positions show the near meadow, the channel, and the low view across the banks.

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

## Thistlewake stutter investigation

### Instrumented baseline before scheduling and batching changes

The local worker has no accessible hardware GPU. The compact route ran at 640 × 360 with Chromium/SwiftShader and the existing tile and vegetation builders. Its wall times are dominated by software rendering and cannot resolve the cause of the 32.2 ms p95 on the RTX A2000. It can expose synchronous streaming work and show whether that work falls in the same interval as a slow frame.

The first full pass measured 23 intervals, all above 16 ms. Streaming exceeded 16 ms in 22 of those intervals, but the longest interval spent 4,075.6 ms outside the instrumented CPU work and 60.4 ms in streaming. The third-longest interval spent 3,839.2 ms inside the CPU callback, including 3,743.8 ms in tree draw submission and 57.8 ms in streaming. Streaming was a substantial source of CPU work, but it does not explain the largest local spikes by itself. A matched hardware trace is needed to test the original hypothesis.

| Pass | Frame median / p95 | CPU median / p95 | GPU median / p95 | GPU samples |
| --- | ---: | ---: | ---: | ---: |
| Full, before | 1,981.1 / 4,018.0 ms | 79.4 / 3,646.4 ms | 1,907.04 / 2,129.16 ms | 8 |

| Full pass system | CPU median / p95 (ms) | Draws median / p95 | Instances median / p95 |
| --- | ---: | ---: | ---: |
| Terrain | 0.9 / 6.0 | 8 / 79 | 8 / 79 |
| Grass | 2.7 / 9.1 | 61 / 67 | 5,352 / 6,193 |
| Trees | 0 / 2.1 | 0 / 9 | 0 / 9 |
| Flora | 3.2 / 10.4 | 29 / 72 | 151 / 287 |
| Characters and animation | 0 / 1.1 | 0 / 7 | 0 / 7 |
| Shadows | 6.7 / 14.1 | 354 / 402 | 521 / 607 |
| Post-processing | 3.0 / 7.0 | 128 / 246 | — |
| Tile streaming | 51.9 / 1,814.2 | — | — |

The interval starts at the CPU callback and ends at the next callback. The report attaches CPU submission and asynchronous GPU query results to the frame submitted at the start of that interval. Pending or disjoint GPU queries appear as null. Each slow-frame entry reports measured system work, other CPU work such as scene traversal and driver waits, and the interval outside that CPU scope. CPU and GPU execution can overlap. Draws are actual submissions grouped by pass. Instance counts are active submitted mesh instances, counted once per mesh per system, including single meshes. Fullscreen passes and streaming do not have scene instances. Network and worker wait time do not count as CPU work.

### Scheduled streaming and static vegetation

Height and mix assets are fetched and decoded in a worker. Streaming prefetches up to two tiles along the player's direction of travel before they enter the normal load radius. The main thread generates terrain one patch at a time and builds vegetation in seed-cell slices. It targets 3 ms of shared streaming work per frame, checking the deadline between steps, with separate caps of two terrain and two vegetation upload steps. A single upload or driver call can overrun the deadline.

Vegetation retains the original seed grid, placements, density settings and textures. Render chunks group four seed cells into static thin-instance buffers. Compatible parts that share a material and vertex layout draw together. Scene culling operates on chunks, and the plant shader dithers distance cutoffs and the tree model-to-card transition. The seeded density is independent of camera movement.

The local before-and-after runs used the compact route, high preset and Chromium/SwiftShader at 640 × 360 with 23 intervals per pass. The candidate waits for active grass in vegetation-enabled passes. The baseline post-processing ablation was rerun from the instrumented baseline with the same readiness check. The worker had other work during sampling. All values in the timing columns are median / p95 in milliseconds. Each arrow shows before → after.

| Pass | Frame | CPU | GPU | Valid GPU samples |
| --- | ---: | ---: | ---: | ---: |
| Full | 1,981.1 / 4,018 → 746 / 1,642.8 | 79.4 / 3,646.4 → 8.5 / 1,614.2 | 1,907.04 / 2,129.16 → 735.45 / 831.88 | 8 → 8 |
| Terrain hidden | 1,451 / 2,763.3 → 356.4 / 786.1 | 58.1 / 2,760.1 → 13.5 / 625.8 | 1,366.78 / 1,524.76 → 368.87 / 402.19 | 8 → 10 |
| Plain terrain shading | 1,235.4 / 2,550.2 → 490.4 / 1,145.6 | 44.1 / 1,092 → 15.5 / 1,088 | 1,173.26 / 1,429.22 → 478.82 / 557.63 | 8 → 8 |
| Vegetation hidden | 132.1 / 285.7 → 180.3 / 312.3 | 4.8 / 11.7 → 7.9 / 20.9 | 112.78 / 136.78 → 154.58 / 188.27 | 15 → 15 |
| Shadows disabled | 925.8 / 2,143.4 → 665.1 / 1,582.1 | 43.9 / 1,750.9 → 14.2 / 1,580.5 | 896.47 / 964.79 → 689.08 / 842.83 | 8 → 8 |
| Post-processing disabled | 3,643.7 / 7,779.2 → 1,449.1 / 3,097.3 | 78.8 / 3,454.6 → 12.5 / 1,904.8 | 3,086.66 / 3,564.74 → 1,294.02 / 1,481.63 | 8 → 9 |

| Full pass system | CPU median / p95 (ms) | Draws median / p95 | Instances median / p95 |
| --- | ---: | ---: | ---: |
| Terrain | 0.9 / 6 → 0.4 / 1.3 | 8 / 79 → 8 / 33 | 8 / 79 → 8 / 33 |
| Grass | 2.7 / 9.1 → 0.5 / 1.5 | 61 / 67 → 10 / 17 | 5,352 / 6,193 → 2,285 / 4,259 |
| Trees | 0 / 2.1 → 0.3 / 1,173.9 | 0 / 9 → 1 / 11 | 0 / 9 → 1 / 11 |
| Flora | 3.2 / 10.4 → 0.1 / 0.2 | 29 / 72 → 1 / 1 | 151 / 287 → 16 / 16 |
| Characters and animation | 0 / 1.1 → 0 / 0.4 | 0 / 7 → 0 / 7 | 0 / 7 → 0 / 7 |
| Shadows | 6.7 / 14.1 → 0.8 / 1.7 | 354 / 402 → 68 / 74 | 521 / 607 → 52 / 55 |
| Post-processing | 3 / 7 → 0.8 / 1.6 | 128 / 246 → 42 / 64 | 0 / 0 → 0 / 0 |
| Tile streaming | 51.9 / 1,814.2 → 2.6 / 9.8 | 0 / 0 → 0 / 0 | 0 / 0 → 0 / 0 |

The full pass's combined per-frame grass, trees and flora submission CPU moved from 6.3 / 19.2 ms to 1 / 1,174.2 ms (median / p95). Active counts changed during the route, so the table describes the submitted workload, including dressing progress. The candidate had zero intervals with more than 16 ms attributed to CPU streaming. Tree submission still stalled in some candidate frames, and the vegetation-hidden ablation was slower on the candidate. Software rasterization and asynchronous waits dominate these wall times.

The local artifacts `region-final-before.json` and `region-final-after.json` include the systems for every sampled frame and a separate list of all frames over 16 ms. The local `region-timing-baseline.patch` applies the instrumentation to the checkout before the scheduling and batching changes. Repeat that instrumented baseline and the candidate at 1920 × 1080 on the RTX A2000 class. Check that the full-pass wall p95 is under 16 ms, the median has stayed at or below the hardware baseline, vegetation CPU is at most half the baseline, and the vegetation transitions preserve the default view.

## The region on a Retina MacBook (M-2213, M-2216)

`tools/bench-region.mjs --static --settle=40 --size=1512x945 --dpr=2` on the operator's MacBook (Apple M3 Pro, Chrome,
ANGLE on Metal), camera still at the bench's first view, 3024 x 1890 pixels drawn. On Metal the GPU timer reads more
than the frame itself (80 ms of GPU in a 27 ms frame): read the frame time, and the gain when a pass is turned off.

| Run (frame median) | Full | Occlusion off | Depth of field off | Bloom off |
| --- | ---: | ---: | ---: | ---: |
| Before M-2216 | 26.9 ms | 17.3 ms | 22.9 ms | 25.5 ms |
| Occlusion at half the CSS pixels, its own depth and normals at that size | 20.5 ms | 15.7 ms | 13.1 ms | |

The ambient occlusion read a depth and normal pass of the whole scene at the Retina size: it now draws its own at
half the screen's CSS pixels, as on a screen of density 1, where nothing changes. The depth of field is the next cost
(about 7 ms on this screen). On the capture host's RTX A2000 at the same density the whole frame takes 10.7 ms once the
first tiles have streamed in (6.3 ms CPU, 6.3 ms GPU).
