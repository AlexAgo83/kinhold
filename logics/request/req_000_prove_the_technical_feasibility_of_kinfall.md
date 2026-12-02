## req_000_prove_the_technical_feasibility_of_kinfall - Prove the technical feasibility of Kinfall
> From version: 1.0.0
> Schema version: 1.0
> Status: Done
> Understanding: 90%
> Confidence: 85%
> Complexity: High
> Theme: Feasibility
> Reminder: Update status/understanding/confidence and linked backlog/task references when you edit this doc.
> Indicators reviewed: 2026-12-02 09:21:08

# AI Context
- Summary: (unfilled: replace before this doc is used)
- Keywords: prove, technical, feasibility, kinfall
- Use when: (unfilled: replace before this doc is used)
- Skip when: (unfilled: replace before this doc is used)

# Needs
- Know early whether the simulation can run about 1,000 agents and 5 factions with near and far levels of detail, and long routes that never get stuck.
- Know early whether the browser can render streamed terrain and about 300 animated modular characters at a playable frame rate.
- Give every later change a repository foundation that enforces the technical foundations by tests, so agents get fast, terse feedback.

# Context
- Kinfall is coded by AI agents end to end; the repository must stay token-economical and its CI fast (local validation under 60 s, CI under 5 minutes).
- The repository will become public: no host name, account, personal path or private repository name may enter files, commits or history.
- Both spikes are throwaway measurements: their code may be kept only if it already meets the foundations.
- Every figure in the product brief is a target; this request turns the two most uncertain ones into measurements.

# Acceptance criteria
- AC1: The repository foundation exists and one command runs the full local validation, identical to CI, under 60 s on an empty project.
- AC2: Spike A reports measured per-tick cost (median and p95), stuck-agent count and serialized snapshot size for 1,000 agents and 5 factions, with a determinism check.
- AC3: Spike B reports measured frame times (median and p95), draw calls and mesh counts for streamed terrain and 300 animated characters.
- AC4: The measurements are recorded in docs/performance.md with a go, adjust or no-go conclusion for each target of the product brief.

# Definition of Ready (DoR)
- [x] Problem statement is explicit and user impact is clear.
- [x] Scope boundaries (in/out) are explicit.
- [x] Acceptance criteria are testable.
- [x] Dependencies and known risks are listed.

# Companion docs
- Product brief(s): `prod_002_prove_the_technical_feasibility_of_kinfall`
- Architecture decision(s): (none yet)

# References
- logics/product/prod_001_kinfall.md
- logics/architecture/adr_001_technical_foundations.md

# Backlog
- `item_001_lay_the_repository_foundation`
- `item_002_measure_the_simulation_at_target_scale`
- `item_003_measure_the_rendering_at_target_scale`

# Executions
| When | Runner | Run id | Title | State | PR | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| 2026-12-02T08:22:49.095114+00:00 | operator | gpu-run | Record the integrated GPU run | merged | https://github.com/AlexAgo83/kinhold/pull/14 |  |
| 2026-12-02T08:22:48.541088+00:00 | jarvis | M-1232 | Measure the rendering at target scale | merged | https://github.com/AlexAgo83/kinhold/pull/8 |  |
| 2026-12-02T08:22:47.956529+00:00 | jarvis | M-1231 | Measure the simulation at target scale | merged | https://github.com/AlexAgo83/kinhold/pull/7 |  |
| 2026-12-02T08:22:47.440310+00:00 | jarvis | M-1229 | Lay the repository foundation | merged | https://github.com/AlexAgo83/kinhold/pull/2 |  |

