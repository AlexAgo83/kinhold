# Headless balance reports

Use Node 22 and install dependencies with `npm ci`. Run the following from the repository root.

```sh
npm run balance -- --help
npm run balance -- all --seeds 200
npm run balance -- ford-test-raid-orders --seeds 40
npm run balance -- ford-test-raid-orders --seed 15
```

A batch defaults to all scenarios and 200 consecutive seeds starting at zero. It uses up to four worker threads and writes `perf/balance.md` and `perf/balance.json`. Each batch replaces the previous reports. A target miss is a balance finding and the command still exits successfully. A single-seed replay prints the same seed, score, and outcome object stored under `worst` in the JSON report and leaves both reports intact. Use the same checkout and scenario ID when replaying. The lowest scores are the worst cases, with smaller seeds first when scores tie.

## Scenario grid

- The six weapon matchups test each implemented class against the same opponents within each matchup. Each matchup names the class expected to lead so the target can be assessed as a win-rate margin. The Ford currently supplies hatchet, cudgel, spear, and sling. The strip and sweep trials show the available classes' win rates and report a miss with an unavailable margin for the missing class.
- The positioned and frontal units use the same gear and stance. The first aid comparison uses field bandages, followed by one in-game day on Standard. The design's infection and doctor figures require those mechanics. The field comparison uses the directional failure-ladder target.
- The director trials play the Ferry Survivors opening and help at the toll. They observe the next 12 in-game days. The relief trial advances three extra days to observe the end of late peaks and their quiet windows.
- The order comparison uses the prepared Ford test fight from the operator note. The passive group gives no orders. The active group changes stance, tells its front pair to guard their positions on the rise, and focuses the opposing hatchet. Both groups face the same deployments and seeds. The threshold for a clear gain is 15 percentage points. The report treats draws as zero wins.

## Adding a scenario

Add a `*.scenario.ts` file to `tools/balance/scenarios/`. Export an array of scenario definitions with a unique ID, a description, and a metric with its source, target, comparison, and measurement function. Use `run(seed)` to define the setup and orders, returning a numeric score for worst-case sorting and JSON-serializable outcome details. Discovery uses the file suffix, so new scenarios require no runner changes. The example fixture exercises discovery and replays its worst seed in a fresh worker.

```sh
npm test -- tools/balance/runner.scenario.test.ts
```

The balance batch and its fixture test run on demand.
