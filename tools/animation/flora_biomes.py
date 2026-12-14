"""A second plant for each main biome, for tools/animation/flora_species.py (docs/design/biomes.md): Lanternfell's
juniper, Saltmeadow's sea lavender, the yucca of the Ochre Steps and Thistlewake's gorse. Low plants built as
clusters of cut-out cards painted from seeded strokes, so the models are this repository's own work under its
licence.
"""

import math
import random

from mathutils import Vector

from flora_parts import Builder, Canvas, hex_rgb, material, shade


def cluster(built, mat, rng, cards, height, width, spread, lean_max=0.3):
    """Cards standing on a small foot, turned round the vertical axis, each leaning a little out."""
    for k in range(cards):
        a = math.tau * k / cards + rng.uniform(-0.25, 0.25)
        lean = rng.uniform(0.0, lean_max)
        base = Vector((math.cos(a), math.sin(a), 0)) * rng.uniform(0, spread)
        out = Vector((math.cos(a) * math.sin(lean), math.sin(a) * math.sin(lean), math.cos(lean)))
        built.card(mat, base, out * height * rng.uniform(0.85, 1.05),
                   Vector((-math.sin(a), math.cos(a), 0)) * width * rng.uniform(0.75, 0.95))


def juniper_sprays(seed, greens, berry):
    """A juniper seen side on: woody stems from the bottom splitting into short scaly sprays of dark needles,
    a few blue-grey berries among them."""
    rng = random.Random(seed)
    canvas = Canvas(256, 256)

    def grow(x, y, angle, length, radius, depth):
        end = (min(0.94, max(0.06, x + math.sin(angle) * length)), min(0.9, y + math.cos(angle) * length))
        canvas.stroke((x, y), end, radius, radius * 0.7, hex_rgb("#4a3f33"))
        for _ in range(int(length * 70)):
            t = rng.uniform(0.2, 1.0)
            px, py = x + (end[0] - x) * t, y + (end[1] - y) * t
            a = angle + rng.uniform(-1.1, 1.1)
            tip = (px + math.sin(a) * 0.05, py + math.cos(a) * 0.05)
            canvas.stroke((px, py), tip, 4.2, 1.4, shade(rng, rng.choice(greens), 0.04))
        if depth:
            for turn in (-1, 1):
                grow(*end, angle + turn * rng.uniform(0.4, 0.7), length * 0.62, radius * 0.7, depth - 1)
        elif rng.random() < 0.5:
            canvas.dab(end[0] * 256, end[1] * 256, 3.2, berry)

    for _ in range(3):
        grow(0.5 + rng.uniform(-0.12, 0.12), 0.0, rng.uniform(-0.35, 0.35), 0.3, 4.0, 2)
    return canvas


def juniper(variant):
    """A Lanternfell juniper: a low, dark green, spreading conifer shrub; the second variant is the taller,
    narrower one of the sheltered slopes."""
    height, width, cards, seed = [(0.9, 1.5, 8, 311), (1.4, 1.1, 8, 317)][variant]
    rng = random.Random(seed)
    greens = [hex_rgb(c) for c in ("#4a7050", "#5a8a5e", "#3f6347", "#6a9a6c")]
    sprays = material(f"juniper-sprays-{variant}", juniper_sprays(seed, greens, hex_rgb("#6b7d93")).image(f"juniper-sprays-{variant}"))
    built = Builder()
    cluster(built, sprays, rng, cards, height, width, 0.12 * width, lean_max=0.5)
    return f"juniper_0{variant + 1}", built, False


def statice_sprays(seed, leaf, lilacs):
    """Sea lavender seen side on: a flat rosette of leathery leaves at the foot, and a few wiry stems branching
    into a haze of small pale lilac flowers."""
    rng = random.Random(seed)
    canvas = Canvas(256, 256)
    for _ in range(9):
        side = rng.choice((-1, 1))
        tip = (0.5 + side * rng.uniform(0.15, 0.4), rng.uniform(0.08, 0.2))
        canvas.stroke((0.5 + rng.uniform(-0.04, 0.04), 0.0), tip, 8.0, 2.0, shade(rng, leaf, 0.04))
    for _ in range(6):
        x = 0.5 + rng.uniform(-0.2, 0.2)
        top = rng.uniform(0.5, 0.78)
        mid = (x + rng.uniform(-0.04, 0.04), top * 0.6)
        canvas.stroke((0.5, 0.1), mid, 1.6, 1.1, hex_rgb("#8a8f6a"))
        canvas.stroke(mid, (x, top), 1.4, 0.8, hex_rgb("#8a8f6a"))
        for _ in range(26):
            spot = (x + rng.uniform(-0.09, 0.09), top + rng.uniform(-0.12, 0.04))
            canvas.dab(spot[0] * 256, spot[1] * 256, rng.uniform(1.6, 2.8), shade(rng, rng.choice(lilacs), 0.04))
    return canvas


