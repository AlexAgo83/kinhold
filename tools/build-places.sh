#!/usr/bin/env bash
# Builds the kit of the places of the history (tools/animation/places_kit.py) on a build host with Blender and installs
# the GLBs (hut, post, hearth) in assets/places. The host settings are those of tools/build-helmets.sh (KINFALL_BUILD_HOST,
# KINFALL_BUILD_SHELL, KINFALL_BLENDER_RENDER). Every line the build prints that starts with CHECK is shown.
#   KINFALL_BUILD_HOST=user@host tools/build-places.sh
set -euo pipefail
cd "$(dirname "$0")/.."
host="${KINFALL_BUILD_HOST:?set KINFALL_BUILD_HOST}"
shell="${KINFALL_BUILD_SHELL:-bash -s}"
render="${KINFALL_BLENDER_RENDER:-blender/blender}"
script="$(base64 -w0 <tools/animation/places_kit.py)"
log="$(mktemp)"
trap 'rm -f "$log"' EXIT
ssh "$host" "$shell" >"$log" <<REMOTE
set -e
dir=\$(mktemp -d)
echo "$script" | base64 -d > "\$dir/places_kit.py"
rc=0
for try in 1 2 3; do
  set +e; ~/$render -b --python-exit-code 1 -P "\$dir/places_kit.py" -- "\$dir" > "\$dir/build.log" 2>&1; rc=\$?; set -e
  [ \$rc -eq 0 ] && break
  [ \$rc -ne 134 ] && [ \$rc -ne 139 ] && break
done
grep -aE "^CHECK|Traceback|Error" "\$dir/build.log" | grep -v EGL || true
[ \$rc -eq 0 ] || { echo PLACES_FAILED \$rc; tail -8 "\$dir/build.log"; exit 1; }
echo PLACES_DONE
for name in hut post hearth; do echo "BASE64 \$name \$(base64 -w0 "\$dir/\$name.glb")"; done
REMOTE
grep -a "^CHECK\|PLACES_\|Traceback\|Error" "$log" | grep -v "BASE64" || true
grep -q PLACES_DONE "$log" || { echo "The build on the host failed" >&2; exit 1; }
for name in hut post hearth; do
	grep -a "^BASE64 $name " "$log" | cut -d' ' -f3 | base64 -d > "assets/places/$name.glb"
	[ -s "assets/places/$name.glb" ] || { echo "No $name.glb came back" >&2; exit 1; }
	echo "CHECK $name installed (assets/places/$name.glb, $(wc -c <"assets/places/$name.glb") bytes)"
done
