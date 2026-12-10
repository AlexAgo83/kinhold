## road_001_kinhold_roadmap - Kinhold roadmap
> Date: 2026-12-02
> Status: Active
> Related product: `prod_001_kinfall`, `prod_004_build_the_first_living_region_and_the_game_shell`
> Related request: `req_000_prove_the_technical_feasibility_of_kinfall`, `req_001_give_kinfall_an_interface_design_system`, `req_002_build_the_ford_playable_slice`, `req_005_give_npcs_a_life_from_the_campfire_to_society`
> Reminder: Update status, milestone scope, linked refs, risks, and success signals when you edit this doc.
> Indicators reviewed: 2026-12-10 15:33:22

# AI Context
- Summary: The ordered milestones from foundations to release; each opens when the previous one meets its exit signal.
- Keywords: roadmap, milestones, the ford, co-op, company, world, demo, early access
- Use when: Choosing what to build next or scoping a milestone's request.
- Skip when: You need execution details for a single backlog item or task.

# Summary
Kinhold (code name Kinfall) is built fun first, co-op early, scale after. There are no dates: a milestone opens when the previous one meets its exit signal. Version labels are planning targets, not release promises.

# Milestones
## 0.1 - Foundations
- Goal: A repository agents can work in safely, an interface design system in code, and measured feasibility of the simulation and rendering targets.
- Scope: repository foundation (`item_001`, done), interface design system (`item_004`), simulation prototype (`item_002`), rendering prototype (`item_003`), the rename to Kinhold.
- Exit signal: both prototypes report measured numbers with a go, adjust or no-go conclusion; the design system gallery runs in both themes and languages.
- State: done on 2026-12-02. Simulation go (1.1 ms per tick at p95 for 1,000 agents), rendering go (9.0 ms per frame at p95 on an integrated GPU), design system merged, repository renamed to Kinhold.

## 0.2 - The first living region
- Goal: Prove the game is fun before scaling it: a living region where systems collide and players retell stories. The scripted Ford slice that opened this milestone was retired for this region (`prod_004`); its simulation and render code carry on.
- Scope: the game shell (main screen, saves, settings, Studio, character creator); the Thistlewake region on eroded terrain with its river; a company led in direct and group control; survival (hunger, fatigue, morale, foraging, cooking, rest, healing); combat with wounds by body part, parry, dodge, morale and orders; loot in a grid inventory; wolves, raiders and deer; then NPC life from the bottom up (`req_005`, `docs/design/npc-life.md`): one NPC who survives, camps and trades, and a history run before play from which the city, bandits and factions grow; talking to people; English and French; a private playtest build.
- State (2026-12-10): the shell, the region, survival, combat, loot and hunting play on main. Nobody lives in the region yet: no city, no daily life, no talking to people, no factions. Next: NPC life, step 1 (`req_005`). The city and the factions now come from simulated history, which makes that history run a prerequisite of the city.
- Exit signal: three rounds of private playtests; at least 60% of testers retell an unprompted story with a named character and a cause; at least 70% can explain a bond or grudge; median voluntary session of 25 minutes or more.

## 0.3 - Co-op
- Goal: Two to four players in the first region on one authoritative server.
- Scope: Node game server behind the tunnel, shared clock and pause budget, ownership of characters, reconnection, absent players' characters following standing rules.
- Exit signal: a four-player session with no desync and under 2 KB/s per client for combat events.

## 0.4 - The company
- Goal: Grow from a squad to a company in all of Thistlewake.
- Scope: camp then outpost, economy, wages, caravans, recruitment, reputation, minor factions, items, medicine and prosthetics.
- Exit signal: the first-version targets of the economy and items designs are met in simulation and playtests.

## 0.5 - The world
- Goal: The immense, living world.
- Scope: streamed world at scale, far simulation of factions, the Ochre Steps, Tenders, Sighs, spill, the Sighborn, minimal stealth.
- Exit signal: 1,000 agents within the tick budget and long routes without stuck agents in the live game.

