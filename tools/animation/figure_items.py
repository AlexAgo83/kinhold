"""Model the carried items in Blender and put them on a figure.

Every item is modelled in figure_item_models.py, low poly with flat colours; none is sourced.
build_quaternius.py calls `hang_weapons` before it shapes the cloak, which drapes over the sheaths and
moves with them near them (`follow_sheaths`), and `hang_gear` after, so the game's ground models, the
sheet and the icons (render_item_icons.py) all come from the same meshes:
- `gear-<kind>@<place>`: the sheathed sword or knife (sheath and hilt) at each place it can hang, the left
  hip (a right-hand weapon), the right hip (a left-hand one) and the back of the belt (the tool slot).
  Scabbards and the belt knife hang rigidly from the pelvis, as close to the body as the clothes
  allow through the core clips;
  `gear-<kind>-hilt@<place>` is its hilt, hidden while the blade is drawn.
- `gear-<kind>-blade@hand.<side>`: the drawn blade, rigid in each hand's grip, hidden until combat draws it.
- `garment-helmet` on the head bone; `garment-pack@cloak` on the back, hidden while the cloak is worn,
  and `garment-pack+cloak`, moving rigidly with the cloak it rests on, shown only then.
- `item-<kind>`: a rigid copy of each item at the origin, for the ground and the icons.
"""

import bmesh
import bpy
from math import atan, radians
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

from figure_item_models import Mesh, WEAPONS, bandages, blade_mesh, helmet, pack, rations, sheathed, whole
from garment_cloth import attach, posed_collider

GAITS = {"Walk", "Run", "Sprint", "CarryWalk"}
CORE = GAITS | {"Idle", "Talk", "FoldArms", "Nod", "ShakeHead", "HoldTorch", "HoldLantern",
                "Drink", "Interact", "OpenChest", "PickUp"}

CLOAK_PACK_GAP = 0.015


def sample_frames(action):
    start, end = (int(f) for f in action.frame_range)
    return range(start, end + 1, 1 if action.name in GAITS else 4)


def socket(rig, bone, name, world):
    """An empty on the bone, placed in the rest pose."""
    empty = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(empty)
    hang(empty, rig, bone, world)
    return empty


def hang(obj, rig, bone, world):
    obj.parent = rig
    obj.parent_type = "BONE"
    obj.parent_bone = bone
    bpy.context.view_layer.update()
    obj.matrix_world = world


def points(obj):
    graph = bpy.context.evaluated_depsgraph_get()
    found = obj.evaluated_get(graph)
    mesh = found.to_mesh()
    result = [found.matrix_world @ v.co for v in mesh.vertices]
    found.to_mesh_clear()
    return result


def bounds(objects, keep=lambda p: True):
    found = [p for o in objects for p in points(o) if keep(p)]
    return Vector(min(p[i] for p in found) for i in range(3)), Vector(max(p[i] for p in found) for i in range(3))


def idle(rig):
    action = bpy.data.actions["Idle"]
    rig.animation_data.action = action
    rig.animation_data.action_slot = action.slots[0]
    bpy.context.scene.frame_set(int(action.frame_range[0]))
    bpy.context.view_layer.update()


def skin_like(obj, rig, sources, rigid=False):
    """Give each vertex the weights of the nearest source vertex in the current pose, move it back to
    the rest pose and bind it, so it deforms like the surface it lies on. A rigid object takes the
    average of those weights on every vertex, so it moves with that surface without bending."""
    graph = bpy.context.evaluated_depsgraph_get()
    found = []
    for source in sources:
        evaluated = source.evaluated_get(graph)
        mesh = evaluated.to_mesh()
        names = {g.index: g.name for g in source.vertex_groups}
        for posed, v in zip(mesh.vertices, source.data.vertices):
            groups = {names[g.group]: g.weight for g in v.groups if g.weight > 0.01 and names[g.group] in rig.pose.bones}
            if groups:
                found.append((evaluated.matrix_world @ posed.co, groups))
        evaluated.to_mesh_clear()
    tree = KDTree(len(found))
    for i, (p, _) in enumerate(found):
        tree.insert(p, i)
    tree.balance()
    world = rig.matrix_world
    skin = {b.name: world @ b.matrix @ rig.data.bones[b.name].matrix_local.inverted() @ world.inverted()
            for b in rig.pose.bones}
    obj.vertex_groups.clear()
    place = obj.matrix_world.copy()
    nearest = [found[tree.find(place @ v.co)[1]][1] for v in obj.data.vertices]
    if rigid:
        mean = {}
        for groups in nearest:
            for name, w in groups.items():
                mean[name] = mean.get(name, 0) + w
        nearest = [mean] * len(nearest)
    for index, v in enumerate(obj.data.vertices):
        p = place @ v.co
        own = dict(sorted(nearest[index].items(), key=lambda item: -item[1])[:4])
        total = sum(own.values())
        blend = Matrix(((0, 0, 0, 0),) * 4)
        for name, w in own.items():
            blend = blend + skin[name] * (w / total)
            group = obj.vertex_groups.get(name) or obj.vertex_groups.new(name=name)
            group.add([index], w / total, "REPLACE")
        v.co = place.inverted() @ (blend.inverted() @ p)
    attach(obj, rig)


