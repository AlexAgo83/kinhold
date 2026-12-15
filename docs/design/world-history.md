# World history: the thousand years before the player

The player may arrive a thousand years after the map is generated. By then camps have formed, towns have prospered or died, factions have risen and fallen, and every one of those events happened through the lives of people who each had a role. This note designs the run that produces that history. It builds on [NPC life](npc-life.md), which says how a person and a camp behave while the player watches; this note says how the same rules are played forward, cheaply, before the player exists.

## Principle

Do not simulate a thousand years tick by tick. Play them in **coarse seasonal steps over light records**, with the same rules and the same numbers the live game uses, and turn a record into a full character only when the player comes near. The history is deterministic from the world seed, so it is never stored as a script: it is recomputed, or saved as the compact result.

## Time model

- One **cycle** is one game year (operator decision, 2026-12-14): four seasons, one step per season. A thousand years is **4000 steps**.
- A step is not a tick. It resolves what a camp and its people do over about ninety days: food gathered and eaten, wood, shelter, births or arrivals, deaths, role changes, raids, trade, splits and mergers.
- The live game keeps its own clock (a game day, an hour). The history stops at the arrival step and hands its state to the live simulation at the start day.

## The four layers

### 1. Resource fields

Game, berries and herbs become **fields on the map**, one value per cell of a coarse grid (about 128 m, the grid the world map already uses), each with a capacity set by the biome and sub-biome (src/sim/world/sub-biome.ts) and a regrowth rate:

| Field | Capacity from | Behaviour |
|---|---|---|
| Game | meadow, scrub and forest cells, water nearby | breeds toward capacity, falls under hunting, leaves overhunted cells |
| Berries and fruit | shrub, birch and meadow cells | seasonal peak, regrows in a year |
| Herbs | wet cells, flood meadows, bogs, oases | slow, spread thin |
| Water | rivers, creeks, tarns, oases | fixed; a site without it is not viable |
| Wood and stone | forest and rock cells | slow to regrow; depleted around a long-lived camp |

The live game's berry bushes, game and herbs read the same fields, so the world the player finds is the one the history used. A cell that was stripped for centuries is still thin when the player arrives.

### 2. People as records

A person in the history is a **record**, a few dozen bytes in typed arrays:

- identity: a stable id, the seed it was drawn from, the step it appeared;
- place: the camp (or none) and the cell;
- role: the standing assignment its camp gave it (hunter, gatherer, guard, cook, leather, builder, trader, chief), and a short list of the roles it held before;
- skills: the live game's skills as small integers, grown by practice as in the live rules;
- ties: its kin, its camp's grudges and debts it holds, one allegiance (a faction, or none);
- life: the step it was born (a founder or a newcomer is drawn at an age), and its age, which rises every year of the run and is fixed at the hand-over to the live game;
- fate: alive, dead (and the step and cause), or gone (left the region).

The record carries enough to draw a full character from its seed on demand, and enough **biography** to read back: "founded Rushford in year 212, hunter, killed raiding the Gleaners in year 240". A person with a role in a notable event keeps a few event marks; the rest fade to a count.

### 3. Camps and places

A camp is a group with a site, a store and a list of lacks (npc-life.md). One step of a camp:

1. **Gather and hunt**: each worker takes from the cells in reach, by role and skill; the fields fall.
2. **Eat and shelter**: the store feeds the members; winter needs shelter and wood.
3. **Settle the lacks**: it offers each lack to the best suited member; a surplus frees a person to specialise (the three conditions of npc-life.md: a recurring demand, specialising pays, a surplus to feed it).
4. **Grow or shrink**: a fed, safe camp draws newcomers and keeps its young; a hungry or beaten one loses people, splits (a group leaves to found a camp further away, keeping a tie) or dies out and leaves a **ruin**.
5. **Meet others**: neighbours trade, ally, rival or raid by distance, surplus and grudge.

Tiers (camp, hamlet, village, town, city) are names for what exists, never thresholds (npc-life.md). A village forms where several camps gather around a rich place (water, a road, a ford); a city where a town becomes a crossroads. Decline is the same rules read backwards: the site is depleted, the road moves, a faction takes the tribute, and people leave.

### 4. Factions

Each person holds an opinion on the Seals (keep them shut, open them, take what leaks, stay out). A settlement takes the opinion most of its people hold; the four factions (the Latch, the Prisers, the Gleaners, the Furrow) are the gathering of places that think alike. Alliances, tributes and wars between them are decided by the same step rules at the scale of places; an empire is a faction that holds many places for a long time. None of it is placed: it is whatever the run produced.

## Ageing and births

Decision (operator, 2026-12-14): **during the history run people are born, age and die; in the live game they stay ageless** (the rule of 2026-12-10 in npc-life.md holds there).

- **Births** come from stable, fed camps: a camp with surplus food, shelter for the season and pairs of adult members has children at a rate that falls as the camp nears what its site can feed. A child is a record that grows into the camp's roles. A starving or beaten camp has none.
- **Ageing**: a year adds a year of age; strength and skills follow the life (a young person learns fast, an old one slips from the heavy trades to teaching, keeping or advising), and an adult's role changes with age and with the camp's needs.
- **Death**: a death risk that rises with age joins hunger, wounds and fights, so generations succeed one another and a town outlives its founders. A dead person stays dead, with the cause and the step.
- **The hand-over**: at the arrival step every living person is frozen at their age; from then on nobody ages and nobody is born in the live game. The player meets the survivors of a society that lived: the old and the young are both there, and no one gets older while the player plays. Newcomers at the edges renew the population as before.

## Compute budget

The run happens when a world is created (or a save is first opened), so it must be fast enough not to be felt.

- Target: **under 3 seconds** for a thousand years, a few thousand records alive at once, off the main thread (a worker), with a progress counter.
- 4000 steps times about 3000 records is 12 million person-steps: about 250 ns each in typed arrays, which is reachable with flat arrays, one pass per camp, and no allocation in the loop. A camp, not a person, is the unit of work for resources and trade; a person is touched for fate, role and skill only.
- If it runs long, the fix is a coarser step for quiet places (a camp whose state did not change skips a step), not fewer years.

