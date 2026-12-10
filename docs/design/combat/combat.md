# Combat, version one

Approved by the operator on 2026-12-06. Mockup: [combat.html](combat.html), captures [parchment](combat-parchment.png) and [dusk](combat-dusk.png), drawn over a capture of the real build.

Combat happens in the field, in real time, with the same pause and speeds as the rest of the game. No separate scene and no turns: the company keeps its place in the world, the clock keeps running, and the player steers it with stances and targets while each fighter strikes on its own. A fight is won or lost on preparation, numbers and timing more than on clicks.

## What version one covers

- One enemy: a feral pack of three ditchdogs (chiens de fossé), from the [bestiary](../creatures-and-peoples.md). They hunt the wounded and roam Thistlewake from dusk.
- Melee only, with the weapons that exist today: the knife, the sword and bare hands.
- Damage to the seven existing body parts, bleeding, knocking down and death.
- Stances, a target order, the combat banner, the journal lines and the roster state.

Left for later: ranged weapons, armour wear, capture, taming a ditchdog, carrying a downed member, the other creatures and the factions.

## How a fight runs

1. **Contact.** A pack that sees the company within 25 m turns hostile. The game pauses on its own (a setting can turn this off), a banner reads "Trois chiens de fossé attaquent. Jeu en pause." with "Reprendre" on Space, and the journal records it. Hostiles get a terracotta ring on the ground and a health bar.
2. **Stances.** Each member has one of three stances, shown on its card and switched with one key:
   - **Attaquer** (A): goes for the nearest hostile that threatens the company, or the one it was ordered to attack.
   - **Tenir** (T): stays where it is and fights only what comes within reach, with a better parry.
   - **Fuir** (U): does not fight and runs away from the nearest hostile toward the leader. A member whose mind breaks switches to it by itself.
   The default stance is Attaquer. With several members selected, the key sets the stance for all of them.
   Three orders say where on top of the stance: focus a hostile, hold here, fall back here ([orders](orders.md)).
   Morale makes a member press, hesitate or break and flee by itself ([morale](morale.md)).
   A beaten raider can be spared and asked to join the company ([recruit](recruit.md)).
3. **Target.** Hold right on a hostile: "Attaquer" sends the selected members at it, "Examiner" describes it ("Chien de fossé, blessé"). A dashed line joins each member to its target while the game is paused.
   **Inspect.** A hostile glows under the pointer. A left click selects it for inspection only: a red ring circles it, the members stay selected and get no order, and the left panel swaps the member card for a read-only sheet: kind, health bar, weapon, state (Aux aguets, À la charge, À l’attaque, En fuite) and the member it hunts. Escape, a click elsewhere or its death clears it.
4. **Exchange.** Each fighter in reach strikes on its own cadence:
   - interval: 1.0 s for a knife, 1.4 s for a sword, 0.8 s bare-handed, 0.8 s for a ditchdog bite, lengthened by fatigue and hunger as walking already is. Fights used to run at 1.6, 2.2, 1.4 and 1.2 s and felt slow; the damage of a blow was scaled down with its interval so the damage a second stays close;
   - hit chance: 50 % plus 4 points per level of the attacker's Mêlée minus 4 per level of the defender's Parade, between 10 % and 90 %; Tenir adds 15 points of parry;
   - damage: knife 9, sword 14, fists 3, bite 8, scaled by strength as it already scales work. The bite sits a little above its scaled value (7): with only smaller bites a member alone against a pack of three fell in 4 fights out of 10 instead of 7, the head and belly no longer taking the rare blow that ends it. Worn gear takes the same points off each blow, so against these smaller blows it stops a larger share;
   - under each fighter's health bar, a hairline fills during the wait for its next strike, from the fight clock and the time that strike is due (`strikeProgress` in `src/sim/combat.ts`); it shows only while the fighter strikes, and leaves once a due strike finds nothing in reach;
   - body part: legs 30 %, arms 30 %, torso 20 %, belly 10 %, head 10 % for an upright target; a bite favours the legs.
   Cut damage (knife, sword, bite) starts bleeding on the part: 1 point an hour of game time per hit there until it is bandaged.
   Worn gear takes points off a hostile's blow on the parts it covers, summed over the equipped items (`itemProtection` in `content/field-inventory.ts`): helmet 6 on the head, hood 1; gambeson 6 on torso and belly, 3 on each arm; shirt 1 on torso and belly; cloak 1 on the torso; braies 1 and boots 3 on each leg; gloves 1 on each arm. A blow reduced to 0 leaves no wound, no blood and no bleeding, and the journal reads "L’équipement de {name} arrête le coup". The reduction draws no randomness.
