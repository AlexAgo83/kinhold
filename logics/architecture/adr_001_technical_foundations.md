## adr_001_technical_foundations - Technical foundations
> Date: 2026-12-01
> Status: Proposed
> Related request: req_000_prove_the_technical_feasibility_of_kinfall
> Related backlog: item_001_lay_the_repository_foundation
> Related task: task_001_orchestrate_the_kinfall_feasibility_spikes
> Drivers: code written by AI agents end to end; token economy; deterministic simulation at large scale; co-op multiplayer from day one; repository meant to become public
> Reminder: Update status, linked refs, decision rationale, consequences, and follow-up work when you edit this doc.
> Indicators reviewed: 2026-12-02 02:14:28

# Overview
- The stack, repository layout, agent rules, validation, deployment and server plan Kinfall starts with, before any code (see `prod_001_kinfall`).

# Context
- Kinfall will be coded almost entirely by AI agents (Claude Code, Codex). Every rule below aims at fewer tokens read per task, fewer wasted turns and cheap, trustworthy validation.
- The stack and practices build on lessons from two earlier Babylon.js browser games.
  - One prototype started as one 9,500-line page; its simulation still calls `Math.random` and its tests patch it globally.
  - Composition roots grew to 1,300 to 2,800 lines in several projects and needed ceiling tests afterwards.
  - Typing was loosened (`strict: false`, rules turned off) to get a port through.
  - A hand-written CDN pin for Babylon broke every 3D test on a dependency bump.
  - Browser tests are slow or impossible on GPU-less CI.
  - Internal identifiers and personal paths were committed in reference files of other projects.
- The repository is private today and will become public: nothing private may enter files, commits or history.

# Decision

## Stack
- Node 22 (`.nvmrc`, `engines`), ESM (`"type": "module"`), npm with a lockfile.
- TypeScript 7, `strict`, `noUncheckedIndexedAccess`, `verbatimModuleSyntax`, `moduleResolution: bundler`, `noEmit`. No loosened config, no `@ts-expect-error` without a one-line reason.
- Vite 8, Vitest 4 (coverage on `src/sim/**` only), Biome 2 with a schema matching the installed version, Playwright for the few browser checks.
- Babylon.js 9 as ESM packages (`@babylonjs/core`, `@babylonjs/loaders`) through the bundler. No CDN script.
- GitHub Actions pinned by SHA. Logics through `logics-manager`.
- Server: Node with plain `ws` by default, since the simulation loop is custom; Colyseus stays an option if room management and reconnection cost too much to write. The choice is settled by spike A.

## Repository layout
- `src/sim/`: the deterministic simulation. No DOM, no Babylon, no network, no clock, no `Math.random`. Runs identically in a browser worker (solo) and in the Node server (co-op).
- `src/net/`: protocol, snapshots and deltas, shared by client and server.
- `src/render/`: Babylon scene, may import `sim` types, never the reverse.
- `src/ui/`: interface. `src/app/`: composition. `src/main.ts`: bootstrap only.
- `server/`: the Node game server, a thin shell around `src/sim` and `src/net`.
- `content/`: game data as typed tables, one file per domain (factions, items, creatures, regions), validated by schema tests. Balance changes are data edits.
- `assets/`: models, textures and audio, described by a typed manifest; large binaries are never read by agents.
- `tools/`: headless asset scripts (Blender, gltfpack, KTX2) with their versions and flags recorded in `docs/assets.md`.
- Tests sit next to the code they test.

## Rules enforced by tests, not by wording
- Architecture tests check import directions between layers, that `src/sim` uses no forbidden globals (`Math.random`, `Date`, `performance`, DOM), that `main.ts` only bootstraps, and that no file exceeds 500 lines without a written reason.
- A privacy test fails on host names, accounts, private repository names, personal paths or tenant identifiers in tracked files.
- A version check keeps `package.json`, the lockfile, the changelog and the in-game version label in agreement.

## Public-readiness, security and licensing
- Secret scanning with gitleaks runs in `npm run ci` and before every push. Green CI and the secret scan are the merge gates.
- No self-hosted runner ever runs this repository's workflows once it is public: a pull request from a fork would execute its code on that machine. Standard GitHub-hosted runners are used.
- Code is MIT. Every third-party asset is listed in `THIRD_PARTY.md` with its source URL and license (CC0, MIT and the like), and a test fails on an asset file missing from that list. A license is read in full before its asset is committed.
- `SECURITY.md` and branch protection on `main` (required CI) are added when the repository goes public.

