## item_006_implement_combat_version_one - Implement combat version one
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
- Summary: (unfilled: replace before this doc is used)
- Keywords: implement, combat, version
- Use when: (unfilled: replace before this doc is used)
- Skip when: (unfilled: replace before this doc is used)

# Problem
- Fights must be readable and decided by preparation and a few interventions, as described in the Combat section of the product brief.

# Scope
- In:
  - Agent combat state machine (idle, approach, wind-up, strike, recover, stagger, down) resolved on strikes only, integer maths and a seeded per-fight stream.
  - Cut, blunt and pierce with no conversion; per-limb values with bruised, broken and destroyed thresholds; armour reducing one value.
  - Resolve with shaken, breaking, rout and yield; stances per group; focus target with predicted outcome; hatchet, cudgel, spear and sling classes with their signature actions.
  - Readability: stance poses, wind-up arcs, struck limb and damage type shown, short hit-stop on breaks and knockouts, automatic slow-down with a pause prompt on key events, a story-style combat log.
  - Seeded tests: a well-positioned squad beats a frontal charge by at least 30 points of win rate in the same encounter.
- Out:
  - Spill weapons, Tenders, formations beyond line and loose.

# Acceptance criteria
- AC1: The win-rate gap test passes, and every hit in the log names a limb and a damage type.
- Local proof: The paired Ford scenario uses 100 seeds and identical orders. The company won 59 fights from high ground and 27 with a frontal charge. The scenario checks strike metadata, and the Chromium smoke checks the rendered journal.

# AC Traceability
- request-AC1 -> This backlog slice. Proof: AC1: The win-rate gap test passes, and every hit in the log names a limb and a damage type.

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
| 2026-12-02T08:08:00.536797+00:00 | jarvis | 807df6455b | Kinhold M1 : combat version 1 | merged | https://github.com/AlexAgo83/kinhold/pull/11 | Merge SHA: 775eb04073d2eb2c84c2154a4d9cfeae32100979 |
