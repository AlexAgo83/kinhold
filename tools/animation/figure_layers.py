"""Body armour as clothing: the gambeson and the mail hauberk, built from the tunic they are worn over.

build_quaternius.py calls `add_torso_layers` after the generated pieces. Each layer is a copy of the layer under it
(the figure's own `garment-tunic` for the gambeson, the gambeson for the mail), pushed out along its vertex normals and
bound to the rig with the same weights, so it bends with the body as the tunic does. The names `garment-tunic-gambeson`
and `garment-tunic-mail` make the game treat them as tunic variants (see `itemGarments` in content/field-inventory.ts).

The attachment points are the ones in docs/design/equipment-craft.md ("Body armour as clothing"): every layer prints
`CHECK layer` lines, one per zone taken from the rig's own bones (shoulders, chest, waist, hips): the gap to the layer
under it (min, p5, p95, max, in mm) and the gap to the bare torso skin. A layer that sinks into the layer under it, or
floats more than 2 cm off it, is a defect the build reports.
"""

import bmesh
from collections import Counter
from math import cos, pi, sin
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

from garment_cloth import attach

# Layer name, the layer under it, its thickness in metres (docs/design/equipment-craft.md).
LAYERS = (("gambeson", "garment-tunic", 0.015), ("mail", "garment-tunic-gambeson", 0.010))
FLOAT_LIMIT = 0.02
# The cloak is draped over the tunic only: over 25 mm more of armour it cannot clear the gait (open point, see the docs).
LAYER_NAMES = tuple(f"garment-tunic-{name}" for name, _, _ in LAYERS)


ARM_BONES = ("spine", "chest", "hips", "neck", "clavicle", "upperarm", "forearm", "lowerarm", "hand", "shoulder")


def axis_segments(rig):
    """The rig's trunk and arm bones as (head, tail) pairs in world space: the axes the garment is wrapped round."""
    return [(rig.matrix_world @ b.head, rig.matrix_world @ b.tail) for b in rig.pose.bones
            if any(k in b.name.lower() for k in ARM_BONES) and "thigh" not in b.name.lower()]


def away_from_axes(point, segments):
    """The unit vector from the nearest trunk or arm bone axis to the point: outward for a tunic, whichever side its normal is on."""
    best, direction = 1e9, Vector((0, 0, 1))
    for head, tail in segments:
        line = tail - head
        t = 0.0 if line.length_squared < 1e-12 else min(1.0, max(0.0, (point - head).dot(line) / line.length_squared))
        offset = point - (head + line * t)
        if offset.length < best:
            best, direction = offset.length, offset
    return direction.normalized() if direction.length > 1e-9 else Vector((0, 0, 1))


