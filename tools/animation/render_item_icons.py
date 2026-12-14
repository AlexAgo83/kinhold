"""Render the inventory icon of each garment item from the figure GLB.

Run through Blender 4.5 LTS:
  blender -b --python-exit-code 1 -P tools/animation/render_item_icons.py -- FIGURE.glb OUTPUT_DIR
Each icon shows one garment piece alone in its bind pose, three-quarter view, on a transparent ground.
The carried items (figure_items.py) are taken off their bones first and shown upright in their own frame.
"""

import bpy
import os
import sys
from math import radians
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from item_spec import game_items, load  # noqa: E402

SIZE = 256
# Item kind, and the figure piece that dresses it, with its `@cover` parts.
ITEMS = {"gambeson": "garment-tunic", "braies": "garment-trousers", "boots": "garment-boots",
         "shirt": "garment-shirt", "cloak": "garment-cloak", "hood": "garment-hood", "gloves": "garment-gloves",
         "sword": "item-sword", "knife": "item-knife", "helmet": "garment-helmet", "pack": "item-pack",
         "rations": "item-rations", "bandages": "item-bandages",
         "mail-hauberk": "garment-tunic-mail", "padded-trousers": "garment-trousers-padded",
         "mail-chausses": "garment-trousers-mail", "heavy-boots": "garment-boots-heavy",
         "ropeBelt": "garment-belt-rope", "leatherBelt": "garment-belt-leather", "pouchBelt": "garment-belt-pouch"}
# How each carried item turns about its upright axis to face the camera: blades show their flat, the
# pack its flap.
CARRIED = {"sword": 90, "knife": 90, "helmet": 0, "pack": 180, "rations": -20, "bandages": -20}
# Their backpack cells (content/field-inventory.ts): the picture takes the tile's shape, framed tight.
CELLS = {"sword": (1, 3), "knife": (1, 2), "helmet": (2, 2), "pack": (2, 3), "rations": (3, 1), "bandages": (1, 1),
         "ropeBelt": (1, 1), "leatherBelt": (2, 1), "pouchBelt": (2, 1)}
# The items of game-items.glb come from item_specs.json: their object, their turn and their backpack cell.
for _kind, _name in game_items().items():
    ITEMS[_kind] = _name
    CARRIED[_kind] = -20
    CELLS[_kind] = tuple(load()["items"][_kind]["cell"])
CELL = 160


def render(figure, folder):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=figure)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE_NEXT"
    scene.render.resolution_x = scene.render.resolution_y = SIZE
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "WEBP"
    scene.render.image_settings.color_mode = "RGBA"
    scene.view_settings.view_transform = "Standard"
    world = bpy.data.worlds.new("icon")
    world.color = (0.55, 0.52, 0.48)
    scene.world = world
    for o in bpy.data.objects:
        if o.type == "ARMATURE":
            o.data.pose_position = "REST"
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 3.5
    sun.rotation_euler = (radians(50), radians(10), radians(35))
    scene.collection.objects.link(sun)
    camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
    camera.data.type = "ORTHO"
    scene.collection.objects.link(camera)
    scene.camera = camera
    # The hunting spoils (game_items.py) live in their own file: given it, only they are drawn.
    for kind in [k for k in ITEMS if ITEMS[k] not in bpy.data.objects]:
        del ITEMS[kind]
    for kind in [k for k in CARRIED if k in ITEMS]:
        carried = bpy.data.objects[ITEMS[kind]]
        carried.parent = None
        carried.matrix_world = Matrix.Rotation(radians(CARRIED[kind]), 4, "Z")
    for kind, piece in ITEMS.items():
        targets = [o for o in bpy.data.objects if o.name == piece or o.name.startswith(piece + "@")]
        targets += [o for o in bpy.data.objects if o.parent in targets and o.type == "MESH"]
        for o in bpy.data.objects:
            if o.type == "MESH":
                o.hide_render = o not in targets
        bpy.context.view_layer.update()
        depsgraph = bpy.context.evaluated_depsgraph_get()
        points = [o.evaluated_get(depsgraph).matrix_world @ v.co
                  for o in targets for v in o.evaluated_get(depsgraph).to_mesh().vertices]
        if kind == "gloves":
            # The T-posed hands sit far apart: frame one glove; the other falls outside the picture.
            points = [p for p in points if p.x > 0]
        low = Vector(min(p[i] for p in points) for i in range(3))
        high = Vector(max(p[i] for p in points) for i in range(3))
        centre, extent = (low + high) / 2, (high - low).length
        # glTF faces +Z, which Blender imports as -Y: look from the front, a little from the side and above.
        view = Vector((0.45, -1, 0.35)).normalized()
        camera.location = centre + view * extent * 2
        camera.rotation_euler = (-view).to_track_quat("-Z", "Y").to_euler()
        camera.data.ortho_scale = extent * 0.95
        scene.render.resolution_x = scene.render.resolution_y = SIZE
        if kind in CELLS:
            width, height = (CELL * n for n in CELLS[kind])
            scene.render.resolution_x, scene.render.resolution_y = width, height
            bpy.context.view_layer.update()
            seen = [camera.matrix_world.inverted() @ p for p in points]
            low = Vector(min(p[i] for p in seen) for i in range(2))
            high = Vector(max(p[i] for p in seen) for i in range(2))
            middle = camera.matrix_world @ Vector(((low.x + high.x) / 2, (low.y + high.y) / 2, 0))
            camera.location = middle + view * extent * 2
            span = high - low
            # Orthographic scale spans the longer side of the picture.
            camera.data.ortho_scale = 1.08 * (max(span.x, span.y * width / height) if width >= height
                                             else max(span.y, span.x * height / width))
        scene.render.filepath = f"{folder}/{kind}.webp"
        bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    figure, folder = sys.argv[sys.argv.index("--") + 1:]
    render(figure, folder)
