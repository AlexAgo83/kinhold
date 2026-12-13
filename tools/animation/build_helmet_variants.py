"""The helmets of the board docs/design/boards/helmets.html that are modelled here, not generated: a padded leather
cap, a mail coif and an iron skullcap, each one mesh, brim plane at height 0, centred and 1 m across it, the front
toward -Y, exactly as tools/animation/prepare_generated_helmet.py writes the kettle helmet, so
src/render/figure-helmets.ts seats them on the head bone the same way. Every line starting with CHECK is a measure.

Run through Blender 4.2 or later:
blender -b --python-exit-code 1 -P tools/animation/build_helmet_variants.py -- OUT_DIR
It writes helmet-<variant>.glb and <variant>.webp (the 2 by 2 backpack icon) into OUT_DIR.
"""

import os
import sys
from math import cos, radians, sin, sqrt

import bmesh
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figure_item_models import Mesh  # noqa: E402

RX, RY = 0.5, 0.56
TURN = Matrix.Diagonal((1, RY / RX, 1, 1))


def ring(m, colour, r1, r2, depth, z, caps=False):
    return m.tube(colour, r1, r2, depth, (0, 0, z), segments=10, turn=TURN, caps=caps)


def leather():
    m = Mesh()
    m.ball("leather", 1, (0, 0, 0), scale=(RX + 0.012, RY + 0.012, 0.46), top_only=True)
    ring(m, "hide", RX + 0.02, RX + 0.02, 0.07, 0.015)
    # Ear flaps hang to the jaw, and a chin band joins them under it.
    for side in (-1, 1):
        m.box("leather", (0.05, 0.3, 0.36), (side * (RX + 0.01), 0.04, -0.2))
    # The quilting seam along the crown, sunk into the dome so its ends do not stand off it.
    m.box("twine", (0.035, 0.5, 0.03), (0, 0, 0.43))
    return m.object("helmet-leather")


def coif():
    m = Mesh()
    m.ball("mail", 1, (0, 0, 0), scale=(RX + 0.025, RY + 0.025, 0.4), top_only=True)
    cowl = m.tube("mail", RX + 0.07, RX + 0.035, 0.5, (0, 0, -0.27), segments=12, turn=TURN, caps=False)
    # Cut the cowl into small panels first, so the face opening is an oval and not whole columns of the cloth.
    edges = {e for v in cowl for e in v.link_edges}
    bmesh.ops.subdivide_edges(m.bm, edges=list(edges), cuts=3, use_grid_fill=True)
    cowl = [v for v in m.bm.verts if v.co.z < -0.05]
    # The face opening, an oval from the brow to under the chin.
    cut = []
    for face in {f for v in cowl for f in v.link_faces}:
        c = face.calc_center_median()
        if c.y < 0 and (c.x / 0.3) ** 2 + ((c.z + 0.2) / 0.26) ** 2 < 1:
            cut.append(face)
    bmesh.ops.delete(m.bm, geom=cut, context="FACES")
    ring(m, "mail", RX + 0.045, RX + 0.045, 0.05, -0.02)
    return m.object("helmet-coif")


def skullcap():
    m = Mesh()
    m.ball("iron", 1, (0, 0, 0), scale=(RX + 0.01, RY + 0.01, 0.5), top_only=True)
    ring(m, "steel", RX + 0.03, RX + 0.03, 0.08, 0.02)
    m.ball("steel", 0.05, (0, 0, 0.5))
    for k in range(10):
        a = radians(k * 36 + 18)
        m.ball("steel", 0.028, ((RX + 0.045) * cos(a), (RY + 0.045) * sin(a), 0.02), scale=(1, 1, 1))
    return m.object("helmet-skullcap")


def crest():
    """A nasal helm: an iron dome, a bar down the nose and a hank of dyed horsehair along the ridge."""
    m = Mesh()
    m.ball("iron", 1, (0, 0, 0), scale=(RX + 0.01, RY + 0.01, 0.5), top_only=True)
    ring(m, "steel", RX + 0.03, RX + 0.03, 0.08, 0.02)
    m.box("steel", (0.07, 0.035, 0.38), (0, -(RY + 0.035), -0.15))
    heights = [0.08, 0.16, 0.22, 0.24, 0.22, 0.16, 0.08]
    for k, h in enumerate(heights):
        y = -0.42 + k * 0.14
        top = 0.5 * sqrt(max(0, 1 - (y / (RY + 0.01)) ** 2))
        m.box("horsehair", (0.06, 0.15, h), (0, y, top + h / 2 - 0.03))
    return m.object("helmet-crest")


