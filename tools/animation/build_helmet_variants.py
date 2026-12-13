"""The helmets of the board docs/design/boards/helmets.html that are modelled here, not generated: a padded leather
cap, a mail coif, an iron skullcap, a nasal helm with a crest, a great helm and a beast skull crown. Each one mesh,
in the helmet frame of `src/render/figure-helmets.ts`: the figure helmet's brim width is 1, the brim plane is height 0,
the front is toward -Y. They are built on the real head of the game's figures: `tools/animation/references/body-*.json`
(written by tools/body-reference.sh from the built figures) give the box the head fills at every height, and every
helmet is a shell lofted from those boxes, so it follows the skull of the man and of the woman (the union of both).
Every line starting with CHECK is a measure: the smallest gap and the deepest penetration of the skull proxy per helmet.

Run through Blender 4.2 or later:
blender -b --python-exit-code 1 -P tools/animation/build_helmet_variants.py -- OUT_DIR
It writes helmet-<variant>.glb and <variant>.webp (the 2 by 2 backpack icon) into OUT_DIR.
"""

import json
import os
import sys
from math import cos, pi, radians, sin

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figure_item_models import Mesh  # noqa: E402

RING = 16
HERE = os.path.dirname(os.path.abspath(__file__))


def lerp(a, b, t):
    return a + (b - a) * t


HEAD_TOP = 0.30


def load_envelope():
    """The union of the two bodies' heads: z -> (centre x, centre y, half x, half y), smoothed, with a neck and the
    shoulders below the last measured row."""
    boxes = {}
    for body in ("man", "woman"):
        with open(os.path.join(HERE, "references", f"body-{body}.json")) as f:
            for row in json.load(f)["rows"]:
                z = row["z"]
                old = boxes.get(z)
                boxes[z] = [min(row["x0"], old[0]) if old else row["x0"], max(row["x1"], old[1]) if old else row["x1"],
                            min(row["y0"], old[2]) if old else row["y0"], max(row["y1"], old[3]) if old else row["y1"]]
    zs = sorted(boxes, reverse=True)
    # The head rows end at the jaw: the rows under it are the measured jaw boxes narrowing to the neck.
    # The skin's top is HEAD_TOP (body_reference.py prints "head height" 0.301 and 0.299 for the two bodies, read in the idle
    # stance the sheets are rendered in); the banded rows above it are the band's own noise. The row at the top is the crown
    # in small, so the rounded top starts there. The chin is near -0.41; the rows under -0.31 are the neck and the collar.
    rows = [(z, *boxes[z]) for z in zs if -0.31 <= z <= HEAD_TOP - 0.01]
    z1, x0, x1, y0, y1 = rows[0]
    rows.insert(0, (HEAD_TOP, (x0 + x1) / 2 - (x1 - x0) * 0.22, (x0 + x1) / 2 + (x1 - x0) * 0.22, (y0 + y1) / 2 - (y1 - y0) * 0.22, (y0 + y1) / 2 + (y1 - y0) * 0.22))
    # The measured boxes count the figure's back (hood, cloak, leaning neck) as head: the box is 0.77 deep where a head
    # is about 0.64 (22 cm with hair). Keep the front, and cap the back at that depth, so the shells centre on the skull.
    rows = [(z, x0, x1, y0, min(y1, y0 + 0.64)) for z, x0, x1, y0, y1 in rows]
    # Smooth the sparse mesh: each bound is the mean of its neighbours and itself.
    smooth = []
    for i, row in enumerate(rows):
        near = rows[max(0, i - 1):i + 2]
        smooth.append((row[0], *(sum(r[k] for r in near) / len(near) for k in range(1, 5))))
    rows = smooth
    # Under the jaw: the neck, then the shoulders (a drape for the coif; a gap the helmets do not use).
    cx = (rows[-1][1] + rows[-1][2]) / 2
    rows += [(-0.42, cx - 0.17, cx + 0.17, -0.12, 0.2), (-0.7, cx - 0.2, cx + 0.2, -0.14, 0.2),
             (-1.1, cx - 0.5, cx + 0.5, -0.3, 0.3), (-1.45, cx - 0.62, cx + 0.62, -0.32, 0.34)]
    return rows


ROWS = load_envelope()


def load_mantle():
    """The neck and the shoulders of both bodies (rays from tools/animation/body_reference.py): per height, 48 radii round a
    common axis, the larger of the man's and the woman's, front first and turning to the figure's left."""
    per_body = []
    for body in ("man", "woman"):
        with open(os.path.join(HERE, "references", f"body-{body}.json")) as f:
            per_body.append(json.load(f)["mantle"])
    rows = []
    for man, woman in zip(*per_body):
        cx, cy = (man["cx"] + woman["cx"]) / 2, (man["cy"] + woman["cy"]) / 2
        radii = []
        for k in range(48):
            a = 2 * pi * k / 48
            d = (sin(a), -cos(a))
            radii.append(max(r + (row["cx"] - cx) * d[0] + (row["cy"] - cy) * d[1] for row, r in ((man, man["r"][k]), (woman, woman["r"][k]))))
        rows.append((man["z"], cx, cy, radii))
    return rows


MANTLE = load_mantle()


