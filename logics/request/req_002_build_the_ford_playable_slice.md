## req_002_build_the_ford_playable_slice - Build The Ford playable slice
> From version: 0.1.0
> Schema version: 1.0
> Status: Obsolete
> Understanding: 90%
> Confidence: 85%
> Complexity: High
> Theme: The Ford
> Reminder: Update status/understanding/confidence and linked backlog/task references when you edit this doc.
> Indicators reviewed: 2026-12-05 16:34:28

# AI Context
- Summary: (unfilled: replace before this doc is used)
- Keywords: build, ford, playable, slice
- Use when: (unfilled: replace before this doc is used)
- Skip when: (unfilled: replace before this doc is used)

# Needs
- Prove that the core loop is fun before scaling the world: a small valley where squad memory, combat, capture and a minimal director collide and produce stories testers retell.
- Give private playtesters a build they can open by link, in English or French, with consented telemetry.

# Context
- Milestone 0.2 of road_001_kinhold_roadmap. It starts when milestone 0.1 (foundations, design system, both prototypes) is conclusive; an 'adjust' result from a prototype narrows this scope rather than blocking it.
- Kinhold is the working title; Kinfall stays the code name in the repository and its documents.
- Placeholder art only: capsule-like characters with faction colour bands, primitive props, heightmap terrain. Readability is the only art goal for this slice.
- Out of the slice: economy depth, outposts, co-op, world generation at scale, Closes, the 1,000-agent simulation, the third control layer, dialogue beyond the verbs needed here.

# Acceptance criteria
- AC1: A 20 to 40 minute session runs end to end in the browser: arrival at the ford, a choice between helping the village and robbing the toll post, a raid or wolf attack, a capture with a rescue-or-leave choice, and memory consequences.
- AC2: The chronicle records bonds, grudges and the first story moment, and every event shows its cause.
- AC3: The slice is fully playable in English and French, with no player-visible string outside the localisation files.
- AC4: A private playtest build is reachable by link, with telemetry sent only after consent.
- AC5: npm run ci stays green and within its time budget.

# Definition of Ready (DoR)
- [x] Problem statement is explicit and user impact is clear.
- [x] Scope boundaries (in/out) are explicit.
- [x] Acceptance criteria are testable.
- [x] Dependencies and known risks are listed.

# Companion docs
- Product brief(s): `prod_003_build_the_ford_playable_slice`
- Architecture decision(s): (none yet)

# References
- logics/roadmap/road_001_kinhold_roadmap.md
- logics/product/prod_001_kinfall.md
- logics/architecture/adr_001_technical_foundations.md
- docs/design/event-director.md
- docs/design/camera-and-controls.md
- docs/design/creatures-and-peoples.md
- docs/design/items-and-medicine.md
- docs/design/kinfall-ui/README.md

# Backlog
- `item_005_simulate_the_ford_valley_and_its_people`
- `item_006_implement_combat_version_one`
- `item_007_give_the_squad_memory_and_a_chronicle`
- `item_008_implement_the_failure_ladder_version_one`
- `item_009_build_the_slice_controls_and_camera`
- `item_010_run_the_ferry_survivors_scenario_with_a_minimal_director`
- `item_011_assemble_the_slice_interface`
- `item_012_localise_messages_with_fluent_and_ship_a_playtest_build`
- `item_013_build_a_headless_balancing_tool`

# Executions
| When | Runner | Run id | Title | State | PR | Notes |
| --- | --- | --- | --- | --- | --- | --- |

# Notes
- Withdrawn as Obsolete on 2026-12-05: The Ford slice was retired in PR #71; Thistlewake, the creator and the studio carry the game forward.
