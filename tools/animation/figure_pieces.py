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
KINDS = {"trousers": "garment-trousers"}


def world_points(obj):
    return [obj.matrix_world @ v.co for v in obj.data.vertices]


def box(points):
    return (Vector([min(p[i] for p in points) for i in range(3)]),
            Vector([max(p[i] for p in points) for i in range(3)]))


def place(generated, original):
    """A copy of the prepared piece (1 m tall, centred, front to -Y) scaled onto the original garment's bounds."""
    lo, hi = box(world_points(original))
    piece = generated.copy()
    piece.data = generated.data.copy()
    bpy.context.scene.collection.objects.link(piece)
    glo, ghi = box([v.co for v in generated.data.vertices])
    size, gsize = hi - lo, ghi - glo
    fit = (Matrix.Translation(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))
           @ Matrix.Diagonal((size.x / gsize.x, size.y / gsize.y, size.z / gsize.z, 1)))
    piece.parent = None
    piece.data.transform(fit)
    piece.matrix_world = Matrix.Identity(4)
    return piece


def crotch_height(skin_points):
    """The height where the legs meet: the lowest point of the leg skin on the body's midline."""
    middle = [p.z for p in skin_points if abs(p.x) < 0.01]
    return min(middle) if middle else min(p.z for p in skin_points)


def clear_legs(piece, skin_points, crotch):
    """Widen the cloth ring by ring and leg by leg until it clears the skin; returns the largest widening."""
    rings = {}
    for v in piece.data.vertices:
        side = 0 if v.co.z >= crotch else (1 if v.co.x > 0 else -1)
        rings.setdefault((round(v.co.z / BAND), side), []).append(v)
    fit = {}
    for (band, side), ring in rings.items():
        section = [p for p in skin_points
                   if abs(p.z - band * BAND) < BAND and (side == 0 or p.x * side > 0)]
        if len(section) < 3:
            continue
        centre = sum((p.xy for p in section), Vector((0, 0))) / len(section)
        need = 1.0
        for v in ring:
            out = v.co.xy - centre
            if out.length < 1e-4:
                continue
            reach = max((p.xy - centre).dot(out.normalized()) for p in section) + CLEARANCE
            if out.length > 0.6 * reach:
                need = max(need, reach / out.length)
        fit[(band, side)] = (centre, min(need, WIDEST))
    widest = 1.0
    for (band, side), ring in rings.items():
        near = [fit[(b, side)] for b in (band - 1, band, band + 1) if (b, side) in fit]
        if not near:
            continue
        centre = fit.get((band, side), near[0])[0]
        scale = max(n[1] for n in near)
        widest = max(widest, scale)
        for v in ring:
            v.co.xy = centre + (v.co.xy - centre) * scale
    return round(widest, 3)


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
    for kind, own in KINDS.items():
        original = objects[own]
        legs = [objects[n] for n in LEGS if n in objects]
        sources = [original, *legs]
        skin_points = [p for o in legs for p in world_points(o)]
        crotch = crotch_height(skin_points)
        for path in sorted(folder.glob(f"{kind}-*.glb")):
            before = set(objects)
            bpy.ops.import_scene.gltf(filepath=str(path))
            new = [o for o in objects if o not in before]
            generated = next(o for o in new if o.type == "MESH")
            generated.data.transform(generated.matrix_world)
            piece = place(generated, original)
            widest = clear_legs(piece, skin_points, crotch)
            skin(piece, rig, sources)
            for o in new:
                bpy.data.objects.remove(o, do_unlink=True)
            piece.name = piece.data.name = f"garment-{path.stem}"
            attach(piece, rig)
            print("PIECE", piece.name, "triangles", sum(len(p.vertices) - 2 for p in piece.data.polygons),
                  "widest", widest, "crotch", round(crotch, 3))
            made.append(piece)
    return made
