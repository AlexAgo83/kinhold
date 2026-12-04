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
