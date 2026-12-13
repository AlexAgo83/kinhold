"""The carried items described as data (item_specs.json), built through the primitives of figure_item_models.py.

An item of `parts` is a list of primitives, each {"op": "box" | "tube" | "ball" | "prism", "colour": ...} with the
arguments of the matching `Mesh` method; a new item of these primitives is one entry in item_specs.json and no Python.
`weapons` give the blade, guard, grip and sheath sizes of the sword and the knife, in metres. Fields are checked on
load; an unknown primitive or a missing field is an error naming the item, not a silent default.
"""

import json
import os
from math import radians

SPECS_PATH = os.path.join(os.path.dirname(__file__), "item_specs.json")

# Per primitive: the required fields and the optional ones.
FIELDS = {
    "box": ({"colour", "size"}, {"centre"}),
    "tube": ({"colour", "r1", "r2", "depth"}, {"centre", "segments", "turn", "caps"}),
    "ball": ({"colour", "radius"}, {"centre", "scale", "top_only"}),
    "prism": ({"colour", "sections"}, set()),
}
TURNS = {"y90": ("Y", 90)}


def load(path=SPECS_PATH):
    """The validated specs: {"weapons": {...}, "items": {...}}."""
    with open(path) as handle:
        specs = json.load(handle)
    for name, weapon in specs["weapons"].items():
        if set(weapon) != {"blade", "guard", "grip", "sheath"}:
            raise ValueError(f"weapon {name}: needs blade, guard, grip and sheath")
    for name, item in specs["items"].items():
        if "name" not in item or not item.get("parts") or not set(item) <= {"name", "parts", "home", "cell"}:
            raise ValueError(f"item {name}: needs a name and at least one part")
        for at, part in enumerate(item["parts"]):
            op = part.get("op")
            if op not in FIELDS:
                raise ValueError(f"item {name}, part {at}: unknown primitive {op!r}")
            required, optional = FIELDS[op]
            given = set(part) - {"op"}
            if not required <= given or not given <= required | optional:
                raise ValueError(f"item {name}, part {at} ({op}): fields {sorted(given)} do not fit")
            if part.get("turn", "y90") not in TURNS:
                raise ValueError(f"item {name}, part {at}: unknown turn {part['turn']!r}")
    return specs


def _tuple(value):
    return tuple(value) if isinstance(value, list) else value


def build_item(item_id, specs=None):
    """The Blender object of an item of parts, named as its spec says."""
    from mathutils import Matrix

    from figure_item_models import Mesh

    item = (specs or load())["items"][item_id]
    mesh = Mesh()
    for part in item["parts"]:
        kwargs = {key: _tuple(value) for key, value in part.items() if key not in ("op", "colour")}
        if "turn" in kwargs:
            axis, degrees = TURNS[kwargs["turn"]]
            kwargs["turn"] = Matrix.Rotation(radians(degrees), 4, axis)
        getattr(mesh, part["op"])(part["colour"], **kwargs)
    return mesh.object(item["name"])


def simple_item(item_id):
    """A function that builds one item of parts, for the lists of builders (figure_items.py, game_items.py)."""
    return lambda: build_item(item_id)


def game_items(specs=None):
    """The items modelled in game-items.glb: {kind: object name}, in file order."""
    return {kind: item["name"] for kind, item in (specs or load())["items"].items() if item.get("home") == "game"}


GAME = tuple(simple_item(kind) for kind in game_items())
