"""Three more biome plants for tools/animation/flora_species.py (docs/design/biomes.md): heather (Lanternfell's
understory and Thistlewake's slopes), poppy and cornflower (Thistlewake's meadows, in drifts). Low plants built as
clusters of cut-out cards painted from seeded strokes, so the models are this repository's own work under its
licence. Strokes are thick and the colours light and saturated: thin dark strokes vanish or turn black in the game
(M-2289).
"""

import math
import random

from flora_biomes import cluster
from flora_parts import Builder, Canvas, hex_rgb, material, shade


def heather_sheet(seed):
    """Heather side on: a dense mound of short green shoots under a haze of small purple-pink bells."""
    rng = random.Random(seed)
    canvas = Canvas(256, 256)
    greens = [hex_rgb(c) for c in ("#8bb86a", "#9bc678", "#7aa85a")]
    purples = [hex_rgb(c) for c in ("#d58ac8", "#e29ad6", "#c476b8", "#eeb0e4")]
    for _ in range(34):
        x = 0.5 + rng.uniform(-0.34, 0.34)
        top = rng.uniform(0.3, 0.62) * (1.0 - abs(x - 0.5))
        canvas.stroke((0.5 + rng.uniform(-0.05, 0.05), 0.0), (x, top), 6.0, 2.4, shade(rng, rng.choice(greens), 0.04))
    for _ in range(90):
        x = 0.5 + rng.uniform(-0.34, 0.34)
        y = rng.uniform(0.25, 0.7) * (1.0 - abs(x - 0.5) * 0.8)
        canvas.dab(x * 256, y * 256, rng.uniform(6.0, 10.0), shade(rng, rng.choice(purples), 0.04))
    return canvas


def heather(variant):
    """A heather mound with purple-pink flowers."""
    rng = random.Random(503)
    mat = material("heather", heather_sheet(503).image("heather"))
    built = Builder()
    cluster(built, mat, rng, 8, 0.6, 1.2, 0.12, lean_max=0.45)
    return "heather_01", built, False


def stems_sheet(seed, leaf, bloom, spots):
    """Flower stems side on: thin green stems and leaves, each stem topped with a bloom of the given colours."""
    rng = random.Random(seed)
    canvas = Canvas(256, 256)
    for _ in range(9):
        x = 0.5 + rng.uniform(-0.38, 0.38)
        top = rng.uniform(0.5, 0.9)
        canvas.stroke((0.5 + rng.uniform(-0.08, 0.08), 0.0), (x, top), 4.0, 2.6, leaf)
        canvas.stroke((x, top * 0.4), (x + rng.uniform(-0.1, 0.1), top * 0.55), 5.0, 1.6, leaf)
        for k in range(6):
            angle = math.tau * k / 6
            canvas.dab(x * 256 + math.cos(angle) * 6.5, top * 256 + math.sin(angle) * 6.5, 6.5, shade(rng, rng.choice(bloom), 0.04))
        canvas.dab(x * 256, top * 256, 4.5, spots)
    return canvas


def poppy(variant):
    """A scatter of scarlet poppies on thin stems."""
    rng = random.Random(509)
    sheet = stems_sheet(509, hex_rgb("#6f9a4a"), [hex_rgb(c) for c in ("#e03a24", "#ea4a30", "#d02e1e")], hex_rgb("#2b2220"))
    mat = material("poppy", sheet.image("poppy"))
    built = Builder()
    cluster(built, mat, rng, 6, 0.6, 0.7, 0.1, lean_max=0.3)
    return "poppy_01", built, False


def cornflower(variant):
    """A scatter of blue cornflowers on thin stems."""
    rng = random.Random(521)
    sheet = stems_sheet(521, hex_rgb("#7aa056"), [hex_rgb(c) for c in ("#4a78d8", "#5a88e6", "#3f68c4")], hex_rgb("#2a3a8a"))
    mat = material("cornflower", sheet.image("cornflower"))
    built = Builder()
    cluster(built, mat, rng, 6, 0.55, 0.7, 0.1, lean_max=0.3)
    return "cornflower_01", built, False


species = {
    "heather": [lambda: heather(0)],
    "poppy": [lambda: poppy(0)],
    "cornflower": [lambda: cornflower(0)],
}
