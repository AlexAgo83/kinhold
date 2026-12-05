"""Shared world-space retargeter for the Blender preview and asset build."""

import bpy
import mathutils

MAP = {"hips": "pelvis", "spine": "spine_01", "chest": "spine_03", "neck": "neck_01", "head": "Head",
       "upperarm.L": "upperarm_l", "forearm.L": "lowerarm_l", "hand.L": "hand_l",
       "upperarm.R": "upperarm_r", "forearm.R": "lowerarm_r", "hand.R": "hand_r",
       "thigh.L": "thigh_l", "shin.L": "calf_l", "foot.L": "foot_l",
       "thigh.R": "thigh_r", "shin.R": "calf_r", "foot.R": "foot_r"}
def wrest(arm, name): return arm.matrix_world @ arm.data.bones[name].matrix_local
def wcur(arm, name): return arm.matrix_world @ arm.pose.bones[name].matrix
FWD = -1.0  # character faces -Y in Blender after glTF import
# Relaxed stance (spine kept near vertical so the head sits over the feet): world directions each bone should point to (x outward, y forward, z up), and how much of the clip's own motion to keep.
RELAX = {"hips": ((0, -0.02, 1), 0.2), "spine": ((0, -0.03, 1), 0.1), "chest": ((0, -0.02, 1), 0.1), "neck": ((0, -0.02, 1), 0.2), "head": ((0, -0.02, 1), 0.3),
         "upperarm": ((0.12, 0.02, -1), 0.15), "forearm": ((0.05, 0.32, -1), 0.15), "hand": ((0.03, 0.28, -1), 0.2),
         "thigh": ((0.05, 0.0, -1), 0.1), "shin": ((0.0, -0.03, -1), 0.1)}
# Weight on the left leg: the right leg steps out a little with a soft knee, the right forearm hangs a little further forward.
WEIGHT = {"thigh.R": (0.05, 0.06, 0.0), "shin.R": (0.0, 0.2, 0.0), "forearm.R": (0.0, 0.12, 0.0), "hand.R": (0.0, 0.1, 0.0)}
def relaxed(name, want, side):
    key = name.split(".")[0]
    if key not in RELAX: return want
    (x, y, z), keep = RELAX[key]
    dx, dy, dz = WEIGHT.get(name, (0, 0, 0))
    v = mathutils.Vector(((x + dx) * side, (y + dy) * FWD, z + dz)).normalized()
    return (v * (1 - keep) + want * keep).normalized()
def pose_frame(tgt, src, standing=True, locomotion=False):
    """Apply the approved standing correction or align the source gait to the target rig."""
    order = sorted((tgt.data.bones[n] for n in MAP), key=lambda b: len(b.parent_recursive))
    side = 1 if wrest(tgt, "upperarm.L").translation.x > 0 else -1
    for pb in tgt.pose.bones:
        pb.matrix_basis = mathutils.Matrix.Identity(4)
    bpy.context.view_layer.update()
    sh0 = wrest(src, "pelvis").translation
    th0 = wrest(tgt, "hips").translation
    hs = (wrest(tgt, "head").translation.z - th0.z) / (wrest(src, "Head").translation.z - sh0.z)
    for bone in order:
        name, sname = bone.name, MAP[bone.name]
        current = wcur(src, sname)
        change = current.to_quaternion() @ wrest(src, sname).to_quaternion().inverted()
        rotation = change @ wrest(tgt, name).to_quaternion()
        axis = mathutils.Vector((0, 1, 0))
        want = (current.to_3x3() @ axis).normalized()
        if standing:
            sign = side if name.endswith(".L") else -side if name.endswith(".R") else 0
            want = relaxed(name, want, sign)
        elif locomotion:
            if name in {"spine", "chest", "neck", "head"}:
                want = want.lerp(mathutils.Vector((0, 0, 1)), 0.8).normalized()
            if name.startswith(("thigh.", "shin.")):
                want.x *= 0.28
                want.normalize()
        rotation = (rotation @ axis).rotation_difference(want) @ rotation
        location = wcur(tgt, name).translation
        if name == "hips":
            motion = (current.translation - sh0) * hs
            if locomotion:
                motion.y = 0
            location = th0 + motion
        pb = tgt.pose.bones[name]
        pb.matrix = tgt.matrix_world.inverted() @ (mathutils.Matrix.Translation(location) @ rotation.to_matrix().to_4x4())
        bpy.context.view_layer.update()
    if standing:
        # Swing both legs a little about the hips so the feet sit under the head: rigs whose pelvis
        # joint lies ahead of the hip joints otherwise stand with the whole torso leaning forward.
        mid = sum((wcur(tgt, f"foot.{s}").translation for s in "LR"), mathutils.Vector()) / 2
        ahead = (wcur(tgt, "head").translation - mid).y * FWD
        for s in "LR":
            hip = wcur(tgt, f"thigh.{s}")
            length = (hip.translation - wcur(tgt, f"foot.{s}").translation).length
            pivot = mathutils.Matrix.Translation(hip.translation)
            swing = mathutils.Matrix.Rotation(FWD * ahead / length, 4, "X")
            tgt.pose.bones[f"thigh.{s}"].matrix = tgt.matrix_world.inverted() @ (pivot @ swing @ pivot.inverted() @ hip)
            bpy.context.view_layer.update()
    if standing or locomotion:
        feet = ("foot.L", "foot.R")
        foot = min(wcur(tgt, name).translation.z for name in feet)
        rest = min(wrest(tgt, name).translation.z for name in feet)
        hip = tgt.pose.bones["hips"]
        # The lowest ankle is held at bind height in standing and walking.
        # The jog keeps the source pelvis bounce and its airborne phase.
        offset = rest - foot if standing or locomotion == "walk" else 0
        hip.matrix = tgt.matrix_world.inverted() @ mathutils.Matrix.Translation(
            (0.035 * side if standing else 0, 0, offset)
        ) @ wcur(tgt, "hips")
        bpy.context.view_layer.update()
