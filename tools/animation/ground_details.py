"""Ground details for tools/animation/flora_species.py (docs/design/ground-details.md): a fallen log, a stump,
scattered stones and a clump of mushrooms, so the ground stops reading as a uniform carpet. Low-poly meshes of
tapering tubes with flat colours (no painted texture: nothing thin to vanish in the cut-out), this repository's
own work under its licence.
"""

import math
import random

from mathutils import Vector

from flora_parts import Builder, hex_rgb, material


def log(variant):
    """A fallen log lying on the ground, a pale heartwood disc at each end, a short broken branch stub."""
    rng = random.Random(601)
    bark = material("log-bark", colour=hex_rgb("#7d6244"))
    wood = material("log-wood", colour=hex_rgb("#d9bf8e"))
    built = Builder()
    length = 2.6
    built.tube(bark, [Vector((-length / 2, 0, 0.26)), Vector((0, 0.04, 0.27)), Vector((length / 2, 0, 0.24))], [0.26, 0.28, 0.23], sides=8)
    for sign in (-1, 1):
        end = Vector((sign * length / 2, 0, 0.25))
        built.tube(wood, [end, end + Vector((sign * 0.02, 0, 0))], [0.2, 0.2], sides=8)
    built.tube(bark, [Vector((0.3, 0.2, 0.36)), Vector((0.45, 0.45, 0.5))], [0.07, 0.05], sides=6)
    return "log_01", built, False


def stump(variant):
    """A tree stump: a short flared trunk with a pale cut top and a few roots."""
    bark = material("stump-bark", colour=hex_rgb("#7a5d40"))
    wood = material("stump-wood", colour=hex_rgb("#d4b886"))
    built = Builder()
    built.tube(bark, [Vector((0, 0, 0)), Vector((0, 0, 0.18)), Vector((0, 0, 0.5))], [0.46, 0.34, 0.3], sides=9)
    built.tube(wood, [Vector((0, 0, 0.5)), Vector((0, 0, 0.51))], [0.28, 0.28], sides=9)
    for k in range(4):
        a = math.tau * k / 4 + 0.4
        built.tube(bark, [Vector((math.cos(a) * 0.25, math.sin(a) * 0.25, 0.12)), Vector((math.cos(a) * 0.62, math.sin(a) * 0.62, 0.0))], [0.1, 0.04], sides=5)
    return "stump_01", built, False


def stone(variant):
    """A scatter of three stones, one larger, pale grey-brown, flat on the ground."""
    rng = random.Random(613)
    greys = [hex_rgb(c) for c in ("#a9a396", "#b8b2a4", "#9a9486")]
    built = Builder()
    for k, (x, y, size) in enumerate([(0, 0, 0.5), (0.7, 0.35, 0.3), (-0.5, 0.55, 0.22)]):
        mat = material(f"stone-{k}", colour=greys[k])
        radii = [size * rng.uniform(0.95, 1.1), size * rng.uniform(1.0, 1.2), size * rng.uniform(0.55, 0.7)]
        built.tube(mat, [Vector((x, y, 0)), Vector((x, y, size * 0.5)), Vector((x, y, size * 0.85))], radii, sides=6)
    return "stones_01", built, False


def mushroom(variant):
    """A clump of three mushrooms: pale stalks and broad red-brown caps with cream spots."""
    rng = random.Random(619)
    stalk = material("mushroom-stalk", colour=hex_rgb("#efe6d2"))
    cap = material("mushroom-cap", colour=hex_rgb("#c8502e"))
    built = Builder()
    for x, y, h in [(0, 0, 0.22), (0.2, 0.12, 0.15), (-0.16, 0.14, 0.12)]:
        foot = Vector((x, y, 0))
        built.tube(stalk, [foot, foot + Vector((0, 0, h))], [h * 0.22, h * 0.18], sides=6)
        built.tube(cap, [foot + Vector((0, 0, h * 0.92)), foot + Vector((0, 0, h * 1.15)), foot + Vector((0, 0, h * 1.3))], [h * 0.62, h * 0.55, h * 0.18], sides=8)
    return "mushroom_01", built, False


species = {
    "log": [lambda: log(0)],
    "stump": [lambda: stump(0)],
    "stones": [lambda: stone(0)],
    "mushroom": [lambda: mushroom(0)],
}
