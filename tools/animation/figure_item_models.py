"""The carried items' meshes, low poly with flat colours like the figures' garments; none is sourced.

figure_items.py places them on the figure. Blades and sheaths are modelled with the flat across local Y
and the tip toward -Z, the grip centre at the blade's origin and the throat at the sheath's.
"""

import json
import os

import bmesh
import bpy
from math import atan, radians
from mathutils import Euler, Matrix, Vector


COLOURS = {
    "steel": ((0.62, 0.62, 0.6), 0.8, 0.35),
    "iron": ((0.3, 0.29, 0.27), 0.7, 0.5),
    "mail": ((0.46, 0.48, 0.5), 0.85, 0.55),
    "horsehair": ((0.45, 0.18, 0.12), 0, 0.95),
    "slit": ((0.02, 0.02, 0.02), 0, 1),
    "leather": ((0.3, 0.18, 0.1), 0, 0.8),
    "grip": ((0.22, 0.13, 0.08), 0, 0.9),
    "wood": ((0.45, 0.3, 0.17), 0, 0.85),
    "canvas": ((0.5, 0.43, 0.3), 0, 0.95),
    "wool": ((0.38, 0.3, 0.24), 0, 0.95),
    "cloth": ((0.66, 0.58, 0.43), 0, 0.95),
    "twine": ((0.42, 0.32, 0.18), 0, 0.95),
    "linen": ((0.86, 0.83, 0.75), 0, 0.95),
    "venison": ((0.5, 0.12, 0.1), 0, 0.6),
    "fat": ((0.85, 0.78, 0.66), 0, 0.7),
    "hide": ((0.52, 0.34, 0.2), 0, 0.9),
    "flesh": ((0.62, 0.38, 0.32), 0, 0.8),
    "bone": ((0.88, 0.84, 0.74), 0, 0.6),
}


def material(name):
    found = bpy.data.materials.get(f"item-{name}")
    if found:
        return found
    colour, metal, rough = COLOURS[name]
    made = bpy.data.materials.new(f"item-{name}")
    made.use_nodes = True
    shader = made.node_tree.nodes["Principled BSDF"]
    shader.inputs["Base Color"].default_value = (*colour, 1)
    shader.inputs["Metallic"].default_value = metal
    shader.inputs["Roughness"].default_value = rough
    return made


class Mesh:
    """Builds one object from parts, each with its own flat material."""

    def __init__(self):
        self.bm = bmesh.new()
        self.materials = []

    def _paint(self, verts, colour):
        if colour not in self.materials:
            self.materials.append(colour)
        index = self.materials.index(colour)
        for face in {f for v in verts for f in v.link_faces}:
            face.material_index = index

    def box(self, colour, size, centre=(0, 0, 0), turn=0.0):
        """A box; `turn` is its angle about the vertical axis, in radians."""
        made = bmesh.ops.create_cube(self.bm, size=1, matrix=Matrix.LocRotScale(Vector(centre), Euler((0, 0, turn)), Vector(size)))
        self._paint(made["verts"], colour)

    def tube(self, colour, r1, r2, depth, centre=(0, 0, 0), segments=8, turn=None, caps=True):
        place = Matrix.Translation(centre) @ (turn or Matrix())
        made = bmesh.ops.create_cone(self.bm, cap_ends=caps, segments=segments, radius1=r1, radius2=r2,
                                     depth=depth, matrix=place)
        self._paint(made["verts"], colour)
        return made["verts"]

    def ball(self, colour, radius, centre=(0, 0, 0), scale=(1, 1, 1), top_only=False):
        made = bmesh.ops.create_uvsphere(self.bm, u_segments=10, v_segments=6, radius=radius,
                                         matrix=Matrix.LocRotScale(Vector(centre), None, Vector(scale)))
        verts = made["verts"]
        if top_only:
            low = [v for v in verts if v.co.z < centre[2] - 1e-6]
            bmesh.ops.delete(self.bm, geom=low, context="VERTS")
            verts = [v for v in verts if v.is_valid]
        self._paint(verts, colour)

    def prism(self, colour, sections):
        """A loft through cross-sections (z, half width along y, half thickness along x): a diamond for a
        positive thickness, a box for a negative one, a point where the width is zero."""
        rings = []
        for z, w, t in sections:
            if w <= 0:
                corners = [(0, 0, z)]
            elif t >= 0:
                corners = [(0, -w, z), (t, 0, z), (0, w, z), (-t, 0, z)]
            else:
                corners = [(-t, -w, z), (-t, w, z), (t, w, z), (t, -w, z)]
            rings.append([self.bm.verts.new(c) for c in corners])
        faces = [self.bm.faces.new(rings[0][::-1])]
        for a, b in zip(rings, rings[1:]):
            if len(b) == 1:
                faces += [self.bm.faces.new((a[i], a[(i + 1) % 4], b[0])) for i in range(4)]
            else:
                faces += [self.bm.faces.new((a[i], a[(i + 1) % 4], b[(i + 1) % 4], b[i])) for i in range(4)]
        if len(rings[-1]) > 1:
            faces.append(self.bm.faces.new(rings[-1]))
        bmesh.ops.recalc_face_normals(self.bm, faces=faces)
        self._paint([v for r in rings for v in r], colour)

    def object(self, name):
        mesh = bpy.data.meshes.new(name)
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces[:])
        self.bm.to_mesh(mesh)
        self.bm.free()
        for colour in self.materials:
            mesh.materials.append(material(colour))
        for polygon in mesh.polygons:
            polygon.use_smooth = False
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        return obj


