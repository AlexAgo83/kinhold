"""Fit the generated boots to a figure as variants of its own boots.

build_quaternius.py calls `add_generated_boots` once the bones carry the game's names. Each
`tools/animation/boots/boot-<variant>.glb` (a right boot from prepare_generated_boot.py) becomes
`garment-boots-<variant>`, one boot per foot, skinned to the rig like the boots it replaces:
- each foot's boot is as long as the figure's own boot on that foot, its heel and sole where that boot's
  are, so the figure stands at the same height in either; the left foot takes the right boot mirrored;
- every vertex takes the averaged weights of the nearest vertices of the original boot and the leg skin
  on its side, so the shaft bends with the calf as the skin under it does;
- the shaft, with the cap that closes the generator's opening, is pushed out wherever the bare leg or
  the trousers would show through it, at rest.
The game hides the bare foot (`skin-boots`) under every variant and keeps the leg skin, which the shaft
covers or leaves showing above a low boot.
"""

import bpy
from mathutils import Matrix, Vector
from mathutils.kdtree import KDTree
from typing import NamedTuple

from garment_cloth import attach

# What the shaft must clear: the leg skin left under a variant (the bare foot is hidden) and the trousers.
LEGS = ("skin-boots+calf", "skin-boots+trousers", "skin-shins", "skin-trousers", "garment-trousers")
# How far out of the leg the shaft is held, and the push rounds smoothed into the shaft around them.
CLEARANCE = 0.006
BAND = 0.01
# Past this a ring would read as a flared bucket; what still crosses is left for the crossing report.
WIDEST = 1.3
# A boot whose shaft reaches the original boot's top hides the calf panel the original hides. The laced
# boot's shaft is short: it is drawn up to that top, as the riding boot's already is, or bare shin shows.
TALL = ("boot-laced", "boot-riding")
# Where a drawn-up shaft starts: above it, the foot and the ankle keep the generator's shape.
SHAFT = 0.03
# Half the width of the bend at the ball of the foot: in front of it the toe follows the ball bone whole.
BALL = 0.012


class Ball(NamedTuple):
    """The ball of one foot: where its bone starts, its name, and the foot bone behind it."""
    head: Vector
    name: str
    foot: str

    @property
    def y(self):
        return self.head.y


def world_points(obj):
    return [obj.matrix_world @ v.co for v in obj.data.vertices]


def place(generated, original, side, knee, ankle, calf, tall):
    """A copy of the generated right boot on one foot of the original boots, in world space; a tall boot's
    shaft is drawn up to a hand's width below the knee."""
    points = [p for p in world_points(original) if p.x * side > 0]
    lo = Vector([min(p[i] for p in points) for i in range(3)])
    hi = Vector([max(p[i] for p in points) for i in range(3)])
    boot = generated.copy()
    boot.data = generated.data.copy()
    bpy.context.scene.collection.objects.link(boot)
    made = [v.co for v in generated.data.vertices]
    wide = max(p.x for p in made) - min(p.x for p in made)
    length = hi.y - lo.y
    # The generator makes chunky boots: no wider than the figure's own, or they read as clogs.
    # Centred on the leg itself at the ankle: neither the bones nor the original boot's bounds sit there.
    fit = (Matrix.Translation((ankle.x, hi.y, lo.z)) @ Matrix.Scale(length, 4)
           @ Matrix.Scale(min(1, (hi.x - lo.x) / (wide * length)), 4, (1, 0, 0)))
    # The generated boot is a right boot, toe along -Y: the foot on the +X side takes it mirrored.
    if side > 0:
        fit = fit @ Matrix.Scale(-1, 4, (1, 0, 0))
    boot.parent = None
    boot.data.transform(fit)
    # The rest pose stands the legs apart: lean the shaft along the shin above the ankle, sole kept flat.
    lean = (calf - ankle) / (calf - ankle).z
    for v in boot.data.vertices:
        rise = max(0.0, v.co.z - ankle.z)
        v.co.x += lean.x * rise
        v.co.y += lean.y * rise
    # A shaft reaching the knee would cut into the bent leg: hold its top a hand's width below the joint.
    # A tall boot's shorter shaft is drawn up to that height too: at the original boot's top, the edge of the
    # hidden calf panel showed above it at every step.
    top = max(v.co.z for v in boot.data.vertices)
    start, rim = ankle.z + SHAFT, knee - 0.06
    if tall and start < top < rim:
        for v in boot.data.vertices:
            if v.co.z > start:
                v.co.z = start + (v.co.z - start) * (rim - start) / (top - start)
        top = rim
    if top > rim:
        boot.data.transform(Matrix.Translation((0, 0, lo.z)) @ Matrix.Scale((rim - lo.z) / (top - lo.z), 4, (0, 0, 1))
                            @ Matrix.Translation((0, 0, -lo.z)))
    if side > 0:
        boot.data.flip_normals()
    boot.matrix_world = Matrix.Identity(4)
    return boot


