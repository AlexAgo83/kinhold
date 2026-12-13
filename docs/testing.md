# Browser testing

`npm run test:browser` builds and serves the app in Vite's `browser-test` mode.
Playwright keeps the bundle in `.cache/browser-dist` so it can also test a fresh
checkout and leaves the production bundle from `npm run build` available.

The region specs use `installRegionClock(page)` before navigation to start with a
frozen simulation clock on every document, including a loaded save. After
issuing a real input action, use `stepRegionClock(page, milliseconds)` to advance
the clock source and wait for the HUD to consume the new sample. The simulation
still applies the selected speed, including zero when paused. Camera input,
rendering, settings, and asset streaming continue on their normal clocks.
Production builds always use the real clock.

Use the HUD and save card's `data-day` and `data-hour` for persisted time, and
`aria-pressed` for selection and speed controls. Use the canvas readiness and
state attributes for world interactions. Keep text assertions for localized
copy and poll for the relevant state after issuing an input.

After the standard PR run, dispatch the **CI** workflow on the branch under test
with **repeat_region** enabled to collect repeat counts.

```sh
gh workflow run ci.yml --ref your-branch -f repeat_region=true
```

The six targeted cases run ten consecutive times each with retries disabled.
The list reporter records each attempt and the pass count.

## Where the browser suite runs

The browser suite is a local gate: run it with `npm run ci` before pushing. GitHub CI does not run it on pushes or pull
requests, because it takes too long. The `browser` job, started by hand from the workflow page, runs it on a self-hosted
GPU runner labelled `kinhold-gpu`, with `KINFALL_GPU=1`. That variable makes Playwright launch Chromium on the graphics
card through ANGLE; without it, Chromium draws with SwiftShader. On a WSL worker Mesa would still pick llvmpipe, on the CPU; with
`KINFALL_GPU=1` the Playwright config (which `tools/capture.sh` runs) and `tools/bench-region.mjs` set `GALLIUM_DRIVER=d3d12` and
`MESA_D3D12_DEFAULT_ADAPTER_NAME=NVIDIA` themselves, so the variable is enough. A global setup (`tools/gpu-guard.ts`) then
reads the WebGL renderer before any test and stops the run with a clear message on llvmpipe or SwiftShader; the bench
refuses software renderers the same way unless `--software` is given. Each run builds and serves on a port free when it
starts, closed with the run, so runs on a shared worker never meet; `KINFALL_PORT` still forces one. GitHub's own runners keep the fast checks: types, unit
tests, the build, the code map and the secret scan.

## Test health notes (2026-12-11)

- **The browser suite has no automatic gate.** GitHub never runs it on a push, and no manual `browser` run exists in
  the history, so a spec can drift from the product unseen until someone runs `npm run ci` with the browser step. That is
  how `tools/boot.browser.spec.ts` went stale: the Low quality preset has used the lite shadows ("Allégées") since the
  three shadow levels landed, and the spec still expected the old "Désactivé". It now asserts the current label, so it
  still protects what it did: choosing Low turns the shadows down and the choice survives a reload.
- **`tools/client-update.browser.spec.ts` was a stale spec, not a game defect.** A click on a saved-game card in the
  load menu opens the card's actions (Charger, Renommer, Supprimer); only Enter on the focused card loads at once. The
  spec clicked the card and waited six minutes for a canvas that never came. It, and the three `region` specs that
  load a save the same way, now click the Charger link (`loadFirstSave` in `tools/region-browser-settings.ts`).
- **One failing project no longer hides the others.** The projects depend on each other (`pages`, then
  `model-viewer`, then `region`), and Playwright skips every dependent of a failed project: the single failing spec
  above kept 48 others from running. `npm run test:browser` (`tools/browser-suite.mjs`, the browser step of
  `npm run ci`) now runs each project on its own, in the same order, and fails at the end listing the failed projects.
  `playwright test` with arguments still behaves as before.
- **Scripted raiders pause the game.** In a browser build without a roam seed a raid arrives on day 1 at about 11 h,
  and "pause on fight" (on by default) freezes the clock, so any spec that lets game time pass starved or stalled
  behind it. `installRegionClock` now sets `calm: true` (no scripted dusk pack, no scripted raiders); the loot and
  capture specs, which are about those fights, pass `calm: false`.
- **Bush and herb patch aimed at (M-1953).** At the spec's camera the bush is pickable on only about 8 px, just above
  its marker anchor, so a held right press on the anchor never opened the "Buisson à baies" menu. The loot spec now
  sweeps a 40 px window round the anchor, nearest points first, until the hover names the plant, for the bush and for
  the herb patch; `region-loot.browser.spec.ts` passes 2 of 2 on a GPU worker. A bush that small is also a hard target
  for a player at that zoom.
