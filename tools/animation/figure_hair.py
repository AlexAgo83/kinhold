"""Hairstyles the packs lack, grown from the close parted cut: a ponytail, a braid down the nape and a topknot.

Each adds low-poly tubes of hair to the parted cut, placed from that cut's own outline so they sit on either
head, with the texture of the hair they touch so the game's hair tones tint them alike.
"""

import bmesh
from math import cos, pi, sin
from mathutils import Vector
from mathutils.kdtree import KDTree

# Hairstyle name: the pack hairstyle it grows from.
DERIVED = {"tail": "Hair_SimpleParted", "braid": "Hair_SimpleParted", "topknot": "Hair_SimpleParted"}


def tube(bm, path, radii, sides, uv_of):
    """A closed tube of hair along path; each radius is a number or an (across, along-up) pair."""
    rings = []
    for i, (point, radius) in enumerate(zip(path, radii)):
        ahead = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        side = ahead.cross(Vector((0, 0, 1)) if abs(ahead.z) < 0.9 else Vector((0, 1, 0))).normalized()
        up = side.cross(ahead).normalized()
        across, high = radius if isinstance(radius, tuple) else (radius, radius)
        rings.append([bm.verts.new(point + side * across * cos(2 * pi * k / sides) + up * high * sin(2 * pi * k / sides))
                      for k in range(sides)])
    faces = [bm.faces.new((a[k], a[(k + 1) % sides], b[(k + 1) % sides], b[k]))
             for a, b in zip(rings, rings[1:]) for k in range(sides)]
    faces += [bm.faces.new(rings[0][::-1]), bm.faces.new(rings[-1])]
    for face in faces:
        uv_of(face)


def grow(obj, style, floor):
    """Add the style's tubes to obj, the parted cut in world space (its transforms applied). No strand hangs below
    floor: running hunches the back of the tunic up to the head bone, so hair below it would cross the cloth."""
    obj["grown_from"] = len(obj.data.polygons)
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    uv = bm.loops.layers.uv.active
    tree = KDTree(len(bm.verts))
    for v in bm.verts:
        tree.insert(v.co, v.index)
    tree.balance()
    uvs = {}
    for face in bm.faces:
        for loop in face.loops:
            uvs.setdefault(loop.vert.index, loop[uv].uv.copy())
    material = next(iter(bm.faces)).material_index

    def uv_of(face):
        face.material_index = material
        for loop in face.loops:
            loop[uv].uv = uvs[tree.find(loop.vert.co)[1]]

    points = [v.co.copy() for v in bm.verts]
    mid = (min(p.x for p in points) + max(p.x for p in points)) / 2
    low, high = min(p.z for p in points), max(p.z for p in points)
    strip = [p for p in points if abs(p.x - mid) < 0.02]

    def back_at(z):
        """The cut's outer surface behind the head at height z, kept above its lowest edge."""
        z = max(z, min(p.z for p in strip) + 0.01)
        return max((p for p in strip if abs(p.z - z) < 0.015), key=lambda p: p.y).copy()

    if style == "tail":
        tie = back_at(high - (high - low) * 0.4) + Vector((0, -0.01, 0))
        drop = tie.z - floor
        tube(bm, [tie + Vector((0, y, -drop * t)) for y, t in ((0, 0), (0.03, 0.05), (0.05, 0.3), (0.055, 0.6),
                                                               (0.05, 0.85), (0.045, 1))],
             [(0.02, 0.018), (0.03, 0.026), (0.034, 0.028), (0.028, 0.022), (0.016, 0.013), (0.005, 0.005)], 8, uv_of)
    elif style == "braid":
        # A braid laid down the back of the head, from the crown to the nape.
        top = high - (high - low) * 0.3
        count = max(3, int((top - floor) / 0.028))
        for i in range(count):
            z = top - (top - floor - 0.02) * i / (count - 1)
            lobe = back_at(z) + Vector((0.006 * (-1) ** i, 0.008, 0))
            r = 0.022 - i * 0.0008
            tube(bm, [lobe + Vector((0, 0, 0.02)), lobe, lobe + Vector((0, 0, -0.02))],
                 [(r * 0.5, r * 0.45), (r, r * 0.8), (r * 0.5, r * 0.45)], 6, uv_of)
    elif style == "topknot":
        crown = max((p for p in strip), key=lambda p: p.z + p.y * 0.6).copy() + Vector((0, -0.006, -0.012))
        tube(bm, [crown + Vector((0, 0.004 * k, 0.014 * k)) for k in range(6)],
             [0.016, 0.026, 0.034, 0.033, 0.024, 0.006], 8, uv_of)
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()
