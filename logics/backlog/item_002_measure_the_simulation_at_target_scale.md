## item_002_measure_the_simulation_at_target_scale - Measure the simulation at target scale
> From version: 1.0.0
> Schema version: 1.0
> Status: Done
> Understanding: 90%
> Confidence: 85%
> Progress: 100%
> Complexity: High
> Theme: Spike A
> Reminder: Update status/understanding/confidence/progress and linked request/task references when you edit this doc.
> Owner: Codex
> Indicators reviewed: 2026-12-02 09:21:07

# AI Context
- Summary: Measure a deterministic 1,000-agent simulation, route latency, and bubble snapshot size.
- Keywords: measure, simulation, target, scale
- Use when: Reviewing the simulation scale result or reproducing the baseline.
- Skip when: Reviewing rendering or networking implementation.

# Problem
- The product depends on hundreds of fully simulated agents near the players and a living world far from them; nobody knows the cost per tick in TypeScript.
- Long-distance pathfinding is the genre's most criticized flaw and must be proven early.

# Scope
- In:
  - A headless world in src/sim generated from a seed: regions on a grid with a region graph, terrain cost per cell, 5 factions with food needs and simple decisions (raid, trade, settle) taken every few in-game hours.
  - About 1,000 agents: full simulation inside bubbles around 1 to 4 player positions, abstract statistical resolution elsewhere, with promotion and demotion when bubbles move.
  - Hierarchical pathfinding: route on the region graph, then local A* inside regions; routes across the whole map.
  - npm run bench:sim printing per-tick cost median and p95, stuck-agent count, longest route time, and the serialized size of one bubble snapshot per tick; results appended to perf/sim.jsonl with commit and label.
  - Short seeded scenario tests in CI (no agent stuck after N ticks, factions still fed, same seed same hash); the long run stays in the bench.
  - docs/performance/simulation.md section with the measurements, the machine description in generic terms, and a recommendation between plain ws and Colyseus based on snapshot sizes.
- Out:
  - Rendering, networking code, memory and bond systems, combat.

# Acceptance criteria
- AC1: bench:sim runs 1,000 agents for 10,000 ticks and reports the listed numbers.
- AC2: No agent stays stuck more than 60 in-game seconds in the bench run.
- AC3: CI scenario tests stay within the per-test budget.
- AC4: docs/performance/simulation.md states go, adjust or no-go for the 1,000-agent target with the measured numbers.

# AC Traceability
- request-AC2 -> This backlog slice. Proof: AC1: bench:sim runs 1,000 agents for 10,000 ticks and reports the listed numbers.
- request-AC4 -> This backlog slice. Proof: AC2: No agent stays stuck more than 60 in-game seconds in the bench run.

# Decision framing
- Product framing: Not needed
- Architecture framing: Not needed

# Links
- Product brief(s): `prod_002_prove_the_technical_feasibility_of_kinfall`
- Architecture decision(s): (none yet)
- Measurement report: [Simulation performance](../../docs/performance/simulation.md)
- Request: `req_000_prove_the_technical_feasibility_of_kinfall`
- Primary task(s): `task_001_orchestrate_the_kinfall_feasibility_spikes`

# Priority
- Priority: High
- Rationale: Set by scaffold input or defaulted for grooming.

# Executions
| When | Runner | Run id | Title | State | PR | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| 2026-12-02T08:07:58.899785+00:00 | jarvis | 9a6ac7de42 | Kinfall : prototype A, mesurer la simulation | merged | https://github.com/AlexAgo83/kinhold/pull/7 | Merge SHA: 9a74158989736ea45d269147b22b57e12b546608 |

# Notes
- Task `task_001_orchestrate_the_kinfall_feasibility_spikes` was finished via `logics-manager flow finish task` on 2026-12-02.