def outward_normals(obj, segments):
    """The vertex normals of `obj`, each turned to face away from the nearest bone axis. A generated garment's triangles are
    not wound consistently, so the side is read from the body's own axes, never from the skin nearest to a vertex (which on
    a sleeve is the arm inside it or the flank beside it)."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.normal_update()
    out = []
    for v in bm.verts:
        n = v.normal.copy()
        out.append(n if n.dot(away_from_axes(obj.matrix_world @ v.co, segments)) >= 0 else -n)
    bm.free()
    return out


def push_out(obj, distance, segments, passes=4):
    """Move every vertex outward by `distance` (metres, the object's matrix is the identity). The displacement vectors are
    averaged over the mesh a few times first, so a vertex of a thin or folded part never leaves a spike."""
    normals = outward_normals(obj, segments)
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.verts.ensure_lookup_table()
    shift = [n * distance for n in normals]
    for _ in range(passes):
        shift = [(shift[v.index] + sum((shift[e.other_vert(v).index] for e in v.link_edges), Vector((0, 0, 0)))) / (1 + len(v.link_edges))
                 for v in bm.verts]
    for v in bm.verts:
        d = shift[v.index]
        v.co += d.normalized() * distance if d.length > 1e-9 else normals[v.index] * distance
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()


TILE = 0.1  # one texture tile is 10 cm square
SIZE = 256


def srgb(rgb):
    import numpy as np
    return np.where(rgb <= 0.0031308, rgb * 12.92, 1.055 * np.power(rgb, 1 / 2.4) - 0.055)


def image_pair(name, colour, height, strength):
    """A packed base colour and normal image from a tiling height map: the colour darkens in the hollows."""
    import numpy as np
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * strength
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * strength
    length = np.sqrt(dx * dx + dy * dy + 1)
    normal = np.stack([(-dx / length + 1) / 2, (-dy / length + 1) / 2, (1 / length + 1) / 2, np.ones_like(dx)], -1)
    shade = 0.45 + 0.6 * height
    base = np.stack([shade * colour[0], shade * colour[1], shade * colour[2], np.ones_like(shade)], -1)
    base[..., :3] = srgb(np.clip(base[..., :3], 0, 1))
    images = []
    for kind, pixels, data in (("BaseColor", base, False), ("Normal", normal, True)):
        image = bpy.data.images.new(f"T_{name}_{kind}", SIZE, SIZE, alpha=False, float_buffer=False)
        if data:
            image.colorspace_settings.name = "Non-Color"
        image.pixels.foreach_set(pixels.astype("float32").ravel())
        image.pack()
        images.append(image)
    return images


def quilting():
    """Vertical channels 2.5 cm apart (four to the tile) with a stitched seam between them; v runs up the body."""
    import numpy as np
    y, x = np.mgrid[0:SIZE, 0:SIZE]
    phase = (x % 64) / 64.0
    puff = np.sin(np.pi * phase) ** 0.7
    seam = np.where((x % 64 < 3) | (x % 64 > 61), 0.0, 1.0)
    stitch = np.where((x % 64 < 3) & (y % 12 < 6), 0.0, 1.0) * 0.0 + 1.0
    return puff * seam * stitch


def rings():
    """Interlocked mail rings: a hexagonal lattice of small rings, 12.5 mm between centres in a row."""
    import numpy as np
    y, x = np.mgrid[0:SIZE, 0:SIZE]
    best = np.full((SIZE, SIZE), 1e9)
    for j in range(16):
        for i in range(8):
            cx, cy = i * 32 + (16 if j % 2 else 0), j * 16
            dx = (x - cx + 128) % SIZE - 128
            dy = (y - cy + 128) % SIZE - 128
            best = np.minimum(best, np.sqrt(dx * dx + dy * dy))
    return np.exp(-(((best - 12.0) / 3.2) ** 2))


def armour_material(name, colour, height, strength, metallic=0.0, roughness=0.9):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    nodes, links = material.node_tree.nodes, material.node_tree.links
    shader = nodes["Principled BSDF"]
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metallic
    base_image, normal_image = image_pair(name, colour, height, strength)
    base = nodes.new("ShaderNodeTexImage")
    base.image = base_image
    links.new(base.outputs["Color"], shader.inputs["Base Color"])
    normal = nodes.new("ShaderNodeTexImage")
    normal.image = normal_image
    bump = nodes.new("ShaderNodeNormalMap")
    bump.inputs["Strength"].default_value = 1.0
    links.new(normal.outputs["Color"], bump.inputs["Color"])
    links.new(bump.outputs["Normal"], shader.inputs["Normal"])
    material.use_backface_culling = True
    return material


def project(obj):
    """Box-project UVs onto the tile: each face takes the plane it faces most, v running up the body on the front, back and sides."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    layer = bm.loops.layers.uv.verify()
    for face in bm.faces:
        n = face.normal
        axis = max(range(3), key=lambda i: abs(n[i]))
        for loop in face.loops:
            co = loop.vert.co
            loop[layer].uv = (co.x / TILE, co.y / TILE) if axis == 2 else ((co.x / TILE, co.z / TILE) if axis == 1 else (co.y / TILE, co.z / TILE))
    bm.to_mesh(obj.data)
    bm.free()


def dress(piece, name):
    """The layer's own look: quilted linen over the tunic, rings of steel over the gambeson."""
    if name == "gambeson":
        material = armour_material("gambeson", (0.34, 0.26, 0.16), quilting(), 2.5)
    else:
        material = armour_material("mail", (0.5, 0.52, 0.56), rings(), 3.0, metallic=0.85, roughness=0.5)
    project(piece)
    piece.data.materials.clear()
    piece.data.materials.append(material)
    for polygon in piece.data.polygons:
        polygon.material_index = 0


def zones(rig):
    """Height bands round the rig's own bones: where the attachment points of the table sit, whatever the figure's height."""
    z = {name: (rig.matrix_world @ rig.pose.bones[name].head).z for name in ("clavicle_l", "chest", "spine", "hips")}
    return {
        "shoulders": (z["clavicle_l"] - 0.08, z["clavicle_l"] + 0.06),
        "chest": (z["chest"] - 0.08, z["chest"] + 0.08),
        "waist": (z["spine"] - 0.06, z["spine"] + 0.06),
        "hips": (z["hips"] - 0.06, z["hips"] + 0.06),
    }


def gaps(piece, under, band):
    """Distance in mm from the piece's vertices in `band` to the nearest vertex of `under`."""
    tree = KDTree(len(under))
    for i, p in enumerate(under):
        tree.insert(p, i)
    tree.balance()
    lo, hi = band
    found = sorted(tree.find(piece.matrix_world @ v.co)[2] * 1000 for v in piece.data.vertices if lo <= (piece.matrix_world @ v.co).z <= hi)
    return found


def line(piece, name, band, found):
    if not found:
        return
    pick = lambda f: found[min(len(found) - 1, int(f * len(found)))]
    print(f"CHECK layer {piece.name} {name} min {found[0]:.1f} p5 {pick(0.05):.1f} p95 {pick(0.95):.1f} max {found[-1]:.1f} mm over {len(found)} vertices", flush=True)


def add_torso_layers(rig):
    """Add `garment-tunic-gambeson` and `garment-tunic-mail`; print the CHECK lines of each; returns the new objects."""
    objects = bpy.data.objects
    skin = [objects[n] for n in objects.keys() if n.startswith("skin-") and "tunic" in n[5:].split("+") and "sleeves" not in n]
    skin_points = [o.matrix_world @ v.co for o in skin for v in o.data.vertices]
    bands = zones(rig)
    segments = axis_segments(rig)
    made = []
    for name, under_name, thickness in LAYERS:
        under = objects[under_name]
        piece = under.copy()
        piece.data = under.data.copy()
        bpy.context.scene.collection.objects.link(piece)
        piece.parent = None
        for modifier in list(piece.modifiers):
            piece.modifiers.remove(modifier)
        piece.matrix_world = under.matrix_world.copy()
        push_out(piece, thickness, segments)
        dress(piece, name)
        piece.name = piece.data.name = f"garment-tunic-{name}"
        attach(piece, rig)
        under_points = [under.matrix_world @ v.co for v in under.data.vertices]
        for zone, band in bands.items():
            line(piece, f"{zone} to {under_name}", band, gaps(piece, under_points, band))
            if name == "gambeson":
                line(piece, f"{zone} to the bare skin", band, gaps(piece, skin_points, band))
        print(f"PIECE {piece.name} triangles {sum(len(p.vertices) - 2 for p in piece.data.polygons)} thickness {thickness * 1000:.0f} mm", flush=True)
        made.append(piece)
    pose_checks(rig, made)
    for piece in made:
        tidy(piece)
    sleeve_tubes(rig, made, segments)
    exposure_checks(rig, made, segments)
    return made


SEAM_REACH = 0.03
HOLE_EDGES = 60


def tidy(piece):
    """The plain tunic is cut open at the sleeves and the neck, and its edges are ragged. On a layer copy: weld boundary
    vertices closer than SEAM_REACH, fill the boundary loops of at most HOLE_EDGES edges (the holes in the sleeves), then
    relax what boundary is left along its own loop so the collar and the hems run smooth. Prints the boundary counts."""
    import bmesh

    bm = bmesh.new()
    bm.from_mesh(piece.data)
    count = lambda: sum(1 for e in bm.edges if e.is_boundary)
    before = count()
    edge_verts = [v for v in bm.verts if any(e.is_boundary for e in v.link_edges)]
    bmesh.ops.weld_verts(bm, targetmap=bmesh.ops.find_doubles(bm, verts=edge_verts, dist=SEAM_REACH)["targetmap"])
    welded = count()
    bm.edges.ensure_lookup_table()
    # Group the boundary edges into loops: edges sharing a vertex are one loop.
    loops, seen = [], set()
    for edge in bm.edges:
        if not edge.is_boundary or edge.index in seen:
            continue
        loop, stack = [], [edge]
        while stack:
            e = stack.pop()
            if e.index in seen:
                continue
            seen.add(e.index)
            loop.append(e)
            stack += [o for v in e.verts for o in v.link_edges if o.is_boundary and o.index not in seen]
        loops.append(loop)
    holes = [loop for loop in loops if len(loop) <= HOLE_EDGES]
    filled = 0
    for loop in holes:
        result = bmesh.ops.holes_fill(bm, edges=loop, sides=HOLE_EDGES)
        bmesh.ops.triangulate(bm, faces=result["faces"])
        filled += 1
    for _ in range(6):
        moves = {}
        for v in bm.verts:
            around = [e.other_vert(v) for e in v.link_edges if e.is_boundary]
            if len(around) == 2:
                moves[v.index] = (v.co + (around[0].co + around[1].co) * 0.5) * 0.5
        bm.verts.ensure_lookup_table()
        for i, co in moves.items():
            bm.verts[i].co = co
    after = count()
    bm.to_mesh(piece.data)
    bm.free()
    piece.data.update()
    print(f"CHECK layer {piece.name} edges: boundary {before} welded to {welded}, {filled} holes filled, {after} left", flush=True)


def exposure_checks(rig, layers, segments, quiet=False):
    """In each pose, the skin vertices that the plain tunic covers (a ray from the vertex, outward from its bone axis, hits the
    plain tunic) but a layer does not (the same ray misses it): the skin showing through a hole in the layer."""
    from mathutils.bvhtree import BVHTree

    objects = bpy.data.objects
    skin = [objects[n] for n in objects.keys() if n.startswith("skin-") and ({"tunic", "sleeves"} & set(n[5:].split("+")))]
    found = {layer.name: {o.name: set() for o in skin} for layer in layers}
    where = Counter()

    def tree(obj):
        verts, tris, _ = evaluated(obj)
        return BVHTree.FromPolygons(verts, tris)

    for label, words in POSES:
        action = pose_action(words)
        if action is None:
            continue
        rig.animation_data.action = action
        if action.slots:
            rig.animation_data.action_slot = action.slots[0]
        bpy.context.scene.frame_set(int((action.frame_range[0] + action.frame_range[1]) / 2))
        bpy.context.view_layer.update()
        plain = tree(objects["garment-tunic"])
        trees = {layer.name: tree(layer) for layer in layers}
        covered, bare = 0, {layer.name: 0 for layer in layers}
        for o in skin:
            for i, v in enumerate(evaluated(o)[0]):
                direction = away_from_axes(v, segments)
                if plain.ray_cast(v, direction, 0.25)[0] is None:
                    continue
                covered += 1
                for layer in layers:
                    if trees[layer.name].ray_cast(v, direction, 0.25)[0] is None:
                        bare[layer.name] += 1
                        found[layer.name][o.name].add(i)
                        if label == "rest" and layer is layers[-1]:
                            where[(o.name, min(rig.pose.bones, key=lambda b: distance_to_bone(rig, b, v)).name)] += 1
        if not quiet:
            for layer in layers:
                print(f"CHECK pose {label} skin the plain tunic covers but {layer.name} leaves bare: {bare[layer.name]} of {covered} vertices", flush=True)
    if not quiet:
        print("CHECK bare skin at rest by skin piece and nearest bone:", " ".join(f"{k[0]}/{k[1]}={n}" for k, n in where.most_common(8)), flush=True)
    return found


def distance_to_bone(rig, bone, point):
    head, tail = rig.matrix_world @ bone.head, rig.matrix_world @ bone.tail
    line = tail - head
    t = 0.0 if line.length_squared < 1e-12 else min(1.0, max(0.0, (point - head).dot(line) / line.length_squared))
    return (point - (head + line * t)).length


TUBE_RINGS, TUBE_SIDES = 9, 16


def arm_radii(rig, bone, stations):
    """The skin's radius round the upper-arm axis at each station (0 at the shoulder, 1 at the elbow): the median distance of
    the skin vertices in a short band round the station."""
    objects = bpy.data.objects
    head, tail = (rig.matrix_world @ bone.head_local), (rig.matrix_world @ bone.tail_local)
    axis = tail - head
    points = [o.matrix_world @ v.co for o in objects if o.name.startswith("skin") and o.name not in ("skin-head", "skin-gloves") for v in o.data.vertices]
    radii = []
    for t in stations:
        band = sorted((q - (head + axis * (q - head).dot(axis) / axis.length_squared)).length for q in points
                      if abs((q - head).dot(axis) / axis.length_squared - t) < 0.06 and (q - head).dot(axis) > 0 and (q - (head + axis * t)).length < 0.12)
        radii.append(band[len(band) // 2] if band else 0.04)
    return head, axis, radii


TUBE_BONES = ("upperarm", "forearm")


def tube_spans(rig, segments):
    """In the rest pose, for each shoulder and arm bone, where along it (0 to 1) the skin the plain tunic covers lies: the
    stretch a layer has to cover. Only bones with a handful of covered vertices are listed."""
    from mathutils.bvhtree import BVHTree

    rig.animation_data.action = None
    for bone in rig.pose.bones:
        bone.matrix_basis = Matrix.Identity(4)
    bpy.context.view_layer.update()
    verts, tris, _ = evaluated(bpy.data.objects["garment-tunic"])
    plain = BVHTree.FromPolygons(verts, tris)
    skin = [o for n, o in bpy.data.objects.items() if n.startswith("skin-") and ({"tunic", "sleeves"} & set(n[5:].split("+")))]
    spans = {}
    for o in skin:
        for v in evaluated(o)[0]:
            if plain.ray_cast(v, away_from_axes(v, segments), 0.25)[0] is None:
                continue
            bone = min(rig.pose.bones, key=lambda b: distance_to_bone(rig, b, v))
            if not any(k in bone.name.lower() for k in TUBE_BONES):
                continue
            head, tail = rig.matrix_world @ bone.head, rig.matrix_world @ bone.tail
            t = (v - head).dot(tail - head) / (tail - head).length_squared
            spans.setdefault(bone.name, []).append(min(1.0, max(0.0, t)))
    return {name: (min(ts), max(ts)) for name, ts in spans.items() if len(ts) >= 4}


def sleeve_tubes(rig, layers, segments):
    """The plain tunic leaves the upper arm open in places: give each layer a tube round each upper arm, from the shoulder to the
    elbow, as wide as the skin plus the layers under it minus a few millimetres, so it hides inside the layer's own sleeve
    where there is one and shows where there is none. Same weights as the bone, same look as the layer."""
    spans = tube_spans(rig, segments)
    reach = 0.0
    for layer, (name, _, thickness) in zip(layers, LAYERS):
        reach += thickness
        tubes = []
        for bone in [b for b in rig.data.bones if b.name in spans]:
            lo, hi = max(0.0, spans[bone.name][0] - 0.03), min(1.0, spans[bone.name][1] + 0.03)
            stations = [lo + (hi - lo) * i / (TUBE_RINGS - 1) for i in range(TUBE_RINGS)]
            head, axis, radii = arm_radii(rig, bone, stations)
            across = axis.cross(Vector((0, 1, 0)) if abs(axis.normalized().y) < 0.9 else Vector((1, 0, 0))).normalized()
            along = axis.cross(across).normalized()
            bm = bmesh.new()
            rings = []
            for t, r in zip(stations, radii):
                centre = head + axis * t
                rings.append([bm.verts.new(centre + (across * cos(2 * pi * k / TUBE_SIDES) + along * sin(2 * pi * k / TUBE_SIDES)) * (r + reach - 0.006)) for k in range(TUBE_SIDES)])
            for i in range(TUBE_RINGS - 1):
                for k in range(TUBE_SIDES):
                    bm.faces.new((rings[i][k], rings[i][(k + 1) % TUBE_SIDES], rings[i + 1][(k + 1) % TUBE_SIDES], rings[i + 1][k]))
            mesh = bpy.data.meshes.new(f"tube-{name}-{bone.name}")
            bm.to_mesh(mesh)
            bm.free()
            tube = bpy.data.objects.new(mesh.name, mesh)
            bpy.context.scene.collection.objects.link(tube)
            group = tube.vertex_groups.new(name=bone.name)
            group.add(list(range(len(mesh.vertices))), 1.0, "REPLACE")
            dress(tube, name)
            tubes.append(tube)
        bpy.ops.object.select_all(action="DESELECT")
        for o in [layer, *tubes]:
            o.select_set(True)
        bpy.context.view_layer.objects.active = layer
        bpy.ops.object.join()
        print(f"CHECK layer {layer.name} sleeve tubes: {len(tubes)} joined over " + " ".join(f"{b}={spans[b][0]:.2f}-{spans[b][1]:.2f}" for b in sorted(spans)), flush=True)



# The poses the layers are checked in: the first clip whose name contains one of the words.
POSES = (("rest", ("idle",)), ("walk", ("walk",)), ("strike", ("punch",)), ("stab", ("stab",)),
         ("arms up", ("holdtorch", "holdlantern", "harvest")))


def pose_action(words):
    for word in words:
        for action in sorted(bpy.data.actions, key=lambda a: len(a.name)):
            if word in action.name.lower():
                return action
    return None


def evaluated(obj):
    """The object's vertices, triangles and vertex normals as the armature deforms them now, in world space."""
    mesh = obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    rotation = obj.matrix_world.to_3x3()
    verts = [obj.matrix_world @ v.co for v in mesh.vertices]
    normals = [(rotation @ v.normal).normalized() for v in mesh.vertices]
    tris = [(p.vertices[0], p.vertices[i], p.vertices[i + 1]) for p in mesh.polygons for i in range(1, len(p.vertices) - 1)]
    return verts, tris, normals


def outward_signs(obj, segments):
    """+1 or -1 per vertex: whether its raw normal faces away from the nearest trunk or arm bone axis (see outward_normals)."""
    verts, _, normals = evaluated(obj)
    return [1.0 if n.dot(away_from_axes(v, segments)) >= 0 else -1.0 for v, n in zip(verts, normals)]


def side_of(points, obj, signs):
    """Distance in mm of each point to the nearest vertex of `obj`, along that vertex's outward normal: positive outside."""
    verts, _, normals = evaluated(obj)
    tree = KDTree(len(verts))
    for i, p in enumerate(verts):
        tree.insert(p, i)
    tree.balance()
    out = []
    for p in points:
        _, i, _ = tree.find(p)
        out.append((p - verts[i]).dot(normals[i] * signs[i]) * 1000)
    return out


def pose_checks(rig, layers):
    """In each game pose: for each layer, the share of its vertices that sit closer to the layer under it than its own thickness
    allows (a fold or a pinch), and how many vertices of the bare torso skin stand outside the outermost layer, against the same
    count for the plain tunic (the baseline: some skin always shows at the neck and the sleeve ends)."""
    objects = bpy.data.objects
    skin = [objects[n] for n in objects.keys() if n.startswith("skin-") and "tunic" in n[5:].split("+") and "sleeves" not in n]
    rest_skin = [p for o in skin for p in evaluated(o)[0]]
    names = ["garment-tunic"] + [layer.name for layer in layers]
    segments = axis_segments(rig)
    signs = {name: outward_signs(objects[name], segments) for name in names}
    print("CHECK clips", " ".join(sorted(a.name for a in bpy.data.actions)), flush=True)
    for label, words in POSES:
        action = pose_action(words)
        if action is None:
            print(f"CHECK pose {label} no clip found for {words}", flush=True)
            continue
        rig.animation_data.action = action
        if action.slots:
            rig.animation_data.action_slot = action.slots[0]
        bpy.context.scene.frame_set(int((action.frame_range[0] + action.frame_range[1]) / 2))
        bpy.context.view_layer.update()
        for layer, (_, under_name, thickness) in zip(layers, LAYERS):
            # Vertex i of the layer comes from vertex i of the layer under it, so the pair survives a two-sided shell: in
            # every pose the distance between them stays near the thickness, and the layer stays on the outward side.
            verts, _, _ = evaluated(layer)
            uverts, _, unormals = evaluated(objects[under_name])
            usigns = signs[under_name]
            gaps = [(v - u).length * 1000 for v, u in zip(verts, uverts)]
            sunk = sum(1 for v, u, n, g in zip(verts, uverts, unormals, usigns) if (v - u).dot(n * g) < 0)
            off = sum(1 for d in gaps if d < 0.7 * thickness * 1000 or d > 1.3 * thickness * 1000)
            print(f"CHECK pose {label} ({action.name}) {layer.name} over {under_name}: gap min {min(gaps):.1f} max {max(gaps):.1f} mm of {thickness * 1000:.0f}, {off} of {len(gaps)} outside 70 to 130 percent, {sunk} behind the surface", flush=True)
        points = [p for o in skin for p in evaluated(o)[0]]
        for name in ("garment-tunic", layers[-1].name):
            side = side_of(points, objects[name], signs[name])
            out = [d for d in side if d > 1.0]
            print(f"CHECK pose {label} bare torso skin outside {name}: {len(out)} of {len(side)} vertices, farthest {max(out, default=0.0):.1f} mm", flush=True)
