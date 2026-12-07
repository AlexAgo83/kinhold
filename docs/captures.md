# Real-build captures

Pull requests that change what the player sees carry two captures at 1366x768, light and dark, taken from the real build.

```
tools/capture.sh <pushed-branch> <scenario> [out-dir]
```

The script checks the branch out on a remote worker (Citadel by default; `KINFALL_CAPTURE_HOST`,
`KINFALL_CAPTURE_REPO` and `KINFALL_CAPTURE_SHELL` override the host, the checkout and the shell),
runs `tools/region-capture.browser.spec.ts` with `KINFALL_CAPTURE=<scenario>`, and copies the PNG files
to `out-dir` (`.jarvis-artifacts/captures` by default). Never run it on a workstation: it starts a browser.

Scenarios live in the spec: `start` takes the plain scene, `ground` the ground patches at 1366 and 375 wide, `hover` the hovered bag and member, `inspect` a hovered then selected hostile with its sheet, and `wind` and `wind-low` two shots three game minutes apart with motion on, on the medium and the low preset, `wind-default` the same on the default preset, `gust` ten close shots through the next strong gust, and `bushes` an herb patch and the berry bush by the path ripe, picked through Cueillir, then green on the third morning, each about 2.5 m away from three sides a quarter turn apart.
Add one there for a new change; each takes its shots with the `shot(name)` helper, which waits for the scene
to settle, then writes `<name>-light.png` and `<name>-dark.png`.
The spec skips itself unless `KINFALL_CAPTURE` is set, so CI never runs it.

Spire works too: `KINFALL_CAPTURE_HOST=aagos@spire KINFALL_CAPTURE_SHELL="wsl.exe -d Ubuntu -- bash -s" tools/capture.sh <branch> <scenario>`
(its `~/kh-repro` checkout is kept for this and is separate from the mission clone). To judge a few pixels of a capture,
cut and enlarge a region with the `crop IN.png OUT.png X Y W H [SCALE]` helper kept beside the operator's local tools.
