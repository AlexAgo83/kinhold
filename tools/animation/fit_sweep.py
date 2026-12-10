"""Sweep one fit constant over a list of values without rebuilding the figure for each.

Run through Blender 4.5 LTS (tools/build-figures.sh --sweep NAME=v1,v2,v3 does it on the build host):
  blender -b --python-exit-code 1 -P tools/animation/fit_sweep.py -- SEX PACKS_DIR NAME=v1,v2,v3
NAME is a numeric constant of figure_pieces.py or figure_checks.py (TORSO_WIDEST, SHIFT_LEGS, CLEARANCE, WIDEST...).
The scene loads once, as for a build, up to the piece checks. Then, for every value, the generated pieces are removed,
fitted again with the constant set to it and checked; no export is written. Every check line is printed with the
`CHECK` prefix (the one build-figures.sh lets through), tagged `SWEEP NAME=value`, and a gait check is added: the
sampled frames of the walking clips where a trousers piece crosses the bare legs under it (information). A table closes the run.
"""

import contextlib
import io
import os
import sys
from pathlib import Path

import bpy

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import figure_checks
import figure_pieces
from build_quaternius import CLIPS, build
from figure_checks import check_pieces
from figure_items import clearance
from figure_motion import GAITS, sample_frames
from figure_pieces import add_generated_pieces

MODULES = (figure_pieces, figure_checks)
BARE_LEGS = ("skin-trousers", "skin-boots+trousers", "skin-boots+calf", "skin-shins")


def parse(spec):
    """('TORSO_WIDEST', [1.2, 1.3]) from 'TORSO_WIDEST=1.2,1.3'; stops on a name that is not a numeric constant."""
    name, _, values = spec.partition("=")
    known = [m for m in MODULES if isinstance(getattr(m, name, None), (int, float))]
    if not known or not values:
        raise SystemExit(f"fit_sweep: {spec!r} is not NAME=v1,v2 with NAME a numeric constant of figure_pieces or figure_checks")
    return name, [float(v) for v in values.split(",")]


def refit(rig, pieces, name, value):
    """Remove the pieces, set the constant everywhere it is named, fit the pieces again; returns the new ones."""
    for module in MODULES:
        if hasattr(module, name):
            setattr(module, name, value)
    for piece in pieces:
        mesh = piece.data
        bpy.data.objects.remove(piece, do_unlink=True)
        bpy.data.meshes.remove(mesh)
    return add_generated_pieces(rig, Path(figure_pieces.__file__).resolve().parent / "pieces")


def gait_lines(rig, pieces):
    """(piece, 'gait-crossings', 'n/total', '-', 'OK'): sampled frames of the gait clips where trousers cross the bare legs.

    Information, not a limit: the pieces are fitted a few millimetres off the skin, and the known pieces cross the bare
    legs on every sampled frame (measured on the man's two trousers, 300 of 300), so a change shows as a drop, never as a pass or a fail."""
    objects = bpy.data.objects
    legs = [objects[n] for n in BARE_LEGS if n in objects]
    trousers = [p for p in pieces if p.name.startswith("garment-trousers-")]
    clips = sorted(GAITS & set(CLIPS))
    total = sum(len(sample_frames(bpy.data.actions[c])) for c in clips)
    found = clearance(rig, clips, [(p, legs) for p in trousers])
    rows = []
    for p in trousers:
        frames = {x.split("(")[0] for (item, _), found_frames in found.items() if item == p.name for x in found_frames}
        rows.append((p.name, "gait-crossings", f"{len(frames)}/{total}", "-", "OK"))
    return rows


def sweep(rig, pieces, name, values):
    table = {}
    for value in values:
        tag = f"{name}={value:g}"
        pieces = refit(rig, pieces, name, value)
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            check_pieces(pieces)
        rows = [line.split()[1:] for line in out.getvalue().splitlines() if line.startswith("CHECK ")]
        rows = [(r[0], r[1], r[2], r[4], r[5]) for r in rows] + [
            *gait_lines(rig, pieces)]
        for piece, check, got, limit, status in rows:
            print(f"CHECK SWEEP {tag} {piece} {check} {got} limit {limit} {status}", flush=True)
            table.setdefault((piece, check), {})[tag] = f"{got} {status}"
        fails = sum(r[4] == "FAIL" for r in rows)
        print(f"CHECK SWEEP-RESULT {tag} FAILS {fails} WARNS {sum(r[4] == 'WARN' for r in rows)}", flush=True)
    for (piece, check), cells in table.items():
        print(f"CHECK TABLE {piece} {check} " + " | ".join(f"{t} {c}" for t, c in cells.items()), flush=True)
    print("CHECK SWEEP done", flush=True)


if __name__ == "__main__":
    sex, packs, spec = sys.argv[sys.argv.index("--") + 1:]
    name, values = parse(spec)
    os.environ["KH_ALLOW_CHECKS"] = "1"  # a failing value is a row of the table, not the end of the sweep
    build(sex, Path(packs).resolve(), None, tune=lambda rig, pieces: sweep(rig, pieces, name, values))
