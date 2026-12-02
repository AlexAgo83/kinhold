## item_013_build_a_headless_balancing_tool - Build a headless balancing tool
> From version: 0.1.0
> Schema version: 1.0
> Status: Done
> Understanding: 90%
> Confidence: 85%
> Progress: 100%
> Complexity: Medium
> Theme: The Ford
> Reminder: Update status/understanding/confidence/progress and linked request/task references when you edit this doc.
> Indicators reviewed: 2026-12-02 19:59:14
> Owner: Codex

# AI Context
- Summary: A command that runs many seeded headless sessions over a scenario grid and reports results against the design targets, so values are tuned without waiting for playtesters.
- Keywords: balancing, headless, seeds, scenarios, report, combat, failure, director
- Use when: Tuning combat, failure, director or economy values, or checking a design target in simulation.
- Skip when: Working on rendering, interface or localisation.

# Problem
- Combat, failure and director values are starting points to tune. Playtests are slow and few; the deterministic simulation can replay hundreds of sessions in minutes, but nothing runs them as a batch or compares them with the first-version targets of the design documents.

# Scope
- In:
  - `npm run balance -- [scenario|all] [--seeds N]`: runs seeded headless sessions of the existing simulation (no rendering, no DOM) over a scenario grid, in parallel worker threads.
  - First scenarios: the six weapon matchups of docs/design/items-and-medicine.md; a positioned squad against a frontal charge; mortality with and without first aid; time to the first raid and relief after each peak in the Ford scenario.
  - Each scenario declares its metric and its target from the design documents; the report (Markdown plus JSON in perf/) shows value, target, pass or miss, and the seeds of the worst cases so they can be replayed.
  - A scenario is data plus one small metric function; adding one needs no change to the runner.
- Out:
  - Running in CI or in `npm run ci` (it runs on mission workers or by hand); automatic tuning; economy scenarios before the economy exists.

# Acceptance criteria
- AC1: `npm run balance -- all --seeds 200` finishes in under 10 minutes on a 4-core machine and writes the report with every first scenario, its target and pass or miss.
- AC2: Replaying a reported worst-case seed reproduces the same outcome exactly.
- AC3: A new scenario can be added as one data file and one metric function, shown by a test that adds a scenario fixture.

# AC Traceability
- request-AC1 -> AC1. Proof: the balance report of the slice scenarios.
- request-AC5 -> AC1. Proof: the runner stays out of npm run ci and its time budget.

# Decision framing
- Product framing: Product brief, section Balancing tool (operator decision, 2026-12-02).
- Architecture framing: Not needed; it reuses the deterministic simulation and the existing test tooling.

# Links
- Product brief(s): `prod_001_kinfall`
- Architecture decision(s): `adr_001_technical_foundations`
- Request: `req_002_build_the_ford_playable_slice`
- Primary task(s): `task_003_orchestrate_the_ford_playable_slice`

# Priority
- Priority: Medium
- Rationale: Needed before the second playtest round; starts after the slice code.

# Notes
- Operator decision, 2026-12-02: built right after the slice code, before the second playtest round.

# Validation
- The 200-seed run completed in 3.8 seconds with four CPUs available and reported all 11 scenarios.
- All 33 reported worst-case samples matched fresh worker results exactly. The standalone fixture verifies discovery and replay without changing the runner.
- In the paired Ford test raid, the company won 83.5% with orders and 68.5% without orders (167 versus 137 wins in 200 seeds). The first 40 seeds gave 82.5% and 62.5%, respectively.
- The weapon grid recorded measured misses for pierce and ranged and unavailable results for strip and sweep, which have no weapons in the current simulation. Field-aid mortality uses the Ford failure ladder; infection and doctor mechanics are outside the slice.

# Open follow-ups
- Have human playtesters apply the stance, focus, and group-order hints in the private build and check whether the advantage in the Ford test fight carries over to the first Ferry Survivors raid.
- Verify required GitHub Actions checks on the published change before merge.

# Executions
| When | Runner | Run id | Title | State | PR | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| 2026-12-02T18:59:14.815591+00:00 | jarvis | f9533a7e9c | Kinhold M1 : outil d'équilibrage | merged | https://github.com/AlexAgo83/kinhold/pull/46 | Merge SHA: 5c3bcba9b444d1c9fb7314d963c055e2d85cdc55 |
