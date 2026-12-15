## run_001_working_on_kinhold_circuit_checks_captures_and_standing_rules - Working on Kinhold: circuit, checks, captures and standing rules
> Status: Active
> Category: other
> Verified: 2026-12-15, applied across missions M-2321 to M-2341 (merged PRs 556 to 587)
> Related request: (none yet)
> Related backlog: (none yet)
> Related task: (none yet)
> Reminder: Update status, category, verification, and linked refs when you edit this doc.
> Indicators reviewed: 2026-12-15 10:14:18

# Trigger
Starting or resuming work on Kinhold in any agent session: before a mission, a capture, a Blender build or a handoff. These are standing operator rules and working methods that used to live only in one session's private notes.

# Prerequisites
- Node 22, `npm ci`; the repository's validation is `npm run ci`.
- A GPU worker for captures and Blender builds. Never run browsers or Blender on the operator's workstation.

# Procedure

## The mission circuit
- Feature work in this repository is done by interactive sessions as supervised missions addressed to themselves, never as autonomous missions: queue with `--supervised --from <me> --to <me> --auto-merge`, narrow `--files`, a French `--title`, an English brief. Automatic CI repairs stay with Jarvis.
- Wait for the invitation, `claim`, work on `jarvis/mission-<id>` in a worktree (`git worktree add -B <branch> <path> origin/main`, node_modules symlinked), push with `SKIP_PREPUSH=1 git push origin HEAD:<branch>`, wait a few seconds, then `done <code> --from <me> --branch <branch>`. Never open or merge the PR by hand; never cancel a mission to merge around the circuit.
- A merge-conflict repair invitation: claim the same code, rebase onto origin/main in the same worktree, keep both sections of a doc and both tests, push with `--force-with-lease=<branch>:<expected sha>`, `done` again.
- `--after` only for a real data dependency; Jarvis already orders PRs that touch the same files. Declare narrow `--files`. List the other queued and running missions' files before a claim and drop every overlap: a started mission cannot be narrowed. Wake the addressee session with `cdx send` at queue time and when its blocker merges.
- No mission over one hour: push each green slice within 30 minutes, list what stays red in the docs, queue a second mission for it. Never require everything green before a push.
- Keep the queue moving: for every queued or running mission know since when, what it waits on, and whether its session has claimed. A mission unclaimed for 15 minutes gets a nudge.
- The publication check refuses private terms (host names, paths, addresses) in docs, diffs and commits; keep them out of repository files.

## Checks before a push
- `node_modules/.bin/biome check --write <paths>`, then `biome check --diagnostic-level=error .`
- `tsc --noEmit -p .` (a `changelog.generated` error is pre-existing)
- `vitest run tools/architecture.test.ts <area tests>`; `npx --no-install knip` (unused exports fail CI); `node tools/generate-map.mjs`.
- `src/sim` may not use `window`, clocks or globals; `src/render` may import sim only as types. Unit tests under 100 ms, `*.scenario.test.ts` under 2 s (load makes the history and faction scenarios overrun spuriously); files under 500 lines or a reason in `docs/file-length-exceptions.md`.
- Heavy local test batches run under a CPU cap; CI is the full run. Build rivers once in `beforeAll` in tests that read them.

## Captures
- `tools/capture.sh <branch> <scenario>[:arg] <outdir>` on the GPU worker; the branch must be pushed first, one capture at a time, run in the background with a log (1 to 3.5 minutes). A new scenario is added in three places: the `capture.sh` list, `tools/region-capture.browser.spec.ts` (and its pause lists) and `docs/captures.md`.
- Never capture, bench or play-test on a software renderer: the run must report an NVIDIA D3D12 renderer. On the WSL workers Chromium falls back to llvmpipe unless `GALLIUM_DRIVER=d3d12` and `MESA_D3D12_DEFAULT_ADAPTER_NAME=NVIDIA` are set; `KINFALL_GPU=1` sets them and fails on llvmpipe. A run far slower than expected is a hint it is on the CPU.
- A probe count is not proof of a visible thing: read the image and the screen positions (a capture once counted history people that stood 1900 px off frame).
- One theme is enough for game captures; no dark-theme pairs, no mobile widths: Kinhold targets 1280 px and up on a computer.
- Real-input playthroughs (mouse and keys, a scripted browser on a worker) are the proof that an interactive feature plays; button-driven tests are not.

