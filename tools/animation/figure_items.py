"""Model the carried items in Blender and put them on a figure.

Every item is modelled in figure_item_models.py, low poly with flat colours; none is sourced.
build_quaternius.py calls `hang_weapons` before it shapes the cloak, which drapes over the sheaths and
moves with them near them (`follow_sheaths`), and `hang_gear` after, so the game's ground models, the
sheet and the icons (render_item_icons.py) all come from the same meshes:
- `gear-<kind>@<place>`: the sheathed sword or knife (sheath and hilt) at each place it can hang, the left
  hip (a right-hand weapon), the right hip (a left-hand one) and the back of the belt (the tool slot).
  The belt knife hangs rigidly from the pelvis, as close to the body as the clothes allow through the
  core clips. Each hip's scabbards hang from a `sheath.<side>` bone at the belt, against the thigh in
  the idle stance; the bone swings them out just enough, frame by frame, wherever a clip's legs would
  reach them (`swing_clear`);
  `gear-<kind>-hilt@<place>` is its hilt, hidden while the blade is drawn.
- `gear-<kind>-blade@hand.<side>`: the drawn blade, rigid in each hand's grip, hidden until combat draws it.
- `garment-helmet` on the head bone, sized to the skull; `garment-pack@cloak` on the back, hidden while
  the cloak is worn, and `garment-pack+cloak` in the same place just out from it, shown only then: the
  cloak behind it is pressed in under it (`press_under`).
- `item-<kind>`: a rigid copy of each item at the origin, for the ground and the icons.
"""

import bmesh
import bpy
from math import atan, radians
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

from figure_item_models import Mesh, WEAPONS, belt, blade_mesh, helmet, pack, sheathed, whole
from item_spec import build_item
from figure_motion import CORE, GAITS, add_swing_bone, fit_pack, idle, press_under, sample_frames, swing_clear, \
    world_tree
from garment_cloth import attach, posed_collider


# The pack worn over the cloak sits this much further out than on the bare tunic: the cloth between.
CLOAK_PACK_GAP = 0.02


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


def skin_like(obj, rig, sources, rigid=False, ignore=()):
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
            groups = {names[g.group]: g.weight for g in v.groups if g.weight > 0.01 and names[g.group] in rig.pose.bones
                      and not any(part in names[g.group].lower() for part in ignore)}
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


def hang_weapons(rig, body_meshes, loops=()):
    """Place the sockets and the sheathed weapons on the idle figure (facing -Y, its left at +X). Returns
    the sheaths, for the cloak to drape over and follow. `loops` names the looping clips."""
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
            samples.append((body_tree(), rig.matrix_world @ rig.pose.bones["hips"].matrix, clip))
    idle(rig)
    resting = rig.matrix_world @ rig.pose.bones["hips"].matrix

    def clear_of_body(kind, place, start, outward, clips):
        """Bring the sheathed weapon in from 40 cm out along `outward` and keep the last place where it
        stays 8 mm off the clothes in every sampled pose of these clips. Coming from outside, it cannot
        end up buried."""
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
            for surface, hips_now, clip in samples:
                if clip not in clips:
                    continue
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
    # against the thigh of the idle stance; the idle stance sets one leg out further.
    # The idle stance holds the right forearm further forward: the right hilt leans further out of its way.
    for name, sign, lean in (("hip.L", 1, 18), ("hip.R", -1, 28)):
        start = Matrix.Translation((sign * 0.1, hips.y - 0.02, belt - 0.01)) \
            @ Matrix.Rotation(radians(-3 * sign), 4, "Y") @ Matrix.Rotation(radians(lean), 4, "X")
        places[name] = clear_of_body("sword", name, start, Vector((sign, 0, 0)), {"Idle"})
    # The tool knife lies across the back of the belt, its flat against the back, the grip to the right hand.
    start = Matrix.Translation((-0.02, hips.y, belt + 0.01)) \
        @ Matrix.Rotation(radians(-80), 4, "Y") @ Matrix.Rotation(radians(90), 4, "Z")
    places["belt"] = clear_of_body("knife", "belt", start, Vector((0, 1, 0)), {clip for _, _, clip in samples})
    sheaths = []
    for place, where in places.items():
        parts = [part for kind in (("sword", "knife") if place != "belt" else ("knife",))
                 for part in sheathed(kind, place, where)]
        bone = "hips"
        if place != "belt":
            # A scabbard hangs from its own bone at the top of its hilt, which swings it out of the legs' way.
            bone = f"sheath.{place[-1]}"
            top = max((o.matrix_world @ v.co for o in parts for v in o.data.vertices), key=lambda p: p.z)
            add_swing_bone(rig, bone, Vector((where.translation.x, where.translation.y, top.z)))
        for part in parts:
            hang(part, rig, bone, part.matrix_world.copy())
        sheaths += parts
    # Each swings its tip out about the front-to-back axis through the top of its hilt, and slides out
    # a little with it so the hilt clears the hip too.
    swing_clear(rig, [(f"sheath.{side}", [o for o in sheaths if o.parent_bone == f"sheath.{side}"],
                       Vector((0, -sign, 0)), Vector((sign, 0, 0))) for side, sign in (("L", 1), ("R", -1))],
                body_tree, loops)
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
    [build_item(kind) for kind in ("rations", "bandages")]
    return sheaths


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


