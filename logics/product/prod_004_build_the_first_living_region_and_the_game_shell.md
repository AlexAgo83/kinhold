## prod_004_build_the_first_living_region_and_the_game_shell - Build the first living region and the game shell
> Date: 2026-12-03
> Status: Active
> Related request: `req_004_optimize_thistlewake_rendering_and_reveal_its_river`
> Related backlog: `item_018_optimize_thistlewake_rendering_and_reveal_its_river`
> Related task: `task_005_optimize_thistlewake_rendering_and_reveal_its_river`
> Related architecture: (none yet)
> Reminder: Update status, linked refs, scope, decisions, success signals, and open questions when you edit this doc.
> Indicators reviewed: 2026-12-10 15:33:22

# Overview
Kinfall turns from a scripted test slice (The Ford: ferry, toll, floating "help or rob" choices) to what `prod_001_kinfall` always described: a living world that exists before the player arrives and goes on after. The player enters a first region with no quest, no marker and no guided goal, and finds their own way, as in Kenshi. Everything built for The Ford that serves this stays: generated adjustable characters, the valley simulation with daily schedules, terrain, light, RTS controls and the image-to-3D pipeline.

```mermaid
flowchart LR
    Menu[Main screen] --> Creator[Character creator]
    Creator --> Region[Thistlewake region]
    Region --> Save[Save and load]
    Menu --> Settings[Settings]
    Region --> Settings
    Region --> World[Edgeless world]
    World --> City[Walled city and people]
```

# Goals
- A game shell: main screen (New game, Load game, Multiplayer greyed out for later, Studio, Settings, Quit), saving and loading in the browser, a loading screen, and a character creator built from the Studio.
- One first region, small but believable, that lives without the player:
  - a walled city with gates, guards, traders, craftspeople and residents who follow their day;
  - roads, farms and outlying hamlets;
  - a bandit area and a creature area;
  - factions that cross paths, trade and fight whether the player watches or not.
- Social contact instead of abstract actions: the player talks to a person, who may ask for help, offer work or sell; nothing floats above a place.
- Smooth on a mid-range GPU: 60 FPS measured, at the screen's real resolution.

# Non-goals
- A whole continent: one region proves the feel before any expansion.
- Multiplayer: the menu shows it greyed out; the save format and simulation stay ready for it.
- Quests, markers, objective lists and scripted directors.
- Ford missions or content made only to test a concept.

# Scope and guardrails
- In:
  - the game shell;
  - the character creator;
  - the first region and its city;
  - modular wall and building kit;
  - NPC daily life and factions;
  - talking to NPCs;
  - performance budget.
- Out:
  - other regions;
  - the Seals storyline beyond hints;
  - multiplayer networking.
- Art keeps the Sunlit Ruin direction and the illustrations as the target; no low-poly look.
- Every playable step is played with real input on a GPU, with captures, before it is shown.

# Key product decisions
- The world is simulated whether the player is there or not. Agents far from the camera run on the coarse valley simulation; near the camera they are drawn and animated in full.
- Cities are built from a modular kit (wall segments, towers, gates, houses, stalls). They are not single generated meshes, so that walls can be long, entered and fought over.
- Cities, people and factions are not placed by hand (operator decision, 2026-12-10). World creation runs years of simulated history from a few founders, by the rules in `docs/design/npc-life.md`: people build with the kit, settlements grow from camps to cities when their real conditions allow, and factions gather the places that share an opinion on the Seals. The player arrives in a world with a history.
- People come from the two adjustable base bodies, with a seeded look per person, faction clothing and tools in hand.
- Terrain comes from simulated erosion and every ground, plant, river and road follows from its maps; nothing is painted against that logic.
- Interaction is social: a right-click on a person opens a conversation. Requests, jobs and trade come from people with names and reasons.
- The Ford scenario, its director and its floating choices are retired once the first region plays. Their simulation and render code is reused.

# Terrain and vegetation
The world is believable because it follows one logic: geology shapes the land, water runs down and carves it, plants grow where water is, and people settle where life is possible.
- One continuous world at two scales, never a patchwork of separate maps:
  - a coarse world map (about 50 m per point, over 1,000 km²), generated once from the seed, fixes the skeleton: ranges, biomes, the great rivers (eroded at that scale), cities and roads;
  - detailed tiles of about 1 km (1 to 2 m per point) start from the world map, add fine relief and their own erosion, and are computed with an apron of about 100 m over their neighbours, then blended, so no seam shows; rivers come from the world map and run across tiles unbroken;
  - tiles stream around the camera with levels of detail and a floating origin; key places are generated ahead and retouched by hand, the rest is generated on demand from the seed and cached; a save stores the seed and the player's changes only.
