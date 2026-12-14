"""blender -b -P render_piece_sheet.py -- FIGURE.glb OUTDIR : a contact sheet per generated piece.

For every `garment-trousers-<variant>`, `garment-tunic-<variant>` and `garment-boots-<variant>` in the figure, one sheet with the original garment
in the top row and the piece below it, at rest, walking and crouching, seen from the front, the side and the back,
with the skin the game hides left out. Run it with Blender 4.2: the 4.5 workbench crashes. When Blender dies anyway
(exit 134 or 139), run it again; tools/build-figures.sh does.
"""

import sys
from math import radians

import bpy
import numpy as np
from mathutils import Matrix, Vector

figure, out = sys.argv[sys.argv.index("--") + 1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=figure)
scene = bpy.context.scene
rig = next(o for o in bpy.data.objects if o.type == "ARMATURE")
meshes = [o for o in bpy.data.objects if o.type == "MESH"]
POSES = [("rest", None, 0), ("walk", "Walk", 0.25), ("crouch", "Crouch", 0.5)]
VIEWS = [(0, "front"), (90, "side"), (180, "back")]
# The camera target and zoom per kind: legs for trousers, the upper body for a tunic, the feet for boots.
FRAMES = {"trousers": (0.62, 1.35), "tunic": (1.2, 1.1), "boots": (0.22, 0.75)}


def top(o):
    while o.parent and o.parent.type != "ARMATURE":
        o = o.parent
    return o


def dress(shown):
    """Show the chosen garment, the figure's other original garments and the skin the game would not hide."""
    kind = shown.split("-")[1]
    original = shown in ("garment-tunic", "garment-trousers")
    for o in meshes:
        n = top(o).name
        if n.startswith(("garment-tunic", "garment-trousers")):
            keep = n == shown or (n in ("garment-tunic", "garment-trousers") and not n.startswith(f"garment-{kind}"))
        elif n.startswith("garment-boots"):
            keep = n == shown or (n == "garment-boots" and kind != "boots")
        elif n.startswith("skin-"):
            under = n[5:].split("+")
            hidden = any(u in ("boots", "trousers", "tunic") or (u == "sleeves" and shown == "garment-tunic")
                         for u in under)
            keep = not hidden and n != "skin-shins"
        else:
            keep = False
        o.hide_render = not keep


def render(shown, kind, path):
    dress(shown)
    target_z, scale = FRAMES[kind]
    cam.data.ortho_scale = scale
    target = Vector((0, 0, target_z))
    for label, clip, at in POSES:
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
scene.render.resolution_x = 300
scene.render.resolution_y = 420
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
cam.data.type = "ORTHO"
scene.collection.objects.link(cam)
scene.camera = cam
rig.animation_data_create()
names = sorted({top(o).name for o in meshes if top(o).name.startswith(("garment-trousers-", "garment-tunic-", "garment-boots-"))})
for name in names:
    kind = name.split("-")[1]
    original = f"garment-{kind}"
    render(original, kind, f"{out}-{name}-original")
    render(name, kind, f"{out}-{name}")
    # Image rows start at the bottom: the piece's row goes first so the original ends on top.
    sheet = np.concatenate([tiles(f"{out}-{name}"), tiles(f"{out}-{name}-original")], axis=0)
    image = bpy.data.images.new(f"sheet-{name}", sheet.shape[1], sheet.shape[0], alpha=True)
    image.pixels.foreach_set(sheet.ravel())
    image.filepath_raw = f"{out}-sheet-{name}.png"
    image.file_format = "PNG"
    image.save()
    print("SHEET", name, flush=True)
print("RENDER_OK", flush=True)
