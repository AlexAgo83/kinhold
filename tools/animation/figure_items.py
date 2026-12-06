"""Model the carried items in Blender and put them on a figure.

Every item is modelled in figure_item_models.py, low poly with flat colours; none is sourced.
build_quaternius.py calls `hang_weapons` before it shapes the cloak, which drapes over the sheaths and
moves with them near them (`follow_sheaths`), and `hang_gear` after, so the game's ground models, the
sheet and the icons (render_item_icons.py) all come from the same meshes:
- `gear-<kind>@<place>`: the sheathed sword or knife (sheath and hilt) at each place it can hang, the left
  hip (a right-hand weapon), the right hip (a left-hand one) and the back of the belt (the tool slot).
  Scabbards hang from the pelvis, their lower part swinging with the thigh, the belt knife from the
  pelvis alone, placed as close to the body as the clothes allow through the core clips;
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

from figure_item_models import WEAPONS, bandages, blade_mesh, helmet, pack, rations, sheathed, whole
from garment_cloth import attach, posed_collider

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


SWING = 0.5


def swing(local, length):
    """The thigh's share of a sheath vertex, from none at the throat to SWING at the tip (toward -Z)."""
    return SWING * min(1.0, max(0.0, -local.z / length))


def swing_with(sheath, rig, thigh, length):
    """Skin a sheath placed in the idle pose to the pelvis and `thigh` by `swing`, keeping its place."""
    world = rig.matrix_world
    skin = {b: world @ rig.pose.bones[b].matrix @ rig.data.bones[b].matrix_local.inverted() @ world.inverted()
            for b in ("hips", thigh)}
    place = sheath.matrix_world.copy()
    groups = {b: sheath.vertex_groups.new(name=b) for b in skin}
    shares = [swing(v.co, length) for v in sheath.data.vertices]
    for v, w in zip(sheath.data.vertices, shares):
        groups["hips"].add([v.index], 1 - w, "REPLACE")
        groups[thigh].add([v.index], w, "REPLACE")
        v.co = (skin["hips"] * (1 - w) + skin[thigh] * w).inverted() @ (place @ v.co)
    sheath.matrix_world = Matrix()
    attach(sheath, rig)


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

    # A scabbard hangs from the belt and its lower part swings with the thigh on its side: its throat
    # and hilt move with the pelvis, and the thigh's share grows to SWING at the tip, so the leg carries
    # it along without the hilt flying round the hip joint. The belt knife moves with the pelvis alone.
    # The clothes and those bones through the core clips: each must clear the legs in every one of
    # these poses, not only the first.
    thighs = sorted((b.name for b in rig.pose.bones if b.name.startswith("thigh")),
                    key=lambda name: (rig.matrix_world @ rig.pose.bones[name].head).x)
    carrier = {"hip.R": thighs[0], "hip.L": thighs[-1], "belt": "hips"}
    carriers = set(carrier.values()) | {"hips"}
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
            samples.append((body_tree(), {b: rig.matrix_world @ rig.pose.bones[b].matrix for b in carriers}))
    idle(rig)
    resting = {b: rig.matrix_world @ rig.pose.bones[b].matrix for b in carriers}

    def clear_of_body(kind, place, start, outward, bone):
        """Bring the sheathed weapon in from 40 cm out along `outward` and keep the last place where it
        stays 8 mm off the clothes in every sampled pose. Coming from outside, it cannot end up buried."""
        parts = sheathed(kind, f"probe-{place}", Matrix())
        length = WEAPONS[kind][3][0]
        shapes = [(o.matrix_world.copy(), [v.co.copy() for v in o.data.vertices],
                   [tuple(f.vertices) for f in o.data.polygons],
                   [swing(v.co, length) if o is parts[0] and bone != "hips" else 0 for v in o.data.vertices])
                  for o in parts]
        for o in parts:
            bpy.data.objects.remove(o, do_unlink=True)
        clear = None
        for step in range(100):
            where = Matrix.Translation(outward * (0.4 - 0.004 * step)) @ start
            close = False
            for surface, bones_now in samples:
                pelvis = bones_now["hips"] @ resting["hips"].inverted()
                leg = bones_now[bone] @ resting[bone].inverted()
                for own, verts, faces, shares in shapes:
                    placed = [(pelvis * (1 - w) + leg * w) @ (where @ own @ v) for v, w in zip(verts, shares)]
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
        places[name] = clear_of_body("sword", name, start, Vector((sign, 0, 0)), carrier[name])
    # The tool knife lies across the back of the belt, its flat against the back, the grip to the right hand.
    start = Matrix.Translation((-0.02, hips.y, belt + 0.01)) \
        @ Matrix.Rotation(radians(-80), 4, "Y") @ Matrix.Rotation(radians(90), 4, "Z")
    places["belt"] = clear_of_body("knife", "belt", start, Vector((0, 1, 0)), "hips")
    sheaths = []
    for place, where in places.items():
        for kind in ("sword", "knife") if place != "belt" else ("knife",):
            body, hilt = sheathed(kind, place, where)
            hang(hilt, rig, "hips", hilt.matrix_world.copy())
            if carrier[place] == "hips":
                hang(body, rig, "hips", body.matrix_world.copy())
            else:
                swing_with(body, rig, carrier[place], WEAPONS[kind][3][0])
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

    top = at("neck").z - 0.14
    middle = top - 0.18
    for name, under in (("garment-pack@cloak", body_meshes), ("garment-pack+cloak", [*body_meshes, cloak])):
        # The pack leans along the back it rests on, touching its farthest points.
        outline = {}
        for p in (p for o in under for p in points(o)):
            if abs(p.x) < 0.15 and top - 0.36 < p.z < top:
                band = round(p.z * 50)
                outline[band] = max(outline.get(band, -1), p.y)
        (z0, y0), (z1, y1) = ((b / 50, outline[b]) for b in (min(outline), max(outline)))
        lean = (y0 - y1) / (z1 - z0)
        rest = max(y - (y1 + lean * (z1 - b / 50)) for b, y in outline.items())
        bag = pack(name)
        gap = 0.05 if under is body_meshes else 0.015
        bag.matrix_world = Matrix.Translation((0, y1 + lean * (z1 - middle) + rest + gap, middle)) \
            @ Matrix.Rotation(atan(lean), 4, "X")
        bpy.context.view_layer.update()
        # Bare, it hangs from the chest, standing off enough for the lower back to bend under it; over
        # the cloak it takes the mean weights of the cloth under it.
        if under is body_meshes:
            hang(bag, rig, "chest", bag.matrix_world.copy())
        else:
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


