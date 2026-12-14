"""Legs and boots as clothing: padded trousers, mail chausses and heavy boots, built from the pieces they are worn over.

build_quaternius.py calls `add_leg_layers` after the torso layers. The method is the torso's (figure_layers.py): each layer
is a copy of the one under it, pushed out along its normals turned away from the leg bone axes, the offset smoothed over the
mesh, bound with the same skin weights. The attachment points are in docs/design/equipment-craft.md ("Legs and boots as
clothing"); every layer prints `CHECK leg` lines at the waist, the knee and the ankle (gap to the layer under it, from the
rig's own bones), and `CHECK pose` lines in rest, walk, crouch and punch: the gap in that pose, vertices behind the
surface, the lowest boot vertex (the sole) and the top of the boot.
"""

import bpy
from mathutils import Vector

from figure_layers import (armour_material, attach, evaluated, outward_signs, project, push_out, quilting, rings)

# Layer name, the piece under it, its thickness in metres, its look: (colour, pattern, strength, metallic, roughness).
LEG_LAYERS = (
    ("garment-trousers-padded", "garment-trousers", 0.012, ((0.30, 0.22, 0.14), "quilt", 2.5, 0.0, 0.9)),
    ("garment-trousers-mail", "garment-trousers-padded", 0.008, ((0.5, 0.52, 0.56), "rings", 3.0, 0.85, 0.5)),
    ("garment-boots-heavy", "garment-boots", 0.006, ((0.11, 0.065, 0.04), "plain", 0.0, 0.0, 0.7)),
)
LEG_NAMES = tuple(name for name, _, _, _ in LEG_LAYERS)
LEG_BONES = ("thigh", "shin", "foot", "ball")
POSES = (("rest", "Idle"), ("walk", "Walk"), ("crouch", "Crouch"), ("strike", "Punch"))


def leg_segments(rig):
    """The rig's leg bones as (head, tail) pairs in world space: the axes the trousers and boots are wrapped round."""
    return [(rig.matrix_world @ b.head, rig.matrix_world @ b.tail) for b in rig.pose.bones
            if any(k in b.name.lower() for k in LEG_BONES)]


def look(piece, spec):
    import numpy as np
    colour, pattern, strength, metallic, roughness = spec
    height = {"quilt": quilting, "rings": rings}.get(pattern, lambda: np.full((256, 256), 0.5))()
    material = armour_material(piece.name, colour, height, strength, metallic, roughness)
    project(piece)
    piece.data.materials.clear()
    piece.data.materials.append(material)
    for polygon in piece.data.polygons:
        polygon.material_index = 0


def zones(rig):
    """Bands round the rig's own bones where the attachment points sit: the waist, the knee and the ankle."""
    z = {"waist": rig.matrix_world @ rig.pose.bones["hips"].head, "knee": rig.matrix_world @ rig.pose.bones["shin.L"].head,
         "ankle": rig.matrix_world @ rig.pose.bones["foot.L"].head}
    return {name: (p.z - 0.05, p.z + 0.05) for name, p in z.items()}


def lowest(obj):
    return min(v.z for v in evaluated(obj)[0])


def highest(obj):
    return max(v.z for v in evaluated(obj)[0])


def add_leg_layers(rig):
    """Add the leg layers, print their CHECK lines; returns the new objects."""
    objects = bpy.data.objects
    segments = leg_segments(rig)
    bands = zones(rig)
    made = []
    for name, under_name, thickness, spec in LEG_LAYERS:
        if under_name not in objects:
            print(f"CHECK leg {name} skipped: no {under_name}", flush=True)
            continue
        under = objects[under_name]
        piece = under.copy()
        piece.data = under.data.copy()
        bpy.context.scene.collection.objects.link(piece)
        piece.parent = None
        for modifier in list(piece.modifiers):
            piece.modifiers.remove(modifier)
        piece.matrix_world = under.matrix_world.copy()
        push_out(piece, thickness, segments)
        if name == "garment-boots-heavy":
            # The sole stays where the boot's sole is: pushing the boot out must not sink it into the ground.
            floor = min(v.co.z for v in under.data.vertices)
            for v in piece.data.vertices:
                v.co.z = max(v.co.z, floor)
            piece.data.update()
        piece.name = piece.data.name = name
        look(piece, spec)
        attach(piece, rig)
        verts, _, _ = evaluated(piece)
        uverts, _, _ = evaluated(under)
        for zone, (lo, hi) in bands.items():
            gaps = sorted((v - u).length * 1000 for v, u in zip(verts, uverts) if lo <= u.z <= hi)
            if gaps:
                print(f"CHECK leg {name} {zone} gap to {under_name} min {gaps[0]:.1f} max {gaps[-1]:.1f} mm of {thickness * 1000:.0f} over {len(gaps)} vertices", flush=True)
        print(f"PIECE {name} triangles {sum(len(p.vertices) - 2 for p in piece.data.polygons)} thickness {thickness * 1000:.0f} mm", flush=True)
        made.append(piece)
    pose_checks(rig, made, segments)
    cumulative, first = {}, {}
    for piece in made:
        _, under_name, thickness, _ = next(row for row in LEG_LAYERS if row[0] == piece.name)
        # A layer's slit edges are pushed apart by twice the thickness of every layer under it in its own chain (the padded
        # trousers, then the mail): a fixed reach closed the padded slit but left the mail with 75 boundary edges against 47.
        cumulative[piece.name] = cumulative.get(under_name, 0.0) + thickness
        first[piece.name] = first.get(under_name, thickness)
        close_seams(piece, SEAM_REACH + 2 * (cumulative[piece.name] - first[piece.name]))
    return made