## Agent tooling
- A versioned `.claude/settings.json`: a Stop hook that runs the typecheck and sends the agent back until it passes, and Read deny rules on `assets/`, `dist/` and other generated folders. `AGENTS.md` states the same limits for Codex.
- knip reports unused files, exports and dependencies in `npm run ci`: dead code is context read for nothing.
- Dependency updates are grouped and weekly (Dependabot or Renovate), always behind CI. A lone Babylon bump once broke every 3D test of an earlier project.

## Game-specific tooling
- Schema validation (valibot) only at trust boundaries: network messages, save files and content tables. Inside the code, TypeScript types are enough.
- Babylon Inspector and Spector.js are loaded in development builds only.
- Binary assets stay out of Git history: proposed storage is an object store without egress fees (Cloudflare R2) behind a versioned manifest committed in the repository. To be confirmed before the first 3D model is added.

## Determinism
- Scope: the server is authoritative, so bit-exact determinism across machines (lockstep) is not a goal and its cost is not paid. Determinism serves tests and replays on one machine and one runtime.
- Fixed simulation timestep, decoupled from rendering.
- One seeded random generator passed into the simulation; every system draws from it.
- The world state is serializable at any tick. Save files carry a format version, and fixtures prove that old saves still load.
- Seeded scenario tests assert semantic constraints (no agent stuck, factions still fed), not exact values a seed happened to produce. A snapshot is never updated to silence a failure nobody can explain.

## Agent instructions and token economy
- One `AGENTS.md` under 200 lines, with `CLAUDE.md` containing only `@AGENTS.md`. It holds what the code cannot say: the exact validation commands, the layer rules, where things live, and how to run one test.
- Per-directory instruction files only where a layer has rules of its own (`src/sim/`, `server/`), loaded only when an agent works there.
- A generated code map (`docs/map.md`, one line per module) is linked from `AGENTS.md`, not imported, and regenerated by the validation command.
- Small single-purpose files with unique, greppable names; no generic `utils.ts`.
- Generated output, builds and assets stay out of agent context: gitignored or denied.
- Validation output is terse: one line per passing step, details only on failure.
- Tasks are small and spec-first: each names its files, its symptom or goal and its done signal. Agent briefs list what to read and allow one correction pass.
- Screenshots are rare, small and taken at the end of a task.
- Instruction files change rarely so that cached prompt prefixes stay valid; changing state lives in Logics docs.
- Token use is measured on real tasks before adding more instructions: published studies disagree on their benefit.

## Asset production
- Every generated or downloaded asset goes through a script in `tools/` and an entry in the asset manifest: source (tool, model, or URL), date, prompt or parameters, license or terms in force that day, and the human edits made. `THIRD_PARTY.md` and store disclosures are produced from that manifest.
- Music: instrumental tracks generated with the Suno API on a paid plan that grants commercial use. Several variants per ambiance (calm, tension, combat, per biome and per Close), one chosen at runtime and only that one downloaded; layers cross-fade with the game state. Shipped as compressed audio (AAC or Opus), never as source WAV.
- Images: concept art, UI illustrations, skyboxes and texture sources generated with the OpenAI image API, then selected and edited by hand; textures are reworked into the shared atlases and texel density.
- 3D: models are built by coding agents as headless Blender scripts (procedural geometry, then hand-tuned parameters), so a model is reproducible from its script. Free CC0 sources (for example Poly Haven, ambientCG, Quaternius, Kenney) serve as references to learn from and as bases to rework. Image-to-3D output stays limited to props and ruins, as stated in the product brief.
- Generation scripts read API keys from environment variables only, support a dry run that prints the request and its estimated cost, and record the spend of each run. No key, account name or generation log with private data is committed.
- Exception: `docs/media/` holds a handful of compressed web images for the README and documentation (JPEG or PNG, each under 400 KB), listed in the documentation index. Game assets never go there.
- Generated binaries are stored outside Git history (object storage behind the versioned manifest, see Game-specific tooling); a repository holding audio and textures in Git grows by hundreds of megabytes.