## 0.6 - Public demo
- Goal: A free demo and a Steam page that build an audience.
- Scope: Electron build, platform layer, versioned saves, the demo up to the bridge toll with a save that carries over, Steam page and AI disclosure; the full accessibility set; minimum and recommended hardware confirmed by measurement and published on the store page; the Steamworks seller is a French micro-entreprise registered when the Steam page opens (free, nothing earlier), an EU privacy review.
- Exit signal: the demo is ready for a Steam Next Fest.

## 0.7 - Early Access
- Goal: A paid Early Access on Steam.
- Scope: Saltmeadow and the first partial opening of a Close, Lanternfell, data mods, director presets, legacy; reconsider a company (SASU or EURL) in place of the micro-entreprise if revenue justifies it.
- Exit signal: refunds under 8% after the first month.

## 1.0 - Release
- Goal: The complete game.
- Scope: Steam Deck verification, the remaining biomes and content, Steam Workshop.
- Exit signal: decided at the end of Early Access.

# Parallel tracks
## Art production
- Goal: Replace placeholder art with the Sunlit Ruin look at final quality, within the rendering budget.
- Opens: after the playtests of 0.2, alongside 0.3 and 0.4. Before that track, the interim dressing uses CC0 animated characters, faction cloth patterns and landmark models with the prototype lighting and grass. See [the interim art notes](../../docs/design/art.md).
- Scope: a character pipeline generated in 3D from the illustrations, retouched and rigged (operator decision, 2026-12-03), the Lowkin and Saalmun shape language, faction costumes with the sensitivity rule, Thistlewake terrain, props and building kits, a core animation set, provenance recorded in THIRD_PARTY.md.
- Exit signal: the first region re-dressed at final quality with the default preset within its frame budget, and every asset with a recorded source and licence.

## Content viewers
- Goal: Let the operator and agents review every model, sound and track in the browser without launching the game.
- Opens: with the interim dressing, before the first final asset is accepted.
- Scope: development-only pages like the interface gallery. A model viewer (orbit camera, the scene lighting and its four times of day, animations, LOD levels, faction tint masks, triangle count and texel density checks, the 50 metre silhouette test). A sound and music viewer (play every track and effect, loop points, layered ambiences per biome and time of day, volume and ducking, waveform and loudness). Both read the asset manifests and show each asset's source and licence.
- State: the development model viewer opens every model in the manifest and shows the shared lighting, clips, faction patterns, triangle counts and provenance. The oak LOD has a separate entry. The 50 metre silhouette and texel density checks and the audio viewer remain planned.
- Exit signal: every asset in the repository opens in its viewer, and a new asset is reviewed there before it is merged.

# Sequencing
- Deliver milestones in ascending order. Fun first (0.2), co-op early (0.3) before many systems depend on single-player assumptions, scale after.
- 0.2 starts as soon as 0.1 is conclusive; an "adjust" result from a prototype adjusts the scope of 0.2 instead of blocking it, a "no-go" stops and returns to design.

# Risks
- Scope drift: every milestone keeps a measurable exit signal.
- The rendering prototype was measured on an integrated GPU only (go); retest with production character materials and on a discrete GPU before a performance claim.

# References
- Product brief(s): `prod_001_kinfall`, `prod_004_build_the_first_living_region_and_the_game_shell`
- Request(s): `req_000_prove_the_technical_feasibility_of_kinfall`, `req_001_give_kinfall_an_interface_design_system`, `req_002_build_the_ford_playable_slice`, `req_005_give_npcs_a_life_from_the_campfire_to_society`, `req_005_give_npcs_a_life_from_the_campfire_to_society`
- Backlog item(s): `item_001_lay_the_repository_foundation`, `item_002_measure_the_simulation_at_target_scale`, `item_003_measure_the_rendering_at_target_scale`, `item_004_build_the_interface_design_system`
- Task(s): `task_001_orchestrate_the_kinfall_feasibility_spikes`, `task_002_build_the_interface_design_system`

# Notes
- Status changed to Active on 2026-12-02: Milestone 0.1 met its exit signal on 2026-12-02; 0.2 in development
