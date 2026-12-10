"""Bring the pack animation clips onto the figure's rig, named as the game names them.

build_quaternius.py calls `import_clips` once the bones carry the game's names. Each pack clip becomes one or more
actions named by `clips` ({game name: pack clip}); the loops end exactly on their first pose before they are sampled.
"""

import bpy


def rename_paths(action, bones):
    for layer in action.layers:
        for strip in layer.strips:
            for slot in action.slots:
                bag = strip.channelbag(slot)
                for curve in bag.fcurves if bag else ():
                    for source, name in bones.items():
                        curve.data_path = curve.data_path.replace(f'"{source}"', f'"{name}"')


def import_clips(rig, packs, clips, bones):
    rig.animation_data_create()
    for path in sorted(packs.rglob("UAL*_Standard.glb")):
        before_objects, before_actions = set(bpy.data.objects), set(bpy.data.actions)
        bpy.ops.import_scene.gltf(filepath=str(path))
        for o in set(bpy.data.objects) - before_objects:
            bpy.data.objects.remove(o, do_unlink=True)
        for action in set(bpy.data.actions) - before_actions:
            names = [name for name, key in clips.items() if key == action.name]
            if not names:
                bpy.data.actions.remove(action)
                continue
            rename_paths(action, bones)
            action.name = names[0]
            for extra in names[1:]:
                action.copy().name = extra


def close_loops(loops):
    for name in loops:
        # The packs' loops end a hair away from their first pose: close them exactly before sampling.
        action = bpy.data.actions[name]
        for layer in action.layers:
            for strip in layer.strips:
                for slot in action.slots:
                    for curve in strip.channelbag(slot).fcurves:
                        keys = curve.keyframe_points
                        if len(keys) > 1:
                            keys[-1].co.y = keys[0].co.y
