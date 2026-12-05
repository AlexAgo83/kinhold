"""Render idle, joint and slider proof tiles for one rebuilt asset with Blender."""

import bpy
import math
import sys
from pathlib import Path
from mathutils import Vector

SLIDERS = {
    "height": (0.88, 1.12),
    "build": (-1, 1),
    "shoulders": (0.75, 1.3),
    "legs": (0.8, 1.2),
    "arms": (0.8, 1.2),
    "head": (0.88, 1.12),
}


def render_tiles(asset, output):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = 60
    bpy.ops.import_scene.gltf(filepath=str(asset))
    rig = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    for mesh in meshes:
        mesh.hide_render = mesh.name == "skin-head" or not mesh.name.startswith(("skin", "garment-"))
        if mesh.name in {"head-face-a", "hair-crop"}:
            mesh.hide_render = False
    rig.animation_data.action = bpy.data.actions["Idle"]
    scene.frame_set(30)
    bpy.context.view_layer.update()
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "TEXTURE"
    scene.display.shading.background_type = "WORLD"
    scene.world = bpy.data.worlds.new("Proof")
    scene.world.color = (0.12, 0.12, 0.12)
    scene.render.resolution_x = 255
    scene.render.resolution_y = 380
    camera = bpy.data.objects.new("Proof camera", bpy.data.cameras.new("Proof camera"))
    scene.collection.objects.link(camera)
    scene.camera = camera
    camera.data.type = "ORTHO"
    output.mkdir(parents=True, exist_ok=True)

    def render(name, yaw=0, center=(0, 0, 0), size=1.28):
        where = Vector(center)
        camera.location = where + Vector((math.sin(yaw), -math.cos(yaw), 0)) * 4
        camera.rotation_euler = (where - camera.location).to_track_quat("-Z", "Y").to_euler()
        camera.data.ortho_scale = size
        scene.render.filepath = str(output / f"{name}.png")
        bpy.ops.render.render(write_still=True)

    def set_shape(name, value):
        for mesh in meshes:
            if mesh.data.shape_keys and name in mesh.data.shape_keys.key_blocks:
                mesh.data.shape_keys.key_blocks[name].value = value

    for view, yaw in (("front", 0), ("side", math.pi / 2), ("back", math.pi),
                      ("other-side", -math.pi / 2)):
        render(f"idle-{view}", yaw)

    scene.frame_set(0)
    render("idle-start-front")
    render("idle-start-side", math.pi / 2)

    for name in ("FoldArms", "Talk", "HoldLantern", "Drink", "Walk", "Run"):
        action = bpy.data.actions[name]
        rig.animation_data.action = action
        scene.frame_set(round(sum(action.frame_range) / 2))
        render(name, math.pi / 9)
    rig.animation_data.action = bpy.data.actions["Idle"]
    scene.frame_set(30)

    # Freeze the sampled idle pose so the animation curves cannot overwrite
    # the proof's manual scale and arm adjustments during render evaluation.
    bpy.context.view_layer.update()
    pose = {bone.name: bone.matrix_basis.copy() for bone in rig.pose.bones}
    rig.animation_data.action = None
    for name, matrix in pose.items():
        rig.pose.bones[name].matrix_basis = matrix
    bpy.context.view_layer.update()

    for slider, bounds in SLIDERS.items():
        for label, value in zip(("min", "max"), bounds):
            if slider == "height":
                rig.scale = (value,) * 3
            if slider == "build":
                set_shape("lean" if value < 0 else "heavy", 1)
            if slider == "shoulders":
                set_shape("shoulders-narrow" if value < 1 else "shoulders-wide", 1)
            bones = {
                "legs": ("thigh.L", "thigh.R"),
                "arms": ("upperarm.L", "upperarm.R"),
                "head": ("head",),
            }.get(slider, ())
            for name in bones:
                rig.pose.bones[name].scale = (value,) * 3 if slider == "head" else (1, value, 1)
            bpy.context.view_layer.update()
            render(f"{slider}-{label}", math.pi / 12)
            if slider in {"build", "shoulders"}:
                for view, yaw in (("front", 0), ("back", math.pi)):
                    render(f"neck-{slider}-{label}-{view}", yaw, (0, 0, 0.36), 0.34)
            for name in bones:
                rig.pose.bones[name].scale = (1, 1, 1)
            rig.scale = (1, 1, 1)
            for key in ("lean", "heavy", "shoulders-narrow", "shoulders-wide"):
                set_shape(key, 0)

    wrist = rig.matrix_world @ rig.pose.bones["hand.L"].head
    render("hand", math.pi / 8, wrist + Vector((0, 0, -0.02)), 0.19)
    for name in ("upperarm.L", "upperarm.R"):
        arm = rig.pose.bones[name]
        current = rig.matrix_world @ arm.matrix
        start = (current.to_3x3() @ Vector((0, 1, 0))).normalized()
        end = Vector((1 if name.endswith(".L") else -1, 0, 0.22)).normalized()
        rotation = start.rotation_difference(end) @ current.to_quaternion()
        # Apply the world aim around the original shoulder pivot.
        world = rotation.to_matrix().to_4x4()
        world.translation = current.translation
        arm.matrix = rig.matrix_world.inverted() @ world
        bpy.context.view_layer.update()
    for view, yaw in (("front", 0), ("side", math.pi / 2), ("back", math.pi),
                      ("other-side", -math.pi / 2)):
        render(f"raised-{view}", yaw, (0, 0, 0.17), 1.09)


if __name__ == "__main__":
    asset, output = (Path(arg).resolve() for arg in sys.argv[sys.argv.index("--") + 1:])
    render_tiles(asset, output)
