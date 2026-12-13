#!/usr/bin/env bash
# Looks at worn pieces on both bodies from six angles (tools/animation/render_worn_views.py) on the build host and
# brings one sheet per piece and body back into .jarvis-artifacts/worn-views/<body>/<piece>-sheet.png: front, three-quarter, left / back, right, top.
#   KINFALL_BUILD_HOST=user@host tools/worn-views.sh [helmet-leather helmet-coif ...]   (default: every modelled helmet)
# The host settings are those of tools/build-figures.sh (KINFALL_BUILD_SHELL, KINFALL_BUILD_DIR, KINFALL_BLENDER_RENDER).
set -euo pipefail
cd "$(dirname "$0")/.."
host="${KINFALL_BUILD_HOST:?set KINFALL_BUILD_HOST}"
shell="${KINFALL_BUILD_SHELL:-bash -s}"
dir="${KINFALL_BUILD_DIR:-kh-build/figures}"
render="${KINFALL_BLENDER_RENDER:-blender/blender}"
bodies="${WORN_BODIES:-man woman}"  # WORN_BODIES=man for a quick look
pieces=("$@")
[ ${#pieces[@]} -gt 0 ] || pieces=(helmet-leather helmet-coif helmet-skullcap helmet-crest helmet-great helmet-skull)
log="$(mktemp)"
trap 'rm -f "$log"' EXIT
remote() { ssh "$host" "$shell"; }
{
	cat <<HEAD
set -e
DIR=~/$dir/worn-views
RENDER=~/$render
rm -rf "\$DIR" && mkdir -p "\$DIR"
cd "\$DIR"
base64 -d <<'SCRIPT' > render_worn_views.py
HEAD
	base64 <tools/animation/render_worn_views.py
	echo SCRIPT
	for body in $bodies; do
		echo "base64 -d <<'GLB' > $body.glb"
		base64 <"assets/ford/$body-average-outfit.glb"
		echo GLB
	done
	for piece in "${pieces[@]}"; do
		echo "base64 -d <<'GLB' > $piece.glb"
		base64 <"assets/ford/gear/$piece.glb"
		echo GLB
	done
	cat <<REMOTE
for body in $bodies; do
  "\$RENDER" -b --python-exit-code 1 -P render_worn_views.py -- "\$DIR/\$body.glb" "\$DIR/\$body" ${pieces[*]/%/.glb} > "\$DIR/\$body.log" 2>&1 || true
  [ "\$(grep -ac '^CHECK rendered' "\$DIR/\$body.log")" -eq ${#pieces[@]} ] || { echo VIEWS_FAILED \$body; tail -8 "\$DIR/\$body.log"; exit 1; }
  grep -a "^CHECK" "\$DIR/\$body.log" | sed "s/^/\$body /"
done
tar czf "\$DIR/views.tgz" -C "\$DIR" $bodies
echo VIEWS_DONE
REMOTE
} | remote >"$log" || true
grep -a -v "^ *$" "$log" | head -30
grep -q VIEWS_DONE "$log" || { echo "The render on the host failed" >&2; exit 1; }
mkdir -p .jarvis-artifacts/worn-views
echo "cat ~/$dir/worn-views/views.tgz" | remote | tar xz -C .jarvis-artifacts/worn-views
for body in $bodies; do for piece in "${pieces[@]}"; do echo "CHECK sheet .jarvis-artifacts/worn-views/$body/$piece-sheet.png"; done; done
