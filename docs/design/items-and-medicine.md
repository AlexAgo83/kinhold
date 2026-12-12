# Items, medicine and prosthetics

Approved by the operator on 2026-12-02. All values are starting points to tune in simulation and playtests.

## Weapons

Each class has one damage type and one signature action.

| Class | Damage | Signature action |
|---|---|---|
| Hatchet, cleaver | Cut | Hack: bleeding on an unarmoured limb |
| Cudgel, maul | Blunt | Crack: raises the limb's bruise count, ignores half of cut-tuned armour |
| Spear, hooked pole | Pierce | Hook: pulls a target or knocks it down at reach |
| Pry bar, salvage hook | Blunt or pierce | Strip: damages the target's armour instead of its body |
| Hoe, flail | Blunt | Sweep: hits two adjacent enemies at reduced damage |
| Sling (blunt), crossbow (pierce) | Ranged | Aim: long reload; crossbow bolts pierce one armour step |

Faction tools (hooked pole, pry bar, salvage hook, hoe) are weapons too, and speed up gathering and processing.

## Armour

Each piece covers some limbs, on two layers: soft (canvas and fibre, tuned against cut, or padding against blunt) and hard (plates, tuned against pierce). Hard over soft lets a squad cover two damage types on the same limb, at a cost in weight. Each piece reduces one damage value, as combat requires.

## Consumables

Bandage, splint, poultice, bundle of ammunition, repair kit.

## Quality

Five grades: Scrap, Lowkin, Fine, Masterwork, Salvaged Saalmun. The material sets the ceiling and the crafter's skill sets where the item lands below it. Saalmun parts cannot be crafted, only fitted (plates, for example). A few named items reroll one value.

## Inventory

Equipment slots around the character: four body slots (head, torso, legs, feet), one tool slot and two hands, plus the pack on the back. The pack is a grid of cells in which each item takes its own shape (operator decision, 2026-12-05, replacing the earlier "no grid" rule). Its weight still sets the encumbrance tier. See the character sheet in the [interface mockups](interface/README.md).

The playable region starts with a 10 by 6 backpack. The carried weight includes both packed and equipped items. A character is burdened at 80% of their Strength-based limit and overloaded above it. Supplies can be used from the sheet, and equipment moves preserve both occupied cells and weight.

### Loot

Chests, bags on the ground and loose items share one model: an inventory grid with a place in the region. Each shows a marker above it, full when the character is within 2.5 m and faded otherwise. Holding a right press on one, or clicking its marker, opens its actions (a short right-click runs the first, the default): Open, Search, Carry and Examine for a chest; Search and Examine for a bag; Pick up and Examine for a loose item. When the character is out of reach, the action first walks them to the container and runs on arrival.

Opening a chest or searching a bag shows one panel: the container's grid beside the character's backpack. A click or tap sends an item to the other grid at the first free cell, dragging drops it at the cell under the pointer (R turns it while dragging), and Take all (E) moves everything that fits. Picking up a loose item stows it directly, with a journal line when the backpack is full. A bag or loose item disappears once empty; a chest stays. Walking away closes the panel. On a phone the two grids become tabs. Saves keep what is left in each container; older saves start with the default loot.

## Durability and repair

- Gear wears only in combat; gathering wears tools only.
- At zero durability an item is broken (half effect) and is never destroyed.
- A field repair kit restores up to 60% with rope and scrap; a camp workbench restores 100% with tools and scrap.
- Every full repair lowers maximum durability by one point, a slow money sink with no surprise losses.

## Spill artifacts

None can be produced. A Sighborn stabilises an artifact with no risk; anyone else rolls its risk. Durations are in seconds of game time.