def hang_weapons(rig, body_meshes):
    """Place the sockets and the sheathed weapons on the idle figure (facing -Y, its left at +X). Returns
    the sheaths, for the cloak to drape over and follow."""
    idle(rig)

    def at(name):
        return rig.matrix_world @ rig.pose.bones[name].head

    hips = at("hips")
    belt = hips.z + 0.02
    # Long sleeves hang beside the hips: the sheaths keep clear of the hips and legs, not of the arms.
    arms = ("upperarm", "forearm", "lowerarm", "hand", "thumb", "index", "middle", "ring", "pinky")
    keep = []
    for o in body_meshes:
        names = {g.index: g.name for g in o.vertex_groups}
        for v in o.data.vertices:
            keep.append(sum(g.weight for g in v.groups if names[g.group].startswith(arms)) < 0.5)

    def body_tree():
        body = posed_collider(body_meshes)
        mesh = bmesh.new()
        mesh.from_mesh(body.data)
        mesh.verts.ensure_lookup_table()
        bmesh.ops.delete(mesh, geom=[v for v, kept in zip(mesh.verts, keep) if not kept], context="VERTS")
        mesh.to_mesh(body.data)
        mesh.free()
        tree = BVHTree.FromObject(body, bpy.context.evaluated_depsgraph_get())
        bpy.data.objects.remove(body, do_unlink=True)
        return tree

    # Fit the whole rigid weapon in the pelvis' frame across the core clips.
    samples = []
    for clip, step in (("Idle", 8), ("Walk", 6), ("Run", 4), ("Sprint", 4), ("CarryWalk", 8), ("Nod", 8),
                       ("OpenChest", 4), ("Interact", 8), ("PickUp", 4), ("Drink", 8)):
        action = bpy.data.actions[clip]
        rig.animation_data.action = action
        rig.animation_data.action_slot = action.slots[0]
        first, last = (int(f) for f in action.frame_range)
        for frame in range(first, last + 1, step):
            bpy.context.scene.frame_set(frame)
            bpy.context.view_layer.update()
            samples.append((body_tree(), rig.matrix_world @ rig.pose.bones["hips"].matrix))
    idle(rig)
    resting = rig.matrix_world @ rig.pose.bones["hips"].matrix

    def clear_of_body(kind, place, start, outward):
        """Bring the sheathed weapon in from 40 cm out along `outward` and keep the last place where it
        stays 8 mm off the clothes in every sampled pose. Coming from outside, it cannot end up buried."""
        parts = sheathed(kind, f"probe-{place}", Matrix())
        shapes = [(o.matrix_world.copy(), [v.co.copy() for v in o.data.vertices],
                   [tuple(f.vertices) for f in o.data.polygons])
                  for o in parts]
        for o in parts:
            bpy.data.objects.remove(o, do_unlink=True)
        clear = None
        for step in range(100):
            where = Matrix.Translation(outward * (0.4 - 0.004 * step)) @ start
            close = False
            for surface, hips_now in samples:
                pelvis = hips_now @ resting.inverted()
                for own, verts, faces in shapes:
                    pose = pelvis @ where @ own
                    placed = [pose @ v for v in verts]
                    if any(surface.find_nearest(p, 0.008)[0] is not None for p in placed) \
                            or surface.overlap(BVHTree.FromPolygons(placed, faces)):
                        close = True
                        break
                if close:
                    break
            if close:
                break
            clear = where
        if clear is None:
            raise ValueError(f"no room for the {kind} at {place}")
        return clear

    places = {}
    # Scabbards hang at the hip, the tip swept back so the hilt sits forward of the hanging arm, the flat
    # against the thigh, as close as the clothes allow: the idle stance sets one leg out further.
    # The idle stance holds the right forearm further forward: the right hilt leans further out of its way.
    for name, sign, lean in (("hip.L", 1, 18), ("hip.R", -1, 28)):
        start = Matrix.Translation((sign * 0.1, hips.y - 0.02, belt - 0.01)) \
            @ Matrix.Rotation(radians(-3 * sign), 4, "Y") @ Matrix.Rotation(radians(lean), 4, "X")
        places[name] = clear_of_body("sword", name, start, Vector((sign, 0, 0)))
    # The tool knife lies across the back of the belt, its flat against the back, the grip to the right hand.
    start = Matrix.Translation((-0.02, hips.y, belt + 0.01)) \
        @ Matrix.Rotation(radians(-80), 4, "Y") @ Matrix.Rotation(radians(90), 4, "Z")
    places["belt"] = clear_of_body("knife", "belt", start, Vector((0, 1, 0)))
    sheaths = []
    for place, where in places.items():
        for kind in ("sword", "knife") if place != "belt" else ("knife",):
            body, hilt = sheathed(kind, place, where)
            hang(hilt, rig, "hips", hilt.matrix_world.copy())
            hang(body, rig, "hips", body.matrix_world.copy())
            sheaths += [body, hilt]
    # A drawn blade sits in the palm, its tip toward the thumb, set from the rest pose (arms out, palms down).
    rig.animation_data.action = None
    rig.data.pose_position = "REST"
    bpy.context.view_layer.update()
    for side_name, sign in (("R", -1), ("L", 1)):
        hand = rig.matrix_world @ rig.data.bones[f"hand.{side_name}"].matrix_local
        grip = Matrix.Translation(hand.translation + Vector((sign * 0.05, 0, -0.025))) \
            @ Matrix.Rotation(radians(-90), 4, "X")
        socket(rig, f"hand.{side_name}", f"socket-hand.{side_name}", grip)
        for kind, (blade, guard, grip_size, _) in WEAPONS.items():
            drawn, _ = blade_mesh(f"gear-{kind}-blade@hand.{side_name}", blade, guard, grip_size)
            hang(drawn, rig, f"hand.{side_name}", grip)
    rig.data.pose_position = "POSE"
    for kind in WEAPONS:
        whole(kind)
    rations()
    bandages()
    return sheaths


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
            samples.append((world_tree(tunic)[0], rig.matrix_world @ chest.matrix @ rest))
    idle(rig)
    candidates = []
    for tilt in (0, -0.17, 0.17, -0.32, 0.32):
        angle = start @ Matrix.Rotation(tilt, 4, "X")
        last_clear = None
        for step in range(35):
            setback = 0.136 - step * 0.004
            placed = Matrix.Translation((0, setback, 0)) @ angle
            if any(surface.overlap(BVHTree.FromPolygons([(change @ placed) @ p for p in points], faces))
                   for surface, change in samples):
                break
            last_clear = (setback, abs(tilt), placed)
        if last_clear:
            candidates.append(last_clear)
    return min(candidates, key=lambda fit: fit[:2])[2]



