## prod_001_kinfall - Kinfall
> Date: 2026-12-01
> Status: Proposed
> Related request: (none yet)
> Related backlog: (none yet)
> Related task: (none yet)
> Related architecture: (none yet)
> Reminder: Update status, linked refs, scope, decisions, success signals, and open questions when you edit this doc.
> Indicators reviewed: 2026-12-01 22:18:47

# Overview
Kinfall (code name) is an open-world squad sandbox RPG in 3D for 1 to 4 players. The player starts with nothing in a huge, harsh world that does not revolve around them. There is no chosen hero: a small squad of survivors whose members remember what happened to them grows, possibly, into a company that weighs on living factions. Every faction is defined by one question nobody can answer: what lies behind the Seals, and should they be opened?

The target player likes emergent stories, harsh systems and immensity, and accepts that failure is part of the story.

```mermaid
%% logics-kind: product
%% logics-signature: product|kinfall|generated
flowchart TD
    Survive[Survive as a small squad] --> Bonds[Members remember and bond]
    Bonds --> Grow[Grow into a company]
    Grow --> Factions[Weigh on living factions]
    Factions --> Seals[Take a side on the Seals]
    Seals --> World[The world changes, with or without the players]
    World --> Survive
```

# Pillars
- **Intimate survival.** A squad of 3 to 6 survivors in a hostile region. Each character remembers who saved them, who abandoned them and who they saw die. Bonds and grudges drive desertions, betrayals and revenge.
- **The company.** Starting from nothing, the players build a company that ends up weighing on living factions: wars, famines and the fall of cities happen whether the players are there or not. From mercenary to kingmaker.
- **The Sealed Inheritance.** An advanced civilization did not vanish: it sealed itself inside its cities. Nobody knows whether its people are dead, asleep or elsewhere. Outside, the descendants of their servants live poorly. The game never gives the final answer.

# Lore and tone
- Rustic post-collapse with a light science-fiction layer: a world that was advanced and fell. Technology is rare, half understood and valuable; no laser guns everywhere.
- Bright and varied landscapes. Not marine, not orbital or futuristic, not dark and grey.
- Sealed cities are geographic and political poles. Around them patrol automatic defenses; from them leak artifacts (a prosthesis, a tool, an imperfect weapon) and unexplained phenomena that feed cults.
- Faction stances, which can shift during a game: Keepers (keep it closed), Openers (open at any cost), Plunderers (exploit what leaks), and the Indifferent, often crushed between the others.
- Players can investigate, change sides or try to open a Seal. A partial opening changes a region without ever revealing the ultimate answer. Co-op players may disagree.
- Giant migrating creatures ("colossi") are kept as an idea for one biome.

# World
- Hybrid generation: relief, biomes and resources come from a seed; landmarks (towns, ruins, lairs, sealed cities) are handmade modules placed by rules. Each game has its own map.
- Immense by design: the architecture targets more than 1,000 km². The world is continuous and streamed by region, with no loading screens, and uses a floating origin.
- The world grows over time: new regions are added at the frontiers from the same seed without breaking existing saves. The save format must plan for it from the start.
- Size is cheap with generation; emptiness is the cost. Start with one or two dense regions, then expand.
- Factions have needs (food, territory, grudges) and take decisions (raids, alliances, trade) even far from the players. Named NPCs are born, rise and die, and their death changes the world. Battles leave ruins; roads appear through use.
- Pathfinding is hierarchical from day one (region graph, then local navmesh): long-distance pathing is the genre's most criticized flaw.

# Multiplayer and time
- Solo and co-op for 2 to 4 players. A self-hosted server is acceptable.
- The simulation always runs in a server, local in a worker for solo play. Multiplayer is a day-one architectural decision, not a later addition.
- An authoritative server sends each client only what happens around it.
- Time is shared. The effective speed is the lowest one requested by the players; pause and acceleration follow rules (time limits, votes, host override).

# Simulation and rendering
- Simulation levels of detail: full simulation in bubbles around the players (a few hundred agents), abstract and statistical resolution elsewhere (factions, caravans, wars).
- 3D with moderate realism: neither grimy nor too low-poly, low-poly wherever it does not show. The genre needs enough realism to read wounds, equipment and fatigue.
- One skeleton for every humanoid so that all animations are shared. Characters are modular patchworks (body, head, clothes, armor, limbs), which also enables limb loss and prostheses.
- Candidate sources: Quaternius Universal Base Characters and Universal Animation Library (CC0) as the skeleton and animation standard; Microsoft Rocketbox (MIT) and Blender Studio Human Base Meshes (CC0) as material for realism. Licenses must be read in full before any asset is committed.
- Characters need levels of detail (about 8k triangles close, about 1k far) and baked vertex-animation textures for crowds.
- Candidate stack: TypeScript and Babylon.js, like strainworks and city-jump, in the browser first. To confirm by the feasibility spikes.

# Core systems
## Character memory and bonds
- Only squad members keep a full memory. Short-term memory holds 8 to 12 events that fade over in-game days; intense events are promoted to long-term memory, whose weight fades slowly but never disappears. Repeated similar events stack with diminishing returns.
- A memory records the event type, who acted, who was affected, when, its valence and intensity, and whether it was witnessed or told.
- Opinion between two characters is the faded sum of their shared memories, cached and recomputed only when an event happens.
- Other NPCs keep no memory log: only an opinion of the players' faction and a notable flag. Their past is written when they join the squad.
- One global event log feeds pattern queries that pick out stories (a rescue, then a later betrayal of the rescuer).
- Memories never trigger scripts. They feed four values: courage, obedience, loyalty and protectiveness toward a given person.
- No arbitrary loss of control: a refusal always gives its reason and an alternative, and the player can overrule it at a cost in opinion. Desertion is announced one or two scenes ahead. After a breakdown, a relief period prevents spirals, and positive breakthroughs mirror negative ones.
- Shown as bond icons on portraits with the top three memories in plain words, a chronicle per character, and campfire lines that recall shared memories. Levels (calm, shaken, breaking) are shown, never formulas.