def load_surfaces():
    """The thinned outer surface (skin and tunic) of the man and of the woman, as BVH trees, from references/body-*-surface.obj."""
    trees = []
    for body in ("man", "woman"):
        verts, faces = [], []
        with open(os.path.join(HERE, "references", f"body-{body}-surface.obj")) as f:
            for line in f:
                parts = line.split()
                if parts and parts[0] == "v":
                    verts.append(Vector(tuple(float(x) for x in parts[1:4])))
                elif parts and parts[0] == "f":
                    faces.append(tuple(int(x) - 1 for x in parts[1:4]))
        trees.append((BVHTree.FromPolygons(verts, faces), verts))
    return trees


SURFACES = load_surfaces()
SNAP_FROM, SNAP_TO = -0.12, -0.2  # the hood follows the head's box above and the body's surface below, blended between


def snap(p, gap):
    """Move a hood point onto the body's surface plus `gap`, along the surface normal: the nearest point of the larger of the man's
    and the woman's surface, so one hood clears both. The cape follows the slope of the shoulders instead of leaving them as a plate."""
    t = min(1.0, max(0.0, (SNAP_FROM - p.z) / (SNAP_FROM - SNAP_TO)))
    if t == 0.0:
        return p
    best = None
    for tree, _ in SURFACES:
        hit = tree.find_nearest(p)
        if hit[0] is None:
            continue
        location, normal = hit[0], hit[1]
        if normal.dot(p - location) < 0:
            normal = -normal
        q = location + normal * gap
        if best is None or (q.x ** 2 + (q.y - 0.05) ** 2) > (best.x ** 2 + (best.y - 0.05) ** 2) or q.z > best.z + 0.02:
            best = q
    return p.lerp(best, t) if best is not None else p


def mantle_ring(z, gap):
    """The ring of the body's surface at height z (jaw, neck, shoulders) pushed out by `gap`, linear between the measured rows."""
    z = min(MANTLE[0][0], max(MANTLE[-1][0], z))
    for (z0, cx0, cy0, r0), (z1, cx1, cy1, r1) in zip(MANTLE, MANTLE[1:]):
        if z1 <= z <= z0:
            t = (z0 - z) / (z0 - z1)
            break
    cx, cy = lerp(cx0, cx1, t), lerp(cy0, cy1, t)
    points = []
    for k in range(RING):
        i = k * 48 // RING
        r = lerp(r0[i], r1[i], t) + gap
        a = 2 * pi * k / RING
        points.append(Vector((cx + r * sin(a), cy - r * cos(a), z)))
    return points
CROWN_P = [2.0]  # 2 rounds the crown like a circle; near 1 it runs straight to a point
CROWN_H = [0.015]  # the skin's top is the last row; this much is left for the hair above it (0.5 cm)
CROWN = CROWN_H[0]
TOP = ROWS[0][0] + CROWN


DOME = [False]
DOME_BASE = 0.0
DOME_TOP = [None]
DOME_EXP = [2.4]
# Crown rise above the head's top and the dome exponent per cap: swept in one run (KH_HELMET_SWEEP), then fixed here.
CAP = {"leather": (0.015, 3.0), "skullcap": (0.03, 4.0), "crest": (0.12, 1.4)}  # leather and skullcap: the crown rise only
CREST_FLARE = 0.04  # how much further off the head the cone stands at the crown than at the brow
CREST_GAP = 0.018  # the nasal helm stands this far off the skin all round
SKULL_DROP = 0.0  # how far the back of the iron cap hangs lower than the front


