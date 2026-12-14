"""Four more biome plants for tools/animation/flora_species.py (docs/design/sub-biomes.md), each tied to a
sub-biome: cottongrass (Lanternfell's bog), lichen (its scree), marram grass (Saltmeadow's dunes) and marsh iris
(Saltmeadow's creeks and Thistlewake's flood meadows). Low plants built as clusters of cut-out cards painted from
seeded strokes, so the models are this repository's own work under its licence. Strokes are thick and the
colours light: thin dark strokes vanish or turn black in the game (M-2289).
"""

import math
import random

from mathutils import Vector

from flora_biomes import cluster
from flora_parts import Builder, Canvas, hex_rgb, material, shade


def cottongrass_sheet(seed):
    """Cottongrass side on: a tuft of thin green blades and tall wiry stems, each ending in a white cotton head."""
    rng = random.Random(seed)
    canvas = Canvas(256, 384)
    greens = [hex_rgb(c) for c in ("#7fa05a", "#8db066", "#6f9050")]
    for _ in range(16):
        side = rng.choice((-1, 1))
        tip = (0.5 + side * rng.uniform(0.05, 0.4), rng.uniform(0.3, 0.55))
        canvas.stroke((0.5 + rng.uniform(-0.04, 0.04), 0.0), tip, 6.0, 1.4, shade(rng, rng.choice(greens), 0.04))
    for _ in range(7):
        x = 0.5 + rng.uniform(-0.28, 0.28)
        top = rng.uniform(0.55, 0.88)
        canvas.stroke((0.5 + rng.uniform(-0.05, 0.05), 0.0), (x, top), 3.6, 2.6, hex_rgb("#9aa670"))
        for _ in range(7):
            canvas.dab((x + rng.uniform(-0.03, 0.03)) * 256, (top + rng.uniform(-0.025, 0.025)) * 384, rng.uniform(5.0, 8.0), shade(rng, hex_rgb("#f4f2ea"), 0.03))
    return canvas


def cottongrass(variant):
    """A Lanternfell bog's cottongrass: a clump of blades and stems with white cotton heads."""
    rng = random.Random(401)
    mat = material("cottongrass", cottongrass_sheet(401).image("cottongrass"))
    built = Builder()
    cluster(built, mat, rng, 7, 0.75, 0.6, 0.06, lean_max=0.3)
    return "cottongrass_01", built, False


def lichen_sheet(seed):
    """Lichen on stone seen side on: crusts of pale grey-green with a few orange and cream patches."""
    rng = random.Random(seed)
    canvas = Canvas(256, 256)
    colours = [hex_rgb(c) for c in ("#b8c4a4", "#c9d1b6", "#a9b894", "#d7dcc4")]
    warm = [hex_rgb(c) for c in ("#e0a23a", "#d98a2c")]
    for _ in range(46):
        canvas.dab(rng.uniform(0.1, 0.9) * 256, rng.uniform(0.04, 0.55) * 256, rng.uniform(9.0, 16.0), shade(rng, rng.choice(colours), 0.04))
    for _ in range(10):
        canvas.dab(rng.uniform(0.15, 0.85) * 256, rng.uniform(0.05, 0.5) * 256, rng.uniform(5.0, 8.0), shade(rng, rng.choice(warm), 0.04))
    return canvas


def lichen(variant):
    """A scree's lichen: low pale crusts, a few orange patches."""
    rng = random.Random(409)
    mat = material("lichen", lichen_sheet(409).image("lichen"))
    built = Builder()
    cluster(built, mat, rng, 6, 0.28, 0.6, 0.12, lean_max=0.5)
    return "lichen_01", built, False


def marram_sheet(seed):
    """Marram grass side on: stiff, arching straw-green blades from one tuft."""
    rng = random.Random(seed)
    canvas = Canvas(256, 384)
    greens = [hex_rgb(c) for c in ("#a8b878", "#b8c488", "#98a96c", "#c6cd96")]
    for _ in range(22):
        side = rng.choice((-1, 1))
        reach = rng.uniform(0.05, 0.42)
        top = rng.uniform(0.45, 0.92)
        mid = (0.5 + side * reach * 0.3, top * 0.6)
        colour = shade(rng, rng.choice(greens), 0.04)
        canvas.stroke((0.5 + rng.uniform(-0.04, 0.04), 0.0), mid, 7.0, 4.6, colour)
        canvas.stroke(mid, (0.5 + side * reach, top), 4.6, 1.2, colour)
    return canvas


def marram(variant):
    """A Saltmeadow dune's marram grass: a tall tuft of stiff, arching blades."""
    rng = random.Random(419)
    mat = material("marram", marram_sheet(419).image("marram"))
    built = Builder()
    cluster(built, mat, rng, 6, 1.0, 0.95, 0.06, lean_max=0.25)
    return "marram_01", built, False


def iris_sheet(seed):
    """Marsh iris side on: sword leaves and flower stalks with yellow blooms."""
    rng = random.Random(seed)
    canvas = Canvas(256, 384)
    greens = [hex_rgb(c) for c in ("#6f9a4a", "#7cab55", "#5f8a40")]
    for _ in range(12):
        side = rng.choice((-1, 1))
        tip = (0.5 + side * rng.uniform(0.05, 0.3), rng.uniform(0.45, 0.8))
        canvas.stroke((0.5 + rng.uniform(-0.05, 0.05), 0.0), tip, 11.0, 2.4, shade(rng, rng.choice(greens), 0.04))
    for _ in range(3):
        x = 0.5 + rng.uniform(-0.2, 0.2)
        top = rng.uniform(0.7, 0.9)
        canvas.stroke((0.5, 0.0), (x, top), 4.0, 3.0, hex_rgb("#7a9a52"))
        for k in range(5):
            angle = math.tau * k / 5
            canvas.dab(x * 256 + math.cos(angle) * 8, top * 384 + math.sin(angle) * 6, 7.0, shade(rng, hex_rgb("#f2cf2c"), 0.04))
        canvas.dab(x * 256, top * 384, 4.0, hex_rgb("#b8871a"))
    return canvas


def iris(variant):
    """A marsh iris: a fan of sword leaves with a few yellow flowers."""
    rng = random.Random(431)
    mat = material("iris", iris_sheet(431).image("iris"))
    built = Builder()
    cluster(built, mat, rng, 6, 0.9, 0.7, 0.06, lean_max=0.25)
    return "iris_01", built, False


species = {
    "cottongrass": [lambda: cottongrass(0)],
    "lichen": [lambda: lichen(0)],
    "marram": [lambda: marram(0)],
    "iris": [lambda: iris(0)],
}