def clearance(rig, clips, pairs, step=4):
    """Every `step`th frame of every clip, list the item and garment pairs whose surfaces cross."""
    crossings = {}
    scene = bpy.context.scene
    for clip in clips:
        action = bpy.data.actions[clip]
        rig.animation_data.action = action
        rig.animation_data.action_slot = action.slots[0]
        first, last = (int(f) for f in action.frame_range)
        for frame in range(first, last + 1, step):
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

def report_crossings(crossings, sheaths, legs):
    """Print every crossing by clip and return those refused: the core clips' crossings, less the ones
    listed below."""
    # The clips where a carried item must never cross the figure: standing, walking, running and the
    # everyday actions. Sitting, kneeling, crouching, falling and fighting bend the clothes into each
    # other too; their crossings are listed, not refused.
    core = {"Idle", "Walk", "Run", "Sprint", "CarryWalk", "Talk", "FoldArms", "Nod", "ShakeHead",
            "HoldTorch", "HoldLantern", "Drink", "Interact", "OpenChest", "PickUp"}
    # A hanging hand brushes the hilt at its hip, as it would in life: sheaths against the tunic, whose
    # sleeves end at the hands, are listed, not refused. The legs and the cloak must stay clear.
    brushed = {(o.name, "garment-tunic") for o in sheaths}
    # The cloak's own swing against the legs is the cloth's, not the items': listed, measured apart.
    brushed |= {("garment-cloak", o.name) for o in legs}
    # The cloak is skinned to the thighs and swings through them in some clips; a scabbard hung from the
    # thigh meets that same swing there. In the clips where the cloak itself crosses the legs, the
    # sheaths' crossings with the cloak are listed, not refused.
    swing = {f.split("@")[0] for (item, _), frames in crossings.items() if item == "garment-cloak" for f in frames}
    refused = {pair: [f for f in frames if f.split("@")[0] in core
                      and not (pair[1] == "garment-cloak" and pair[0].startswith("gear-") and f.split("@")[0] in swing)]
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
    """Let the cloth near the sheaths (and the pack worn over it) move as they do, fading out over
    `reach`: the cloak is skinned to the body under it, while a scabbard swings between pelvis and
    thigh, and they would cross. Each vertex keeps its idle place; only its weights and rest place
    change. Returns the vertices moved."""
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
        for g in list(v.groups):
            cloth.vertex_groups[g.group].remove([v.index])
        for name, w in new.items():
            (cloth.vertex_groups.get(name) or cloth.vertex_groups.new(name=name)).add([v.index], w, "REPLACE")
        v.co = place.inverted() @ (blend(new).inverted() @ posed)
        moved += 1
    cloth.data.update()
    return moved

