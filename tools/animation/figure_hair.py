"""Hairstyles the packs lack, grown from the close pack cuts: from the side part a ponytail, a braid down the back
of the head, a topknot and a fringe; from the buzz cut a crest, a long top over shaved sides and two flat braids.

Each adds low-poly tubes of hair to its cut, placed from that cut's own outline so they sit on either head, with
the texture of the hair they touch so the game's hair tones tint them alike.
"""

import bmesh
from math import atan2, cos, degrees, pi, sin
from mathutils import Vector
from mathutils.kdtree import KDTree

# Hairstyle name: the pack hairstyle (by its style name) it grows from.
DERIVED = {"tail": "parted", "braid": "parted", "topknot": "parted", "fringe": "parted",
           "crest": "buzz", "undercut": "buzz", "plaits": "buzz"}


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

    centre = Vector(((min(p.x for p in points) + max(p.x for p in points)) / 2,
                     (min(p.y for p in points) + max(p.y for p in points)) / 2, low + (high - low) * 0.35))

    def surface(across, angle, lift=0.0):
        """The cut's outer surface at `across` metres from the midline, `angle` degrees around the head from the
        front (0) over the top (90) to the back (180), pushed out by lift; never below floor."""
        band = [p for p in points if abs(p.x - mid - across) < 0.012] or points
        near = min(band, key=lambda p: abs(degrees(atan2(p.z - centre.z, centre.y - p.y)) - angle)
                   - (p - centre).length * 50)
        point = near + (near - centre).normalized() * lift
        point.z = max(point.z, floor)
        return point

    def ridge(across, angles, lift, radii, sides=6):
        tube(bm, [surface(across, a, lift) for a in angles], radii, sides, uv_of)

    if style == "crest":
        # A fin of hair from the brow to the crown's back, tallest over the top.
        for a in range(20, 161, 7):
            height = 0.018 + 0.03 * sin(pi * (a - 20) / 140)
            base = surface(0, a)
            out = (base - centre).normalized()
            tube(bm, [base - out * 0.005, base + out * height * 0.7, base + out * height],
                 [(0.009, 0.026), (0.007, 0.022), (0.003, 0.012)], 6, uv_of)
    elif style == "undercut":
        # A thick top combed back over the buzzed sides.
        for across in (-0.035, -0.012, 0.012, 0.035):
            ridge(across, range(15, 150, 15), 0.012, [0.016] * 9, 6)
        tube(bm, [surface(0, 12, 0.016), surface(0, 22, 0.03)], [(0.05, 0.02), (0.045, 0.012)], 6, uv_of)
    elif style == "plaits":
        # Two braids laid flat on the skull from the hairline to the back of the head.
        for across in (-0.03, 0.03):
            for i, a in enumerate(range(16, 173, 8)):
                lobe = surface(across + 0.004 * (-1) ** i, a, 0.003)
                along = (surface(across, a + 6) - surface(across, a - 6)).normalized()
                tube(bm, [lobe - along * 0.014, lobe, lobe + along * 0.014],
                     [(0.008, 0.005), (0.013, 0.008), (0.008, 0.005)], 6, uv_of)
    elif style == "fringe":
        # Short locks falling over the brow from the front of the side part.
        for across in (-0.05, -0.025, 0, 0.025, 0.05):
            top = surface(across, 35, 0.004)
            brow = surface(across, 12, 0.012)
            tube(bm, [top, brow, brow + Vector((0, -0.006, -0.028))], [0.014, 0.013, 0.004], 6, uv_of)
    elif style == "tail":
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