def blade_mesh(name, blade, guard, grip, hilt_only=False):
    """The blade, or only its hilt (guard, grip, pommel), tip down, grip centre at the origin."""
    length, width, thick = blade
    m = Mesh()
    if not hilt_only:
        # A leaf blade (arming sword, docs/design/equipment-craft.md): it narrows gently, then quickly to the point, and thins
        # toward it. The fuller is a dark band down the middle of both faces, a little proud of the steel.
        m.prism("steel", [(0, width / 2, thick / 2), (-length * 0.45, width * 0.46, thick / 2), (-length * 0.8, width * 0.33, thick * 0.4),
                          (-length * 0.95, width * 0.13, thick * 0.25), (-length, 0, 0)])
        m.box("slit", (thick * 1.04, width * 0.14, length * 0.55), (0, 0, -length * 0.36))
    m.box("iron", (guard[1], guard[0], guard[1]), (0, 0, guard[1] / 2))
    m.tube("grip", grip[1], grip[1] * 0.9, grip[0], (0, 0, guard[1] + grip[0] / 2), segments=6)
    # A wheel pommel: a disc whose faces look along the blade's thickness.
    m.tube("iron", grip[1] * 1.7, grip[1] * 1.7, grip[1] * 1.1, (0, 0, guard[1] + grip[0] + grip[1] * 0.7), segments=10,
           turn=Matrix.Rotation(radians(90), 4, "Y"))
    obj = m.object(name)
    hold = guard[1] + grip[0] / 2
    for v in obj.data.vertices:
        v.co.z -= hold
    return obj, hold


def sheath_mesh(name, sheath):
    """The sheath, throat at the origin, hanging down."""
    s_length, s_width, s_thick = sheath
    m = Mesh()
    # A ring every 5 cm: the cloak drapes over the sheath by its vertices, so a long bare face would let it through.
    rings = max(2, round(s_length / 0.05))
    m.prism("leather", [(-s_length * i / rings, s_width * (0.5 - 0.14 * i / rings), -s_thick * (0.5 - 0.1 * i / rings))
                        for i in range(rings + 1)])
    m.box("iron", (s_thick * 1.15, s_width * 1.08, 0.02), (0, 0, -0.012))
    m.box("iron", (s_thick * 0.9, s_width * 0.42, 0.03), (0, 0, -s_length - 0.012))
    return m.object(name)


def _weapons():
    """The sword's and the knife's sizes, from item_specs.json: blade, guard, grip, sheath, in metres."""
    with open(os.path.join(os.path.dirname(__file__), "item_specs.json")) as handle:
        specs = json.load(handle)["weapons"]
    return {name: tuple(tuple(w[key]) for key in ("blade", "guard", "grip", "sheath")) for name, w in specs.items()}


WEAPONS = _weapons()


def sheathed(kind, place, where):
    """The sword or knife in its sheath at a place: the sheath and its hilt, placed in the world."""
    blade, guard, grip, sheath = WEAPONS[kind]
    body = sheath_mesh(f"gear-{kind}@{place}", sheath)
    hilt, hold = blade_mesh(f"gear-{kind}-hilt@{place}", blade, guard, grip, hilt_only=True)
    body.matrix_world = where
    hilt.matrix_world = where @ Matrix.Translation((0, 0, hold))
    return body, hilt


def whole(kind):
    """A rigid sheathed weapon at the origin, for the ground and the icon."""
    blade, guard, grip, sheath = WEAPONS[kind]
    body = sheath_mesh(f"item-{kind}", sheath)
    inside, hold = blade_mesh(f"item-{kind}-blade", blade, guard, grip)
    inside.parent = body
    inside.location = (0, 0, hold)
    return body


