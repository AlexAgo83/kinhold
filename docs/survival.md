# Survival

Each member has three needs on a 0 to 100 scale, shown on the card and the character sheet. `src/sim/field-character.ts` owns the rules.

## Needs over time

- **Hunger** (100 is sated) falls by 1 an hour. A new character starts at 72, so it starves in about three days if it never eats. A ration restores 30.
- **Fatigue** (0 is rested) rises by 1.5 an hour, 3 at night (22:00 to 06:00), and each finished walk adds to it by its length: running costs three times as much as walking.
- **Morale** drifts by up to 2 an hour toward a level the other needs allow: about 70 when fed and rested, lower as hunger passes below 60 and fatigue above 40. The card shows it as a mood: calm from 40, shaken below 40, breaking below 15.

Time passes on the needs whenever they are read, and a save stores them with the hour they were read, so a loaded game picks up where it stopped.

## Foraging

Each new game lays its loot from a world seed of its own (`wildLoot` in `src/app/region-wild-loot.ts`): the same seed always gives the same places and chests, and a save keeps the loot it has. By the ford lie the mill chest, a bag, a sword, one berry bush and one herb patch by the path (`regionLoot`). Within 300 m of the start grow up to 16 berry bushes and 16 herb patches, two of each within 40 m, each at least 14 m from any other loot, and up to four chests stand at least 120 m apart, each holding three to five things drawn from a table of garments, weapons, tools, a bag, bandages and rations. Loot lies only inside the region, at least 6.5 m from the river and on ground rising no more than 35 cm a metre over 2 m (`groundFits`); a spot that does not fit is drawn again. The region has no buildings yet. The slope is read from the terrain loaded when the scene starts: away from the start tile that is the coarse horizon, so a short steep bank can still hold a plant. Saves from before keep their fixed bushes and patches by the mill and the hollow.

Pick (the first entry of a bush's menu) walks the selected member to the bush and takes all its berries into the pack, as far as there is room. A handful of berries (150 g) restores 8 hunger when used from the character sheet, against 30 for a ration. A picked bush stays, bare, and bears fruit again 24 game hours later (one day); saves keep each bush's crop and regrowth hour.

Bushes and herb patches are drawn from the Poly Haven plants the flora already uses (`src/render/region-bush.ts`, credited in THIRD_PARTY.md). A berry bush is two `fern_02` crossed a quarter turn apart, a wide low one and a narrower taller one (the Poly Haven shrub files lie as long flat sprays and read as specks), with berries (low icospheres) hung over the fronds, merged into one mesh: red while it bears, green over the second half of its regrowth, none just after picking (`fruitOf` in `src/render/bush-variation.ts`); the low vegetation setting hangs about half as many. An herb patch gathers three or four plants: a fern or a weed at its heart, a flowering celandine and a weed, with a second celandine round a weed heart; it flowers when ripe, stands shorter without flowers while it grows back, and is cut to stubble once picked. Both stay inside the studio's 5,000 triangle budget for an object, counted on the meshes drawn (the hidden source each plant is cloned from is not drawn); the heavier Poly Haven plants are left out for that. Each bush and patch takes its size, turn, mix and leaf tint from its id, so no two look the same and a reload keeps them. Their leaves bend with the region's wind (see Wind and motion in `docs/design/biomes.md`).

Wolf, raider and ditchdog carcasses give raw meat (600 g, restores 14 hunger). A member at work (the Work order, once it reaches its spot) stands at a cooking fire: the item menu of raw meat in the character sheet then offers Cook, which turns it into cooked meat (450 g, restores 30, as a ration) and practises Cooking. Raw meat can still be eaten as it is. A visible fire in the scene is left for later.

Three patches of healing herbs grow there too, picked the same way and on the same regrowth. A picked patch is cut down to stubble until it grows back. A bunch of herbs (50 g) takes 8 hours off a wound's healing when used from the character sheet, a third of what bandages do; the Wounds page treats with bandages first and with herbs when they are all that is left.

## Rest

Rest (N, or Rest in the ground menu) stops the selected member where it stands and sits it down. Resting clears fatigue by 12 an hour, so about eight hours from exhausted; hunger keeps falling. The member stands up on its own once fully rested, with a journal line, or as soon as it gets another order. While every member of the company rests, time runs at sleep speed (20 times normal) unless the game is paused.

## Consequences

- Below 15 hunger a member walks at 80 % of its pace; above 85 fatigue, at 70 %. Both together multiply.
- Once hunger reaches 0 the journal warns, and the belly loses 4 health an hour: about a day to death unless the member eats.
- A member dies when its head, torso or belly reaches 0 health. It falls where it stands, takes no more orders and cannot be picked. When the member in control dies, control passes to the first living member.
- When the whole company is dead, the game stops on an end screen: load the last save (when there is one) or go back to the main menu.
