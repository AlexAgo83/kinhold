# NPC life: from the campfire to society

The world is one large simulation. Every person in it exists for a reason, serves a need, and lives on until they die, whether the player is there or not. A city is not placed: it is what a camp becomes when it lasts and grows. This note starts at the beginning, a handful of people around a fire, and builds society one layer at a time.

## A person without a player

An NPC is a character like a member of the company, with nobody at the controls. It has the same needs (hunger, fatigue, morale), the same wounds by body part, the same inventory and the same combat. Raiders already follow this rule. What an NPC adds is a will: a routine that chooses, every few seconds of game time, what it does next.

Every hand an NPC needs already exists for the members: pick berries and herbs, hunt, skin a carcass, cook at a fire, sit and lie down to rest, treat a wound with herbs, fight. The work here is the deciding, not the doing.

## Three layers

1. **Needs.** Each NPC knows what it lacks, and the most urgent lack wins: it is hungry and food is at hand, it eats; it is night, it goes to its bed; it bleeds, it treats the wound or looks for someone who can.
2. **Standing tasks.** Each NPC keeps an ordered list of tasks it does whenever its needs leave it free: keep the fire, gather, hunt, cook, stand guard. It takes the first task on the list that makes sense at that moment. These are routines, not quests: they never end, they come back every day.
3. **The camp.** A group shares a place (a fire, beds), a store and a list of what it lacks: days of food left, wood for the fire, beds, a guard for the night. The camp gives each lack to the member best suited to it. **A role is not a label: it is a standing assignment born from a need of the group.** The one who hunts most becomes the hunter, and hunts better for the practice.

## How society grows

Each role appears only when its need exists, so the order follows from the simulation, not from a script.

| Step | Need that opens it | Role |
|---|---|---|
| 1 | One person must eat, sleep and heal | none: survival alone |
| 2 | Several people share a fire and a store | helping each other: feed the wounded, defend the camp |
| 3 | Threats come back; the store runs low | guard; hunter and gatherer |
| 4 | Cooking for all beats each cooking alone | cook |
| 5 | Hides pile up from the hunt | leatherworker, making armour for the group |
| 6 | A surplus, and another group to trade with | seller of the surplus |
| 7 | Travellers, a steady kitchen and a surplus of meals | innkeeper |

Farmers, smiths and the rest of a city come the same way, each from a need the camp already feels.

## Where people come from, and where they go

- **Founders.** World generation places the first people, alone or in small groups, each with a reason to be where they are.
- **Newcomers.** A camp with a surplus and room draws people in; a starving or beaten camp loses them.
- **Births.** Settled camps grow from within, once food and shelter allow.
- **Death.** Hunger, wounds and fights end a life. Nobody ages: a life has no time limit, and passing days and seasons never wear a person out (operator decision, 2026-12-10). The person stays dead; what they owned stays where they fell or passes to their camp. Without newcomers and births the world would empty, so the three sources above are part of the design, not a later extra.

## Living out of sight

A camp keeps living when the camera is far: it eats from its store, gathers, loses people and gains others. Far from the camera the coarse simulation (`prod_004`) runs it in coarse steps; near the camera every person is drawn and acts in full. Coming back to a camp shows the result of the time spent away, never a reset.

## The player and a camp

The player meets a camp as it is: it may trade, take on a member, ask for help, or be raided. A camp remembers what the company did to it, as members do.

## Open questions

- How fine the coarse simulation of a far camp is: a daily balance of food and people, or each person in coarse steps.
- How a camp splits when it grows too large, and how a new camp picks its place.
- How skill grows with practice, and how fast.

## Step 1 in detail: one NPC survives alone

The first playable step is a single NPC in Thistlewake that survives on its own for several game days, seen and captured in game.

- **Fire.** It makes a fire at its spot and keeps it lit at night.
- **Bed.** It has a bed by the fire and sleeps there at night: fatigue falls as it does for a resting member.
- **Food.** When hunger falls below a threshold it gathers berries, or hunts and skins game, then cooks the meat at its fire and eats.
- **Healing.** When it is wounded it picks healing herbs and treats the wound; it rests until a broken leg heals.
- **Danger.** When a wolf or a raider comes close it flees or fights by the same rules as a member.
- **Persistence.** A save keeps the NPC, its fire, its bed and its needs; a loaded game picks up where it stopped.
- **Out of sight.** Far from the camera its needs still move and it still eats, sleeps and heals in coarse steps.
- **Death.** It can die of hunger or wounds; a dead NPC stays dead.

Acceptance: over three game days at speed with no player action, the NPC is alive, its hunger stays above the starvation threshold, it sleeps every night by its fire, and a wound it takes heals; the run is deterministic from its seed, covered by a simulation test, and shown on in-game captures with real input in both themes.