## Localization
- English is the default and source language; French ships alongside it from the first playable build. Other languages can be added without code changes.
- No player-visible string is written in code: UI text, content tables and lore reference keys. A test fails on a literal string rendered by `src/ui` or `src/render`.
- Catalogs are plain typed modules: `en` is the source of truth and every other locale is typed against its keys, so a missing or stale key fails the typecheck. Messages built from simulation events (logs, chronicle, interactions) need gender, plural and elision rules, so they use Fluent (`.ftl` files per locale, translators own the selectors); plain typed catalogs remain for fixed interface labels. The move to Fluent is its own task.
- Plurals, numbers and dates go through the platform `Intl` APIs, never string concatenation. Messages take named parameters so word order can change per language.
- Layouts allow about 30% longer text than English (French runs longer), and fonts cover accented Latin characters.
- The simulation never handles text: it emits event codes with parameters, and the client turns them into sentences. Saves and network messages carry keys, never translated text.
- A glossary in `docs/lore/` fixes how each world term is handled per language: invented names (Saalmun, Closes, Tenders) stay as they are, common words are translated.
- The language follows the browser on first launch and can be changed in the settings.

## Documentation
- Each kind of knowledge has one home, so an agent knows where to look and reads one file:
  - `README.md`: what the game is, how to play it, how to run it. For players and contributors.
  - `AGENTS.md`: rules and commands for agents (see above). No product or lore content.
  - `logics/product/`: product briefs (vision, pillars, lore direction). `logics/architecture/`: decisions like this one.
  - `logics/request/`, `logics/backlog/`, `logics/tasks/`: the work, through `logics-manager flow` only.
  - `logics/runbook/`: one runbook per operation (release, deploy the front end, run and expose the game server, restore a world save, refresh assets, run the bench). A runbook is written with the first change that needs the operation, is versioned with it, and stays Draft until it has been run once.
  - `docs/`: reference that code readers need: `map.md` (generated), `assets.md`, `performance.md`, `protocol.md`, `save-format.md`, `content.md` (how to edit the data tables), and `lore/` for world vocabulary.
  - `changelogs/CHANGELOGS_X_Y_Z.md`: one curated file per release.
- Docs are updated in the same change as the code they describe, not in a later task.
- Runbooks and docs follow the privacy rule: no host names, addresses, accounts or credentials; they name environment variables instead.

## Validation
- One command, `npm run ci`, identical locally and in CI: version check, Biome, typecheck, unit and simulation tests, architecture and privacy tests, Logics validation.
- Simulation and balance scenarios run headless in Node and in seconds.
- Browser checks are few: a console-error gate and a small number of captures, run where a GPU or SwiftShader is available.
- Performance: a bench mode in the URL reports median and p95 frame times; results are appended to `perf/history.jsonl` with commit and label. Mesh and agent counts are trusted over raw frame rates, and a bench refuses an empty or paused world.
- Quality presets (low, default, high) with automatic selection and dynamic resolution.

## CI speed budget
- Written budgets: the local validation command stays under 60 s and the full CI run under 5 minutes. Every job records its duration; a run taking more than twice its usual time is an incident to fix at once, not a wait.
- A per-test budget enforced by a Vitest reporter: a unit test over about 100 ms or a simulation scenario over about 2 s fails, so slow tests cannot enter silently.
- The test pyramid follows the architecture: most tests target the pure simulation in Node and run in milliseconds. Browser tests are few and their number is capped. Performance benches never gate a merge; they run on demand and before a release.
- No sleeps and no real clock in tests: fake time, fixed tick counts and short scenarios in CI. Long simulation runs (thousands of ticks) run on demand.
- Parallel jobs (quality, tests, browser, build); tests are sharded as soon as a job exceeds its budget; a run made obsolete by a newer commit is cancelled.
- Caches for npm, Playwright browsers and incremental TypeScript builds.
- Locally, agents run only the tests affected by their change (`vitest --changed`); CI always runs everything.
- The budgets are starting values, recalibrated on the first real pipeline.

## Modding
- Stage 0, now: every system reads content tables validated by JSON Schemas, and the base game is itself the "core" content set.
- Stage 1: data mods (JSON and assets only) loaded through the same validator, with merge and patch operations. A co-op lobby hashes the content set, the server runs it authoritatively and clients download it from the server; a hash mismatch blocks joining with a clear message.
- Stage 2: Steam Workshop, still data only, with size limits, an allowlist of asset types and only formats we parse ourselves.
- Stage 3, only if demand is proven: server-side code mods in a sandbox (a WebAssembly or QuickJS isolate with no file or network access and execution limits) hooking named simulation events. Never Node or Electron `require`, never renderer code, probably never in the browser build.

