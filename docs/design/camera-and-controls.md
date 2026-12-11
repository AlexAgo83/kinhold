# Camera and controls

Approved by the operator on 2026-12-02. Values are starting points to tune in playtests.

## Camera

One continuous zoom axis, with no mode switch to remember:

| Range | Distance | Behaviour |
|---|---|---|
| Field (default) | 4 to 25 m, pitch from 15 degrees close to 55 degrees far | Third-person orbit around the directly controlled character, soft follow with a 0.3 s lag |
| Command | 25 to 120 m, pitch 55 to 75 degrees | Free strategy camera; stays on the squad until the player pans; Space or a double-tap on a group snaps back |
| Overview | 120 to 600 m, then the map | Streamed impostors; icons for groups, threats and points of interest |
| Photo | Free, with collision | Pauses in solo, uses the pause budget in co-op; hides the interface; field of view and depth of field |

- Transitions last 250 ms with an ease-out; snapping to a character follows a 400 ms arc, never a cut.
- Edge panning is off by default.
- When a fight starts, the camera frames everyone involved, up to the Command range, only if the player has not touched it for 2 s. On a key event (an ally down, a broken limb, a large telegraph) it nudges toward the event for 1 s, never cuts.
- One option turns every automatic camera move off.
- Off-screen threats show as edge arrows in the telegraph colours.
- Indoors, roofs and walls fade; floors are switched with a key.
- The map uses the same streamed data: each group's position and standing rule, the other co-op players' cameras as cones, and travel orders given from the map.
- In co-op each player has their own camera; there is no split screen.

## Mouse and keyboard

| Action | Binding |
|---|---|
| Move or attack with the controlled character | WASD and left mouse |
| Select, box select, add to selection | Left click, drag, Shift |
| Select all of the same type | Double-click |
| Context order | Right click |
| Radial menu (abilities, items) | Hold Q |
| Groups: select, assign, centre camera | 1 to 9, Ctrl + number, double-tap number |
| Group orders | F1 to F5 |
| Rules panel | R |
| Pause, speed | Space, + and - |
| Zoom, orbit, pan | Wheel, middle drag, right drag on empty ground |
| Keyboard pan at double speed | Hold Shift with the pan keys (arrows or the pan keys of the settings); turning is unchanged |
| Map, photo mode | M, F10 |
| Switch character | Tab or click a portrait |

### Playable Thistlewake region

The rebindable F action toggles attachment and centres on the selected member when enabled. The camera follows that member with the active zoom and pitch, trailing it by a short exponential lag (0.15 s) so it glides instead of repeating each step; with reduced motion it stays locked on the member. The member's figure turns toward a new heading the shorter way round, easing over about 120 ms of game time instead of snapping; with reduced motion it faces the new heading at once. Orbit remains available while attached. Panning with held keys, right drag or a trackpad detaches the camera. Home and the Centre button frame the squad and the compass resets north. The free camera is the default: the wheel zooms down to eye level and a vertical drag tilts the view down to the horizon. C switches to the strategic view, whose zoom sets the tilt, and back. M shows the region map: the camera rises 600 m over the character and looks almost straight down, a pin marks the character, the wheel does nothing, and M or Escape returns to the previous view and attachment.

The top-left HUD is one 48 px bar: Follow and Free show the camera mode side by side (F toggles), the target icon recentres, the compass needle turns with the camera yaw and a click puts north back up, and Menu (Escape) opens the pause dialog. Save, Settings, Controls and Quit live in that dialog, not in the bar.

Space toggles pause and restores the previous running speed, even when a speed button has focus. Backquote pauses. Ctrl+A selects every living member of the company. P shows or hides the performance panel and saves that preference. Text fields retain their normal keyboard behavior. The keys 1 to 9 and 0 select the first to the tenth tile of the company. F1, F2 and F3 set the clock, field movement and world animations to ×1, ×2 and ×3.

