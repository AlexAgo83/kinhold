"""Print one CHECK line per carried item: the SHA-256 of its built mesh (vertices, faces, materials).

Run through Blender 4.5 LTS:
  blender -b --python-exit-code 1 -P tools/animation/dump_items.py
Two builds of the item models are the same when every line matches: it is how a change of how the items are
described (item_specs.json) is proved to leave their meshes untouched.
"""

import hashlib
import os
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(__file__))
import figure_item_models as models  # noqa: E402

try:
    from item_spec import build_item  # noqa: E402
except ImportError:
    build_item = None


def simple(kind):
    """A simple item by name: from the specs when they exist, else the function of the same name."""
    return build_item(kind) if build_item else getattr(models, kind)()


def digest(obj):
    """Order independent: sorted vertices, and faces as sorted corner positions with their material."""
    mesh = obj.data
    at = lambda v: tuple(round(c, 6) for c in v.co)  # noqa: E731
    h = hashlib.sha256()
    h.update(repr(sorted(at(v) for v in mesh.vertices)).encode())
    faces = sorted((tuple(sorted(at(mesh.vertices[i]) for i in p.vertices)), mesh.materials[p.material_index].name if mesh.materials else "")
                   for p in mesh.polygons)
    h.update(repr(faces).encode())
    return h.hexdigest()[:16]


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    objects = {}
    for kind in ("rations", "bandages", "venison", "hide", "bone"):
        obj = simple(kind)
        objects[obj.name] = obj
    for kind in models.WEAPONS:
        obj = models.whole(kind)
        objects[obj.name] = obj
        for child in obj.children:
            objects[child.name] = child
    for kind in ("rope", "leather", "pouch"):
        obj = models.belt(kind, 0.17, 0.12)
        objects[obj.name] = obj
    pack = models.pack("item-pack")
    objects[pack.name] = pack
    helmet = models.helmet(Vector((0.19, 0.22, 0.24)))
    objects[helmet.name] = helmet
    for name in sorted(objects):
        print(f"CHECK ITEM {name} {digest(objects[name])}")


main()
