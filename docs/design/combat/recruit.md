# Sparing and recruiting a beaten raider

Raiders are characters like the members: characteristics, body, wounds, morale and gear. A raider the company has
beaten can be spared, and a spared raider can be asked to join. The rules live in `src/sim/recruit.ts`,
deterministic: they read the raider, the company and the roster, never chance.

## Spare

- A raider is beaten when it has broken (it flees: its band broke, or it is down to under 30 % of its health) and a
  standing member is within 3 m of it: it is cornered.
- While a raider is beaten, its right-click menu shows **Épargner / Spare**. The action is not shown otherwise.
- A spared raider stops fighting and stands where it is. It keeps its body, wounds, characteristics and gear. The
  members no longer strike it, other hostiles leave it be, and it no longer counts for the fight being on.
- A raider's own morale moves as a member's does: a blow costs it 4, a bad wound 10.

## Offer to join

The menu of a spared raider shows **Proposer de rejoindre / Offer to join**. It accepts when all of these hold:

- its morale is under 40 (it is shaken),
- the company is not itself broken: no standing member is under 15 morale,
- the roster has room: a company holds at most 6 members.

Otherwise it refuses, says so in the journal, and flees again. A raider asks only once: one that refused can no
longer be spared (we read "never on the first refusal twice in a row" as no second offer after a refusal).

## The recruit

- It joins the roster at the end, with its own card, its characteristics, wounds and morale, and its gear in its own
  slots. It takes a plain name drawn from its seed and the plain look of a man; its raider face is not kept.
- Its loyalty starts at 20 and drifts toward its morale, one point a game hour, shown on its card. Loyalty does
  nothing else yet.
- Joining saves the game as it stands with the recruit in the roster and loads it, as loading from the menu does.

## Saving

A recruit is saved as any member. Its loyalty is an optional field of the member's sheet: older saves have none and
show none, so the save version does not change. A spared raider is saved with the pack (`spared`, `refused`).

## Proof

- `src/sim/recruit.scenario.test.ts`: when a raider is beaten, a refusal, an acceptance, a full roster, a broken
  company, no second offer, loyalty drifting toward morale.
- `src/app/region-recruit.test.ts`: the recruit becomes a member with its gear, and round-trips through a save.
- The `recruit` capture: spare, refuse, spare and accept, the recruit on its card.
