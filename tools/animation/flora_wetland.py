"""The plants of two sub-biomes for tools/animation/flora_species.py: Saltmeadow's reeds of the reed marsh and
Thistlewake's birches of the birch copses (docs/design/sub-biomes.md). Built the same way as the other species:
tubes for the wood, cut-out cards painted from seeded strokes, so the models are this repository's own work under
its licence.
"""

import math
import random

from mathutils import Vector

from flora_parts import Builder, Canvas, hex_rgb, material, shade


def reed_stems(seed, greens, heads):
    """Reeds seen side on: tall thin stems from the bottom, a few long blades leaning out from each, and a
    feathery brown plume at the tip of the tallest."""
    rng = random.Random(seed)
    canvas = Canvas(256, 384)
    for _ in range(11):
        x = 0.5 + rng.uniform(-0.3, 0.3)
        top = rng.uniform(0.62, 0.9)
        lean = rng.uniform(-0.08, 0.08)
        end = (x + lean, top)
        canvas.stroke((x, 0.0), end, 2.4, 1.0, shade(rng, rng.choice(greens), 0.04))
        # Long blades sweeping out from the lower stem.
        for _ in range(3):
            t = rng.uniform(0.15, 0.6)
            px, py = x + lean * t, top * t
            side = rng.choice((-1, 1))
            tip = (px + side * rng.uniform(0.1, 0.22), py + rng.uniform(0.12, 0.3))
            canvas.stroke((px, py), tip, 3.0, 0.6, shade(rng, rng.choice(greens), 0.05))
        if top > 0.75:
            for _ in range(26):
                a = rng.uniform(-0.55, 0.55)
                base = (end[0], end[1] - rng.uniform(0.0, 0.05))
                tip = (base[0] + math.sin(a) * 0.05, base[1] + math.cos(a) * rng.uniform(0.06, 0.1))
                canvas.stroke(base, tip, 1.6, 0.5, shade(rng, rng.choice(heads), 0.04))
    return canvas


def reed(variant):
    """A Saltmeadow reed clump of the reed marsh: tall pale green stems with brown plumes; the second variant is
    a lower, denser stand gone yellow at the tips."""
    height, width, cards, seed, greens, heads = [
        (1.9, 0.9, 8, 211, ("#7d8f55", "#8da063", "#6f8049", "#9aab6e"), ("#8a6a45", "#9c7b52", "#745836")),
        (1.5, 1.0, 9, 223, ("#9aa461", "#a8b06d", "#8a9557", "#b2b878"), ("#a07f50", "#b08e5c", "#8a6a45")),
    ][variant]
    rng = random.Random(seed)
    image = reed_stems(seed, [hex_rgb(c) for c in greens], [hex_rgb(c) for c in heads])
    stems = material(f"reed-stems-{variant}", image.image(f"reed-stems-{variant}"))
    built = Builder()
    for k in range(cards):
        a = math.tau * k / cards + rng.uniform(-0.25, 0.25)
        lean = rng.uniform(0.0, 0.18)
        base = Vector((math.cos(a), math.sin(a), 0)) * rng.uniform(0, width * 0.12)
        out = Vector((math.cos(a) * math.sin(lean), math.sin(a) * math.sin(lean), math.cos(lean)))
        along = out * height * rng.uniform(0.85, 1.05)
        across = Vector((-math.sin(a), math.cos(a), 0))
        built.card(stems, base, along, across * width * rng.uniform(0.75, 0.95))
    return f"reed_0{variant + 1}", built, False


