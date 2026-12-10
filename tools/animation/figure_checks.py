"""Measured checks on the generated pieces fitted to a figure, printed as CHECK lines.

build_quaternius.py calls `check_pieces` right after `add_generated_pieces`. Each line reads
`CHECK <piece> <name> <value> limit <limit> <OK|WARN|FAIL>`:
- height: the piece's height against the garment it replaces, within HEIGHT_TOLERANCE;
- near-skin: the share of the piece's vertices closer than NEAR millimetres to a skin panel it covers, where the
  cloth touches or crosses the skin; at most NEAR_LIMIT. The distance is used, not the side of the surface: the
  panels are open cuts whose normals do not tell inside from outside;
- widest: the widening the fit needed; reaching the cap is a WARN (the cloth may still cross the skin there);
- lowest-edge: the piece's lowest edge in centimetres above the floor, for information (a "long" piece
  that stops at the calf shows here).
A FAIL stops the build unless KH_ALLOW_CHECKS=1.
"""

import os

import bpy
from mathutils.bvhtree import BVHTree

from figure_pieces import KINDS, WIDEST, world_points

HEIGHT_TOLERANCE = 0.15
NEAR = 0.003
# Set from the pieces known to look right in game (hemp shirt, breeches, long trousers), plus a margin.
NEAR_LIMIT = 0.10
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
        low = min(p.z for p in world_points(piece))
        report(piece, "lowest-edge-cm", round(low * 100, 1), "-", "OK")
    if failed and os.environ.get("KH_ALLOW_CHECKS") != "1":
        raise ValueError("Piece checks failed: " + ", ".join(failed) + " (KH_ALLOW_CHECKS=1 to build anyway)")
