# Save format

Saves live in browser storage under `kinfall.saves`, a list of slots (`id`, `save`, `savedAt`, `kind`, `place`). The single slot under `kinfall.save` from the first builds stays readable as the legacy slot. `src/app/ford-save.ts` owns the format.

## Versions

Every save carries `version`. On load, `upgradeSave` brings any known version to the current one step by step, then validates the result; a save it cannot read is skipped, never half loaded. A change to the format adds a version and one upgrade step, with a unit test that loads the previous version.

| Version | Shape | Upgrade |
|---|---|---|
| 3 (current) | Region state (`scene`, `region`, `day`, `hour`, `loot`) and `company`: one entry per member (`character`, `sheet`, `position`, `heading`) in roster order, with `selected` indexing the member the player controls. | |
| 2 | Region state and one character beside it (`character`, `sheet`, `position`, `heading`). | Becomes a company of one, selected. |

Loading also drops items the game no longer has from every sheet and container.

## Company

The region draws every member. Clicking a figure, its roster tile or its number key hands it control; orders go to that member only. Saving writes every member back in roster order, with `selected` set to the member in control. Loot still goes to the pack of the member selected at load.