def pack_straps(rig, bag, body, shoulder, middle):
    """Fit the straps over the torso in the same pose used to place the pack."""
    straps = Mesh()
    torso = [p for obj in body for p in points(obj)]
    for x in (-0.105, 0.105):
        side = [p for p in torso if abs(p.x - x) < 0.035]

        def edges(z):
            ys = [p.y for p in side if abs(p.z - z) < 0.035]
            return min(ys), max(ys)

        front, back = edges(shoulder - 0.035)
        lower, _ = edges(middle + 0.035)
        place = bag.matrix_world
        path = [
            place @ Vector((x, 0.042, 0.14)),
            Vector((x, back + 0.012, shoulder - 0.035)),
            Vector((x, (front + back) / 2, shoulder + 0.027)),
            Vector((x, front - 0.017, shoulder - 0.035)),
            Vector((x, lower - 0.015, middle + 0.035)),
        ]
        ribbon = [[straps.bm.verts.new(p + Vector((offset, 0, 0))) for offset in (-0.017, 0.017)] for p in path]
        faces = [straps.bm.faces.new((a[0], a[1], b[1], b[0])) for a, b in zip(ribbon, ribbon[1:])]
        straps._paint([v for pair in ribbon for v in pair], "leather")
        bmesh.ops.solidify(straps.bm, geom=[*{e for f in faces for e in f.edges}, *faces], thickness=0.003)
    obj = straps.object("garment-pack@cloak@straps")
    skin_like(obj, rig, body)