The bottom band shows the selected character's gait as a stance bar: Sneak (V, half walking pace, a crouched walk), Walk (X) and Run (R); a click or the key changes it, also while moving. In water deeper than the hips (1.1 m) the character swims whatever the gait: the swim clip while moving, treading water when stopped, at 0.8 m/s; the camera stays above the surface. A short right-click on the ground goes there (the default order). A right press held in place for about 350 ms (moving less than 5 px) opens a menu at the press point instead: Go here (the default), Gather (G), Work (T), Wait here (H) and Examine, with only the actions valid for the target enabled; G, T and H also work without the menu. Shift+right-click adds a move to the queue. Moving further than that threshold turns the press into the camera drag, with no order and no menu. A short right-click on a chest, a bag or a loose item runs its default action and a held one opens its actions (see Loot in items-and-medicine.md). A short right-click on anything else that can be acted on takes its primary action, the one its hover cursor shows: a hostile is attacked by the selection, another member is traded with, searched when fallen or tended when wounded and lying, and loot gets its default action. The thing is found exactly as the hover finds it, the nearer of two overlapping bodies winning; the controlled character itself and the bare ground take a move order, and Shift always queues a move. The hint under the stance bar says so. When several members are ordered to a point, each one's route ends in its own numbered bubble. The routes are thin and faint (the lead's at 60 % opacity, the others' at 35 %) and fade in over 180 ms, without the fade under reduced motion.

The game draws its own cursors (src/render/cursors.ts): the move arrow over the ground, one picture per action over what can be acted on, the same move arrow while a button is held, and the plain arrow over the HUD panels; buttons keep the system hand. Babylon's own cursor handling is off (`scene.doNotHandleCursors`), since it put its default cursor back on the canvas at every pointer move and the game's cursor only flashed. Under the stance bar, the company roster shows one portrait tile per character (condition, gait letter, wound marker, number key); a click or the number key selects that character, and the card at bottom left shows its state. The bottom band is one grid row (character card, stance bar and roster, journal), so its panels never overlap; the [mockup](hud-redesign.png) is the reference. Journal entries centre the camera on the recorded event and detach it from the squad.

## Gamepad

No virtual cursor by default.

| Action | Binding |
|---|---|
| Move the controlled character, move the camera | Left stick, right stick |
| Zoom | Right stick click with up or down, or D-pad up and down |
| Attack, interact | RT, A |
| Abilities radial | Hold LT |
| Target lock, cycle by flicking | RB |
| Select a group | LB + D-pad, LB + A, B, X or Y (8 groups) |
| Group orders | Hold LB, radial on the right stick |
| Paint-select units in Command range | Hold A |
| Select all on screen | Double-tap LB |
| Tactical pause with the order radial | Y |
| Map, menu | View, Menu |
| Rules panel | Menu, then Rules |

## Steam Deck

- Steam Input action sets: Field, Command, Map, Menu.
- The right trackpad is an optional precise cursor in Command range; gyro is optional for target lock.
- Input never switches to mouse mode on stick drift, only on a mouse click.
- The on-screen keyboard opens for naming.
- Every screen is checked at 1280x800 with text at 12 px or more (9 px is the hard floor); the target is 30 fps at 800p, with Overview impostors as the main lever.

## Accessibility

- Full remapping of keyboard and gamepad; every hold has a toggle; sticky modifiers.
- Separate camera sensitivity, invert and smoothing; automatic camera off; reduced shake; no field-of-view pulse.
- Global game speed down to 50% outside co-op; text at 100 to 150%; high-contrast telegraph arcs; an optional one-stick mode.

## Left out

First-person view, local split screen, a cinematic replay editor, an always-on virtual cursor on gamepad, edge panning on by default.

## First-version targets

1. At least 80% of 10 or more playtesters find a fight happening off screen and frame it within 3 s without help.
2. On a Steam Deck, all eight groups, the five orders, pause and the map work with no keyboard glyph, and every string is 12 px or more at 1280x800 (automated capture check).
3. Gamepad players finish the group-order task in at most 1.3 times the median keyboard and mouse time.
4. Fewer than 5% of camera-related comments in reviews and post-session surveys are negative.
5. Every camera transition takes 400 ms or less, and the Overview holds 30 fps or more on a Steam Deck at 800p.
