"""Wool cloak and hood capelet shaped over the figure's idle pose, then bound to its skeleton in the
rest pose.

The cloth is sculpted rather than simulated, so every build gives the same garment: it rests on the
posed body's outline, hangs straight from the widest point above, flares towards an uneven hem and
carries soft vertical folds. Each vertex is then weighted to the bones it lies near, smoothed over the cloth, and carried back from the
idle pose to the rest pose by inverting its blended skinning matrix, so the bound cloth reproduces the
drape exactly in the idle pose and follows the body in every other clip. Called by
build_quaternius.py once the clips and the game's bone names are in place.
"""

import bmesh
import bpy
import math
import random
from mathutils import Matrix, Vector

# Linear wool colours, with three values that remain distinct at the game camera.
CLOAK = (0.105, 0.075, 0.045)
CAPELET = (0.255, 0.19, 0.105)
HOOD = (0.14, 0.155, 0.095)
TEXTURE = 256
# Bones the cloth may follow, and how strongly each pulls at the same distance. The arms are left
# out: between the rest T-pose and the idle pose they turn so far that a blend of an arm and the
# chest is close to singular, and its inverse would fling the cloth outwards.
PULL = {
    "neck": 1.0, "chest": 1.0, "spine_02": 1.0, "spine": 1.0, "hips": 1.0,
    "clavicle_l": 0.6, "clavicle_r": 0.6, "thigh.L": 0.35, "thigh.R": 0.35,
}


def weave(name, colour):
    """A tiling 2/2 twill: base colour and normal images, packed so the exporter writes them."""
    import numpy as np
    n = TEXTURE
    rng = np.random.default_rng(7)
    y, x = np.mgrid[0:n, 0:n]
    thread = 4
    cell_x, cell_y = x // thread, y // thread
    across = (np.cos((x % thread + 0.5) / thread * 2 * np.pi - np.pi) + 1) / 2
    along = (np.cos((y % thread + 0.5) / thread * 2 * np.pi - np.pi) + 1) / 2
    warp_up = (cell_x + cell_y) % 4 < 2
    height = np.where(warp_up, across, along) * 0.8
    # Loose fibres: fine noise blurred a little, then wrapped so the tile repeats without a seam.
    fibre = rng.random((n, n))
    for _ in range(2):
        fibre = (fibre + np.roll(fibre, 1, 0) + np.roll(fibre, 1, 1) + np.roll(fibre, -1, 0) + np.roll(fibre, -1, 1)) / 5
    height = height + 0.5 * (fibre - fibre.mean())
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * 1.5
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * 1.5
    length = np.sqrt(dx * dx + dy * dy + 1)
    normal = np.stack([(-dx / length + 1) / 2, (-dy / length + 1) / 2, (1 / length + 1) / 2, np.ones_like(dx)], -1)
    shade = 0.82 + 0.25 * height
    base = np.stack([shade * colour[0], shade * colour[1], shade * colour[2], np.ones_like(shade)], -1)
    images = []
    for kind, pixels, data in (("BaseColor", base, False), ("Normal", normal, True)):
        image = bpy.data.images.new(f"T_{name}_{kind}", n, n, alpha=False, float_buffer=False)
        if data:
            image.colorspace_settings.name = "Non-Color"
        else:
            # The base colour is computed in linear light; the image stores sRGB.
            pixels = pixels.copy()
            rgb = pixels[..., :3]
            pixels[..., :3] = np.where(rgb <= 0.0031308, rgb * 12.92, 1.055 * np.power(rgb, 1 / 2.4) - 0.055)
        image.pixels.foreach_set(pixels.astype(np.float32).ravel())
        image.pack()
        images.append(image)
    return images


def wool(name, colour):
    """A matte woven wool: the twill's colour and normal maps, roughness near one."""
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    nodes, links = material.node_tree.nodes, material.node_tree.links
    shader = nodes["Principled BSDF"]
    shader.inputs["Roughness"].default_value = 0.92
    base_image, normal_image = weave(name, colour)
    base = nodes.new("ShaderNodeTexImage")
    base.image = base_image
    links.new(base.outputs["Color"], shader.inputs["Base Color"])
    normal = nodes.new("ShaderNodeTexImage")
    normal.image = normal_image
    bump = nodes.new("ShaderNodeNormalMap")
    bump.inputs["Strength"].default_value = 0.8
    links.new(normal.outputs["Color"], bump.inputs["Color"])
    links.new(bump.outputs["Normal"], shader.inputs["Normal"])
    material.use_backface_culling = True
    return material