## Determinism

- A pure function of the world seed: the same seed gives the same thousand years, on any machine.
- Integer or fixed-point arithmetic in the step, the project's seeded random (`seededRandom`), no wall clock, no `Math.sin` in `src/sim/world` (triangle waves only, as the determinism test requires).
- Unit tests pin a few summary numbers per seed (settlements alive and ruined, population, largest faction) so a change to a rule is a visible, reviewed diff.

## Saving

- A new game stores the **seed and the history version**, not the history: the run is recomputed on load if the version matches.
- What the live game changes afterwards (a camp the player joined, a person who died in play) is saved as a small **delta over the history**, so replacing a rule later does not rewrite a played world. If the version no longer matches, the save keeps the old result (compact records, a few hundred kilobytes) rather than recomputing.

## Materialising people

- Records far from the player stay records; the live game's out-of-sight follow (one-hour steps) applies only to the camps near the company.
- When the player nears a camp, its people become **full characters**: profile, body, inventory, apparel and routine drawn from the record's seed, with the skills and wounds the biography implies. Leaving, they fall back to records and keep what happened.
- A dead person stays dead, and the body or the ruin tells the story the biography holds.

## Delivery slices

Each slice is playable or testable alone, in this order:

1. **Resource fields**: game, berries, herbs as grid fields with capacity, regrowth and depletion; the live game's berry bushes and game read them. Proof: a depleted cell recovers over a year; determinism test.
2. **Person records and lives**: the record, role changes, fate, in a small history of one camp over 100 years. Proof: stable biography per seed, budget measured.
3. **Camp rules in coarse steps**: the five-part step above for one region of the map, camps founding, splitting and dying. Proof: a plausible size distribution over seeds.
4. **Whole-map history, 1000 years**: all of it, the compute budget, the worker, the progress counter; ruins and settled places appear on the map and in the world. Proof: under 3 seconds, determinism across machines.
5. **Factions and places growing and falling**: opinions, alliances, tributes, wars, empires and their fall. Proof: at least one rising and one fallen power on most seeds.
6. **Materialising and saving**: records to full characters near the player, the delta over the history. Proof: a real-input playthrough that walks into an old town.

Slice 1 touches `src/sim/world` (fields) and the live berry and game code; slices 2 to 4 are new `src/sim` modules; slices 5 and 6 touch the world map, the save and the camp code.

The look of a hamlet, a town and a ruin, with the rules for signs of age, is in [World history: what the places look like](world-history-places.md).

## Slice 1: resource fields and the Studio History layer

Built in M-2311. Code: `src/sim/world/resource-fields.ts` (the fields), `src/app/world-history-layer.ts` (the layer), `tools/capture-history.ts` (the captures).

- **Fields.** Game, berries, herbs, water, wood and stone on the 256 x 256 grid of 128 m cells. A cell's capacity comes from the biome weights, the height (nothing above 600 m), the nearness to a river and a slow patch noise. Its level is `max(0, capacity x season share - deficit)`, with the season shares and the regrowth rates per field in the source. Taking from a cell adds to its deficit, and only cells with a deficit are stepped. One step is one season; four make a year.
- **Studio.** The World tab has a History layer: a field choice, a year slider from 0 to 1000, a season choice, play and pause at x1, x10 and x50 years per second, a reading of the cell under the pointer (level, best level of the season, capacity), and a hunting-pressure test: click a cell, switch the pressure on, and scrub the years to see the cell and its eight neighbours fall and settle. Later slices add their layers over the same slider.
- **Measured** (Node, seed 11, `CHECK` lines of `resource-fields.scenario.test.ts`): building every capacity of the plan takes 650 to 770 ms on the dev machine and 2.2 s on the CI runner with the rivers built cold (the runner failed the first version of the scenario test on that); 4000 steps with 40 cells under pressure take 18 to 37 ms. The tests therefore build a 48 by 48 window (58 ms) with the rivers warmed once, and `resourceFields(seed, area)` builds only a window; the whole plan is built once when the Studio opens the layer. A Studio capture run on the GPU worker takes about 1.5 minutes. The capacity checksum of seed 11 is pinned.
- **Seen** (captures on seed 11, summer, light theme): the berries gather in Thistlewake and along the rivers, the game spreads over the meadows and the steppe. Under the test hunters the chosen cell settles near 47 percent of its capacity (696 of 1465 at year 60), about a third below the unhunted level, with the patch visibly paler.

![Game, year 100](world-history/history-game-100-light.png)
![Berries, year 100](world-history/history-berries-100-light.png)
![Hunting pressure, year 0](world-history/history-game-hunt-0-light.png)
![Hunting pressure, year 60](world-history/history-game-hunt-60-light.png)

**Not done in this slice**
- The live game does not read these fields yet: its berry bushes, game and herb pickups are unchanged. This is the next piece of work on the fields.
- The capacity does not use the sub-biomes yet, only the biome weights, the height, the river and the patch noise.
- The captures are summer only; the seasons were checked by unit tests (berries peak in autumn and are gone in winter), not by frames.
- The hunting toggle works but does not show a pressed state.

## Slice 2: people

Built in M-2312. Code: `src/sim/history/people.ts` (records and lives), `src/app/world-history-people.ts` (the Studio panel).

- **Records.** A person is a row in typed arrays: birth step, death step and cause (age, hunger, fight), mother, role (child, hunter, gatherer, keeper, elder), four skills (hunting, gathering, crafting, fighting) and an event log for biographies. Capacity 2048 people and 16384 events per camp.
- **Lives, one season a step.** Workers take food from the resource fields round the camp (hunters game, gatherers berries and, when those are out, herbs); a store spoils a quarter a season and feeds everyone as far as it goes; hunger kills in proportion to the shortfall; age raises the death risk from 45 years; a raid kills one to three adults now and then; a fed camp with a surplus has children (1.2 percent of the adults of 18 to 42 each season); children come of age at 14, elders rest from 60, the others lean on what the camp lacks, and skills grow by practice, more slowly the higher they are.
- **Studio.** The History layer gains a Camp panel: the population over the camp's life, the living at the slider's year, buttons for the five longest-lived people and the biography of the chosen one up to that year. The camp is the richest site near the centre of the map.
- **Measured** (`CHECK` lines of `people.scenario.test.ts`, 16 camps of 100 years from 6 founders, seeds 11 to 26): 6 camps died out, the final population has a median of 4 and a maximum of 15; 16.3 microseconds per camp-step and 2588 nanoseconds per person-step. **This is ten times the 250 nanoseconds the budget above assumed**, so slice 4 must cut the cost (a calm camp skipping steps, flat arrays, the richest cell found once per step as already done here) before the 3 second target is credible. On the Studio seed (1) the population runs from 6 to 10 and the camp dies out in year 66.

