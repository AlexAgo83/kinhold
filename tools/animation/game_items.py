"""Build the game's hunting spoils, venison, a deer hide and a bone, into one small GLB.

Run through Blender 4.5 LTS:
  blender -b --python-exit-code 1 -P tools/animation/game_items.py -- assets/ford/items/game-items.glb
They are modelled in figure_item_models.py like the carried items, but are never worn, so they stay out of
the figure files: the ground (src/render/region-loot.ts) takes them from this file by their `item-<kind>`
names, and render_item_icons.py draws their icons from it.
"""

import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(__file__))
from figure_item_models import GAME  # noqa: E402


def build(out):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for model in GAME:
        model()
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_apply=True, export_yup=True)


if __name__ == "__main__":
    build(sys.argv[sys.argv.index("--") + 1])
