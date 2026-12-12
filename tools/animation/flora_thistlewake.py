"""Thistlewake's own plants for tools/animation/flora_species.py: the weeping willow of the river banks and the
spear thistle of the meadow (docs/design/biomes.md). Built the same way as the other species: tubes for the wood,
cut-out cards painted from seeded strokes, so the models are this repository's own work under its licence.
"""

import math
import random

import numpy as np
from mathutils import Vector

from flora_parts import Builder, Canvas, hex_rgb, material, shade


def willow_strands(seed, greens, twig):
    """Willow curtains seen side on: thin twigs hanging from the top edge (v 0) to the bottom, each set with
    narrow leaves that point down and out, the strands thinning toward their tips."""
    rng = random.Random(seed)
    canvas = Canvas(128, 512)
    for _ in range(11):
        x = rng.uniform(0.08, 0.92)
        sway = rng.uniform(-0.06, 0.06)
        length = rng.uniform(0.7, 0.99)
        points = [(x + sway * math.sin(t * 2.4) * t, t * length) for t in np.linspace(0, 1, 18)]
        for (ax, ay), (bx, by) in zip(points, points[1:]):
            canvas.stroke((ax, ay), (bx, by), 0.9, 0.7, twig)
        for _ in range(int(150 * length)):
            t = rng.random() ** 0.8
            px = x + sway * math.sin(t * 2.4) * t
            py = t * length
            side = rng.choice((-1, 1))
            size = rng.uniform(0.05, 0.085) * (1 - 0.45 * t)
            tip = (px + side * size * 0.45, py + size * 0.9)
            colour = shade(rng, rng.choice(greens), 0.05)
            canvas.stroke((px, py), (min(0.99, max(0.01, tip[0])), min(0.995, tip[1])), 1.5, 0.5, colour)
    return canvas


def willow_leaves(seed, greens):
    """The willow's crown seen from above: loose clumps of narrow leaves in every direction."""
    rng = random.Random(seed)
    canvas = Canvas(256, 256)
    for _ in range(900):
        cx, cy = rng.uniform(0.08, 0.92), rng.uniform(0.08, 0.92)
        if math.hypot(cx - 0.5, cy - 0.5) > 0.42:
            continue
        a = rng.uniform(0, math.tau)
        size = rng.uniform(0.03, 0.05)
        canvas.stroke((cx, cy), (cx + math.cos(a) * size, cy + math.sin(a) * size), 1.6, 0.5,
                      shade(rng, rng.choice(greens), 0.05))
    return canvas