![Camp at year 60](world-history/history-people-60-light.png)
![Camp at year 300](world-history/history-people-300-light.png)

**Not done in this slice**
- One camp only, with no newcomers: a camp that starves has nobody to refill it, hence the frequent extinctions. Founding, splits and arrivals are slice 3.
- Kin go no further than the mother; allegiance is not recorded yet.
- Roles and skills are deliberately simple; trades come from surplus in slice 3.
- Births and ageing exist in the history only, as decided.
- Two defects of the first capture were fixed: the chart bars were drawn across the wrong span and the extinction text repeated the word year.

## Slice 3: camps

Built in M-2313. Code: `src/sim/history/camp.ts` (the region and its camps), `src/sim/history/people.ts` (extended: camps share one field state, people can arrive and leave), `src/app/world-history-camps.ts` (the Studio map).

- **Rules, one season a step.** A region of 41 by 41 cells (about 5 km) near the centre of the map starts with up to six founding bands of six, each on the best free site with a river within about three cells and enough game and berries, four cells apart at least. Every standing camp lives its season as in slice 2, all camps drawing on the same fields, so neighbours crowd one another. Now and then a band of three to five arrives and settles a free site (4 percent a season). A camp of twenty or more splits: a third of its adults, with a third of its store, found a new camp three to ten cells away, which keeps a tie to the old one. A camp with nobody left is a ruin, with the steps it was founded and ended, its peak and the cause of the last death. Tiers are names only: under 10 people a camp, to 24 a hamlet, more a village.
- **Studio.** The History layer gains a Camps map of the region: the river, the game capacity, a disc a camp (sized by its people, coloured by tier), a dotted line for each tie, a cross for each ruin, all at the slider's year. The region is lived in slices of 100 steps while the page paints, and the panel says how far it has computed.
- **Measured** (`CHECK` lines of `camp.scenario.test.ts` and a 1000 year run in Node, seed 11): after 150 years three seeds hold 9 to 11 camps and 79 to 96 people, with 9 splits and 22 ruins in all, at 223 microseconds per region-step. Over 1000 years the camps number 6 at year 0, 9 at year 100, 10 at year 300, 10 at year 600 with 334 people, and up to 149 people in one village at year 1000; 30 camps were founded, 20 of them ruins. On the Studio seed (1) the end is 11 camps, 203 people and 33 ruins. **The 1000 year run of this one small region takes 3.8 seconds in Node**, already above the 3 second target for the whole map. The cost comes from the person records, which are never recycled (the dead stay in the arrays up to the capacity of 2048 per camp) and are all walked every step. Slice 4 must compact them, let a calm camp skip steps, and move the run to a worker.

![Camps at year 100](world-history/history-camps-100-light.png)
![Camps at year 1000](world-history/history-camps-1000-light.png)

**Not done in this slice**
- One region only, not the whole map; no trade, no trades by role, no buildings.
- A split is a third of the adults; the old and the young never leave; newcomers arrive at random.
- A ruin keeps the cause of its last death, not the story of its fall (famine, a raid, a faction).
- A person who moves camp becomes a new record in the new camp (the old one closes with the cause "left"), so a biography does not follow them yet.

## Slice 4: the whole map

Built in M-2314. Code: `src/sim/history/people.ts` (a live list, adjustable capacities), `src/sim/history/camp.ts` (the region is now the whole 256 by 256 grid), `src/sim/history/world.ts` (`runWorld`, the tuned defaults), `src/app/history-worker.ts` and `src/app/history-run.ts` (the Web Worker and its progress), `src/app/world-history-camps.ts` (panel and marks on the main map).

- **Compacting.** Each camp keeps its living in an ascending list, so a season walks the living and not the dead; ids and biographies are unchanged and the results are identical. A ruin lets go of its people and keeps only its record. Founding sites come from a precomputed list of viable cells (best of 48 random candidates) and an occupancy grid, so a search no longer walks the area.
- **Worker.** The Studio runs the history in a worker: it reports every 40 steps the year, the clock and the camps and ruins standing, and the page shows "Computing year N / 1000, X s left", then "Computed in X s". The finished summary (camps, their sizes per step, counts) replaces the live frame, and the slider shows any year. The main map carries the camps (a disc by tier), the ties and the ruins; the panel keeps a mini map.
- **Measured** (Node, seed 11, one process; the browser figure is the one read in the capture): one small region of 41 by 41 cells over 1000 years went from 3.8 s to 0.7 s with the living list, results identical. The whole map over 1000 years, with 20 founding bands and at most 60 camps standing, takes **about 3.0 s for fields and history (3041 ms) plus 0.19 s for the rivers: at the edge of the 3 s target, not under it.** The first whole-map run took 11 s; its main cause was camps of twenty or more with no free site looking for one every season (1.2 s alone), so a camp now waits five years after a failed search. The cap on standing camps is the budget lever, because time is linear in people: 120 camps 5.6 s (8.5 million person-steps), 70 camps 3.2 s, 50 camps 2.2 s. A person-step costs 0.4 to 0.66 microseconds and `stepCamp` is about 75 percent of the run. The result at year 1000 on seed 11 is 60 camps standing, 1702 people, 278 camps founded and 218 ruins (checksum -2115635253, measured outside the tests; the scenario pins the first century). In Chromium on the capture host the worker reported "Computed in 0.7 s".
- **A defect the capture found.** The size series of camps founded along the way was one step behind the region, so their discs read almost empty (21 people drawn against 1702). Fixed, and a test now compares the sizes drawn with the region's population series.

