"""Measure the real bodies of the game for the items that are worn or carried on them: the head, and the bones and torso.

Run through Blender 4.2 or later, on the built figure of a body:
blender -b --python-exit-code 1 -P tools/animation/body_reference.py -- FIGURE.glb OUT.json

It reads the figure's own helmet (`garment-helmet`, the piece `src/render/figure-helmets.ts` seats every generated helmet on)
and the bare skin, and writes the envelope of the body in the helmet frame, the one every modelled helmet is built in:
the helmet's brim width is 1, its brim plane is height 0, the front is toward -Y, x grows to the figure's left.
`rows` give, from the head down to the shoulders, the box the skin fills
(the box it fills at that height: x0..x1 across, y0..y1 front to back). Every length is in helmet units: multiply by `brim_m` for metres.
`bones` (head and tail of every bone), `torso` (the clothed torso box per height) and `sole_z` are in metres, in the
figure's own frame; tools/animation/proportions.py reads them. Every line starting with CHECK is a measure.
"""

import json
import sys

import bpy
from mathutils import Vector

STEP = 0.04
TOP = 0.75
BOTTOM = -2.2


def world_points(objects):
    """The vertices in the figure's current pose, in world space (the helmet hangs from the head bone, so both
    the helmet and the skin must be read the same way)."""
    graph = bpy.context.evaluated_depsgraph_get()
    found = []
    for obj in objects:
        evaluated = obj.evaluated_get(graph)
        mesh = evaluated.to_mesh()
        found += [evaluated.matrix_world @ v.co for v in mesh.vertices]
        evaluated.to_mesh_clear()
    return found


source, output = sys.argv[sys.argv.index("--") + 1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=source)
# The import leaves the figure in the pose the file ends on (a sneak, leaning forward). Pieces are looked at and worn in the
# idle stance, so the reference is read in it too, the same way tools/animation/render_worn_views.py puts the figure.
rig = next(o for o in bpy.data.objects if o.type == "ARMATURE")
idle = bpy.data.actions.get("Idle_rig")
if idle is not None:
    rig.animation_data_create().action = idle
    if getattr(idle, "slots", None):
        rig.animation_data.action_slot = idle.slots[0]
    bpy.context.scene.frame_set(int(idle.frame_range[0]))
else:
    rig.data.pose_position = "REST"
bpy.context.view_layer.update()
helmet = next(o for o in bpy.data.objects if o.name == "garment-helmet")
meshes = [helmet, *[c for c in helmet.children_recursive if c.type == "MESH"]]
points = world_points([m for m in meshes if m.type == "MESH"])
low = Vector((min(p[i] for p in points) for i in range(3)))
high = Vector((max(p[i] for p in points) for i in range(3)))
brim = high.x - low.x
centre = Vector(((low.x + high.x) / 2, (low.y + high.y) / 2, low.z))
# The face-a head and the skin of the head and neck: what a worn piece has to clear. (The shoulders are not measured yet.)
skin = [o for o in bpy.data.objects if o.type == "MESH" and o.name in ("head-face-a", "skin-head", "skin")]
cloud = []
for p in world_points(skin):
    q = (p - centre) / brim
    if BOTTOM <= q.z <= TOP and abs(q.x) < 1.6 and abs(q.y) < 1.6:
        cloud.append(q)
# Per height, the box the skin fills in the plane (west/east x0..x1, front/back y0..y1), read over three bands so
# the sparse meshes leave no gap. A worn piece lofts its rings from these boxes.
rows = []
z = TOP
while z > BOTTOM:
    near = [q for q in cloud if z - STEP * 2.5 <= q.z < z + STEP * 1.5]
    # The skin panel also holds the arms and hands: keep to the head and the neck.
    near = [q for q in near if (q.x * q.x + q.y * q.y) ** 0.5 < (0.45 if z > -0.2 else 0.6)]
    if near:
        rows.append({"z": round(z - STEP / 2, 3), "x0": round(min(q.x for q in near), 3), "x1": round(max(q.x for q in near), 3),
                     "y0": round(min(q.y for q in near), 3), "y1": round(max(q.y for q in near), 3)})
    z -= STEP
