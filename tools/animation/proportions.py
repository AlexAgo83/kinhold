#!/usr/bin/env python3
"""Prints the proportions to expect for a new worn or carried item, from the measured bodies of the game.

  python3 tools/animation/proportions.py [head|blade|pack|belt|boots|all]

Reads tools/animation/references/body-<man|woman>.json (written by tools/body-reference.sh) and prints, in metres, the
sizes an item of that kind should have, so a model starts from the body and not from a guess, and where it attaches.
tools/animation/item_check.py (tools/check-items.sh) then proves it touches the body.
"""

import json
import sys
from pathlib import Path

REFERENCES = Path(__file__).resolve().parent / "references"


def load(body):
    return json.loads((REFERENCES / f"body-{body}.json").read_text())


def length(bone):
    return sum((a - b) ** 2 for a, b in zip(bone["head"], bone["tail"])) ** 0.5


def find(data, *names):
    for name in names:
        for key, bone in data["bones"].items():
            if name in key.lower():
                return bone
    return None


def side(data, name):
    """The bone of a side: `name` with .L or .R (the figures name them `upperarm.L`)."""
    found = {}
    for key, bone in data["bones"].items():
        if name in key.lower() and key.lower().endswith((".l", ".r", "_l", "_r")):
            found[key.lower()[-1]] = bone
    return found


def across(data, name):
    """The distance between the two sides' bone heads along x, in metres."""
    both = side(data, name)
    return abs(both["l"]["head"][0] - both["r"]["head"][0]) if len(both) == 2 else None


def torso(data, low, high):
    rows = [r for r in data["torso"] if low <= r["z"] - data["sole_z"] <= high]
    return (max(r["x1"] - r["x0"] for r in rows), max(r["y1"] - r["y0"] for r in rows)) if rows else None


def report(kind, body, data):
    lines = []
    forearm, hand, upper = find(data, "forearm", "lowerarm"), find(data, "hand"), find(data, "upperarm")
    if kind in ("blade", "all") and forearm and hand:
        reach = length(forearm) + (length(hand) or 0.0)
        lines.append(f"blade: a one-hand blade is about {reach * 1.5:.2f} to {reach * 2.2:.2f} m long with its grip (forearm {length(forearm):.2f} m, hand {length(hand):.2f} m); grip at the hand bone head {hand['head']}")
    if kind in ("pack", "all"):
        shoulders = across(data, "upperarm")
        chest = torso(data, 1.1, 1.4)
        if shoulders:
            lines.append(f"pack: no wider than the shoulders ({shoulders:.2f} m between the shoulder bones, a bag of {shoulders * 0.9:.2f} to {shoulders * 1.2:.2f} m); chest {'%.2f x %.2f m (wide x deep)' % chest if chest else 'n/a'}; the back plane is the torso's back edge (y1) per height in `torso`")
    if kind in ("belt", "all"):
        hips = across(data, "thigh") or across(data, "upleg")
        waist = torso(data, 0.85, 1.05)
        if hips:
            lines.append(f"belt: round the waist, {'%.2f x %.2f m (wide x deep)' % waist if waist else 'about %.2f m wide' % (hips * 2)}; the hips are {hips:.2f} m apart: a sheath hangs from a hip, a tool across the back")
    if kind in ("boots", "all"):
        lines.append(f"boots: the sole is at z {data['sole_z']:.3f} m; shins and feet follow the bones of the legs")
    if kind in ("head", "all"):
        lines.append(f"head: the helmet brim is {data['brim_m']:.3f} m; build on the `rows` boxes (see build_helmet_variants.py)")
    for line in lines:
        print("PROPORTION", body, line)


kind = sys.argv[1] if len(sys.argv) > 1 else "all"
for body in ("man", "woman"):
    report(kind, body, load(body))
