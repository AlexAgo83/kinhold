# Morale in a fight

Morale (0 to 100, on each member's card) now drives how a member fights. The rules and their numbers live in
`src/sim/morale.ts`, deterministic: they read the fight clock and the morale, never chance.

## What moves it

- A blow taken costs 4, a bad wound (15 health or more in one blow) costs 10.
- A companion going down costs the others 10.
- A hostile slain or running gives the others 6; a band breaking (the fight won) gives 10.
- Out of a fight morale drifts toward what hunger and fatigue allow, 2 points an hour, twice as fast at rest.

## What it does

| Morale | Shown as | In a fight |
| --- | --- | --- |
| 70 and up | ferme / steady | strikes 15 % quicker and parries 2 levels better |
| 40 to 69 | calme / calm | as before |
| 15 to 39 | ébranlé / shaken | hesitates: 40 % longer between blows |
| under 15 | à bout / breaking | wavers 2 s, then breaks: takes the flee stance and runs, the journal says so |

A broken member rallies to the stance they had once morale is back to 40, and the journal says that too. A stance
the player sets on a member replaces the one they would rally to and holds while their morale stays under 15: they
neither waver nor break again until it has climbed back over 15.

## Saving

Morale is saved with the profile as before. Each member's nerve (the wavering clock, the stance to rally to and
whether the player's order holds them) is saved with the pack as an optional `nerves` list: a game loaded mid-rout
keeps the member fleeing and rallies them to their old stance once morale allows. An older save without it loads
with no one wavering or broken, as before, so the save version does not change.

## Proof

- `src/sim/morale.scenario.test.ts`: the thresholds, the cost of a bad wound, wavering then breaking then rallying,
  and blows struck in ten seconds at steady, calm and shaken morale.
- `src/sim/morale.scenario.test.ts` also proves that an order holds under 15 and that a steady member is bitten less.
- `src/app/region-pack-session.test.ts`: the nerves come back from a save, and nonsense in them is dropped.
- The `morale` capture scenario: a member at the end of their nerve, on the attack, meets a raider, wavers, breaks and
  flees; saved from the menu and loaded, they still flee; the K key holds them with no new break; loaded with morale
  back to 45, they rally to the attack.
