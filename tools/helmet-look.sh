#!/usr/bin/env bash
# One helmet, one body, in a few seconds: builds only the named variant on the build host and renders its six-angle sheet
# on the man into .jarvis-artifacts/worn-views/man/helmet-<variant>-sheet.png.
#   KINFALL_BUILD_HOST=user@host tools/helmet-look.sh great        (leather coif skullcap crest great skull)
set -euo pipefail
cd "$(dirname "$0")/.."
[ $# -ge 1 ] || { echo "usage: tools/helmet-look.sh VARIANT..." >&2; exit 2; }
tools/build-helmets.sh "$@"
pieces=()
for v in "$@"; do pieces+=("helmet-$v"); done
WORN_BODIES=man tools/worn-views.sh "${pieces[@]}"
