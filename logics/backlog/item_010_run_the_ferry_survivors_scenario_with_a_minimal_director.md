## item_010_run_the_ferry_survivors_scenario_with_a_minimal_director - Run the Ferry Survivors scenario with a minimal director
> From version: 0.1.0
> Schema version: 1.0
> Status: Obsolete
> Understanding: 90%
> Confidence: 85%
> Progress: 100%
> Complexity: Medium
> Theme: The Ford
> Reminder: Update status/understanding/confidence/progress and linked request/task references when you edit this doc.
> Indicators reviewed: 2026-12-09 15:32:26
> Owner: Codex

# AI Context
- Summary: The Ford opens with the Ferry Survivors, directed threats, and a valley-local toll decision.
- Keywords: run, ferry, survivors, scenario, minimal, director
- Use when: Reviewing the opening sequence, threat pacing, or toll outcomes.
- Skip when: Changing other starting scenarios or director presets.

# Problem
- The session needs a shape: the default start, a raid or wolf attack, the toll post choice, and pacing with relief.

# Scope
- In:
  - The Ferry Survivors start (three Lowkin, a cart, two days of food) and its first thirty minutes as designed.
  - A minimal director: timing of raids and pack attacks chosen from simulation candidates, build-up, peak and relief of at least two in-game days, cause lines on every event.
  - The toll post choice (help the village or rob the toll) with reputation effects in the valley only.
  - Property tests: no raid in the first three days, a warning before every raid, relief after every peak.
- Out:
  - Additional director presets, personal events from long-term grudges, minor factions other than the Dust Teeth.

# Acceptance criteria
- AC1: Ten seeded sessions each reach the toll choice and at least one threat, with zero broken invariants.

# AC Traceability
- request-AC1 -> This backlog slice. Proof: AC1: Ten seeded sessions each reach the toll choice and at least one threat, with zero broken invariants.
- request-AC2 -> This backlog slice. Proof: AC1: Ten seeded sessions each reach the toll choice and at least one threat, with zero broken invariants.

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

# Verification
- Ten seeded Ford sessions exercise the playable scenario engine from the wreck to the toll and through both threat families. The suite checks the opening pack, the three-day raid protection, 12 to 24 hours of raid warning, two days of relief, both local reputation outcomes, and deterministic replay.

- Round-zero follow-up: the valley runs independently of the opening suggestions. Player-directed travel, Work, Guard and the store decision drive progress. Day one can show wolf tracks. A warned pack can approach from day two, and first-time recovery protects the company for ten days. The seeded suite covers idle play, out-of-order action, continuing goals and threat pacing.

# Open follow-ups
- Play the opening in the browser at normal speed to assess the timing of the first thirty minutes, the readability of the day-one warning and later fight and the toll choice, and the English and French narration in context.
- Confirm GitHub Actions on the published revision. Close this item with `logics-manager flow close backlog item_010_run_the_ferry_survivors_scenario_with_a_minimal_director` after the playtest and merge-gate checks.

# Executions
| When | Runner | Run id | Title | State | PR | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| 2026-12-09T14:32:26.163385+00:00 | jarvis | a495f275d5 | Kinhold M1 : scénario des Rescapés du bac et meneur minimal | closed |  | Outcome: failed. Nettoyage des copies : Worker : Commits absents de main et des branches publiées ; copie conservée.  Jarvis committed the work the agent left uncommitted (`cef9ac78c5e43adc500b46ba0c05e5f6eccf8324`).  Le Ford s’ouvre désormais sur les Rescapés du bac. Trois Lowkins arrivent avec une charrette et deu |
| 2026-12-02T18:59:15.205234+00:00 | jarvis | 4bcc19b4a5 | Kinhold M1 : scénario des Rescapés du bac et meneur minimal | merged | https://github.com/AlexAgo83/kinhold/pull/37 | Merge SHA: 5c5406d1aab250c07b2bf623f109f23a8e852173 |

# Notes
- Withdrawn as Obsolete on 2026-12-05: The Ford slice was retired in PR #71; Thistlewake, the creator and the studio carry the game forward.
