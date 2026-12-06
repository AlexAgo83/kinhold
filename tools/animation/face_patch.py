"""The front of the base head that carries a face, shared by the face bake and the figure build.

bake_faces.py takes the faces of the head that the projected old faces reach, fills the holes inside them,
and records their centres; the build finds the same faces by those centres. Positions are the rest pose in
world space. glTF splits vertices along UV seams, so neighbours are found by position, not vertex index.
"""

MATCH = 0.0005  # metres: how close a face centre must be to a recorded one


def _key(obj, index):
    p = obj.matrix_world @ obj.data.vertices[index].co
    return (round(p.x, 5), round(p.y, 5), round(p.z, 5))


def fill_holes(obj, faces):
    """faces plus the pieces of the mesh they enclose: pieces they touch, except the largest (the rest of the
    head). Pieces apart from them (other islands of the mesh) stay outside."""
    by_point = {}
    for p in obj.data.polygons:
        for v in p.vertices:
            by_point.setdefault(_key(obj, v), []).append(p.index)
    inside, seen, pieces = set(faces), set(faces), []
    edge = {_key(obj, v) for i in faces for v in obj.data.polygons[i].vertices}
    for start in range(len(obj.data.polygons)):
        if start in seen:
            continue
        piece, pending = [], [start]
        seen.add(start)
        while pending:
            i = pending.pop()
            piece.append(i)
            for v in obj.data.polygons[i].vertices:
                for j in by_point[_key(obj, v)]:
                    if j not in seen:
                        seen.add(j)
                        pending.append(j)
        pieces.append(piece)
    touching = [piece for piece in pieces
                if any(_key(obj, v) in edge for i in piece for v in obj.data.polygons[i].vertices)]
    touching.sort(key=len)
    for piece in touching[:-1]:
        inside.update(piece)
    return sorted(inside)


def cut_points(obj, faces):
    """Positions where the faces meet the rest of the mesh (the mesh's own openings are not cuts)."""
    inside = set(faces)
    sides = {}
    for p in obj.data.polygons:
        keys = [_key(obj, v) for v in p.vertices]
        for i in range(len(keys)):
            sides.setdefault(tuple(sorted((keys[i], keys[i - 1]))), set()).add(p.index in inside)
    return {point for edge, side in sides.items() if side == {True, False} for point in edge}


def centres(obj, faces):
    return [list(obj.matrix_world @ obj.data.polygons[i].center) for i in faces]


def faces_at(obj, recorded):
    """The faces of obj whose centres match the recorded ones; every recorded centre must match one."""
    from mathutils import Vector, kdtree
    tree = kdtree.KDTree(len(obj.data.polygons))
    for p in obj.data.polygons:
        tree.insert(obj.matrix_world @ p.center, p.index)
    tree.balance()
    found = set()
    for centre in recorded:
        _, index, distance = tree.find(Vector(centre))
        assert distance < MATCH, f"no face of {obj.name} at {centre}: the head changed since the faces were baked"
        found.add(index)
    assert len(found) == len(recorded), "two recorded centres match one face"
    return found


def uv_rect(obj, faces, pad):
    """The UV bounds of the faces, grown by pad, as (u0, v0, u1, v1)."""
    uv = obj.data.uv_layers[0].data
    us, vs = [], []
    for i in faces:
        for loop in obj.data.polygons[i].loop_indices:
            us.append(uv[loop].uv.x)
            vs.append(uv[loop].uv.y)
    return (min(us) - pad, min(vs) - pad, max(us) + pad, max(vs) + pad)


def base_texture(material):
    """The image node that feeds the material's base colour, through any nodes between them."""
    bsdf = next(n for n in material.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    pending = [link.from_node for link in bsdf.inputs["Base Color"].links]
    while pending:
        node = pending.pop()
        if node.type == "TEX_IMAGE":
            return node
        pending += [link.from_node for socket in node.inputs for link in socket.links]
    raise ValueError(f"{material.name} has no base colour texture")