| Artifact | Effect | Charges | Risk | Wanted by |
|---|---|---|---|---|
| Hushstone | Stun in a 3 m area | 3 | The bearer is deafened for the fight | Raiders |
| Needle-coil | Four armour-piercing bolts | 4 | The coil burns the hand (bruise) | Hunters |
| Glass Bell | Shield bubble for 8 seconds | 2 | Nobody inside can attack | Caravans |
| Warmseed | Heals one limb by one step in the field | 3 | Fever (infection roll) | Doctors |
| Drift Lantern | Reveals the map in a radius | 5 | Draws Sigh-touched fauna | Scouts |
| Still Water | Food in a crate never spoils | Passive | Slowly wears the crate | Settlements |
| Bonehum | A prosthesis counts one tier higher | Passive | Pain flare when the charge ends | Maimed veterans |
| Twin Nail | Sends a carried item to camp | 2 | The item may arrive damaged | Traders |
| Quiet Thread | Silent movement | 3 | The bearer is mute in interactions | Thieves |
| Ash Mirror | Shows a target's limb states | 6 | Panic chance for a low-resolve bearer | Duellists |
| Rustbloom | Weakens metal armour in an area | 2 | Also hits the bearer's own gear | Scrappers |
| Sighborn Seal | Makes another artifact safe | 1 | None; only a Sighborn can use it | Everyone |

## Medicine

1. **Field:** a bandage stops bleeding; a splint holds a broken limb at "bruised" for movement; both depend on skill.
2. **Camp:** a doctor treats in a bed; treatment quality (skill and poultice) lowers the infection chance from 60% to 5%.
3. **Infection:** untreated, it worsens one limb state per day.
4. **Convalescence:** three times faster in a bed than on a bedroll; a destroyed limb is amputated.
5. **Doctors** learn by treating and from mentors.

## Prosthetics

| Tier | Limb | Efficiency | Trade-off | Maker |
|---|---|---|---|---|
| 1 | Wooden peg or hook | 55% | Free to make; a hook arm counts as a weapon | Any carpenter |
| 2 | Strapped Lowkin limb (wood, rope, scrap) | 75% | Low durability, chafes on long marches | Lowkin craftsman |
| 3 | Scrap-iron limb | 90% | Heavy: more encumbrance, no swimming | Scrap smith |
| 4 | Saalmun-ceramic limb | 110% | Never bleeds; needs a salvaged plate and a rare fitter | Rare fitter |

Every tier can be upgraded in place. Losing a limb becomes a goal that opens a build, not only a lost value.

## Left out

Detailed part-by-part smithing, damage conversion, crafting artifacts, more than two armour layers, epidemics, hidden penalties.

## First-version targets

1. Each weapon class is the best choice in at least one of six standard matchups in simulation.
2. Playtesters spend under 5% of a session in inventory and repair screens.
3. At least 30% of maimed characters stay in the active squad with a prosthesis.
4. Infection causes under 10% of deaths when a doctor is present, and over 40% when none is.
5. Each artifact is used at least once in half of 20-hour playtests.

## Equipment by category and wild loot on the whole map (M-2122, M-2115)

- **Equipment.** Each body category has at least three kinds: back (short cloak, fur mantle), under (long tunic, padded undershirt), torso (jerkin, brigandine), belt (rope, leather, pouch belt; no look), legs (wool trousers, leather chausses), hands (mittens, gauntlets), pack (satchel, frame rucksack) and feet (sandals). Each has its definition in `content/field-inventory.ts`, labels in both catalogs and a protection value. Weapons (axe, mace) and tools (hatchet, sickle) wait: combat knows only the sword and the knife.
- **Looks.** A new kind that has no model of its own wears the garment of a base kind: `src/sim/item-looks.ts` is the table, copied per layer into `figure-equipment.ts` (render) and `item-icons.ts` (ui); `equipment-variety.test.ts` keeps the copies equal and checks the categories.
- **Wild loot.** Berry bushes, herbs and chests are laid on the whole map by `src/app/wild-cells.ts` (a cell of 64 m for plants, 320 m for chests, a deterministic chance per cell) and streamed around the leader by `region-wild-stream.ts` (laid at 240 m, shown at 280 m, dropped at 360 m). The density per biome is still to come.
