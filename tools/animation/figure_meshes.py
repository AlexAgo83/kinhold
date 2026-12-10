"""Repair the shared skin and swappable faces before exporting the figures."""

import bmesh
import bpy
from math import atan2, cos, pi, sin
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from figure_texture import material_image, patch_back_neck, pixels, sample as sample_texture


def keep_faces(obj, wanted, preserve_normals=False):
    """Cut faces without creating a lighting seam on the skin that meets another panel."""
    data = obj.data
    mesh = bmesh.new()
    mesh.from_mesh(data)
    if preserve_normals:
        normals = [tuple(normal.vector) for normal in data.corner_normals]
        source = mesh.loops.layers.int.new("source_corner")
        for face in mesh.faces:
            loops = {data.loops[i].vertex_index: i for i in data.polygons[face.index].loop_indices}
            for loop in face.loops:
                loop[source] = loops[loop.vert.index]
    bmesh.ops.delete(mesh, geom=[f for f in mesh.faces if not wanted(f)], context="FACES")
    mesh.to_mesh(data)
    mesh.free()
    if preserve_normals:
        source = data.attributes["source_corner"]
        kept = [normals[corner.value] for corner in source.data]
        data.attributes.remove(source)
        data.normals_split_custom_set(kept)


# Boot and trouser cuffs can end anywhere on the same calf bone.
SKIN_REGIONS = (
    ("skin-tunic+shirt", ("spine_", "clavicle_")),
    ("skin-shirt", ("upperarm_", "lowerarm_")),
    ("skin-gloves", ("hand_", "thumb_", "index_", "middle_", "ring_", "pinky_")),
    ("skin-trousers", ("pelvis", "thigh_")),
    ("calf", ("calf_",)),
    ("skin-boots", ("foot_", "ball_")),
)


def split_body(body, boots, trousers, sleeves=()):
    """Hide the skin a shell physically covers, keeping skin across the openings of either cuff."""
    def cuffs(obj, bound):
        points = [obj.matrix_world @ v.co for v in obj.data.vertices]
        return {side: bound(p.z for p in points if p.x * side > 0) for side in (-1, 1)}

    boot_top = cuffs(boots, max)
    trouser_hem = cuffs(trousers, min)
    groups = {g.index: g.name for g in body.vertex_groups}
    world = body.matrix_world

    def region(face):
        weight = {}
        for v in face.verts:
            for g in body.data.vertices[v.index].groups:
                name = groups[g.group]
                key = "skin-sleeves+shirt" if name.startswith(sleeves) else next(
                    (r for r, bones in SKIN_REGIONS if name.startswith(bones)), "skin")
                weight[key] = weight.get(key, 0) + g.weight
        best = max(weight, key=weight.get) if weight else "skin"
        if best != "calf":
            return best
        points = [world @ v.co for v in face.verts]
        side = 1 if sum(p.x for p in points) > 0 else -1
        # Keep faces that straddle a cuff: the skin continues under the garment's edge.
        covers = []
        if max(p.z for p in points) < boot_top[side] - 0.018:
            covers.append("boots")
        if min(p.z for p in points) > trouser_hem[side] + 0.018:
            covers.append("trousers")
        # The calf under the boots alone is its own panel: a generated boot hides the bare foot
        # (`skin-boots`) but not the calf, which a low boot leaves showing.
        return "skin-" + "+".join(covers + ["calf"] if covers == ["boots"] else covers or ["shins"])

    mesh = bmesh.new()
    mesh.from_mesh(body.data)
    owner = [region(f) for f in mesh.faces]
    mesh.free()
    for name in sorted(set(owner)):
        piece = body.copy()
        piece.data = body.data.copy()
        bpy.context.scene.collection.objects.link(piece)
        keep_faces(piece, lambda f, name=name: owner[f.index] == name, preserve_normals=True)
        piece.name = piece.data.name = name
    bpy.data.objects.remove(body, do_unlink=True)


