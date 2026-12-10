"""blender -b -P measure_figure.py -- FIGURE.glb : print the piece CHECK lines for a built figure, to compare fits."""

import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(__file__))
os.environ["KH_ALLOW_CHECKS"] = "1"
from figure_checks import check_pieces  # noqa: E402

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=sys.argv[sys.argv.index("--") + 1])
pieces = [o for o in bpy.data.objects if o.type == "MESH" and o.name.startswith(("garment-trousers-", "garment-tunic-"))]
check_pieces(pieces)
