# Sparing and recruiting a beaten raider

Raiders are characters like the members: characteristics, body, wounds, morale and gear. A raider the company has
beaten can be spared, and a spared raider can be asked to join. The rules live in `src/sim/recruit.ts`,
deterministic: they read the raider, the company and the roster, never chance.

## Spare

- A raider is beaten when it has broken (it flees: its band broke, or it is down to under 30 % of its health) and a
  standing member is within 3 m of it: it is cornered.
- While a raider is beaten, its right-click menu shows **Épargner / Spare**. The action is not shown otherwise.
- A spared raider stops fighting. While it waits to be asked it walks after the nearest standing member, at 1.3 m a
  second, and stands once within 2.5 m. It keeps its body, wounds, characteristics and gear. The members no longer
  strike it, other hostiles leave it be, and it no longer counts for the fight being on.
- A raider's own morale moves as a member's does: a blow costs it 4, a bad wound 10.

## Offer to join

The menu of a spared raider shows **Proposer de rejoindre / Offer to join**. It accepts when all of these hold:

- its morale is under 40 (it is shaken),
- the company is not itself broken: no standing member is under 15 morale,
- the roster has room: a company holds at most 6 members.

Otherwise it refuses, says so in the journal, and runs off away from the company. A raider asks only once: one that refused can no
longer be spared (we read "never on the first refusal twice in a row" as no second offer after a refusal).

## The recruit

- It joins the running company where it stands, at the end of the roster, with no reload and no saved game made.
  The journal says "{name} rejoint la compagnie" / "{name} joins the company".
- It has its own card, its characteristics, wounds and morale, and its gear in its own slots. It takes a plain name
  drawn from its seed. Its figure in the world keeps the face, hair and build the raider was drawn with: the member
  carries the raider's seed (`character.seed`), and the scene draws it from that seed as it drew the raider.
- Its loyalty starts at 20 and drifts toward its morale, one point a game hour, shown on its card. A recruit under
  15 loyalty whose morale is under 30 refuses orders: moves, stances, waiting, sitting and lying. The journal says
  "{name} refuse l'ordre" / "{name} will not take the order", and the other chosen members carry it out.

## Saving

A recruit is saved as any member, its figure seed with its character. Its loyalty is an optional field of the
member's sheet: older saves have none and
show none, so the save version does not change. A spared raider is saved with the pack (`spared`, `refused`).

## Proof

- `src/sim/recruit.scenario.test.ts`: when a raider is beaten, a refusal, an acceptance, a full roster, a broken
  company, no second offer, loyalty drifting toward morale, a spared raider walking after the company, a refused one
  walking away, a recruit low in loyalty and morale refusing orders.
- `src/app/region-recruit.test.ts`: the recruit becomes a member with its seed and gear, and round-trips through a
  save.
- The `recruit` capture with the real mouse: spare, refuse, spare (it walks over) and accept, the recruit joining
  with no reload and no new saved game, the recruit on its card.

## Known limits

- The portrait on the recruit's card is the plain man's, not its world face.
- A recruit never leaves the company; low loyalty only makes it refuse orders.
- A spared raider walks straight to the company, through water too, and is dropped if a new band arrives while it
  waits.