def project_neck(meshes, rig):
    """Sample the body neck triangles for their UVs and vertex-by-vertex shape displacements."""
    body = meshes["skin"]
    cap = meshes["skin-head"]
    neck = (rig.matrix_world @ rig.data.bones["neck"].head_local).z
    head = (rig.matrix_world @ rig.data.bones["head"].head_local).z
    keys = [key.name for key in body.data.shape_keys.key_blocks[1:]]
    vertices, triangles, attributes = [], [], []
    for part in (body, cap, meshes["skin-tunic"]):
        part.data.calc_loop_triangles()
        offset = len(vertices)
        vertices.extend(part.matrix_world @ v.co for v in part.data.vertices)
        for triangle in part.data.loop_triangles:
            if min(vertices[offset + i].z for i in triangle.vertices) < neck - 0.045:
                continue
            triangles.append(tuple(offset + i for i in triangle.vertices))
            attributes.append((part, tuple(triangle.vertices)))
    tree = BVHTree.FromPolygons(vertices, triangles, all_triangles=True)

    def sample(point):
        hit, _, index, _ = tree.find_nearest(point)
        a, b, c = (vertices[i] for i in triangles[index])
        u, v, w = b - a, c - a, hit - a
        uu, uv, vv = u.dot(u), u.dot(v), v.dot(v)
        denom = uu * vv - uv * uv
        beta = (vv * w.dot(u) - uv * w.dot(v)) / denom
        gamma = (uu * w.dot(v) - uv * w.dot(u)) / denom
        return (*attributes[index], (1 - beta - gamma, beta, gamma))

    for face in (m for name, m in meshes.items() if name.startswith("head-face-")):
        face.shape_key_add(name="Basis")
        targets = {name: face.shape_key_add(name=name) for name in keys}
        inverse = face.matrix_world.inverted().to_3x3()
        for v in face.data.vertices:
            p = face.matrix_world @ v.co
            if p.z >= head + 0.015:
                continue
            part, indices, weights = sample(p)
            influence = max(0, min(1, (head + 0.015 - p.z) / 0.045))
            for name, target in targets.items():
                source = part.data.shape_keys.key_blocks[name]
                delta = sum(((source.data[i].co - part.data.vertices[i].co) * w
                             for i, w in zip(indices, weights)), Vector())
                target.data[v.index].co += inverse @ (part.matrix_world.to_3x3() @ delta) * influence

        patch_back_neck(face, head)


