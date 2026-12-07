"""Rebuild one Kinfall GLB from the original figure and both Standard library GLBs.

Run through Blender 4.5 LTS. Pass the original figure, UAL1_Standard.glb,
UAL2_Standard.glb and a new output GLB as arguments after --.
"""

import bpy
import math
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from figure_glb import seal_loops
from figure_meshes import project_neck, repair_hands
from retarget import MAP, pose_frame, wcur

# Keep the game's clip names. ShakeHead has no equivalent in the free packs
# and is retained from the input figure.
PACKS = (
    {
        "Crouch": "Crouch_Idle_Loop",
        "Death": "Death01",
        "KneelWork": "Fixing_Kneeling",
        "Stagger": "Hit_Chest",
        "Idle": "Idle_Loop",
        "Talk": "Idle_Talking_Loop",
        "HoldTorch": "Idle_Torch_Loop",
        "Interact": "Interact",
        "Run": "Jog_Fwd_Loop",
        "PickUp": "PickUp_Table",
        "Push": "Push_Loop",
        "Sit": "Sitting_Idle_Loop",
        "Sprint": "Sprint_Loop",
        "Sneak": "Crouch_Fwd_Loop",
        "Strike": "Sword_Attack",
        "Punch": "Punch_Jab",
        "Duck": "Hit_Head",
        "Swim": "Swim_Fwd_Loop",
        "Tread": "Swim_Idle_Loop",
        "Walk": "Walk_Loop",
    },
    {
        "Nod": "Yes",
        "OpenChest": "Chest_Open",
        "Drink": "Consume",
        "Harvest": "Farm_Harvest",
        "Plant": "Farm_PlantSeed",
        "Water": "Farm_Watering",
        "Knockback": "Hit_Knockback",
        "FoldArms": "Idle_FoldArms_Loop",
        "HoldLantern": "Idle_Lantern_Loop",
        "GetUp": "LayToIdle",
        "Block": "Sword_Block",
        "Stab": "Sword_Dash",
        "Chop": "TreeChopping_Loop",
        "CarryWalk": "Walk_Carry_Loop",
    },
)
STANDING = {"Idle", "FoldArms", "Talk", "HoldLantern", "Drink", "HoldTorch"}
GAITS = {"Walk": "walk", "Run": "run", "Sprint": "run", "CarryWalk": "walk"}
FPS = 60
IMPORT_FPS = 24


def bake(scene, target, source, source_action, name, loop):
    source.animation_data.action = source_action
    first, last = source_action.frame_range
    frame_count = math.ceil((last - first) * FPS / IMPORT_FPS)
    poses = []
    feet = {"L": [], "R": []}
    target.animation_data.action = None
    for i in range(frame_count + 1):
        frame = first + (last - first) * i / frame_count
        scene.frame_set(int(frame), subframe=frame % 1)
        pose_frame(target, source, standing=name in STANDING, locomotion=GAITS.get(name))
        poses.append({n: (target.pose.bones[n].location.copy(),
                          target.pose.bones[n].rotation_quaternion.copy()) for n in MAP})
        if name in {"Walk", "Run"}:
            for side in feet:
                feet[side].append(tuple(wcur(target, f"foot.{side}").translation))
    if loop:
        # Some source loops, especially the jog, have a small endpoint mismatch.
        # Ease out that mismatch over the last eighth of the cycle before closing the seam.
        blend_frames = max(2, round(frame_count / 8))
        for i in range(frame_count - blend_frames, frame_count):
            t = (i - frame_count + blend_frames) / blend_frames
            mix = t * t * (3 - 2 * t)
            for n in MAP:
                start_pos, start_rot = poses[0][n]
                end_pos, end_rot = poses[-1][n]
                pos, rot = poses[i][n]
                correction = end_rot.rotation_difference(start_rot)
                poses[i][n] = (pos + (start_pos - end_pos) * mix,
                               rot @ correction.slerp(correction.__class__(), 1 - mix))
        poses[-1] = poses[0]

    action = bpy.data.actions.new(f"Kinfall {name}")
    target.animation_data.action = action
    for frame, pose in enumerate(poses):
        for n, (pos, rotation) in pose.items():
            bone = target.pose.bones[n]
            if frame:
                rotation = rotation.copy()
                rotation.make_compatible(poses[frame - 1][n][1])
                if frame < frame_count:
                    pose[n] = (pos, rotation)
            bone.rotation_quaternion = rotation
            bone.keyframe_insert("rotation_quaternion", frame=frame, group=n)
            if n == "hips":
                bone.location = pos
                bone.keyframe_insert("location", frame=frame, group=n)
    for channel in action.layers[0].strips[0].channelbag(action.slots[0]).fcurves:
        for key in channel.keyframe_points:
            key.interpolation = "LINEAR"
    action.use_fake_user = True
    target.animation_data.action = None
    if name in {"Walk", "Run"}:
        # Average fore-aft ankle travel over the stance interval, extrapolated to a full cycle.
        # During stance the ankle travels from front to back in character space.
        phases = (0.10, 0.39) if name == "Walk" else (0.12, 0.32)
        i, j = (round(frame_count * phase) for phase in phases)
        stride = sum(
            (samples[(j + offset) % frame_count][1] - samples[(i + offset) % frame_count][1])
            for samples, offset in ((feet["L"], 0), (feet["R"], round(frame_count / 2)))
        ) / (2 * (j - i) / frame_count)
        print("GAIT", name, "stride in model units", round(stride, 4), "frames", frame_count)
        if stride <= 0:
            raise ValueError(f"{name} stride is facing the wrong direction")
    return action


