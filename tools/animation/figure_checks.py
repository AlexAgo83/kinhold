"""Measured checks on the generated pieces fitted to a figure, printed as CHECK lines.

build_quaternius.py calls `check_pieces` right after `add_generated_pieces`. Each line reads
`CHECK <piece> <name> <value> limit <limit> <OK|WARN|FAIL>`:
- height: the piece's height against the garment it replaces, within HEIGHT_TOLERANCE;
- near-skin: the share of the piece's vertices closer than NEAR millimetres to a skin panel it covers, where the
  cloth touches or crosses the skin; at most NEAR_LIMIT. The distance is used, not the side of the surface: the
  panels are open cuts whose normals do not tell inside from outside;
- widest: the widening the fit needed; reaching the cap is a WARN (the cloth may still cross the skin there);
- centring (trousers): the mean distance, in centimetres, between the rings of the piece and the axis of the leg skin
  under it (the mean, because a ring with a few vertices is noisy); a hem in front of the knee shows here (limit CENTRING_LIMIT_CM);
- inter-leg (trousers): the share of vertices below the crotch lying between the legs, the loose panel a generated
  pair can hang there (limit GAP_LIMIT);
- torso-width (torso): the narrowest ratio of the piece to the skin torso over the trunk's rings; below 1 the
  cloth shrinks the body (limit WIDTH_FLOOR);
- lowest-edge: the piece's lowest edge in centimetres above the floor, for information (a "long" piece
  that stops at the calf shows here).
A FAIL stops the build unless KH_ALLOW_CHECKS=1.
"""

import os

import bpy
from mathutils.bvhtree import BVHTree

from figure_pieces import KINDS, WIDEST, body_region, crotch_height, leg_axis, world_points

HEIGHT_TOLERANCE = 0.15
NEAR = 0.003
# Set from the pieces known to look right in game (hemp shirt, breeches, long trousers), plus a margin.
NEAR_LIMIT = 0.10
CENTRING_LIMIT_CM = 3.0
GAP_LIMIT = 0.01
# How far past the skin's inner surface cloth may stand before it counts as hanging between the legs.
GAP_MARGIN = 0.02
WIDTH_FLOOR = 0.96
BAND = 0.02
# Skin panels that never sit under a garment.
OPEN_SKINS = ("skin-head", "skin-gloves")


def height(obj):
    zs = [p.z for p in world_points(obj)]
    return max(zs) - min(zs)


def near_share(piece, skins):
    """The share of the piece's vertices within NEAR metres of a skin surface."""
    graph = bpy.context.evaluated_depsgraph_get()
    trees = [BVHTree.FromObject(skin, graph) for skin in skins]
    points = world_points(piece)
    near = 0
    for point in points:
        for tree in trees:
            found = tree.find_nearest(point, NEAR)
            if found[0] is not None:
                near += 1
                break
    return near / max(1, len(points))


def ring_centres(points, lo, hi, side):
    """{band: (centre, width)} of the points between heights lo and hi, for one side (0 = whole)."""
    bands = {}
    for p in points:
        if lo <= p.z <= hi and (side == 0 or p.x * side > 0):
            bands.setdefault(round(p.z / BAND), []).append(p)
    out = {}
    for band, ring in bands.items():
        if len(ring) >= 6:
            xs = sorted(p.x for p in ring)
            ys = sorted(p.y for p in ring)
            out[band] = ((xs[len(xs) // 2], ys[len(ys) // 2]), max(xs) - min(xs))
    return out


def leg_measures(piece, skins):
    """Mean ring-to-leg-axis distance in cm and the share of vertices between the legs, below the crotch."""
    skin_points = [p for o in skins for p in world_points(o) if o.name.split("+")[0] != "skin-sleeves"]
    crotch = crotch_height(skin_points)
    points = world_points(piece)
    hem = min(p.z for p in points)
    errors = []
    for side in (-1, 1):
        axis = leg_axis(skin_points, side, min(p.z for p in skin_points), crotch)
        mine = ring_centres(points, hem, crotch, side)
        if axis is None:
            continue
        for band, (centre, _) in mine.items():
            want = axis(band * BAND)
            errors.append(((centre[0] - want.x) ** 2 + (centre[1] - want.y) ** 2) ** 0.5 * 100)
    gap = 0
    below = [p for p in points if p.z < crotch]
    for p in below:
        inner = [q for q in skin_points if abs(q.z - p.z) < BAND and q.x * p.x > 0]
        if inner and abs(p.x) < min(abs(q.x) for q in inner) - GAP_MARGIN:
            gap += 1
    return sum(errors) / max(1, len(errors)), gap / max(1, len(below))


def torso_ratio(piece, objects):
    """The narrowest piece-to-skin width ratio over the trunk's rings, arms and sleeves left out."""
    skin_points = [p for o in objects if o.type == "MESH" and body_region(o.name) for p in world_points(o)]
    if not skin_points:
        return 1.0
    lo, hi = min(p.z for p in skin_points), max(p.z for p in skin_points)
    inner = (lo + 0.15 * (hi - lo), hi - 0.25 * (hi - lo))
    mine = ring_centres([p for p in world_points(piece)], inner[0], inner[1], 0)
    theirs = ring_centres(skin_points, inner[0], inner[1], 0)
    ratios = [mine[b][1] / theirs[b][1] for b in theirs if b in mine and theirs[b][1] > 0]
    return min(ratios) if ratios else 1.0


def check_pieces(pieces):
    """Print the CHECK lines for every piece; raise when a limit is broken."""
    objects = bpy.data.objects
    skins = [o for o in objects if o.type == "MESH" and o.name.startswith("skin-") and o.name not in OPEN_SKINS]
    failed = []

    def report(piece, name, value, limit, status):
        print(f"CHECK {piece.name} {name} {value} limit {limit} {status}", flush=True)
        if status == "FAIL":
            failed.append(f"{piece.name} {name}")

    for piece in pieces:
        kind = piece.name.split("-")[1]
        own = next(garment for (_, (garment, prefix)) in KINDS.items() if prefix == kind)
        ratio = height(piece) / height(objects[own])
        report(piece, "height", round(ratio, 3), f"1+-{HEIGHT_TOLERANCE}",
               "OK" if abs(ratio - 1) <= HEIGHT_TOLERANCE else "FAIL")
        share = near_share(piece, skins)
        report(piece, "near-skin", round(share, 4), NEAR_LIMIT, "OK" if share <= NEAR_LIMIT else "FAIL")
        widest = float(piece.get("kh_widest", 1.0))
        report(piece, "widest", widest, WIDEST, "WARN" if widest >= WIDEST - 1e-3 else "OK")
        if kind == "trousers":
            worst, gap = leg_measures(piece, skins)
            report(piece, "centring-cm", round(worst, 2), CENTRING_LIMIT_CM, "OK" if worst <= CENTRING_LIMIT_CM else "FAIL")
            report(piece, "inter-leg", round(gap, 4), GAP_LIMIT, "OK" if gap <= GAP_LIMIT else "FAIL")
        else:
            ratio = torso_ratio(piece, objects)
            report(piece, "torso-width", round(ratio, 3), WIDTH_FLOOR, "OK" if ratio >= WIDTH_FLOOR else "FAIL")
        low = min(p.z for p in world_points(piece))
        report(piece, "lowest-edge-cm", round(low * 100, 1), "-", "OK")
    if failed and os.environ.get("KH_ALLOW_CHECKS") != "1":
        raise ValueError("Piece checks failed: " + ", ".join(failed) + " (KH_ALLOW_CHECKS=1 to build anyway)")
