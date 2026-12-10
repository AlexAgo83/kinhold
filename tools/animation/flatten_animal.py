"""Bake an animal's armature scale and turn into its bones, so its file is in metres and Y-up like the wolf's.

Some Quaternius animals (the deer) come with the armature scaled by 100 and turned a quarter about X, which
Babylon's skinning applies on top of the mesh node's own scale: the animal is drawn far too large. Run after
prepare_animal.py, through Blender 4.5 LTS:
  blender -b --python-exit-code 1 -P tools/animation/flatten_animal.py -- IN.glb OUT.glb
Location keys are scaled with the rest pose, so the clips move as before.
"""

import sys

import bpy


def flatten(source, out):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=source)
    rig = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    scale = rig.scale.x
    for obj in bpy.data.objects:
        obj.select_set(obj.type in {"ARMATURE", "MESH"})
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    for action in bpy.data.actions:
        for curve in action.fcurves:
            if curve.data_path.endswith(".location"):
                for key in curve.keyframe_points:
                    key.co.y *= scale
                    key.handle_left.y *= scale
                    key.handle_right.y *= scale
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_animations=True,
                              export_animation_mode="ACTIONS", export_yup=True)


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--") + 1:]
    flatten(*args)