def clear_legs(boot, leg, floor, ankle):
    """Widen the shaft ring by ring until it clears the leg points; returns the largest widening.
    One scale a ring keeps the boot whole: pushing vertices out one by one tore the shaft and let skin through."""
    # Centre the collar on the leg with one shift, eased in from the ankle: the foot keeps its line and the shaft
    # stays whole (centring each ring on its own tore it, the rings' middles jumping from one to the next).
    top = max(v.co.z for v in boot.data.vertices)
    collar = [v.co.xy for v in boot.data.vertices if v.co.z > top - 0.03]
    around = [p.xy for p in leg if abs(p.z - (top - 0.015)) < 0.015]
    if collar and around:
        shift = sum(around, Vector((0, 0))) / len(around) - sum(collar, Vector((0, 0))) / len(collar)
        rise = max(0.01, top - 0.03 - ankle - 0.02)
        for v in boot.data.vertices:
            v.co.xy += shift * min(1.0, max(0.0, (v.co.z - ankle - 0.02) / rise))
    rings = {}
    for v in boot.data.vertices:
        if v.co.z > floor:
            rings.setdefault(round(v.co.z / BAND), []).append(v)
    fit = {}
    for band, ring in rings.items():
        section = [p for p in leg if abs(p.z - band * BAND) < BAND]
        if len(section) < 3:
            continue
        centre = sum((p.xy for p in section), Vector((0, 0))) / len(section)
        need = 1.0
        for v in ring:
            out = v.co.xy - centre
            if out.length < 1e-4:
                continue
            # How far the leg reaches in this vertex's direction, the clearance added.
            reach = max((p.xy - centre).dot(out.normalized()) for p in section) + CLEARANCE
            # The outer wall decides; the inner wall and the cap over the opening follow it.
            if out.length > 0.6 * reach:
                need = max(need, reach / out.length)
        fit[band] = (centre, min(need, WIDEST))
    widest = 1.0
    for band, ring in rings.items():
        # The largest of a ring and its neighbours, so no ring is left inside and the shaft swells smoothly.
        near = [fit[b] for b in (band - 1, band, band + 1) if b in fit]
        if not near:
            continue
        centre = fit.get(band, near[0])[0]
        scale = max(n[1] for n in near)
        widest = max(widest, scale)
        for v in ring:
            v.co.xy = centre + (v.co.xy - centre) * scale
    return round(widest, 3)


def skin(boot, rig, sources, side, ankle, ball):
    """Average the weights of the four nearest source vertices on the boot's side, keep the four heaviest bones.
    Under the ankle the foot is a stiff sole: the foot bone behind the ball, the ball bone in front of it, with a
    short bend between, so the toe neither curls nor creases along its length."""
    found = []
    for source in sources:
        names = {g.index: g.name for g in source.vertex_groups}
        for point, v in zip(world_points(source), source.data.vertices):
            groups = {names[g.group]: g.weight for g in v.groups
                      if g.weight > 0.01 and names[g.group] in rig.pose.bones}
            if groups and point.x * side > 0:
                found.append((point, groups))
    tree = KDTree(len(found))
    for i, (point, _) in enumerate(found):
        tree.insert(point, i)
    tree.balance()
    boot.vertex_groups.clear()
    for v in boot.data.vertices:
        total = {}
        for _, i, _ in tree.find_n(v.co, 4):
            for name, w in found[i][1].items():
                total[name] = total.get(name, 0) + w
        own = dict(sorted(total.items(), key=lambda item: -item[1])[:4])
        weight = sum(own.values())
        own = {name: w / weight for name, w in own.items()}
        # 1 under the ankle, easing to 0 over the next few centimetres, where the shaft's own weights take over.
        sole = min(1.0, max(0.0, (ankle.z + SHAFT - v.co.z) / SHAFT))
        if sole > 0:
            toe = min(1.0, max(0.0, (ball.y + BALL - v.co.y) / (2 * BALL)))
            stiff = {ball.name: toe, ball.foot: 1 - toe}
            own = {name: own.get(name, 0) * (1 - sole) + stiff.get(name, 0) * sole for name in {*own, *stiff}}
            own = {name: w for name, w in own.items() if w > 1e-4}
        weight = sum(own.values())
        for name, w in own.items():
            group = boot.vertex_groups.get(name) or boot.vertex_groups.new(name=name)
            group.add([v.index], w / weight, "REPLACE")