- **Stale expectations retargeted (slice 2).** The leader under the pointer shows the move cursor
  (`region-hover.ts`), so the loot spec reads "move" there and the "trade" cursor of an unselected ally is read in
  `region-company.browser.spec.ts`, which has two members. The loot spec's walks to the bag, sword, bush and herbs now
  run calm (the raider's body test keeps the scripted raiders): "pause on fight" froze the clock the first time they
  showed, so the walk to the bag never progressed. In the 375 px Studio the facts panel covers the model's row at every
  scroll position, so `idle-poses.browser.spec.ts` selects it from the keyboard when no scroll position gives a hit.
  The chest zoom in `region-hud.browser.spec.ts` is read against
  where the camera started (each wheel notch scales the distance by `exp(0.0015 * delta)`), not against a fixed 22 m
  from an older start distance. The Studio list counts the model file (115,147 triangles for the man) and the preview
  adds the generated hammered helmet that `addGeneratedHelmets` seats on every average-outfit figure (2,873), so the two
  numbers differ by exactly that file; the spec asserts the difference instead of a 10 percent band. It is not a game
  defect.
- **Per-test budgets under load.** Run alone, every test of the files below is far inside its budget; a loaded worker
  multiplies the times. Measured on a 12-core worker, worst of three runs, before and after splitting the repository scans
  in thirds and reading the file list once per file: `privacy` 52 ms to 15 to 18 ms per third; `localization` thirds 22 to
  25 ms to 14 to 21 ms; with 48 busy loops on the 12 cores (a 4x oversubscribed worker): `privacy` 408 ms to 117 to 151 ms per
  third. The generated-ground edge test of `baked-border.scenario.test.ts` (deleted with the baked border in M-2067)
  built one full tile (about 190 ms alone, 1.8 to 2.0 s at that load).

## Checking a figure change by eye

Tests read the figure's geometry but cannot say whether it looks right. After
changing the rig, the proportions or the outfits, capture the character preview
and look at it. Serve the branch with `npm run dev -- --host`, then run the
capture script from a machine with Playwright's Chromium, ideally not the
workstation you develop on:

```sh
KINFALL_URL=http://your-dev-host:5173/ node tools/figure-captures.mjs Carrure captures
```

It opens the character creator in French, takes the man and then the woman,
drives the named Body slider (`Carrure`, `Corpulence`, `Taille`...) to both
bounds with the keyboard, and saves one preview image per bound. If Vite
answers "Blocked request", start it with
`__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS=your-dev-host` set. Software rendering
draws a few frames a second, so the script waits for the preview to settle
rather than judging motion.


## The camp walkthrough

`tools/region-camp.browser.spec.ts` plays the camp of residents with real mouse and keyboard input, in the `region`
project: a new game on a pinned world seed (five residents), the camp counted through `data-residents`, a walk away and
back with right clicks, the evening fire and the residents asleep by their beds, a save loaded again from the home menu
with the same residents and names, and a dead resident staying dead. The one injection is the stored resident whose torso
is emptied before the last reload, as the unit tests do; there is no in-game way to kill a resident yet. Clicking a
resident to see a card is a `test.fixme`: no resident card exists. Run it alone on a GPU worker, with captures:
`KINFALL_CAPTURE_DIR=<folder> KINFALL_GPU=1 npx playwright test --no-deps --project=region tools/region-camp.browser.spec.ts`.

## Working notes for a session on this repository

- Missions on Kinhold are supervised and addressed to the session that does them: claim, `git worktree add -B <branch> <scratch>/k<num> origin/main` (node_modules linked), a throttled local check, push the branch, `done --branch`, clean the worktree after the merge. Jarvis counts files outside the announced scope without blocking.
- Local checks on the operator's workstation run under `systemd-run --user --collect --wait --pipe -p CPUQuota=400% -p Nice=19`. Under that cap the localisation tests exceed their time budget: known, unrelated; GitHub CI is the verdict. Biome is pinned: `npx -y @biomejs/biome@2.6.10 check --diagnostic-level=error src tools/*.ts content docs`. Regenerate the map with `node tools/generate-map.mjs` and run knip for exports left unused.
- `console.log` does not reach the output of scenario tests under a throttled vitest: write to a file behind an environment variable, then remove it. Files close to 500 lines: `src/sim/pack.ts`, `src/app/region-pack-session.ts` (an exception); new pack logic goes in `pack-aim`, `pack-hunt`, `pack-bite` or `pack-rules`.
- Captures on the GPU worker go through `tools/capture.sh` and the `jarvis-gpu` lock; never wrap its two ssh stages in the lock yourself.
- Frame times on the GPU worker: `tools/bench.sh <branch> <label> [--passes] [--static] [--size=1366x768] [--cpuprofile]` runs `tools/bench-region.mjs` on a pushed branch in a worktree of its own, under the card lock, and brings the JSON back to `.jarvis-artifacts/bench/`. `--passes` repeats the run with terrain, ground, vegetation, shadows or post-processing turned off; `--static` holds the camera still. The per-system `cpu` and `draws` say where the frame goes. For function names, run the bench locally against `npx vite` with `--software --compact --cpuprofile`: it prints the functions with the most self time and writes the `.cpuprofile` for DevTools.
- `tools/capture.sh` checks the branch out in the worker's shared checkout before it waits for the card: a capture queued behind another can run the other's branch ("Unknown scenario" or missing shots). Retry, or give it a worktree of its own as `bench.sh` does.
- Open points: the Studio Combat tab measured a minimum body distance of 0.04 m on a ten against ten with seed 4242 (the scenario test measures 0.53 m, threshold 0.5), and the packed case of the ten against ten passes the spacing check barely; tightening either breaks the other first. Combat reach and the separation push (8 m/s) were chosen by the session that wrote `design/combat/targeting.md`.
