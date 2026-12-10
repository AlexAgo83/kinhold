#!/usr/bin/env bash
# Rebuilds both figures with their generated garments on a build host, brings the GLBs back and updates their hashes.
#   KINFALL_BUILD_HOST=user@host tools/build-figures.sh [--sheet] [--sweep NAME=v1,v2,v3]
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
# Fit work goes check first, export last: --sweep NAME=v1,v2,v3 loads each figure once, refits the generated pieces for
# every value of one fit constant and prints one table of every check (tools/animation/fit_sweep.py), and
# KH_CHECKS_ONLY=1 stops each build right after the piece checks. Neither writes a GLB. A full export refuses to start
# unless a run of either kind passed on this exact tools/animation tree (the receipt is .jarvis-artifacts/figure-receipt-<hash>);
# KH_SKIP_RECEIPT=1 overrides it with a warning. Every build prints its phase times as CHECK PHASE lines.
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
sweep=""
while [ $# -gt 0 ]; do
	case "$1" in
		--sheet) sheet=1 ;;
		--sweep) sweep="${2:?--sweep needs NAME=v1,v2,v3}"; shift ;;
		--sweep=*) sweep="${1#--sweep=}" ;;
		*) echo "Unknown option $1" >&2; exit 2 ;;
	esac
	shift
done
checks_only="${KH_CHECKS_ONLY:-}"
cd "$(dirname "$0")/.."
digest() { sha256sum 2>/dev/null || shasum -a 256; }
tree_hash="$(find tools/animation -type f ! -name '*.pyc' ! -path '*/__pycache__/*' | LC_ALL=C sort \
	| while read -r file; do printf '%s ' "$file"; digest <"$file"; done | digest | cut -d' ' -f1)"
receipt=".jarvis-artifacts/figure-receipt-$tree_hash"
if [ -z "$sweep" ] && [ "$checks_only" != 1 ] && [ ! -f "$receipt" ]; then
	if [ "${KH_SKIP_RECEIPT:-}" = 1 ]; then
		echo "WARNING: no passing checks-only or sweep run for this tools/animation tree; exporting anyway (KH_SKIP_RECEIPT=1)" >&2
	else
		echo "No passing checks-only or sweep run for this tools/animation tree. Run KH_CHECKS_ONLY=1 tools/build-figures.sh or --sweep NAME=v1,v2 first (KH_SKIP_RECEIPT=1 overrides)." >&2
		exit 1
	fi
fi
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
export KH_CHECKS_ONLY=$checks_only
SWEEP='$sweep'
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
  echo "CHECK BODY $body"
  if [ -n "$SWEEP" ]; then
    again nice -n 10 "$BLENDER" -b --python-exit-code 1 -P fit_sweep.py -- $body "$PACKS" "$SWEEP" \
      > "$DIR/out/$body.log" 2>&1 || true
  else
    again nice -n 10 "$BLENDER" -b --python-exit-code 1 -P build_quaternius.py -- $body "$PACKS" "$DIR/out/$body-average-outfit.glb" \
      > "$DIR/out/$body.log" 2>&1 || true
  fi
  grep -aE "PIECE|CHECK|Traceback|ValueError" "$DIR/out/$body.log" | grep -v EGL || true
  # A sweep and a checks-only run write no GLB: they are done when they say so.
  if [ -n "$SWEEP" ]; then grep -aq "CHECK SWEEP done" "$DIR/out/$body.log" || { echo "BUILD_FAILED $body" >&2; exit 1; }
  elif [ "$KH_CHECKS_ONLY" = 1 ]; then grep -aq "CHECKS_ONLY done" "$DIR/out/$body.log" || { echo "BUILD_FAILED $body" >&2; exit 1; }
  else [ -s "$DIR/out/$body-average-outfit.glb" ] || { echo "BUILD_FAILED $body" >&2; exit 1; }
  fi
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
if [ -n "$sweep" ] || [ "$checks_only" = 1 ]; then
	# The receipt: a sweep with a value that failed no check, or a checks-only run with no FAIL line, and no check bypassed.
	passed=0
	if [ -n "$sweep" ]; then
		# Each figure needs one value that failed no check.
		awk '{ gsub(/\r/, "") } /^CHECK BODY/ { b = $3 } /^CHECK SWEEP-RESULT .* FAILS 0 / { ok[b] = 1 } END { exit !(ok["man"] && ok["woman"]) }' "$tarball.log" && passed=1
	else
		grep -aqE '^CHECK .* FAIL[[:space:]]*$' "$tarball.log" || passed=1
	fi
	if [ "$passed" = 1 ] && [ "${KH_ALLOW_CHECKS:-}" != 1 ]; then
		mkdir -p .jarvis-artifacts && echo "$tree_hash" >"$receipt"
		echo "Receipt written for this tools/animation tree; a full export may start."
	else
		echo "No receipt: a check failed (or was bypassed) in this run."
	fi
	rm -f "$tarball.log"
	exit 0
fi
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