![Whole map at year 100](world-history/history-world-100-light.png)
![Whole map at year 1000](world-history/history-world-1000-light.png)

**Not done in this slice**
- The cap of 60 camps is a budget choice, not a rule of the world; a calm camp skipping seasons is not done (the living list made it unnecessary for now).
- No trade, no factions (slice 5), and the live game does not read the history yet (slice 6).
- A ruin keeps only the cause of its last death; a person who changes camp becomes a new record.
- Captures show summer only.

## Slice 5: factions

Built in M-2315. Code: `src/sim/history/faction.ts` (`politicsOf`), `src/app/history-worker.ts` (runs it after the camps), `src/app/world-history-camps.ts` and `src/app/world-history-layer.ts` (the Studio view).

- **Rules, once a year, at the scale of places.** Each camp holds one opinion on the Seals and stands for what most of its people think (people do not hold opinions yet): keep them shut (the Latch), open them (the Prisers), take what leaks (the Gleaners), stay out (the Furrow). A camp that splits keeps its parent's opinion nine times in ten, a new band draws one. An opinion spreads from a neighbour within 14 cells (2 percent a year) and drifts by itself (0.4 percent). Two camps of different factions within 10 cells go to war at 3 percent a year times the hostility of the pair (the Latch and the Prisers most, the Latch and the Furrow least); strength is size, times a draw of 0.7 to 1.3, times one plus four times the faction's share of all people. A clear winner (ratio above 1.3) takes the camp over 7 times in 10, otherwise the loser pays a tribute until the factions match or a camp is gone. Relations settle to what the factions are like (the Latch and the Furrow, the Prisers and the Gleaners come to alliance at 30), a war knocks 12 off, and allies do not fight. Above 40 percent of the people a faction starts to lose camps to revolt. A faction holding 40 percent of the people and five camps for ten years is an empire; it falls under 33 percent. A small camp that has shrunk for eight years turns bandit (15 percent a year), raids a neighbour (5 percent a year) and turns honest again when it reaches ten people.
- **Studio.** The camps map has a second view, by faction: discs in the faction colour (from the costumes), a translucent territory round each, brown lines for tributes, red for wars of the last eight years, black for raids of the last two, a stacked chart of the people of each faction over the thousand years with the shown year marked, and a line with the empires standing and fallen, the alliances and the bandits at that year. The legend follows the view.
- **Measured** (Node, one process): the pass over the finished camps of a thousand years takes 118 to 264 ms on seeds 11 to 16, 4 to 9 percent of the 3 s budget, so it is cheap but not negligible. Per seed it counts 600 to 1130 wars, 190 to 340 tributes, 1150 to 1800 raids and 3 to 5 empires, nearly all of which fell (seed 16: 5 risen, 4 fallen). The scenario test runs 64 steady camps with turnover for 500 years on five seeds in about 0.5 s and every seed has risen and fallen powers (3 to 6 empires, 2 to 4 fallen); its summary is pinned.

![Factions at year 300](world-history/history-factions-300-light.png)
![Factions at year 1000](world-history/history-factions-1000-light.png)

**Not done in this slice**
- The politics read the finished camps and do not feed back into them: a war moves allegiance, it never kills a camp or starves one.
- Opinions belong to camps, not to people; no named leaders; the four factions are fixed; no trade.
- A first run of the rules gave balanced factions and no empire at all; the strength weighting, the conquest chance and the revolt curve were tuned until powers rose and fell, so the numbers above are tuned, not derived.
- Only seeds 1 (Studio) and 11 to 18 were looked at; the live game does not read any of this yet (slice 6).

## Slice 6: characters and saves

Built in M-2316. Code: `src/sim/history/materialise.ts`, `src/sim/history/delta.ts`, the optional `history` field of the save in `src/app/ford-save.ts`, and the Live save lines of the Studio camps panel (`src/app/world-history-camps.ts`).

- **Settlement no longer follows the rivers.** The first captures showed every camp strung along a river, because a site needed a river bank within about two cells. A site now needs a bank within 14 cells (about 1.8 km) and food (game and berries), and nearness only adds 20 points a cell to its score, so food decides. On seed 11 over 1000 years: 60 camps standing, 1527 people, 348 camps founded, 288 ruins, and 22 of the 60 standing camps are more than 6 cells from a bank (14 of 60 and none at all beyond 3 cells before). The run takes 2.7 s for fields and history (plus 0.19 s of rivers): still at the edge of the 3 s target. The pinned checksums moved with it.
- **A record becomes a character.** `materialise(history, person, faction)` draws a profile, body, gear and trade from the record's own seed: strength from hunting skill, melee and parry from fighting skill, the trade from the role, the origin from the faction, the gear from the role, the age the record had when handed over (people are ageless in the live game, so it stays). The same record always gives the same character, so nothing of it needs saving.
- **The save keeps a delta, not the history.** A save holds the world seed and an optional `history` delta: the people killed in play (camp and person ids) and the camp joined. The history is recomputed from the seed (a worker, about 3 s); the delta is applied over it. A delta saved under another history version (`historyVersion`, now 6) is kept as stored but not applied, and the Studio says so; unreadable data reads as an empty delta. The save format version did not change: the field is optional, so every older save loads unchanged.
- **Studio.** The camps panel ends with a Live save line: the delta of the latest save (killed in play, camp joined), the note that it was saved under another version, or that the save changed nothing.
- **Measured.** Tests pin the delta rules and the determinism of a materialised character; the cost of materialising one person is a few random draws, not measured separately.

![Factions at year 1000 with the wider settlement, and the Live save line](world-history/history-spread-1000-light.png)

**Not done in this slice (stated plainly, the brief asks for more)**
- The live game does not yet spawn materialised characters, fall back to records when the player leaves, or show ruins and settled places in the world: the pieces above are the pure rules and the save field, not the wiring into the region scene.
- Nothing writes a delta in play yet, so the Live save line reads "nothing changed" on every real save.
- There is no real-input playthrough into an old town (it needs the live wiring first), and no wounds from a biography: the records hold no wounds.
- The settlement is wider but still centred on the middle and north of the island: the east and west plains have no river within 14 cells, so nobody settles there; a second source of water (springs, lakes, the coast) would be a rule of its own.
- Settled places are still discs on the Studio map, not built places (the rendering missions cite `docs/design/world-history-places.md`).

