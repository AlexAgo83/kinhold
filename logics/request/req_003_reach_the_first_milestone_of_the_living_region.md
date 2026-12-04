## req_003_reach_the_first_milestone_of_the_living_region - Reach the first milestone of the living region
> From version: 0.1.0
> Schema version: 1.0
> Status: In progress
> Understanding: 90%
> Confidence: 85%
> Complexity: Medium
> Theme: Game shell
> Reminder: Update status/understanding/confidence and linked backlog/task references when you edit this doc.
> Indicators reviewed: 2026-12-04 19:08:57

# AI Context
- Summary: Track the work that lets a player go from the main screen through the character creator into Thistlewake, then save and load, as set by the first milestone of prod_004.
- Keywords: main screen, settings, character creator, region, save, load, milestone
- Use when: Working on the game shell, the creator, the first region or its save and load.
- Skip when: Working on later regions, the Seals storyline or multiplayer.

# Needs
- A player can, in one sitting and with real input: start a new game from the main screen, make a character, arrive in the first region with nothing guided on screen, save, quit and load back, and open Settings from the main screen and in game.

# Context
- Direction and milestone: `prod_004_build_the_first_living_region_and_the_game_shell` (its Progress section lists what is done).
- Done: main screen, settings, loading screen, creator with faces, hairstyles, beards and tones, Thistlewake reached from New game, save and load for The Ford.
- Remaining: save and load in the region, the edgeless world (world map and streamed tiles), the walled city and its people.

# Acceptance criteria
- AC1: New game opens the creator, then the region with the created character, with no guided goal on screen.
- AC2: Saving in the region and loading from the main screen returns the player to the same place and time.
- AC3: Settings open from the main screen and in game, apply at once and are kept between sessions.
- AC4: The region joins its neighbours without a visible edge or seam.

# Definition of Ready (DoR)
- [x] Problem statement is explicit and user impact is clear.
- [x] Scope boundaries (in/out) are explicit.
- [x] Acceptance criteria are testable.
- [x] Dependencies and known risks are listed: the region terrain costs about 77 ms per frame on an integrated GPU; character files grew to about 12.5 MB each.

# Companion docs
- Product brief(s): `prod_004_build_the_first_living_region_and_the_game_shell`
- Architecture decision(s): `adr_001_technical_foundations`

# References
- `logics/product/prod_004_build_the_first_living_region_and_the_game_shell.md`

# Backlog
- `item_014_reach_the_first_milestone_of_the_living_region`
- `item_015_bring_playable_controls_and_interface_to_thistlewake`

# Executions
| When | Runner | Run id | Title | State | PR | Notes |
| --- | --- | --- | --- | --- | --- | --- |
