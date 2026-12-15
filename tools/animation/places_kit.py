"""The modular kit of the places of the history (docs/design/world-history.md): the hut, the palisade post and the hearth.

Run in Blender: blender -b --python-exit-code 1 -P places_kit.py -- out-directory
One hut at scale 1: a 4.0 m by 3.4 m floor, walls 2.2 m, a gable roof to about 3.3 m, a door gap on the +Y side
(which the game's layout turns with each hut), origin at the middle of the floor, two materials (daub and thatch).
Every line that starts with CHECK is a measure the build launcher prints.
"""

import sys

import math

import bpy
import bmesh
from mathutils import Matrix, Vector

WIDTH, DEPTH, WALL, THICK = 4.0, 3.4, 2.2, 0.3
DOOR = 0.9
DAUB = (0.62, 0.55, 0.45, 1.0)
THATCH = (0.72, 0.62, 0.34, 1.0)


def material(name, colour):
    made = bpy.data.materials.new(name)
    made.use_nodes = True
    bsdf = made.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = colour
    bsdf.inputs["Roughness"].default_value = 1.0
    bsdf.inputs["Metallic"].default_value = 0.0
    return made


def box(bm, centre, size, slot, tilt=0.0):
    """A box of `size` (x, y, z) at `centre`, tilted about the x axis by `tilt` radians."""
    result = bmesh.ops.create_cube(bm, size=1.0)
    verts = result["verts"]
    bmesh.ops.scale(bm, vec=Vector(size), verts=verts)
    if tilt:
        bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=__import__("mathutils").Matrix.Rotation(tilt, 3, "X"), verts=verts)
    bmesh.ops.translate(bm, vec=Vector(centre), verts=verts)
    faces = {face for vert in verts for face in vert.link_faces}
    for face in faces:
        face.material_index = slot


def hut(bm):
    # Walls: back, left, right, and the front in two pieces round the door gap, with a lintel over it.
    box(bm, (0, -DEPTH / 2, WALL / 2), (WIDTH, THICK, WALL), 0)
    box(bm, (-WIDTH / 2, 0, WALL / 2), (THICK, DEPTH, WALL), 0)
    box(bm, (WIDTH / 2, 0, WALL / 2), (THICK, DEPTH, WALL), 0)
    side = (WIDTH - DOOR) / 2
    box(bm, (-(DOOR / 2 + side / 2), DEPTH / 2, WALL / 2), (side, THICK, WALL), 0)
    box(bm, (DOOR / 2 + side / 2, DEPTH / 2, WALL / 2), (side, THICK, WALL), 0)
    box(bm, (0, DEPTH / 2, WALL - 0.2), (DOOR, THICK, 0.4), 0)
    # Roof: each slope is five overlapping courses of thatch, tilted from the wall top to a ridge above the middle.
    rise = 1.1
    run = DEPTH / 2 + 0.3
    pitch = math.atan2(rise, run)
    length = math.hypot(rise, run)
    courses = 5
    for sign in (-1, 1):
        for course in range(courses):
            along = (course + 0.5) / courses
            y = sign * (run * (1 - along))
            z = WALL + 0.05 + rise * along + 0.02 * course
            box(bm, (0, y, z), (WIDTH + 0.6, length / courses + 0.18, 0.14), 1, tilt=-sign * pitch)
    box(bm, (0, 0, WALL + rise + 0.1), (WIDTH + 0.7, 0.3, 0.16), 1)


def post(bm):
    """A palisade post of unit width, depth and height: a shaft with a pointed top, a little wider at the foot."""
    box(bm, (0, 0, 0.42), (1.0, 1.0, 0.84), 0)
    top = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=True, segments=4, radius1=0.7, radius2=0.0, depth=0.16)
    verts = top["verts"]
    bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 4, 3, "Z"), verts=verts)
    bmesh.ops.translate(bm, vec=Vector((0, 0, 0.92)), verts=verts)
    for face in {face for vert in verts for face in vert.link_faces}:
        face.material_index = 0


def hearth(bm):
    """A ring of stones of unit width and depth and unit height: ten blocks round a bare middle."""
    count = 10
    for i in range(count):
        angle = i / count * math.tau
        box(bm, (math.cos(angle) * 0.42, math.sin(angle) * 0.42, 0.5), (0.26, 0.2, 1.0), 0, tilt=0.0)
        piece = bm.verts[-8:]
        bmesh.ops.rotate(bm, cent=(math.cos(angle) * 0.42, math.sin(angle) * 0.42, 0.5), matrix=Matrix.Rotation(angle, 3, "Z"), verts=piece)


PARTS = {
    "hut": (hut, [("daub", DAUB), ("thatch", THATCH)], 400),
    "post": (post, [("timber", (0.45, 0.34, 0.22, 1.0))], 60),
    "hearth": (hearth, [("hearth", (0.3, 0.28, 0.27, 1.0))], 160),
}


def build(name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    make, materials, _limit = PARTS[name]
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    make(bm)
    bm.to_mesh(mesh)
    bm.free()
    for material_name, colour in materials:
        mesh.materials.append(material(material_name, colour))
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    return obj


def measure(name, obj):
    mesh = obj.data
    mesh.calc_loop_triangles()
    low = [min(v.co[i] for v in mesh.vertices) for i in range(3)]
    high = [max(v.co[i] for v in mesh.vertices) for i in range(3)]
    print("CHECK %s triangles %d" % (name, len(mesh.loop_triangles)))
    print("CHECK %s size x %.2f y %.2f z %.2f" % ((name,) + tuple(high[i] - low[i] for i in range(3))))
    print("CHECK %s floor z %.2f (0 expected)" % (name, low[2]))
    print("CHECK %s materials %d" % (name, len(mesh.materials)))
    return len(mesh.loop_triangles), low[2]


def main():
    out = sys.argv[sys.argv.index("--") + 1]
    for name, (_make, _materials, limit) in PARTS.items():
        obj = build(name)
        triangles, floor = measure(name, obj)
        assert triangles < limit, "%s has too many triangles" % name
        assert abs(floor) < 0.01, "%s does not stand on its floor" % name
        path = "%s/%s.glb" % (out, name)
        bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", export_yup=True, export_apply=True, use_selection=True)
        print("CHECK %s exported" % name)


main()
