## item_015_bring_playable_controls_and_interface_to_thistlewake - Bring playable controls and interface to Thistlewake
> From version: 0.1.0
> Schema version: 1.0
> Status: Done
> Understanding: 90%
> Confidence: 85%
> Progress: 100%
> Complexity: High
> Theme: Operator workflow and runtime integration
> Reminder: Update status/understanding/confidence/progress and linked request/task references when you edit this doc.
> Owner: Codex
> Indicators reviewed: 2026-12-04 19:08:56

# AI Context
- Summary: Reuse the Ford field controls and interface in the first playable Thistlewake region.
- Keywords: Thistlewake, first milestone, controls, selection, movement, camera, pause
- Use when: Verifying the new game flow from the creator to a controllable character in Thistlewake.
- Skip when: Implementing persistence, NPCs, or combat in the region.

# Problem
The December 4 operator playtest reached Thistlewake with the created character but found no interface for selecting the character or issuing orders.

# Scope
- First milestone of `prod_004_build_the_first_living_region_and_the_game_shell`.
- Reuse the controls and camera from `item_009_build_the_slice_controls_and_camera` and the field HUD and order bar from `item_011_assemble_the_slice_interface`.
- Support the created character, terrain movement, camera controls, and tactical pause.

# Acceptance criteria
- AC1: New Game opens the creator and then Thistlewake with the created character and a localized HUD in both paper themes.
- AC2: Players can select the character, issue a terrain move with a right click or F1 and a left click, and pan, rotate and zoom using the field controls.
- AC3: Space and the HUD pause control freeze movement. Orders issued while paused start when play resumes.
- AC4: Playwright drives the region with real mouse and keyboard events and verifies that the Ford scenarios still pass.

# AC Traceability
- request-AC1 -> This backlog slice. Proof: AC1 and AC2 verify that a new game reaches Thistlewake with a controllable character.

# Decision framing
- Product framing: Not needed
- Product signals: (none detected)
- Product follow-up: No product brief follow-up is expected based on current signals.
- Architecture framing: Not needed
- Architecture signals: (none detected)
- Architecture follow-up: No architecture decision follow-up is expected based on current signals.

# Links
- Product brief(s): (none yet)
- Architecture decision(s): (none yet)
- Request: `logics/request/req_003_reach_the_first_milestone_of_the_living_region.md`
- Primary task(s): (none yet)

# Priority
- Priority: High
- Rationale: A new game reaches the region before the player can act, blocking first milestone playtesting.

# Notes
- Hybrid rationale: Derived from request `req_003_reach_the_first_milestone_of_the_living_region` and kept bounded to one coherent delivery slice.
- Source file: `logics/request/req_003_reach_the_first_milestone_of_the_living_region.md`.
- Generated locally by logics-manager.

# Executions
| When | Runner | Run id | Title | State | PR | Notes |
| --- | --- | --- | --- | --- | --- | --- |

# Validation
- npm run ci passed with Node 22, headless Chromium and SwiftShader on four logical CPUs. The Thistlewake browser smoke uses the Low graphics preset and covers selection, a queued move, arrival, camera controls, and pause and resume. The Ford browser suite passed in the same run.
