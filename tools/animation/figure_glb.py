"""Preserve bit-identical loop endpoints after Blender's matrix decomposition."""

import json
import struct
import sys
from pathlib import Path


def seal_loops(path, names):
    data = bytearray(path.read_bytes())
    json_size = struct.unpack_from("<I", data, 12)[0]
    asset = json.loads(data[20:20 + json_size])
    binary = 28 + json_size
    for action in asset["animations"]:
        if action["name"] not in names:
            continue
        for sampler in action["samplers"]:
            access = asset["accessors"][sampler["output"]]
            view = asset["bufferViews"][access["bufferView"]]
            assert access["componentType"] == 5126 and access["type"] in {"VEC3", "VEC4"}
            components = int(access["type"][-1])
            size = components * 4
            offset = binary + view.get("byteOffset", 0) + access.get("byteOffset", 0)
            end = offset + (access["count"] - 1) * view.get("byteStride", size)
            first = struct.unpack_from(f"<{components}f", data, offset)
            last = struct.unpack_from(f"<{components}f", data, end)
            if any(abs(a - b) > 0.0001 for a, b in zip(first, last)):
                raise ValueError(f"{action['name']} has a discontinuity at its loop boundary")
            data[end:end + size] = data[offset:offset + size]
    path.write_bytes(data)


if __name__ == "__main__":
    seal_loops(Path(sys.argv[1]), set(sys.argv[2:]))