## Squad control
- Three layers on one set of controls: direct control of a selected character; groups (Ctrl+number) with orders on function keys; standing if-then rules per group, plus roles and work priorities outside combat. Past about 50 units, the group is what the player commands.
- Real time with pause. During a pause, players queue one main action per character; all queued actions run together on resume.

## Co-op
- Each character has one owner and can be handed to another player outside combat. Base and stores are shared, with per-player permissions (dismantle, take from storage, dismiss a member).
- Major choices go to a vote with a timeout, then fall back to the company leader.
- An absent player's characters follow their group rules and the nearest player; only the host can reassign them. Nobody is ever locked into a party.
- One shared clock: the effective speed is the lowest requested. Each player has a recharging budget of tactical pauses. A player lagging on the network catches up instead of slowing everyone.

## Progression
- Experience only comes from real challenge and real risk: difficulty relative to the character's skill, with nearly nothing below half of it, and a fraction when nothing is at stake. Toughness grows from wounds taken while still fighting, not while down.
- A learning budget per in-game day: full rate up to a cap, then a fraction. Accelerating time shortens the wait, it never multiplies gains, which keeps co-op fair.
- Safe practice (dummies, sparring, books) stops at apprentice level; books multiply learning over a narrow band.
- Mentors in the squad give a nightly bonus up to their own level minus a margin, so veterans are worth keeping alive.
- Skills above expert decay slowly when unused, with a floor; low levels never decay.
- Scars and milestones (a lost limb, a near death, a hundred fights) grant traits that change how a character plays, not percentages.
- A harsh but short early game: a meaningful gain every one or two in-game days during the first ten days.

## Failure and death
- Failure ladder: knocked out, looted or left behind, captured (prison or forced labor), maimed (a specific limb, with an upgradeable prosthesis), dead. Death mostly comes when nobody intervenes or after a second defeat.
- Recovery always exists: escape through skill, rescue by the squad or a faction, ransom, or the end of a labor term. Captors are named and remember the squad, which makes revenge a goal.
- No death spiral: event pressure follows wealth and recent losses and eases after a defeat; freed captives and the poor are cheap recruits; a short protective window follows a defeat.
- Game over only when nobody is left alive or captive; the same world can then continue with a new character, keeping graves and enemies.
- Co-op: a captured player plays the escape, never a blank screen; a player with no squad left takes over a recruit near the others; a player who falls behind learns faster until caught up.
- Free saves by default, an Ironman modifier, and separate settings for limb loss, captivity and death on downing, locked by the host in co-op and shown in the lobby.
- Content framing: forced labor, never slavery tied to a people; no sexual content; captives are never a currency; systems are shown, not gore; a content notice at world creation and accurate content declarations for stores and ratings.

# Goals
- Prove early that the simulation and the rendering are technically feasible at the target scale.
- Stories emerge from systems, failures and character memory, not from a script.
- The world feels alive and immense, and keeps moving without the players.
- Fix what players criticize in the genre: pathfinding, readable UI, loading times, empty stretches.

# Non-goals
- A scripted main story or a final answer about the Seals.
- Recreating an existing game: no name, world, character, faction or art from another game is used. Only genre mechanics are shared.
- A generational or lineage mode (rejected direction).
- More than 4 players, competitive multiplayer or an MMO.
- A business model before the core loop is proven fun.

# Scope and guardrails
- In: vision, pillars, lore direction, world model, multiplayer and time model, simulation and rendering targets, and the two feasibility spikes.
- Out: production content, final art direction, final name, store presence.
- Spike A, simulation (headless): about 1,000 agents and 5 factions, near and far simulation levels, long-distance hierarchical pathfinding; measure the cost per tick.
- Spike B, rendering: about 4 km² of streamed terrain and about 300 animated modular characters; measure frames per second on a high-end desktop GPU and on a modest machine.
- Networking comes third, once spike A holds.
- Every figure in this brief is a target to validate, not a measurement.

# Key product decisions
- Code name Kinfall. The final title will probably be English or close to it; a trademark search (Steam, INPI, EUIPO) is required before any public name.
- Pillars 1 and 2 are the base; the Sealed Inheritance is the lore.
- Co-op for up to 4 players with shared, controllable time; simulation server always present.
- Hybrid, seed-based world, immense and extensible.
- Shared humanoid skeleton and modular characters.

# Open questions
- The minute-by-minute, hour-by-hour and ten-hour game loop.
- Art direction details: palette per region, lighting, UI style.
- Origin of the Seals, names and vocabulary of the world.
- Browser versus native once the spikes are measured.
- Server hosting for co-op games.

# Success signals
- Spike A runs 1,000 agents with near and far simulation within its tick budget, and long routes do not get stuck.
- Spike B holds a playable frame rate with 300 animated characters on streamed terrain.
- A first playable slice produces stories the testers retell without prompting.

# References
- Product back-reference: (none yet)
- Task back-reference: (none yet)
