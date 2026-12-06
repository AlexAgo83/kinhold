"""Bake the ten faces onto the base head's texture: one patch texture per face, for build_quaternius.py.

Run through Blender 4.5 LTS on a figure built by build_quaternius.py before the faces were added (its head
whole, as at commit 96e4f9c):
  blender -b --python-exit-code 1 -P tools/animation/bake_faces.py -- SEX FIGURE.glb WARPED_DIR OUT_DIR
WARPED_DIR holds <SEX>-quaternius.json (the head's front frame) and <SEX>-face-<a..j>-warped.png, the old
faces warped onto that frame by warp_faces.py, alpha being how much of the old face shows. OUT_DIR gets
<SEX>-face-<x>.webp, the face patch's texture rectangle with the old face projected in, and <SEX>-faces.json:
that rectangle and the centres of the patch's faces, which the build cuts out of the head.
"""

import bpy
import json
import sys
from pathlib import Path

import numpy as np

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from face_patch import base_texture, centres, cut_points, fill_holes, uv_rect

BAKE = 4096  # bake resolution of the whole atlas; only the patch's rectangle is kept
SIDE = 512  # longest side of a face texture
FACES = "abcdefghij"
# How much of the old face a surface takes from the projection, from its normal's y (the front is -y):
# all of it facing the front, none beyond about 75 degrees, so the face fades out before the jaw's underside.
TURN = (-4, -1)


def turned(y):
    return min(max(TURN[0] * y + TURN[1], 0), 1)


def main(sex, figure, warped, out):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=figure)
    for o in bpy.data.objects:
        if o.type == "ARMATURE":
            o.data.pose_position = "REST"
    bpy.context.view_layer.update()
    skin = bpy.data.objects["skin"]
    frame = json.loads((Path(warped) / f"{sex}-quaternius.json").read_text())
    (cx, cz), size = frame["centre"], frame["size"]
    world = [skin.matrix_world @ v.co for v in skin.data.vertices]
    normals = [(skin.matrix_world.to_3x3() @ v.normal).normalized() for v in skin.data.vertices]
    proj = skin.data.uv_layers.new(name="proj")
    for loop in skin.data.loops:
        p = world[loop.vertex_index]
        proj.data[loop.index].uv = ((p.x - cx) / size + 0.5, (p.z - cz) / size + 0.5)
    images = {letter: bpy.data.images.load(str(Path(warped) / f"{sex}-face-{letter}-warped.png")) for letter in FACES}
    # What the bake lays on each vertex: the most any old face shows there, times how squarely it faces the front.
    reach = [0.0] * len(world)
    for image in images.values():
        alpha = np.array(image.pixels[:]).reshape(image.size[1], image.size[0], 4)[:, :, 3]
        rows, columns = alpha.shape
        for v, p in enumerate(world):
            row = min(max(int(((p.z - cz) / size + 0.5) * rows), 0), rows - 1)
            column = min(max(int(((p.x - cx) / size + 0.5) * columns), 0), columns - 1)
            reach[v] = max(reach[v], float(alpha[row, column]) * turned(normals[v].y))
    # The patch: every face the projection changes, and the creases those enclose.
    faces = fill_holes(skin, [p.index for p in skin.data.polygons if any(reach[v] > 0.002 for v in p.vertices)])
    rect = uv_rect(skin, faces, 4 / 1024)
    cut = cut_points(skin, faces)
    worst = max(reach[v] for v, p in enumerate(world) if (round(p.x, 5), round(p.y, 5), round(p.z, 5)) in cut)
    assert worst < 0.02, f"the old faces reach the patch's cut ({worst:.3f}): a seam would show"
    print("patch", len(faces), "of", len(skin.data.polygons), "faces, cut reach", round(worst, 4))

    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 1
    scene.render.bake.margin = 8
    source = skin.data.materials[0]
    atlas = base_texture(source).image
    material = bpy.data.materials.new("bake")
    material.use_nodes = True
    nodes, links = material.node_tree.nodes, material.node_tree.links
    nodes.clear()

    def node(kind, **values):
        n = nodes.new(kind)
        for key, value in values.items():
            setattr(n, key, value)
        return n

    base_uv = node("ShaderNodeUVMap", uv_map=skin.data.uv_layers[0].name)
    face_uv = node("ShaderNodeUVMap", uv_map="proj")
    base = node("ShaderNodeTexImage", image=atlas, interpolation="Cubic")
    face = node("ShaderNodeTexImage", extension="CLIP", interpolation="Cubic")
    links.new(base_uv.outputs[0], base.inputs[0])
    links.new(face_uv.outputs[0], face.inputs[0])
    # Only the side turned to the projection takes the face; it fades out towards the profile.
    normal = node("ShaderNodeNewGeometry")
    split = node("ShaderNodeSeparateXYZ")
    facing = node("ShaderNodeMath", operation="MULTIPLY_ADD", use_clamp=True)
    facing.inputs[1].default_value, facing.inputs[2].default_value = TURN
    amount = node("ShaderNodeMath", operation="MULTIPLY", use_clamp=True)
    mix = node("ShaderNodeMix", data_type="RGBA")
    emit = node("ShaderNodeEmission")
    output = node("ShaderNodeOutputMaterial")
    links.new(normal.outputs["Normal"], split.inputs[0])
    links.new(split.outputs["Y"], facing.inputs[0])
    links.new(facing.outputs[0], amount.inputs[0])
    links.new(face.outputs["Alpha"], amount.inputs[1])
    links.new(amount.outputs[0], mix.inputs["Factor"])
    links.new(base.outputs["Color"], mix.inputs[6])
    links.new(face.outputs["Color"], mix.inputs[7])
    links.new(mix.outputs[2], emit.inputs[0])
    links.new(emit.outputs[0], output.inputs[0])
    target = node("ShaderNodeTexImage")
    target.image = bpy.data.images.new("baked", BAKE, BAKE)
    nodes.active = target
    skin.data.materials.clear()
    skin.data.materials.append(material)
    bpy.ops.object.select_all(action="DESELECT")
    skin.select_set(True)
    bpy.context.view_layer.objects.active = skin

    u0, v0, u1, v1 = rect
    x0, y0, x1, y1 = int(u0 * BAKE), int(v0 * BAKE), int(u1 * BAKE) + 1, int(v1 * BAKE) + 1
    scale = SIDE / max(x1 - x0, y1 - y0)
    width, height = round((x1 - x0) * scale), round((y1 - y0) * scale)
    for letter in FACES:
        face.image = images[letter]
        bpy.ops.object.bake(type="EMIT")
        pixels = np.array(target.image.pixels[:]).reshape(BAKE, BAKE, 4)[y0:y1, x0:x1]
        crop = bpy.data.images.new(f"{sex}-face-{letter}", x1 - x0, y1 - y0)
        crop.pixels = pixels.ravel()
        crop.scale(width, height)
        crop.filepath_raw = str(Path(out) / f"{sex}-face-{letter}.webp")
        crop.file_format = "WEBP"
        scene.render.image_settings.quality = 90
        crop.save()
        print("baked", letter, width, height)
    # The build cuts these faces out of the head and maps their UVs into this rectangle.
    (Path(out) / f"{sex}-faces.json").write_text(json.dumps({
        "rect": [x0 / BAKE, y0 / BAKE, x1 / BAKE, y1 / BAKE],
        "centres": [[round(c, 5) for c in centre] for centre in centres(skin, faces)]}) + "\n")


if __name__ == "__main__":
    main(*sys.argv[sys.argv.index("--") + 1:])
