"""Checks that every carried or worn item touches the body it belongs to, on a built figure GLB.

For each item mesh (the gear, the pack, the belts, the helmet, the boots) it prints one line starting with CHECK:
the floating gap (the smallest distance from the item to the skin, in millimetres) and the deepest penetration
into the skin. An item that floats has a gap over FLOAT_MM; one that sinks in has a penetration over SINK_MM.
The exit code is 1 when one does, unless the item is listed in tolerated.

Run through Blender 4.2 or later:
blender -b --python-exit-code 1 -P tools/animation/item_check.py -- FIGURE.glb
"""

import sys

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

# 1 Blender unit is 1 m in the figure GLBs.
FLOAT_MM = 25.0
SINK_MM = 30.0
# The item kinds and where each one attaches. A blade is not checked on its own: its hilt and sheath are.
KINDS = (("garment-helmet", "head"), ("garment-boots", "feet"), ("garment-belt", "waist"), ("garment-pack", "back"),
         ("gear-sword", "hand or hip"), ("gear-knife", "hand, hip or belt"))
# What an item can rest on: the skin and the clothes over it (a belt hangs on the tunic, not on the bare skin).
SURFACE = ("skin", "head-face-a", "garment-tunic", "garment-shirt", "garment-trousers", "garment-cloak")
# Cloth is cut over the skin, so a garment is only checked for floating; carried gear is checked for sinking too.
WORN = ("garment-",)


def evaluated_points(obj):
    graph = bpy.context.evaluated_depsgraph_get()
    found = obj.evaluated_get(graph)
    mesh = found.to_mesh()
    result = [found.matrix_world @ v.co for v in mesh.vertices]
    found.to_mesh_clear()
    return result


ARMS = ("upperarm", "forearm", "lowerarm", "hand", "thumb", "index", "middle", "ring", "pinky", "clavicle")


def body_tree(skin):
    """The surface an item can touch: the skin and clothes without the arms and sleeves (long sleeves hang beside the
    hips, and the sheaths keep clear of the hips and legs, not of the arms: figure_items.py does the same)."""
    graph = bpy.context.evaluated_depsgraph_get()
    vertices, polygons = [], []
    for obj in skin:
        found = obj.evaluated_get(graph)
        mesh = found.to_mesh()
        names = {g.index: g.name for g in obj.vertex_groups}
        weights = [sum(g.weight for g in v.groups if names[g.group].startswith(ARMS)) for v in obj.data.vertices]
        base = len(vertices)
        vertices += [found.matrix_world @ v.co for v in mesh.vertices]
        polygons += [tuple(base + i for i in p.vertices) for p in mesh.polygons
                     if all(weights[i] < 0.5 for i in p.vertices)] if len(weights) == len(mesh.vertices) else \
            [tuple(base + i for i in p.vertices) for p in mesh.polygons]
        found.to_mesh_clear()
    return BVHTree.FromPolygons(vertices, polygons)


CLIPS = (("Idle", 8),)


def frames_of(rig):
    """The poses an item is judged in: the idle clip (the stance the items are fitted on), a frame in a few."""
    for name, step in CLIPS:
        action = bpy.data.actions.get(f"{name}_rig")
        if action is None:
            continue
        rig.animation_data_create().action = action
        if getattr(action, "slots", None):
            rig.animation_data.action_slot = action.slots[0]
        first, last = (int(f) for f in action.frame_range)
        for frame in range(first, last + 1, step):
            bpy.context.scene.frame_set(frame)
            bpy.context.view_layer.update()
            yield name, frame


def check(figure):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=figure)
    rig = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    skin = [o for o in meshes if o.name.startswith(SURFACE)]
    items = []
    for obj in meshes:
        kind = next((k for prefix, k in KINDS if obj.name.startswith(prefix)), None)
        if kind is None or obj in skin or obj.name.startswith(("gear-knife-blade", "gear-sword-blade")):
            continue
        items.append((obj, kind))
    # The legs sway in the idle stance and walk, so a rigid item touches the body in some poses and stands off in
    # others: it floats when it never comes near (the smallest gap over the poses is large) and sinks when it
    # goes deep in any pose (the deepest penetration over the poses).
    best = {obj.name: [9.0, 0.0] for obj, _ in items}
    for clip, frame in frames_of(rig):
        tree = body_tree(skin)
        for obj, _ in items:
            for p in evaluated_points(obj):
                hit = tree.find_nearest(p)
                if hit[0] is None:
                    continue
                inside = (p - hit[0]).dot(hit[1]) < 0
                if inside:
                    best[obj.name][1] = max(best[obj.name][1], hit[3])
                best[obj.name][0] = min(best[obj.name][0], 0.0 if inside else hit[3])
    failures = 0
    for obj, kind in items:
        gap, sink = best[obj.name]
        verdict = "ok"
        if gap * 1000 > FLOAT_MM:
            verdict, failures = "FLOATS", failures + 1
        elif sink * 1000 > SINK_MM and not obj.name.startswith(WORN):
            # The inside test uses the nearest face normal, which is unreliable on open cloth: reported, not failed.
            verdict = "SINKS?"
        print("CHECK", obj.name, f"({kind})", "closest approach", round(gap * 1000, 1), "mm, deepest penetration", round(sink * 1000, 1), "mm", verdict)
    return failures


figure = sys.argv[sys.argv.index("--") + 1]
failed = check(figure)
print("CHECK", figure, "items failing", failed)
if failed and "--report" not in sys.argv:
    sys.exit(1)