# Bones a belt never takes weight from, and how far it stands off the clothes (the hem and the cloth ripple under it).
ARMS = ("arm", "hand", "clavicle", "shoulder", "thumb", "index", "middle", "ring", "pinky", "neck", "head")
BELT_CLEAR = 0.014


def hang_belts(rig, clothes):
    """Fit the rope, leather and pouch belts round the waist over the clothes, in the idle pose, and bind each
    to the clothes it lies on. The waist sits a hand above the hips, over the belt knife's row."""
    idle(rig)
    waist = (rig.matrix_world @ rig.pose.bones["hips"].head).z + 0.06
    # Only the torso: sleeves hanging near the hips (the woman's reach 0.3 m out) would widen the band.
    found = [p for o in clothes for p in points(o) if abs(p.z - waist) < 0.02 and abs(p.x) < 0.2]
    low = Vector(min(p[i] for p in found) for i in range(3))
    high = Vector(max(p[i] for p in found) for i in range(3))
    rx, ry = (high.x - low.x) / 2 + BELT_CLEAR, (high.y - low.y) / 2 + BELT_CLEAR
    centre = ((high.x + low.x) / 2, (high.y + low.y) / 2, waist)
    print(f"CHECK belt waist z {waist:.3f} half widths {rx:.3f} x {ry:.3f}")
    made = []
    for kind in ("rope", "leather", "pouch"):
        obj = belt(kind, rx, ry)
        obj.matrix_world = Matrix.Translation(centre)
        bpy.context.view_layer.update()
        # The belt follows the waist and hips, never the arms or hands beside them (the woman's pouch swung with
        # her arm), and the whole belt takes the mean of the weights beneath it, so it moves as one ring: per-vertex weights tore its edge.
        skin_like(obj, rig, clothes, rigid=True, ignore=ARMS)
        made.append(obj)
    return made


