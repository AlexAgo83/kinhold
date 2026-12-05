## item_012_localise_messages_with_fluent_and_ship_a_playtest_build - Localise messages with Fluent and ship a playtest build
> From version: 0.1.0
> Schema version: 1.0
> Status: Obsolete
> Understanding: 90%
> Confidence: 85%
> Progress: 100%
> Complexity: Medium
> Theme: The Ford
> Reminder: Update status/understanding/confidence/progress and linked request/task references when you edit this doc.
> Indicators reviewed: 2026-12-05 16:34:28
> Owner: Codex

# AI Context
- Summary: Add bilingual Fluent narration and a private, versioned playtest with consented telemetry and retellings.
- Keywords: localise, messages, fluent, ship, playtest, build
- Use when: Changing the playtest build, its privacy flow, or simulation narration.
- Skip when: Working on public distribution, Steam, or new simulation mechanics.

# Problem
- Event messages need gender and plural rules in French, and playtesters need a build and consented telemetry.

# Scope
- In:
  - Fluent files for English and French for every message built from simulation events, with a parity test.
  - Consent screen with three equal choices; the playtest event list from the technical foundations; nothing sent before consent; EU hosting configured by environment variables only.
  - A private playtest build deployed on Render from a release, reachable by link, with the version shown in game.
  - A short playtest protocol in docs: three rounds of five to eight people, a recorded retelling right after the session, a message 48 hours later.
  - Recruitment (operator decision, 2026-12-02): round 1 from the operator's circle (two thirds genre fans, one third not, English and French), round 2 from communities that allow playtest requests, round 3 new strangers plus two or three round-1 testers; two observed screen-share sessions per round; credits and a key at release as thanks.
  - An end-of-session retelling screen (text or a voice note of up to two minutes) and a 48-hour follow-up link, stored by the build's own server in the EU for 90 days, sent only after consent, with an export script per round.
- Out:
  - Steam build, public demo.

# Acceptance criteria
- AC4: A network trace before consent shows no analytics request, and the build opens from its link.

# Delivery and open follow-ups
- Implementation and local proof are in the repository. See [the playtest protocol](../../docs/playtest.md) and the Chromium smoke tests for the invite gate, consent, recorded voice, and a follow-up in a fresh browser.
- After publication, confirm required GitHub Actions on the release commit, publish the release, deploy that commit to Render Frankfurt, and open the real invite link. Capture a deployed pre-consent network trace and verify microphone permissions, the displayed release, and storage and snapshot expiry. AC4 remains open until the deployed link and trace are verified.
- Recruit and observe three rounds, send 48-hour reminders, collect the retellings, and evaluate the milestone exit signals. Review both languages end to end and measure the release build on a representative integrated GPU.

# AC Traceability
- request-AC3 -> This backlog slice. Proof: AC4: A network trace before consent shows no analytics request, and the build opens from its link.
- request-AC4 -> This backlog slice. Proof: AC4: A network trace before consent shows no analytics request, and the build opens from its link.
- request-AC5 -> This backlog slice. Proof: AC4: A network trace before consent shows no analytics request, and the build opens from its link.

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

# Executions
| When | Runner | Run id | Title | State | PR | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| 2026-12-02T18:59:15.997380+00:00 | jarvis | 33bc5764fe | Kinhold M1 : Fluent et build de test privé | merged | https://github.com/AlexAgo83/kinhold/pull/45 | Merge SHA: bc1e24e22f7650a1d052cdac4622afb4096f6a3f |

# Notes
- Withdrawn as Obsolete on 2026-12-05: The Ford slice was retired in PR #71; Thistlewake, the creator and the studio carry the game forward.