head = [q for q in cloud if 0 < q.z < TOP]
brow = [q for q in cloud if abs(q.z) < STEP]
print("CHECK", source, "brim", round(brim, 4), "m, head height", round(max(q.z for q in head), 3), "units")
print("CHECK head width at the brow", round(max(q.x for q in brow) - min(q.x for q in brow), 3), "depth",
      round(max(q.y for q in brow) - min(q.y for q in brow), 3), "units")
neck = [r for r in rows if -0.55 < r["z"] < -0.4]
for r in rows[::5]:
    print("CHECK row z", r["z"], "x", r["x0"], r["x1"], "y", r["y0"], r["y1"])
print("CHECK neck width", round(max(r["x1"] - r["x0"] for r in neck), 3) if neck else None, "units")


def landmarks():
    """The rest of the body in metres, in the figure's frame (z up, front toward -Y, x to the figure's left): the
    head and tail of every bone (hands, forearms, hips, spine, feet: where a grip, a sheath or a strap goes) and,
    every 5 cm, the box the clothed torso fills (the shoulders, the waist, the back plane for a pack)."""
    rig = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    bones = {b.name: {"head": [round(v, 3) for v in rig.matrix_world @ b.head_local],
                      "tail": [round(v, 3) for v in rig.matrix_world @ b.tail_local]} for b in rig.data.bones}
    clothes = [o for o in bpy.data.objects if o.type == "MESH" and o.name in ("garment-tunic", "garment-shirt", "garment-trousers")]
    # Inside the arms: the torso, not the sleeves.
    cloud = [p for p in world_points(clothes) if abs(p.x) < 0.24]
    bottom = min(p.z for p in world_points([o for o in bpy.data.objects if o.type == "MESH" and o.name.startswith("skin")]))
    torso = []
    z = bottom + 0.3
    while z < max(p.z for p in cloud):
        near = [p for p in cloud if z <= p.z < z + 0.05]
        if near:
            torso.append({"z": round(z + 0.025, 3), "x0": round(min(p.x for p in near), 3), "x1": round(max(p.x for p in near), 3),
                          "y0": round(min(p.y for p in near), 3), "y1": round(max(p.y for p in near), 3)})
        z += 0.05
    return {"bones": bones, "torso": torso, "sole_z": round(bottom, 3)}


def mantle():
    """Where the body's outer surface (skin and tunic) stands round the neck and over the shoulders, in the helmet frame:
    every 5 cm from the jaw down to the top of the chest (the chest below is not draped), 48 radii by ray from the axis of the neck, front first and turning to the
    figure's left (the order of `ring_points` in build_helmet_variants.py). A coif's cape is built on these."""
    from math import cos, pi, sin
    from mathutils.bvhtree import BVHTree
    names = ("head-face-a", "garment-tunic", "garment-shirt")
    verts, polys = [], []
    graph = bpy.context.evaluated_depsgraph_get()
    for obj in (o for o in bpy.data.objects if o.type == "MESH" and (o.name in names or o.name.startswith("skin"))):
        evaluated = obj.evaluated_get(graph)
        mesh = evaluated.to_mesh()
        base = len(verts)
        verts += [(evaluated.matrix_world @ v.co - centre) / brim for v in mesh.vertices]
        polys += [tuple(base + i for i in poly.vertices) for poly in mesh.polygons]
        evaluated.to_mesh_clear()
    tree = BVHTree.FromPolygons([tuple(v) for v in verts], polys)
    rows, last = [], (0.0, 0.0)
    z = -0.2
    while z >= -0.6 - 1e-6:
        # One axis for every height, inside the head, the neck and the chest alike, so the rings turn the same way and the
        # cape does not twist between rows.
        cx, cy = 0.0, 0.05
        radii = []
        for k in range(48):
            a = 2 * pi * k / 48
            d = Vector((sin(a), -cos(a), 0.0))
            origin, best = Vector((cx, cy, z)), 0.0
            for _ in range(6):  # the outermost surface along the ray: skin, then the tunic over it
                hit = tree.ray_cast(origin, d, 0.9)
                if hit[0] is None:
                    break
                dist = (hit[0] - Vector((cx, cy, z))).length
                if dist > 0.75:
                    break
                best, origin = dist, hit[0] + d * 0.002
            radii.append(round(best, 3))
        misses = sum(1 for r in radii if r == 0.0)
        for k in range(48):  # a ray that met nothing takes its neighbours' radius
            if radii[k] == 0.0:
                near_ok = [radii[(k + j) % 48] for j in (1, -1, 2, -2, 3, -3, 4, -4) if radii[(k + j) % 48] > 0.0]
                radii[k] = round(sum(near_ok[:2]) / len(near_ok[:2]), 3) if near_ok else 0.3
        print("CHECK mantle z", round(z, 3), "centre", round(cx, 3), round(cy, 3), "front", radii[0], "side", radii[12], "back", radii[24], "rays with no hit", misses)
        rows.append({"z": round(z, 3), "cx": round(cx, 3), "cy": round(cy, 3), "r": radii})
        z -= 0.05
    # A light blur along the ring and down the rows: the skin's folds and the tunic's creases are not worth following.
    for _ in range(2):
        for row in rows:
            r = row["r"]
            row["r"] = [round((r[k - 1] + 2 * r[k] + r[(k + 1) % 48]) / 4, 3) for k in range(48)]
    for i in range(1, len(rows) - 1):
        rows[i]["r"] = [round((rows[i - 1]["r"][k] + 2 * rows[i]["r"][k] + rows[i + 1]["r"][k]) / 4, 3) for k in range(48)]
    return rows


