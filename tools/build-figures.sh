#!/usr/bin/env bash
# Rebuilds both figures with their generated garments on a build host, brings the GLBs back and updates their hashes.
#   KINFALL_BUILD_HOST=user@host tools/build-figures.sh [--sheet]
# The two figures build one after the other (side by side the first is killed for memory), and a build that dies
# from a signal (Blender exits 134 or 139 now and then) is run again, up to three times. The GLBs land in
# assets/ford and tools/update-figure-hashes.mjs rewrites their sha256 in the model manifest and THIRD_PARTY.md.
# With --sheet, tools/animation/render_piece_sheet.py also renders a contact sheet per generated piece
# (original garment above, piece below; rest, walk, crouch) into .jarvis-artifacts/figure-sheets.
# Settings, all overridable: KINFALL_BUILD_SHELL (default: bash -s; on a Windows host with WSL:
# "wsl.exe -d Ubuntu -u USER -- bash -s"), KINFALL_BUILD_DIR (default kh-build/figures under the remote home),
# KINFALL_BLENDER (the build, Blender 4.5), KINFALL_BLENDER_RENDER (the sheets, Blender 4.2: the 4.5 workbench
# crashes) and KINFALL_PACKS (the Quaternius packs), all paths relative to the remote home.
# KH_ALLOW_CHECKS=1 builds although a piece check fails; KH_ALLOW_CROSSINGS defaults to 1.
# No host is named here. Everything goes through the one remote shell: the sources travel as base64 inside its
# script and the results come back as its output, so no second command needs quoting.
set -euo pipefail
host="${KINFALL_BUILD_HOST:?set KINFALL_BUILD_HOST to the build host, for example user@host}"
shell="${KINFALL_BUILD_SHELL:-bash -s}"
dir="${KINFALL_BUILD_DIR:-kh-build/figures}"
blender="${KINFALL_BLENDER:-kh-build/blender-4.5.17-linux-x64/blender}"
render="${KINFALL_BLENDER_RENDER:-blender/blender}"
packs="${KINFALL_PACKS:-kh-build/packs}"
sheet=0
[ "${1:-}" = "--sheet" ] && sheet=1
cd "$(dirname "$0")/.."
tarball="$(mktemp)"
trap 'rm -f "$tarball"' EXIT
tar czf "$tarball" tools/animation

remote() { ssh "$host" "$shell"; }
fetch() { echo "cat ~/$dir/$1" | remote; }

{
	cat <<HEAD
set -e
DIR=~/$dir
BLENDER=~/$blender
RENDER=~/$render
PACKS=~/$packs
SHEET=$sheet
export KH_ALLOW_CHECKS=${KH_ALLOW_CHECKS:-}
# The known crossings (sword hilts, hair against the tunic) are listed, not refused, as in every build so far.
export KH_ALLOW_CROSSINGS=${KH_ALLOW_CROSSINGS:-1}
mkdir -p "\$DIR"
cd "\$DIR"
rm -rf src out && mkdir -p src out
base64 -d <<'ARCHIVE' | tar xz -C src
HEAD
	base64 <"$tarball"
	cat <<'REMOTE'
ARCHIVE
cd "$DIR/src/tools/animation"
# Run the command again while Blender dies from a signal (134, 139); any other failure stops it.
again() {
  local rc=0
  for try in 1 2 3; do
    set +e; "$@"; rc=$?; set -e
    [ $rc -eq 0 ] && return 0
    echo "attempt $try exit $rc" >&2
    [ $rc -ne 134 ] && [ $rc -ne 139 ] && return $rc
  done
  return $rc
}
for body in man woman; do
  again nice -n 10 "$BLENDER" -b --python-exit-code 1 -P build_quaternius.py -- $body "$PACKS" "$DIR/out/$body-average-outfit.glb" \
    > "$DIR/out/$body.log" 2>&1 || true
  grep -aE "PIECE|CHECK|Traceback|ValueError" "$DIR/out/$body.log" | grep -v EGL || true
  [ -s "$DIR/out/$body-average-outfit.glb" ] || { echo "BUILD_FAILED $body" >&2; exit 1; }
done
if [ "$SHEET" = 1 ]; then
  mkdir -p "$DIR/out/sheets"
  for body in man woman; do
    again nice -n 10 "$RENDER" -b -P render_piece_sheet.py -- "$DIR/out/$body-average-outfit.glb" "$DIR/out/sheets/$body" \
      > "$DIR/out/sheets/$body.log" 2>&1 || echo "SHEET_FAILED $body" >&2
  done
fi
echo REMOTE_DONE
REMOTE
} | remote | tee "$tarball.log"
grep -q REMOTE_DONE "$tarball.log" || { echo "Remote build did not finish" >&2; exit 1; }
rm -f "$tarball.log"
for body in man woman; do
	fetch "out/$body-average-outfit.glb" >"assets/ford/$body-average-outfit.glb.new"
	mv "assets/ford/$body-average-outfit.glb.new" "assets/ford/$body-average-outfit.glb"
done
node tools/update-figure-hashes.mjs .
if [ "$sheet" = 1 ]; then
	mkdir -p .jarvis-artifacts/figure-sheets
	for name in $(echo "ls ~/$dir/out/sheets | grep 'sheet-'" | remote | tr -d '\r'); do
		fetch "out/sheets/$name" >".jarvis-artifacts/figure-sheets/$name"
	done
	echo "Sheets in .jarvis-artifacts/figure-sheets"
fi
