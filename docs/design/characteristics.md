# Characteristics

Approved by the operator on 2026-12-05. All values are starting points to tune in simulation and playtests.

## Principles

- **Everything is trained by doing**, as in Kenshi. No points are spent at creation, and there are no levels or classes.
- **No innate gifts.** A people gives no attribute or skill (see "No cursed peoples" in [creatures and peoples](creatures-and-peoples.md)). The origin and the trade chosen in the creator give a small head start, and play does the rest.
- **The simulation owns the numbers.** Values, gains and their effects live in `src/sim/` as deterministic code. The interface shows levels and words, never formulas.

## Attributes

There are four attributes, each from 1 to 100. Nobody trains an attribute directly: each one rises with the activities listed below.

| Attribute | What it changes | Trains when the character |
|---|---|---|
| Strength | Carry limit, melee damage, knock-down chance | Carries a load near the limit, hits, digs, chops |
| Toughness | Limb resistance, bleeding speed, fatigue | Walks loaded, takes hits, works while tired |
| Agility | Movement and attack speed, dodge chance | Runs, dodges, fights with a light weapon |
| Perception | Detection range, ranged accuracy, search speed | Scouts, aims, searches containers |

French labels: Force, Endurance, Agilité, Perception.

## Skills

There are ten skills, each from 1 to 100, in four families. Each one is already called for by another design page.

| Family | Skill (French) | Used by |
|---|---|---|
| Combat | Melee (Mêlée), Ranged (Tir), Parry (Parade) | The weapon classes in [items and medicine](items-and-medicine.md) |
| Survival | Stealth (Discrétion), Medicine (Soins), Cooking (Cuisine) | Detection in [the Closes](closes-and-long-term.md); field and camp care |
| Work | Crafting (Artisanat), Building (Construction), Lockpicking (Crochetage) | Item quality; camp buildings; lock rolls |
| Society | Haggling (Marchandage) | The Haggle verb in [social systems](social.md) |

## Progression

- Each use of a skill or attribute gives experience. The gain is scaled by the difficulty of the action: a harder lock, a stronger opponent or a heavier load trains faster.
- The gain shrinks as the level rises. Going from 10 to 20 takes a few in-game days of practice, while going from 80 to 90 takes a season.
- Nothing decays. A wound can lower an attribute until it heals: a broken arm halves Strength for that arm's actions.
- Every gain is a simulation event, so the journal can say "Maëlle a progressé en Tir (24)".

## Starting values

Every attribute starts at 10, and every skill at 1. The creator then adds:

| Choice | Bonus |
|---|---|
| Origin: Lowkin of Thistlewake | Toughness +5 |
| Origin: Gleaner | Perception +5 |
| Origin: Ford ferryman | Strength +5 |
| Trade: Scout | Stealth +10, Ranged +5 |
| Trade: Herbalist | Medicine +10, Cooking +5 |
| Trade: Carpenter | Building +10, Crafting +5 |
| Trade: Hunter | Ranged +10, Stealth +5 |

## On the character sheet

- The four attributes appear as numbers. The skills appear by family, each with a bar and its level.
- Hovering a skill shows what it changes and the last thing that trained it.
- A skill that rose in the last in-game day is marked by a small ochre tick.

## Playable region

The field session uses the saved origin and trade when available. New characters and legacy saves without these fields start as Lowkin scouts of Thistlewake. The first squad member trains Agility by running, Toughness by walking with a load, Strength by carrying near the limit or gathering wood, Perception by searching the mill chest, and Medicine by using a bandage. Carry capacity uses Strength. Movement pace uses Agility and the encumbrance tier. Other practice actions are available to simulation callers as their gameplay is added.

Each activity supplies its difficulty and the game hour. Higher levels require increasingly more practice per level. Each level rise records its game hour, emits a journal event and can mark the skill for the following 24 in-game hours. Saving keeps levels, partial experience and the last practice action.

### Skill effects in the field

- **Medicine.** The Medicine level of the member who uses a treat item, not the patient, scales the healing: the hours taken off a wound are the item's value times `1 + level / 100`. Level 1 is almost unchanged and level 100 doubles it. A bandage still stops bleeding first.
- **Cooking.** Cooking an item records the cook's Cooking level on it (`cookedAt`, optional, absent on raw food and on old saves, which read as 0). Eating it restores its food value times `1 + cookedAt / 200`, so a level 100 cook feeds one and a half times as much.
- **Stealth.** The distance at which a wanderer notices a member is multiplied by `1 - 0.4 * level / 100`, so level 1 is almost unchanged and level 100 cuts it by 40 percent, on top of the gait factor. Travelling at the sneak gait practises Stealth with the effort of the leg.
