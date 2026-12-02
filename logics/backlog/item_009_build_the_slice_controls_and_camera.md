## item_009_build_the_slice_controls_and_camera - Build the slice controls and camera
> From version: 0.1.0
> Schema version: 1.0
> Status: Ready
> Understanding: 90%
> Confidence: 85%
> Progress: 0%
> Complexity: Medium
> Theme: The Ford
> Reminder: Update status/understanding/confidence/progress and linked request/task references when you edit this doc.

# AI Context
- Summary: (unfilled: replace before this doc is used)
- Keywords: build, slice, controls, camera
- Use when: (unfilled: replace before this doc is used)
- Skip when: (unfilled: replace before this doc is used)

# Problem
- Players must control one character directly and the squad by group orders, with a camera that never fights them.

# Scope
- In:
  - Field and Command camera ranges on one zoom axis, soft follow, no edge panning, framing in combat only when the camera is idle, an option to turn automatic moves off.
  - Mouse and keyboard scheme from docs/design/camera-and-controls.md for selection, groups, F1 to F5 orders, pause and speed; one input-action layer that a gamepad can use later.
  - Real time with pause, queued orders shown as ghost lines while paused.
- Out:
  - Overview range and map, gamepad scheme, photo mode.

# Acceptance criteria
- AC1: A playtester can give a group order and pause with queued orders without help, checked in the first playtest round.

# AC Traceability
- request-AC1 -> This backlog slice. Proof: AC1: A playtester can give a group order and pause with queued orders without help, checked in the first playtest round.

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

