# Exposure: cold nights and rain

Night and weather now matter. A member left out in the cold or the rain without enough on wears down slowly; worn
garments, and a lit campfire, keep them from it. The rules live in `src/sim/exposure.ts`, deterministic: they read the
game clock (night runs from 22 h to 6 h), the minimal weather of `src/sim/weather.ts` and the garments worn. Their
numbers are private to the module.

## Warmth

- A night asks for 6 points of warmth, rain adds 4 (so a rainy night asks for 10, a rainy day for 4).
- Each worn garment gives warmth by its family: a tunic 3 (wool), a mail coat 1 (it counts less than wool), trousers
  2, boots 1, a shirt 1, a cloak 3, a hood 1, gloves 1. A weapon or the pack give none.
- Dressed in shirt, tunic, trousers and boots a member has 7: covered on a dry night and on a rainy day, soaked on a
  rainy night unless a cloak and hood bring it to 11.
- Within 4 m of the lit campfire nobody is cold, whatever they wear. There is no other shelter yet.

## The cost

Each point of warmth short costs 1 fatigue and 0.3 torso health an hour. A member in a shirt on a dry night is 5
short: 5 fatigue and 1.5 torso health an hour, so a whole night out costs about 40 fatigue and 12 health.

## On the card

The activity line of the member card ends with one word on how they stand: **au chaud / warm**, **couvert contre le
froid / wrapped against the cold**, **transi / chilled** or **trempé et transi / soaked and chilled**.

## Saving

Nothing new is saved: exposure is read from the clock, the weather and the garments, so the save shape and version
do not change.

## Proof

- `src/sim/exposure.scenario.test.ts`: warmth by garment; a dry day; a cold night bare, dressed, by the fire; rain at
  night dressed and cloaked, rain by day dressed and in a shirt.
- `src/app/field-exposure.test.ts`: a night out in a shirt tires and wears the torso, dressed or by the fire it does
  not.
- The `exposure` capture: a cold night with one member in a shirt and one dressed, then the same pair in the rain.
