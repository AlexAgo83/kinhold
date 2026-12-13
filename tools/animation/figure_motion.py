"""Fit the rigid gear to the moving figure: the pack against the back, the swing bones that keep the
scabbards off the legs and the cloak pressed under the pack worn over it. Used by figure_items.py."""

import bpy
from math import radians
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

GAITS = {"Walk", "Run", "Sprint", "CarryWalk"}
CORE = GAITS | {"Idle", "Talk", "FoldArms", "Nod", "ShakeHead", "HoldTorch", "HoldLantern",
                "Drink", "Interact", "OpenChest", "PickUp"}


def sample_frames(action):
    start, end = (int(f) for f in action.frame_range)
    return range(start, end + 1, 1 if action.name in GAITS else 4)


def idle(rig):
    action = bpy.data.actions["Idle"]
    rig.animation_data.action = action
    rig.animation_data.action_slot = action.slots[0]
    bpy.context.scene.frame_set(int(action.frame_range[0]))
    bpy.context.view_layer.update()


def add_swing_bone(rig, name, pivot):
    """A bone under the hips whose head is at `pivot` in the idle pose."""
    idle(rig)
    hips = rig.pose.bones["hips"]
    head = rig.data.bones["hips"].matrix_local @ hips.matrix.inverted() @ rig.matrix_world.inverted() @ pivot
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    bone = rig.data.edit_bones.new(name)
    bone.head, bone.tail = head, head + Vector((0, 0, 0.1))
    bone.parent = rig.data.edit_bones["hips"]
    bpy.ops.object.mode_set(mode="OBJECT")
    rig.pose.bones[name].rotation_mode = "QUATERNION"
    idle(rig)


def swing_clear(rig, swings, body_tree, loops, margin=0.006):
    """Key each (bone, rigid items, world axis, world outward direction, both in the idle pose) swing,
    per sampled frame of every clip, with the least turn about its axis, sliding 1.5 mm out for every
    2 degrees, that keeps the items `margin` off the body. The turns are eased across the frames as the
    cloak's kick is, and close on themselves in the looping clips. Every clip is keyed, so none keeps
    the turn of the clip played before it."""
    scene = bpy.context.scene
    idle(rig)
    found = []
    for name, items, axis, outward in swings:
        bone = rig.pose.bones[name]
        bone.matrix_basis = Matrix()
        bpy.context.view_layer.update()
        rest = rig.matrix_world @ bone.matrix
        pivot = rest.translation

        def turn(degrees, rest=rest, pivot=pivot, axis=axis, outward=outward):
            """The bone's own transform for this turn: the same in every pose, as it moves with the hips."""
            world = Matrix.Translation(outward * 0.00075 * degrees) @ Matrix.Translation(pivot) \
                @ Matrix.Rotation(radians(degrees), 4, axis) @ Matrix.Translation(-pivot)
            return rest.inverted() @ world @ rest

        shapes = [([v.co.copy() for v in o.data.vertices], [tuple(f.vertices) for f in o.data.polygons]) for o in items]
        found.append((bone, items, turn, shapes))
    for action in [a for a in bpy.data.actions if a.slots]:
        rig.animation_data.action = action
        rig.animation_data.action_slot = action.slots[0]
        frames = list(sample_frames(action))
        looped = action.name in loops
        if looped and frames[-1] != int(action.frame_range[1]):
            frames.append(int(action.frame_range[1]))
        amounts = {bone.name: [] for bone, *_ in found}
        for frame in frames:
            for bone, *_ in found:
                bone.matrix_basis = Matrix()
            scene.frame_set(frame)
            bpy.context.view_layer.update()
            surface = body_tree()
            for bone, items, turn, shapes in found:
                world = rig.matrix_world @ bone.matrix
                placed = [(o.matrix_world.copy(), verts, faces) for o, (verts, faces) in zip(items, shapes)]
                for step in range(31):
                    swing = world @ turn(2 * step) @ world.inverted()
                    near = any(surface.find_nearest(swing @ own @ v, margin)[0] is not None
                               for own, verts, _ in placed for v in verts)
                    if not near and not any(surface.overlap(BVHTree.FromPolygons([swing @ own @ v for v in verts], faces))
                                            for own, verts, faces in placed):
                        break
                amounts[bone.name].append(step * 2)
        for bone, _, turn, _ in found:
            turns = amounts[bone.name]
            eased = [max(turns[j] * (1 - 0.2 * abs(j - i)) for j in range(max(i - 3, 0), min(i + 4, len(frames))))
                     for i in range(len(frames))]
            if looped:
                eased[0] = eased[-1] = max(eased[0], eased[-1])
            for frame, degrees in zip(frames, eased):
                bone.matrix_basis = turn(degrees)
                bone.keyframe_insert("location", frame=frame)
                bone.keyframe_insert("rotation_quaternion", frame=frame)
            if any(turns):
                print(f"CHECK {bone.name} swing {action.name}: up to {max(turns)} degrees", flush=True)
    for bone, *_ in found:
        bone.matrix_basis = Matrix()
    idle(rig)