def statice(variant):
    """A Saltmeadow sea lavender: a low rosette with hazy lilac flower sprays; the second variant has gone pale
    and paper-dry at the end of summer."""
    height, width, cards, seed, lilacs = [
        (0.5, 0.7, 7, 331, ("#b69ad0", "#c7acdc", "#a287c0", "#d4bde6")),
        (0.45, 0.65, 7, 337, ("#d9d2cf", "#c9c0bd", "#e6dfdc", "#b8aeb0")),
    ][variant]
    rng = random.Random(seed)
    leaf = hex_rgb("#6f8466")
    sprays = material(f"statice-sprays-{variant}", statice_sprays(seed, leaf, [hex_rgb(c) for c in lilacs]).image(f"statice-sprays-{variant}"))
    built = Builder()
    cluster(built, sprays, rng, cards, height, width, 0.08 * width, lean_max=0.25)
    return f"statice_0{variant + 1}", built, False


def yucca_blades(seed, blade, stalk, flower):
    """A yucca seen side on: a rosette of stiff, sword-shaped blades radiating from the foot and one tall bare
    stalk with a spike of cream bells at the top."""
    rng = random.Random(seed)
    canvas = Canvas(256, 384)
    for _ in range(26):
        side = rng.choice((-1, 1))
        spread = rng.uniform(0.08, 0.42)
        tip = (0.5 + side * spread, rng.uniform(0.2, 0.52) * (1.0 - spread))
        canvas.stroke((0.5 + rng.uniform(-0.03, 0.03), 0.0), tip, 11.0, 2.2, shade(rng, blade, 0.04))
    canvas.stroke((0.5, 0.0), (0.5 + rng.uniform(-0.03, 0.03), 0.8), 5.0, 3.0, stalk)
    for _ in range(36):
        spot = (0.5 + rng.uniform(-0.05, 0.05), rng.uniform(0.6, 0.86))
        canvas.dab(spot[0] * 256, spot[1] * 384, rng.uniform(3.0, 4.6), shade(rng, rng.choice(flower), 0.04))
    return canvas


def yucca(variant):
    """An Ochre Steps yucca: a spiky grey-green rosette with a tall flower stalk of cream bells."""
    rng = random.Random(347)
    blade = hex_rgb("#8fa874")
    flower = [hex_rgb(c) for c in ("#efe6c8", "#e4d9b4", "#f4eed6")]
    image = yucca_blades(347, blade, hex_rgb("#8a7a52"), flower)
    blades = material("yucca-blades", image.image("yucca-blades"))
    built = Builder()
    cluster(built, blades, rng, 6, 1.6, 1.1, 0.05, lean_max=0.15)
    return "yucca_01", built, False


def gorse_spines(seed, greens, yellow):
    """Gorse seen side on: a dense tangle of green spined shoots, studded with bright yellow flowers."""
    rng = random.Random(seed)
    canvas = Canvas(256, 256)
    for _ in range(46):
        x = 0.5 + rng.uniform(-0.3, 0.3)
        a = rng.uniform(-0.9, 0.9)
        length = rng.uniform(0.25, 0.55)
        end = (min(0.95, max(0.05, x + math.sin(a) * length * 0.5)), min(0.92, length * math.cos(a) + 0.05))
        colour = shade(rng, rng.choice(greens), 0.04)
        canvas.stroke((x, 0.0), end, 4.0, 1.6, colour)
        for _ in range(6):
            t = rng.uniform(0.3, 1.0)
            px, py = x + (end[0] - x) * t, end[1] * t
            side = rng.choice((-1, 1))
            canvas.stroke((px, py), (px + side * 0.05, py + 0.04), 2.4, 0.8, colour)
    for _ in range(40):
        canvas.dab(rng.uniform(0.12, 0.88) * 256, rng.uniform(0.15, 0.6) * 256, rng.uniform(3.4, 5.0), shade(rng, rng.choice(yellow), 0.04))
    return canvas


def gorse(variant):
    """A Thistlewake gorse: a round, spined, deep green shrub covered with yellow flowers."""
    rng = random.Random(359)
    greens = [hex_rgb(c) for c in ("#5f8a43", "#6e9c4c", "#527a3a", "#80ae5a")]
    yellow = [hex_rgb(c) for c in ("#f0cf2a", "#e8c21c", "#f6da4a")]
    image = gorse_spines(359, greens, yellow)
    spines = material("gorse-spines", image.image("gorse-spines"))
    built = Builder()
    cluster(built, spines, rng, 9, 1.1, 1.5, 0.12, lean_max=0.45)
    return "gorse_01", built, False


species = {
    "juniper": [lambda: juniper(0), lambda: juniper(1)],
    "statice": [lambda: statice(0), lambda: statice(1)],
    "yucca": [lambda: yucca(0)],
    "gorse": [lambda: gorse(0)],
}
