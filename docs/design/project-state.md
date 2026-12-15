# Project state and decisions (2026-12-15)

What the sessions on this project decided and left open, kept here so that no session's private notes are needed. Design sources of truth stay in their own documents; this page says where each topic stands. How work is done is in the runbook `logics/runbook/run_001_working_on_kinhold_circuit_checks_captures_and_standing_rules.md`.

## Decisions in force

- **Foundation (done, release 0.3.0).** Multi-character data model with versioned saves, a survival loop (hunger only: no thirst, no drinking at the river), consequences (low needs slow then hurt, death at zero health, game over when the whole company is dead), sound with every world sound spatialised and the camera as the listener (Web Audio panner in its own module, UI clicks and music non-spatial), foraging (berry bushes regrow after 60 game hours).
- **Desktop only.** No mobile version; new UI targets 1280 px and up. Focus rings removed except game selection states.
- **The world.** The Broad world seed is drawn at new game and saved; the plan (four biomes, seven places) is the same for every game, fine relief and river and road courses vary by under about 1 km. The start square must also be generated from the seed, old saves migrated to the generated terrain (company replaced at the generated arrival), baked data deleted at the end. Five stages: Thistlewake biome profile within 25 percent of the baked relief, slope, curvature and drainage; generated region behind a flag; river and ford anchored through the square; default switch and capture and test retargeting; remove baked assets and the bake border. Never switch the default before stage 1 meets the baked numbers.
- **NPCs are characters.** Bandits and every NPC are built like the player's characters (stats, body and wounds, inventory, equipment driving the look, loot when downed, recruitable). A flat hostile is the gap to close (`src/sim/pack.ts`, `bandits()`).
- **Society plan** (`docs/design/npc-life.md`): step 1 in three playable slices (needs, fire and bed; food and healing; persistence, out of sight and death), each proven by a real-input playthrough; later a camp (shared fire and store, task split), roles that appear by need, founders and a history before play, the player's settlement (0.4 milestone). Open: source of the single currency, length of the pre-play history, warmth against season, skill growth numbers. The player does not join a camp; recruiting a person into the company exists, and creating an own camp is a later operator decision.
- **Biome identity programme.** The four biomes read as near-twin meadows. Order: light and ambiance per biome (the colour script in `docs/design/biomes.md` is not wired per biome), then water (ponds, cold lakes, the Ochre gorge river), then vegetation by shape (conifers, acacias, thorn shrubs, glasswort need real models), relief measured against intent. One mission per biome per axis, in-engine mockups validated per biome before a mission, slices under 30 minutes. Sub-biomes are another topic after the equipment kit. Not started.
- **Group of three and trade** (framing approved, parked): the player creates one character, two companions generated from the seed, one creator tab per character, orders apply to the selection, trade is an item exchange between company members standing close, NPC trading later.
- **Licences.** Public repository made in France: SPAR3D and InstantMesh are the generation tools (InstantMesh views and texture parts are non-commercial, accepted while the game is not commercial); Hunyuan3D is an experiment only.

## World history (1000 years at world creation)

Documented in `docs/design/world-history.md`. Merged: the history run, people and factions, delta saves, materialisation near the player, places (boxes, then Blender models for hut, post and hearth), history people on screen, roles in play, names of camps on the player's map (approached ones, all with fog of war off), bodies of the fallen, sleeping and sheltering in huts, recruiting a person, reach of the far camps (island is one piece, 300 of 300 camps reachable), the Studio listing of the place models. In the circuit at the time of writing: shelter in rain and cold, kit slice 2, Studio places, camp names capture, Ochre Steps food.

Open:
- Real-input playthrough of the recruit menu (no browser run yet); the recruit accepts everyone, no price or refusal.
- Three pale quads near the fire in the history-people capture, unidentified.
- Names on the map: the all-names path with fog of war off is unit-tested only; the label touches the company arrow when the lead stands on the place.
- Stele and ruins are still boxes; the hearth ring is faint at distance; moss does not apply to models.
- Roles: the preference "hunters first, foragers never hunt" is unit-tested, not seen with live quarry.
- The history cost is 2.6 to 3.2 s under load against a 2.7 s budget; re-time alone.

## Equipment kit (stopped 2026-12-14, not finished)

Merged: helmets and coif, torso layers, legs and boots, Studio label fix, boots sheets and leg seam welds. Do not announce the kit finished. Open defects, measured: the man's mail torso at rest leaves 13 of 485 skin vertices the plain tunic covers bare (woman 29 of 1198, worse in stab); shoulder tubes were lumps so only upper-arm and forearm tubes are kept (`TUBE_BONES`); mail trousers have a ragged waist fringe and a crumpled hem in the walk; heavy boots have shards at the heel; the woman's tunic-mail sheet was printed but never read. Icons of the four new items are look-alikes (`lookAlike` in `src/sim/item-looks.ts`, `iconLooks` in `src/ui/item-icons.ts`); proper icons mean adding the four kinds to `ITEMS` in `tools/animation/render_item_icons.py`, rendering, copying into `assets/ui/items/`, and `THIRD_PARTY.md`. Protection values and weights of the four items are estimates. Remaining kit categories: sword, shield, gloves, belt. The exposure check is `exposure_checks` in `tools/animation/figure_layers.py`; the build is `tools/build-figures.sh` with `KH_CHECKS_ONLY=1` first.

## Parked and later

- The Broad world work (generator from seed, on-demand detail, Thistlewake relief at 8 by 8 km, fourteen places and tracks) was parked in December for lack of automatic-agent quota; most of it has since shipped through other missions, check the design docs before requeuing anything.
- From the 2026-12-12 session: camp residents like bandits (pack as inventory, gear drives look, body loot, recruiting; mostly done by the history work), bridges and fords on roads, per-seed biome regions, a night guard role, framing for shooting and crafting, a badge-drift capture, a real in-game capture of the move trail.
- Face textures of the ten generated faces baked onto the Quaternius head (`git show 8c7d9d8^:assets/ford/man-average-outfit.glb` for the old heads) were planned; check whether they shipped before acting.
