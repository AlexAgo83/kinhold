# Campfire and the minimal weather

A camp for the survival loop: a member lights a fire where the company stands, it burns for a while, and those
beside it rest better and can cook. The rules live in `src/sim/camp.ts` and the weather in `src/sim/weather.ts`,
both deterministic and with their numbers private. Game hours below last a real minute each at speed 1.

## Weather

- A day brings a spell of rain on about a third of days, drawn from the day alone: it starts between 4 h and 18 h and
  lasts two to six hours, and may run past midnight. The same hour always has the same weather, on any reload.
- The sky line of the HUD says it: "Fin d'été, ciel clair" or "Fin d'été, pluie" (English: "Late summer, clear
  sky" or "Late summer, rain").
- Nothing shows or sounds the rain yet: that is a later mission (rain, mist and its sound).

## Lighting a fire

- A member needs two pieces of gathered wood (the Gather order brings one each trip).
- The right-click ground menu shows **Allumer un feu / Light a fire** (hint: 2 bois) only when the controlled member
  has the wood, no fire burns and none is being lit. Otherwise the row is not shown at all.
- Lighting takes about five seconds (0.08 game hours) where the member stands, and costs the wood. The journal
  says when it starts and when the fire catches.
- In the rain six tries in ten fail, drawn from the moment the try ends, so the same try always ends the same way.
  The wood is spent all the same.

## The fire

- It burns four game hours, then goes out; the journal says so. Only one fire burns at a time.
- It shows in the world as a few crossed logs and a flame, with a warm light that comes up as the day goes. A spent
  fire leaves its dark logs.

## By the fire

- A member within 4 m of a lit fire loses 6 more fatigue an hour, and gains 2 morale an hour, on top of resting or
  standing.
- Raw food cooks there as it does at work, and rations now cook into a **hot meal / repas chaud**, which feeds 45
  where cold rations feed 30.

## A resident

A resident (docs/design/npc-life.md, step 1) lights and keeps its own fire by the same rules: two wood, five seconds, six tries
in ten failing in rain, four hours of burning. Nothing here changed for the company.

## Saving

The fire and a try at lighting under way are saved with the session as an optional `camp`; older saves have none,
so the save version does not change.

## Proof

- `src/sim/weather.test.ts`: the same hour gives the same weather; spells come on about a third of days.
- `src/sim/camp.scenario.test.ts`: two wood, lighting then catching when dry, many failures in rain, four hours of
  burning, warmth within 4 m only while it burns.
- `src/app/region-camp.test.ts`: lighting from a member's wood, the journal, burning out, the save; the rest and
  morale bonus by the fire; rations cooked into a hot meal.
- The `camp` capture at dusk: the menu offering the fire, lighting, the fire, the company sitting round it.
