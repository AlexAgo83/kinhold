"""Prepare a Quaternius animated animal for the game: keep the clips the game plays, drop the rest.

The Ultimate Animated Animals files carry every clip twice (once with an "AnimalArmature|" prefix) and
clips the game never plays; this keeps the named clips once and rewrites the binary buffer with only
the data still referenced, so the file shrinks without touching the mesh, the skin or the materials.

    python3 tools/animation/prepare_animal.py <source.glb> <output.glb> Walk Gallop Eating Idle Death
"""

import json
import struct
import sys


def read_glb(path):
    data = open(path, "rb").read()
    length = struct.unpack("<I", data[12:16])[0]
    document = json.loads(data[20 : 20 + length])
    binary = data[20 + length + 8 :]
    return document, binary


def write_glb(path, document, binary):
    text = json.dumps(document, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    binary += b"\0" * (-len(binary) % 4)
    total = 12 + 8 + len(text) + 8 + len(binary)
    with open(path, "wb") as out:
        out.write(struct.pack("<4sII", b"glTF", 2, total))
        out.write(struct.pack("<I4s", len(text), b"JSON") + text)
        out.write(struct.pack("<I4s", len(binary), b"BIN\0") + binary)


def used_accessors(document):
    used = set()
    for mesh in document.get("meshes", []):
        for primitive in mesh["primitives"]:
            used.update(primitive["attributes"].values())
            if "indices" in primitive:
                used.add(primitive["indices"])
            for target in primitive.get("targets", []):
                used.update(target.values())
    for skin in document.get("skins", []):
        if "inverseBindMatrices" in skin:
            used.add(skin["inverseBindMatrices"])
    for animation in document.get("animations", []):
        for sampler in animation["samplers"]:
            used.update((sampler["input"], sampler["output"]))
    return used


def compact(document, binary):
    """Keeps the accessors still used, each with its own buffer view, in one tightly packed buffer."""
    keep = sorted(used_accessors(document))
    remap = {old: new for new, old in enumerate(keep)}
    views = document["bufferViews"]
    accessors, new_views, chunks, offset = [], [], [], 0
    for old in keep:
        accessor = dict(document["accessors"][old])
        view = views[accessor["bufferView"]]
        start = view.get("byteOffset", 0)
        chunk = binary[start : start + view["byteLength"]]
        chunk += b"\0" * (-len(chunk) % 4)
        new_view = {k: v for k, v in view.items() if k != "byteOffset"}
        new_view.update(buffer=0, byteOffset=offset, byteLength=view["byteLength"])
        accessor["bufferView"] = len(new_views)
        new_views.append(new_view)
        accessors.append(accessor)
        chunks.append(chunk)
        offset += len(chunk)
    for mesh in document.get("meshes", []):
        for primitive in mesh["primitives"]:
            primitive["attributes"] = {k: remap[v] for k, v in primitive["attributes"].items()}
            if "indices" in primitive:
                primitive["indices"] = remap[primitive["indices"]]
            primitive["targets"] = [
                {k: remap[v] for k, v in target.items()} for target in primitive.get("targets", [])
            ] or primitive.pop("targets", None) or []
            if not primitive["targets"]:
                del primitive["targets"]
    for skin in document.get("skins", []):
        if "inverseBindMatrices" in skin:
            skin["inverseBindMatrices"] = remap[skin["inverseBindMatrices"]]
    for animation in document.get("animations", []):
        for sampler in animation["samplers"]:
            sampler["input"] = remap[sampler["input"]]
            sampler["output"] = remap[sampler["output"]]
    document["accessors"] = accessors
    document["bufferViews"] = new_views
    binary = b"".join(chunks)
    document["buffers"] = [{"byteLength": len(binary)}]
    return document, binary


def main(source, output, *clips):
    document, binary = read_glb(source)
    if document.get("images"):
        raise SystemExit("textured animals are not handled: their images would need keeping")
    animations = {animation["name"]: animation for animation in document.get("animations", [])}
    missing = [clip for clip in clips if clip not in animations]
    if missing:
        raise SystemExit(f"missing clips: {missing}; the file has {sorted(animations)}")
    document["animations"] = [animations[clip] for clip in clips]
    document, binary = compact(document, binary)
    write_glb(output, document, binary)


if __name__ == "__main__":
    main(*sys.argv[1:])