def hang_gear(rig, head_meshes, body_meshes, cloak):
    """Put the helmet on the head and the pack on the back, on the body and over the cloak."""
    idle(rig)

    def at(name):
        return rig.matrix_world @ rig.pose.bones[name].head

    head_low, head_high = bounds(head_meshes, lambda p: p.z > at("neck").z + 0.03)
    size = head_high - head_low
    cap = helmet(size)
    centre = (head_low + head_high) / 2
    # The rim sits at the brow, above the ears.
    hang(cap, rig, "head", Matrix.Translation((centre.x, centre.y, centre.z + size.z * 0.16)))

    shoulder = at("neck").z - 0.025
    top = shoulder - 0.115
    middle = top - 0.18
    for name, under in (("garment-pack@cloak", body_meshes), ("garment-pack+cloak", [*body_meshes, cloak])):
        # The pack leans along the back it rests on, touching its farthest points.
        outline = {}
        # The shoulders and sleeves sit farther back than the spine in the idle stance.
        width = 0.075 if under is body_meshes else 0.15
        centre = at("chest").x if under is body_meshes else 0
        for p in (p for o in under for p in points(o)):
            if abs(p.x - centre) < width and top - 0.36 < p.z < top:
                band = round(p.z * 50)
                outline[band] = max(outline.get(band, -1), p.y)
        (z0, y0), (z1, y1) = ((b / 50, outline[b]) for b in (min(outline), max(outline)))
        lean = (y0 - y1) / (z1 - z0)
        rest = max(y - (y1 + lean * (z1 - b / 50)) for b, y in outline.items())
        back = Matrix.Translation((0, y1 + lean * (z1 - middle) + rest, middle)) @ Matrix.Rotation(atan(lean), 4, "X")

        def place(gap):
            bag = pack(name)
            bag.matrix_world = Matrix.Translation((0, gap, 0)) @ back
            bpy.context.view_layer.update()
            return bag

        # Mount the contoured back against the chest, or follow the cloth when the pack sits over it.
        if under is body_meshes:
            bag = place(0.004)
            hang(bag, rig, "chest", fit_pack(rig, bag, body_meshes[0]))
            pack_straps(rig, bag, body_meshes, shoulder, middle)
        else:
            # Over the cloak, sit as close as the cloth allows in the worst pose of the core clips.
            # The cloth near the pack is reshaped afterwards to follow it, so the gap is the closest
            # one the build's crossing check accepts in every clip, not the closest clear idle fit.
            bag = place(CLOAK_PACK_GAP)
            skin_like(bag, rig, [cloak], rigid=True)
    pack("item-pack")
    rig.animation_data.action = None
    return {"helmet": cap, "pack": bpy.data.objects["garment-pack@cloak"],
            "pack+cloak": bpy.data.objects["garment-pack+cloak"]}


def world_tree(obj):
    graph = bpy.context.evaluated_depsgraph_get()
    found = obj.evaluated_get(graph)
    mesh = found.to_mesh()
    verts = [found.matrix_world @ v.co for v in mesh.vertices]
    polygons = [tuple(p.vertices) for p in mesh.polygons]
    found.to_mesh_clear()
    return BVHTree.FromPolygons(verts, polygons), verts, polygons


def clearance(rig, clips, pairs):
    """List crossing surfaces on every gait frame and every fourth frame of the other clips."""
    crossings = {}
    scene = bpy.context.scene
    for clip in clips:
        action = bpy.data.actions[clip]
        rig.animation_data.action = action
        rig.animation_data.action_slot = action.slots[0]
        for frame in sample_frames(action):
            scene.frame_set(frame)
            trees = {}
            for item, others in pairs:
                for other in others:
                    for o in (item, other):
                        if o.name not in trees:
                            trees[o.name] = world_tree(o)
                    hits = trees[item.name][0].overlap(trees[other.name][0])
                    if hits:
                        _, verts, polygons = trees[item.name]
                        where = sum((verts[i] for i in polygons[hits[0][0]]), Vector()) / len(polygons[hits[0][0]])
                        crossings.setdefault((item.name, other.name), []).append(
                            f"{clip}@{frame}({where.x:.2f},{where.y:.2f},{where.z:.2f})")
    rig.animation_data.action = None
    return crossings


