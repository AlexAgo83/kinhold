"""Repair garment atlases and give both skinned garment shells clearance.

Run on the GLB exported by build_figures.py with NumPy, Pillow and SciPy.
"""

import io
import json
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import binary_dilation, distance_transform_edt
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation


def repair_image(original, garment, arm_uvs=()):
    image = Image.open(io.BytesIO(original)).convert("RGB")
    pixels = np.array(image)
    red, green, blue = pixels.astype(np.int16).transpose(2, 0, 1)
    if garment == "skin":
        # UV islands on the upper arm contain pale fragments from the source
        # underclothes. Restrict the repair to faces at the cuff.
        region = Image.new("1", image.size)
        draw = ImageDraw.Draw(region)
        for triangle in arm_uvs:
            draw.polygon([tuple(uv * image.size) for uv in triangle], fill=1)
        affected = binary_dilation(np.array(region), iterations=3)
        skin = affected & (green > 150) & (red - green < 25) & (green - blue < 34)
        cloth = (red > 119) & (red - green >= 23) & (red - blue > 35)
    elif garment == "tunic":
        # The source capture baked the skin beside the collar and cuffs into
        # the tunic atlas. The fabric is green, including in its shadows.
        skin = ((red - green > -3) & (red - blue > 13)) | (green < 86)
        cloth = (green - red >= 6) & (green > 103)
    else:
        # Pink and pale skin fragments occur at the waist and the ankles.
        # Keep the warmer brown fabric, including the belt and seams.
        skin = (red > 126) & (red - green > 11) & (green - blue < 21)
        cloth = (green - blue >= 23) & (green > 70)
    mask = binary_dilation(skin, iterations=2)
    if not mask.any():
        return original
    nearest = distance_transform_edt(
        ~(cloth & ~mask), return_distances=False, return_indices=True
    )
    pixels[mask] = pixels[tuple(nearest[:, mask])]
    result = io.BytesIO()
    Image.fromarray(pixels).save(result, "WEBP", quality=94, method=6)
    return result.getvalue()


