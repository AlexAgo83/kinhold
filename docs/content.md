# The Ford content

[The Ford table](../content/ford.ts) defines a 500 m square valley, its
landmarks, supplies, and starting population. Coordinates are zero-based
`x, y` cells on the prototype's 64 by 64 grid. The cell size is 7.8125 m.

Keep the river centred on the boundary between the two middle region
columns. The seed varies the width of each bank and the terrain costs.
The ford opens the only crossing and must include the prototype's region
gate at row 28. Keep landmarks on dry cells reachable from their banks'
gates. The toll post shares its position with a villager workplace.

[Create the simulation](../src/sim/ford-simulation.ts) with the table and
a seeded stream. Advance it by elapsed microseconds. A half-second tick
moves travellers one cell, and 960 ticks make a full eight-minute day.
The snapshot contains the current time, food, and actor state. Each call
to advance returns the meal, raid decision, and loot events it produced.

Villagers work by day, bring in the harvest at noon, and eat at home.
The Dust Teeth scout in daylight and may raid at dusk if they are hungry
and can see food. A store is visible when marked exposed in the table
and within scouting range. Raid candidates are scored from visible food,
hunger, and distance. Loot goes back to camp to feed the raiders. The
wolf pack roams via the ruin at dusk, feeds at its hunting ground after
midnight, and returns to its den at dawn.

Run `npm test -- src/app/ford.scenario.test.ts` to exercise three seeded
days, verify the ford crossing, and replay the simulation in different
time batches.
