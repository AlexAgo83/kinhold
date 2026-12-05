## item_009_build_the_slice_controls_and_camera - Build the slice controls and camera
> From version: 0.1.0
> Schema version: 1.0
> Status: Obsolete
> Understanding: 95%
> Confidence: 85%
> Progress: 100%
> Complexity: Medium
> Theme: The Ford
> Reminder: Update status/understanding/confidence/progress and linked request/task references when you edit this doc.
> Indicators reviewed: 2026-12-05 16:34:27
> Owner: Codex

# AI Context
- Summary: The Ford links direct character control, group orders, tactical pause, and continuous Field and Command camera ranges.
- Keywords: build, slice, controls, camera
- Use when: Implementing or verifying the Ford slice controls and camera.
- Skip when: Working on Overview, the map, gamepad bindings, or photo mode.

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

# Delivery and open follow-ups
- The Ford opens from the home screen and starts paused with the full company in group 1. Work orders use field aid, and Retreat sends the selected group back to the west bank.
- The Chromium smoke check waits for the first ready render and tactical pause, places a group move order, then checks that the simulation consumes the queue after resuming.
- [ ] In the first playtest round, observe a player issuing a group order and pausing with orders queued without coaching. Record the result here as AC1 evidence.
- [ ] Measure the playable scene on an integrated GPU at 1280 × 720 with the default rendering settings. Capture p95 during movement and combat in both ranges and check it against the 16.7 ms target in [Rendering at target scale](../../docs/performance/rendering.md).
- [ ] Confirm the required GitHub Actions checks on the publication commit before merge.

# Executions
| When | Runner | Run id | Title | State | PR | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| 2026-12-02T13:31:37.342418+00:00 | jarvis | a7eaf9f790 | Kinhold M1 : contrôles et caméra de la tranche | merged | https://github.com/AlexAgo83/kinhold/pull/30 | Merge SHA: c6055590356ba99bc62fd7a588073d7fc2025f80 |
| 2026-12-02T11:20:50.548802+00:00 | jarvis | 04a60de094 | Kinhold M1 : contrôles et caméra de la tranche | closed |  | Outcome: failed. Jarvis committed the work the agent left uncommitted (`0da4512818c7d50c1043c103ec567bdbbc59dff5`).  Le Gué est jouable depuis l’accueil de Kinfall. La scène démarre en pause, avec toute la compagnie dans le groupe 1. Elle propose le contrôle direct, les ordres de groupe F1 à F5, le réglage de la vit |
| 2026-12-02T11:20:50.145612+00:00 | jarvis | 0719594f2d | Kinhold M1 : contrôles et caméra de la tranche | closed |  | Outcome: failed. Jarvis committed the work the agent left uncommitted (`a5236c9356dd232ab2ca84f7f5b04eaf0fd5a9b8`).  Les commandes et la caméra du Gué sont implémentées dans `/?combat=1`. Le joueur peut contrôler un personnage, sélectionner et mémoriser des groupes, puis donner les cinq ordres de groupe. En pause, l |

# Notes
- Withdrawn as Obsolete on 2026-12-05: The Ford slice was retired in PR #71; Thistlewake, the creator and the studio carry the game forward.
