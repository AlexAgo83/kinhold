#!/usr/bin/env bash
# Real-build captures of a pushed branch at 1366x768, taken on a remote worker.
#   [KH_THEMES=light,dark] tools/capture.sh <branch> <scenario> [out-dir] (default: light)
# Scenarios live in tools/region-capture.browser.spec.ts (start, hover, pack, inspect, wind, wind-low, melee, strikes, combat, overlap, follow, cursors, pick, flee, chase, roam, hunt, deer-scale, mass, outnumber, raiders, body, dusk, dawn, edge-dusk, edge-dawn, moon-rise, moon-set, wind-default, gust, bushes, plant-pick, face, colours, skin, helmet-studio, helmet, boots-studio, boots, shirt-studio, shirt, garment-studio:ITEM, garment:ITEM (ITEM an entry of tools/animation/garments.json), arrival, arrival-2, biome-layout:SEED, biome-look:BIOME (lantern, ochre, saltmeadow, thistlewake), biome-light, biome-light-dusk, biome-evening:HOUR, horizon, shore, river-steps, handedness, swim, road-bed, flora-studio:ID (a flora model id)). Needs ssh access to the
# worker and its checkout of the repository; set KINFALL_CAPTURE_HOST and KINFALL_CAPTURE_REPO to
# override the defaults. Chromium draws on the worker's graphics card (KINFALL_GPU=1, see docs/testing.md) and the run
# stops if WebGL turns out to be software; an empty KINFALL_GPU= falls back to SwiftShader. The test server takes a free
# port unless KINFALL_PORT names one. The PNG paths are printed; with hq-attach installed they are attached too.
set -euo pipefail
usage='usage: [KH_THEMES=light,dark] capture.sh <branch> <scenario> [out-dir] (default: light)'
branch="${1:?$usage}"
scenario="${2:?$usage}"
out="${3:-.jarvis-artifacts/captures}"
host="${KINFALL_CAPTURE_HOST:-citadel-admin@cirlm024}"
repo="${KINFALL_CAPTURE_REPO:-kh-repro}"
shell="${KINFALL_CAPTURE_SHELL:-wsl.exe -d Ubuntu -u aagos -- bash -s}"
mkdir -p "$out"
log="$(mktemp)"
trap 'rm -f "$log"' EXIT
themes='unset KH_THEMES'
if [[ -v KH_THEMES ]]; then
  printf -v themes 'export KH_THEMES=%q' "$KH_THEMES"
fi

status=0
ssh "$host" "$shell" >"$log" <<REMOTE || status=$?
set -e
cd ~/$repo
# One command a line: set -e does not stop on a failure inside an && list, and a branch that no
# longer exists would otherwise be captured from whatever the checkout held before.
git fetch -q origin "$branch"
git checkout -qf FETCH_HEAD
echo "CHECK capture commit \$(git log --oneline -1)" >&2
# npm ci only when package-lock.json changed since the last install (a hash stamp inside node_modules).
lock="\$(sha256sum package-lock.json | cut -d' ' -f1)"
if [ -d node_modules ] && [ "\$(cat node_modules/.capture-lock 2>/dev/null)" = "\$lock" ]; then
  echo "CHECK capture npm ci skipped (package-lock.json unchanged)" >&2
else
  npm ci >/dev/null 2>&1
  echo "\$lock" > node_modules/.capture-lock
  echo "CHECK capture npm ci ran" >&2
fi
rm -rf captures
# The worker's card lock, where it is installed, keeps two GPU runs from sharing the card.
gpu=""; [ -x ~/.local/bin/jarvis-gpu ] && gpu="\$HOME/.local/bin/jarvis-gpu --"
$themes
KINFALL_GPU="${KINFALL_GPU-1}" KINFALL_PORT="${KINFALL_PORT:-}" KINFALL_CAPTURE="$scenario" \$gpu npx playwright test --no-deps --project=region \
  tools/region-capture.browser.spec.ts --reporter=line >&2 || failed=1
# Shots taken before a failure still come back: they show where it stopped.
for file in captures/*.png captures/*.webm; do [ -f "\$file" ] && { echo "FILE \$(basename "\$file")"; base64 -w0 "\$file"; echo; }; done
exit \${failed:-0}
REMOTE

python3 - "$log" "$out" <<'PY'
import base64, pathlib, sys
log, out = sys.argv[1], pathlib.Path(sys.argv[2])
name = None
for line in pathlib.Path(log).read_text().splitlines():
    if line.startswith("FILE "):
        name = line[5:]
    elif name and line:
        (out / name).write_bytes(base64.b64decode(line))
        print(out / name)
        name = None
PY
exit "$status"
