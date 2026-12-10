<img src="docs/media/icon.png" alt="Kinhold icon" width="64" align="left" />

# Kinhold

<br clear="left"/>

![Status](https://img.shields.io/badge/status-early%20development-D9A55B)
![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6?logo=typescript&logoColor=white)
![Babylon.js](https://img.shields.io/badge/Babylon.js-9-BB464B)
![Players](https://img.shields.io/badge/players-1%20to%204%20co--op-3E8C8A)

**Nobody remembers why the ancestors shut themselves in. Everyone has an opinion about opening the door.**

Kinhold is an open-world squad sandbox RPG in 3D that runs in the browser, alone or with up to three friends. You start with nothing, in a huge world that does not wait for you. Your people remember what you put them through.

![Kinhold title art: a small squad on a ridge looks toward a sealed city](docs/media/title.jpg)

> Kinhold is the working title (the repository keeps its code name, Kinfall) and the game is in early development: a first region already plays in the browser (survival, combat, loot and hunting with a small company), while its people, cities and factions are still to come. There is no public build yet.

---

## The Sealed Inheritance

The Saalmun built cities that look like they were poured in a single gesture: pale domes without a joint, arches taller than a hill, and a hair-thin seam of teal light running down their sides. Then they closed them, from the inside or the outside, nobody agrees.

Outside live the Lowkin, descendants of their servants. They build with wood, canvas, rope and rust, and with whatever they can pry off the ruins. Their lintels are broken Saalmun arches. Their shields are plates torn from the machines that still guard the Closes.

Every faction of the Broad is defined by one question that has no answer: what is behind the Seals, and should they be opened?

![A sealed Close in the Thistlewake valley, with a Lowkin hamlet and a Watcher on the hill](docs/media/close-thistlewake.jpg)

## A squad that remembers

There is no chosen hero. You lead a handful of survivors, and each of them keeps their own account of what happened: who carried them out of a fight, who left them at the ford, who sold their spill lens without asking. Those memories become bonds and grudges, and they change what people are willing to do for you, up to the day someone refuses an order, or leaves in the night.

Failure is part of the story. A lost fight means a knockout, a capture, a missing arm and a new prosthesis long before it means a game over, and there is always a way back: an escape, a rescue, a debt, a grudge.

![Life in a Lowkin hamlet built from salvaged Saalmun pieces](docs/media/lowkin-hamlet.jpg)

## From a squad to a company

Grow from a few survivors into a company that weighs on living factions. The world keeps moving whether you are there or not: caravans travel, cities starve, wars start, leaders die and their factions fall apart.

| | |
|---|---|
| **The Latch** | Keep the Closes shut. |
| **Prisers** | Open them at any cost. |
| **Gleaners** | Take whatever leaks out. |
| **The Furrow** | Farm, endure, and hope everyone else leaves them alone. |

![The four factions: the Latch, Prisers, Gleaners and the Furrow](docs/media/factions.jpg)

## Tenders

The Closes are still guarded. Tenders are made of the same pale ceramic as the cities they watch: Watchers that see the whole valley, Wardens that block the passes, Shepherds that guide and repair the others. They move slowly and never hesitate. Their single teal sensor always tells you what they think, if you learn to read it.

![A Watcher sweeps a valley at dawn while a scout hides behind a rock](docs/media/watcher.jpg)

## The Broad

An immense world, generated from a seed and shaped by hand where it matters, built to grow over time without breaking your saves. Grasslands and fords in Thistlewake, terraced canyons in the Ochre Steps, the blinding salt flats of Saltmeadow, the lantern town of Lanternfell. Each biome has its own light from dawn to night, and the weather changes how you play: dust hides an ambush, a mirage doubles a caravan, fog leaves you only the lanterns.

![Ochre Steps, Saltmeadow and Lanternfell](docs/media/biomes.jpg)

## Play together

Kinhold is built for one to four players from the first line of code: everyone shares the same world and the same clock. Time speeds up only when everyone agrees, everyone gets a few tactical pauses, and each player commands their own people while the camp and its stores belong to the whole company.

## Status

| Step | State |
|---|---|
| Vision, systems, lore and art direction | Designed |
| Repository foundation (tooling, CI, agent rules) | Done |
| Interface design system | Tokens and themes kept; the component gallery is retired ([retired work](docs/retired.md)) |
| Simulation prototype: 1,000 agents | Done: go, 1.1 ms per tick at p95 ([report](docs/performance/simulation.md)); retired ([retired work](docs/retired.md)) |
| Rendering prototype: streamed terrain, 300 characters | Done: go, 9 ms per frame at p95 on an integrated GPU ([report](docs/performance/rendering.md)) |
| The Ford, the first playable slice | Retired for Thistlewake ([retired work](docs/retired.md)) |
| Thistlewake, the first living region | In development ([roadmap](logics/roadmap/road_001_kinhold_roadmap.md)) |

## Develop

### Run locally

Use Node 22.12 or later in the Node 22 series and npm.

```sh
nvm use
npm ci
npm run dev
```

Open the URL Vite prints to see the empty scene and the current version. The shell selects English or French from browser preferences, with English as the fallback.

### Interface tokens

Update `docs/design/kinfall-ui/tokens.json` and run `node tools/generate-ui-tokens.mjs` to regenerate the CSS custom properties.

### Validate changes

Install Chromium for Playwright and put Logics Manager and Gitleaks on your path. On Linux x64, the installer below supplies the pinned Gitleaks binary in `.cache/bin/`, where validation looks first. On Linux, add `--with-deps` to the Playwright install command if browser system libraries are missing.

```sh
npm exec -- playwright install chromium
pipx install logics-manager==2.24.7
bash tools/install-gitleaks.sh
npm run ci
```

A versioned `pre-push` hook (`.githooks/pre-push`, installed by `npm ci` through the `prepare` script) runs `npm run ci -- --no-browser` before every push and refuses the push when it fails twice in a row (it loosens the per-test time budgets tenfold, CI keeps them strict); `SKIP_PREPUSH=1 git push` overrides it with a warning.

`npm run ci` checks versions, formatting and lint, strict types, simulation coverage, repository rules, dependencies, Logics docs, and secrets. It builds the app, runs the Chromium smoke test and refreshes [the code map](docs/map.md). Keep the refreshed map with your changes and run validation before pushing. GitHub Actions runs the same checks with `npm run ci -- --no-browser` and gives each browser test group its own runner; the required `validation` check passes only when all of them pass.

Use `npm test -- path/to/file.test.ts` to run a single suite, `npm run build` for the production bundle, and `npm run test:browser` to rebuild and rerun the browser smoke test. See [browser testing](docs/testing.md) for the region clock and repeat runs.

### Deploy the web client

Publish the full `dist/` directory from one `npm run build` together at the site root over HTTPS. The release tag uses `vX.Y.Z`, and `/version.json` reports the package version as `version`, the full source revision as `commit`, and a unique `kinfall-<UUID>` as `build`. The build reads the revision from `RENDER_GIT_COMMIT`, then `GITHUB_SHA`, then the local Git checkout. Builds without revision metadata report `unknown`. The home screen displays the version and the first seven characters of the commit.

Serve `/version.json` with `Cache-Control: no-store`. Configure `/service-worker.js` and `/index.html` (including the root HTML response) to revalidate, and allow immutable caching for hashed files under `/assets/`. After publishing, check that the revision in `/version.json` matches the release and that the home footer shows its short form.

A client with a service worker checks for new workers when its tab becomes visible and every 30 minutes. The worker caches the code and small files of its build before offering an update; models, the sky map and textures under `/assets/` load when a scene first needs them and are then kept with that build. The home screen and paused game show the update button once the worker is waiting. The button reloads the requesting tab when the worker is active. Other tabs can keep using their old assets. Saved games stay in browser storage for the same origin. Players can use the existing Save button before updating from the pause controls to preserve their latest progress.

### Contribute

Read [AGENTS.md](AGENTS.md) for layer boundaries and the [technical foundations ADR](logics/architecture/adr_001_technical_foundations.md) for the architecture. Add player-facing text to both catalogs. Keep private identifiers out of repository files and commit messages. You may add private search terms to the gitignored `.privacy-terms` file, one per line. Record asset sources and licenses in [THIRD_PARTY.md](THIRD_PARTY.md).

## Documentation

Everything about the project is written down: start with the [documentation index](docs/README.md). It lists the product brief, the technical foundations, the art direction, the work in progress, and the documents still to come.

## How it is made

Kinhold is built in TypeScript with Babylon.js and coded by AI agents under the rules in the [technical foundations](logics/architecture/adr_001_technical_foundations.md). The concept art on this page was generated with an image model from the project's own art direction and selected by hand; it shows the intended look, not in-game footage.

## License

The source code is available under the [MIT license](LICENSE).
