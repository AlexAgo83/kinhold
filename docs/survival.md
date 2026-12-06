# Survival

Each member has three needs on a 0 to 100 scale, shown on the card and the character sheet. `src/sim/field-character.ts` owns the rules.

## Needs over time

- **Hunger** (100 is sated) falls by 1 an hour. A new character starts at 72, so it starves in about three days if it never eats. A ration restores 30.
- **Fatigue** (0 is rested) rises by 1.5 an hour, and each finished walk adds to it by its length: running costs three times as much as walking.
- **Morale** drifts by up to 2 an hour toward a level the other needs allow: about 70 when fed and rested, lower as hunger passes below 60 and fatigue above 40.

Time passes on the needs whenever they are read, and a save stores them with the hour they were read, so a loaded game picks up where it stopped.