def hang_gear(rig, head_meshes, body_meshes, cloak, sheaths=()):
    """Put the helmet on the head and the pack on the back, on the body and over the cloak, whose
    pack keeps clear of the knife sheathed across the belt among `sheaths`."""
    idle(rig)

    def at(name):
        return rig.matrix_world @ rig.pose.bones[name].head

    head_low, head_high = bounds(head_meshes, lambda p: p.z > at("neck").z + 0.03)
    # Width and depth come from the skull above the head bone: just above the neck the man's skin
    # still holds the top of his shoulders, which made his helmet wider and set it back.
    skull_low, skull_high = bounds(head_meshes, lambda p: p.z > at("head").z)
    head_low.xy, head_high.xy = skull_low.xy, skull_high.xy
    size = head_high - head_low
    cap = helmet(size)
    centre = (head_low + head_high) / 2
    # The rim sits at the brow, above the ears.
    hang(cap, rig, "head", Matrix.Translation((centre.x, centre.y, centre.z + size.z * 0.16)))

    shoulder = at("neck").z - 0.025
    # The pack rides between the shoulder blades, its foot above the seat and the belt knife.
    top = shoulder - 0.075
    middle = top - 0.18
    # The pack leans along the back it rests on, touching its farthest points (the spine, between the
    # shoulders and sleeves that sit farther back in the idle stance).
    outline = {}
    for p in (p for o in body_meshes for p in points(o)):
        if abs(p.x - at("chest").x) < 0.075 and top - 0.36 < p.z < top:
            band = round(p.z * 50)
            outline[band] = max(outline.get(band, -1), p.y)
    (z0, y0), (z1, y1) = ((b / 50, outline[b]) for b in (min(outline), max(outline)))
    lean = (y0 - y1) / (z1 - z0)
    rest = max(y - (y1 + lean * (z1 - b / 50)) for b, y in outline.items())
    back = Matrix.Translation((0, y1 + lean * (z1 - middle) + rest + 0.004, middle)) \
        @ Matrix.Rotation(atan(lean), 4, "X")
    bag = pack("garment-pack@cloak")
    bag.matrix_world = back
    bpy.context.view_layer.update()
    fitted = fit_pack(rig, bag, body_meshes[0])
    hang(bag, rig, "chest", fitted)
    pack_straps(rig, bag, body_meshes, shoulder, middle)
    # Over the cloak the pack keeps its place on the back, set out by the cloth only, and further only
    # as the cloak over the belt knife needs: its straps hold the cloak against the back, so the cloth
    # behind it is pressed in under it, around the knife.
    over = pack("garment-pack+cloak")
    knife_points = [o.matrix_world @ v.co for o in sheaths if o.name.endswith("@belt") for v in o.data.vertices]
    foot = min(v.co.z for v in over.data.vertices)
    for step in range(30):
        over.matrix_world = Matrix.Translation((0, CLOAK_PACK_GAP + 0.003 * step, 0)) @ fitted
        bpy.context.view_layer.update()
        local = [over.matrix_world.inverted() @ p for p in knife_points]
        # The knife must sit 12 mm in front of the back panel, room for the cloak, unless it is a row of
        # the cloak and its fall (8 cm) below the bag's foot.
        if all(p.y < -0.012 or p.z < foot - 0.08 for p in local):
            break
    hang(over, rig, "chest", over.matrix_world.copy())
    print(f"pack over the cloak set out {CLOAK_PACK_GAP + 0.003 * step:.3f} m;",
          "cloak vertices pressed under it:", press_under(cloak, rig, over, [o for o in sheaths if o.name.endswith("@belt")]))
    pack("item-pack")
    rig.animation_data.action = None
    return {"helmet": cap, "pack": bpy.data.objects["garment-pack@cloak"],
            "pack+cloak": bpy.data.objects["garment-pack+cloak"]}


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
                    # A hairstyle grown from a pack cut answers only for the strands added to it.
                    hits = [h for h in trees[item.name][0].overlap(trees[other.name][0])
                            if h[0] >= item.get("grown_from", 0)]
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
    # A generated boot's collar is fitted ring by ring, a few millimetres inside the calf or the trousers at
    # most, and the cloak's hem brushes it in a carrying gait: listed, not refused (docs/design/character-idle.md).
    brushed |= {pair for pair in crossings if any(name.startswith("garment-boots-") for name in pair)}
    # A gait swings the cloak's edges against the pack worn over it: listed, not refused.
    running = {pair: [f for f in frames if f.split("@")[0] not in GAITS]
               for pair, frames in crossings.items() if pair == ("garment-pack+cloak", "garment-cloak")}
    refused = {pair: [f for f in frames if f.split("@")[0] in
                      (GAITS if pair[0] == "garment-cloak" else CORE)]
               for pair, frames in (crossings | running).items() if pair not in brushed}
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

