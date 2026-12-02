# Event director

Approved by the operator on 2026-12-02. Values are starting points to tune in simulation and playtests.

## Role

The simulation decides what is true: faction needs, raids, prices, weather, creature behaviour. The director never creates power out of nothing. It does three things only:

- it chooses **when** an action the simulation already wants takes place;
- it chooses **which** of the valid candidates takes place;
- it fills quiet stretches with small incidents drawn from the existing world state.

A raid stays "visible stock times faction need times distance"; the director only controls its timing window, within the 12 to 24 hour warning and the three-day protection of a new site. There is no hidden adaptation multiplier.

## Inputs

- Tension, from 0 to 100, decaying over time, fed by combat, wounds and hunger.
- Visible wealth (what factions can see, not what the company owns).
- Recent losses over the last seven days: deaths, desertions, lost caravans.
- The squad's bonds and grudges.
- Player activity: travelling, building, fighting.
- In co-op, which players are online and whether they are together or spread out.

## Outputs, by family

- **Threat:** a raid by the faction with the highest need; a pack tracking a wounded squad.
- **Economy:** a spill leak, a late caravan, a credit offer from the Wheelwrights' Compact.
- **Social:** a Tally Gang claiming a debtor; a trade offer from the Hillwake.
- **Phenomena:** a Sigh drifting toward a site; the Stilled recruiting a member with low morale.
- **Weather:** a storm closing a route during a peak.
- **Memory:** desertion warnings and bond scenes.

## Pacing

- Build-up, then a peak when tension crosses the threshold set at world creation, then a guaranteed relief of at least two in-game days with no major threat; recovery events (healers, buyers) are preferred during relief.
- Each family has its own cooldown; at most one major threat per site per window.
- In co-op, threats target sites, not players. Sites of offline players run in the far simulation with no peaks, and players who join late do not raise the threat.

### The Ford playtest

The valley clock starts when the player resumes. The opening list never pauses it. Previously the scripted night step began the clock after bandaging and used the lasting arm wound to lure a full pack, even after the bleeding had stopped. A night hunt can now leave tracks near the occupied wreck on day one. The first combat pack can appear from day two if there are still hunting wolves nearby and a warning was logged at least an hour ahead. Up to two wolves approach the wreck. Raids stay behind the three-day and warning gates. Every resolved peak starts the two-day relief window. The Ford uses the first-time protection by default and lets even a downed company recover after a fight during its first ten days.

## Personal events

Each event declares the roles it needs (for example a grudge holder and the target of that grudge, alive in the far simulation). The director proposes it only when real squad memory can fill those roles. Example: a mercenary captain who survived a fight and holds a grudge is hired by the faction that wants the squad's food, and the raid warning names him. There is no promotion hierarchy that evolves in reaction to the player: only memories and grudges of existing people.

## Chronicle

Story patterns (betrayal, revenge, last stand, rise from ruin, Sigh survivor) are matched against the event log; matches become chronicle entries with a rarity score. The director may nudge an unfinished pattern toward its payoff (a grudge target seen nearby), always within the simulation's rules.

## Legibility

Every event carries a cause line, for example: "Dust Teeth raid: hunger 82%, saw your granary, two days away." Relief is shown as "the roads are quiet". No multiplier is hidden.

## Presets

Three director presets at world creation, mapped onto the hostility, raid warning and failure-floor sliders. Working names, to be finalised in the lore: a steady rising curve, a gentle one with low peaks and long relief, and a random one still bound by the three-day protection and the failure floor.

## Determinism and tests

- The director runs on the server tick with its own random stream derived from the world seed and the day number, and reads only snapshots of the simulation.
- Scenario tests run a golden seed and a scripted squad over 30 in-game days and check which events fired and when.
- Property tests check the invariants: no raid before day three, a warning of at least 12 hours before every raid, relief after every peak.

## Left out

An adaptation multiplier tied to deaths, events with no source in the simulation, text written at runtime by a language model, an enemy hierarchy that evolves in reaction to the player, difficulty scaled per player.

## First-version targets

1. At least 70% of playtesters retell, unprompted, a story involving a named person.
2. At least one high-rarity chronicle entry every three in-game days, and every entry traceable to logged events.
3. Zero broken invariants across 10,000 seeded runs.
4. At least 90% of testers call a raid fair after reading its cause line.
5. In four-player co-op, threats per site differ by 20% or less between players who joined late and those present from the start.
