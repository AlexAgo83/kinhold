"""Render the inventory icon of each garment item from the figure GLB.

Run through Blender 4.5 LTS:
  blender -b --python-exit-code 1 -P tools/animation/render_item_icons.py -- FIGURE.glb OUTPUT_DIR
Each icon shows one garment piece alone in its bind pose, three-quarter view, on a transparent ground.
"""

import bpy
import sys
from math import radians
from mathutils import Vector

SIZE = 256
# Item kind, and the figure piece that dresses it.
ITEMS = {"gambeson": "garment-tunic", "braies": "garment-trousers", "boots": "garment-boots"}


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
    for kind, piece in ITEMS.items():
        target = bpy.data.objects[piece]
        for o in bpy.data.objects:
            if o.type == "MESH":
                o.hide_render = o is not target
        bpy.context.view_layer.update()
        evaluated = target.evaluated_get(bpy.context.evaluated_depsgraph_get())
        points = [evaluated.matrix_world @ v.co for v in evaluated.to_mesh().vertices]
        low = Vector(min(p[i] for p in points) for i in range(3))
        high = Vector(max(p[i] for p in points) for i in range(3))
        centre, extent = (low + high) / 2, (high - low).length
        # glTF faces +Z, which Blender imports as -Y: look from the front, a little from the side and above.
        view = Vector((0.45, -1, 0.35)).normalized()
        camera.location = centre + view * extent * 2
        camera.rotation_euler = (-view).to_track_quat("-Z", "Y").to_euler()
        camera.data.ortho_scale = extent * 0.95
        scene.render.filepath = f"{folder}/{kind}.webp"
        bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    figure, folder = sys.argv[sys.argv.index("--") + 1:]
    render(figure, folder)
