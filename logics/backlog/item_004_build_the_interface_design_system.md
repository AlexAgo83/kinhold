## item_004_build_the_interface_design_system - Build the interface design system
> From version: 1.0.0
> Schema version: 1.0
> Status: Done
> Understanding: 90%
> Confidence: 85%
> Progress: 100%
> Complexity: Medium
> Theme: Interface
> Reminder: Update status/understanding/confidence/progress and linked request/task references when you edit this doc.
> Indicators reviewed: 2026-12-02 02:30:21

# AI Context
- Summary: Turn the approved design system in docs/design/kinfall-ui into code: tokens, motion variables and six animated components, with a development gallery.
- Keywords: design system, tokens, motion, components, ui
- Use when: building or changing any player-visible interface element.
- Skip when: working on simulation, networking or 3D rendering only.

# Problem
- The interface is heavy (portraits, bonds, orders, gauges, panels); without a shared system every change invents its own controls.
- The approved reference (docs/design/kinfall-ui: README, tokens.json, components.css and one preview per component) exists only as documentation.

# Scope
- In:
  - `src/ui/tokens.ts` generated from or checked against `docs/design/kinfall-ui/tokens.json` (single source), exposing CSS custom properties for both themes (parchment, dusk), type styles, spacing, radius, shadow and the motion variables (`--ease-ink`, `--ease-paper`, three durations).
  - The six components as typed DOM components in `src/ui/`: Button, Panel, Portrait, Gauge, OrderBar, MemoryTooltip, matching the previews and their README rules, including every motion described (unfold, rise, ink sweep, press, sliding order plate, counting gauge, composure ring, tremor, pulse, shimmer, ink-spread tooltip).
  - Every visible string through the localization catalogs (en and fr); layouts hold 30% longer French text.
  - Reduced motion: the system setting and an in-game setting turn every animation off without losing information.
  - A development-only gallery route showing every component in both themes and both languages, with motion running.
  - Unit tests for state logic (gauge thresholds, order selection, state glyph mapping) and a contrast test computing every text and icon token pair listed in the README against its ground.
- Out:
  - Gameplay screens, HUD layout, map, inventory, real character portraits art.

# Acceptance criteria
- AC1: Tokens in code match docs/design/kinfall-ui/tokens.json, enforced by a test.
- AC2: The six components render in the gallery in both themes and both languages with the documented motion, and with none under reduced motion.
- AC3: The contrast test passes: text 4.5:1, icons, borders and focus 3:1, as documented.
- AC4: npm run ci stays within its time budget.

# AC Traceability
- request-AC1 -> AC1, AC3. request-AC2 -> AC2.
- AC1 -> tokens test. Proof: test fails when a token value diverges.
- AC2 -> gallery route and component tests. Proof: gallery and tests in the PR.
- AC3 -> contrast test. Proof: test output.
- AC4 -> CI timings. Proof: workflow run.

# Decision framing
- Product framing: Not needed
- Architecture framing: Not needed

# Links
- Product brief(s): `prod_001_kinfall`
- Architecture decision(s): `adr_001_technical_foundations`
- Request: `req_001_give_kinfall_an_interface_design_system`
- Primary task(s): `task_002_build_the_interface_design_system`

# Priority
- Priority: High
- Rationale: Every interface change after the foundation depends on it; it touches only src/ui, so it runs in parallel with the spikes.

# Notes
- The design was approved by the operator on 2026-12-01 (second iteration, with the motion language).
- Task `task_002_build_the_interface_design_system` was finished via `logics-manager flow finish task` on 2026-12-02.

# Executions
| When | Runner | Run id | Title | State | PR | Notes |
| --- | --- | --- | --- | --- | --- | --- |


# Tasks
- `task_002_build_the_interface_design_system`
