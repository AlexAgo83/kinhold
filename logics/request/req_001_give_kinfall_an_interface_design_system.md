## req_001_give_kinfall_an_interface_design_system - Give Kinfall an interface design system
> From version: 1.0.0
> Schema version: 1.0
> Status: Done
> Understanding: 90%
> Confidence: 85%
> Complexity: Medium
> Theme: Interface
> Reminder: Update status/understanding/confidence and linked backlog/task references when you edit this doc.
> Indicators reviewed: 2026-12-02 02:30:20

# AI Context
- Summary: The approved interface reference in docs/design/kinfall-ui becomes the code every screen is built from.
- Keywords: design system, tokens, motion, components
- Use when: planning interface work.
- Skip when: simulation, networking or rendering work.

# Needs
- Every interface element is built from one design system, in code, so agents never invent their own controls.
- The interface must feel alive: the motion language is part of the system, not decoration added later.

# Context
- The operator approved the reference on 2026-12-01: parchment and ink with paper material, spill teal reserved for what leaks from the Closes, and an ink-and-paper motion language.
- The reference lives in docs/design/kinfall-ui (README, tokens.json, components.css, one preview and README per component).

# Acceptance criteria
- AC1: Tokens, motion variables and the six first components exist in code and match the reference, enforced by tests.
- AC2: A development gallery shows every component in both themes and both languages, animated, and still complete under reduced motion.

# Definition of Ready (DoR)
- [x] Problem statement is explicit and user impact is clear.
- [x] Scope boundaries (in/out) are explicit.
- [x] Acceptance criteria are testable.
- [x] Dependencies and known risks are listed: depends on item_001 (repository foundation).

# Companion docs
- Product brief(s): `prod_001_kinfall`
- Architecture decision(s): `adr_001_technical_foundations`

# References
- `docs/design/kinfall-ui/README.md`

# Backlog
- `item_004_build_the_interface_design_system`

# Executions
| When | Runner | Run id | Title | State | PR | Notes |
| --- | --- | --- | --- | --- | --- | --- |
