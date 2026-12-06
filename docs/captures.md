# Real-build captures

Pull requests that change what the player sees carry two captures at 1366x768, light and dark, taken from the real build.

```
tools/capture.sh <pushed-branch> <scenario> [out-dir]
```

The script checks the branch out on a remote worker (Citadel by default; `KINFALL_CAPTURE_HOST`,
`KINFALL_CAPTURE_REPO` and `KINFALL_CAPTURE_SHELL` override the host, the checkout and the shell),
runs `tools/region-capture.browser.spec.ts` with `KINFALL_CAPTURE=<scenario>`, and copies the PNG files
to `out-dir` (`.jarvis-artifacts/captures` by default). Never run it on a workstation: it starts a browser.

Scenarios live in the spec: `start` takes the plain scene and `hover` the hovered bag and member.
Add one there for a new change; each takes its shots with the `shot(name)` helper, which waits for the scene
to settle, then writes `<name>-light.png` and `<name>-dark.png`.
The spec skips itself unless `KINFALL_CAPTURE` is set, so CI never runs it.