5. **Wounds.** Health per part works as it does today. A part at 0 is out of use: an arm drops what it holds, a leg makes the member crawl at a quarter of its pace. Head, torso or belly at 0 kills, as starvation already does. A member whose total health falls under 25 % of the maximum, or who loses 30 points in one exchange, falls down: it stops fighting, the roster tile reads "À terre", and it gets up on its own an hour after the bleeding stops. Ditchdogs leave a downed member alone while someone still stands, then go for it.
6. **Morale.** Each hit taken costs 4 morale, each member who falls costs the others 10, each hostile that dies or flees gives back 6. The mind states already exist: at "brisé" a member switches to Fuir. A ditchdog flees under 30 % health, and the pack flees once two are down.
7. **After.** The banner closes once no hostile is within 25 m. The journal keeps every line. Gear wears only in combat, as the [items document](../items-and-medicine.md) says; Mêlée and Parade gain experience from each exchange through the existing training.

## Screen (numbers match the mockup)

1. Hostiles: a terracotta ring under each, a short health bar above, the bitten member's target shown by a dashed line while paused.
2. Hold right on a hostile: "Attaquer", "Examiner", and a line with its name and state.
3. Banner under the clock: "⚔ Combat", the sentence, "Reprendre Espace". It stays while the fight lasts; while running it reads "Combat en cours".
4. Member card: the stance row (Attaquer A, Tenir T, Fuir U), what the member is doing ("Se bat contre un chien de fossé"), morale, and the wound chip with "saigne" while it bleeds.
5. Roster tiles: a crossed-swords mark on members in a fight; "À terre" on a downed member, dimmed.
6. Journal: one line per meaningful event, newest first ("Un chien mord la jambe droite de Maëlle.", "Aubrac touche un chien au flanc.", "Tiphaine tombe, blessée au ventre."). Misses and parries are not journaled.

## Changes the simulation needs

- A profile holds a list of wounds (part, bleeding, heals at), instead of the one scripted wound it has today. The scripted arm wound becomes the first entry of the list; saves upgrade by wrapping it.
- Combat rules live in `src/sim/` as pure functions of a seeded random source, so a fight replays the same from the same seed and unit tests can run whole fights in milliseconds.
- The pack and its behaviour are content and simulation. The ditchdog model is the CC0 wolf retired with the Ford (`assets/ford/wolf.glb` at commit `e060009`, Quaternius Ultimate Animated Animals), tinted a mangy brown in the render layer. Its clips cover the slice: Idle, Walk, Gallop, Attack, Idle_HitReact1 and Death. Bring its `THIRD_PARTY.md` line back with it. A missed bite has the wolf's victim block or duck, and a missed blow has the wolf hop back (`src/render/combat-poses.ts` picks the pose; the simulation is unchanged).

## Delivery slices

