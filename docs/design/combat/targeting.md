# Group combat: who fights whom

Operator request, 2026-12-08: think of ten against ten, not one duel. Before this, every attacker took the nearest opponent, so a whole side piled onto one target while the others stood free, and attackers recomputed their place round the target from their own bearing each step, so a fighter that could not reach its place circled round the target without ever striking. These rules replace that, for hostiles hunting members and for members on the attack alike. Code: `src/sim/pack-aim.ts`, used by `src/sim/pack.ts` for hostiles and by `src/app/region-pack-goals.ts` for members.

## 1. Spread first

- A fighter that has no opponent, or whose opponent fell, ran or left its sight, is given one. Fighters needing one are served nearest first, so the closest pairs form first.
- The opponent is the one with the lowest cost: the distance to it, plus 4 m for every attacker already on it. Every opponent in reach of the choice gets one attacker before any gets a second.
- Once every opponent has one, extra attackers stack where the cost is lowest after a bonus for wounds: an opponent that has lost half its health counts 3 m nearer. The most wounded opponent draws the extra attackers.
- **Places on a target.** A man takes one attacker at a time and a wolf two. When the attackers' side outnumbers the other (more hostiles in the fight than members standing, or more members on the attack than hostiles still fighting), a man takes two, so in three against two nobody stands idle; with even sides or fewer attackers it stays one. While a wolf is striking or reeling from a blow, it takes only one new attacker; those already on it keep their place. This is the cap the spread respects: a full target is not chosen. Hostiles and members follow the same rule.
- **Waiting.** A fighter with every opponent in sight full goes to a ring 2.5 m outside the strike reach of the nearest opponent: it closes in to the ring from further off and steps back out to it from nearer. On the ring it manoeuvres instead of standing: it walks round it (1.2 m/s for a hostile, a stride a step for a member, neighbours turning opposite ways), facing the opponent. Waiters queue by the time they started waiting: when a place frees, the one waiting longest takes it. Nobody waits while some opponent in sight has a free place.
- **Stepping in.** An attacker reeling from a blow (0.7 s) does not count against its target's places, and one that retreats (flees, or a member set to run) gives its place up: a waiter steps into the place at once. The reeling attacker keeps its target.

## 2. Threat

- Every fighter keeps a threat table: the damage each enemy has dealt it, fading by half every 3 s.
- A fighter switches to the enemy with the most threat only when that threat is more than 1.5 times the threat of its current target, at most once every 2 s, and only to an enemy with a free place. Several enemies hitting one fighter thus pull it in proportion to the damage each deals, without flicker.
- A target that is gone (dead, fled out of reach, out of sight) is replaced at once by the spread above.
- **Answering a blow.** A fighter whose target is out of reach and that an enemy is striking at in reach turns on that enemy at once, past the places cap: it does not need to move. Without this, a hunter whose prey stood inside the press kept trying to reach it while the man cutting at it went unanswered.
- **Manual targets.** A member the player sends at a hostile ("Attack" in its menu) keeps that target whatever the threat says, and ignores the places cap, until the target falls or the stance changes. Without an order, the rules above choose.

## 3. Attack places

- Each target has places on a ring at strike reach, at fixed bearings round it: six round a man, eight round a wolf, the first facing north. They move with the target but never turn with it or with the attacker.
- An attacker claims the free place nearest to it when it takes its target and keeps it while it keeps the target. It runs straight for it and strikes once in reach. It does not take another place because the target moved, so there is no circling.
- A hunter held up on its way (see Held-up hunters in [combat.md](combat.md)) moves on to the next place round the target, the next free one if that is taken.
- A place within a body's width (0.9 m) of another hostile standing still is taken, so two places round neighbouring targets never put two bodies on one spot. For members, places within 0.9 m of where another member stands or is going this step are taken too.
- **Walking round bodies.** On the way to its place a fighter walks round the bodies in its way instead of through them: the first body the straight way would cross is passed on the side the fighter already leans to (`steer`). Its own target counts too, by as much as the place leaves, so a place behind the target is reached round it.
- **No leading an oncoming target.** A member aims where a running target will be only if that target is not coming at them. Leading a hunter that runs at the member backed the member away as it closed, and the two ran across the map together.
- Members follow the same rule: one already in reach of its target holds where it stands instead of making for its place, unless another member stands on that spot.

## 4. Bodies

- Bodies part softly by their real size (`separate` in `src/sim/pack-spacing.ts`), at most 8 m/s: faster than any fighter runs, so one running into another never sinks in. It was 4 m/s, slower than a running raider.
- A body that is not striking yields to one that is: of two hostiles sunk into each other, one striking and one not, the one not striking takes the whole push. Two striking, or two not striking, share it.
- A hostile and the member it strikes stand at strike reach, outside each other's bodies, and do not push each other. Members are never moved by this; the movement simulation owns them, and their figures part from one another as drawn (`partFigure` in `src/render/member-spread.ts`).
- A held-up hunter that gave up stands 2.5 s before it tries again (it was 4 s), so no fighter idles for more than three seconds.

## Reeling

A fighter hit in the last 0.45 s (the stagger the view plays; under the quickest strike interval, 0.8 s) does not parry: a blow on it lands at the attacker's full chance. The next attackers on a reeling target benefit, as a group should.

## Proof

- Unit tests in `src/sim/pack-aim.test.ts` for the cost, the cap, the threat switch, the places and the queue: three raiders on two members leave none idle, two on two stay one each, and a fifth raider on two members circles the ring facing its prey and steps in when a hunter reels. `src/app/region-pack-goals.test.ts` checks the same three cases for members.
- `src/app/region-pack-mass.scenario.test.ts`: ten members against ten raiders, members steered by `memberGoals` and walking on their own orders, with the raiders in a line facing them and in one clump off to one side. Every fighter is engaged within 8 s (1.9 s facing, 3.4 s in the clump), no fighter is away from its target without closing on it for more than 3 s (none ever is), no two bodies come within 0.5 m of each other (hostiles where the fight puts them, members as their figures are drawn), and the ten raiders and ten members are all paired with distinct opponents.
- A GPU capture of a mass fight (`tools/capture.sh <branch> mass`).
