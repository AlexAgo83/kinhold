## prod_001_kinfall - Kinfall
> Date: 2026-12-01
> Status: Proposed
> Related request: (none yet)
> Related backlog: (none yet)
> Related task: (none yet)
> Related architecture: (none yet)
> Reminder: Update status, linked refs, scope, decisions, success signals, and open questions when you edit this doc.
> Indicators reviewed: 2026-12-03 01:34:00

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
- Writing tone (operator decision, 2026-12-02): warm and melancholic with a touch of dry humour. People stick together in the ruins; the writing never mocks misfortune, but characters have wit. Example: "Brann carried Iva for two leagues. He says it was for the pack."
- Sealed cities are geographic and political poles. Around them patrol automatic defenses; from them leak artifacts (a prosthesis, a tool, an imperfect weapon) and unexplained phenomena that feed cults.
- Faction stances, which can shift during a game: Keepers (keep it closed), Openers (open at any cost), Plunderers (exploit what leaks), and the Indifferent, often crushed between the others.
- Players can investigate, change sides or try to open a Seal. A partial opening changes a region without ever revealing the ultimate answer. Co-op players may disagree.
- Giant migrating creatures ("colossi") are kept as an idea for one biome.

# Origin of the Seals
- The game never confirms an origin. Every lore source has an author with a motive (a faction, a trader, a child), every clue supports at least two readings, and factions disagree even on the calendar. The ancestors are shown through what they did, never through their thoughts.
- Three hypotheses circulate, each with evidence for and against:
  - **The Refuge** (the Latch's creed): the ancestors shut themselves in to escape something from outside (a sickness, a fire from the sky, or the people outside). For: the Tenders face outward and spill causes sickness. Against: a mural shows the doors being locked from the outside, and some Tenders guard the inside of the gates.
  - **The Abandonment** (the Prisers' creed): the ancestors sleep or left, and what lies inside belongs to their servants' heirs. For: servant ledgers name families still alive, and some Seals answer to certain bloodlines. Against: the same ledgers list those families as punished, and some Seals violently reject their "heirs".
  - **The Prison** (the Gleaners' and the Furrow's rumor): the servants rose and walled their masters in. For: the gate mechanisms are cruder and later than the walls, and songs celebrate a "shutting day". Against: Tender logs record the ancestors calmly ordering the seal, and other songs mourn the same day.

# Vocabulary
- Two registers. Outside speech uses plain, earthy English words of one or two syllables. Ancestor speech is a small root language seen only on inscriptions near the Seals: sounds s, l, m, n, k, th and long vowels (aa, u, e); roots *saal* (whole, shut), *mun* (within), *keth* (to tend), *vaar* (to go away), plural *-en*; no apostrophes. Outsiders bend ancestor words into familiar English, and that bending is itself a clue.
- Working terms (all subject to a trademark and collision check before any public use):
  - Ancestors: *Saalmun* on inscriptions, "Sallows" outside.
  - Sealed cities: **Closes** ("the Close of Ammer").
  - People outside: **Lowkin**.
  - Factions: **the Latch** (keep it shut), **Prisers** (open it), **Gleaners** (exploit what leaks), **the Furrow** (the indifferent).
  - Artifacts: **spill**. Automatic guardians: **Tenders**. Phenomena: **Sighs** ("a Sigh came off the Close").
  - Colossi: **Wanderhills**. The world: **the Broad**. Calendar: **Shut-years**, which the Prisers count from a different event. Currency: **tallies** (notched tokens).
  - Places: Ochre Steps, Lanternfell, Saltmeadow, Thistlewake.
- Words to avoid because other works own them: Vault, Guardian, Zone, Anomaly, Forerunner, Hollow, Tarnished.

# Art direction: Sunlit Ruin
- Painterly stylized realism: warm, airy countryside under huge skies, with pale Closes and rusted Tenders standing in it like megaliths. Realistic proportions, simplified surfaces; light does the work.
- Base palette: sky #9CC8E0, meadow #8DB255, ochre #D9A55B, terracotta #B5603F, spill teal #3E8C8A (spill and Sighs are the only saturated teal in the world). Each biome shifts it through its own color grading.
- Lighting: gradient sky, strong distance fog tinted by the sky, one color lookup table per biome blended at borders, warm sun against cool shadows.
- Characters: shared-skeleton bases with simple PBR; gear in one texture atlas with faction tint masks; wounds, bandages and dirt as decals; fatigue shown through posture and slower animation; a light outline fading with distance keeps silhouettes readable far away.
- Terrain and vegetation: planar-projected terrain, vertex-colored grass cards, impostors for distant forests. Full-screen effects (outlines, light shafts) are quality options for capable machines.
- Interface: parchment and ink, teal reserved for spill.
- Shape language (detail in `docs/design/shape-language.md`): Saalmun works are single gestures (monolithic, perfect curves, one moon-arch module, inhuman scale, pale and silent, a hair-thin spill seam); Lowkin works are a thousand pieces (lashed wood, canvas, rope and rust, angular, human scale, reusing Saalmun fragments). Teal belongs to the Saalmun; no screens, neon or chrome anywhere.
- Tenders share the Saalmun ceramic and arc joints, move slowly and strike fast, and show their state through one teal sensor (idle pulse, alert sweep, hostile steady light). Three first kinds: Watcher (tripod lookout), Warden (low shell that blocks passages), Shepherd (rolling ring that guides and repairs).
- Faction costumes (detail in `docs/design/faction-costumes.md`): a faction reads from 50 m by head shape, one dominant colour and the tool carried. The Latch: deep rounded cowl (never pointed), oatmeal linen with a rust-red stole (never all white), rusted iron, a hooked pole. Prisers: wide diagonal silhouette, ochre and soot, a pry bar. Gleaners: hunched, dust grey with salvaged Tender plates (the only teal on people), a salvage hook. The Furrow: wide-brimmed hat, meadow green and straw, a hoe.
- Biomes and colour script (detail in `docs/design/biomes.md`): Thistlewake (temperate grassland and river, the starting area), Ochre Steps (terraced canyons, dry heat), Saltmeadow (salt flats, glare and mirages, a Close in sight), Lanternfell (cool highlands and a lantern town). Each has four gradings (dawn, noon, dusk, night); nights are blue and readable, never black. Weather changes play: showers cover noise, dust wind limits view to about 30 m, mirages double silhouettes, fog hides everything but lanterns.
- Generated 3D covers characters, props and ruins (operator decision, 2026-12-03, replacing "props and ruins only"): generated from the project's own illustrations on paid tiers whose terms allow commercial use, with the terms archived on each generation date, then retouched, retopologized to the shared texel density and rigged; animations come from sources whose licence allows commercial use. No low-poly look: the target is the illustrations. Player-visible generated content is declared where stores require it.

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
- Candidate stack: TypeScript and Babylon.js, in the browser first. To confirm by the feasibility spikes.

# Core systems
## Character memory and bonds
- Every company member keeps a full memory, bounded per member so a company of 100 or more stays within the simulation budget. Short-term memory holds 8 to 12 events that fade over in-game days; intense events are promoted to long-term memory, whose weight fades slowly but never disappears. Repeated similar events stack with diminishing returns.
- A memory records the event type, who acted, who was affected, when, its valence and intensity, and whether it was witnessed or told.
- Opinion between two characters is the faded sum of their shared memories, cached and recomputed only when an event happens.
- Other NPCs keep no memory log: only an opinion of the players' faction and a notable flag. Their past is written when they join the squad.
- One global event log feeds pattern queries that pick out stories (a rescue, then a later betrayal of the rescuer).
- Memories never trigger scripts. They feed four values: courage, obedience, loyalty and protectiveness toward a given person.
- No arbitrary loss of control: a refusal always gives its reason and an alternative, and the player can overrule it at a cost in opinion. Desertion is announced one or two scenes ahead. After a breakdown, a relief period prevents spirals, and positive breakthroughs mirror negative ones.
- Shown as bond icons on portraits with the top three memories in plain words, a chronicle per character, and campfire lines that recall shared memories. Levels (calm, shaken, breaking) are shown, never formulas.

## No designated character
- No designated character (operator decision, 2026-12-03, replacing the name-bearer of 2026-12-02): every member is equal, the player selects whoever they want, nobody is steered directly with the keys, and the chronicle tells the company's story. The company is named at creation.
- Starting characters (operator decision, 2026-12-02): generated from the chosen start, then touched up. Each survivor gets a name, an age, an origin, two traits and a one-line past ("lost her boat at the ferry"). The player can reroll, rename and adjust appearance (face, build, hair) but assigns no points: skills come from the past, the rest is earned in play.

## Squad control
- The genre's standard controls (operator decision, 2026-12-03): left click selects or box-selects, right click moves or attacks, right click on a place or a person opens a short menu of what can be done there, and less common orders (stance, guard, rally, retreat) sit on a panel shown with the selection. Groups (Ctrl+number), standing if-then rules per group, roles and work priorities come on top. Past about 50 units, the group is what the player commands.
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
- Ageing (operator decision, 2026-12-02): characters age slowly; a year lasts about 20 hours of real play (about 150 in-game days of eight minutes). With age they gain wisdom traits and lose some vigour, then retire around 60 to 70 and become camp mentors or veterans other companies can recruit. No children and no romance: new blood comes from recruitment and apprenticeship, which feeds the legacy without family management.
- Seasons (operator decision, 2026-12-02): four seasons of about 37 in-game days, each biome with its own cycle; they drive harvests and food stores, weather and roads, migrations and the hunger behind raids. Detail in `docs/design/biomes.md`. Not in The Ford slice.

## Failure and death
- Failure ladder: knocked out, looted or left behind, captured (prison or forced labor), maimed (a specific limb, with an upgradeable prosthesis), dead. Death mostly comes when nobody intervenes or after a second defeat.
- Recovery always exists: escape through skill, rescue by the squad or a faction, ransom, or the end of a labor term. Captors are named and remember the squad, which makes revenge a goal.
- No death spiral: event pressure follows wealth and recent losses and eases after a defeat; freed captives and the poor are cheap recruits; a short protective window follows a defeat.
- Prisoners taken by the company (operator decision, 2026-12-02): release them, recruit them (cheap recruits who keep a grudge for a while), return them to their faction for a ransom negotiated with that faction, or hand wanted ones to a town for the bounty. Never sold, never put to forced labour. Each choice is remembered by the prisoner and their faction.
- Game over only when nobody is left alive or captive; the same world can then continue with a new character, keeping graves and enemies.
- Co-op: a captured player plays the escape, never a blank screen; a player with no squad left takes over a recruit near the others; a player who falls behind learns faster until caught up.
- Saves (operator decision, 2026-12-02): chosen at world creation. The default is one continuous autosave with no rollback, so stories keep their weight; free saving and reloading is a world setting for players who want to experiment. Separate settings cover limb loss, captivity and death on downing; in co-op the host locks them all and the lobby shows them.
- Content framing: forced labor, never slavery tied to a people; no sexual content; captives are never sold or traded as goods; systems are shown, not gore; a content notice at world creation and accurate content declarations for stores and ratings.

## Combat
- A fight runs: contact, a telegraph window of one to two seconds, clashes, morale checks, then break, surrender or pursuit, then an aftermath (bodies, captives, loot, and the memories each character keeps). Fights last 30 to 120 seconds of game time. Players win mostly through what they set up before contact, then through two to four well-timed interventions.
- Player levers, each with a visible effect: position (flank and rear bonuses, high ground, chokepoints); a stance per group (aggressive, hold, guard an ally, skirmish) with fixed, documented effects; a focus target with its predicted outcome ("about two clashes to break an arm"); timing of retreat and rally, tied to the standing rules; spill use; and a demand to surrender.
- Resolution on the server tick: each agent runs a cheap state machine (idle, approach, wind-up, strike, recover, stagger, down) and a clash is resolved only when a strike lands, never every tick. Skill, stance and flank give a miss, block, glance, hit or critical; a hit picks a limb from a weighted table and armour reduces one damage value. Integer maths and a seeded per-fight generator keep it deterministic and replayable. Far from every player, groups resolve with one aggregate roll per second.
- Three damage types with no conversion between them: cut (bleeding, stopped by plate), blunt (fractures and stun, passes through armour), pierce (ranged and spill weapons, ignores some cover). Each limb has one value with three thresholds: bruised, broken (the limb stops working: a broken arm drops the weapon, a broken leg means crawling) and destroyed (the prosthesis path). Blood loss and head blows lead to being down, which feeds the failure ladder.
- Morale: one resolve value per agent, moved by labelled events (an ally down, the leader down, flanked, outnumbered two to one, a kill, the leader nearby) and set by each character's memory. Thresholds: shaken (penalties), breaking (falls back), rout (flees), or yield (drops the weapon) when fleeing is impossible. A rout spreads within 10 m; with their leader down, routing units cannot rally. Yielded and downed enemies can be captured, and the company's own people may yield too.
- Ranged combat shows its hit chance; cover is half or full; friendly fire happens only in a narrow cone near allies. Ammunition is limited, reloads are long enough for melee to close the gap, and melee contact interrupts aiming. Spill weapons are rare tools with charges and wear (an area stun, armour-piercing bolts, a shield bubble).
- Tenders have no morale and never yield. They are disabled by component (sensor, locomotion, emitter) with blunt and pierce damage, follow predictable rounds with long clear telegraphs, and are beaten by disabling or avoiding them, never by wearing them down.
- Readability: a distinct pose per stance, a group colour ring on the ground, wind-up arcs on heavy blows, the struck limb and damage type shown on every hit, a short hit-stop of 60 to 100 ms on breaks, knockouts and kills only, an automatic slow-down (x0.3 for one second) with a pause prompt on key events, resolve marks over each group with arrows showing why they move, and a combat log written as a story that can be replayed from its seed. While paused, queued orders show as ghost lines.
- Co-op: groups fighting together share morale bonuses, not stats; pauses follow the shared-clock rules (a recharging budget per player, a banner naming who paused, any player can resume).
- Deliberately left out: directional melee and reflex input, a separate fatigue meter (resolve covers it), tissue layers, weapon durability during a fight, formations beyond line, column, loose and wedge, and pause votes.
- First-version targets: 80% of testers can explain from the log or replay why their side won or lost and name one lever; the same seeded encounter shows a win-rate gap of at least 30 points between a well-positioned squad and a frontal charge; at least half of fights between humans end in a rout, a yield or a knockout rather than everyone dead; 300 active agents near one player stay under 4 ms of server time per tick at 15 Hz and under 2 KB/s per client for combat events; in a four-player session, paused time stays under 25% of fight time.

## Creatures, minor factions and peoples
- Detail in `docs/design/creatures-and-peoples.md`.
- Bestiary in three tiers. Ordinary fauna feeds, carries and threatens: Ploddock (pack animal and slow mount), Ditchdog (the one tameable companion), Reedrunner, Gullymaw (cliff ambusher), Pinecoat (raids food stores at night). Sigh-touched fauna is the only teal on animals: Glassbuck (ceramic antlers, a spill ingredient), Shimmerpack (wolves hidden in the mirage), Sighflies (swarms guarding spill). Wanderhills are moving resource nodes and hazards, carrying Hillticks and Crownrooks. Fear comes from timing: dangerous packs strike squads that are already wounded.
- Six minor factions with no stance on the Seals give the roads their daily danger, each with a verb in the simulation: Dust Teeth (raiders), Tally Gangs (fixed-term debt labour, never slavery), Ropeswords (mercenaries), Hillwake (nomads living off the Wanderhills), the Wheelwrights' Compact (merchant guild running the caravans), the Stilled (non-violent Sigh cult).
- Peoples: humans (the Lowkin) and one people born of the lore, the Sighborn, made by exposure to Sighs near a Close, not by bloodline. They sense and handle spill and are sometimes ignored by Watchers, but glow during Sighs, heal slowly far from a Close and draw Wardens. Each faction treats them differently, and persecution is always a faction's act the player can oppose. No cursed peoples, no innate moral traits, no real-world ethnic or religious coding.

## Camera and controls
- Detail in `docs/design/camera-and-controls.md`.
- A free strategy camera (operator decision, 2026-12-03): WASD (ZQSD on AZERTY) and the arrow keys move it, Q and E (A and E on AZERTY) or a middle or Alt drag turn it, the wheel or a pinch zooms from about 5 to 120 m, two fingers on a trackpad slide it, F centres on the selection. It never moves by itself. Edge panning stays off; an Overview range and the map come later.
- Mouse and keyboard follow the genre's conventions (see Squad control). The gamepad has no virtual cursor: target cycling and a radial menu replace it.
- Left out: first-person view and local split screen.

## The first thirty minutes
- Steam refunds games played under two hours, so the first hour decides whether the game is kept.
- Default start, minute by minute: a ferry wreck at dusk, a fire to build, a wound to treat, a first night with wolves that can knock someone out but cannot kill, a first standing rule in the morning, the hamlet and the wage counter, then the first story moment: the chronicle records that one member owes another their life, and an elder warns of the toll at the bridge.
- Hints come from a squad member's voice, only the first time a concept appears, never pausing the game, easy to turn off and collected in field notes. If that member dies or deserts, another takes over.
- World creation uses separate sliders (hostility, economy, raid warning, the lowest step of the failure ladder, learning budget, free saves or Ironman) with three presets; the first-time preset turns death off for the first ten days. A content notice precedes world creation.
- The free browser demo lasts 45 to 60 minutes and stops at the bridge toll choice, with a save that carries over to Steam.
- First-version targets: Steam refunds below 8%; at least 60% of demo players reach the bridge choice and 10% of those wishlist; the first bond or grudge arrives within 30 minutes (median); fewer than 15% of players turn hints off in the first hour; at least one meaningful gain every 1.5 in-game days over the first ten days.
- Starts (operator decision, 2026-12-02), each with its own way to play: the Ferry Survivors (default: three Lowkin, a cart, two days of food); the Deserter (alone, hunted by a former faction, well armed and friendless); the Debtors (a band of five owing a Tally Gang, with a deadline to pay); the Awakened (a lone Sighborn who glows during Sighs and that every faction covets). More starts can come from mods.

## Economy and the company
- Eight resources: food, wood, canvas and fibre, scrap, rope, tools, medicine, spill. Ammunition and armour are items, not resources.
- Production chains have three tiers at most: gather (forage, farm, fell, salvage), process (rope walk, smoke-house, scrap forge), finish (tools, gear, medicine). Spill is never produced: a tier-3 workshop can only stabilise it (make it safe) or study it (unlock a recipe).
- Currency: tallies, notched tokens that each faction cuts for itself; tallies of a faction the company has a grudge against are accepted at a discount. Barter remains possible. Each town has a base price per good and a supply modifier between 0.5x and 2x, moved daily by the far simulation; selling in bulk lowers the price of each further unit.
- Wages and food are the main money sink: one food per member per day, wages every three in-game days rising with skill tier, mentors cost double. Unpaid wages lower loyalty; after two missed paydays members desert, and bonded pairs leave together. Other sinks: repairs, bribes, ransoms, tolls and building wear. Passive income stays small and exposed to risk.
- Base stages: a mobile camp (3 to 6 members, cooking and repair, tier-1 chains); an outpost (up to about 15 members, tier-2 chains, work roles, storage and one standing order, declared to the faction whose land it is on, which taxes or contests it); a stronghold (up to about 150 members, tier 3, lieutenants who run distant holdings, caravans, spill stabilisation, walls and a garrison to pay).
- Company size (operator decision, 2026-12-02): a large company of 100 members or more across its camp, outposts and strongholds, commanded by groups. Every member stays named and keeps a full memory; the chronicle and bond views filter by group and by the people the player follows so the story stays readable. Above about 50 members in one place, standing rules, roles and lieutenants carry the day-to-day work and the player commands groups, never individuals one by one.
- Building (operator decision, 2026-12-02): free placement on the terrain inside the site's boundary, never in the open world. Walls and buildings come from modular kits that snap together on a soft grid following the relief. Members build them over time with the materials required; a plan can be placed during a pause and shows as a ghost until it is built.
- Contracts (operator decision, 2026-12-02): factions post contracts from real needs in the simulation (escort, harvest guard, wolf hunt, captive recovery, bounty), never written quests; pay, deadline and estimated risk are shown; success pays and raises standing, failure and betrayal have consequences. The main early income. Detail in `docs/design/social.md`.
- Raid pressure follows what factions can see and want, never total wealth: visible stock (food, spill, walls) times the faction's need (hunger, grudge) times a distance falloff. Wealth stored elsewhere or sold does not count. Scouts announce raids 12 to 24 in-game hours ahead; no raid in the first three days after a site is founded; a defended raid yields loot and captives to ransom.
- Caravans carry a lieutenant, guards and goods along a route, resolved by the far simulation as success, ambush or detour. An ambush strands a caravan and starts a rescue event instead of wiping it out. Caravans feed the needs of the factions they pass and build reputation.
- Spill appears only in leak events near the Closes, a few per in-game week across the world, so it cannot be farmed. Unstabilised spill decays and has risky side effects. Only some buyers take it, so every sale chooses which faction to strengthen.
- Co-op: one company chest pays wages, upkeep and caravans, and each player keeps a personal purse. Spending from the chest above a threshold needs the matching role permission. Buildings belong to whoever placed them; only the owner or an officer dismantles them. An absent player's people keep their roles and wages under standing orders. No raid starts until a player with the defend permission is online, or a 48-hour real-time timer applies the simulated defence.
- Deliberately left out: shops between players, auction house, banking and interest, more than three tiers, personal money for every NPC, hauling goods by hand between sites, spill farming, raids between players.
- First-version targets: at day 30, wages and upkeep take 60 to 80% of company income; fewer than 10% of raids within three days of a new site; testers can name the faction and the need behind 80% of raids; richest to poorest purse in a co-op team below 3x at day 20; at least one spill decision per player per in-game week without it feeling like a grind.

## Event director
- Detail in `docs/design/event-director.md`. The simulation decides what is true; the director only chooses when and which valid action happens and fills quiet stretches with incidents drawn from the real world state. Build-up, peak, then a guaranteed relief of at least two in-game days. Personal events reuse real memories and grudges. Story patterns feed the chronicle. Every event shows its cause; no hidden multiplier. Three presets at world creation.

## Social systems
- Detail in `docs/design/social.md`. A menu of verbs (greet, ask, trade, hire, threaten, bribe, ransom, swear an oath, insult) with visible odds and reasons, and one templated reply chosen from the world state; no dialogue trees and no runtime-generated dialogue. Fame and infamy per faction, spread by caravans. Recruitment in taverns, through debts, among nomads and freed captives, with hidden traits and a trial week. One haggle verb. Faction stances toward the Sighborn never enslave or sell people.

## Items, medicine and prosthetics
- Detail in `docs/design/items-and-medicine.md`. Six weapon classes, each with one damage type and one signature action; armour by limb on a soft and a hard layer; five quality grades up to salvaged Saalmun; slots and weight instead of a grid; broken gear is never destroyed. A first catalogue of twelve spill artifacts, each with a risk and a buyer. Medicine from field care to camp treatment, infection and convalescence. Four prosthesis tiers, from a wooden peg to a Saalmun-ceramic limb.

## Inside the Closes, long-term goals and stealth
- Detail in `docs/design/closes-and-long-term.md`. A partial opening is a siege over several sessions that opens one outer ring for good and changes the region; every piece of evidence inside supports at least two theories and the last door within reach is always a Seal. Ambitions are recognised, never imposed, and a retired company leaves a legacy in the world. Stealth is kept in a minimal form built on the Tender alert states; theft costs reputation when witnessed.

## Accessibility
- Operator decision, 2026-12-02. No information is conveyed by colour alone: factions already differ by head shape and tool (the 50 metre test), placeholder capsules carry a faction pattern on their colour band, and every state colour has a shape or icon.
- Colour-blind palettes for the three common types on interface states; key remapping through the input-action layer; an interface scale from 80% to 150%; captions for important sounds with their direction; options to turn off camera shake and flashes; slow game speeds.
- In the slice: the colour rule, capsule patterns and the interface scale. The rest lands before the public demo.

## Balancing tool
- Operator decision, 2026-12-02. `npm run balance` runs hundreds of seeded headless sessions over a grid of scenarios (the six weapon matchups, a positioned squad against a charge, mortality with and without a doctor, raids per economy setting) and writes a report against the first-version targets of the design documents. It runs on mission workers, never in CI. Built right after the slice code, before the second playtest round.

## Hardware targets
- Operator decision, 2026-12-02, to confirm by measurement. Minimum: a 2017 integrated GPU (Intel UHD 620 class), 4 CPU cores, 8 GB of memory, low preset, 30 FPS at 1280 x 720. Recommended: a recent integrated GPU, an entry discrete GPU or an Apple Silicon Mac, default preset, 60 FPS. Steam Deck verification is aimed at 1.0 at 800p.
- Measured so far (see docs/performance/rendering.md): an Intel UHD Graphics 770 holds 60 FPS on every preset (9.0 ms p95 uncapped on default); an Apple M3 Pro renders the high preset at 2.8 ms p95 uncapped. The minimum target is not measured yet.

# Platforms and release plan
- Browser first for prototypes, private playtests and a free demo; Steam (Windows and Linux, macOS later) for the full paid game. Details in the technical foundations.
- Phases: prototype in the browser (now); private playtests by link or a restricted itch.io page, then Steam Playtest; a public demo in the browser and on Steam for a Next Fest, with the store page and AI disclosure opened 6 to 12 months before Early Access; Early Access on Steam; 1.0 with Steam Deck verification work and a price increase.
- Premium, no pay-to-win; an Early Access price around 20 to 25 USD is the working assumption, to be decided later. Co-op is hosted by players.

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
- Code name Kinfall, kept for the repository and internal documents. "Kinfall" is already used by another game on Steam (an idle dungeon crawler releasing in early 2027), so it cannot be the release title.
- Working release title: **Kinhold** (to hold one's own; a hold is also a stronghold), chosen by the operator on 2026-12-02. No game or trademark named Kinhold was found, but the name is used outside games (a family management app, a community project, a photo archive service), so search results are crowded; a subtitle from the lore will separate it. The operator confirmed the legal clearance of the title on 2026-12-02. The README and the title art use Kinhold from 2026-12-02; the repository and its documents keep the code name.
- Pillars 1 and 2 are the base; the Sealed Inheritance is the lore.
- Co-op for up to 4 players with shared, controllable time; simulation server always present.
- Hybrid, seed-based world, immense and extensible.
- Shared humanoid skeleton and modular characters.

# Open questions
- Art direction details: per-biome grading, UI layout.

# Success signals
- Spike A runs 1,000 agents with near and far simulation within its tick budget, and long routes do not get stuck.
- Spike B holds a playable frame rate with 300 animated characters on streamed terrain.
- A first playable slice produces stories the testers retell without prompting.

# References
- Product back-reference: (none yet)
- Task back-reference: (none yet)