def repair_hands(mesh, rig):
    """Cut each fused hand at the palm and model a small palm, thumb and four curved fingers."""
    bm = bmesh.new()
    bm.from_mesh(mesh.data)
    uv_layer = bm.loops.layers.uv.active
    deform = bm.verts.layers.deform.verify()
    shapes = list(bm.verts.layers.shape.values())
    colors = pixels(material_image(mesh.data.materials[0]))
    world = mesh.matrix_world
    local = world.inverted()
    for side in ("L", "R"):
        joint = rig.data.bones[f"hand.{side}"]
        wrist = rig.matrix_world @ joint.head_local
        down = (rig.matrix_world @ joint.tail_local - wrist).normalized()
        across = down.cross(Vector((0, 0, 1))).normalized()
        if across.y > 0:
            across.negate()
        normal = across.cross(down).normalized()
        # The imported rig has an intentionally long hand bone. Fit the hand to the
        # hand-weighted vertices rather than using the bone's display length.
        group = mesh.vertex_groups[joint.name].index
        hand = [v for v in bm.verts if v[deform].get(group, 0) > 0.45]
        length = max((world @ v.co - wrist).dot(down) for v in hand)
        cut = length * 0.29
        center = wrist + down * cut
        uv_candidates = [
            loop[uv_layer].uv.copy()
            for v in hand if abs((world @ v.co - wrist).dot(down) - cut) < length * 0.12
            for loop in v.link_loops
        ]
        # Pick an actual skin texel near the wrist. The average UV can land
        # between islands, where the atlas contains black padding.
        def brightness(uv):
            return float(sample_texture(colors, uv).mean())
        uv_candidates.sort(key=brightness)
        uv = uv_candidates[round((len(uv_candidates) - 1) * 0.70)]
        geometry = set(hand)
        for v in hand:
            geometry.update(v.link_edges)
            geometry.update(v.link_faces)
        split = bmesh.ops.bisect_plane(
            bm, geom=list(geometry), dist=0.00001, plane_co=local @ center,
            plane_no=world.to_3x3().transposed() @ down, clear_outer=True,
        )
        collar = [v for v in split["geom_cut"] if isinstance(v, bmesh.types.BMVert)]
        if not collar:
            raise ValueError(f"No wrist opening for {side}")
        # Weld the cut border across UV seams, then start the palm at that
        # same border so the wrist remains a continuous surface when it bends.
        bmesh.ops.remove_doubles(bm, verts=collar, dist=0.00005)
        collar = [v for v in collar if v.is_valid]
        center = sum((world @ v.co for v in collar), Vector()) / len(collar)

        def angle(vertex):
            offset = world @ vertex.co - center
            return atan2(offset.dot(normal), offset.dot(across))

        collar.sort(key=angle)
        continuous = len(collar) >= 3 and all(
            bm.edges.get((v, collar[(i + 1) % len(collar)])) is not None
            for i, v in enumerate(collar)
        )
        width = max(0.012, min(0.022, length * 0.33))

        def tube(points, widths, thicknesses, start=None):
            rings = [start] if start else []
            angles = [angle(v) for v in start] if start else [i * 2 * pi / 10 for i in range(10)]
            for point, radius, depth in zip(points, widths, thicknesses):
                ring = []
                for theta in angles:
                    vertex = bm.verts.new(local @ (point + across * (radius * cos(theta))
                                                  + normal * (depth * sin(theta))))
                    vertex[deform][group] = 1
                    for shape in shapes:
                        vertex[shape] = vertex.co
                    ring.append(vertex)
                rings.append(ring)
            faces = [bm.faces.new(tuple(rings[-1]))]
            if not start:
                faces.append(bm.faces.new(tuple(reversed(rings[0]))))
            for a, b in zip(rings, rings[1:]):
                for i in range(len(a)):
                    j = (i + 1) % len(a)
                    faces.append(bm.faces.new((a[i], a[j], b[j], b[i])))
            for face in faces:
                face.smooth = True
                for loop in face.loops:
                    loop[uv_layer].uv = uv

        palm_start = center - down * (length * 0.19)
        palm_end = center + down * (length * 0.33)
        wrist_width = max(abs((world @ v.co - center).dot(across)) for v in collar)
        wrist_depth = max(abs((world @ v.co - center).dot(normal)) for v in collar)
        palm_tip = palm_end + down * length * 0.04
        if continuous:
            tube([center.lerp(palm_end, 0.40), palm_end, palm_tip],
                 [width, width * 0.96, width * 0.83],
                 [width * 0.64, width * 0.50, width * 0.30], start=collar)
        else:
            tube([palm_start, center, palm_end, palm_tip],
                 [wrist_width * 0.8, wrist_width, width * 0.96, width * 0.83],
                 [wrist_depth * 0.8, wrist_depth, width * 0.50, width * 0.30])
        for i, length_ratio in enumerate((0.42, 0.48, 0.44, 0.35)):
            offset = (1.5 - i) * width * 0.48
            radius = width * (0.25 - i * 0.013)
            base = palm_end + across * offset
            reach = length * length_ratio
            curl = normal * (width * (0.52 + i * 0.085))
            tube([base - down * (length * 0.05),
                  base + down * reach * 0.52 + curl * 0.30,
                  base + down * reach * 0.96 + curl,
                  base + down * reach + curl * 1.10],
                 [radius, radius, radius * 0.78, radius * 0.35],
                 [radius, radius, radius * 0.75, radius * 0.35])
        thumb = center + across * width * 0.73
        tube([thumb, thumb + across * width * 0.61 + down * length * 0.12,
              thumb + across * width * 0.95 + down * length * 0.29 + normal * width * 0.24,
              thumb + across * width * 0.99 + down * length * 0.34 + normal * width * 0.30],
             [width * 0.44, width * 0.34, width * 0.26, width * 0.12],
             [width * 0.42, width * 0.34, width * 0.26, width * 0.12])

    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(mesh.data)
    bm.free()

    # Average the geometric normal across UV splits only on the wrist and forearm.
    data = mesh.data
    groups = {mesh.vertex_groups[f"{bone}.{s}"].index
              for s in ("L", "R") for bone in ("forearm", "hand")}
    smooth = {v.index for v in data.vertices if any(g.group in groups and g.weight > 0.2 for g in v.groups)}
    normals = {}
    for polygon in data.polygons:
        for index in polygon.vertices:
            if index in smooth:
                key = tuple(round(v, 5) for v in data.vertices[index].co)
                normals[key] = normals.get(key, Vector()) + polygon.normal * polygon.area
    data.normals_split_custom_set([
        normals[tuple(round(v, 5) for v in data.vertices[loop.vertex_index].co)].normalized()
        if loop.vertex_index in smooth and tuple(round(v, 5) for v in data.vertices[loop.vertex_index].co) in normals
        else normal.vector
        for loop, normal in zip(data.loops, data.corner_normals)
    ])