1. **Rules.** Wounds list with save upgrade, hit, damage, bleeding, down and death in `src/sim/`, with unit tests that run seeded fights (three members against three dogs ends within a known range of exchanges).
2. **The pack.** Ditchdog model and clips, the pack spawning at dusk, seeing, chasing, biting, fleeing; the company fights back with the default stance. Browser test: the pack attacks, the fight ends, the journal has the lines.
3. **Control.** Stances on the card and keys, the hold-right menu on a hostile, the banner with auto-pause, the roster marks. Browser test with real mouse and keys: select two members, press T, order an attack with hold right, resume with Space.
4. **Aftermath.** Bandaging stops bleeding (the sheet's existing use), getting up, morale changes and the setting to turn off the auto-pause.

Each slice is one pull request with two captures of the real build, at 1366 x 768, in both themes.

## Measurable checks

- A seeded fight of the starting company (three members, knife and sword) against one pack of three ends with the pack fleeing or dead in at least 7 runs out of 10, and with at least one member wounded in every run.
- A member alone against the pack falls in at least 7 runs out of 10.
- The game pauses within one frame of contact, and nothing moves until Space.
- Every journal line and label exists in English and French.

## Hostile groups against each other

The field's hostiles live in one list, as before, with a `kind` (dogs have none, raiders are `"bandit"`). Two groups can be on the field at once, one of each kind.

- **Groups.** A group is the hostiles of one kind. It breaks, and flees, when two of its own are dead; the other group is not affected. A day brings at most one raid and one pack, so a raid still on the field at dusk meets the pack.
- **Targets.** Who fights whom in a group (the spread of attackers, the places cap, threat, fixed places round a target and the queue of those waiting) follows [targeting.md](targeting.md). A hostile also looks for the nearest living hostile of the other kind within sight, and fights it instead of its prey when that one is closer. A hostile after a foe has no member prey (`prey` is cleared, `foe` is set). The first-sight pause only fires for a hostile hunting a member.
- **Strikes.** A hostile in reach of a foe strikes on its weapon's cadence: the chance is `hitChance(melee, foe.parry)`, the damage is the weapon's, and a foe at zero health is dead. The event is `clash` (attacker, foe, hit, slain). Sounds, floating numbers, blood and bodies follow the same paths as other blows.
- **Bodies.** Each fighter has a body measured from its model (`src/sim/bodies.ts`, held to the model files by `src/app/fighter-bodies.test.ts`): a man, raider or member, is a circle 0.8 m across; a wolf, 2.44 m nose to tail as drawn and 0.47 m wide, is three circles along its heading: its haunches (0.6 m across, 0.35 m behind its centre), its chest (0.6 m, 0.4 m ahead) and its head (0.44 m, 0.9 m ahead, reaching the snout 1.13 m ahead). The tail is left out. With only chest and haunch circles, the head stuck 0.26 m past the body and a biting wolf's snout was drawn 0.13 m past the centre of the member it bit.
- **Reach.** A hostile bites or swings within 1.4 m of a man's centre when it is a man, and within 1.7 m when either side is a wolf, so a wolf's head just touches what it bites. A member walking at a hostile stops 0.1 m clear of its body along the line between them (`outside` in `src/app/region-pack-support.ts`), past the snout in front of a wolf and by its flank at its side, and one standing inside a body steps back out.
- **Members side by side.** Members sent to one spot used to stop 0.1 m apart and were drawn sunk 0.5 m into each other: two attackers on one hostile got the same stop. Attackers on one hostile now take places round it as hunters do round a member, the first straight on and the next fanned out from the first one's bearing (`memberGoals` in `src/app/region-pack-goals.ts`). Any figures still drawn in one another (a formation squeezed by the ground) part to a body's width as drawn only (`src/render/member-spread.ts`): orders and the positions the movement simulation keeps are untouched, and the figures ease back onto them once there is room.
- **Picking.** The pointer picks a fighter by the body the fight parts, stood up: each circle becomes a vertical capsule from the ground to the kind's height, 1.8 m for a man (every figure is drawn that tall) and 1.17 m for a wolf (its raised head at the scale it is drawn), with a column between a wolf's haunches and chest so its belly picks too (`bodyShapes` in `src/sim/bodies.ts`; the render copy in `src/render/body-shapes.ts` is typed to the same numbers, and `src/app/fighter-bodies.test.ts` holds both to the model files). Each capsule is projected to the screen as a segment with a radius; hover, click, the trade target and the hostile inspection take the body under the pointer with 4 px of slack, the nearest to the camera when bodies overlap. Box selection still uses each member's marker. Before, only a 19 px disc round a point 0.92 m up picked, so the head, the legs and a held weapon did not.
- **Hover outline.** The hovered body or object gets one image-space contour round its whole silhouette (Babylon's `SelectionOutlineLayer`), 2 px wide at any zoom: light blue for the company, red for a hostile, pale gold for objects. It is drawn only while something is hovered; the selection ring of members stays.
- **Flight and pursuit.** A hostile that breaks off runs at 6.5 m/s on sound legs. A member's blow that lands strikes the legs as often as a blade strikes a member's (three blows in ten, picked from the same draw, so no extra draw shifts the fight's dice); those points are kept on the hostile (`legs`), and a fleer runs slower for them, down to a fifth of its pace once they reach 30 % of its health (`fleePace` in `src/sim/pack-flight.ts`). An attacker runs after a fleer it can catch, faster at its own pace (gait, agility and load, as it walks), under the pursuit rule below. It stops when the fleer runs out of sight or runs faster, when either of its legs is below half or it is overloaded, or on another stance (`chasePace`). A faster attacker in reach catches the fleer: it turns and bites or swings at them, and the members strike it until it falls; once they drop back it runs on. A fleer nobody catches goes away 45 m off, as before. A walking company (4.2 m/s) catches only a fleer hurt in the legs; a running one (9.6 m/s) catches any it is close to.
- **Pursuit.** An attacker keeps one target and goes on after it until it falls, runs out of sight (25 m) or gets away, or the stance changes; only then does it take the nearest hostile still fighting or the nearest fleer it can outrun. A hostile coming nearer does not draw it off. Its goal is refreshed every step of the fight, not once a second: it aims where the target will be when it gets there, at most a second ahead along the target's heading at its running pace (a fleer's `fleePace`, a hunter's chase speed, nothing while it bites; `runPace` in `src/sim/pack.ts`), with the places round the target as before (`memberGoals` in `src/app/region-pack-goals.ts`). The move under way is steered in place, so a goal sent every frame keeps the member's stride, and a member already at its place is not sent there again. Hold and flee stances are unchanged. Hostiles already follow the same rule: they step toward their prey every step and keep it while it stands within one and a half times their sight (`pickPrey`).
- **Spacing.** After every step, hostiles whose bodies sink into one another are pushed apart, half each, and a hostile whose body sinks into a member is pushed off them; members never move for it, as the movement simulation owns them (members standing in one another are left to their orders and formation). The push runs along the line between the two bodies' centres, so a wolf facing a man is never pushed through him, by the depth of the deepest pair of circles. Pushes are summed before they apply, at most 4 m/s, so the result does not depend on list order and a crowd parts instead of jumping. Two bodies on one spot part along a stable bearing drawn from the seed or the index, so the same fight always spreads the same way and no randomness is drawn. A push onto ground the view reports as unwalkable slides along it, one axis at a time, so a body against an edge is not pinned in what it touches; it is dropped only when both axes are blocked. Fleeing, dead and gone hostiles are left alone. Code: `src/sim/pack-spacing.ts`.
- **Facing.** Every fighter faces the one it strikes. Hostiles turn to their prey or foe each step while they hunt or strike (a caught fleer turns on its catcher). A member turns each step to the hostile it strikes, the nearest living one in reach (`strikeHeading` in `src/sim/pack.ts`), walking or standing, unless fleeing or down; the figure eases into the turn as for any change of heading. Before, a member turned only when walking, so one struck from the side or behind kept facing away.
- **Held-up hunters.** A hostile that runs but covers less than a quarter of its stride (blocked by a body, the crowd or the ground) is held up. After a second held up it makes for the next place round its prey (the next free one); after three places it stops and stands facing its prey for 2.5 s before it tries again, so no fighter idles for more than three seconds. It never runs on the spot for more than three seconds. Code: `src/sim/pack-stall.ts`.
- **Places around a target.** Places round a target are at fixed bearings, and a man takes one attacker at a time ([targeting.md](targeting.md)): three wolves on one member are one biting and two waiting on a ring outside reach, and no standing body sinks into another or into the member by more than a 3 cm graze.
- **Indices.** A new group is appended while another is on the field, so dog indices (carcass ids, hover keys, bodies) stay valid. The list is replaced only when no hostile is left.
- **Save.** The same list is saved, with `foe` per hostile; nothing else changes.

## Wandering bands

A new game no longer sends a scripted pack at dusk and raiders in the morning: wolves and raiders appear at random across the world, wander, and attack what crosses their way. Saves made before this keep the scripted pack and raiders.

- **Where they come from.** The world is cut into squares 60 m wide. On each day, a square may hold one band (18 % of them): two or three wolves (55 %) or raiders, somewhere inside it. The band is drawn from the game's world seed, the day and the square only, so the same game always has the same bands (`cellBand` in `src/sim/pack-roamers.ts`). A band appears when its place is 45 to 90 m from the nearest member, on walkable ground (so only on streamed tiles), and at most nine wanderers live at once. Each square has its turn once a day. A wanderer in its roaming or lurking state more than 120 m from every member leaves. A new hostile takes the place of a gone one in the list, so the places of the dead, and their bodies, hold.
- **Roaming.** A wanderer that hunts nothing is in the `roam` state: the first roaming member of its band walks 12 to 30 m off (1.3 m/s for a man, 1.8 m/s for a wolf), stands 2 to 7 s and picks another point; the others keep their place round that point. It turns back once its way is unwalkable. The figure walks while it moves and stands still otherwise (`src/sim/pack-roam.ts`).
- **Noticing.** A wanderer notices a member within 18 m for a wolf and 14 m for a raider, at half that for a sneaking member and 1.4 times that for a running one (`aggro`). Once one of its band hunts, the rest of the band hunts too, at the usual sight. It notices a hostile of the other kind at its walking distance, and the two fight as above. When its prey falls or gets away, it roams again.
- **Bands.** A band breaks on its own losses, not on those of every band of its kind (`band` on each hostile). The first-sight pause and journal line come again once no wanderer is after the company any more.
- **Save.** The save keeps the world seed (`roamSeed`), the squares that have had their band today and the wanderers themselves. Browser tests keep the scripted pack unless the test clock names a `roamSeed`.

## Bodies and bandages

A member who is down, or dead, can be searched: the same two-bag panel as a trade opens (the menu entry reads "Search the body" instead of "Trade"), so the other members take what the body carries. The items stay in the member's own bag, so someone who gets up keeps what was left. What the body wears comes off into the bag when the panel opens, so it can be taken too: a member who gets up dresses again in what they still have. "Take all" says in the journal when something does not fit. A slain raider leaves its blade, ration and boots, and by its seed a helmet or a gambeson. A dead member's body stays where it fell; there is no burial yet.

"Treat" binds a wound of an ally with a bandage from the carrier's bag: the carrier walks over, stands still for four seconds of game clock, and the bandage is used (it stops a bleeding first, otherwise it shortens the slowest wound, as when used on oneself). A blow to the one treating, or walking away, breaks it and the bandage is kept. A knocked-down member who has stopped bleeding and can bear their wounds gets up at once, even while the pack is still about.

## Raiders are characters

Every person on the field is built as the company's members are, so a raider could one day be recruited (`src/sim/npc.ts`).

- **Character.** A raider has a full profile: characteristics, the seven body parts at 100, wounds and needs, with an origin, a trade and an age. It is drawn from the raider's seed at the day's threat level, so the same raider always comes back the same: level 1 until day 4, level 2 until day 8, level 3 after. Force and Endurance are 8 plus the level plus 0 to 2, Mêlée 5 plus the level plus 0 to 2, Parade 2 plus the level plus 0 to 2.
- **Gear.** One item is drawn per slot from the table of its threat level: a knife or a sword in the right hand, a shirt and braies, boots, a hood or a helmet, at level 2 a gambeson or a cloak, at level 3 always a gambeson and a helmet or a hood, and sometimes gloves. Its weapon is what it holds; its armour is the protection of what it wears (`src/sim/item-protection.ts`, the same table the members' worn gear uses).
- **Fighting by the members' rules.** A blow on a raider lands on a body part drawn as for a member, its armour on that part takes its share off, and the part is wounded (cutting weapons bleed). Its health, on its bar and for fleeing, is its weakest vital part (head, torso or belly). It is out of the fight when it dies (a vital part at 0) or falls (under a quarter of its body left, or 30 points lost in one blow). Its own blows deal the weapon's damage scaled by its Force, against the member's armour. The targeting rules of [targeting](targeting.md) are unchanged.
- **Look.** A raider is drawn by the members' figure pipeline: its face, hair, beard and skin tone come from its seed, and it is dressed in the garments and carried blade of its gear, named as a member's worn items are (`raiderGarments` in `src/app/region-pack-support.ts`). Two raiders in different gear look different; the `raiders` capture shows three side by side. A raider from an older save, with no gear, shows the gear its seed draws.
- **Body.** A slain raider leaves its body where it fell, holding all it wore in the slots it wore them in and a ration in its pack (`spoils`). Unlike a ditchdog's carcass, which is gone in a day, it lies on until the region is left, and an emptied body stays, marked (`lyingBody` in `content/region-loot.ts`). A new raid keeps the fallen in place, in a crew of their own, so their bodies can still be searched. Taking a worn piece off the body, or laying one on it, redresses its figure.
- **Dogs and older saves.** A dog, or a raider saved before this change (no profile), keeps a single pool of health.
- A member whose vital part reaches 0 is now down as well as dead, so a fight can no longer stall with the dead standing.

The [raider tests](../../../src/sim/npc.test.ts) check that a seed always draws the same raider, that the threat level hardens it, and that a blow wounds one part less its armour.

## Wounds that matter, and blows you can read

A limb under 40 of its health is badly hurt (`src/sim/wounds.ts`). The weapon is held in the right hand: a badly hurt right arm strikes at 60 % of its force, for members and raiders alike. A blow on that arm costing 8 points or more that leaves it badly hurt makes a member drop a knife or sword: it falls at their feet as a ground pile the company can pick up, the journal reads "{name}, touché au bras, lâche son arme : {item}", and they fight on with their fists. A leg under 40 walks and runs at 60 % (`legPace`, inside the walking pace every order uses); a leg at 0 is broken and puts its owner down. None of this draws extra randomness: it reads the blow the fight already drew, so seeded fights replay the same.

A fallen member who is alive, has a quarter of the body left and two unbroken legs can be helped up during a fight: the nearest standing ally within 1.6 m kneels by them, and after 3 seconds the fallen member rises ("{helper} aide {name} à se relever"). A blow on the helper, the helper falling or stepping away stops the lift; it starts again from nothing (`stepHelp`). Once the hostiles are gone, the fallen still get up on their own when the bleeding stops, as before.

Each blow sounds by what it meets: a blade cutting flesh ("cut"), fists or a club thudding ("blow"), a wolf's bite, and steel ringing ("clang") on armour that stops the whole blow and on a parry; a dodged swing whooshes. Parry or dodge is the one the fight already plays (`missCue`): a member holding their ground, or whose Parade matches the attacker's Mêlée, blocks; anyone else, and every wolf, sidesteps. A blow that lands staggers the figure for the reel time and lifts its number over it, as before.

Not yet: a flash on the struck body part and a spark on a parry.