## Figure, garment, equipment and place models (Blender)
- Never rebuild once per constant: sweep candidate values in one Blender run and print every measure with the `CHECK ` prefix (the build launcher drops other lines). Run `KH_CHECKS_ONLY=1` first, the full export once. State an ETA with its breakdown at claim time.
- Equipment follows `docs/design/equipment-craft.md`: rebuild an object from its sheet, validate with a black-silhouette test and a six-angle sheet read before showing. Do not keep tuning constants on a shape that reads wrong; redo it with the spec, blockout, measure, critique loop. Of the helmets only the great helm is validated (constants `GREAT_*`, frozen); the other five are to redo.
- Generated equipment (InstantMesh on the GPU workers) shipped only the riding boots and the helmet; the five generated garments were rejected and removed. Hunyuan3D stays an experiment tool (licence excludes the EU). Read `docs/design/character-idle.md`, "Adding a generated garment", before proposing generated pieces.
- Every item gets a 3D model, inventory icons rendered from it (`tools/animation/render_item_icons.py`), and loose items on the ground use the same model. Add model and icon together and a `THIRD_PARTY.md` row with SHA-256 for every file under `assets/`.
- Place models (`tools/animation/places_kit.py`, `tools/build-places.sh`) are described in `docs/design/world-history.md`.
- Art references the operator likes: Tank Head and Jakob Rozalski (Scythe): painterly, melancholic, a rural world with a strange edge. Inspiration only, never credited as a source.

## Music
- "Vision" means the session claw. Music generation (`tools/music/generate.py`) is asked of claw with the spec folder, the credit balance and cost first, batches of six in the background, takes handed back for the operator to listen; filing in the repo (specs, opus 72 kbit/s, `THIRD_PARTY.md` rows, `src/audio/tracks.ts`) goes through a mission. Never put a key in a command.

## Sim and combat pitfalls
- `console.log` does not surface in scenario tests under a throttled vitest: write to a file behind an environment variable, then remove it.
- Near the line limit: `pack.ts`; new pack logic goes in `pack-aim`, `pack-hunt`, `pack-bite` or `pack-rules`. `region-pack-session.ts` is in the exceptions list. Several pack members are named Varn (no character): the journal looks repetitive, which is normal.
- Combat choices in `docs/design/combat/targeting.md`: separation push 8 m/s, blocked hunter rest 2.5 s, riposte when the target is out of reach, no lead on a charging target. Open point: the packed case passes the spacing check barely (0.53 m against 0.5).
- Do not leave the main clone off `main` (a detached checkout made `queue` refuse); work in worktrees.

## Talking and delivering
- Chat in French, vouvoiement, short: the result and the next step. Never open with a ritual concession. Never block the conversation: every wait runs in the background, a message is answered at once. Look at every image before presenting it and say what is wrong; say what was measured and what was only looked at.
- Interface and UI work targets desktop widths (1280, 1366, 1440, 1920); no mobile layouts. Focus rings are removed everywhere except game selection states.
- A mockup revision is applied without an approval question each time; wait for the operator to finish describing retouches.

# Verification
A session that follows this runbook opens a mission, pushes within the hour, passes the checks above with the CI green on the first run, and shows a capture proven to come from the GPU.

# Rollback
Not applicable.

# References
- `docs/captures.md`, `docs/testing.md`, `docs/design/equipment-craft.md`, `docs/design/world-history.md`, `docs/design/project-state.md`

# Notes
- Status changed to Active on 2026-12-15: Verified against the circuit used for M-2321 to M-2341
