#!/usr/bin/env bash
# Real-build captures of a pushed branch, light and dark at 1366x768, taken on a remote worker.
#   tools/capture.sh <branch> <scenario> [out-dir]
# Scenarios live in tools/region-capture.browser.spec.ts (start, hover, pack, inspect, wind, wind-low, melee, overlap, dusk, dawn, edge-dusk, edge-dawn, moon-rise, moon-set). Needs ssh access to the
# worker and its checkout of the repository; set KINFALL_CAPTURE_HOST and KINFALL_CAPTURE_REPO to
# override the defaults. The PNG paths are printed; with hq-attach installed they are attached too.
set -euo pipefail
branch="${1:?usage: capture.sh <branch> <scenario> [out-dir]}"
scenario="${2:?usage: capture.sh <branch> <scenario> [out-dir]}"
out="${3:-.jarvis-artifacts/captures}"
host="${KINFALL_CAPTURE_HOST:-citadel-admin@cirlm024}"
repo="${KINFALL_CAPTURE_REPO:-kh-repro}"
shell="${KINFALL_CAPTURE_SHELL:-wsl.exe -d Ubuntu -u aagos -- bash -s}"
mkdir -p "$out"
log="$(mktemp)"
trap 'rm -f "$log"' EXIT

ssh "$host" "$shell" >"$log" <<REMOTE
set -e
cd ~/$repo
git fetch -q origin "$branch" && git checkout -qf FETCH_HEAD && npm ci >/dev/null 2>&1
rm -rf captures
KINFALL_PORT="${KINFALL_PORT:-4173}" KINFALL_CAPTURE="$scenario" npx playwright test --no-deps --project=region \
  tools/region-capture.browser.spec.ts --reporter=line >&2
for file in captures/*.png; do echo "FILE \$(basename "\$file")"; base64 -w0 "\$file"; echo; done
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