SEAM_REACH = 0.03


def boundary_count(bm):
    return sum(1 for e in bm.edges if e.is_boundary)


def close_seams(piece, reach=SEAM_REACH):
    """The original trousers are cut open along the outer leg and the rear; weld boundary vertices closer than SEAM_REACH
    so a layer pushed out of them does not show that slit (`reach`: how far apart the two edges may be). Printed before and after: boundary edges left are the real edges
    (waist, hems, the cut itself when it is wider than the reach)."""
    import bmesh

    bm = bmesh.new()
    bm.from_mesh(piece.data)
    before = boundary_count(bm)
    edge_verts = [v for v in bm.verts if any(e.is_boundary for e in v.link_edges)]
    found = bmesh.ops.find_doubles(bm, verts=edge_verts, dist=reach)["targetmap"]
    bmesh.ops.weld_verts(bm, targetmap=found)
    after = boundary_count(bm)
    bm.to_mesh(piece.data)
    bm.free()
    piece.data.update()
    print(f"CHECK leg {piece.name} seam: boundary edges {before} to {after}, {len(found)} vertices welded within {reach * 1000:.0f} mm", flush=True)


def pose_checks(rig, layers, segments):
    """In each pose: the gap between every layer and the one under it (vertex i of the layer comes from vertex i of the piece
    under it, so a two-sided shell does not fool it), vertices that end up behind the surface, and for the boots the lowest and
    the highest vertex: the sole against the ground, the top of the boot against the ankle."""
    objects = bpy.data.objects
    signs = {name: outward_signs(objects[name], segments) for name in [layer.name for layer in layers] + ["garment-trousers", "garment-boots"] if name in objects}
    for label, clip in POSES:
        action = bpy.data.actions.get(clip)
        if action is None:
            print(f"CHECK pose {label} no clip {clip}", flush=True)
            continue
        rig.animation_data.action = action
        if action.slots:
            rig.animation_data.action_slot = action.slots[0]
        bpy.context.scene.frame_set(int((action.frame_range[0] + action.frame_range[1]) / 2))
        bpy.context.view_layer.update()
        for layer, (name, under_name, thickness, _) in zip(layers, [row for row in LEG_LAYERS if row[0] in {layer.name for layer in layers}]):
            verts, _, _ = evaluated(layer)
            uverts, _, unormals = evaluated(objects[under_name])
            gaps = [(v - u).length * 1000 for v, u in zip(verts, uverts)]
            sunk = sum(1 for v, u, n, g in zip(verts, uverts, unormals, signs[under_name]) if (v - u).dot(n * g) < 0)
            off = sum(1 for d in gaps if d < 0.7 * thickness * 1000 or d > 1.3 * thickness * 1000)
            print(f"CHECK pose {label} ({clip}) {layer.name} over {under_name}: gap min {min(gaps):.1f} max {max(gaps):.1f} mm of {thickness * 1000:.0f}, {off} of {len(gaps)} outside 70 to 130 percent, {sunk} behind the surface", flush=True)
        for boots in ("garment-boots", "garment-boots-heavy"):
            if boots in objects:
                print(f"CHECK pose {label} ({clip}) {boots} sole z {lowest(objects[boots]):.3f} top z {highest(objects[boots]):.3f}", flush=True)
