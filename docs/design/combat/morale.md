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
| 70 and up | ferme / steady | strikes 15 % quicker |
| 40 to 69 | calme / calm | as before |
| 15 to 39 | ébranlé / shaken | hesitates: 40 % longer between blows |
| under 15 | à bout / breaking | wavers 2 s, then breaks: takes the flee stance and runs, the journal says so |

A broken member rallies to the stance they had once morale is back to 40, and the journal says that too. A stance
the player sets on a broken member replaces the one they would rally to; under 15 they waver and break again.

## Saving

Morale is saved with the profile as before; its shape does not change. The wavering clock and the stance to rally
to are not saved: a game loaded mid-rout keeps the member fleeing until the player gives a stance.

## Proof

- `src/sim/morale.scenario.test.ts`: the thresholds, the cost of a bad wound, wavering then breaking then rallying,
  and blows struck in ten seconds at steady, calm and shaken morale.
- The `morale` capture scenario: a member at the end of their nerve, set on a raider with the B key, wavers, breaks
  and flees.