def surface():
    """The outer surface of the head's lower half, the neck, the shoulders and the chest (skin and tunic), in the helmet frame,
    thinned to a 2 cm grid by vertex clustering, as OBJ text. A coif is snapped onto it at a constant gap and measured against it."""
    names = ("head-face-a", "garment-tunic", "garment-shirt")
    cell = 0.02
    ids, verts, faces, seen = {}, [], [], set()
    graph = bpy.context.evaluated_depsgraph_get()
    for obj in (o for o in bpy.data.objects if o.type == "MESH" and (o.name in names or o.name.startswith("skin"))):
        evaluated = obj.evaluated_get(graph)
        mesh = evaluated.to_mesh()
        local = []
        for v in mesh.vertices:
            q = (evaluated.matrix_world @ v.co - centre) / brim
            if -0.9 <= q.z <= -0.05 and abs(q.x) < 0.8 and abs(q.y) < 0.8:
                key = (round(q.x / cell), round(q.y / cell), round(q.z / cell))
                if key not in ids:
                    ids[key] = len(verts)
                    verts.append(Vector((key[0] * cell, key[1] * cell, key[2] * cell)))
                local.append(ids[key])
            else:
                local.append(None)
        for poly in mesh.polygons:
            corner = [local[i] for i in poly.vertices]
            if None in corner:
                continue
            for i in range(1, len(corner) - 1):
                tri = (corner[0], corner[i], corner[i + 1])
                if len(set(tri)) == 3 and tuple(sorted(tri)) not in seen:
                    seen.add(tuple(sorted(tri)))
                    faces.append(tri)
        evaluated.to_mesh_clear()
    lines = ["v %.3f %.3f %.3f" % tuple(v) for v in verts] + ["f %d %d %d" % (a + 1, b + 1, c + 1) for a, b, c in faces]
    return "\n".join(lines) + "\n", len(verts), len(faces)


text, count, triangles = surface()
with open(output[: -len(".json")] + "-surface.obj", "w") as f:
    f.write(text)
print("CHECK surface", count, "points", triangles, "triangles")
body = landmarks()
body["mantle"] = mantle()
print("CHECK bones", len(body["bones"]), "torso rows", len(body["torso"]), "sole", body["sole_z"])
with open(output, "w") as f:
    json.dump({"pose": "idle" if idle is not None else "rest", "brim_m": round(brim, 4), "step": STEP, "rows": rows, **body}, f, separators=(",", ":"))
print("CHECK wrote", output, len(rows), "rows")