def willow(variant):
    """A Thistlewake weeping willow: a short stout trunk leaning toward the water, forking into a few limbs that
    arch up and out, a dome of foliage and long curtains of leafy strands falling almost to the ground."""
    height, spread, fork, lean, seed = [(9.5, 10.0, 2.6, 0.5, 131), (7.5, 8.0, 2.0, 0.8, 149)][variant]
    rng = random.Random(seed)
    greens = [hex_rgb(c) for c in ("#7d9a58", "#8fa863", "#6b8a4c", "#a3b57a")]
    bark = material(f"willow-bark-{variant}", colour=hex_rgb("#4a3d30"))
    strands = material(f"willow-strands-{variant}",
                       willow_strands(seed, greens, hex_rgb("#7a6a3e")).image(f"willow-strands-{variant}"))
    leaves = material(f"willow-leaves-{variant}", willow_leaves(seed, greens).image(f"willow-leaves-{variant}"))
    built = Builder()
    heading = rng.uniform(0, math.tau)
    tilt = Vector((math.cos(heading), math.sin(heading), 0)) * lean
    top = Vector((0, 0, fork)) + tilt
    built.tube(bark, [Vector((0, 0, 0)), Vector((0, 0, fork * 0.5)) + tilt * 0.35, top], [0.42, 0.34, 0.3], sides=9)
    crown = height * 0.78
    dome = spread * 0.42
    tips = []
    for k in range(4):
        a = heading + math.tau * k / 4 + rng.uniform(-0.4, 0.4)
        out = Vector((math.cos(a), math.sin(a), 0))
        end = top + out * dome * rng.uniform(0.55, 0.8) + Vector((0, 0, crown - fork + rng.uniform(-0.8, 0.4)))
        middle = top.lerp(end, 0.45) + out * 0.6 + Vector((0, 0, 0.5))
        built.tube(bark, [top, middle, end], [0.2, 0.14, 0.06], sides=7)
        tips.append(end)
    # The dome: leaf cards on a flattened half sphere over the limbs, facing out.
    centre = Vector((tilt.x, tilt.y, crown - 0.4))
    for _ in range(56):
        a = rng.uniform(0, math.tau)
        up = math.acos(rng.uniform(0.15, 1.0))
        normal = Vector((math.sin(up) * math.cos(a), math.sin(up) * math.sin(a), math.cos(up)))
        spot = centre + Vector((normal.x * dome, normal.y * dome, normal.z * height * 0.26))
        tangent = normal.cross(Vector((0, 0, 1)))
        tangent = tangent.normalized() if tangent.length > 0.01 else Vector((1, 0, 0))
        other = normal.cross(tangent).normalized()
        size = rng.uniform(2.2, 3.0)
        built.card(leaves, spot - other * size / 2, other * size, tangent * size)
    # The curtains: strands hanging from the rim and the underside of the dome, longest at the rim.
    for _ in range(52):
        a = rng.uniform(0, math.tau)
        r = math.sqrt(rng.uniform(0.25, 1.0))
        out = Vector((math.cos(a), math.sin(a), 0))
        root = centre + out * dome * r * 1.05 + Vector((0, 0, height * 0.1 * (1 - r) + rng.uniform(-0.6, 0.3)))
        # Uneven lengths: some strands sweep the grass, others stop halfway, so the curtain has a ragged hem.
        drop = (root.z - 0.5) * rng.choice((rng.uniform(0.35, 0.6), rng.uniform(0.7, 1.0), rng.uniform(0.85, 1.0)))
        along = Vector((out.x * rng.uniform(0.2, 0.9), out.y * rng.uniform(0.2, 0.9), -drop))
        across = out.cross(Vector((0, 0, 1))).normalized() * rng.uniform(1.3, 1.9)
        built.card(strands, root, along, across)
        # A second strand through the same root, turned: the curtain has depth seen edge on.
        built.card(strands, root + out * 0.2, along * 0.85, (across * 0.4 + out * 1.2).normalized() * 1.3)
    return f"willow_0{variant + 1}", built, True


