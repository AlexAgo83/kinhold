"""Retarget a Universal Animation Library clip onto a Kinhold body and render a relaxed-stance preview.

Reference for the relaxed idle approved on 2026-12-05 (docs/design/character-idle.md). Each mapped bone takes the
source bone's world rotation change from its rest, then is swung so it points where the source bone points (the
Kinhold rest is an A-pose, the source mannequin's is not), then blended toward a relaxed stance (RELAX) with a light
weight shift (WEIGHT). The hips are moved so the lower foot stays on the ground.

    blender -b -P tools/animation/retarget_preview.py -- <body.glb> <UAL1_Standard.glb> <out-prefix> Idle_Loop

It renders front and side views at two frames; it does not write a GLB yet.
"""
import bpy, sys, math, mathutils
argv = sys.argv[sys.argv.index("--") + 1:]
ours, srcs, out, clips = argv[0], argv[1].split(","), argv[2], argv[3].split(",")
MAP = {"hips": "pelvis", "spine": "spine_01", "chest": "spine_03", "neck": "neck_01", "head": "Head",
       "upperarm.L": "upperarm_l", "forearm.L": "lowerarm_l", "hand.L": "hand_l",
       "upperarm.R": "upperarm_r", "forearm.R": "lowerarm_r", "hand.R": "hand_r",
       "thigh.L": "thigh_l", "shin.L": "calf_l", "foot.L": "foot_l",
       "thigh.R": "thigh_r", "shin.R": "calf_r", "foot.R": "foot_r"}
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=ours)
tgt = next(o for o in bpy.data.objects if o.type == "ARMATURE")
keep = {"head-face-a", "hair-crop", "garment-boots", "garment-trousers", "garment-tunic", "skin"}
for o in bpy.data.objects:
    if o.type == "MESH": o.hide_render = o.name not in keep
before = set(bpy.data.objects)
for s in srcs: bpy.ops.import_scene.gltf(filepath=s)
srcarms = [o for o in bpy.data.objects if o not in before and o.type == "ARMATURE"]
for o in bpy.data.objects:
    if o not in before and o.type == "MESH": o.hide_render = True
tgt.animation_data_create(); tgt.animation_data.action = None
for pb in tgt.pose.bones: pb.rotation_mode = "QUATERNION"
order = [b.name for b in tgt.data.bones if b.name in MAP]
order.sort(key=lambda n: len(tgt.data.bones[n].parent_recursive))
def wrest(arm, name): return arm.matrix_world @ arm.data.bones[name].matrix_local
def wcur(arm, name): return arm.matrix_world @ arm.pose.bones[name].matrix
scene = bpy.context.scene
def sgn(n):
    if n.endswith(".L"): return 1.0 if wrest(tgt, "upperarm.L").translation.x > 0 else -1.0
    if n.endswith(".R"): return -1.0 if wrest(tgt, "upperarm.L").translation.x > 0 else 1.0
    return 0.0
FWD = -1.0  # character faces -Y in Blender after glTF import
# Relaxed stance: world directions each bone should point to (x outward, y forward, z up), and how much of the clip's own motion to keep.
RELAX = {"spine": ((0, 0, 1), 0.3), "chest": ((0, 0.02, 1), 0.3), "neck": ((0, -0.03, 1), 0.3), "head": ((0, -0.02, 1), 0.4),
         "upperarm": ((0.12, 0.02, -1), 0.15), "forearm": ((0.05, 0.32, -1), 0.15), "hand": ((0.03, 0.28, -1), 0.2),
         "thigh": ((0.05, 0.0, -1), 0.1), "shin": ((0.0, -0.03, -1), 0.1)}
# Weight on the left leg: the right leg steps out a little with a soft knee, the right forearm hangs a little further forward.
WEIGHT = {"thigh.R": (0.05, 0.06, 0.0), "shin.R": (0.0, 0.2, 0.0), "forearm.R": (0.0, 0.12, 0.0), "hand.R": (0.0, 0.1, 0.0)}
def relaxed(name, want):
    key = name.split(".")[0]
    if key not in RELAX: return want
    (x, y, z), keep = RELAX[key]
    dx, dy, dz = WEIGHT.get(name, (0, 0, 0))
    v = mathutils.Vector(((x + dx) * sgn(name), (y + dy) * FWD, z + dz)).normalized()
    return (v * (1 - keep) + want * keep).normalized()
