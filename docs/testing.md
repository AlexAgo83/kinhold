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

Each of the six targeted cases gets a separate runner for ten consecutive
executions with retries disabled. The list reporter records each attempt and
the pass count. Standard PR runs keep the normal shard schedule. Use those
runs to compare shard durations with main.
