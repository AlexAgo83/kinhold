## item_005_simulate_the_ford_valley_and_its_people - Simulate The Ford valley and its people
> From version: 0.1.0
> Schema version: 1.0
> Status: Done
> Understanding: 90%
> Confidence: 85%
> Progress: 100%
> Complexity: High
> Theme: The Ford
> Reminder: Update status/understanding/confidence/progress and linked request/task references when you edit this doc.
> Owner: Codex
> Indicators reviewed: 2026-12-02 09:08:00

# AI Context
- Summary: Seeded valley terrain, local travel, and daily food routines for the Ford population.
- Keywords: simulate, ford, valley, people
- Use when: Changing the Ford content table or local simulation.
- Skip when: Working on combat, the event director, or other biomes.

# Problem
- The slice needs a small living world: a valley, two factions with needs, wolves, and a day cycle, built on the deterministic simulation core.

# Scope
- In:
  - A 500 m by 500 m seeded valley with a river and ford, a village, a toll post, a raider camp and a ruin, as content tables.
  - About 25 people: villagers who need food, Dust Teeth raiders who want loot, and a wolf pack; needs, daily routines and simple decisions.
  - A day of about eight real minutes; travel and pathfinding inside the valley, reusing the simulation prototype where it is kept.
  - Seeded scenario tests: villagers eat, raiders raid when hungry and stock is visible, no agent stuck.
- Out:
  - Far simulation, other biomes, economy depth.

# Acceptance criteria
- AC1: A seeded 3-day run produces at least one raid decision and no stuck agent, within the per-test budget.

# AC Traceability
- request-AC1 -> This backlog slice. Proof: `src/app/ford.scenario.test.ts` advances three seeded days and checks meals, raid decisions, returned loot, and movement on every travel tick.

# Decision framing
- Product framing: Not needed
- Architecture framing: Not needed

# Links
- Product brief(s): `prod_003_build_the_ford_playable_slice`
- Architecture decision(s): (none yet)
- Request: `req_002_build_the_ford_playable_slice`
- Primary task(s): `task_003_orchestrate_the_ford_playable_slice`

# Priority
- Priority: High
- Rationale: Set by scaffold input or defaulted for grooming.

# Executions
| When | Runner | Run id | Title | State | PR | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| 2026-12-02T08:08:00.132397+00:00 | jarvis | e83bf93f5e | Kinhold M1 : simuler la vallée du Gué et ses habitants | merged | https://github.com/AlexAgo83/kinhold/pull/10 | Merge SHA: 6442461b88e355e52b7e5f5faa6ccd0a45b5b7ea |