def pose_frame(src):
    for pb in tgt.pose.bones: pb.matrix_basis = mathutils.Matrix.Identity(4)
    bpy.context.view_layer.update()
    sh0 = wrest(src, "pelvis").translation; th0 = wrest(tgt, "hips").translation
    hs = (wrest(tgt, "head").translation.z - th0.z) / max(1e-6, wrest(src, "Head").translation.z - sh0.z)
    for name in order:
        sname = MAP[name]
        if sname not in src.pose.bones: continue
        D = wcur(src, sname).to_quaternion() @ wrest(src, sname).to_quaternion().inverted()
        R = D @ wrest(tgt, name).to_quaternion()
        # Swing the result so the bone points where the source bone points (rest poses differ: A-pose vs mannequin).
        want = (wcur(src, sname).to_3x3() @ mathutils.Vector((0, 1, 0))).normalized()
        want = relaxed(name, want)
        have = (R.to_matrix() @ mathutils.Vector((0, 1, 0))).normalized()
        R = have.rotation_difference(want) @ R
        pb = tgt.pose.bones[name]
        cur = wcur(tgt, name)
        W = mathutils.Matrix.Translation(cur.translation) @ R.to_matrix().to_4x4()
        if name == "hips":
            dz = (wcur(src, "pelvis").translation - sh0) * hs
            W = mathutils.Matrix.Translation(th0 + dz) @ R.to_matrix().to_4x4()
        pb.matrix = tgt.matrix_world.inverted() @ W
        bpy.context.view_layer.update()
    # Keep the feet on the ground after straightening the legs; shift weight slightly onto the left leg.
    foot = min(wcur(tgt, f).translation.z for f in ("foot.L", "foot.R"))
    rest = min(wrest(tgt, f).translation.z for f in ("foot.L", "foot.R"))
    hp = tgt.pose.bones["hips"]; m = tgt.matrix_world @ hp.matrix
    m = mathutils.Matrix.Translation((0.035 * sgn("thigh.L"), 0, rest - foot)) @ m
    hp.matrix = tgt.matrix_world.inverted() @ m
    bpy.context.view_layer.update()
scene.render.engine = "BLENDER_WORKBENCH"; scene.display.shading.light = "STUDIO"; scene.display.shading.color_type = "TEXTURE"
scene.render.resolution_x = 500; scene.render.resolution_y = 700
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); scene.collection.objects.link(cam); scene.camera = cam; cam.data.type = "ORTHO"
for c in clips:
    act = next((a for a in bpy.data.actions if a.name == c or a.name.startswith(c + "_") or a.name.startswith(c + ".")), None); print("ACTION", c, act and act.name)
    if not act: print("MISSING", c); continue
    for a in srcarms:
        a.animation_data_create(); a.animation_data.action = act
    for f, tag in ((int(act.frame_range[0]), "a"), (int(sum(act.frame_range) / 2), "b")):
        scene.frame_set(f); bpy.context.view_layer.update()
        pose_frame(srcarms[0])
        pts = [o.matrix_world @ mathutils.Vector(v) for o in bpy.data.objects if o.type == "MESH" and not o.hide_render for v in o.bound_box]
        zc = (min(p.z for p in pts) + max(p.z for p in pts)) / 2; h = max(p.z for p in pts) - min(p.z for p in pts)
        cam.data.ortho_scale = h * 1.15
        for yaw, side in ((0, "front"), (math.radians(90), "side")):
            cam.location = mathutils.Vector((0, 0, zc)) + mathutils.Vector((math.sin(yaw), -math.cos(yaw), 0)) * 4
            cam.rotation_euler = (math.radians(90), 0, yaw)
            scene.render.filepath = f"{out}-{c}-{tag}-{side}.png"; bpy.ops.render.render(write_still=True)
print("DONE")
