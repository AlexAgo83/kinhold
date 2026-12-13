#!/usr/bin/env bash
# Adds a game item end to end: scaffolds every listing, builds game-items.glb and renders the icon on the build host,
# and writes their hashes.
#   KINFALL_BUILD_HOST=user@host tools/new-item.sh <id> game parts [--size WxH] [--grams N] [--name EN] [--desc EN]
#                                                  [--fr-name FR] [--fr-desc FR]
# `game` is an item on the ground and in the backpack (venison, a hide, a bone); `parts` is a model of the primitives of
# tools/animation/item_specs.json. The scaffold gives a placeholder box: reshape the item's parts in that file, then run
#   tools/new-item.sh --build <id>
# again to rebuild the GLB and the icon. Without KINFALL_BUILD_HOST only the scaffold runs, and the build commands are
# printed. The host settings are those of tools/build-figures.sh (KINFALL_BUILD_SHELL, KINFALL_BUILD_DIR,
# KINFALL_BLENDER, KINFALL_BLENDER_RENDER). The icon is the one of the new item only: the other icons are not re-rendered.
set -euo pipefail
cd "$(dirname "$0")/.."
build_only=""
if [ "${1:-}" = "--build" ]; then build_only=1; shift; fi
id="${1:?usage: tools/new-item.sh <id> game parts [options]  |  tools/new-item.sh --build <id>}"
if [ -z "$build_only" ]; then
	python3 tools/animation/new_item.py "$@"
	# The sizes a worn or carried item should start from, measured on the figures (tools/body-reference.sh).
	python3 tools/animation/proportions.py all || true
fi
kebab="$(python3 -c 'import re,sys; print("-".join(w.lower() for w in re.findall(r"[A-Z]?[a-z0-9]+", sys.argv[1])))' "$id")"
host="${KINFALL_BUILD_HOST:-}"
shell="${KINFALL_BUILD_SHELL:-bash -s}"
dir="${KINFALL_BUILD_DIR:-kh-build/figures}"
blender="${KINFALL_BLENDER:-kh-build/blender-4.5.17-linux-x64/blender}"
render="${KINFALL_BLENDER_RENDER:-blender/blender}"
if [ -z "$host" ]; then
	echo "No KINFALL_BUILD_HOST: build on a host with Blender 4.5:"
	echo "  blender -b --python-exit-code 1 -P tools/animation/game_items.py -- assets/ford/items/game-items.glb"
	echo "  blender -b --python-exit-code 1 -P tools/animation/render_item_icons.py -- assets/ford/items/game-items.glb OUT && cp OUT/$id.webp assets/ui/items/$kebab.webp"
	echo "  node tools/update-item-hashes.mjs $kebab"
	exit 0
fi
tarball="$(mktemp)"
log="$(mktemp)"
trap 'rm -f "$tarball" "$log"' EXIT
tar czf "$tarball" tools/animation
remote() { ssh "$host" "$shell"; }
{
	cat <<HEAD
set -e
DIR=~/$dir/new-item
BLENDER=~/$blender
RENDER=~/$render
rm -rf "\$DIR" && mkdir -p "\$DIR/src" "\$DIR/icons"
base64 -d <<'ARCHIVE' | tar xz -C "\$DIR/src"
HEAD
	base64 <"$tarball"
	cat <<'REMOTE'
ARCHIVE
cd "$DIR/src/tools/animation"
"$BLENDER" -b --python-exit-code 1 -P game_items.py -- "$DIR/game-items.glb" > "$DIR/glb.log" 2>&1 || { echo NEW_ITEM_FAILED glb; tail -5 "$DIR/glb.log"; exit 1; }
# The icons render with Blender 4.2 (KINFALL_BLENDER_RENDER): the 4.5 EEVEE render crashes headless on the build host. A signal death (134, 139) is run again, up to three times.
rc=0
for try in 1 2 3; do
  set +e; "$RENDER" -b --python-exit-code 1 -P render_item_icons.py -- "$DIR/game-items.glb" "$DIR/icons" > "$DIR/icon.log" 2>&1; rc=$?; set -e
  [ $rc -eq 0 ] && break
  [ $rc -ne 134 ] && [ $rc -ne 139 ] && break
done
[ $rc -eq 0 ] || { echo NEW_ITEM_FAILED icon $rc; tail -5 "$DIR/icon.log"; exit 1; }
echo NEW_ITEM_DONE
REMOTE
} | remote >"$log"
grep -q NEW_ITEM_DONE "$log" || { cat "$log" >&2; echo "The build on the host failed" >&2; exit 1; }
echo "cat ~/$dir/new-item/game-items.glb" | remote >assets/ford/items/game-items.glb
echo "cat ~/$dir/new-item/icons/$id.webp" | remote >"assets/ui/items/$kebab.webp"
[ -s "assets/ui/items/$kebab.webp" ] || { echo "No icon came back" >&2; exit 1; }
node tools/update-item-hashes.mjs "$kebab"
echo "CHECK NEW ITEM $id: game-items.glb and assets/ui/items/$kebab.webp rebuilt, hashes written"
