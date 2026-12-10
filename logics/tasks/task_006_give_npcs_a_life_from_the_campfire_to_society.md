## task_006_give_npcs_a_life_from_the_campfire_to_society - Give NPCs a life from the campfire to society
> From version: 0.3.2
> Schema version: 1.0
> Status: Ready
> Understanding: 90%
> Confidence: 85%
> Progress: 0%
> Complexity: Medium
> Theme: simulation
> Reminder: Update status/understanding/confidence/progress and linked request/backlog references when you edit this doc.

# AI Context
- Summary: Build step 1 of NPC life: one NPC with a fire and a bed that eats, sleeps, heals, is saved and simulated out of sight, and can die.
- Keywords: npcs, life, campfire, society
- Use when: Implementing the first NPC routine in `src/sim/` and showing it in the region.
- Skip when: Working on camps, roles, crafts or trade.

# Definition of Done (DoD)
- [ ] The backlog scope is implemented.
- [ ] Acceptance criteria are covered.
- [ ] Validation passes.
- [ ] Meaningful waves followed ADR 009: affected docs updated and the repo left commit-ready without automatic commits.

# Backlog
- `item_019_give_npcs_a_life_from_the_campfire_to_society`

# Acceptance criteria
- AC1: An NPC placed in Thistlewake makes a fire at its spot, keeps it lit at night and sleeps in a bed beside it; its fatigue falls while it sleeps as a resting member's does.
- AC2: When its hunger falls below a threshold it gathers berries or hunts and skins game, cooks the meat at its fire and eats.
- AC3: When wounded it picks healing herbs and treats the wound, and rests until a broken leg heals; near a wolf or a raider it flees or fights by the members' rules.
- AC4: A save keeps the NPC, its fire, its bed and its needs, and a loaded game picks up where it stopped; out of sight its needs move and it eats, sleeps and heals in coarse steps.
- AC5: It can die of hunger or wounds, and a dead NPC stays dead.
- AC6: Over three game days with no player action the NPC is alive, its hunger stays above starvation, it sleeps every night by its fire and a wound heals; the run is deterministic from its seed and covered by a simulation test.
- AC7: In-game captures with real input on a GPU, in both themes, show the fire, the bed at night, a meal and a treated wound.

# Plan
- [ ] Use `python3 -m logics_manager flow progress task task_006_give_npcs_a_life_from_the_campfire_to_society.md --progress <n>%` during multi-wave work.
- [ ] Run `python3 -m logics_manager flow finish task task_006_give_npcs_a_life_from_the_campfire_to_society.md` after implementation.

# Validation
- (no validation recorded yet)

# Report
- Not started.

# Links
- Request: `req_005_give_npcs_a_life_from_the_campfire_to_society`
- Product brief(s): (none yet)
- Architecture decision(s): (none yet)

# Executions
| When | Runner | Run id | Title | State | PR | Notes |
| --- | --- | --- | --- | --- | --- | --- |

