## item_007_give_the_squad_memory_and_a_chronicle - Give the squad memory and a chronicle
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
> Indicators reviewed: 2026-12-02 09:08:01

# AI Context
- Summary: Deterministic squad memories change relationships and orders in the Ford skirmish.
- Keywords: squad, memory, chronicle
- Use when: Use for combat observations, rescue and ration decisions, portrait relationships, and the localized chronicle.
- Skip when: Skip for world-wide memory and director interventions.

# Problem
- The differentiating pillar: squad members remember, form bonds and grudges, and their behaviour changes with visible reasons.

# Scope
- In:
  - About eight memory event types (saved me, abandoned me, took my share, saw a friend die, and similar) with short-term decay and promotion to long-term memory.
  - Opinion between characters; courage, obedience, loyalty and protectiveness values; refusals with a reason; desertion after two recorded warnings.
  - A chronicle panel listing promoted memories and story patterns in the character's voice, with the cause of each.
  - Hints delivered by a squad member's voice the first time a concept appears, never pausing, easy to turn off.
- Out:
  - Memory for every person in the world, the full director story sifting.

# Acceptance criteria
- AC2: In a seeded run where one member rescues another, the chronicle records the bond and both portraits show it.

# Validation
- Seed 1 in the prepared Ford encounter downs Varn. Carrying him to safety with Ilse records a rescue story and shows the bond on both portraits.
- The scenario suites cover tick batching, short-term decay, refusal and two warnings before desertion. Browser smoke covers the seeded rescue, the cause, both portrait badges and the hint preference.

# AC Traceability
- request-AC1 -> This backlog slice. Proof: AC2: In a seeded run where one member rescues another, the chronicle records the bond and both portraits show it.
- request-AC2 -> This backlog slice. Proof: AC2: In a seeded run where one member rescues another, the chronicle records the bond and both portraits show it.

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
| 2026-12-02T08:08:00.947294+00:00 | jarvis | 4b5d494960 | Kinhold M1 : mémoire de l'escouade et chronique | merged | https://github.com/AlexAgo83/kinhold/pull/13 | Merge SHA: f4be40d85bd9337fcd4cb20813035002322b8242 |
