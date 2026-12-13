#!/usr/bin/env python3
"""Scaffolds a new game item from a spec: every place an item has to be listed, in one run.

  python3 tools/animation/new_item.py ID game parts [--size WxH] [--grams N] [--name TEXT] [--desc TEXT]
                                      [--fr-name TEXT] [--fr-desc TEXT]

`game` is an item that lies on the ground and rides in the backpack, modelled in game-items.glb (like venison, a hide
and a bone); `parts` is a model made of the primitives of item_specs.json (box, tube, ball, prism). The item gets a
placeholder box to reshape in item_specs.json, and an entry in the inventory sizes, the icon table, the labels, the
ground models, the studio manifest, both catalogs and THIRD_PARTY.md. tools/new-item.sh then builds the GLB and renders
the icon on a build host and writes their hashes. Run from the repository root.
"""

import argparse
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CATEGORIES = {"game": "parts"}


def words(item_id):
    """`ropeBelt` -> ['rope', 'belt']."""
    return [w.lower() for w in re.findall(r"[A-Z]?[a-z0-9]+", item_id)]


def edit(path, anchor, text, before=False):
    """Insert `text` after (or before) the single occurrence of `anchor` in a repository file."""
    file = ROOT / path
    source = file.read_text()
    if source.count(anchor) != 1:
        sys.exit(f"{path}: expected one occurrence of {anchor!r}, found {source.count(anchor)}")
    at = source.index(anchor) + (0 if before else len(anchor))
    file.write_text(source[:at] + text + source[at:])


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("id")
    parser.add_argument("category")
    parser.add_argument("builder")
    parser.add_argument("--size", default="1x1")
    parser.add_argument("--grams", type=int, default=100)
    parser.add_argument("--name")
    parser.add_argument("--desc")
    parser.add_argument("--fr-name")
    parser.add_argument("--fr-desc")
    args = parser.parse_args()
    if CATEGORIES.get(args.category) != args.builder:
        sys.exit(f"Supported: {', '.join(f'{c} {b}' for c, b in CATEGORIES.items())}. Worn pieces need code builders.")
    if not re.fullmatch(r"[a-z][a-zA-Z0-9]*", args.id):
        sys.exit("The id is camelCase, such as whetstone or ropeBelt")
    width, height = (int(n) for n in args.size.split("x"))
    kebab = "-".join(words(args.id))
    node = f"item-{kebab}"
    pascal = "".join(w.capitalize() for w in words(args.id))
    name = args.name or " ".join(words(args.id)).capitalize()
    desc = args.desc or f"A {name.lower()}."
    fr_name = args.fr_name or name
    fr_desc = args.fr_desc or desc

    specs_path = ROOT / "tools/animation/item_specs.json"
    specs = json.loads(specs_path.read_text())
    if args.id in specs["items"]:
        sys.exit(f"{args.id} already has a spec")
    specs["items"][args.id] = {
        "name": node,
        "home": "game",
        "cell": [width, height],
        "parts": [{"op": "box", "colour": "wood", "size": [0.2, 0.1, 0.05], "centre": [0, 0, 0.025]}],
    }
    specs_path.write_text(json.dumps(specs, indent="\t") + "\n")

    edit("content/field-inventory.ts", '	bandages: { width: 1, height: 1, grams: 200, use: "treat" },',
         f"	{args.id}: {{ width: {width}, height: {height}, grams: {args.grams} }},\n", before=True)
    edit("src/ui/item-icons.ts", "};\n\n/** A kind without a picture",
         f'\t{args.id}: new URL("../../assets/ui/items/{kebab}.webp", import.meta.url).href,\n', before=True)
    edit("src/ui/item-labels.ts", '	bone: ["sheetBone", "sheetBoneDesc"],\n',
         f'\t{args.id}: ["sheet{pascal}", "sheet{pascal}Desc"],\n')
    edit("src/render/region-loot.ts", '	bone: { node: "item-bone" },\n', f'\t{args.id}: {{ node: "{node}" }},\n')
    edit("src/render/model-manifest.ts", '	gameItem("object-bone", "bone"),\n', f'\tgameItem("object-{kebab}", "{args.id}"),\n')
    edit("src/render/model-objects.test.ts", '\t\t"object-meat",\n', f'\t\t"object-{kebab}",\n', before=True)
    for locale, label, text in (("en", name, desc), ("fr", fr_name, fr_desc)):
        path = f"src/ui/catalogs/{locale}.json"
        source = (ROOT / path).read_text()
        for key, value in ((f"sheet{pascal}", label), (f"sheet{pascal}Desc", text), (f"model_object-{kebab}", label)):
            if f'"{key}"' in source:
                sys.exit(f"{path} already has {key}")
        edit(path, re.search(r'\t"sheetBoneDesc": .*\n', source).group(0),
             f'\t"sheet{pascal}": {json.dumps(label, ensure_ascii=False)},\n'
             f'\t"sheet{pascal}Desc": {json.dumps(text, ensure_ascii=False)},\n')
        edit(path, re.search(r'\t"model_object-bone": .*\n', (ROOT / path).read_text()).group(0),
             f'\t"model_object-{kebab}": {json.dumps(label, ensure_ascii=False)},\n')
    repo = "https://github.com/AlexAgo83/kinhold/blob/main/tools/animation/game_items.py"
    edit("THIRD_PARTY.md", "| `assets/ui/items/bone.webp` |",
         f"| `assets/ui/items/{kebab}.webp` | {repo} | Kinhold, {name.lower()} modelled for Kinhold with "
         "`tools/animation/figure_item_models.py` under this repository's licence, rendered from "
         "`assets/ford/items/game-items.glb` with `tools/animation/render_item_icons.py`, SHA-256 "
         "`0000000000000000000000000000000000000000000000000000000000000000` |\n", before=True)
    print(f"Scaffolded {args.id} ({node}): reshape its parts in tools/animation/item_specs.json")
    print(f"ICON {kebab}")


main()
