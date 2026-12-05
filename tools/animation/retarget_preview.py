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
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from retarget import pose_frame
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
scene = bpy.context.scene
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
        pose_frame(tgt, srcarms[0])
        pts = [o.matrix_world @ mathutils.Vector(v) for o in bpy.data.objects if o.type == "MESH" and not o.hide_render for v in o.bound_box]
        zc = (min(p.z for p in pts) + max(p.z for p in pts)) / 2; h = max(p.z for p in pts) - min(p.z for p in pts)
        cam.data.ortho_scale = h * 1.15
        for yaw, side in ((0, "front"), (math.radians(90), "side")):
            cam.location = mathutils.Vector((0, 0, zc)) + mathutils.Vector((math.sin(yaw), -math.cos(yaw), 0)) * 4
            cam.rotation_euler = (math.radians(90), 0, yaw)
            scene.render.filepath = f"{out}-{c}-{tag}-{side}.png"; bpy.ops.render.render(write_still=True)
print("DONE")