def build(original, pack_paths, output):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = IMPORT_FPS
    bpy.ops.import_scene.gltf(filepath=str(original))
    originals = set(bpy.data.objects)
    target = next(o for o in originals if o.type == "ARMATURE")
    meshes = {o.name: o for o in originals if o.type == "MESH"}
    old = {a.name: a for a in bpy.data.actions}
    target.animation_data.action = None
    for track in list(target.animation_data.nla_tracks):
        target.animation_data.nla_tracks.remove(track)
    bpy.context.view_layer.update()
    project_neck(meshes, target)
    repair_hands(meshes["skin"], target)
    for mesh in meshes.values():
        if not mesh.data.shape_keys:
            continue
        keys = mesh.data.shape_keys.key_blocks
        for name, strength in (("shoulders-narrow", 1.25), ("shoulders-wide", 1.2)):
            if name in keys:
                for v, base in zip(keys[name].data, keys[0].data):
                    v.co = base.co.lerp(v.co, strength)
    retained = old.pop("ShakeHead")
    for action in old.values():
        bpy.data.actions.remove(action)

    # Keep the source time base while sampling. The Blender exporter uses FPS for
    # every action, so rescale the retained clip before exporting at 60 Hz.
    for channel in retained.layers[0].strips[0].channelbag(retained.slots[0]).fcurves:
        for key in channel.keyframe_points:
            key.co.x *= FPS / IMPORT_FPS
            key.handle_left.x *= FPS / IMPORT_FPS
            key.handle_right.x *= FPS / IMPORT_FPS
    actions = [retained]
    for path, mapping in zip(pack_paths, PACKS):
        before_objects, before_actions = set(bpy.data.objects), set(bpy.data.actions)
        bpy.ops.import_scene.gltf(filepath=str(path))
        imported = set(bpy.data.objects) - before_objects
        sources = {a.name: a for a in set(bpy.data.actions) - before_actions}
        source = next(o for o in imported if o.type == "ARMATURE")
        for bone in target.pose.bones:
            bone.rotation_mode = "QUATERNION"
        for name, key in mapping.items():
            actions.append(bake(scene, target, source, sources[key], name,
                                key.endswith("_Loop") or name == "Drink"))
        for o in imported:
            bpy.data.objects.remove(o, do_unlink=True)
        for action in sources.values():
            bpy.data.actions.remove(action)

    for action in actions[1:]:
        action.name = action.name.removeprefix("Kinfall ")
    scene.render.fps = FPS
    scene.frame_set(0)
    for action in actions:
        track = target.animation_data.nla_tracks.new()
        track.name = action.name
        track.strips.new(action.name, 0, action)
        track.mute = True
    bpy.ops.export_scene.gltf(
        filepath=str(output), export_image_format="WEBP",
        export_animation_mode="NLA_TRACKS", export_frame_range=False,
        export_force_sampling=True, export_optimize_animation_size=True,
        export_morph_normal=False,
    )
    loops = {name for pack in PACKS for name, key in pack.items() if key.endswith("_Loop")}
    seal_loops(output, loops | {"Drink"})


if __name__ == "__main__":
    original, pack1, pack2, output = (Path(arg).resolve() for arg in sys.argv[sys.argv.index("--") + 1:])
    if original == output:
        raise ValueError("Use a separate output so the original inputs remain reproducible.")
    build(original, (pack1, pack2), output)
