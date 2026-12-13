"""blender -b -P render_gear_sheet.py -- FIGURE.glb OUTDIR KIND[,KIND...] : a contact sheet per gear variant.

The quick look at a built figure: for every `garment-<kind>-<variant>` (belt, boots, helmet, ...) in the GLB, one
sheet with three rows, the piece on the bare skin, over the tunic, trousers and boots, and under the cloak as well,
each at rest, walking and crouching, seen from the front, the side and the back. It reads a GLB that is already
built, so a look takes seconds where a rebuild takes ten minutes and a browser capture three: tools/build-figures.sh
--preview KIND runs it on the build host. Every measure is a `CHECK PREVIEW` line. Run it with Blender 4.2: the 4.5
workbench crashes. When Blender dies anyway (exit 134 or 139), run it again.
"""

import sys
from math import radians

import bpy
import numpy as np
from mathutils import Matrix, Vector

figure, out, kinds = sys.argv[sys.argv.index("--") + 1:][:3]
kinds = kinds.split(",")
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=figure)
scene = bpy.context.scene
rig = next(o for o in bpy.data.objects if o.type == "ARMATURE")
meshes = [o for o in bpy.data.objects if o.type == "MESH"]
POSES = [("rest", None, 0), ("walk", "Walk", 0.25), ("crouch", "Crouch", 0.5)]
VIEWS = [(0, "front"), (90, "side"), (180, "back")]
# The camera target height and zoom per kind; a kind not listed shows the whole figure.
FRAMES = {"belt": (0.95, 0.9), "boots": (0.3, 0.9), "helmet": (1.55, 0.7), "gloves": (0.9, 1.1),
          "trousers": (0.62, 1.35), "tunic": (1.2, 1.1)}
WHOLE = (0.9, 2.0)
# The rows: the garments worn besides the piece.
ROWS = [("bare", ()), ("dressed", ("garment-tunic", "garment-trousers", "garment-boots")),
        ("cloaked", ("garment-tunic", "garment-trousers", "garment-boots", "garment-cloak"))]


def top(o):
    while o.parent and o.parent.type != "ARMATURE":
        o = o.parent
    return o


def dress(shown, worn):
    """Show the piece, the garments of the row and the skin that none of them hides."""
    covered = {"garment-tunic": "tunic", "garment-trousers": "trousers", "garment-boots": "boots"}
    hides = {covered[n] for n in worn if n in covered}
    for o in meshes:
        n = top(o).name
        if n == shown or n in worn:
            keep = True
        elif n.startswith("skin-"):
            keep = "+" not in n and n[5:] not in hides and n != "skin-shins"
        else:
            keep = n == "skin"
        o.hide_render = not keep


def pose(clip, at):
    if clip:
        action = next(a for a in bpy.data.actions if a.name == clip or a.name.startswith((clip + "_", clip + ".")))
        rig.animation_data.action = action
        first, last = action.frame_range
        scene.frame_set(int(first + (last - first) * at))
    else:
        rig.animation_data.action = None
        for b in rig.pose.bones:
            b.matrix_basis = Matrix.Identity(4)
    bpy.context.view_layer.update()


def render(shown, worn, kind, path):
    dress(shown, worn)
    target_z, scale = FRAMES.get(kind, WHOLE)
    cam.data.ortho_scale = scale
    target = Vector((0, 0, target_z))
    for label, clip, at in POSES:
        pose(clip, at)
        for angle, view in VIEWS:
            cam.location = target + Matrix.Rotation(radians(angle), 3, "Z") @ Vector((0, -3, 0.1))
            cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()
            scene.render.filepath = f"{path}-{label}-{view}.png"
            bpy.ops.render.render(write_still=True)


def tiles(path):
    rows = []
    for label, _, _ in POSES:
        for _, view in VIEWS:
            image = bpy.data.images.load(f"{path}-{label}-{view}.png")
            w, h = image.size
            rows.append(np.array(image.pixels[:], dtype=np.float32).reshape(h, w, 4))
    return np.concatenate(rows, axis=1)


scene.render.engine = "BLENDER_WORKBENCH"
scene.display.shading.light = "STUDIO"
scene.display.shading.color_type = "TEXTURE"
scene.world = bpy.data.worlds.new("w")
scene.world.color = (0.5, 0.5, 0.5)
scene.render.resolution_x = 240
scene.render.resolution_y = 336
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
cam.data.type = "ORTHO"
scene.collection.objects.link(cam)
scene.camera = cam
rig.animation_data_create()
found = 0
for kind in kinds:
    names = sorted({top(o).name for o in meshes if top(o).name.startswith(f"garment-{kind}-")})
    if not names:
        print(f"CHECK PREVIEW no variant of garment-{kind}-* in {figure}", flush=True)
    for name in names:
        found += 1
        # The measure: the piece's size and height in the rest pose.
        pose(None, 0)
        points = [top(o).matrix_world @ v.co for o in meshes if top(o).name == name for v in o.data.vertices]
        low = Vector(min(p[i] for p in points) for i in range(3))
        high = Vector(max(p[i] for p in points) for i in range(3))
        print(f"CHECK PREVIEW {name} {len(points)} vertices, size {high.x - low.x:.3f} x {high.y - low.y:.3f} x "
              f"{high.z - low.z:.3f} m, z {low.z:.3f} to {high.z:.3f}", flush=True)
        sheets = []
        for label, worn in ROWS:
            render(name, worn, kind, f"{out}-{name}-{label}")
            sheets.append(tiles(f"{out}-{name}-{label}"))
        # Image rows start at the bottom: the first row of the sheet goes last.
        sheet = np.concatenate(sheets[::-1], axis=0)
        image = bpy.data.images.new(f"sheet-{name}", sheet.shape[1], sheet.shape[0], alpha=True)
        image.pixels.foreach_set(sheet.ravel())
        image.filepath_raw = f"{out}-sheet-{name}.png"
        image.file_format = "PNG"
        image.save()
        print("SHEET", name, flush=True)
print(f"CHECK PREVIEW {found} sheets", flush=True)
print("RENDER_OK", flush=True)
