#!/usr/bin/env bash
# Checks on the build host that every carried or worn item touches the body (tools/animation/item_check.py),
# for the man and the woman. It prints one CHECK line per item and exits 1 when an item floats or sinks in,
# unless --report is given (an audit).
#   KINFALL_BUILD_HOST=user@host tools/check-items.sh [--report]
# The host settings are those of tools/build-figures.sh (KINFALL_BUILD_SHELL, KINFALL_BUILD_DIR, KINFALL_BLENDER_RENDER).
set -euo pipefail
cd "$(dirname "$0")/.."
host="${KINFALL_BUILD_HOST:?set KINFALL_BUILD_HOST}"
shell="${KINFALL_BUILD_SHELL:-bash -s}"
dir="${KINFALL_BUILD_DIR:-kh-build/figures}"
render="${KINFALL_BLENDER_RENDER:-blender/blender}"
extra="${1:-}"
log="$(mktemp)"
trap 'rm -f "$log"' EXIT
{
	cat <<HEAD
set -e
DIR=~/$dir/items-check
RENDER=~/$render
rm -rf "\$DIR" && mkdir -p "\$DIR"
cd "\$DIR"
base64 -d <<'SCRIPT' > item_check.py
HEAD
	base64 <tools/animation/item_check.py
	echo SCRIPT
	for body in man woman; do
		echo "base64 -d <<'GLB' > $body.glb"
		base64 <"assets/ford/$body-average-outfit.glb"
		echo GLB
	done
	cat <<REMOTE
status=0
for body in man woman; do
  "\$RENDER" -b --python-exit-code 1 -P item_check.py -- "\$DIR/\$body.glb" $extra > "\$DIR/\$body.log" 2>&1 || status=1
  grep -a "^CHECK\|Error\|Traceback" "\$DIR/\$body.log" | sed "s/^/\$body /"
done
echo ITEMS_DONE \$status
REMOTE
} | ssh "$host" "$shell" >"$log" || true
cat "$log"
grep -q "ITEMS_DONE 0" "$log" || { echo "Some items float or sink in (or the check failed)" >&2; exit 1; }