def dome_envelope(z):
    """A plain oval dome over the head: the half sizes at the brim height, narrowing to the crown like a rounded ellipsoid
    (exponent 2.4, a little fuller than a sphere), centred on the brim ring, so the back is round and not the head's lean."""
    # The widest the head gets between the brim and the crown (the forehead stands further out higher up).
    boxes = [envelope_box(DOME_BASE + (TOP - DOME_BASE) * i / 10) for i in range(8)]
    x0 = min(b[0] - b[2] for b in boxes)
    x1 = max(b[0] + b[2] for b in boxes)
    y0 = min(b[1] - b[3] for b in boxes)
    y1 = max(b[1] + b[3] for b in boxes)
    cx, cy, hx, hy = (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2
    top = DOME_TOP[0] or TOP
    t = min(1.0, max(0.0, (z - DOME_BASE) / (top - DOME_BASE)))
    n = DOME_EXP[0]
    shrink = (1 - t ** n) ** (1 / n)
    return (cx, cy, hx * shrink, hy * shrink)


def envelope(z):
    """(centre x, centre y, half x, half y) of the head, neck or shoulders at height z (a plain dome above the brim
    while building the caps)."""
    if DOME[0] and z >= DOME_BASE:
        return dome_envelope(z)
    return envelope_box(z)


def envelope_box(z):
    if z >= ROWS[0][0]:
        t = min(1, (z - ROWS[0][0]) / CROWN_H[0])
        z0, x0, x1, y0, y1 = ROWS[0]
        # A round crown: the box narrows like a circle's edge over the last 0.10 above the top row.
        shrink = max(0.0, 1 - t ** CROWN_P[0]) ** (1 / CROWN_P[0])
        return ((x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2 * shrink, (y1 - y0) / 2 * shrink)
    for upper, lower in zip(ROWS, ROWS[1:]):
        if lower[0] <= z <= upper[0]:
            t = (upper[0] - z) / (upper[0] - lower[0])
            box = [lerp(upper[k], lower[k], t) for k in range(1, 5)]
            return ((box[0] + box[1]) / 2, (box[2] + box[3]) / 2, (box[1] - box[0]) / 2, (box[3] - box[2]) / 2)
    z0, x0, x1, y0, y1 = ROWS[-1]
    return ((x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2)


def ring_points(z, gap, scale=1.0, drop=0.0, front=0.0):
    """One ring of the shell: a superellipse round the head box at z, `gap` outside it. `drop` lowers the back of the ring."""
    cx, cy, hx, hy = envelope(z)
    points = []
    for k in range(RING):
        a = 2 * pi * k / RING
        px = cx + (hx * scale + gap) * abs(sin(a)) ** 0.85 * (1 if sin(a) >= 0 else -1)
        py = cy - (hy * scale + gap + (front if cos(a) > 0 else 0.0)) * abs(cos(a)) ** 0.85 * (1 if cos(a) >= 0 else -1)
        extra = drop * max(0.0, (py - cy) / max(hy, 0.05))
        points.append(Vector((px, py, z - extra)))
    return points


def loft(m, colour, levels, gap, drop=0.0, close_top=True, ring_fn=None):
    """A shell through the head boxes at the heights `levels` (top first), closed over the crown."""
    rings = []
    for i, z in enumerate(levels):
        g = gap(z) if callable(gap) else gap
        pts = ring_fn(z, g) if ring_fn else ring_points(z, g, drop=drop if i == len(levels) - 1 else 0.0)
        rings.append([m.bm.verts.new(p) for p in pts])
    faces = []
    for upper, lower in zip(rings, rings[1:]):
        for k in range(RING):
            faces.append(m.bm.faces.new((upper[k], upper[(k + 1) % RING], lower[(k + 1) % RING], lower[k])))
    if close_top:
        cx, cy, _, _ = envelope(levels[0])
        apex = m.bm.verts.new((cx, cy, levels[0] + 0.02))
        for k in range(RING):
            faces.append(m.bm.faces.new((rings[0][(k + 1) % RING], rings[0][k], apex)))
    m._paint([v for r in rings for v in r], colour)
    return rings


def dome_levels(top, bottom, count):
    """Heights from the crown down, with extra rings in the last few centimetres so the top is round, not a plateau."""
    crown = [top, top - 0.012, top - 0.03, top - 0.055, top - 0.09]
    rest = [lerp(top - 0.09, bottom, i / (count - 5)) for i in range(1, count - 4)]
    return crown + rest


def levels(top, bottom, count):
    return [lerp(top, bottom, i / (count - 1)) for i in range(count)]


def surface_zt(y, gap, top=None):
    """Like `surface_z`, for a dome whose crown stands at `top` (a lower cap): the shell never rises above it."""
    return min(surface_z(y, gap), (top if top is not None else TOP - 0.05))


def surface_z(y, gap):
    """The height of the shell over the median plane at front-to-back position y (for a crest along the ridge)."""
    best = None
    for z in levels(TOP, 0.0, 40):
        cx, cy, hx, hy = envelope(z)
        if cy - hy - gap <= y <= cy + hy + gap:
            best = z
            break
    return best if best is not None else 0.0


def strap(m, colour, k, zs, gap, r=0.016, ring_fn=None):
    """A rib of metal or twine along meridian k of the shell (k 0 is the front, 4 the right, 8 the back), through the
    heights zs: one slim tube per step, so the plates read as plates and the light catches their edges."""
    pts = [(ring_fn(z, gap(z) if callable(gap) else gap) if ring_fn else ring_points(z, gap(z) if callable(gap) else gap))[k] for z in zs]
    for a, b in zip(pts, pts[1:]):
        d = b - a
        turn = Vector((0, 0, 1)).rotation_difference(d.normalized()).to_matrix().to_4x4()
        m.tube(colour, r, r, d.length, tuple((a + b) / 2), segments=5, turn=turn, caps=True)


def leather():
    # The shell hugs the head's own box at every height (a taper, not a bucket): the crown over the skin is rounded off
    # over `rise` plus the hair allowance, then leather_dome lofts rings through that envelope.
    CROWN_H[0] = 0.015 + CAP["leather"][0]
    try:
        return leather_dome()
    finally:
        CROWN_H[0] = 0.015


def leather_dome():
    m = Mesh()
    top = ROWS[0][0] + CROWN_H[0]
    loft(m, "leather", dome_levels(top, -0.02, 13), 0.016, drop=0.03)
    # A band round the brow, a little proud, and the flaps hanging at the ears down to the jaw.
    # A thick rolled brim round the head.
    loft(m, "twine", levels(0.06, -0.03, 4), lambda z: 0.022 + 0.014 * sin(pi * (0.06 - z) / 0.09), drop=0.03, close_top=False)
    cx, cy, hx, hy = envelope(-0.08)
    for side in (-1, 1):
        # An ear flap: one tapering panel curved round the side of the head, from the brim down past the ear to the jaw,
        # with a cord to tie under the chin.
        zs_flap = levels(-0.03, -0.30, 8)
        rows = []
        for z in zs_flap:
            ex, ey, ehx, ehy = envelope(max(z, -0.14))
            half = 0.115 - 0.06 * (-0.03 - z) / 0.27  # a flap 0.23 wide at the brim, 0.11 at the tip
            row = []
            for j in range(5):
                phi = (j / 4 - 0.5) * 2 * half / max(ehy, 0.1)
                row.append(m.bm.verts.new(Vector((ex + side * (ehx + 0.045) * cos(phi), ey + (ehy + 0.045) * sin(phi), z))))
            rows.append(row)
        for r0, r1 in zip(rows, rows[1:]):
            for j in range(4):
                m.bm.faces.new((r0[j], r0[j + 1], r1[j + 1], r1[j]))
        m._paint([v for r in rows for v in r], "leather")
        tip = rows[-1][2].co
        m.tube("twine", 0.012, 0.012, 0.16, (tip.x, tip.y - 0.0, tip.z - 0.08), segments=5, caps=True)
    # The quilting seams run over the crown and meet at the top, like the panels of a real padded cap.
    zs = levels(top - 0.01, -0.01, 9)
    for k in (0, 4, 8, 12):
        strap(m, "twine", k, zs, 0.018, r=0.012)
    return m.object("helmet-leather")


def coif():
    # A close hood: rounded over the crown, a rolled oval opening for the face, and one piece down under the chin, round the
    # neck and over the shoulders, built on the measured body (48 meridians so the opening's edge is fine).
    global RING
    CROWN_H[0], RING = 0.045, 48
    try:
        return coif_hood()
    finally:
        CROWN_H[0], RING = 0.015, 16


COIF_GAP = 0.018  # 6 mm: the 4 mm clearance plus the 2 mm the thinned body surface can sit under the real skin


def coif_ring(z, extra=0.0):
    """The hood's ring at height z: the head's box over the ears and above, the measured body from the jaw down, blended between."""
    head = ring_points(z, 0.014 + extra)
    if z > -0.12:
        return head
    # Horizontal rays meet a sloping shoulder lower than a straight offset would: from the collar bone out, the gap grows to
    # 2.1 cm so the cape stays over the shoulder between two measured rows. Under the chin and on the neck it stays 4 mm.
    slope = 0.05 * min(1.0, max(0.0, (-0.4 - z) / 0.2))
    body = mantle_ring(z, COIF_GAP + slope + extra)
    if z <= -0.2:
        return body
    t = (-0.12 - z) / 0.08
    return [Vector((lerp(h.x, b.x, t), lerp(h.y, b.y, t), z)) for h, b in zip(head, body)]


def coif_hood():
    m = Mesh()
    top = ROWS[0][0] + CROWN_H[0]
    zs = dome_levels(top, -0.12, 18) + [-0.12 - 0.04 * i for i in range(1, 3)] + [-0.2 - 0.05 * i for i in range(0, 6)]
    # The hood stops at the base of the neck (about 15 cm under the chin): no cape over the shoulders. The rings below the jaw
    # start outside the body, then snap() lays them on its surface.
    loft(m, "mail", zs, 0.0, ring_fn=lambda z, g: coif_ring(z, 0.0))
    # From the neck down the gap grows to 1 cm: the thinned surface and the tunic's creases can stand a few mm above the average.
    for v in m.bm.verts:
        v.co = snap(v.co, COIF_GAP + 0.006 * min(1.0, max(0.0, (-0.25 - v.co.z) / 0.1)))
    # Smooth the lower rings so the cape hangs as one cloth and not as the facets of the thinned surface.
    low = [v for v in m.bm.verts if v.co.z < -0.15]
    for _ in range(3):
        bmesh.ops.smooth_vert(m.bm, verts=low, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    # Rows of mail: thin bands round the hood, so it reads as rings and not as a sheet.
    for z in (0.02, -0.30, -0.43):
        before = set(m.bm.verts)
        loft(m, "steel", levels(z + 0.008, z - 0.008, 2), 0.0, close_top=False, ring_fn=lambda zz, g: coif_ring(zz, 0.008))
        for v in set(m.bm.verts) - before:
            v.co = snap(v.co, COIF_GAP + 0.006 + 0.008)
    cx, cy, hx, hy = envelope(0.0)
    zc, a, b = -0.07, hx * 0.85, 0.26
    cut = []
    for face in list(m.bm.faces):
        c = face.calc_center_median()
        if c.y < cy - hy * 0.4 and ((c.x - cx) / a) ** 2 + ((c.z - zc) / b) ** 2 < 0.94:
            cut.append(face)
    bmesh.ops.delete(m.bm, geom=cut, context="FACES_ONLY")
    # The rolled edge of the opening: a steel cord round the oval on the hood's surface, a little proud, covering the cut.
    pts = []
    for k in range(40):
        t = 2 * pi * k / 40
        x, z = cx + a * cos(t), zc + b * sin(t)
        front = [p for p in coif_ring(z, 0.006) if p.y < cy]
        pts.append(snap(min(front, key=lambda p: abs(p.x - x)).copy(), COIF_GAP + 0.006))
        pts[-1].x = x
    for p0, p1 in zip(pts, pts[1:] + pts[:1]):
        d = p1 - p0
        turn = Vector((0, 0, 1)).rotation_difference(d.normalized()).to_matrix().to_4x4()
        m.tube("steel", 0.016, 0.016, d.length, tuple((p0 + p1) / 2), segments=5, turn=turn, caps=True)
    return m.object("helmet-coif")


def skullcap():
    # The shell hugs the head's own box at every height (a taper, not a bucket): the crown over the skin is rounded off
    # over `rise` plus the hair allowance, then skullcap_dome lofts rings through that envelope.
    CROWN_H[0] = 0.015 + CAP["skullcap"][0]
    try:
        return skullcap_dome()
    finally:
        CROWN_H[0] = 0.015


def skullcap_dome():
    """An iron cervelliere: a close, hemispherical bowl (https://en.wikipedia.org/wiki/Cervelliere), no point, no heavy ribs;
    a thin rolled rim with a row of rivets round it."""
    m = Mesh()
    top = ROWS[0][0] + CROWN_H[0]
    loft(m, "iron", dome_levels(top, -0.07, 14), 0.018, drop=SKULL_DROP)
    loft(m, "steel", levels(-0.04, -0.07, 2), 0.024, drop=SKULL_DROP, close_top=False)
    ring = ring_points(-0.055, 0.03, drop=SKULL_DROP)
    for k in range(0, RING, 2):
        m.ball("steel", 0.012, tuple(ring[k]))
    return m.object("helmet-skullcap")


def crest():
    # A cone rising to a point (the Bayeux and Olomouc silhouette): the shell hugs the head below the crown, stands further off it
    # the higher it goes, and runs straight to the apex instead of rounding off.
    CROWN_H[0], CROWN_P[0] = 0.015 + CAP["crest"][0], CAP["crest"][1]
    try:
        return crest_dome()
    finally:
        CROWN_H[0], CROWN_P[0] = 0.015, 2.0


def crest_dome():
    """A nasal helm: an ogive bowl rising to a point, a riveted brow band, four bands to the point and a nasal bar. No crest: no source shows one."""
    try:
        m = Mesh()
        top = ROWS[0][0] + CROWN_H[0]
        loft(m, "iron", dome_levels(top, 0.0, 16), lambda z: CREST_GAP + CREST_FLARE * min(1.0, max(0.0, z / 0.6)) ** 1.5, drop=0.17)
        loft(m, "steel", levels(0.09, 0.0, 3), 0.026, drop=0.05, close_top=False)  # a riveted brow band 3 cm high
        cx, cy, hx, hy = envelope(0.0)
        # The nasal bar: a broad iron strap from the brow down over the nose, clear of the face.
        strap(m, "steel", 0, levels(0.03, -0.21, 9), 0.0, r=0.034,
              ring_fn=lambda z, g: ring_points(z, 0.022))
        # Four bands from the brow band to the point, as on the segmented nasal helms (the nasal bar is the fourth at the front).
        flare = lambda z: CREST_GAP + CREST_FLARE * min(1.0, max(0.0, z / 0.6)) ** 1.5
        for k in (4, 8, 12):
            strap(m, "steel", k, levels(top - 0.02, 0.0, 12), lambda z: flare(z) + 0.012, r=0.016)

        return m.object("helmet-crest")
    finally:
        pass


GREAT_TOP, GREAT_BOTTOM, GREAT_BACK, GREAT_FRONT = 0.64, -0.37, 0.09, 0.33


def great():
    """A great helm: an upright flat-topped cylinder of riveted plates, not a shell that follows the head. Sizes from the
    sheet in docs/design/equipment-craft.md: a base of about 27 by 21 cm (a little deeper here, the head is 22 cm with
    hair), 34 cm high, a slit 1.3 cm tall, bands at the brow, the crown and the neck."""
    m = Mesh()
    cx, cy, _, _ = envelope(0.2)
    half_w, half_d = 0.38, GREAT_FRONT
    top, bottom = GREAT_TOP, GREAT_BOTTOM

    def ring(z, g=0.0, k_extra=0.0):
        """The cylinder's cross-section: a rounded rectangle (superellipse), rounded off over the last 4 cm of the crown."""
        edge = min(1.0, max(0.0, (z - (top - 0.1)) / 0.1))
        shrink = (1 - edge ** 2) ** 0.5 if edge > 0 else 1.0
        pts = []
        for k in range(RING):
            a = 2 * pi * k / RING
            px = cx + (half_w + g) * shrink * abs(sin(a)) ** 0.85 * (1 if sin(a) >= 0 else -1)
            depth = half_d + g + (GREAT_BACK if cos(a) < 0 else 0.0)
            py = cy - depth * shrink * abs(cos(a)) ** 0.85 * (1 if cos(a) >= 0 else -1)
            pts.append(Vector((px, py, z)))
        return pts

    zs = sorted({top, top - 0.02, top - 0.06, top - 0.1, 0.4, 0.2, 0.13, 0.07, -0.1, -0.3, bottom}, reverse=True)
    loft(m, "iron", zs, 0.0, ring_fn=lambda z, g: ring(z))
    # Bands at the brow, the crown and the neck, proud of the plates; rivets are the ribs below.
    for z1, z0 in ((0.24, 0.16), (top - 0.06, top - 0.12), (bottom + 0.06, bottom)):
        loft(m, "steel", levels(z1, z0, 2), 0.014, close_top=False, ring_fn=lambda z, g: ring(z, g))
    # The eye slit, cut through the plate between the levels 0.13 and 0.07, with a dark backing.
    front_y = cy - half_d
    cut = [f for f in m.bm.faces
           if f.calc_center_median().y < cy - half_d * 0.4 and abs(f.calc_center_median().x - cx) < 0.2
           and 0.07 <= f.calc_center_median().z <= 0.13]
    bmesh.ops.delete(m.bm, geom=cut, context="FACES_ONLY")
    m.box("slit", (0.46, 0.02, 0.07), (cx, front_y + 0.04, 0.1))
    # A vertical bar down the middle of the face below the slit, and breath holes on both sides of it.
    m.box("steel", (0.05, 0.03, 0.5), (cx, front_y - 0.012, -0.17))
    for k in range(4):
        for side in (-1, 1):
            m.box("slit", (0.026, 0.03, 0.026), (cx + side * 0.16, front_y - 0.005, -0.04 - k * 0.07))
    # Vertical ribs at the sides and the back, from the crown to the neck.
    rib_zs = levels(top - 0.02, bottom + 0.02, 12)
    for k in (4, 8, 12):
        strap(m, "steel", k, rib_zs, 0.012, r=0.016, ring_fn=lambda z, g: ring(z, g))
    return m.object("helmet-great")


def skull():
    m = Mesh()

    def bulge(z):
        """How far the face of the skull stands out in front of the head at height z: a snout low, a brow above it."""
        snout = 0.085 * max(0.0, 1 - ((z - 0.12) / 0.17) ** 2)
        brow = 0.04 * max(0.0, 1 - ((z - 0.33) / 0.07) ** 2)
        return snout + brow

    def face(z, g):
        """The ring with the snout pushed forward and narrowed, so the profile is a beast's and not a dome's."""
        pts = ring_points(z, g, front=bulge(z) * 1.2)
        cx0, cy0, _, _ = envelope(z)
        narrow = 1 - 0.2 * max(0.0, 1 - ((z - 0.12) / 0.17) ** 2)
        # The narrowing fades from nothing at the sides of the head to full on the face's axis, so no side vertex is pulled into the head.
        _, _, _, hy0 = envelope(z)
        fade = lambda p: min(1.0, max(0.0, (cy0 - p.y) / max(hy0 * 0.6, 0.05)))
        return [Vector((cx0 + (p.x - cx0) * (1 - (1 - narrow) * fade(p)), p.y, p.z)) for p in pts]

    CROWN_H[0] = 0.045  # a beast's skull is rounder over the head than the caps: a fuller crown, back to 0.015 below
    try:
        loft(m, "bone", dome_levels(ROWS[0][0] + 0.045, -0.03, 16), 0.03, ring_fn=face)
    finally:
        CROWN_H[0] = 0.015
    loft(m, "leather", levels(0.02, -0.02, 2), 0.028, drop=0.03, close_top=False)
    cx, cy, hx, hy = envelope(0.25)
    surface = lambda z: cy - (envelope(z)[3] + 0.02 + bulge(z) * 1.2)
    for side in (-1, 1):
        # Dark sockets sunk in the face, just under the brow ridge.
        m.ball("slit", 0.038, (cx + side * 0.1, surface(0.26) + 0.004, 0.26), scale=(1, 0.35, 1.15))
        # A nostril on the snout.
        m.ball("slit", 0.016, (cx + side * 0.04, surface(0.12) + 0.002, 0.13), scale=(1, 0.4, 1.4))
        # Thick horns rising from above the temples, bending out then up.
        # The horns grow out of the shell above the temples: the root sits in the bone, 1.5 cm inside its surface.
        x, z = cx + side * (envelope(0.2)[2] + 0.03 - 0.015), 0.2
        for angle, length, r1, r2 in ((70, 0.13, 0.07, 0.06), (40, 0.14, 0.06, 0.05), (10, 0.14, 0.05, 0.036), (-20, 0.13, 0.036, 0.02), (-45, 0.1, 0.02, 0.008)):
            a = radians(angle)
            dx, dz = side * sin(a), cos(a)
            m.tube("bone", r1, r2, length, (x + dx * length / 2, cy, z + dz * length / 2), segments=8,
                   turn=Matrix.Rotation(side * a, 4, "Y"), caps=True)
            x, z = x + dx * length, z + dz * length
    # A row of teeth hanging from the snout.
    for k in range(-4, 5):
        m.tube("bone", 0.014, 0.003, 0.05, (cx + k * 0.027, surface(0.04) + 0.01, 0.02), segments=5, turn=Matrix.Rotation(radians(180), 4, "X"), caps=True)
    return m.object("helmet-skull")


def measure(obj):
    """The smallest gap and the deepest penetration of the skull proxy (the head box at each height) against the helmet's
    rings, in millimetres of the figure (1 unit is the brim width of 0.34 m)."""
    worst_in, worst_gap = 0.0, 9.0
    zones = {}
    where = None
    for v in obj.data.vertices:
        if v.co.z > TOP or v.co.z < -0.45:
            continue
        cx, cy, hx, hy = envelope(v.co.z)
        # How far outside the head's own superellipse the vertex stands, along its ray from the centre.
        dx, dy = (v.co.x - cx), (v.co.y - cy)
        r = ((abs(dx) / max(hx, 0.02)) ** 2 + (abs(dy) / max(hy, 0.02)) ** 2) ** 0.5
        if r < 1.0:
            worst_in = max(worst_in, (1 - r) * min(hx, hy))
            if v.co.z > ROWS[0][0] - 0.1:
                zone = "top"
            elif v.co.z < -0.2:
                zone = "neck"
            elif abs(dx) / max(hx, 0.02) > abs(dy) / max(hy, 0.02):
                zone = "sides"
            else:
                zone = "front" if dy < 0 else "back"
            zones[zone] = max(zones.get(zone, 0.0), (1 - r) * min(hx, hy))
            if (1 - r) * min(hx, hy) >= worst_in:
                where = (round(v.co.x, 3), round(v.co.y, 3), round(v.co.z, 3), "head", round(hx, 3), round(hy, 3))
        else:
            worst_gap = min(worst_gap, (r - 1) * min(hx, hy))
    print("CHECK", obj.name, "deepest penetration", round(worst_in * 343, 1), "mm, smallest gap", round(worst_gap * 343, 1), "mm",
          "| by zone", {k: round(z * 343, 1) for k, z in sorted(zones.items())}, "worst at", where)


CLEARANCE = 0.012  # the fixed clearance of the reference head, 4 mm of the figure (1 unit is 0.343 m)


def reference_head():
    """One head for both bodies: the union of their boxes (ROWS), as a closed mesh of rings from the neck to the crown, and
    its BVH. Every helmet is measured against this one surface, with the same clearance."""
    from mathutils.bvhtree import BVHTree
    verts, faces, rings = [], [], []
    zs = [ROWS[0][0] * (1 - i / 6) + (ROWS[0][0] - 0.02) * (i / 6) for i in range(0)]
    heights = [z for z, *_ in ROWS if -0.2 <= z <= ROWS[0][0]]
    crown = [ROWS[0][0] + CROWN_H[0] * (1 - cos(pi / 2 * i / 5)) for i in range(1, 6)]
    for z in sorted(heights + crown):
        cx, cy, hx, hy = envelope_box(z)
        ring = []
        for k in range(RING):
            a = 2 * pi * k / RING
            ring.append(len(verts))
            verts.append((cx + hx * cos(a), cy + hy * sin(a), z))
        rings.append(ring)
    for r0, r1 in zip(rings, rings[1:]):
        for k in range(RING):
            faces.append((r0[k], r0[(k + 1) % RING], r1[(k + 1) % RING], r1[k]))
    faces.append(tuple(reversed(rings[0])))
    faces.append(tuple(rings[-1]))
    return verts, faces, BVHTree.FromPolygons(verts, faces)


def head_check(obj):
    """Measured against the reference head by BVH: for every inner vertex of the helmet, its distance to the head surface
    (negative inside the head), by zone: the minimum, the 5th percentile and how many stand closer than the clearance;
    and, for every head vertex, whether a ray straight out of it meets the helmet (a miss is the head through the shell)."""
    from mathutils.bvhtree import BVHTree
    hv, hf, head = reference_head()
    mesh = obj.data
    shell = BVHTree.FromPolygons([tuple(v.co) for v in mesh.vertices], [tuple(p.vertices) for p in mesh.polygons])
    by_zone = {}
    for v in mesh.vertices:
        if v.co.z > TOP + 0.01 or v.co.z < -0.2:
            continue
        hit = head.find_nearest(v.co)
        if hit[0] is None:
            continue
        cx, cy, hx, hy = envelope_box(v.co.z)
        inside = ((v.co.x - cx) / max(hx, 0.02)) ** 2 + ((v.co.y - cy) / max(hy, 0.02)) ** 2 < 1.0 and v.co.z <= ROWS[0][0]
        d = hit[3] * (-1 if inside else 1)
        if d > 0.08:
            continue  # decoration far off the skin (horns, straps) is not the inner wall
        dx, dy = v.co.x - cx, v.co.y - cy
        if v.co.z > ROWS[0][0] - 0.1:
            zone = "top"
        elif v.co.z < -0.1:
            zone = "neck"
        elif abs(dx) / max(hx, 0.02) > abs(dy) / max(hy, 0.02):
            zone = "sides"
        else:
            zone = "front" if dy < 0 else "back"
        by_zone.setdefault(zone, []).append(d)
    for zone, ds in sorted(by_zone.items()):
        ds.sort()
        p5 = ds[int(len(ds) * 0.05)]
        under = sum(1 for d in ds if d < CLEARANCE)
        print("CHECK bvh", obj.name, zone, "min %.1f mm, p5 %.1f mm, %d of %d under the %.0f mm clearance" % (
            ds[0] * 343, p5 * 343, under, len(ds), CLEARANCE * 343))
    misses = {}
    for i, p in enumerate(hv):
        if p[2] < -0.1:
            continue
        cx, cy, _, _ = envelope_box(p[2])
        d = Vector((p[0] - cx, p[1] - cy, 0.0))
        if d.length < 1e-6:
            d = Vector((0.0, 0.0, 1.0))
        if p[2] >= ROWS[0][0] - 0.03:
            d = Vector((d.x * 0.3, d.y * 0.3, 1.0))
        hit = shell.ray_cast(Vector(p), d.normalized())
        if hit[0] is None:
            zone = "top" if p[2] > ROWS[0][0] - 0.1 else ("front" if p[1] < cy else "sides/back")
            misses[zone] = misses.get(zone, 0) + 1
    print("CHECK bvh", obj.name, "head vertices with no shell in front of them (poking through or an opening):", misses or "none")


def icon(obj, path):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE_NEXT"
    scene.render.resolution_x = scene.render.resolution_y = 320
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "WEBP"
    scene.render.image_settings.color_mode = "RGBA"
    scene.view_settings.view_transform = "Standard"
    world = bpy.data.worlds.new("icon")
    world.color = (0.55, 0.52, 0.48)
    scene.world = world
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 3.5
    sun.rotation_euler = (radians(50), radians(10), radians(35))
    scene.collection.objects.link(sun)
    camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
    camera.data.type = "ORTHO"
    scene.collection.objects.link(camera)
    scene.camera = camera
    view = Vector((0.45, -1, 0.35)).normalized()
    camera.rotation_euler = (-view).to_track_quat("-Z", "Y").to_euler()
    camera.location = view * 4
    bpy.context.view_layer.update()
    seen = [camera.matrix_world.inverted() @ (obj.matrix_world @ v.co) for v in obj.data.vertices]
    lo = Vector(min(p[i] for p in seen) for i in range(2))
    hi = Vector(max(p[i] for p in seen) for i in range(2))
    camera.location = camera.matrix_world @ Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, 0))
    camera.data.ortho_scale = 1.08 * max(hi - lo)
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    for thing in (sun, camera):
        bpy.data.objects.remove(thing, do_unlink=True)


args = sys.argv[sys.argv.index("--") + 1:]
out = args[0]
only = args[1:]  # variant names (leather coif skullcap crest great skull): build only those, for a quick look
os.makedirs(out, exist_ok=True)
# Height over width of the shell, the sheet's number (docs/design/equipment-craft.md, research pass 2).
RATIO = {"crest": (1.0, 1.4), "skullcap": (0.74, 1.0)}


def cape_check(obj):
    """The hood against both bodies, in lines: distance from the hood's lower vertices to the skin and tunic (min, p5, p95, max per
    zone, in mm), and the body points that stand through the hood instead of under it."""
    brim_mm = 336.0
    hood = BVHTree.FromObject(obj, bpy.context.evaluated_depsgraph_get())
    zones = {"chin": (-0.12, -0.3), "neck": (-0.3, -0.46)}
    for body, (tree, points) in zip(("man", "woman"), SURFACES):
        for name, (top, bottom) in zones.items():
            gaps = []
            for v in obj.data.vertices:
                if bottom <= v.co.z < top:
                    hit = tree.find_nearest(v.co)
                    if hit[0] is not None:
                        gaps.append((v.co - hit[0]).length * brim_mm)
            if not gaps:
                continue
            gaps.sort()
            pick = lambda f: gaps[min(len(gaps) - 1, int(f * len(gaps)))]
            print(f"CHECK cape {body} {name} gap to the body min {gaps[0]:.1f} p5 {pick(0.05):.1f} p95 {pick(0.95):.1f} max {gaps[-1]:.1f} mm over {len(gaps)} points")
        # Body points that should be under the hood: look out from each along the way up and out; one with no hood above it stands
        # through the hood. Only points within 3 cm of the hood count: the arm and the chest beyond its edge are not under it.
        through, total, deepest = 0, 0, 0.0
        for q in points:
            if not -0.7 < q.z < -0.12:
                continue
            near = hood.find_nearest(q)
            if near[0] is None or (q - near[0]).length * brim_mm > 30:
                continue
            total += 1
            d = (q - Vector((0.0, 0.05, q.z - 0.5))).normalized()
            if hood.ray_cast(q, d, 0.3)[0] is None and hood.ray_cast(q, Vector((0, 0, 1)), 0.3)[0] is None:
                through += 1
                deepest = max(deepest, (q - near[0]).length * brim_mm)
        print(f"CHECK cape {body} body points standing through the hood {through} of {total} near it, farthest {deepest:.1f} mm from it")


def report(obj, variant):
    """Size lines for the checks-only run: cm of the figure (1 unit is 34.3 cm), the ratio and where it stands on the sheet."""
    pts = [v.co for v in obj.data.vertices]
    lo = [min(p[i] for p in pts) for i in range(3)]
    hi = [max(p[i] for p in pts) for i in range(3)]
    w, d, h = (hi[0] - lo[0]) * 34.3, (hi[1] - lo[1]) * 34.3, (hi[2] - lo[2]) * 34.3
    over = (hi[2] - ROWS[0][0]) * 34.3
    note = ""
    if variant in RATIO:
        low, high = RATIO[variant]
        note = "sheet %.2f to %.2f: %s" % (low, high, "ok" if low <= h / w <= high else "OUT")
    print("CHECK size", variant, "height %.1f cm width %.1f cm depth %.1f cm ratio %.2f, apex %.1f cm over the skin" % (h, w, d, h / w, over), note)


checks_only = bool(os.environ.get("KH_CHECKS_ONLY"))
for variant, build in (("leather", leather), ("coif", coif), ("skullcap", skullcap), ("crest", crest), ("great", great), ("skull", skull)):
    if only and variant not in only:
        continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    obj = build()
    measure(obj)
    head_check(obj)
    if variant == "coif":
        cape_check(obj)
    report(obj, variant)
    if checks_only:
        continue
    # Bevel the hard edges a hair: the plates catch the light along their edges, as a stylized metal piece does.
    bevel = obj.modifiers.new("edges", "BEVEL")
    bevel.width = 0.005
    bevel.segments = 1
    bevel.limit_method = "ANGLE"
    bevel.angle_limit = radians(35)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier="edges")
    # A Weighted Normal modifier cleans the shading along the bevelled edges (flat plates, bright thin edge highlights).
    weighted = obj.modifiers.new("normals", "WEIGHTED_NORMAL")
    weighted.mode = "FACE_AREA"
    weighted.keep_sharp = True
    bpy.ops.object.modifier_apply(modifier="normals")
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.export_scene.gltf(filepath=os.path.join(out, f"helmet-{variant}.glb"), export_format="GLB", use_selection=True)
    icon(obj, os.path.join(out, f"{variant}.webp"))
print("CHECK done", out, "(checks only)" if checks_only else "")
