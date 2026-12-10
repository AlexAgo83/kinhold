"""Timestamped phase lines for the figure build: `CHECK PHASE <name> <seconds>`.

The CHECK prefix is what tools/build-figures.sh lets through from the build host, so the phase table of a build
is printed beside the piece checks. Each line is the time since the previous mark (the first, since the import).
"""

import time

_last = [time.monotonic()]


def mark(name):
    now = time.monotonic()
    print(f"CHECK PHASE {name} {now - _last[0]:.1f}", flush=True)
    _last[0] = now
