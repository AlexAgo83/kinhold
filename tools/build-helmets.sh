#!/usr/bin/env bash
# Builds the modelled helmets (tools/animation/build_helmet_variants.py) on the build host with Blender 4.2 and brings
# back the three GLBs and their icons, and installs them. Hashes: node tools/update-item-hashes.mjs leather-cap mail-coif iron-cap
# and helmet-leather helmet-coif helmet-skullcap helmet-crest helmet-great helmet-skull for the GLBs.
#   KINFALL_BUILD_HOST=user@host tools/build-helmets.sh [leather coif skullcap crest great skull]   (default: all six)
# KH_CHECKS_ONLY=1 builds the named helmets in one Blender launch and prints the CHECK lines (sizes, penetration by zone) without exporting.
# The host settings are those of tools/build-figures.sh (KINFALL_BUILD_SHELL, KINFALL_BUILD_DIR, KINFALL_BLENDER_RENDER).
set -euo pipefail
cd "$(dirname "$0")/.."
host="${KINFALL_BUILD_HOST:?set KINFALL_BUILD_HOST}"
shell="${KINFALL_BUILD_SHELL:-bash -s}"
dir="${KINFALL_BUILD_DIR:-kh-build/figures}"
render="${KINFALL_BLENDER_RENDER:-blender/blender}"
variants=("$@")
[ ${#variants[@]} -gt 0 ] || variants=(leather coif skullcap crest great skull)
tarball="$(mktemp)"
log="$(mktemp)"
trap 'rm -f "$tarball" "$log"' EXIT
tar czf "$tarball" tools/animation
remote() { ssh "$host" "$shell"; }
{
	cat <<HEAD
set -e
export KH_CHECKS_ONLY="${KH_CHECKS_ONLY:-}"
VARIANTS="${variants[*]}"
DIR=~/$dir/helmets
RENDER=~/$render
rm -rf "\$DIR" && mkdir -p "\$DIR/src" "\$DIR/out"
base64 -d <<'ARCHIVE' | tar xz -C "\$DIR/src"
HEAD
	base64 <"$tarball"
	cat <<'REMOTE'
ARCHIVE
cd "$DIR/src/tools/animation"
rc=0
for try in 1 2 3; do
  set +e; "$RENDER" -b --python-exit-code 1 -P build_helmet_variants.py -- "$DIR/out" $VARIANTS > "$DIR/build.log" 2>&1; rc=$?; set -e
  [ $rc -eq 0 ] && break
  [ $rc -ne 134 ] && [ $rc -ne 139 ] && break
done
grep -aE "^CHECK|Traceback|Error" "$DIR/build.log" | grep -v EGL || true
[ $rc -eq 0 ] || { echo HELMETS_FAILED $rc; tail -8 "$DIR/build.log"; exit 1; }
echo HELMETS_DONE
REMOTE
} | remote >"$log"
cat "$log"
grep -q HELMETS_DONE "$log" || { echo "The build on the host failed" >&2; exit 1; }
[ -z "${KH_CHECKS_ONLY:-}" ] || exit 0   # a checks-only run only prints measures, nothing comes back
mkdir -p .jarvis-artifacts/helmets
declare -A icon=([leather]=leather-cap [coif]=mail-coif [skullcap]=iron-cap [crest]=nasal-helm [great]=great-helm [skull]=skull-crown)
for v in "${variants[@]}"; do
	for name in "helmet-$v.glb" "$v.webp"; do
		echo "cat ~/$dir/helmets/out/$name" | remote >".jarvis-artifacts/helmets/$name"
		[ -s ".jarvis-artifacts/helmets/$name" ] || { echo "No $name came back" >&2; exit 1; }
	done
	cp ".jarvis-artifacts/helmets/helmet-$v.glb" "assets/ford/gear/helmet-$v.glb"
	cp ".jarvis-artifacts/helmets/$v.webp" "assets/ui/items/${icon[$v]}.webp"
done
echo "CHECK helmets built and installed (${variants[*]}: GLBs in assets/ford/gear, icons in assets/ui/items)"
