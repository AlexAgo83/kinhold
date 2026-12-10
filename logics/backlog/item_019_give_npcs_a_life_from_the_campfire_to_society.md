## item_019_give_npcs_a_life_from_the_campfire_to_society - Give NPCs a life from the campfire to society
> From version: 0.3.2
> Schema version: 1.0
> Status: Ready
> Understanding: 95%
> Confidence: 90%
> Progress: 0%
> Complexity: High
> Theme: simulation
> Reminder: Update status/understanding/confidence/progress and linked request/task references when you edit this doc.

# AI Context
- Summary: Step 1 of NPC life: one NPC with a fire and a bed survives alone in Thistlewake, saved, simulated out of sight, mortal.
- Keywords: npcs, life, campfire, society
- Use when: Building the first NPC routine (needs, fire, bed, forage, cook, heal) and its persistence.
- Skip when: Working on camps, roles, crafts or trade: later slices of `docs/design/npc-life.md`.

# Problem
The first region (`prod_004`) is a wild valley: beasts and raiders, but nobody who lives there. The world must be a simulation in which every person exists for a reason, serves a need and lives until they die.
Society must grow from the bottom: one person who survives, then a camp that shares and helps, then roles born from the camp's needs, then crafts and trade. The design is in `docs/design/npc-life.md`.
This request covers step 1: one NPC survives alone in Thistlewake. Later steps get their own requests once step 1 plays.

# Scope
- In:
  - one NPC with a fire and a bed; eating, sleeping, healing, fleeing or fighting by itself; save and load; coarse steps out of sight; death
- Out:
  - groups and camps, roles, crafting, trade, births and newcomers, talking to NPCs, recruiting them

# Acceptance criteria
- AC1: An NPC placed in Thistlewake makes a fire at its spot, keeps it lit at night and sleeps in a bed beside it; a warmth need, shared with the members, falls at night and in the cold and rises by the fire; its fatigue falls while it sleeps as a resting member's does.
- AC2: When its hunger falls below a threshold it gathers berries or hunts and skins game, cooks the meat at its fire and eats.
- AC3: When wounded it picks healing herbs and treats the wound, and rests until a broken leg heals; near a wolf or a raider it flees or fights by the members' rules.
- AC4: A save keeps the NPC, its fire, its bed and its needs, and a loaded game picks up where it stopped; out of sight it is followed in steps of one game hour: its needs move and it eats, sleeps and heals.
- AC5: It can die of hunger or wounds, and a dead NPC stays dead.
- AC6: Over three game days with no player action the NPC is alive, its hunger stays above starvation, its warmth never runs out, it sleeps every night by its fire and a wound heals; the run is deterministic from its seed and covered by a simulation test.
- AC7: In-game captures with real input on a GPU, in both themes, show the fire, the bed at night, a meal and a treated wound.

# AC Traceability
- request-AC1 -> This backlog slice. Proof: AC1: An NPC placed in Thistlewake makes a fire at its spot, keeps it lit at night and sleeps in a bed beside it; a warmth need, shared with the members, falls at night and in the cold and rises by the fire; its fatigue falls while it sleeps as a resting member's does.
- request-AC2 -> This backlog slice. Proof: AC2: When its hunger falls below a threshold it gathers berries or hunts and skins game, cooks the meat at its fire and eats.
- request-AC3 -> This backlog slice. Proof: AC3: When wounded it picks healing herbs and treats the wound, and rests until a broken leg heals; near a wolf or a raider it flees or fights by the members' rules.
- request-AC4 -> This backlog slice. Proof: AC4: A save keeps the NPC, its fire, its bed and its needs, and a loaded game picks up where it stopped; out of sight it is followed in steps of one game hour: its needs move and it eats, sleeps and heals.
- request-AC5 -> This backlog slice. Proof: AC5: It can die of hunger or wounds, and a dead NPC stays dead.
- request-AC6 -> This backlog slice. Proof: AC6: Over three game days with no player action the NPC is alive, its hunger stays above starvation, its warmth never runs out, it sleeps every night by its fire and a wound heals; the run is deterministic from its seed and covered by a simulation test.
- request-AC7 -> This backlog slice. Proof: AC7: In-game captures with real input on a GPU, in both themes, show the fire, the bed at night, a meal and a treated wound.

# Decision framing
- Product framing: Not needed
- Product signals: (none detected)
- Product follow-up: No product brief follow-up is expected based on current signals.
- Architecture framing: Not needed
- Architecture signals: (none detected)
- Architecture follow-up: No architecture decision follow-up is expected based on current signals.

# Links
- Product brief(s): `prod_004_build_the_first_living_region_and_the_game_shell`
- Architecture decision(s): (none yet)
- Request: `logics/request/req_005_give_npcs_a_life_from_the_campfire_to_society.md`
- Primary task(s): (none yet)

# Priority
- Priority: High
- Rationale: The region has no inhabitants; every later social system (camps, roles, trade, the city) builds on this routine.

# Notes
- Hybrid rationale: Derived from request `req_005_give_npcs_a_life_from_the_campfire_to_society` and kept bounded to one coherent delivery slice.
- Source file: `logics/request/req_005_give_npcs_a_life_from_the_campfire_to_society.md`.
- Generated locally by logics-manager.

# Executions
| When | Runner | Run id | Title | State | PR | Notes |
| --- | --- | --- | --- | --- | --- | --- |


# Tasks
- `task_006_give_npcs_a_life_from_the_campfire_to_society`
