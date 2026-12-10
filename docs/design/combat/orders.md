# Combat orders: focus, hold here, fall back

The three stances (Attaquer, Tenir, Fuir) say how a member fights; they never say where. Three orders add the
smallest useful control on top of them, each given to the selected members and shown on the member card.

## The orders

- **Focus** (Cibler): hold right on a hostile, "Attaquer". The selected members take the attack stance and keep
  that hostile as their target whatever the threat, until it falls, runs out of sight or another order comes. This
  is the existing target order; the card now says it ("cible un ennemi").
- **Hold here** (Tenir ici): hold right on the ground, "Tenir ici". The selected members walk to the point and take
  the hold stance there. In a fight, one moved off its post (pushed aside by the spacing, or after the walk was cut
  short) walks back to it, then stands and fights only what comes within reach. Card: "tient sa position".
- **Fall back** (Se replier ici): hold right on the ground, "Se replier ici". The selected members take the flee
  stance and run for the point, not away from the nearest hostile; on reaching it they switch to hold there, as if
  ordered to hold it. Card: "se replie", then "tient sa position".

## Interruption

Any new order replaces the one under way: a stance key (B, K, U) or button, a move order on the ground, or another
of these orders.

## Rules

- Orders live with the fight's aim (`MemberAim.posts` beside `targets` and `manual`): deterministic, no clock and
  no randomness, so the same fight with the same orders plays the same way.
- A post is reached within half a metre. Several members take one place each on a ring round the point, as a move
  order spreads them, and each holds its own place.
- Orders are not saved: a loaded game starts with none, its members keeping their stance.

## Proof

- `src/app/region-orders.scenario.test.ts`: a member told to hold walks back to its post in a fight and holds
  there; one told to fall back runs to the point past a hostile, then holds; the same orders give the same fight.
- The `orders` capture scenario: each order given with the real mouse on two members facing a raider, and the K
  key clearing the focus.
