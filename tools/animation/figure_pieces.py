"""Fit generated trousers to a figure as variants of its own trousers.

build_quaternius.py calls `add_generated_pieces` once the bones carry the game's names. Each
`tools/animation/pieces/trousers-<variant>.glb` (from prepare_generated_piece.py) becomes
`garment-trousers-<variant>`, one piece for both legs, skinned to the rig like the trousers it replaces:
- it is scaled to the figure's own trousers, waist to hem and across, and centred on them;
- every vertex takes the averaged weights of the nearest vertices of the original trousers and of the leg
  skin under them, so the cloth bends with the thigh and the knee as the skin under it does;
- below the crotch each leg's tube is pushed out wherever the bare leg or the thigh would show through it,
  ring by ring and leg by leg; above it the waist is one ring round the whole hips.
The game hides the original trousers under every variant.
"""

import os

import bpy
from mathutils import Matrix, Vector
from mathutils.kdtree import KDTree

from garment_cloth import attach

# What the cloth must clear: the leg skin left under it.
LEGS = ("skin-trousers", "skin-boots+trousers", "skin-boots+calf", "skin-shins")
CLEARANCE = 0.008
BAND = 0.02
# Past this a ring would read as a flared bucket; what still crosses is left for the crossing report.
WIDEST = 1.35
# Prepared pieces: kind, the figure's own garment, and where the cloth must reach.
# The torso replaces the figure's tunic: `torso-<variant>.glb` becomes `garment-tunic-<variant>`.
KINDS = {"trousers": ("garment-trousers", "trousers"), "torso": ("garment-tunic", "tunic")}


def world_points(obj):
    return [obj.matrix_world @ v.co for v in obj.data.vertices]


def box(points):
    return (Vector([min(p[i] for p in points) for i in range(3)]),
            Vector([max(p[i] for p in points) for i in range(3)]))


def waist_size(points, base, height):
    """Width and depth of the points between 8 % and 30 % of the height above `base`: the body, with no arms."""
    band = [p for p in points if base + 0.08 * height <= p.z <= base + 0.30 * height]
    lo, hi = box(band)
    return hi - lo


def place(generated, original, body_only=False):
    """A copy of the prepared piece (1 m tall, centred, front to -Y) scaled onto the original garment's bounds.

    With body_only the width and depth follow the garment's waist instead of its whole span, which in the rest
    pose includes the outstretched arms; the sleeves then follow the arms through the skin weights."""
    lo, hi = box(world_points(original))
    piece = generated.copy()
    piece.data = generated.data.copy()
    bpy.context.scene.collection.objects.link(piece)
    glo, ghi = box([v.co for v in generated.data.vertices])
    size, gsize = hi - lo, ghi - glo
    if body_only:
        mine = waist_size(world_points(original), lo.z, size.z)
        theirs = waist_size([v.co for v in generated.data.vertices], glo.z, gsize.z)
        size = Vector((mine.x * gsize.x / theirs.x, mine.y * gsize.y / theirs.y, size.z))
    fit = (Matrix.Translation(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))
           @ Matrix.Diagonal((size.x / gsize.x, size.y / gsize.y, size.z / gsize.z, 1)))
    piece.parent = None
    piece.data.transform(fit)
    piece.matrix_world = Matrix.Identity(4)
    return piece


def body_region(name):
    """The skin panels a tunic covers on the trunk: the torso cut, not the sleeves or the legs."""
    return name.startswith("skin-") and "tunic" in name[5:].split("+") and "sleeves" not in name


def crotch_height(skin_points):
    """The height where the legs meet: the lowest point of the leg skin on the body's midline."""
    middle = [p.z for p in skin_points if abs(p.x) < 0.01]
    return min(middle) if middle else min(p.z for p in skin_points)


SHIFT_LEGS = 0.12
SHIFT_TORSO = 0.03
# A torso may swell less than a leg: past this the armour reads as a barrel at the waist and hips.
TORSO_WIDEST = 1.3
# How far, in skin reaches, cloth may stand on the inner side of a leg, toward the other leg.
INNER = 1.1