def thistle_stems(seed, flowers, leaves, stem):
    """A spear thistle seen side on: a few branched stems from the bottom middle with spiny, deeply lobed leaves
    and an egg-shaped spiny head at each tip, crowned with a brush of florets."""
    rng = random.Random(seed)
    canvas = Canvas(256, 384)
    heads = []

    def grow(x, y, angle, length, radius, depth):
        end = (x + math.sin(angle) * length, min(0.86, y + math.cos(angle) * length))
        end = (min(0.94, max(0.06, end[0])), end[1])
        canvas.stroke((x, y), end, radius, radius * 0.75, shade(rng, stem, 0.04))
        # Spiny leaves along the stem: lobes ending in pale spines, pointing up and out.
        for _ in range(int(length * 10)):
            t = rng.uniform(0.1, 0.9)
            px, py = x + (end[0] - x) * t, y + (end[1] - y) * t
            side = rng.choice((-1, 1))
            reach = rng.uniform(0.13, 0.22) * (1 - 0.6 * py)
            leaf_end = (px + side * reach, py + reach * 0.45)
            colour = shade(rng, rng.choice(leaves), 0.05)
            canvas.stroke((px, py), leaf_end, 6.0, 1.0, colour)
            for lobe in range(3):
                lt = (lobe + 1) / 4
                lx, ly = px + (leaf_end[0] - px) * lt, py + (leaf_end[1] - py) * lt
                spine = (lx + side * 0.02, ly + 0.035)
                canvas.stroke((lx, ly), spine, 1.4, 0.3, colour)
                canvas.stroke(spine, (spine[0] + side * 0.008, spine[1] + 0.012), 0.5, 0.3, hex_rgb("#d8d2a8"))
        if depth == 0:
            heads.append(end)
            return
        for turn in (-1, 1):
            grow(*end, angle + turn * rng.uniform(0.35, 0.6), length * rng.uniform(0.45, 0.6), radius * 0.75,
                 depth - 1)
        heads.append(end)

    # The basal rosette: broad spiny leaves splayed low and wide.
    for _ in range(9):
        side = rng.choice((-1, 1))
        root = (0.5 + rng.uniform(-0.04, 0.04), rng.uniform(0.0, 0.05))
        end = (0.5 + side * rng.uniform(0.25, 0.42), rng.uniform(0.08, 0.2))
        colour = shade(rng, rng.choice(leaves), 0.05)
        canvas.stroke(root, end, 9.0, 1.5, colour)
        for lobe in range(5):
            lt = (lobe + 1) / 6
            lx, ly = root[0] + (end[0] - root[0]) * lt, root[1] + (end[1] - root[1]) * lt
            canvas.stroke((lx, ly), (lx + side * 0.03, ly + 0.05), 2.4, 0.4, colour)
            canvas.stroke((lx + side * 0.03, ly + 0.05), (lx + side * 0.04, ly + 0.065), 0.6, 0.3, hex_rgb("#d8d2a8"))
    for _ in range(2):
        grow(0.5 + rng.uniform(-0.06, 0.06), 0.0, rng.uniform(-0.15, 0.15), 0.5, 3.6, 1)
    for x, y in heads:
        # The spiny green bract ball, then the purple brush on top.
        for _ in range(34):
            canvas.dab((x + rng.uniform(-0.035, 0.035)) * 256, (y + rng.uniform(0.0, 0.05)) * 384,
                       rng.uniform(2.6, 4.0), shade(rng, hex_rgb("#5d6b3a"), 0.05))
        for _ in range(16):
            spine = (x + rng.uniform(-0.045, 0.045), y + rng.uniform(0.0, 0.05))
            canvas.stroke((x, y + 0.02), spine, 0.6, 0.3, hex_rgb("#c8c29a"))
        for _ in range(60):
            a = rng.uniform(-1.1, 1.1)
            base = (x + rng.uniform(-0.02, 0.02), y + 0.055)
            tip = (base[0] + math.sin(a) * 0.045, base[1] + math.cos(a) * 0.06)
            canvas.stroke(base, tip, 1.7, 0.8, shade(rng, rng.choice(flowers), 0.05))
    return canvas


def thistle(variant):
    """A Thistlewake spear thistle: a clump of branched spiny stems in crossing cards, purple flower heads on top;
    the second variant is the old plant gone to seed, its heads pale and downy."""
    height, width, cards, seed, flowers = [
        (1.15, 0.8, 7, 167, ("#8a3f8f", "#9d4d9e", "#7a3380", "#a65aa8")),
        (1.3, 0.9, 8, 181, ("#e4dfd0", "#d8d2c0", "#eee9dc", "#c9c2ad")),
    ][variant]
    rng = random.Random(seed)
    leaves = [hex_rgb(c) for c in ("#5e7040", "#6b7d48", "#54663a", "#738652")]
    image = thistle_stems(seed, [hex_rgb(c) for c in flowers], leaves, hex_rgb("#647343"))
    stems = material(f"thistle-stems-{variant}", image.image(f"thistle-stems-{variant}"))
    built = Builder()
    for k in range(cards):
        a = math.tau * k / cards + rng.uniform(-0.25, 0.25)
        lean = rng.uniform(0.0, 0.3)
        base = Vector((math.cos(a), math.sin(a), 0)) * rng.uniform(0, width * 0.12)
        out = Vector((math.cos(a) * math.sin(lean), math.sin(a) * math.sin(lean), math.cos(lean)))
        along = out * height * rng.uniform(0.85, 1.05)
        across = Vector((-math.sin(a), math.cos(a), 0))
        built.card(stems, base, along, across * width * rng.uniform(0.75, 0.95))
    return f"thistle_0{variant + 1}", built, False


species = {
    "willow": [lambda: willow(0), lambda: willow(1)],
    "thistle": [lambda: thistle(0), lambda: thistle(1)],
}