- Relief: a seeded heightmap eroded offline by simulation (rain, runoff, scree), written in house and run on a GPU, so valleys, gullies and fans look formed rather than drawn. Each biome has its own landforms (Thistlewake: valley and river; Ochre Steps: terraces and canyons; Lanternfell: plateaus). Landmarks (mesas, cliffs, Closes) are placed by hand on top.
- Ground: the erosion run also gives slope, moisture, flow and deposition maps, which choose grass, earth, rock, sand or mud. Photographed CC0 textures, projected on three axes on cliffs, with large-scale variation against tiling.
- Cliffs and rocks: a kit of decimated photoscanned cliff faces and rocks placed on steep slopes.
- Vegetation: placed from the same maps (trees near water, bushes on slopes, short grass on ridges), in groves with edges. Drawn in GPU batches, grass only near the camera, impostors for distant trees.
- Water: rivers follow the flow map and lakes fill hollows.
- Human geography: roads follow valleys, farms sit near water, cities hold defensible spots and crossings, all derived from the same maps.
- Atmosphere: per-biome grading and fog for each time of day, as in `prod_001_kinfall`.

# Phases
1. Finish the open Ford points: residents visible (done), night light (done), screen resolution (done), measured performance pass.
2. Game shell: main screen, new game, save and load, loading screen, character creator from the Studio, Settings.
3. First region: an eroded 2 by 2 km Thistlewake terrain first (shown from above, then flown over in game), then NPC life from the bottom up (`req_005`): one NPC who survives alone, then camps, trades and the city kit, then the history run that grows settlements, bandits and factions before play.
4. Talking: conversations with NPCs, requests and jobs from people, trading.

# First milestone
Reached when a player can, in one sitting and with real input:
- open the game on its main screen and start a new game;
- make their first character in the creator;
- arrive in the first region (eroded terrain, biome ground and vegetation, river, the walled city and its people at work) with nothing guided on screen;
- select the created character, issue a move, steer the camera and pause using the field interface (see [Thistlewake controls and interface](../backlog/item_015_bring_playable_controls_and_interface_to_thistlewake.md));
- save, quit, and load that game back where they left it.
- open Settings from the main screen and in game: graphics (resolution scale, shadows, ambient occlusion, vegetation density and distance, a quality preset, with the effect visible at once), controls (key bindings, camera and mouse) and language; choices are kept between sessions.

# Progress (2026-12-04)
- Done:
  - main screen (new game, load, multiplayer shown as later, Studio, settings, quit), loading screen;
  - settings: graphics (resolution, shadows, ambient occlusion, vegetation, preset), key bindings with free camera on C, language; kept between sessions;
  - character creator: body, proportions, face, hairstyle, beard, clothes, six skin and six hair tones; new game goes creator, then region;
  - Thistlewake streams 1 km erosion tiles over a continuous world and supports region saves, movement, camera controls, and pause.
  - The region renderer uses stitched terrain LODs, reduced distant ground sampling, chunked GPU vegetation, tree impostors, and view-sized shadow cascades. The river surface moves along the mapped channel. See [the rendering measurements](../../docs/performance/rendering.md).
  - people: seeded skin and hair tones and five standing poses; ten faces and ten hairstyles per body, two beards (hair shells without holes).
- Not yet:
  - smooth sun and moon cycle and depth of field (shelved patch, to reapply);
  - 60 FPS median acceptance on a mid-range desktop GPU at native resolution. The earlier integrated-GPU terrain-only observation was about 77 ms per frame.
  - the walled city, NPC daily life in the region, talking to NPCs. Since 2026-12-10 the city is to come from simulated history rather than be placed (`docs/design/npc-life.md`).

# Success signals
- A new player starts a game, makes a character, and spends twenty minutes in the region without a single instruction on screen, and can say what the city's people were doing.
- Coming back to a place after a game day shows something changed that the player did not cause.
- 60 FPS median on a mid-range desktop GPU at screen resolution, measured.

# Open questions
- Region size for the first proof (1 to 2 km a side is proposed).
- The first city's identity is no longer chosen: it is whatever the history run makes of the region.
- How much the player's starting character is shaped (one person, or a small group as in Kenshi's starts).

# References
- Milestone request `req_003_reach_the_first_milestone_of_the_living_region`
- Product vision: `prod_001_kinfall`
- Superseded slice: `prod_003_build_the_ford_playable_slice`
- Product back-reference: `item_018_optimize_thistlewake_rendering_and_reveal_its_river`
- Task back-reference: `task_005_optimize_thistlewake_rendering_and_reveal_its_river`