def great():
    """A closed great helm: a flat-topped pot of plate over the whole head with an eye slit and breath holes."""
    m = Mesh()
    r, ry = RX + 0.07, RY + 0.07
    m.tube("iron", r, r, 0.95, (0, 0, -0.4), segments=12, turn=TURN, caps=False)
    m.ball("iron", 1, (0, 0, 0.075), scale=(r, ry, 0.2), top_only=True)
    ring(m, "steel", r + 0.015, r + 0.015, 0.06, 0.05)
    ring(m, "steel", r + 0.015, r + 0.015, 0.06, -0.78)
    m.box("slit", (0.7, 0.04, 0.07), (0, -(ry + 0.015), -0.2))
    m.box("steel", (0.07, 0.03, 0.85), (0, -(ry + 0.03), -0.36))
    for k in range(3):
        for side in (-1, 1):
            m.box("slit", (0.045, 0.03, 0.045), (side * 0.2, -(ry + 0.01), -0.42 - k * 0.1))
    return m.object("helmet-great")


def skull():
    """A beast skull crown: the dome of an elk skull in bone with dark sockets and two curved horns."""
    m = Mesh()
    m.ball("bone", 1, (0, 0, 0), scale=(RX + 0.02, RY + 0.02, 0.42), top_only=True)
    ring(m, "leather", RX + 0.03, RX + 0.03, 0.06, 0.01)
    for side in (-1, 1):
        m.ball("slit", 0.06, (side * 0.16, -(RY - 0.07), 0.2), scale=(1, 0.5, 1.1))
        x, z = side * 0.4, 0.2
        for angle, length, r1, r2 in ((50, 0.26, 0.11, 0.09), (20, 0.26, 0.09, 0.07), (-15, 0.24, 0.07, 0.05), (-45, 0.2, 0.05, 0.025)):
            a = radians(angle)
            dx, dz = side * sin(a), cos(a)
            m.tube("bone", r1, r2, length, (x + dx * length / 2, 0, z + dz * length / 2), segments=6,
                   turn=Matrix.Rotation(side * a, 4, "Y"), caps=True)
            x, z = x + dx * length, z + dz * length
    return m.object("helmet-skull")


def fit(obj):
    """Brim plane at 0 (already), centred on the brim, 1 m across."""
    points = [v.co for v in obj.data.vertices]
    cx = (min(p.x for p in points) + max(p.x for p in points)) / 2
    cy = (min(p.y for p in points) + max(p.y for p in points)) / 2
    widest = max(p.x for p in points) - min(p.x for p in points)
    # The width across the brim band, not the cowl: measure the dome's own width at the plane.
    band = [p for p in points if abs(p.z) < 0.06]
    across = max(p.x for p in band) - min(p.x for p in band)
    obj.data.transform(Matrix.Scale(1 / across, 4) @ Matrix.Translation((-cx, -cy, 0)))
    print("CHECK", obj.name, "brim across", round(across, 3), "widest", round(widest, 3), "of", len(obj.data.polygons), "faces")


def icon(obj, path):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE_NEXT"
    scene.render.resolution_x = scene.render.resolution_y = 320
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "WEBP"
    scene.render.image_settings.color_mode = "RGBA"
    scene.view_settings.view_transform = "Standard"
    world = bpy.data.worlds.new("icon")
    world.color = (0.55, 0.52, 0.48)
    scene.world = world
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 3.5
    sun.rotation_euler = (radians(50), radians(10), radians(35))
    scene.collection.objects.link(sun)
    camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
    camera.data.type = "ORTHO"
    scene.collection.objects.link(camera)
    scene.camera = camera
    view = Vector((0.45, -1, 0.35)).normalized()
    camera.rotation_euler = (-view).to_track_quat("-Z", "Y").to_euler()
    camera.location = view * 4
    bpy.context.view_layer.update()
    seen = [camera.matrix_world.inverted() @ (obj.matrix_world @ v.co) for v in obj.data.vertices]
    lo = Vector(min(p[i] for p in seen) for i in range(2))
    hi = Vector(max(p[i] for p in seen) for i in range(2))
    camera.location = camera.matrix_world @ Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, 0))
    camera.data.ortho_scale = 1.08 * max(hi - lo)
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    for thing in (sun, camera):
        bpy.data.objects.remove(thing, do_unlink=True)


out = sys.argv[sys.argv.index("--") + 1]
os.makedirs(out, exist_ok=True)
for variant, build in (("leather", leather), ("coif", coif), ("skullcap", skullcap), ("crest", crest), ("great", great), ("skull", skull)):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    obj = build()
    fit(obj)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.export_scene.gltf(filepath=os.path.join(out, f"helmet-{variant}.glb"), export_format="GLB", use_selection=True)
    icon(obj, os.path.join(out, f"{variant}.webp"))
print("CHECK done", out)
