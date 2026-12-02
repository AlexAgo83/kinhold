## item_011_assemble_the_slice_interface - Assemble the slice interface
> From version: 0.1.0
> Schema version: 1.0
> Status: In progress
> Understanding: 90%
> Confidence: 85%
> Progress: 10%
> Complexity: Medium
> Theme: The Ford
> Reminder: Update status/understanding/confidence/progress and linked request/task references when you edit this doc.
> Indicators reviewed: 2026-12-02 09:08:02
> Owner: Codex

# AI Context
- Summary: Assemble the playable Ford HUD with the existing design system and bilingual field notes.
- Keywords: assemble, slice, interface
- Use when: Working on the Ford squad, controls, chronicle, pause or settings.
- Skip when: Changing scenario or combat rules, or working on the deployed playtest build.

# Problem
- Players need to read the squad, their needs, orders and the chronicle, built only from the design system.

# Scope
- In:
  - Squad panel with portraits (mind state, bonds), needs gauges, order bar, chronicle panel, event cause toasts, the hint voice, pause and settings (language, hints, automatic camera, reduced motion).
  - Every component from src/ui and the design system, both themes, text at 12 px or more at 1280x800.
- Out:
  - Map, trade screens, inventory beyond equipped items.

# Acceptance criteria
- AC3: Every screen renders in English and French with no overflow at 1280x800, checked by captures.

# AC Traceability
- request-AC1 -> This backlog slice. Proof: AC3: Every screen renders in English and French with no overflow at 1280x800, checked by captures.
- request-AC3 -> This backlog slice. Proof: AC3: Every screen renders in English and French with no overflow at 1280x800, checked by captures.

# Decision framing
- Product framing: Not needed
- Architecture framing: Not needed

# Links
- Product brief(s): `prod_003_build_the_ford_playable_slice`
- Architecture decision(s): (none yet)
- Request: `req_002_build_the_ford_playable_slice`
- Primary task(s): `task_003_orchestrate_the_ford_playable_slice`

# Priority
- Priority: Medium
- Rationale: Set by scaffold input or defaulted for grooming.

# Validation and open follow-ups
- Chromium captures cover English and French at 1280x800 in Parchment and Dusk at 80% and 150% UI scale. The play and settings layouts also have 375px captures in both languages and themes.
- Review keyboard and pointer navigation, the hint voice, and monochrome recognition of faction bands and combat states during an end-to-end human playtest.
- Confirm HUD readability and responsiveness on target hardware. The local browser uses software-rendered WebGL.
- Verify required GitHub Actions checks on the published change before closing this item.

# Executions
| When | Runner | Run id | Title | State | PR | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| 2026-12-02T15:26:48.965128+00:00 | jarvis | f7fedd1131 | Assemble the Ford slice interface | succeeded |  | Local CI and bilingual capture checks passed. Published CI and human playtest follow-ups remain open. |
