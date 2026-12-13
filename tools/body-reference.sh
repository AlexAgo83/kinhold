#!/usr/bin/env bash
# Measures the real bodies (tools/animation/body_reference.py) on the build host and writes
# tools/animation/references/body-<man|woman>.json, the reference the modelled items are built on.
#   KINFALL_BUILD_HOST=user@host tools/body-reference.sh
# The host settings are those of tools/build-figures.sh (KINFALL_BUILD_SHELL, KINFALL_BUILD_DIR, KINFALL_BLENDER_RENDER).
set -euo pipefail
cd "$(dirname "$0")/.."
host="${KINFALL_BUILD_HOST:?set KINFALL_BUILD_HOST}"
shell="${KINFALL_BUILD_SHELL:-bash -s}"
dir="${KINFALL_BUILD_DIR:-kh-build/figures}"
render="${KINFALL_BLENDER_RENDER:-blender/blender}"
log="$(mktemp)"
trap 'rm -f "$log"' EXIT
remote() { ssh "$host" "$shell"; }
{
	cat <<HEAD
set -e
DIR=~/$dir/reference
RENDER=~/$render
rm -rf "\$DIR" && mkdir -p "\$DIR"
cd "\$DIR"
base64 -d <<'SCRIPT' > body_reference.py
HEAD
	base64 <tools/animation/body_reference.py
	echo SCRIPT
	for body in man woman; do
		echo "base64 -d <<'GLB' > $body.glb"
		base64 <"assets/ford/$body-average-outfit.glb"
		echo GLB
	done
	cat <<'REMOTE'
for body in man woman; do
  "$RENDER" -b --python-exit-code 1 -P body_reference.py -- "$DIR/$body.glb" "$DIR/body-$body.json" > "$DIR/$body.log" 2>&1 || { echo REFERENCE_FAILED $body; tail -8 "$DIR/$body.log"; exit 1; }
  grep -a "^CHECK" "$DIR/$body.log" | sed "s/^/$body /"
done
echo REFERENCE_DONE
REMOTE
} | remote >"$log" || true
cat "$log"
grep -q REFERENCE_DONE "$log" || { echo "The measure on the host failed" >&2; exit 1; }
for body in man woman; do
	echo "cat ~/$dir/reference/body-$body.json" | remote >"tools/animation/references/body-$body.json"
	[ -s "tools/animation/references/body-$body.json" ] || { echo "No reference came back" >&2; exit 1; }
	echo "cat ~/$dir/reference/body-$body-surface.obj" | remote >"tools/animation/references/body-$body-surface.obj"
	[ -s "tools/animation/references/body-$body-surface.obj" ] || { echo "No surface came back" >&2; exit 1; }
	# The JSON is committed in Biome's format; format it when the repository's Biome is installed.
	if [ -x node_modules/.bin/biome ]; then node_modules/.bin/biome format --write "tools/animation/references/body-$body.json" >/dev/null; fi
done
echo "CHECK references written in tools/animation/references"