## Playtest and release telemetry
- Events only, no free text: session start and end (build, platform, coarse hardware class), company created, region entered, Seal attempt and result, ambitions, squad wipe, stealth detection with its cause, mod set hash, performance samples (median and p95 frame time each minute), desync detected, crash. Players are identified by a random install identifier only: no Steam identifier, no chat, no names.
- Consent first: playtesters opt in when they sign up; in release, a first-launch screen offers three equal buttons (analytics, crash reports only, neither), stored locally and changeable in the options. Nothing is sent before the choice.
- Retention: raw events 90 days then aggregates only; crashes 30 days; deletion by install identifier.
- Hosting in the EU: PostHog EU with IP capture off, Sentry EU with client-side and server-side scrubbing of paths and user names.
- A test checks that the privacy notice and the emitted event names match, and a network trace before consent must show no analytics request. An EU privacy professional reviews this before any public release.

## Platforms and distribution
- Two channels: the browser (prototypes, playtests, a free public demo) and Steam (the full game, paid).
- Desktop builds wrap the web build in Electron, whose Chromium follows Chrome's GPU support; Tauri is rejected because its system web view is unreliable for 3D on Linux and only offers WebGPU on Windows.
- WebGL2 is the guaranteed renderer on every target. WebGPU is an optional path, because its support on AMD GPUs under Linux (the Steam Deck) is not confirmed.
- One platform interface (saves, achievements, presence, cloud) with a web implementation (IndexedDB plus file export) and a Steam implementation (the Electron main process talking to Steamworks through messages). Game code never calls Steam directly. The Steamworks binding (steamworks.js or steamworks-ffi-node) is chosen when the Steam build starts.
- A versioned save format with migrations from day one. Browser storage is a cache, never the only copy of a save: durable saves live on the co-op server, in an exported file, or in Steam Cloud.
- One input-action layer for keyboard, mouse and gamepad (browser Gamepad API). The interface is designed for 1280x800 with text of 12 px or more, so the Steam Deck can be reached without a redesign.
- Premium model with no pay-to-win. Co-op is hosted by players: on Steam the Node game server runs inside the host's Electron process; no paid dedicated servers. Steam's network relay is a later decision.
- Every generated asset players see or hear is listed in the asset manifests, so the Steam AI disclosure (pre-generated content) can be filled from them.
- CI will produce web, Windows x64 and Linux x64 builds and upload to Steam with SteamPipe once the Steam build exists. macOS comes later.

## Deployment and server
- Front end: Render static site, deployed only from a published GitHub release `vX.Y.Z` on main, after green CI on that commit, with a curated changelog. Strict CSP and HSTS; a local server reproduces the production headers for tests.
- The web build publishes a version manifest and a service worker. See [Deploy the web client](../../README.md#deploy-the-web-client) for build identifiers, HTTP caching and player-controlled activation.
- Game server, prototype phase: a self-hosted machine behind Cloudflare Tunnel (no inbound port, home IP hidden, WebSockets supported). Never on a workstation. The server pings clients (Cloudflare closes idle connections after 900 s), clients reconnect automatically, and worlds are saved to files that are backed up.
- Game server, public phase: a managed host. Estimates on 2026-12-01 prices: Fly.io 2 GB with a volume about $15 a month, Render 1 CPU and 2 GB with a disk about $27 to $30 a month, Colyseus Cloud from $15 a month. A deploy drops live connections on Render, so deploys need a save-and-reconnect path.
- No server address, host name or credential is ever committed: deployment values come from environment variables.

# Consequences
- Multiplayer costs nothing extra later because solo already talks to a local simulation server.
- Agents read less: layer rules and file limits keep each task inside a few small files, and data tables replace code for content.
- Tests guard the rules, so an agent that breaks a boundary is told by the validation command, not by a reviewer.
- Some upfront work before any gameplay: architecture, privacy and version tests, the code map generator and the bench.
- Every price and capacity figure here is an estimate until spikes A and B and a load test measure them.

# Follow-up work
- Spike A (simulation) settles `ws` versus Colyseus and the tick budget.
- Spike B (rendering) settles character levels of detail and crowd animation.
- A load test settles the server instance size.
- Read the full license texts of the candidate asset packs before committing any asset.

# References
- Related product: `prod_001_kinfall`
- Related request: (none yet)
- Related backlog: (none yet)
- Related task: (none yet)