def repair(source, output):
    original = source.read_bytes()
    json_size = struct.unpack_from("<I", original, 12)[0]
    asset = json.loads(original[20:20 + json_size])
    binary = bytearray(original[28 + json_size:])
    views = asset["bufferViews"]

    def data(index):
        accessor = asset["accessors"][index]
        view = views[accessor["bufferView"]]
        offset = view.get("byteOffset", 0) + accessor.get("byteOffset", 0)
        dtype = np.dtype({5121: "u1", 5123: "<u2", 5125: "<u4", 5126: "<f4"}[accessor["componentType"]])
        width = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}[accessor["type"]]
        return np.ndarray(
            (accessor["count"], width), dtype=dtype, buffer=binary, offset=offset,
            strides=(view.get("byteStride", width * dtype.itemsize), dtype.itemsize),
        )

    nodes = asset["nodes"]
    named = {node["name"]: i for i, node in enumerate(nodes)}
    parents = {child: i for i, node in enumerate(nodes) for child in node.get("children", [])}

    def rest_transform(index):
        node = nodes[index]
        pos = np.array(node.get("translation", (0, 0, 0)))
        rotation = Rotation.from_quat(node.get("rotation", (0, 0, 0, 1)))
        if index not in parents:
            return pos, rotation
        parent_pos, parent_rotation = rest_transform(parents[index])
        return parent_pos + parent_rotation.apply(pos), parent_rotation * rotation

    def joint(name):
        return rest_transform(named[name])[0]

    def position_bounds(index):
        position = data(index)
        accessor = asset["accessors"][index]
        accessor["min"] = position.min(axis=0).tolist()
        accessor["max"] = position.max(axis=0).tolist()

    def tuck_neck(primitive, face):
        index = primitive["attributes"]["POSITION"]
        position = data(index)
        head = joint("head")
        height = position[:, 1]
        # Fit the low face edge inside the collar and recess the adjacent
        # shoulder skin. Keep the displacement continuous across body pieces.
        if face:
            weight = np.clip((head[1] + 0.005 - height) / 0.032, 0, 1)
        else:
            width = np.clip((0.105 - np.abs(position[:, 0] - head[0])) / 0.035, 0, 1)
            weight = np.clip((height - (head[1] - 0.075)) / 0.023, 0, 1) * width
        weight = weight * weight * (3 - 2 * weight)
        radial = (0.60 if face else 0.62) * weight

        def tuck(points):
            points[:, (0, 2)] -= (points[:, (0, 2)] - head[[0, 2]]) * radial[:, None]
            points[:, 1] -= weight * (0.023 if face else 0.015)
            return points

        for target in primitive["targets"]:
            accessor = asset["accessors"][target["POSITION"]]
            if "sparse" in accessor:
                sparse = accessor["sparse"]
                indices = sparse["indices"]
                index_view = views[indices["bufferView"]]
                value_view = views[sparse["values"]["bufferView"]]
                dtype = {5121: "u1", 5123: "<u2", 5125: "<u4"}[indices["componentType"]]
                affected = np.frombuffer(binary, dtype, sparse["count"],
                                         index_view.get("byteOffset", 0) + indices.get("byteOffset", 0))
                delta = np.frombuffer(binary, "<f4", 3 * sparse["count"],
                                      value_view.get("byteOffset", 0) + sparse["values"].get("byteOffset", 0)).reshape(-1, 3)
                delta[:, (0, 2)] *= (1 - radial[affected])[:, None]
                accessor["min"] = np.minimum(delta.min(axis=0), 0).tolist()
                accessor["max"] = np.maximum(delta.max(axis=0), 0).tolist()
            elif "bufferView" in accessor:
                data(target["POSITION"])[:, (0, 2)] *= (1 - radial)[:, None]
                position_bounds(target["POSITION"])
        position[:] = tuck(position.copy())
        position_bounds(index)

    def arm_axis(side):
        axis = joint(f"forearm.{side}") - joint(f"upperarm.{side}")
        return axis / np.linalg.norm(axis)

    def back_cuffs(primitive):
        index = primitive["attributes"]["POSITION"]
        position = data(index)
        normal = data(primitive["attributes"]["NORMAL"])
        # Keep a continuous underlayer between the extended cuff and the
        # exposed arm. Set it back from the cloth where their surfaces overlap.
        for side, sign in (("L", 1), ("R", -1)):
            weight = np.clip((sign * position[:, 0] - 0.105) / 0.06, 0, 1)
            weight *= np.clip((0.275 - position[:, 1]) / 0.075, 0, 1)
            position += weight[:, None] * (0.023 * arm_axis(side) - 0.008 * normal)
        position_bounds(index)

    def fit_openings(position, primitive, unique, weld):
        faces = data(primitive["indices"]).reshape(-1, 3)
        oriented = np.concatenate([faces[:, [0, 1]], faces[:, [1, 2]], faces[:, [2, 0]]])
        welded = np.sort(weld[oriented], axis=1)
        edges, inverse, counts = np.unique(welded, axis=0, return_inverse=True, return_counts=True)
        boundary = (counts == 1) & (edges[:, 0] != edges[:, 1])
        border = edges[boundary]
        start, end = np.concatenate([border, border[:, ::-1]]).T
        graph = coo_matrix((np.ones(len(start)), (start, end)), shape=(len(unique), len(unique))).tocsr()
        degree = np.asarray(graph.sum(axis=1)).ravel()
        _, groups = connected_components(graph, directed=False)
        hems = []
        for group in np.unique(groups[degree > 0]):
            indices = np.flatnonzero(groups == group)
            opening = unique[indices]
            center = opening.mean(axis=0)
            if len(indices) < 12:
                continue
            if abs(center[0]) > 0.11 and center[1] > 0.16:
                side = "L" if center[0] > 0 else "R"
                axis = arm_axis(side)
                extend = 0.019 * axis
                hem_center = center + extend
            elif abs(center[0]) < 0.04 and center[1] > 0.29:
                axis = np.array([0, 1, 0])
                extend = 0.003 * axis
                hem_center = joint("neck")
            else:
                continue
            hem = oriented[boundary[inverse] & (groups[weld[oriented[:, 0]]] == group)]
            hems.append((hem, hem_center, axis))
            adjacent = graph[indices][:, indices]
            smooth = opening.copy()
            for _ in range(4):
                smooth = 0.5 * (smooth + (adjacent @ smooth) / degree[indices, None])
            if abs(center[0]) < 0.04:
                smooth[:, (0, 2)] += (center[[0, 2]] - smooth[:, (0, 2)]) * 0.10
            distance, nearest = cKDTree(opening).query(position)
            blend = np.clip(1 - distance / 0.024, 0, 1)
            position += ((smooth - opening)[nearest] + extend) * blend[:, None]
        return hems

    def append_data(index, values):
        accessor = asset["accessors"][index].copy()
        blob = values.tobytes()
        accessor["bufferView"] = len(views)
        accessor["count"] = len(values)
        accessor.pop("byteOffset", None)
        if "min" in accessor:
            accessor["min"] = values.min(axis=0).tolist()
            accessor["max"] = values.max(axis=0).tolist()
        views.append({"buffer": 0, "byteOffset": len(binary), "byteLength": len(blob)})
        binary.extend(blob + b"\0" * (-len(blob) % 4))
        asset["accessors"].append(accessor)
        return len(asset["accessors"]) - 1

    def line_openings(primitive, hems):
        # Fold the openings inward past the body surface. Copy bone weights
        # and UVs from the outer edge so the lining follows the cloth.
        attributes = primitive["attributes"]
        count = asset["accessors"][attributes["POSITION"]]["count"]
        vertices = []
        centers = []
        axes = []
        lining = []
        for boundary, center, axis in hems:
            unique, inverse = np.unique(boundary, return_inverse=True)
            a, b = boundary.T
            offset = count + sum(len(group) for group in vertices)
            inner_a, inner_b = inverse.reshape(-1, 2).T + offset
            vertices.append(unique)
            centers.extend([center] * len(unique))
            axes.extend([axis] * len(unique))
            lining.append(np.stack([b, a, inner_a, b, inner_a, inner_b], axis=1))
        vertices = np.concatenate(vertices)
        centers = np.array(centers)
        axes = np.array(axes)

        def radial(offsets):
            return offsets - np.sum(offsets * axes, axis=1, keepdims=True) * axes

        index = primitive["indices"]
        old_faces = data(index).copy()
        new_faces = np.concatenate(lining).astype(old_faces.dtype).reshape(-1, 1)
        primitive["indices"] = append_data(index, np.concatenate([old_faces, new_faces]))
        for name, index in attributes.items():
            source = data(index).copy()
            inner = source[vertices].copy()
            if name == "POSITION":
                inner += 0.007 * axes - 0.36 * radial(inner - centers)
            elif name == "NORMAL":
                inner += 0.8 * axes
                inner /= np.maximum(np.linalg.norm(inner, axis=1, keepdims=True), 1e-8)
            attributes[name] = append_data(index, np.concatenate([source, inner]))
        for target in primitive["targets"]:
            index = target["POSITION"]
            source = data(index).copy()
            inner = source[vertices].copy()
            inner -= 0.36 * radial(inner)
            target["POSITION"] = append_data(index, np.concatenate([source, inner]))

    def give_clearance(primitive, garment):
        index = primitive["attributes"]["POSITION"]
        position = data(index)
        normal = data(primitive["attributes"]["NORMAL"])
        # Duplicate vertices along UV seams must move together. The same
        # displacement applies to the base and to every relative shape key.
        unique, weld = np.unique(np.round(position, 5), axis=0, return_inverse=True)
        directions = np.zeros((int(weld.max()) + 1, 3))
        np.add.at(directions, weld, normal)
        directions /= np.maximum(np.linalg.norm(directions, axis=1, keepdims=True), 1e-8)
        hems = fit_openings(position, primitive, unique, weld) if garment == "tunic" else []
        clearance = (0.009 if garment == "tunic"
                     else 0.002 + 0.006 * np.clip((position[:, 1] + 0.34) / 0.30, 0, 1)[:, None])
        position += clearance * directions[weld]
        position_bounds(index)
        del position, normal
        if hems:
            line_openings(primitive, hems)

    def replace_atlas(material_index, usage, arm_uvs=()):
        material = asset["materials"][material_index]
        texture = asset["textures"][material["pbrMetallicRoughness"]["baseColorTexture"]["index"]]
        image = asset["images"][texture["extensions"]["EXT_texture_webp"]["source"]]
        view = views[image["bufferView"]]
        start = view.get("byteOffset", 0)
        cleaned = repair_image(binary[start:start + view["byteLength"]], usage, arm_uvs)
        # Replace the embedded image without keeping a second copy in the GLB.
        padded = cleaned + b"\0" * (-len(cleaned) % 4)
        end = (start + view["byteLength"] + 3) & ~3
        binary[start:end] = padded
        difference = len(padded) - (end - start)
        for other in views:
            if other.get("byteOffset", 0) >= end:
                other["byteOffset"] += difference
        view["byteLength"] = len(cleaned)

    arm_uvs = []
    skin_material = None
    for node in nodes:
        name = node["name"]
        face = name.startswith("head-face-")
        if face or name in {"skin", "skin-tunic"}:
            for primitive in asset["meshes"][node["mesh"]]["primitives"]:
                if not face:
                    position = data(primitive["attributes"]["POSITION"])
                    faces = data(primitive["indices"]).reshape(-1, 3)
                    center = position[faces].mean(axis=1)
                    arm = (np.abs(center[:, 0]) > 0.125) & (center[:, 1] > 0.10) & (center[:, 1] < 0.28)
                    arm_uvs.extend(data(primitive["attributes"]["TEXCOORD_0"])[faces[arm]])
                    skin_material = primitive["material"]
                    del position, faces
                tuck_neck(primitive, face)
                if name == "skin-tunic":
                    back_cuffs(primitive)
        if name in {"garment-tunic", "garment-trousers"}:
            garment = name.removeprefix("garment-")
            for primitive in asset["meshes"][node["mesh"]]["primitives"]:
                give_clearance(primitive, garment)
                replace_atlas(primitive["material"], garment)

    replace_atlas(skin_material, "skin", arm_uvs)
    asset["buffers"][0]["byteLength"] = len(binary)
    document = json.dumps(asset, separators=(",", ":")).encode()
    document += b" " * (-len(document) % 4)
    output.write_bytes(
        struct.pack("<4sIIII", b"glTF", 2, 28 + len(document) + len(binary), len(document), 0x4E4F534A)
        + document + struct.pack("<II", len(binary), 0x004E4942) + binary
    )


if __name__ == "__main__":
    repair(*map(Path, sys.argv[1:]))