def bbox_mid(points):
    xs = [p.x for p in points]
    ys = [p.y for p in points]
    return Vector(((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2))


def leg_axis(skin_points, side, lo, hi):
    """A function z -> (x, y): the axis of one leg's skin, a straight line fitted to its per-band box middles.

    The mean of the skin vertices of one band jumps from ring to ring, because the cut skin panels hold vertex rows
    unevenly; the middle of the box is stable and a line through the bands irons out what is left."""
    bands = {}
    for p in skin_points:
        if lo <= p.z <= hi and p.x * side > 0:
            bands.setdefault(round(p.z / BAND), []).append(p)
    mids = [(b * BAND, bbox_mid(ring)) for b, ring in bands.items() if len(ring) >= 6]
    if len(mids) < 3:
        return None
    n = len(mids)
    mz = sum(z for z, _ in mids) / n
    var = sum((z - mz) ** 2 for z, _ in mids) or 1.0
    mean = sum((m for _, m in mids), Vector((0, 0))) / n
    slope = sum(((m - mean) * (z - mz) for z, m in mids), Vector((0, 0))) / var
    return lambda z: mean + slope * (z - mz)


def median(values):
    ordered = sorted(values)
    return ordered[len(ordered) // 2]


def fit_rings(piece, skin_points, crotch, shift_limit, fold=False, widest=None):
    """Fit the cloth to the body ring by ring (and leg by leg below `crotch`); returns the largest widening.

    1. Centre: every ring is moved so that its median sits on the axis of the skin under it, smoothed over the
       neighbouring rings and limited to `shift_limit`. Scaling the piece as a whole leaves a leg's hem in front
       of the knee when the generated legs lean; this puts each ring on its own leg.
    2. Clearance: the ring widens until it clears the skin plus CLEARANCE, at most WIDEST.
    3. With `fold`, a vertex farther out than WIDEST times the skin's reach (the loose panel a generated pair of
       trousers can hang between the thighs) is pulled back onto the nearer leg."""
    widest = WIDEST if widest is None else widest  # read at call time, so fit_sweep.py can vary it
    rings = {}
    for v in piece.data.vertices:
        side = 0 if v.co.z >= crotch else (1 if v.co.x > 0 else -1)
        rings.setdefault((round(v.co.z / BAND), side), []).append(v)
    sections = {}
    zs = [p.z for p in skin_points]
    axes = {side: leg_axis(skin_points, side, min(zs), crotch) for side in (-1, 1)} if crotch > min(zs) else {}
    for (band, side) in rings:
        section = [p for p in skin_points if abs(p.z - band * BAND) < BAND and (side == 0 or p.x * side > 0)]
        if len(section) >= 3:
            axis = axes.get(side)
            centre = axis(band * BAND) if axis else bbox_mid(section)
            sections[(band, side)] = (section, centre)
    shifts = {}
    for key, ring in rings.items():
        if key not in sections or len(ring) < 3:
            continue
        mine = Vector((median([v.co.x for v in ring]), median([v.co.y for v in ring])))
        shifts[key] = sections[key][1] - mine
    for (band, side), ring in rings.items():
        near = [shifts[(b, side)] for b in (band - 1, band, band + 1) if (b, side) in shifts]
        if not near:
            continue
        move = sum(near, Vector((0, 0))) / len(near)
        if move.length > shift_limit:
            move = move.normalized() * shift_limit
        for v in ring:
            v.co.xy += move
    fit = {}
    for key, ring in rings.items():
        if key not in sections:
            continue
        section, centre = sections[key]
        need = 1.0
        for v in ring:
            out = v.co.xy - centre
            if out.length < 1e-4:
                continue
            reach = max((p.xy - centre).dot(out.normalized()) for p in section) + CLEARANCE
            if out.length > 0.6 * reach:
                need = max(need, reach / out.length)
        fit[key] = (centre, min(need, widest))
    largest = 1.0
    for (band, side), ring in rings.items():
        near = [fit[(b, side)] for b in (band - 1, band, band + 1) if (b, side) in fit]
        if not near:
            continue
        centre = fit.get((band, side), near[0])[0]
        scale = max(n[1] for n in near)
        largest = max(largest, scale)
        for v in ring:
            v.co.xy = centre + (v.co.xy - centre) * scale
        if fold and (band, side) in sections:
            section = sections[(band, side)][0]
            for v in ring:
                out = v.co.xy - centre
                if out.length < 1e-4:
                    continue
                reach = max((p.xy - centre).dot(out.normalized()) for p in section) + CLEARANCE
                # Cloth between the thighs has nowhere to go: inward it stays at the skin's surface plus a margin.
                cap = INNER * reach if out.x * side < 0 else WIDEST * reach
                if out.length > cap:
                    v.co.xy = centre + out.normalized() * cap
    return round(largest, 3)


def skin(piece, rig, sources):
    """Average the weights of the four nearest source vertices, keep the four heaviest bones."""
    found = []
    for source in sources:
        names = {g.index: g.name for g in source.vertex_groups}
        for point, v in zip(world_points(source), source.data.vertices):
            groups = {names[g.group]: g.weight for g in v.groups
                      if g.weight > 0.01 and names[g.group] in rig.pose.bones}
            if groups:
                found.append((point, groups))
    tree = KDTree(len(found))
    for i, (point, _) in enumerate(found):
        tree.insert(point, i)
    tree.balance()
    piece.vertex_groups.clear()
    for v in piece.data.vertices:
        total = {}
        for _, i, _ in tree.find_n(v.co, 4):
            for name, w in found[i][1].items():
                total[name] = total.get(name, 0) + w
        own = dict(sorted(total.items(), key=lambda item: -item[1])[:4])
        weight = sum(own.values())
        for name, w in own.items():
            group = piece.vertex_groups.get(name) or piece.vertex_groups.new(name=name)
            group.add([v.index], w / weight, "REPLACE")


def add_generated_pieces(rig, folder):
    """Add `garment-<kind>-<variant>` for every prepared piece in the folder; returns the new objects."""
    objects = bpy.data.objects
    made = []
    for kind, (own, prefix) in KINDS.items():
        original = objects[own]
        legs = [objects[n] for n in LEGS if n in objects]
        sources = [original, *legs]
        skin_points = [p for o in legs for p in world_points(o)]
        crotch = crotch_height(skin_points) if kind == "trousers" else 0.0
        torso_skin = [p for o in objects if o.type == "MESH" and body_region(o.name)
                      for p in world_points(o)]
        for path in sorted(folder.glob(f"{kind}-*.glb")):
            before = set(objects)
            bpy.ops.import_scene.gltf(filepath=str(path))
            new = [o for o in objects if o not in before]
            generated = next(o for o in new if o.type == "MESH")
            generated.data.transform(generated.matrix_world)
            piece = place(generated, original, body_only=kind == "torso")
            if os.environ.get("KH_FIT_PREVIOUS") == "1":
                # The earlier fit, kept to measure a change against: whole-piece scale, no centring, no torso fit.
                widest = fit_rings(piece, skin_points, crotch, 0.0) if kind == "trousers" else 1.0
            elif kind == "trousers":
                widest = fit_rings(piece, skin_points, crotch, SHIFT_LEGS, fold=True)
            else:
                widest = fit_rings(piece, torso_skin, 0.0, SHIFT_TORSO, widest=TORSO_WIDEST)
            skin(piece, rig, sources)
            for o in new:
                bpy.data.objects.remove(o, do_unlink=True)
            piece.name = piece.data.name = f"garment-{prefix}-{path.stem.split('-', 1)[1]}"
            piece["kh_widest"] = widest
            attach(piece, rig)
            print("PIECE", piece.name, "triangles", sum(len(p.vertices) - 2 for p in piece.data.polygons),
                  "widest", widest, "crotch", round(crotch, 3))
            made.append(piece)
    return made