def add_generated_boots(rig, folder):
    """Add `garment-boots-<variant>` for every prepared boot in the folder; returns the new objects."""
    objects = bpy.data.objects
    original = objects["garment-boots"]
    legs = [objects[n] for n in LEGS if n in objects]
    sources = [original, *(o for o in legs if o.name.startswith("skin"))]
    made = []
    for path in sorted(folder.glob("boot-*.glb")):
        before = set(objects)
        bpy.ops.import_scene.gltf(filepath=str(path))
        new = [o for o in objects if o not in before]
        generated = next(o for o in new if o.type == "MESH")
        generated.data.transform(generated.matrix_world)
        boots = []
        for side in (-1, 1):
            floor = min(p.z for o in legs if o.name.startswith("skin") for p in world_points(o) if p.x * side > 0)
            # Take each foot's bones by where they stand, not by their side letter.
            joint = {n: max((rig.matrix_world @ rig.data.bones[f"{n}.{letter}"].head_local for letter in "LR"),
                            key=lambda p: p.x * side)
                     for n in ("shin", "foot")}
            # Where the leg's own surface is centred, at the ankle and near the top of a tall shaft.
            skin_points = [p for o in legs if o.name.startswith("skin") for p in world_points(o) if p.x * side > 0]
            calf_points = {p.to_tuple() for o in legs if o.name == "skin-boots+calf" for p in world_points(o)}

            def centre(height):
                ring = [p for p in skin_points if abs(p.z - height) < 0.015]
                return Vector(((min(p.x for p in ring) + max(p.x for p in ring)) / 2,
                               (min(p.y for p in ring) + max(p.y for p in ring)) / 2, height))

            ankle = centre(max(joint["foot"].z, floor + 0.02))
            calf = centre(joint["shin"].z - 0.1)
            tall = path.stem in TALL
            boot = place(generated, original, side, joint["shin"].z, ankle, calf, tall)
            # The skin only: trousers are fitted over the leg, not part of it. A tall boot leaves out the calf panel,
            # which reaches down to the heel: widening the laced boot's foot to clear it made it a third too long.
            leg = [p for p in skin_points if not (tall and p.to_tuple() in calf_points)]
            clear_legs(boot, leg, floor + 0.01, ankle.z)
            letter = next(n for n in "LR" if n == max("LR", key=lambda n: (rig.matrix_world @ rig.data.bones[f"foot.{n}"].head_local).x * side))
            ball = Ball(rig.matrix_world @ rig.data.bones[f"ball_{letter.lower()}"].head_local, f"ball_{letter.lower()}", f"foot.{letter}")
            skin(boot, rig, sources, side, ankle, ball)
            boots.append(boot)
        for o in new:
            bpy.data.objects.remove(o, do_unlink=True)
        bpy.ops.object.select_all(action="DESELECT")
        for boot in boots:
            boot.select_set(True)
        bpy.context.view_layer.objects.active = boots[0]
        bpy.ops.object.join()
        boot = boots[0]
        boot.name = boot.data.name = f"garment-{path.stem.replace('boot-', 'boots-')}"
        attach(boot, rig)
        print("BOOT", boot.name, "triangles", sum(len(p.vertices) - 2 for p in boot.data.polygons))
        made.append(boot)
    return made