def padded(objects, margin=0.08):
    """Copies of rigid items, finely cut and swollen by `margin`, for the cloak to drape over: it rests
    on their vertices, so a sparse thin sheath would let its faces through between them."""
    copies = []
    for obj in objects:
        graph = bpy.context.evaluated_depsgraph_get()
        posed = bpy.data.meshes.new_from_object(obj.evaluated_get(graph), depsgraph=graph)
        posed.transform(obj.matrix_world)
        mesh = bmesh.new()
        mesh.from_mesh(posed)
        bpy.data.meshes.remove(posed)
        bmesh.ops.subdivide_edges(mesh, edges=mesh.edges[:], cuts=4, use_grid_fill=True)
        mesh.normal_update()
        for v in mesh.verts:
            v.co += v.normal * margin
        data = bpy.data.meshes.new(f"{obj.name}-padded")
        mesh.to_mesh(data)
        mesh.free()
        copy = bpy.data.objects.new(data.name, data)
        bpy.context.scene.collection.objects.link(copy)
        copies.append(copy)
    return copies

def report_crossings(crossings, sheaths):
    """Print every crossing by clip and return those refused: the core clips' crossings, less the ones
    listed below."""
    # The clips where a carried item must never cross the figure: standing, walking, running and the
    # everyday actions. Sitting, kneeling, crouching, falling and fighting bend the clothes into each
    # other too; their crossings are listed, not refused.
    # A hanging hand brushes the hilt at its hip, as it would in life: sheaths against the tunic, whose
    # sleeves end at the hands, are listed, not refused. The legs and the cloak must stay clear.
    brushed = {(o.name, "garment-tunic") for o in sheaths}
    refused = {pair: [f for f in frames if f.split("@")[0] in
                      (GAITS if pair[0] == "garment-cloak" else CORE)]
               for pair, frames in crossings.items() if pair not in brushed}
    refused = {pair: frames for pair, frames in refused.items() if frames}
    for (item, other), frames in sorted(refused.items()):
        print("REFUSED", item, other, len(frames), " ".join(frames[:6]))
    for (item, other), frames in sorted(crossings.items()):
        clips = {}
        for frame in frames:
            clips[frame.split("@")[0]] = clips.get(frame.split("@")[0], 0) + 1
        print("CROSS", item, other, " ".join(f"{c}:{n}" for c, n in sorted(clips.items())),
              next((f for f in frames if f.startswith("Idle@")), frames[0]))
    return refused


def follow_sheaths(cloth, rig, sheaths, reach=0.2):
    """Blend the cloth's weights with nearby gear while retaining the idle drape."""
    idle(rig)
    world = rig.matrix_world
    skin = {b.name: world @ b.matrix @ rig.data.bones[b.name].matrix_local.inverted() @ world.inverted()
            for b in rig.pose.bones}
    graph = bpy.context.evaluated_depsgraph_get()
    found = []
    for sheath in sheaths:
        names = {g.index: g.name for g in sheath.vertex_groups}
        evaluated = sheath.evaluated_get(graph)
        mesh = evaluated.to_mesh()
        for posed, v in zip(mesh.vertices, sheath.data.vertices):
            groups = {names[g.group]: g.weight for g in v.groups if g.weight > 0} or {sheath.parent_bone: 1.0}
            found.append((evaluated.matrix_world @ posed.co, groups))
        evaluated.to_mesh_clear()
    tree = KDTree(len(found))
    for i, (point, _) in enumerate(found):
        tree.insert(point, i)
    tree.balance()
    names = {g.index: g.name for g in cloth.vertex_groups}
    place = cloth.matrix_world.copy()

    def blend(weights):
        out = Matrix(((0, 0, 0, 0),) * 4)
        for name, w in weights.items():
            out = out + skin[name] * w
        return out

    moved = 0
    for v in cloth.data.vertices:
        old = {names[g.group]: g.weight for g in v.groups if g.weight > 0 and names[g.group] in skin}
        total = sum(old.values())
        if not total:
            continue
        old = {name: w / total for name, w in old.items()}
        posed = blend(old) @ (place @ v.co)
        _, index, distance = tree.find(posed)
        if distance >= reach:
            continue
        share = (1 - distance / reach) ** 0.25
        new = {name: w * (1 - share) for name, w in old.items()}
        for name, w in found[index][1].items():
            new[name] = new.get(name, 0) + w * share
        strongest = sorted(new, key=new.get, reverse=True)[:4]
        total = sum(new[name] for name in strongest)
        new = {name: new[name] / total for name in strongest}
        for g in list(v.groups):
            cloth.vertex_groups[g.group].remove([v.index])
        for name, w in new.items():
            (cloth.vertex_groups.get(name) or cloth.vertex_groups.new(name=name)).add([v.index], w, "REPLACE")
        v.co = place.inverted() @ (blend(new).inverted() @ posed)
        moved += 1
    cloth.data.update()
    return moved

