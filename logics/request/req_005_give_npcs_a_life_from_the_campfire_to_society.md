## req_005_give_npcs_a_life_from_the_campfire_to_society - Give NPCs a life from the campfire to society
> From version: 0.3.2
> Schema version: 1.0
> Status: In progress
> Understanding: 95%
> Confidence: 90%
> Complexity: High
> Theme: simulation
> Reminder: Update status/understanding/confidence and linked backlog/task references when you edit this doc.
> Indicators reviewed: 2026-12-11 19:56:52

# AI Context
- Summary: NPCs become full characters with a will: needs, standing tasks and a camp that hands out roles, growing from one person by a fire to a society; step 1 is one NPC surviving alone.
- Keywords: npcs, needs, routines, standing tasks, camp, roles, simulation, persistence
- Use when: Designing or building NPC behaviour, camps, roles, or the life and death of people in the world.
- Skip when: Working on the player's company controls, combat tuning or art.

# Needs
- The first region (`prod_004`) is a wild valley: beasts and raiders, but nobody who lives there. The world must be a simulation in which every person exists for a reason, serves a need and lives until they die.
- Society must grow from the bottom: one person who survives, then a camp that shares and helps, then roles born from the camp's needs, then crafts and trade. The design is in `docs/design/npc-life.md`.
- This request covers step 1: one NPC survives alone in Thistlewake. Later steps get their own requests once step 1 plays.

# Context
- An NPC reuses the member character: needs, wounds by part, inventory, combat (`src/sim/field-character.ts`, `src/sim/wounds.ts`). Raiders already do.
- The hands exist: forage, hunt and skin, cook at a fire, rest, treat wounds with herbs (`docs/survival.md`).
- Far from the camera the coarse simulation runs people in coarse steps (`prod_004`); the simulation stays deterministic (`src/sim/`).

# Scope
- In: one NPC with a fire and a bed; it eats, sleeps, heals and flees or fights by itself; it is saved and loaded; its needs and routine go on out of sight; it can die.
- Out: groups and camps, roles, crafting, trade, births and newcomers, talking to NPCs, the player recruiting them.

# Acceptance criteria
- AC1: An NPC placed in Thistlewake makes a fire at its spot, keeps it lit at night and sleeps in a bed beside it; a warmth need, shared with the members, falls at night and in the cold and rises by the fire; its fatigue falls while it sleeps as a resting member's does.
- AC2: When its hunger falls below a threshold it gathers berries or hunts and skins game, cooks the meat at its fire and eats.
- AC3: When wounded it picks healing herbs and treats the wound, and rests until a broken leg heals; near a wolf or a raider it flees or fights by the members' rules.
- AC4: A save keeps the NPC, its fire, its bed and its needs, and a loaded game picks up where it stopped; out of sight it is followed in steps of one game hour: its needs move and it eats, sleeps and heals.
- AC5: It can die of hunger or wounds, and a dead NPC stays dead.
- AC6: Over three game days with no player action the NPC is alive, its hunger stays above starvation, its warmth never runs out, it sleeps every night by its fire and a wound heals; the run is deterministic from its seed and covered by a simulation test.
- AC7: In-game captures with real input on a GPU, in both themes, show the fire, the bed at night, a meal and a treated wound.

# Definition of Ready (DoR)
- [x] Problem statement is explicit and user impact is clear.
- [x] Scope boundaries (in/out) are explicit.
- [x] Acceptance criteria are testable.
- [x] Dependencies and known risks are listed.

# Risks
- The coarse out-of-sight steps and the full near steps can disagree: the same rules must drive both.
- An NPC that cannot find food near its spot starves: the spot must be chosen where life is possible.

# Companion docs
- Product brief(s): `prod_004_build_the_first_living_region_and_the_game_shell`
- Architecture decision(s): (none yet)

# References
- `docs/design/npc-life.md`
- `docs/survival.md`
- `src/sim/field-character.ts`

# Backlog
- `item_019_give_npcs_a_life_from_the_campfire_to_society`

# Executions
| When | Runner | Run id | Title | State | PR | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| 2026-12-11T18:56:51.098966+00:00 | jarvis | f647072587 | Société 2a : un groupe de 3 à 5 habitants autour du feu | merged | https://github.com/AlexAgo83/kinhold/pull/357 | Merge SHA: eab7ea8ee37a801a2f139d283970ef6d9e690c6e |

# Jarvis delivery progress
<!-- jarvis-deliveries:start -->
Deliveries: 1/1 (100%). Scope: open.
<!-- jarvis-deliveries:end -->
