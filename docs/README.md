# Kinhold documentation index

Kinhold is the working title of the game; Kinfall is the code name kept by the repository and its documents.

One place to find every document of the project. Each kind of knowledge has one home (see the Documentation section of the [technical foundations](../logics/architecture/adr_001_technical_foundations.md)). Documents marked *planned* do not exist yet: they are written with the first change that needs them, and this index is updated in the same change.

## Product and decisions

| Document | What it holds | State |
|---|---|---|
| [Product brief](../logics/product/prod_001_kinfall.md) | Vision, pillars, core systems, lore, vocabulary, art direction, open questions | Current |
| [Technical foundations](../logics/architecture/adr_001_technical_foundations.md) | Stack, repository layout, agent rules, tests, CI budget, localization, assets, deployment | Current |

## Art direction

| Document | What it holds | State |
|---|---|---|
| [Interface design system](design/kinfall-ui/README.md) | Tokens, motion language, first six components | Current |
| [Shape language](design/shape-language.md) | Saalmun and Lowkin grammars, Tenders, objects | Current |
| [Faction costumes](design/faction-costumes.md) | Silhouette, colour, tool and mark per faction, sensitivity rule | Current |
| [Biomes and colour script](design/biomes.md) | Four biomes, times of day, weather | Current |
| [Creatures, minor factions and peoples](design/creatures-and-peoples.md) | Bestiary in three tiers, six minor factions, the Sighborn, content rules | Current |
| [Camera and controls](design/camera-and-controls.md) | Camera ranges, mouse and keyboard, gamepad, Steam Deck, accessibility | Current |
| [Event director](design/event-director.md) | What the director injects and when, pacing, personal events, chronicle | Current |
| [Social systems](design/social.md) | Interaction verbs, templated text, recruitment, reputation, haggling | Current |
| [Characteristics](design/characteristics.md) | Attributes, skills, training by use, starting values | Current |
| [Broad plan](design/broad-plan.md) | The whole world, 32 km per side: biomes, seven major places, river, roads and the Thistlewake square, in region coordinates | Current |
| [Thistlewake plan](design/thistlewake-plan.md) | Thistlewake in the Broad, regenerated relief by zone, fourteen places with coordinates, tracks and horizon | Current |
| [Character idle and model defects](design/character-idle.md) | Relaxed idle reference, retarget method, holes, head seam, hands, slider bounds | Current |
| [Character sheet redesign](design/character-sheet-redesign.md) | Live 3D figure, slots around it, icon backpack, skills and wounds tabs | Current |
| [In-game HUD redesign](design/hud-redesign.png) | Stance bar, right-click actions, company roster, character card, non-overlapping bottom band ([source](design/hud-redesign.html)) | Current |
| [Items, medicine and prosthetics](design/items-and-medicine.md) | Weapons, armour, quality, inventory, spill artifacts, healing, prosthetics | Current |
| [Combat, version one](design/combat/combat.md) | Real-time combat in the field: stances, targets, wounds, bleeding, the first ditchdog pack, delivery slices | Current |
| [Combat targeting](design/combat/targeting.md) | How members and hostiles share out opponents, threat by damage, attack places, the ring of waiting fighters | Current |
| [Studio Combat tab](design/combat-sim/README.md) | Two camps fought out with the real combat code, overlays, readouts, batch of 50 fights; mockup and built captures | Current |
| [Studio World tab](design/world-studio.md) | The whole Broad from above with zoom, a tile readout and layers; baked map today, the generated world as `src/sim/world` lands. |
| [Inside the Closes and long-term goals](design/closes-and-long-term.md) | Partial openings, ambitions, legacy, stealth | Current |
| [Sound direction](design/sound.md) | Lowkin and Saalmun voices, main motif, adaptive music, ambience, Tender signals, interface sounds, reference tracks | Current |
| [Art direction boards](design/boards/README.md) | Standalone visual boards: mood, shape language, faction costumes, biomes | Current |
| [Concept art pipeline](../tools/concept-art/README.md) | Prompts, generation script and manifest; full-resolution images in the `art-2026-12-02` pre-release | Current |
| [README illustrations](media/) | Compressed concept art used on the project page; `icon.png` is the full icon, `icon-small.png` the simplified version for favicons and sizes under 64 px | Current |

## Work in progress

| Document | What it holds | State |
|---|---|---|
| [Feasibility request](../logics/request/req_000_prove_the_technical_feasibility_of_kinfall.md) | Why the two prototypes, and what they must prove | Current |
| [Repository foundation](../logics/backlog/item_001_lay_the_repository_foundation.md) | Tooling, CI and agent rules | Done |
| [Simulation prototype](../logics/backlog/item_002_measure_the_simulation_at_target_scale.md) | 1,000 agents, factions, long routes; result in [the simulation report](performance/simulation.md) | Done: go |
| [Rendering prototype](../logics/backlog/item_003_measure_the_rendering_at_target_scale.md) | Streamed terrain, 300 characters; result in [the rendering report](performance/rendering.md) | Done: go |
| [Design system request](../logics/request/req_001_give_kinfall_an_interface_design_system.md) and [backlog](../logics/backlog/item_004_build_the_interface_design_system.md) | Turning the design system into code | Done |
| [Roadmap](../logics/roadmap/road_001_kinhold_roadmap.md) | Milestones 0.1 to 1.0 with scope and exit signals | Current |
| [The Ford playable slice](../logics/request/req_002_build_the_ford_playable_slice.md) | Milestone 0.2: request, eight backlog items, orchestration task | Retired for Thistlewake |
| [Retired work](retired.md) | What the December 2026 cleanup removed (the Ford, combat, squad, playtest, gallery) and how to restore it | Current |
| [Logics index](../logics/INDEX.md) | Every request, backlog item and task | Generated |

## Reference

| Document | What it holds | State |
|---|---|---|
| [Code map](map.md) | Generated map of the code, one line per module with the tests beside it | Generated |
| [Headless balance reports](performance/balancing.md) | Scenario grid, targets, reports, and seed replay | Current |
| [The Ford content](content.md) | Valley data, actor routines, and seeded simulation | Current |
| [File length exceptions](file-length-exceptions.md) | Files allowed past the length rule, with the reason | Current |
| [Agent rules](../AGENTS.md) | Layer boundaries and rules for coding agents | Current |
| [Third-party assets](../THIRD_PARTY.md) | Sources and licenses of bundled assets | Current |
| [Changelog 0.1.0](../changelogs/CHANGELOGS_0_1_0.md) | What the repository foundation added | Current |

## Reference (planned)

| Document | What it will hold |
|---|---|
| `docs/performance/` | Measurements of the prototypes and the bench history |
| `docs/assets.md` | Asset pipeline, manifest, licences and generation records |
| `docs/protocol.md` | Network protocol between client and server |
| `docs/save-format.md` | Save file format and its versions |
| `docs/lore/` | World vocabulary and glossary per language |
| `logics/runbook/` | One runbook per operation: release, deploy, game server, restore a save |
| `changelogs/` | One curated file per release |