## Slice 6 wiring: characters

Built in M-2321, part 1 of 3 of wiring the history into the live scene. Code: `src/sim/history/live.ts` (the hand-over and the pure rules), `src/sim/history/materialise.ts` (now takes a `PersonRecord`), `src/app/region-history.ts` (the state in the scene), `src/app/history-worker.ts` (returns the hand-over), `src/app/region-residents.ts` (new optional `camp` dependency, so the same resident machinery serves a history settlement) and `src/app/region-session.ts` (steps it and draws its views with the company camp's).

- **Hand-over.** When the worker finishes the thousand years it returns, for each standing camp, the living people it holds (up to 60) with their role, four skills, the age they have and the camp's faction (bandits count as Gleaners). The game keeps that list; the history itself is not kept.
- **Who is a character.** While the player stands within 450 m of a settlement, its first five living people (by record id) become residents: nearest settlements first, 24 at most, the farthest dropped, people the delta marks as killed skipped. Each is built by `createCamp` (placement, fire, bed, name, needs) and then given the profile `materialise` draws from the record, so it walks, rests, lights a fire, can be inspected and, as any resident, can be hurt. When the player is no longer within 450 m the settlement's group is dropped: nothing about it is kept except what the delta of the next mission records. Their indexes start at 1000 so they never meet the company camp's own.
- **Measured** (Node, seed 11, the world after 1000 years, one process): the hand-over is 1.4 ms for 60 settlements and 1373 people; choosing who materialises costs 0.017 ms a call (it runs every frame); the first materialisation of a settlement's five people is 3.0 ms; a step of the group is 0.02 ms. In the game the history is computed in the worker while the game loads (about 3 s, without blocking the frame).

**Not done in this part**
- The game boots in a real browser (Chromium on the GPU worker, scenario `arrival`) with the history worker running and the new code in the frame loop, and the capture shows the ordinary arrival scene with no error; but no materialised person has been observed yet. The unit tests prove the rules and the group, but where a settlement stands in the scene rests on one assumption, that the scene's map coordinates are the plan's (`pointOf` of a grid cell). The real-input playthrough (part 3) is the proof, and fixes the mapping if it is off.
- Materialised people keep the resident machinery's behaviour (a fire, a bed, a camp routine); the gear drawn by `materialise` is not yet worn by the figure, and a killed person is not yet recorded in the delta (part 2).
- Settlements have no places drawn yet (part 2).

## Camps spread over the whole map

Built in M-2324 after the operator saw the camps crowd one area. A site no longer needs a river bank near: it needs food (game and berries) and nothing else, since wells, springs and lakes serve where no river runs; a bank within 14 cells only adds up to 280 points to a site's score. Newcomers sample sites uniformly over the whole map (the best of 48 random viable cells, with a wider luck, 0.5 to 1.5 times), and every candidate, for a newcomer or a split, is divided by one plus 0.6 times the camps standing in its block of the crowding grid and the eight round it (blocks of 6 cells, about 12 cells each way). On seed 11 over 1000 years (Node, measured with a temporary test): 2.4 s for fields and history (plus 0.19 s of rivers, under the 3 s target again), 60 camps standing, 1529 people, 337 camps founded, 277 ruins; 46 percent of the 34,578 viable cells have a camp within 12 cells (seed 12: 49 percent, 2.3 s, 1661 people), against a handful of strips along rivers before. The pinned checksums moved with the rules.

![Camps spread over the map at year 1000](world-history/history-spread2-1000-light.png)

The Studio frame (seed 1, 60 camps, 1617 people, 305 ruins) shows camps and ruins over the whole west and centre of the island and down to the south coast. The east third stays empty: its cells hold too little game and berries (the fields drop with altitude and the biome base), so no site is viable there; that is the field model, not the siting rule.

Earlier sections of this document cite the first rules (sites along banks); the numbers of slices 4 to 6 are those of the rules as they were then.

## Slice 6 wiring: the delta

Built in M-2322, part 2 of 3. `regionHistory` (`src/app/region-history.ts`) now owns the delta of the world: a materialised person who dies is recorded as killed (camp and record id) and never materialises again; the delta is saved in `RegionSave.history` (the save version stays 11, the field is optional) through `regionSaving` and `snapshot`, and read back on load by `readDelta`. A save with no change holds no field. A delta saved under another history version is kept as it was and applies nothing, so a change of rules never corrupts a save. Tests: a delta read through JSON removes the killed people from a settlement's group, a foreign version is kept untouched, nothing is saved until the player changes something, and a save upgrade keeps the field.

**Not done**
- Ruins and places are not drawn. The engine has no ruin or hamlet model yet (only the mockups of `docs/design/world-history-places.md`), and drawing them is modelling work, not wiring; the history already holds the ruins (`ruinsOf`) for it.
- Joining a camp (`joined`) has no trigger: recruiting a history person into the company is not built, so the field stays -1.
- A history person who dies leaves no loot or body marker yet (the company camp's `died` hook is not shared); only the record changes.
- A dying person is recorded from the group that carries it; that path is covered by the resident machinery's own death tests, not by a unit test of the delta, since a death cannot be forced cheaply in a unit test.

## Water for the plains

Built in M-2325 after the operator asked why camps stayed out of the other biomes. The first reading, that the plains lacked water, was measured and is wrong. On seed 11 over 1000 years (Node, temporary test), camps founded far from any river bank outnumbered those within three cells of one (139 against 78 in Thistlewake alone), they lived as long (about 200 years against 144), and the people of the history do not drink: only the site choice reads the water field. The real cause was the site score: game and berries summed, scored best-of-48, so the richest biome won almost every time. Of 232 bands that arrived by themselves, 182 settled in Thistlewake, 40 in Saltmeadow, 8 in Lanternfell and 2 in Ochre Steps, against 28, 21, 13 and 38 percent of the viable cells.

Food now only decides whether a site is viable (500 or more in game and berries). The score of a viable site is a flat 4000, plus a sixteenth of its food, plus 10 per cell of nearness to a river bank within 14 cells; the luck and the crowding of the block stay. No new water source was added: it would have changed nothing the history reads.

Measured after, seed 11 (seed 12 in brackets): 2.7 s (2.5 s) for fields and history; 60 camps standing, 1490 people (1255); 300 camps founded; 63 percent (62) of the viable cells have a camp within 12 cells, against 46 and 49 before. Bands that arrived by themselves: 31 in Lanternfell, 46 in Saltmeadow, 27 in Ochre Steps, 125 in Thistlewake. Camps standing at year 1000: 8 in Lanternfell, 19 in Saltmeadow, 3 in Ochre Steps, 30 in Thistlewake. The Ochre Steps camps still die sooner (about 130 years against 187): game and berries there are a third of Thistlewake's, which is the field model's honest answer, not a siting accident. The pinned checksums moved with the rules.

The Studio frame (seed 1, 60 camps, 1298 people, 265 ruins) shows camps and ruins in the west, the centre, the north, the south and now the east and south-east of the island, where the first rules left none.

![Camps at year 1000 with the flatter site score](world-history/history-water-1000-light.png)

## Slice 6 wiring: playthrough

Built in M-2323, part 3 of 3, and corrected in M-2326. The `history-live` capture scenario (`tools/region-capture.browser.spec.ts`, run with `tools/capture.sh <branch> history-live <dir>` on the GPU worker) starts a new game on the pinned world seed 11 with no scripted raiders, waits for the history worker to hand over its settlements, and sets the lead down beside the settlement nearest to where the game began (`view.placeAt`, a test hook behind `kinfallTestClock.atHistory`), then brings the free camera to the lead. The page publishes `data-history-probe` (the settlement, the lead's position, how many groups materialised, how many boxes of places stand) and `data-history-frames`; the scenario fails unless at least one group materialised.

**Correction.** The first version of this section claimed that its capture showed the settlement's camp drawn where the history put it. It did not: the free camera had not followed the lead, who had been set down more than three kilometres away, so the frame showed the company's own camp at the arrival point. The CHECK line "lead 0 m from settlement" proved the placement only, not the drawing. The hook now centres the camera on the lead, and the capture below was taken again after that fix.

**Measured** (Chromium on the worker's RTX A2000, seed 11): the history handed over its settlements; the lead was set down 14 m from the nearest one (camp 199) and one settlement group materialised; the scene took the plan's coordinates unchanged (the village, hamlet and ruin captures of the next section stand at the plan points the history gave them, with the camera on the lead). `world-history/history-live-settlement-light.png` shows the lead beside a hut of that settlement. It does not show the settlement's materialised people: they stand round the fire, out of this frame, so no history character has been seen on screen yet.

![The lead beside a settlement of the history](world-history/history-live-settlement-light.png)

**What this proves.** The coordinates agree and the chain runs in a real build: worker, hand-over, materialisation next to the player, drawing of the places. It does not prove: that the materialised people are visible (not seen in a frame yet), a walk across the island with mouse and keys (the lead is set down by the test hook; a walk of kilometres is not a cheap test), or the other settlements beyond the three captured. The scenario is a capture, not a unit test, so CI does not run it.

## Places in play

Built in M-2326. The history now has a face in play. The hand-over carries each settlement's tier (camp, hamlet or village by its living people) and the ruins of the camps that fell (cell, founding and end step, cause, peak). `src/sim/history/places.ts` turns a record into a layout of boxes, deterministic from the record (`placeOf`), and `src/render/region-places.ts` draws the layouts within 700 m of the player: `regionHistory.places()` selects them and `view.places.show` raises and takes them down.

- **A hamlet** (10 to 24 people): four to seven huts loosely round a hearth, each four walls with a door gap and a gable of two thatch slopes.
- **A village** (25 and more): ten to fifteen huts in two rings round a hearth, and a palisade of posts about 38 m out with a gate gap on the south side.
- **A camp** (under 10): no buildings of its own; its people keep their fire and beds from the resident machinery.
- **A ruin** by years since it fell, `decay = min(1, years / 300)`: huts that fell lose roofs always; each wall may be a fallen heap of blocks with a chance of `0.7 * decay`, those that stand are lower and lean more, and their stone and moss deepen; scattered blocks and a hearth stone; a stele past 300 years. The number of huts follows the camp's peak population.

**Why boxes.** The draw is one unit box per kind (wall, roof, post, stone, hearth, stele) and weathering step, instanced, so a place costs at most 18 sources and the draw calls stay at that number however many places stand. There is no new asset, so nothing to add to `THIRD_PARTY.md`, and the result is exact and replayable. It is a plain look, not the validated mockups: a pass in Blender from the modular kit (walls, shelters, stalls) and the flora patches is the next step.

**Measured** (seed 11, Chromium on the GPU worker): a village of 197 boxes, a hamlet of 47, two ruins of 40 together (17 and 23). A box is raised on the ground at the moment the place enters the radius; the tiles of ground stream in after that, so each box is seated again every 15 frames until the heights stop moving, and a box standing in more than 0.3 m of water is put away.

![A village of the history, from the lead](world-history/history-places-village-light.png)
![The same village from higher up](world-history/history-places-village-wide-light.png)
![A hamlet](world-history/history-places-hamlet-wide-light.png)
![A ruin](world-history/history-places-ruin-wide-light.png)

**Not proven.** No frame time was measured in the browser, only the count of sources and boxes; there are no collisions (the lead walks through walls); there are no interiors and the people do not shelter in the huts; the scale at the feet camera was looked at, not measured; the captured ruin is a young one beside the arrival and reads weakly (low blocks and wall stubs), and the older stages (collapsed heaps, stele) are covered by the layout test only; the roofs sit a little off their walls.

### History people on screen

Capture scenario `history-people` (seed 11, GPU capture) stands the lead 14 m from a materialised camp and points the camera at its fire, not at the lead. The probe `data-history-probe` now lists the screen position of every drawn history resident (the markers a click uses). Measured: 3 history residents within 30 m of the lead, all three inside the 1366 x 768 frame at pixels near (990, 160); the capture shows them as characters on the grass ([history-people-light.png](world-history/history-people-light.png)). Two earlier runs showed the probe counting people while the frame held none: the camera stayed on the lead and the people were about 1900 px to the right, so a count alone is not proof of a visible person.

Proof boundary: one camp, one seed, one hour of day. Their poses and animation in motion were not checked, and three pale quads near the fire in the frame were not identified.

## Roles in play

A materialised history person carries a preferred duty from its record (`dutyOf`, `src/sim/history/materialise.ts`): the hunter hunts, the keeper tends the fire, everyone else (gatherers, children, elders) forages. The camp keeps the list in `Camp.duties`, and `assignRoles` (`src/sim/resident-camp.ts`) honours it when the person is fit: a keeper by trade tends the fire even when not first, hunters by trade are picked first for a hunt, and people with another duty never go out hunting. Unfit or dead people fall back to the camp's own rules, and a camp without duties assigns exactly as before.

Proof boundary: unit tests cover the keeper preference, the fall-back for a dead keeper and the unchanged behaviour with no duties. The "no hunting for foragers" and "hunters first" rules are not exercised with live quarry in a test, and nothing was watched in a browser. Roles can still change while the camp plays (hunger, rank), so the duty is a preference, not a job for life.

## Camp names on the map

Settlements are named by `campName` (`src/sim/history/place-names.ts`): a stem and an ending drawn from the world seed and the camp index, with a step coprime to the table size (384) so no two camps of a world share a name. The map shows the name of a settlement the player has come within the place radius (700 m) of; `HistoryDelta.seen` remembers it and the save keeps it. With fog of war off (the reveal-map setting) every settlement is named at once. The field is optional on read, so an older delta still applies and simply has none seen: `historyVersion` is not bumped.

Proof boundary: unit tests cover the names (determinism, uniqueness over 300 camps for four seeds, plain words), the delta (seen once, older save readable) and the scene history (named only once near, kept after leaving, all with no fog). The drawing on the map goes through the existing label code but was not captured in a browser, so label overlap with biome names and place markers is not checked.

## Bodies of the fallen

When a history resident dies in play, `regionHistory` tells the session (`fell`) and the session lays its body and what it carried in the region loot, the same call the company's camp residents use (`loot.leave(residentBody + index, ...)`). The record is also marked killed in the delta, as before, so the person never materialises again while the body stays in the loot and is kept by the save with it.

Proof boundary: a unit test starves a materialised camp in an empty world and checks the callback and the delta; the loot call itself is the existing one and was not run against a history body in a browser. A body id is `residentBody + index` with index from 1000, and no clash with the company camp's ids (0 to 7) is checked beyond that range.

## Sleeping in the huts

`bedsOf` (`src/sim/history/places.ts`) gives the sleeping spots of a place: the floor of each hut (the middle of its two roof slopes), with people past the first of a hut a little to one side. `regionHistory` sets each materialised person's `bedAt` to one of them, so the camp's existing night rule (`isBedtime`, walk to the bed, sleep) takes them into their hut at night and out again at day. A camp tier and a ruin have no huts and keep the open-air beds by the fire, so nothing changes there.

Proof boundary: unit tests check that the beds lie inside a hut, are deterministic, are empty without huts, and that a materialised person's bed is well away from the fire. Not done: sheltering in rain or cold (the camp only has a night rule), collision with walls, interiors, a door path; a hut on a slope or near water may put the bed on a spot the walk cannot reach, which was not checked. Nothing was seen in a browser.

## Recruiting a person of a settlement

Holding the right button on a materialised person while the lead stands within 12 m opens a menu with the existing "ask to join" entry. `regionHistory.recruit` takes the person out of the camp for good (`HistoryDelta.recruited`, camp index and person id, read as gone by `isGone` next to the killed), and returns the character the record made (profile and gear from `materialise`, a seed drawn from the person's id). The session joins it to the company through the same path as a spared raider (`recruitDog`, `recruitMember`: figure from the seed, gear in its slots, a low loyalty). The player's own camp is not touched and the player does not join a camp.

Proof boundary: unit tests cover the delta (once, gone, older save readable), the recruit (profile and gear returned, the camp loses the person, the save keeps it, no return after a reload). A sixth person of a record may step in for the one who left, since a camp shows up to five. Not done: no price, no refusal (every ask is accepted), no check that the person wants to come, and the right-click menu and the new member were not driven with real input in a browser.

## The hut as a Blender model

`tools/animation/places_kit.py` builds one hut in Blender (`KINFALL_BUILD_HOST=user@host tools/build-places.sh` runs it on a build host and installs `assets/places/hut.glb`): a 4.0 by 3.4 m floor, walls 2.2 m, a gable roof of five thatch courses a side, a door gap on the +Y side, origin on the floor. Measured in the build (CHECK lines): 204 triangles, 4.70 by 4.23 by 3.53 m with the roof overhang, floor at z 0, two materials (daub and thatch; the brief said one, two keeps the colours without vertex colours). `src/render/region-places.ts` loads it once, merges it into one mesh and draws each hut of a living place (`Place.huts`, from the layout) as an instance, scaled by the hut's size in width and depth and turned like its boxes; until the model arrives, and in ruins, the boxes stay.

![A village hut](world-history/history-hut-light.png)

![A village with its huts](world-history/history-hut-wide-light.png)

Proof boundary: GPU capture on the worker (RTX A2000), a village at seed 11, 119 pieces standing. The huts stand on the ground with a gable roof and thatch courses, and their number and places match the layout. Not good yet: the daub walls come out grey under the scene light where the boxes were tan; the weathering tint (moss) does not apply to the model; the door side was not looked at, so the turn of the doors is unchecked; a hamlet was not captured; stele, post and hearth are still boxes.

## Reaching the far camps

Measured over seeds 11 to 15 with the whole history (60 standing camps each, 300 in all): every camp stands on dry land (`islandLand` over 0.5 at its cell) and on the land mass of the start; none is in the sea and none is cut off by it. The land is one piece: 99.8 percent or more of the dry cells are reached from the start by a four-neighbour walk over cell centres (35386 of 35393 on seed 11). `src/sim/history/reach.scenario.test.ts` keeps that for seeds 11 and 12 (island of one piece, start on it). No change to the siting was needed.

Capture `history-far` (seed 11, GPU worker) puts the lead beside the settlement farthest from the arrival: 15243 m away, a village in the dry east. The ground there is generated and dry (heights above the sea, depth 0), 241 pieces stand, and five people materialise within 30 m ([history-far-light.png](world-history/history-far-light.png)). The huts stand on the ground with their door gaps open.

Proof boundary: land connectivity is over cell centres, not over every metre; rivers and lakes are swum by the game and count as passable, and slopes were not tested. The far capture teleports the lead (the developer's way), it does not walk 15 km, so the walk itself, and the time the tiles take to stream in along the way, were not measured. One far village of one seed was looked at.

## Under a roof in rain and cold

A person whose bed is a hut floor (`Resident.roofed`, set by `regionHistory` with `bedsOf`) also goes there by day, not only at night: in rain (`raining` from `src/sim/weather.ts`, the same rain that cools every resident), or when it is cold (warmth under `chilly`) with no fire burning and none to be lit (no wood). It walks to its bed, stands there (`idle`, reason "rain, going under its roof" or "cold, under its roof") and, once the rain has stopped or it is warm, falls back into the usual day, which walks it out again. A camp without huts and any resident not marked `roofed` behave exactly as before; the night rule is untouched.

Proof boundary: three unit tests (rain by day goes under the roof, a dry day and a resident with no roof stay by the fire, cold with no wood goes under the roof and comes out warm) and the unchanged resident tests. Not done: sheltering when a hostile is near comes before it (danger keeps priority); no collision, no door path, no interior; the cold rule only applies when no fire can be lit, so a person with wood still goes to light one; nothing was watched in a browser.

## The kit, slice 2: post, hearth and the light

`tools/animation/places_kit.py` now builds three parts in one Blender run (`tools/build-places.sh`): the hut, a palisade post (unit box with a pointed top, 20 triangles) and a hearth ring (ten stones, 120 triangles), each standing on its floor (CHECK lines: size, floor z 0, materials). `src/render/place-models.ts` loads them and `region-places.ts` draws them in living places in place of the boxes (posts scaled by the piece's width, height and depth, the hearth likewise); ruins stay boxes. The stele is not modelled: only ruins have one, and ruins stay boxes in this slice.

The grey or black walls of slice 1 were not the model's fault: the old boxes' shaded faces were black too (the scene has no fill light, see the first places capture). The file's PBR materials gave grey, the standard materials black. Every slot is now a standard material of the boxes' colour with a 35 percent fill (`fill` in `place-models.ts`), so a face turned from the sun shows brown and not black.

![A village with models](world-history/history-kit-village-light.png)

![The whole village](world-history/history-kit-village-wide-light.png)

![A hamlet](world-history/history-kit-hamlet-wide-light.png)

Proof boundary: GPU captures of a village (119 pieces) and a hamlet (23) at seed 11. The posts, the huts and their shaded walls were looked at; the hearth ring is faint at that distance and was not seen close; moss weathering does not apply to the models (ruins keep it as boxes); the fill is a constant picked by eye, not measured against the scene's lights; ruins, camps and the stele are unchanged.

## The place models in the Studio

The hut, the palisade post and the hearth ring are listed in the Studio under Buildings (`place-hut`, `place-post`, `place-hearth`, from `tools/animation/places_kit.py`), with their measured triangles. The Studio draws them with `placeMaterial` from `src/render/place-models.ts`, the same function the game uses: matte, the boxes' colours and the fill, so what the Studio shows is what the game shows. Proof boundary: the manifest, labels in both languages and third-party tests pass; a Studio capture of the three models is in the browser spec (`lists the huts, posts and hearths of the places in Buildings`) and is run by CI.

## Camp names on the map, seen

The `history-map` capture (seed 11, lead set down beside a village, then the map opened and zoomed out) shows the settlement the lead came near, Ironcombe, written on the world map beside the three places of the plan; the probe listed one known name before the map opened, and the label boxes (estimated from the text length) have no overlapping pair among the four place labels.

![The world map with a camp name](world-history/history-map-light.png)

Proof boundary: one village at one zoom. The name sits against the company arrow when the lead stands on the place, which is readable but tight. Not yet checked: the "all names with fog of war off" path in a browser (unit-tested only), the real-input recruit playthrough, and the three pale quads near the fire in the people capture, still unidentified.

## Food for Ochre Steps

Asked after the east looked empty. Measured first (seeds 11 and 12, whole map, 1000 years): the east of the start was not empty (26 camps against 34 in the west on seed 11, 34 against 26 on seed 12); the thin biome was Ochre Steps, with 3 and 7 camps standing and 35 and 41 people, its land carrying 868 of game and berries against 3251 in Thistlewake, and its camps lasting 84 and 75 years. Bands arrived there (30 and 40 founded) and starved.

The biome base of Ochre Steps in `resource-fields.ts` went from 5 to 11 sixteenths for game and from 2 to 7 for berries (Thistlewake keeps 14 and 12). Measured after, standing camps and people at year 1000: Ochre Steps 9 and 121 on seed 11, 16 and 255 on seed 12. Thistlewake gave up some (seed 11: 30 camps and 826 people before, 28 and 407 after) because the whole map still holds 60 camps at most; the other biomes moved with the luck of the run. A middle value (9 and 5) gave 5 camps and 79 people, 14 and 173. The live game reads the same fields: game and berries in Ochre Steps are now richer for the player too, and the pinned region checksum moved with the rules. Proof boundary: two seeds, one run each; the history cost was 2.6 to 3.2 s in a loaded run, over the 2.7 s budget on the quiet machine only if the load is not the cause, and was not re-timed alone.

## Open questions

1. **The currency** (npc-life.md): where the single currency comes from (ruin coins, a faction's mint, another source), since the history decides who holds it.
2. **Season and warmth**: how winters set the shelter and wood a camp needs, which drives most decline.
3. **How much of the biography the player can read**: ruins, graves, a chronicle, a town's own telling, or only what people say.
4. **Whether the player's arrival year is fixed or chosen**, and whether a shorter history can be picked for a faster start.