def press_under(cloth, rig, bag, around=(), gap=0.012, reach=0.1):
    """Move the cloth behind the bag's back panel to just in front of it, easing back to the idle drape
    within `reach` of the panel's outline, and never closer than `gap` over the rigid items `around`;
    each moved vertex keeps its weights."""
    idle(rig)
    world = rig.matrix_world
    skin = {b.name: world @ b.matrix @ rig.data.bones[b.name].matrix_local.inverted() @ world.inverted()
            for b in rig.pose.bones}
    frame = bag.matrix_world.copy()
    shape = BVHTree.FromPolygons([v.co.copy() for v in bag.data.vertices], [tuple(f.vertices) for f in bag.data.polygons])
    xs, zs = ([v.co[i] for v in bag.data.vertices] for i in (0, 2))
    under = [(frame.inverted() @ o.matrix_world, o.data) for o in around]
    under = BVHTree.FromPolygons([place @ v.co for place, data in under for v in data.vertices],
                                 [tuple(i + sum(len(d.vertices) for _, d in under[:k]) for i in f.vertices)
                                  for k, (_, data) in enumerate(under) for f in data.polygons]) if under else None
    names = {g.index: g.name for g in cloth.vertex_groups}
    place = cloth.matrix_world.copy()
    moved = 0
    for v in cloth.data.vertices:
        weights = {names[g.group]: g.weight for g in v.groups if g.weight > 0 and names[g.group] in skin}
        total = sum(weights.values())
        if not total:
            continue
        blend = Matrix(((0, 0, 0, 0),) * 4)
        for name, w in weights.items():
            blend = blend + skin[name] * (w / total)
        # In the bag's frame: +Z up its height, +Y away from the back it is worn on.
        own = frame.inverted() @ (blend @ (place @ v.co))
        x, z = min(max(own.x, min(xs) + 0.005), max(xs) - 0.005), min(max(own.z, min(zs) + 0.005), max(zs) - 0.005)
        # The bag is narrower below its blanket roll: come in toward its middle until the panel is met.
        for _ in range(12):
            hit = shape.ray_cast(Vector((x, -1, z)), Vector((0, 1, 0)))[0]
            if hit:
                break
            x *= 0.85
        # Above the pack the straps hold the cloak to the shoulders. Its sides ease out from 3 cm past
        # the outline, so the coarse cloth does not cut the corners; below, it stays tucked for a row of
        # the cloth and falls free again within 10 cm, clear of the seat the legs swing back into.
        out = max(max(abs(own.x - x) - 0.03, 0) / reach, max(z - own.z - 0.05, 0) / 0.05)
        if hit is None or out >= 1:
            continue
        # The panel bends toward the back at its sides and ends under the blanket roll: the coarse cloth
        # spans those edges, so it keeps clear of the nearest point of the bag within 5 cm.
        panel = min(found.y for dx in range(-5, 6) for dz in (-0.05, 0, 0.05)
                    if (found := shape.ray_cast(Vector((x + dx / 100, -1, z + dz)), Vector((0, 1, 0)))[0]))
        if own.y <= panel - gap:
            continue
        own.y += (panel - gap - own.y) * (1 - out * out * (3 - 2 * out))
        if under:
            # Over the knife the cloth stays out on it, as the drape had it.
            over = [found.y for dx in (-0.05, 0, 0.05) for dz in (-0.05, 0, 0.05)
                    if (found := under.ray_cast(Vector((own.x + dx, 1, own.z + dz)), Vector((0, -1, 0)))[0])]
            own.y = max([own.y, *(y + gap for y in over)])
        v.co = place.inverted() @ (blend.inverted() @ (frame @ own))
        moved += 1
    cloth.data.update()
    return moved


def fit_pack(rig, bag, tunic):
    """Fit the rigid bag against the back over the same poses used to validate the finished rig."""
    idle(rig)
    chest = rig.pose.bones["chest"]
    rest = (rig.matrix_world @ chest.matrix).inverted()
    scene = bpy.context.scene
    points = [v.co.copy() for v in bag.data.vertices]
    faces = [tuple(p.vertices) for p in bag.data.polygons]
    start = bag.matrix_world.copy()
    samples = []
    for name in sorted(CORE):
        action = bpy.data.actions[name]
        rig.animation_data.action = action
        rig.animation_data.action_slot = action.slots[0]
        for frame in sample_frames(action):
            scene.frame_set(frame)
            samples.append((world_tree(tunic)[0], rig.matrix_world @ chest.matrix @ rest, f"{name}@{frame}"))
    idle(rig)
    # The side worn against the back: the closest tilt brings all of it in, not only its middle.
    panel = [p for p in points if p.y < 0.04]
    candidates = []
    for tilt in (0, -0.08, 0.08, -0.17, 0.17, -0.32, 0.32):
        angle = start @ Matrix.Rotation(tilt, 4, "X")
        last_clear = None
        for step in range(50):
            setback = 0.136 - step * 0.004
            placed = Matrix.Translation((0, setback, 0)) @ angle
            held = next((label for surface, change, label in samples
                         if surface.overlap(BVHTree.FromPolygons([(change @ placed) @ p for p in points], faces))), None)
            if held:
                break
            last_clear = (sum((placed @ p).y for p in panel) / len(panel), abs(tilt), placed)
        if last_clear:
            candidates.append((*last_clear, held))
    fit = min(candidates, key=lambda fit: fit[:2])
    print(f"pack tilted {fit[1]:.2f} rad, back panel at {fit[0]:.3f} m, held off by {fit[3]}")
    return fit[2]


def world_tree(obj):
    graph = bpy.context.evaluated_depsgraph_get()
    found = obj.evaluated_get(graph)
    mesh = found.to_mesh()
    verts = [found.matrix_world @ v.co for v in mesh.vertices]
    polygons = [tuple(p.vertices) for p in mesh.polygons]
    found.to_mesh_clear()
    return BVHTree.FromPolygons(verts, polygons), verts, polygons
