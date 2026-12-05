## item_016_save_and_load_the_game_in_the_region - Save and load the game in the region
> From version: 0.1.0
> Schema version: 1.0
> Status: Done
> Understanding: 90%
> Confidence: 85%
> Progress: 100%
> Complexity: Medium
> Theme: World
> Reminder: Update status/understanding/confidence/progress and linked request/task references when you edit this doc.
> Owner: Codex
> Indicators reviewed: 2026-12-04 20:21:55

# AI Context
- Summary: Let the player save in the region and load back to the same place and hour from the main screen, with a small in-game bar for Save, Settings and Menu.
- Keywords: save, load, game, region
- Use when: Changing saves, the region session or its in-game bar.
- Skip when: Terrain generation, lighting or the Ford scene's own journal.

# Problem
- `src/app/ford-save.ts` stores a Ford save (seed plus input journal, version 1). The region (`src/app/region-session.ts`) has no save, no clock and only Escape to leave; Load on the main screen always opens the Ford.

# Scope
- In:
  - A region save in `src/app/ford-save.ts` (or a sibling module): version 2 with `scene: "region"`, region id, player position and heading, day and hour, and the character; version 1 saves still load the Ford unchanged.
  - A region game clock shown as day and hour. At speed 1 it advances one game hour per 60 real seconds, or one game day per 24 real minutes. The simulation still advances the same amount per game hour.
  - An in-game bar in the region reusing `src/ui/ford-base-hud.ts` styles: Save, Settings (the existing settings dialog), Menu; Escape keeps going to the menu.
  - Main screen Load shows the region save's day and hour and opens the region at the saved place when the latest save is a region save.
- Out:
  - Saving world changes, NPC state or inventories; several save slots; cloud saves.

# Acceptance criteria
- AC1: Save in the region, reload the page, choose Load: the player stands within 0.5 m of the saved position with the same heading, day and hour (real-input browser test).
- AC2: A version 1 Ford save still loads the Ford scene (unit test on the save reader).
- AC3: Settings opened from the region bar apply at once and persist, as from the main screen.
- AC4: A failed write (storage full or blocked) shows a readable message and the game keeps running (unit test with a throwing storage).

# AC Traceability
- request-AC1 -> This backlog slice. Proof: the acceptance criteria above.
- request-AC2 -> This backlog slice. Proof: the acceptance criteria above.
- request-AC3 -> This backlog slice. Proof: the acceptance criteria above.
- request-AC4 -> This backlog slice. Proof: the acceptance criteria above.

# Decision framing
- Product framing: `prod_004_build_the_first_living_region_and_the_game_shell`
- Architecture framing: Not needed
- One save slot, as today. The clock pace reuses the Ford constants so both scenes agree; changing the pace is a separate decision.

# Validation
- Publication runs no local suite (the project is CI only); GitHub CI `npm run ci` is the gate, about 2 minutes of validation plus the browser smoke. It does not wait on a shared test lock.
- Keep a real-input Playwright test (mouse clicks and keys, no direct function calls) for the path the player takes, in the `pages` or `ford` project as fits its weight.
- Do not raise test timeouts or budgets, do not skip or delete tests.

# Links
- Product brief(s): `prod_004_build_the_first_living_region_and_the_game_shell`
- Architecture decision(s): `adr_001_technical_foundations`
- Request: `req_003_reach_the_first_milestone_of_the_living_region`
- Primary task(s): `task_004_reach_the_first_milestone_of_the_living_region`

# Priority
- Priority: High
- Rationale: The milestone requires save, quit and load back; today only the Ford scene saves.

# Notes
- Written 2026-12-04 from the operator's next steps; ready for a Jarvis modifier mission.

# Outcome
- The single local slot accepts both the Ford's version 1 journal and a version 2 Thistlewake snapshot. Load displays the saved day and hour and opens the corresponding scene.
- Thistlewake restores the character, position, and heading. A new region session starts at day 1, 10:00, matching the region's opening light. The clock advances at the Ford rate and stops while paused. Loading starts at the saved hour.
- The region bar uses the field HUD controls and shares the main screen's settings. Save reports success or storage failure in place, and Menu and Escape return to the main screen.
- The save reader and throwing storage have unit coverage. The region Playwright scenario moves the character, saves, applies a live settings change, returns to the main screen, reloads the page, and verifies the restored state.

# Executions
| When | Runner | Run id | Title | State | PR | Notes |
| --- | --- | --- | --- | --- | --- | --- |
