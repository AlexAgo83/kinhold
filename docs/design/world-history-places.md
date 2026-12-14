# World history: what the places look like

Three mockups, approved by the operator on 2026-12-14, fix what a player should expect to find after a thousand years of [world history](world-history.md): a young hamlet, a lasting town and a fallen ruin. They are illustrations drawn to settle intent (scale, signs of age, how a place reads at a glance), not captures of the engine. The rendering is built later from the modular kit (walls, shelters, stalls) and the flora patches, placed by what the history recorded for each place.

## Hamlet, year 1000

![Hamlet](world-history/hamlet.png)

A hamlet founded about eighty years earlier, around nineteen people.

- Timber huts with thatch roofs, scattered loosely around a shared fire; no wall, no guard.
- A store pile in the open, a smoke rack (the first preserved food), small hand-cut fields beside a low fence.
- A dirt track worn by use leads in; people of mixed age go about their routines.
- What the record gives it: founding year, founder names, current roles (hunter, gatherer, cook, builder), the next lack (a palisade).

## Town, year 1000

![Town](world-history/town.png)

A town founded about three hundred and sixty years earlier, around two hundred people.

- A stone wall with towers and a gate, guards on wages at the gate, the banner of the faction in power.
- Houses with tile roofs, grouped in quarters by trade; a smithy with smoke.
- A market square with stalls and buyers on market day; a road in and a bridge over the river.
- Signs of its past: stonework repaired in another colour where it was breached; a banner older than the current one.
- What the record gives it: tier, faction, history of rulers, trades present, known wars.

## Ancient ruin, 800 years old

![Ruin](world-history/ruin.png)

A place that grew for eighty-three years, fell by famine then a raid, and has been empty for eight centuries.

- Roofs gone, walls breached and leaning, moss and ivy; trees grown through the foundations; fallen blocks.
- Scorch on the stones where it burned; a stele and graves with the names of the dead.
- The old road half taken back by grass; wildflowers; mist.
- What the record gives it: founding and fall years and the cause, the number of dead, the faction that held it. The older the ruin, the more it is overgrown and collapsed.

## Signs of age, as rules for the renderer

| Age since the last change | Buildings | Vegetation | Ground |
|---|---|---|---|
| Alive | whole, repaired in the faction's style | kept back around the place | worn paths, bare earth |
| Fell under 50 years ago | roofs open, walls standing, scorch visible | shrubs in the rooms | paths still readable |
| 50 to 300 years | walls breached, arches fallen | trees in the foundations, ivy | paths fading |
| Over 300 years | low walls, heaps of blocks, a stele or graves | flora patches take over | road half lost |

## Scale and view

These frames are wide establishing shots. In the game the player sees them at eye level, so the in-engine check (a real capture per tier, with the kit, at the feet camera) must confirm the scale before the renderer missions merge. Open point: how the kit's pieces compose a tier's layout from a place's record (see the delivery slices of the world history).
