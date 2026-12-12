# Camp residents: audit against the bandits

Audit of M-2121, 2026-12-12. Measured on the real game and in the simulation, not read from the code alone.

## Movement: no teleport found

- Real game, GPU, a new game at x10 for 150 s: 1013 samples of 5 residents, no step longer than a run allows
  (1.7 times the walking pace, with 50 percent slack); they gathered, foraged, lit the fire, idled and slept.
- Simulation, `src/sim/resident-continuity.scenario.test.ts`: a camp of 5 stepped for 24 hours in ten minute
  steps, seen for six hours then out of sight for six, never moves a resident farther than a run covers in the step.
  Out of sight the steps are 15 minutes long and a resident still walks at its pace: it is where its walking put it
  when the company comes back, not placed.
- If the operator saw a jump, it needs the case (what the company did, where the resident was, at what hour): the
  two measurements above did not reproduce it.

## Living entities: what the bandits have and the residents lack

| Need | Bandits | Residents |
| --- | --- | --- |
| Stats and needs, wounds, death | field profile | field profile (same) |
| Inventory | a grid inventory with equipment slots | counters: wood, berries, herbs, rations |
| Gear drives the look | worn kinds pick the garments | a fixed shirt, braies and boots |
| Loot when downed | a body loot box | none: the pack vanishes with the body |
| Recruitable | yes | no |

## Slices, in order

1. The pack becomes a grid inventory with the same slots as the company; the counters become items.
2. A resident wears what its inventory holds, and the figure follows it (the garment table of `figure-equipment.ts`).
3. A dead or downed resident leaves a body loot box with its inventory.
4. A resident can be recruited into the company, as a bandit can.