def birch_leaves(seed, greens):
    """The birch's crown seen from above: small light leaves in loose sprays in every direction."""
    rng = random.Random(seed)
    canvas = Canvas(256, 256)
    for _ in range(60):
        x, y = rng.uniform(0.08, 0.92), rng.uniform(0.08, 0.92)
        a = rng.uniform(0, math.tau)
        for _ in range(7):
            leaf = (x + math.cos(a + rng.uniform(-0.8, 0.8)) * rng.uniform(0.02, 0.07),
                    y + math.sin(a + rng.uniform(-0.8, 0.8)) * rng.uniform(0.02, 0.07))
            canvas.dab(leaf[0] * 256, leaf[1] * 256, rng.uniform(4.0, 6.5), shade(rng, rng.choice(greens), 0.05))
    return canvas


def birch(variant):
    """A Thistlewake birch: a slim, slightly leaning pale trunk with dark scars, a few thin limbs and a loose
    oval crown of small light green leaves; the second variant is a twin-stemmed copse tree."""
    height, spread, lean, twin, seed = [(8.5, 3.6, 0.35, False, 233), (7.0, 3.4, 0.5, True, 251)][variant]
    rng = random.Random(seed)
    greens = [hex_rgb(c) for c in ("#8fb25a", "#9cbf66", "#7da34d", "#aac977")]
    bark = material(f"birch-bark-{variant}", colour=hex_rgb("#d6d2c6"))
    scar = material(f"birch-scar-{variant}", colour=hex_rgb("#35312c"))
    leaves = material(f"birch-leaves-{variant}", birch_leaves(seed, greens).image(f"birch-leaves-{variant}"))
    built = Builder()
    heading = rng.uniform(0, math.tau)
    tilt = Vector((math.cos(heading), math.sin(heading), 0)) * lean
    crown_base = height * 0.22
    stems = [(Vector((0, 0, 0)), tilt)]
    if twin:
        stems.append((Vector((0.22, 0.1, 0)), -tilt * 0.8))
    for foot, drift in stems:
        top = foot + Vector((0, 0, height * 0.9)) + drift * 2.0
        built.tube(bark, [foot, foot + Vector((0, 0, height * 0.45)) + drift, top], [0.14, 0.1, 0.03], sides=8)
        # Dark scars: short collars round the trunk.
        for _ in range(7):
            t = rng.uniform(0.08, 0.7)
            at = foot.lerp(top, t)
            built.tube(scar, [at, at + Vector((0, 0, rng.uniform(0.05, 0.12)))], [0.145 - 0.1 * t] * 2, sides=8)
        # A few thin limbs into the crown.
        for k in range(8):
            a = heading + math.tau * k / 8 + rng.uniform(-0.4, 0.4)
            out = Vector((math.cos(a), math.sin(a), 0))
            start = foot.lerp(top, rng.uniform(0.25, 0.7))
            end = start + out * spread * rng.uniform(0.25, 0.4) + Vector((0, 0, height * rng.uniform(0.14, 0.24)))
            built.tube(bark, [start, start.lerp(end, 0.5) + Vector((0, 0, 0.2)), end], [0.05, 0.035, 0.015], sides=5)
    # The crown: leaf cards on an oval over the limbs, facing out.
    centre = Vector((tilt.x * 1.5, tilt.y * 1.5, crown_base + (height - crown_base) * 0.5))
    for _ in range(70):
        a = rng.uniform(0, math.tau)
        up = math.acos(rng.uniform(-0.85, 1.0))
        normal = Vector((math.sin(up) * math.cos(a), math.sin(up) * math.sin(a), math.cos(up)))
        spot = centre + Vector((normal.x * spread * 0.5, normal.y * spread * 0.5, normal.z * (height - crown_base) * 0.5))
        tangent = normal.cross(Vector((0, 0, 1)))
        tangent = tangent.normalized() if tangent.length > 0.01 else Vector((1, 0, 0))
        other = normal.cross(tangent).normalized()
        size = rng.uniform(1.4, 2.0)
        built.card(leaves, spot - other * size / 2, other * size, tangent * size)
    return f"birch_0{variant + 1}", built, True


species = {
    "reed": [lambda: reed(0), lambda: reed(1)],
    "birch": [lambda: birch(0), lambda: birch(1)],
}