def helmet(head_size):
    """A brimmed iron kettle hat; its origin is the centre of the rim, sized to the head."""
    m = Mesh()
    rx, ry = head_size.x / 2 + 0.026, head_size.y / 2 + 0.026
    m.ball("iron", 1, (0, 0, 0), scale=(rx, ry, head_size.z * 0.46), top_only=True)
    # Give the brim an underside and a closed edge while keeping the head opening.
    brim = m.tube("iron", rx + 0.06, rx - 0.003, 0.014, (0, 0, -0.005), segments=10,
                  turn=Matrix.Diagonal((1, ry / rx, 1, 1)), caps=False)
    faces = {f for v in brim for f in v.link_faces}
    bmesh.ops.recalc_face_normals(m.bm, faces=list(faces))
    bmesh.ops.solidify(m.bm, geom=[*brim, *{e for v in brim for e in v.link_edges}, *faces], thickness=0.003)
    m.tube("leather", rx + 0.004, rx * 0.98, 0.02, (0, 0, 0.012), segments=10,
           turn=Matrix.Diagonal((1, ry / rx, 1, 1)), caps=False)
    return m.object("garment-helmet")


def belt(kind, rx, ry):
    """A belt ring round the waist, its origin the middle of the waist and its front toward -Y; `rx` and `ry`
    are the half widths of the clothes it goes over. A rope with a knot and two hanging ends, a leather
    belt with an iron buckle, or the same with a leather pouch at the right hip."""
    m = Mesh()
    height = 0.018 if kind == "rope" else 0.03
    band = m.tube("twine" if kind == "rope" else "leather", rx, rx, height, segments=24,
                  turn=Matrix.Diagonal((1, ry / rx, 1, 1)), caps=False)
    faces = {f for v in band for f in v.link_faces}
    bmesh.ops.recalc_face_normals(m.bm, faces=list(faces))
    bmesh.ops.solidify(m.bm, geom=[*band, *{e for v in band for e in v.link_edges}, *faces], thickness=0.003)
    front = -ry - 0.006
    if kind == "rope":
        m.tube("twine", 0.013, 0.013, 0.034, (0.03, front, 0), segments=6)
        m.tube("twine", 0.006, 0.006, 0.13, (0.026, front - 0.004, -0.08), segments=5)
        m.tube("twine", 0.006, 0.006, 0.1, (0.04, front - 0.004, -0.065), segments=5)
    else:
        # A frame buckle (four bars and a tongue across it), a strap tail ending in a metal tip, and a keeper holding the tail
        # (docs/design/equipment-craft.md, "Leather belt").
        for x in (-0.017, 0.017):
            m.box("iron", (0.005, 0.006, 0.034), (x, front, 0))
        for z in (-0.0145, 0.0145):
            m.box("iron", (0.034, 0.006, 0.005), (0, front, z))
        m.box("iron", (0.004, 0.005, 0.028), (0.002, front - 0.002, 0))
        def along(colour, x, length, thick, tall):
            """A box lying on the belt's curve at `x` (across), turned to the tangent, so it never stands off the band."""
            root = max(1e-3, (1 - (x / rx) ** 2) ** 0.5)
            m.box(colour, (length, thick, tall), (x, -ry * root - 0.006 + 0.001, 0), turn=atan(ry * x / (rx * rx * root)))

        for x in (0.05, 0.083, 0.116):
            along("leather", x, 0.036, 0.006, 0.022)
        along("iron", 0.145, 0.014, 0.007, 0.022)
        along("leather", 0.034, 0.012, 0.011, 0.034)
    if kind == "pouch":
        m.box("leather", (0.055, 0.1, 0.11), (-rx - 0.03, 0, -0.075))
        m.box("leather", (0.06, 0.104, 0.034), (-rx - 0.03, 0, -0.03))
        m.box("iron", (0.012, 0.02, 0.016), (-rx - 0.062, 0, -0.04))
    return m.object(f"garment-belt-{kind}")


def pack(name):
    """A canvas backpack with a flap and a rolled blanket; its origin is the middle of the side worn
    against the back, and it stands up along +Z with its back toward -Y."""
    m = Mesh()
    # The back panel clears the spine and rests closer at its sides.
    outline = [(-0.15, 0.018), (-0.09, 0.006), (0, 0.033), (0.09, 0.006), (0.15, 0.018),
               (0.15, 0.15), (-0.15, 0.15)]
    base, top = [[m.bm.verts.new((x, y, z)) for x, y in outline] for z in (-0.18, 0.18)]
    m.bm.faces.new(base[::-1])
    m.bm.faces.new(top)
    for i in range(len(base)):
        m.bm.faces.new((base[i - 1], base[i], top[i], top[i - 1]))
    m._paint(base + top, "canvas")
    m.box("leather", (0.31, 0.08, 0.12), (0, 0.12, 0.13))
    m.box("leather", (0.04, 0.045, 0.2), (-0.08, 0.135, -0.02))
    m.box("leather", (0.04, 0.045, 0.2), (0.08, 0.135, -0.02))
    m.tube("wool", 0.055, 0.055, 0.36, (0, 0.097, 0.235), segments=8, turn=Matrix.Rotation(radians(90), 4, "Y"))
    for vertex in m.bm.verts:
        vertex.co.x *= 0.88
    return m.object(name)
