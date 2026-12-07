# Real-build captures

Pull requests that change what the player sees carry two captures at 1366x768, light and dark, taken from the real build.

```
tools/capture.sh <pushed-branch> <scenario> [out-dir]
```

The script checks the branch out on a remote worker (Citadel by default; `KINFALL_CAPTURE_HOST`,
`KINFALL_CAPTURE_REPO` and `KINFALL_CAPTURE_SHELL` override the host, the checkout and the shell),
runs `tools/region-capture.browser.spec.ts` with `KINFALL_CAPTURE=<scenario>`, and copies the PNG files
to `out-dir` (`.jarvis-artifacts/captures` by default). Never run it on a workstation: it starts a browser.

Scenarios live in the spec: `start` takes the plain scene, `ground` the ground patches at 1366 and 375 wide, `hover` the hovered bag and member, `inspect` a hovered then selected hostile with its sheet, and `wind` and `wind-low` two shots three game minutes apart with motion on, on the medium and the low preset, and `melee` the pack's night attack close up, three shots a game second apart. `combat` takes the same fight in twenty-four shots a third of a game second apart, each logged with the poses the hostiles play. `overlap` takes the same fight brightened, eight shots half a game second apart, each printed with how deep the drawn bodies sink into each other: a wolf as its spine from haunches to snout, read from the bones of its head and tail (`data-pack-bodies`), 0.18 m to either side, and a man as a circle 0.3 m in radius over his shoulders and arms. `pick` sweeps the pointer over the same fight, logs where each body picks, then rests it on the head, belly and legs of a member, a raider and a wolf, a shot each with the hover printed, closes on the wolf's outline and logs the median frame time with and without it. `flee` sets the whole company running in the morning raiders' fight, while the members are fresh, and plays it half a game second at a time, with a shot when the first hostile flees, one when a fleer is caught and three after. `chase` loads a save of two fresh members on the attack stance, running, beside a wolf already fleeing on hurt legs (15 of its 75 health lost on them), and takes the flight starting, the run, the catch and three shots of the fight that follows. `dusk` takes the west horizon at 17:30, 18:00 and 18:15 as the sun sets, and `dawn` the same at 05:45, 06:00 and 06:15 as the moon sets; both start the game near those hours. `edge-dusk` and `edge-dawn` take the same hours from the west edge of the map, looking out. `moon-rise` faces east from the start every half hour from 17:30 to 19:00 as the moon climbs, and `moon-set` the west crest from 05:00 to 07:00 as it sets; each hour is also taken from higher up and turned about 35 degrees to either side. `bushes` an herb patch and the ripe berry bush by the path, each about 2.5 m away from three sides a quarter turn apart.
Add one there for a new change; each takes its shots with the `shot(name)` helper, which waits for the scene
to settle, then writes `<name>-light.png` and `<name>-dark.png`.
The spec skips itself unless `KINFALL_CAPTURE` is set, so CI never runs it.

Spire works too: `KINFALL_CAPTURE_HOST=aagos@spire KINFALL_CAPTURE_SHELL="wsl.exe -d Ubuntu -- bash -s" tools/capture.sh <branch> <scenario>`
(its `~/kh-repro` checkout is kept for this and is separate from the mission clone). To judge a few pixels of a capture,
cut and enlarge a region with the `crop IN.png OUT.png X Y W H [SCALE]` helper kept beside the operator's local tools.