def posed_collider(objects):
    """A still mesh of the given objects as the current pose deforms them, for the cloth to rest on."""
    graph = bpy.context.evaluated_depsgraph_get()
    mesh = bmesh.new()
    for o in objects:
        data = bpy.data.meshes.new_from_object(o.evaluated_get(graph), depsgraph=graph)
        data.transform(o.matrix_world)
        mesh.from_mesh(data)
        bpy.data.meshes.remove(data)
    data = bpy.data.meshes.new("collider")
    mesh.to_mesh(data)
    mesh.free()
    collider = bpy.data.objects.new("collider", data)
    bpy.context.scene.collection.objects.link(collider)
    return collider


def slice_of(points, z, band=0.03):
    """Centre and half extents of the body's horizontal slice at height z."""
    near = [p for p in points if abs(p.z - z) < band]
    if not near:
        return Vector((0, 0)), 0.1, 0.1
    xs, ys = [p.x for p in near], [p.y for p in near]
    return Vector(((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2)), (max(xs) - min(xs)) / 2, (max(ys) - min(ys)) / 2


def outline(points, centre, z, angles, band=0.03, sector=0.2):
    """The body's radial reach around `centre` at height z, one value per angle (zero is the back,
    +y), smoothed across neighbours so the cloth starts wholly outside the body."""
    near = [(math.atan2(p.x - centre.x, p.y - centre.y), math.hypot(p.x - centre.x, p.y - centre.y))
            for p in points if abs(p.z - z) < band]
    reach = []
    for angle in angles:
        inside = [r for a, r in near if abs((a - angle + math.pi) % (2 * math.pi) - math.pi) < sector]
        reach.append(max(inside, default=0.08))
    for _ in range(2):
        reach = [max(reach[i], (reach[i - 1] + reach[(i + 1) % len(reach)]) / 2) for i in range(len(reach))]
    return reach


def add_cloak_bone(rig):
    """The lower cloak hinges behind the legs independently of the pelvis."""
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    hips = rig.data.edit_bones["hips"]
    cape = rig.data.edit_bones.new("cloak-fall")
    cape.head, cape.tail, cape.roll = hips.head, hips.tail, hips.roll
    cape.parent = hips
    bpy.ops.object.mode_set(mode="OBJECT")


def clear_gait(rig, cloak, legs):
    """Lift the hem away from the back-swing of the feet, just where a gait needs it."""
    from mathutils.bvhtree import BVHTree

    def tree(obj):
        graph = bpy.context.evaluated_depsgraph_get()
        posed = obj.evaluated_get(graph)
        mesh = posed.to_mesh()
        shape = BVHTree.FromPolygons([posed.matrix_world @ v.co for v in mesh.vertices],
                                     [tuple(p.vertices) for p in mesh.polygons])
        posed.to_mesh_clear()
        return shape

    from mathutils import Quaternion

    scene = bpy.context.scene
    bone = rig.pose.bones["cloak-fall"]
    frame_to_bone = (rig.matrix_world @ bone.bone.matrix_local).to_3x3().inverted()
    axis = (frame_to_bone @ Vector((1, 0, 0))).normalized()
    rear = frame_to_bone @ Vector((0, 1, 0))
    def pose(amount):
        bone.rotation_quaternion = Quaternion(axis, amount)
        bone.location = rear * (amount * 0.12)

    for name in ("Walk", "Run", "Sprint", "CarryWalk"):
        action = bpy.data.actions[name]
        rig.animation_data.action = action
        rig.animation_data.action_slot = action.slots[0]
        first, last = (int(f) for f in action.frame_range)
        frames = range(first, last + 1)
        offsets = []
        for frame in frames:
            scene.frame_set(frame)
            surfaces = [tree(leg) for leg in legs]
            for step in range(41):
                amount = step * 0.04
                pose(amount)
                bpy.context.view_layer.update()
                shape = tree(cloak)
                if not any(shape.overlap(other) for other in surfaces):
                    offsets.append(amount)
                    break
            else:
                raise ValueError(f"{name}@{frame}: the cloak cannot clear the gait")
        # Lead and release the kicks across the loop instead of snapping at contact.
        cycle = offsets[:-1]
        cycle[0] = max(offsets[0], offsets[-1])
        print("cloak kick clearance", name, round(math.degrees(max(cycle))), "degrees", flush=True)
        for i, frame in enumerate(frames):
            amount = max(cycle[(i + delta) % len(cycle)] * (1 - 0.1 * abs(delta)) for delta in range(-4, 5))
            pose(amount)
            for path in ("rotation_quaternion", "location"):
                bone.keyframe_insert(path, frame=frame)
    rig.animation_data.action = None
    pose(0)
    bpy.context.view_layer.update()


def hanging_tube(name, points, collar, hem, rows, columns, opening, clearance, flare, folds, uv_repeat, seed, ring=None):
    """Cloth that hangs around the body from a collar ring down to an uneven hem, open at the front
    below the throat by `opening(t)` radians each side. Each column rests on the body's outline and
    then falls straight from the widest point above it, flaring by `flare(t)`; soft vertical folds,
    pushed outwards only, deepen towards the hem by `folds(t)`. The figure faces -y; angle zero is
    the middle of the back. `ring` (centre, half width, half depth) sets the collar, by default the
    neck's own outline."""
    rng = random.Random(seed)
    waves = [(rng.uniform(0.01, 0.025), k, rng.uniform(0, 2 * math.pi)) for k in (2, 3, 5)]
    pleats = [(k, rng.uniform(0, 2 * math.pi), weight) for k, weight in ((9, 1.0), (14, 0.45), (5, 0.35))]
    neck_centre, neck_x, neck_y = ring or slice_of(points, collar - 0.03, 0.02)
    mesh = bmesh.new()
    uv = mesh.loops.layers.uv.new("UVMap")
    grid = []
    fallen = [0.0] * (columns + 1)
    for r in range(rows + 1):
        t = r / rows
        z = collar + (hem - collar) * t
        centre = slice_of(points, z)[0] if t > 0.1 else neck_centre
        reach = math.pi - opening(t)
        angles = [-reach + 2 * reach * c / columns for c in range(columns + 1)]
        collar_ring = [math.hypot(neck_x * math.sin(a), neck_y * math.cos(a)) for a in angles]
        body = outline(points, centre, z, angles) if t > 0 else collar_ring
        row = []
        for c, (angle, radius) in enumerate(zip(angles, body)):
            fallen[c] = max(fallen[c], radius + (clearance if r else 0.004))
            pleat = sum(w * (0.5 + 0.5 * math.sin(k * angle + p)) for k, p, w in pleats) / 1.8
            out = fallen[c] + flare(t) + folds(t) * pleat
            bottom = sum(a * math.sin(k * angle + p) for a, k, p in waves) * t ** 3
            # A fold that stands out a little further also hangs a little longer.
            bottom -= 0.25 * folds(t) * pleat * t
            row.append(mesh.verts.new((centre.x + out * math.sin(angle), centre.y + out * math.cos(angle), z + bottom)))
        grid.append(row)
    for r in range(rows):
        for c in range(columns):
            face = mesh.faces.new((grid[r][c], grid[r + 1][c], grid[r + 1][c + 1], grid[r][c + 1]))
            for loop, (rr, cc) in zip(face.loops, ((r, c), (r + 1, c), (r + 1, c + 1), (r, c + 1))):
                loop[uv].uv = (cc / columns * uv_repeat[0], 1 - rr / rows * uv_repeat[1])
    if all(opening(r / rows) == 0 for r in range(rows + 1)):
        # Closed all round: weld the two ends of each row so no seam can part.
        ends = [row[0] for row in grid] + [row[-1] for row in grid]
        bmesh.ops.remove_doubles(mesh, verts=ends, dist=1e-4)
    data = bpy.data.meshes.new(name)
    mesh.to_mesh(data)
    mesh.free()
    for polygon in data.polygons:
        polygon.use_smooth = True
    obj = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def segment_distance(p, a, b):
    ab = b - a
    t = max(0.0, min(1.0, (p - a).dot(ab) / max(ab.length_squared, 1e-9)))
    return (p - (a + ab * t)).length


def bind(obj, rig, collar=None, sigma=0.1, smoothing=6, pull=PULL, pelvis_below=None):
    """Weight each vertex to the bones it lies near in the current pose, smooth the weights over the
    cloth, move the vertices back to the rest pose and bind the cloth to the rig."""
    world = rig.matrix_world
    bones = {}
    for name, strength in pull.items():
        pose = rig.pose.bones.get(name)
        if pose:
            bones[name] = (strength, world @ pose.head, world @ pose.tail)
    data = obj.data
    vertices = data.vertices
    weights = []
    for index, v in enumerate(vertices):
        p = obj.matrix_world @ v.co
        raw = {name: strength * math.exp(-(segment_distance(p, a, b) / sigma) ** 2) for name, (strength, a, b) in bones.items()}
        # The collar ring follows the neck and chest, whatever the bones below it do.
        if collar is not None and p.z > collar:
            raw = {"neck": 0.6, "chest": 0.4}
        total = sum(raw.values()) or 1
        weights.append({k: w / total for k, w in raw.items()})
    neighbours = [[] for _ in vertices]
    for edge in data.edges:
        a, b = edge.vertices
        neighbours[a].append(b)
        neighbours[b].append(a)
    for _ in range(smoothing):
        blended = []
        for index, own in enumerate(weights):
            mix = dict(own)
            for other in neighbours[index]:
                for k, w in weights[other].items():
                    mix[k] = mix.get(k, 0) + w
            total = sum(mix.values()) or 1
            blended.append({k: w / total for k, w in mix.items()})
        weights = blended
    # Keep the four strongest bones: the game skins at most four per vertex.
    kept = []
    for v, own in zip(vertices, weights):
        if pelvis_below is not None:
            share = max(0, min(1, (pelvis_below + 0.10 - v.co.z) / 0.10))
            own = {name: weight * (1 - share) for name, weight in own.items()}
            own["cloak-fall"] = share
        top = dict(sorted(own.items(), key=lambda item: -item[1])[:4])
        top = {k: w for k, w in top.items() if w > 0.01}
        total = sum(top.values())
        kept.append({k: w / total for k, w in top.items()})
    # Skinning matrix of each bone in world space: current pose relative to rest.
    skin = {}
    inverse_world = world.inverted()
    for name in bones.keys() | ({"cloak-fall"} if pelvis_below is not None else set()):
        pose = rig.pose.bones[name]
        skin[name] = world @ pose.matrix @ rig.data.bones[name].matrix_local.inverted() @ inverse_world
    for index, v in enumerate(vertices):
        blend = Matrix(((0, 0, 0, 0),) * 4)
        for name, w in kept[index].items():
            blend = blend + skin[name] * w
        assert abs(blend.to_3x3().determinant()) > 0.5, f"{obj.name} vertex {index} has a degenerate skin blend"
        v.co = obj.matrix_world.inverted() @ (blend.inverted() @ (obj.matrix_world @ v.co))
    for group in list(obj.vertex_groups):
        obj.vertex_groups.remove(group)
    for index, own in enumerate(kept):
        for name, w in own.items():
            group = obj.vertex_groups.get(name) or obj.vertex_groups.new(name=name)
            group.add([index], w, "REPLACE")
    return kept


def thicken(obj, thickness):
    """Give the cloth a body: an outward solidified layer with a rim, applied into the mesh."""
    data = obj.data
    mesh = bmesh.new()
    mesh.from_mesh(data)
    bmesh.ops.recalc_face_normals(mesh, faces=mesh.faces)
    centre = sum((v.co for v in mesh.verts), Vector()) / max(len(mesh.verts), 1)
    outward = sum(((f.calc_center_median() - centre).normalized().dot(f.normal) for f in mesh.faces))
    if outward < 0:
        bmesh.ops.reverse_faces(mesh, faces=mesh.faces)
    mesh.to_mesh(data)
    mesh.free()
    solid = obj.modifiers.new("Solidify", "SOLIDIFY")
    solid.thickness = thickness
    solid.offset = 1
    solid.use_rim = True
    solid.use_even_offset = False
    solid.use_quality_normals = True
    graph = bpy.context.evaluated_depsgraph_get()
    solidified = bpy.data.meshes.new_from_object(obj.evaluated_get(graph), depsgraph=graph, preserve_all_data_layers=True)
    obj.modifiers.remove(solid)
    old = obj.data
    obj.data = solidified
    solidified.name = old.name
    bpy.data.meshes.remove(old)


def attach(obj, rig):
    obj.parent = rig
    obj.matrix_parent_inverse = rig.matrix_world.inverted()
    obj.modifiers.new("Armature", "ARMATURE").object = rig
    obj.data.update()
    bpy.context.view_layer.update()


def check_drape(obj, rig, reference, tolerance=0.002):
    """The bound cloth, deformed by the idle pose, must land back on the simulated drape."""
    graph = bpy.context.evaluated_depsgraph_get()
    posed = obj.evaluated_get(graph).data
    worst = max((obj.matrix_world @ posed.vertices[i].co - p).length for i, p in reference.items())
    assert worst < tolerance, f"{obj.name} drifts {worst:.4f} m from its drape"


def cloak_and_capelet(rig, body, hood, idle="Idle"):
    """Drape the cloak over the idle body and the hood's capelet over both, bind them, and give the
    cloak and hood their wool. Returns the cloak object; the capelet is joined into the hood."""
    scene = bpy.context.scene
    rig.animation_data.action = bpy.data.actions[idle]
    scene.frame_set(int(bpy.data.actions[idle].frame_range[0]))
    collider = posed_collider(body)
    points = [collider.matrix_world @ v.co for v in collider.data.vertices]
    neck = rig.matrix_world @ rig.pose.bones["neck"].head
    knee = rig.matrix_world @ rig.pose.bones["shin.L"].head
    collar = neck.z + 0.01
    hem = knee.z + 0.045

    pelvis_below = (rig.matrix_world @ rig.pose.bones["hips"].head).z - 0.045
    rows, columns = 24, 48
    cloak = hanging_tube(
        "garment-cloak", points, collar, hem, rows, columns,
        # Clasped at the throat, then open at the front so it falls behind the arms.
        opening=lambda t: 0.06 + 1.40 * min(1.0, max(0.0, (t - 0.03) / 0.28)),
        clearance=0.015,
        flare=lambda t: 0.065 * max(0.0, t - 0.3),
        folds=lambda t: 0.023 * min(1.0, max(0.0, (t - 0.08) / 0.5)),
        uv_repeat=(16, 16), seed=3,
    )
    thicken(cloak, 0.006)
    cloak_shape = {i: cloak.matrix_world @ v.co for i, v in enumerate(cloak.data.vertices)}
    bind(cloak, rig, collar=collar - (collar - hem) / rows * 1.5,
         pull={name: weight for name, weight in PULL.items() if not name.startswith("thigh")},
         pelvis_below=pelvis_below)
    attach(cloak, rig)
    check_drape(cloak, rig, cloak_shape)
    cloak.data.materials.clear()
    cloak.data.materials.append(wool("cloak", CLOAK))

    # The capelet rests on the body and the cloak, so worn together they never cross.
    over = posed_collider(body + [cloak])
    over_points = [over.matrix_world @ v.co for v in over.data.vertices]
    # The capelet starts inside the hood, so no gap opens between them.
    graph = bpy.context.evaluated_depsgraph_get()
    hood_points = [o.matrix_world @ v.co for o in hood for v in o.evaluated_get(graph).to_mesh().vertices]
    # High enough to lie inside the hood on both figures, so the cloth comes out from under its edge.
    top = collar + 0.045
    centre, half_x, half_y = slice_of(hood_points, top, 0.012)
    half_x, half_y = min(half_x, slice_of(over_points, top, 0.012)[1] + 0.02), min(half_y, slice_of(over_points, top, 0.012)[2] + 0.02)
    capelet_rows, capelet_columns = 8, 40
    capelet = hanging_tube(
        "capelet", over_points, top, collar - 0.16, capelet_rows, capelet_columns,
        ring=(centre, half_x - 0.008, half_y - 0.008),
        opening=lambda t: 0,
        clearance=0.006,
        flare=lambda t: 0.008 * t,
        folds=lambda t: 0.012 * min(1.0, t / 0.6),
        uv_repeat=(14, 5), seed=5,
    )
    thicken(capelet, 0.005)
    capelet_shape = {i: capelet.matrix_world @ v.co for i, v in enumerate(capelet.data.vertices)}
    bind(capelet, rig, collar=top - (top - collar + 0.16) / capelet_rows * 1.5)
    attach(capelet, rig)
    check_drape(capelet, rig, capelet_shape)
    material = wool("hood", HOOD)
    capelet.data.materials.append(wool("capelet", CAPELET))
    for o in hood:
        o.data.materials.clear()
        o.data.materials.append(material)
    for o in hood:
        # The pack's UVs span one texture: repeat the weave across them at cloth scale.
        layer = o.data.uv_layers.active
        if layer:
            for loop in layer.data:
                loop.uv = loop.uv * 6
    for o in (collider, over):
        bpy.data.objects.remove(o, do_unlink=True)
    scene.frame_set(0)
    rig.animation_data.action = None
    return cloak, capelet
