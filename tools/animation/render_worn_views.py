"""Renders worn pieces on a figure from several angles, to look at them before anything else.

Run through Blender 4.2 or later:
blender -b --python-exit-code 1 -P tools/animation/render_worn_views.py -- FIGURE.glb OUT_DIR HELMET.glb [HELMET.glb ...]

For each helmet GLB (the helmet frame of src/render/figure-helmets.ts: the figure helmet's brim width is 1 unit, the
brim plane is height 0, the front is toward -Y) it puts the helmet where the figure's own `garment-helmet` sits, hides
that one, and writes one PNG per view into OUT_DIR as <helmet>-<view>.png: front, three-quarter, left, back, right and
top, orthographic on the head. tools/worn-views.sh runs it on both bodies and assembles the sheets.
"""

import os
import sys
from math import atan2, degrees, radians

import bpy
from mathutils import Vector

# The figures face +Y in Blender once imported (their glTF front), so the camera for "front" sits at +Y: a turn of 180.
VIEWS = (("front", 180), ("three-quarter", 140), ("left", 90), ("back", 0), ("right", -90), ("top", None))
SIZE = 360


def corners(objects):
    graph = bpy.context.evaluated_depsgraph_get()
    found = []
    for obj in objects:
        evaluated = obj.evaluated_get(graph)
        mesh = evaluated.to_mesh()
        found += [evaluated.matrix_world @ v.co for v in mesh.vertices]
        evaluated.to_mesh_clear()
    return found


def setup_scene():
    scene = bpy.context.scene
    # Cycles on the card: a few samples at this size are quicker than EEVEE through a display, and the device is printed.
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 12
    scene.cycles.use_denoising = False
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for kind in ("OPTIX", "CUDA"):
        try:
            prefs.compute_device_type = kind
            prefs.get_devices()
            gpus = [d for d in prefs.devices if d.type == kind]
        except Exception:
            gpus = []
        if gpus:
            for d in prefs.devices:
                d.use = d.type == kind
            scene.cycles.device = "GPU"
            print("CHECK render device", kind, [d.name for d in gpus])
            break
    else:
        print("CHECK render device CPU (no GPU found)")
    scene.render.resolution_x = scene.render.resolution_y = SIZE
    scene.render.film_transparent = False
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "Standard"
    world = bpy.data.worlds.new("views")
    world.color = (0.62, 0.6, 0.57)
    scene.world = world
    for energy, rotation in ((3.0, (50, 0, 35)), (1.2, (60, 0, -140))):
        sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
        sun.data.energy = energy
        sun.rotation_euler = tuple(radians(a) for a in rotation)
        scene.collection.objects.link(sun)
    camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
    camera.data.type = "ORTHO"
    scene.collection.objects.link(camera)
    scene.camera = camera
    return scene, camera


def render(scene, camera, centre, scale, name, turn):
    started = __import__("time").time()
    if turn is None:
        direction = Vector((0, 0.001, 1)).normalized()
    else:
        yaw = radians(turn)
        direction = Vector((-__import__("math").sin(yaw) * 0.97, -__import__("math").cos(yaw) * 0.97, 0.22)).normalized()
    camera.location = centre + direction * 6
    camera.rotation_euler = (-direction).to_track_quat("-Z", "Y").to_euler()
    camera.data.ortho_scale = scale
    scene.render.filepath = name
    bpy.ops.render.render(write_still=True)
    print("CHECK view", os.path.basename(name), round(__import__("time").time() - started, 2), "s")


def sheet(out, label):
    """The six views of one piece in one image: front, three-quarter, left over back, right, top."""
    import numpy as np

    tiles = []
    for view, _ in VIEWS:
        image = bpy.data.images.load(os.path.join(out, f"{label}-{view}.png"))
        tiles.append(np.array(image.pixels[:]).reshape(SIZE, SIZE, 4))
        bpy.data.images.remove(image)
    rows = [np.concatenate(tiles[i:i + 3], axis=1) for i in (0, 3)]
    whole = np.concatenate(rows, axis=0)
    result = bpy.data.images.new(f"{label}-sheet", 3 * SIZE, 2 * SIZE)
    result.pixels = whole.ravel().tolist()
    result.filepath_raw = os.path.join(out, f"{label}-sheet.png")
    result.file_format = "PNG"
    result.save()


figure, out, *helmets = sys.argv[sys.argv.index("--") + 1:]
os.makedirs(out, exist_ok=True)
# The figure is imported once; each piece is put on, looked at and taken off again (the import is the slow part).
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=figure)
# The import leaves the figure in whatever pose the file ends on (a sneak, leaning forward): put it in its idle
# stance, standing, before anything is measured or looked at.
rig = next(o for o in bpy.data.objects if o.type == "ARMATURE")
idle = bpy.data.actions.get("Idle_rig")
if idle is not None:
    rig.animation_data_create().action = idle
    if getattr(idle, "slots", None):
        rig.animation_data.action_slot = idle.slots[0]
    bpy.context.scene.frame_set(int(idle.frame_range[0]))
else:
    rig.data.pose_position = "REST"
bpy.context.view_layer.update()
own = next(o for o in bpy.data.objects if o.name == "garment-helmet")
points = corners([own])
low = Vector(min(p[i] for p in points) for i in range(3))
high = Vector(max(p[i] for p in points) for i in range(3))
brim = high.x - low.x
base = Vector(((low.x + high.x) / 2, (low.y + high.y) / 2, low.z))
own.hide_render = True
for child in own.children_recursive:
    child.hide_render = True
# What would hide the head: the cloak, the pack, the hood and the carried gear. Hair and beard hide too: the game
# draws a helmet over its own hair, so the piece is judged alone on the head.
for obj in bpy.data.objects:
    if obj.type == "MESH" and obj.name.startswith(("garment-cloak", "garment-pack", "garment-hood", "gear-", "item-", "hair-", "beard-")):
        obj.hide_render = True
scene, camera = setup_scene()
for helmet in helmets:
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=helmet)
    added = [o for o in bpy.data.objects if o not in before]
    root = bpy.data.objects.new("helmet-root", None)
    bpy.context.scene.collection.objects.link(root)
    for obj in added:
        if obj.parent is None:
            obj.parent = root
    root.scale = (brim, brim, brim)
    root.location = base
    bpy.context.view_layer.update()
    label = os.path.splitext(os.path.basename(helmet))[0]
    centre = base + Vector((0, 0, 0.12 * brim))
    for view, turn in VIEWS:
        render(scene, camera, centre, 1.9 * brim, os.path.join(out, f"{label}-{view}.png"), turn)
    print("CHECK rendered", label, "brim", round(brim, 3))
    sheet(out, label)
    for obj in added + [root]:
        bpy.data.objects.remove(obj, do_unlink=True)
