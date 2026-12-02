## item_008_implement_the_failure_ladder_version_one - Implement the failure ladder version one
> From version: 0.1.0
> Schema version: 1.0
> Status: Done
> Understanding: 90%
> Confidence: 85%
> Progress: 100%
> Complexity: Medium
> Theme: The Ford
> Reminder: Update status/understanding/confidence/progress and linked request/task references when you edit this doc.
> Owner: Codex
> Indicators reviewed: 2026-12-02 12:20:50

# AI Context
- Summary: The Ford skirmish now leads to field aid, captivity, a camp raid or escape, campfire care, and possible death from untreated critical wounds.
- Keywords: implement, failure, ladder, version
- Use when: Checking the aftermath of a defeat or the first-time preset in the standalone Ford skirmish.
- Skip when: Working on the slice director, ransom, forced labor, or higher prosthesis tiers.

# Problem
- Losing must tell a story: knockout, capture, a rescue or leave choice, one maiming type and death, with first aid.

# Scope
- In:
  - Knockout from blood loss and head blows; capture by raiders with a camp to raid; escape or rescue; one maiming (a lost hand) with a wooden hook prosthesis.
  - Bandage and splint in the field, treatment at the camp fire; death only when nobody intervenes.
  - A world setting that turns death off for the first ten days (the first-time preset).
- Out:
  - Forced-labour terms, ransom economy, prosthesis tiers above one.

# Acceptance criteria
- AC1: A seeded run where a member is captured offers both rescue and leave, and each choice records a memory.

# AC Traceability
- request-AC1 -> AC1. Seed 10 with Frontal charge captures company members. The scenario in `src/app/failure.scenario.test.ts` replays both choices and checks their memories. The browser smoke in `tools/combat.browser.spec.ts` exercises the choice and the camp raid.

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
| 2026-12-02T11:20:49.680848+00:00 | jarvis | 582c6742a2 | Kinhold M1 : échelle de l'échec version 1 | closed |  | Outcome: failed. Jarvis committed the work the agent left uncommitted (`a7688ba6b76ba6551b42b44cc4b15b985a7a569e`).  L’échelle de l’échec du Gué est intégrée à la branche fournie. Les coups à la tête et la perte de sang peuvent mettre un membre hors combat. Après une capture, l’escouade peut lancer un raid de sauvet |
| 2026-12-02T11:20:49.231973+00:00 | jarvis | 4f6ef72fd5 | Kinhold M1 : échelle de l'échec version 1 | merged | https://github.com/AlexAgo83/kinhold/pull/17 | Merge SHA: 01ad375dc0ceb9d261683e4bb0a1729077c1525d |
