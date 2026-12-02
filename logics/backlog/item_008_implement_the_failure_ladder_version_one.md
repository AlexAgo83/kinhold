## item_008_implement_the_failure_ladder_version_one - Implement the failure ladder version one
> From version: 0.1.0
> Schema version: 1.0
> Status: In progress
> Understanding: 90%
> Confidence: 85%
> Progress: 0%
> Complexity: Medium
> Theme: The Ford
> Reminder: Update status/understanding/confidence/progress and linked request/task references when you edit this doc.
> Indicators reviewed: 2026-12-02 10:09:59

# AI Context
- Summary: (unfilled: replace before this doc is used)
- Keywords: implement, failure, ladder, version
- Use when: (unfilled: replace before this doc is used)
- Skip when: (unfilled: replace before this doc is used)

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
- request-AC1 -> This backlog slice. Proof: AC1: A seeded run where a member is captured offers both rescue and leave, and each choice records a memory.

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
| 2026-12-02T09:09:58.460712+00:00 | jarvis | 582c6742a2 | Kinhold M1 : échelle de l'échec version 1 | closed |  | Outcome: failed. Jarvis committed the work the agent left uncommitted (`a7688ba6b76ba6551b42b44cc4b15b985a7a569e`).  L’échelle de l’échec du Gué est intégrée à la branche fournie. Les coups à la tête et la perte de sang peuvent mettre un membre hors combat. Après une capture, l’escouade peut lancer un raid de sauvet |
| 2026-12-02T09:09:58.057493+00:00 | jarvis | 4f6ef72fd5 | Kinhold M1 : échelle de l'échec version 1 | succeeded | https://github.com/AlexAgo83/kinhold/pull/17 | Profile: work6 |
