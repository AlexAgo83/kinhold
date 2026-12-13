#!/usr/bin/env bash
# The region bench (tools/bench-region.mjs) of a pushed branch, run on the capture worker's graphics card.
#   tools/bench.sh <branch> [label] [bench options...]   e.g. tools/bench.sh my-branch before --passes
# The worker builds the branch in a checkout of its own (a git worktree removed afterwards), so a capture or another
# bench queued on the same worker cannot switch the branch under it while it waits for the card. The bench holds the
# card lock where it is installed, refuses a software WebGL renderer, and its JSON comes back to
# .jarvis-artifacts/bench/region-<label>.json; its summary lines are printed. Same host settings as tools/capture.sh.
set -euo pipefail
usage='usage: bench.sh <branch> [label] [bench options...]'
branch="${1:?$usage}"
label="${2:-candidate}"
shift $(($# > 1 ? 2 : 1))
options="$*"
out=".jarvis-artifacts/bench"
# The worker's defaults are capture.sh's own, so they are written in one place.
default() { sed -n "s/^$1=\"\${$2:-\(.*\)}\"$/\1/p" "$(dirname "$0")/capture.sh"; }
host="${KINFALL_CAPTURE_HOST:-$(default host KINFALL_CAPTURE_HOST)}"
repo="${KINFALL_CAPTURE_REPO:-$(default repo KINFALL_CAPTURE_REPO)}"
shell="${KINFALL_CAPTURE_SHELL:-$(default shell KINFALL_CAPTURE_SHELL)}"
mkdir -p "$out"
log="$(mktemp)"
trap 'rm -f "$log"' EXIT

status=0
ssh "$host" "$shell" >"$log" <<REMOTE || status=$?
set -e
cd ~/$repo
git fetch -q origin "$branch"
work="\$(mktemp -d /tmp/kh-bench.XXXXXX)"
git worktree add -q --detach "\$work" FETCH_HEAD
cleanup() { cd ~/$repo; [ -n "\${server:-}" ] && kill "\$server" 2>/dev/null; git worktree remove --force "\$work" || true; }
trap cleanup EXIT
cd "\$work"
echo "CHECK bench commit \$(git log --oneline -1)" >&2
# The worker's own dependencies serve every checkout, unless this branch changed the lock file.
if cmp -s package-lock.json ~/$repo/package-lock.json; then
  ln -s ~/$repo/node_modules node_modules
else
  npm ci >/dev/null 2>&1
  echo "CHECK bench npm ci ran (package-lock.json differs)" >&2
fi
npm run build >/dev/null 2>&1
port=\$(python3 -c 'import socket; s=socket.socket(); s.bind(("localhost",0)); print(s.getsockname()[1])')
npx vite preview --strictPort --host localhost --port "\$port" --bypass-lock >/dev/null 2>&1 &
server=\$!
for wait in \$(seq 60); do curl -sf "http://localhost:\$port/" >/dev/null && break; sleep 1; done
gpu=""; [ -x ~/.local/bin/jarvis-gpu ] && gpu="\$HOME/.local/bin/jarvis-gpu --"
KINFALL_BENCH_URL="http://localhost:\$port" \$gpu node tools/bench-region.mjs "$label" $options >&2 || failed=1
for file in .jarvis-artifacts/region-*.json .jarvis-artifacts/region-*.png; do [ -f "\$file" ] && { echo "FILE \$(basename "\$file")"; base64 -w0 "\$file"; echo; }; done
exit \${failed:-0}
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
exit "$status"
