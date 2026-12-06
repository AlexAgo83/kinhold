"""Render the faces to bake front-on in flat light (their albedo), for warp_faces.py.

  blender -b --python-exit-code 1 -P tools/animation/extract_faces.py -- old SEX OLD_FIGURE.glb OUT_DIR
  blender -b --python-exit-code 1 -P tools/animation/extract_faces.py -- head SEX FIGURE.glb OUT_DIR
OLD_FIGURE.glb is a figure from before the Quaternius bodies, which carried the ten generated heads
`head-face-<a..j>` (git show 8c7d9d8^:assets/ford/SEX-average-outfit.glb): `old` writes SEX-face-<x>.png.
`head` renders the base head of a figure built by build_quaternius.py before the faces were added (as at
commit 96e4f9c), with its eyes and brows, to
SEX-quaternius.png, and its frame (centre and size, in metres) to SEX-quaternius.json for bake_faces.py.
"""

import bpy
import json
import math
import sys


def flat(objects):
    """Show each object's base colour as it is, unlit."""
    for o in objects:
        for m in o.data.materials:
            nodes, links = m.node_tree.nodes, m.node_tree.links
            bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
            emit = nodes.new("ShaderNodeEmission")
            if bsdf.inputs["Base Color"].links:
                links.new(bsdf.inputs["Base Color"].links[0].from_socket, emit.inputs["Color"])
            else:
                emit.inputs["Color"].default_value = bsdf.inputs["Base Color"].default_value
            links.new(emit.outputs[0], next(n for n in nodes if n.type == "OUTPUT_MATERIAL").inputs["Surface"])


def shoot(shown, points, path, side):
    """Render the shown objects front-on (the figure faces -y), framing points; returns the frame."""
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 8
    scene.render.resolution_x = scene.render.resolution_y = side
    scene.render.film_transparent = True
    scene.view_settings.view_transform = "Standard"
    for o in bpy.data.objects:
        if o.type == "MESH":
            o.hide_render = o not in shown
    xs, ys, zs = [p.x for p in points], [p.y for p in points], [p.z for p in points]
    cx, cz = (min(xs) + max(xs)) / 2, (min(zs) + max(zs)) / 2
    size = max(max(xs) - min(xs), max(zs) - min(zs)) * 1.05
    camera = scene.camera or bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
    if not scene.camera:
        scene.collection.objects.link(camera)
        scene.camera = camera
    camera.data.type = "ORTHO"
    camera.data.ortho_scale = size
    camera.location = (cx, min(ys) - 1, cz)
    camera.rotation_euler = (math.pi / 2, 0, 0)
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    return {"centre": [cx, cz], "size": size}


def main(mode, sex, figure, out):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=figure)
    for o in bpy.data.objects:
        if o.type == "ARMATURE":
            o.data.pose_position = "REST"
    bpy.context.view_layer.update()
    if mode == "old":
        for head in sorted((o for o in bpy.data.objects if o.name.startswith("head-face")), key=lambda o: o.name):
            flat([head])
            shoot([head], [head.matrix_world @ v.co for v in head.data.vertices],
                  f"{out}/{sex}-{head.name[5:]}.png", 512)
        return
    skin = bpy.data.objects["skin"]
    group = next(g.index for g in skin.vertex_groups if g.name.lower() == "head")
    points = [skin.matrix_world @ v.co for v in skin.data.vertices
              if any(g.group == group and g.weight > 0.5 for g in v.groups)]
    shown = [skin, bpy.data.objects["eyes"], bpy.data.objects["eyebrows"]]
    flat(shown)
    frame = shoot(shown, points, f"{out}/{sex}-quaternius.png", 1024)
    with open(f"{out}/{sex}-quaternius.json", "w") as file:
        json.dump(frame, file)


if __name__ == "__main__":
    main(*sys.argv[sys.argv.index("--") + 1:])
