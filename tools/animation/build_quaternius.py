"""Assemble one Kinfall figure GLB from the Quaternius base character, outfit, hair and animation packs.

Run through Blender 4.5 LTS:
  blender -b --python-exit-code 1 -P tools/animation/build_quaternius.py -- SEX PACKS_DIR OUTPUT.glb
SEX is man or woman. PACKS_DIR holds the extracted Standard archives listed in THIRD_PARTY.md.
The base body and the animations share one skeleton, so the clips play as made, without retargeting.
"""

import bpy
import json
import os
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_figures import PACKS, STANDING
from figure_glb import seal_loops
from figure_hair import DERIVED, grow
from face_patch import base_texture, faces_at, feather
from figure_boots import TALL, add_generated_boots
from figure_checks import check_pieces
from figure_pieces import add_generated_pieces
from figure_meshes import keep_faces, split_body
from figure_texture import pixels, prepare_skin_atlas
from garment_cloth import add_cloak_bone, clear_gait, cloak_and_capelet, wool
from figure_items import clearance, hang_gear, follow_sheaths, hang_weapons, idle, padded, report_crossings
from retarget import MAP

FPS = 60
# Set while tuning the item sockets: report crossings instead of stopping the build.
ALLOW_CROSSINGS = bool(__import__("os").environ.get("KH_ALLOW_CROSSINGS"))
TEXTURE_SIZE = 1024
HAIR = (0.5, 0.36, 0.25)
# The ten faces baked onto the front of the base head by bake_faces.py.
FACES = Path(__file__).resolve().parent / "faces"
# Bones the game names, and the pack clip ShakeHead takes (the libraries have no other head shake).
BONES = {source: name for name, source in MAP.items()}
CLIPS = {name: key for pack in PACKS for name, key in pack.items()} | {"ShakeHead": "Idle_No_Loop"}
LOOPS = {name for name, key in CLIPS.items() if key.endswith("_Loop")} | {"Drink"}
LOOKS = {
    "man": {"outfit": "Male_Peasant", "body": "Superhero_Male_FullBody", "skin": "T_Superhero_Male_Ligh.png",
            "hair": {"buzz": "Hair_Buzzed", "parted": "Hair_SimpleParted", "long": "Hair_Long", "buns": "Hair_Buns"},
            "beard": {"full": "Hair_Beard"}, "sleeves": ()},
    "woman": {"outfit": "Female_Peasant", "body": "Superhero_Female_FullBody", "skin": "T_Superhero_Female_Light_BaseColor.png",
              "hair": {"buzz": "Hair_BuzzedFemale", "parted": "Hair_SimpleParted", "long": "Hair_Long", "buns": "Hair_Buns"},
              # Her tunic has long sleeves: the bare arms hide under it, the hands stay.
              "beard": {}, "sleeves": ("upperarm_", "lowerarm_")},
}


# Garments made from the bare body: the bones whose faces they cover, how far out they sit, and their cloth.
# The skin under them is hidden, so they sit just off it, under the pack garments and bracers.
SHELLS = {
    "gloves": (("hand_", "thumb_", "index_", "middle_", "ring_", "pinky_"), 0.001, (0.07, 0.04, 0.025)),
    "shirt": (("spine_", "clavicle_", "upperarm_", "lowerarm_"), 0.0005, (0.40, 0.32, 0.20)),
}


# The body each pack hairstyle was modelled on; on the other body it is refitted to that head.
HAIR_BODY = {"Hair_Buzzed": "man", "Hair_SimpleParted": "man", "Hair_Beard": "man",
             "Hair_BuzzedFemale": "woman", "Hair_Long": "woman", "Hair_Buns": "woman"}


def find(root, name):
    return next(p for p in root.rglob(name) if "FBX" not in str(p))


def bring(path, rig):
    """Import a glTF rigged to the shared skeleton and bind its meshes to the figure's rig."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    new = set(bpy.data.objects) - before
    meshes = [o for o in new if o.type == "MESH" and o.name != "Icosphere" and not o.name.startswith("Icosphere")]
    for o in new - set(meshes):
        if rig is None and o.type == "ARMATURE":
            rig = o
        else:
            bpy.data.objects.remove(o, do_unlink=True)
    for mesh in meshes:
        for modifier in mesh.modifiers:
            if modifier.type == "ARMATURE":
                modifier.object = rig
        mesh.parent = rig
    return rig, meshes


def bind_to_head(obj, rig):
    """Pack hairstyles are plain meshes: skin every vertex to the head bone so they follow it."""
    world = obj.matrix_world.copy()
    obj.parent = None
    obj.matrix_world = world
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    obj.parent = rig
    obj.matrix_parent_inverse = rig.matrix_world.inverted()
    obj.vertex_groups.clear()
    obj.vertex_groups.new(name="Head").add(range(len(obj.data.vertices)), 1.0, "REPLACE")
    for modifier in [m for m in obj.modifiers if m.type == "ARMATURE"]:
        obj.modifiers.remove(modifier)
    obj.modifiers.new("Armature", "ARMATURE").object = rig


def join(objects, name):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    if len(objects) > 1:
        bpy.ops.object.join()
    objects[0].name = objects[0].data.name = name
    return objects[0]


def dominant(body):
    """The name of the vertex group that weighs most on each face of the body."""
    import bmesh
    groups = {g.index: g.name for g in body.vertex_groups}
    mesh = bmesh.new()
    mesh.from_mesh(body.data)
    owners = []
    for face in mesh.faces:
        weight = {}
        for v in face.verts:
            for g in body.data.vertices[v.index].groups:
                weight[groups[g.group]] = weight.get(groups[g.group], 0) + g.weight
        owners.append(max(weight, key=weight.get) if weight else "")
    mesh.free()
    return owners


def cloth(name, colour, double=False):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    shader = material.node_tree.nodes["Principled BSDF"]
    shader.inputs["Base Color"].default_value = (*colour, 1)
    shader.inputs["Roughness"].default_value = 0.95
    material.use_backface_culling = not double
    return material


def shell(body, name, bones, offset, colour, hidden_under=None):
    """A garment cut from the bare body's faces on the given bones and pushed out along their normals.
    It keeps the body's weights, so it moves with the skin under it. Faces on hidden_under's bones go
    to a `garment-<name>@<cover>` piece that the game hides while that cover is worn."""
    owners = dominant(body)
    material = wool(name, colour) if name == "shirt" else cloth(name, colour)
    pieces = []
    for suffix, wanted in hidden_under or (("", bones),):
        piece = body.copy()
        piece.data = body.data.copy()
        bpy.context.scene.collection.objects.link(piece)
        keep_faces(piece, lambda f, wanted=wanted: owners[f.index].startswith(wanted))
        for v in piece.data.vertices:
            v.co += v.normal * offset
        piece.data.materials.clear()
        piece.data.materials.append(material)
        piece.name = piece.data.name = f"garment-{name}{suffix}"
        if piece.data.polygons:
            pieces.append(piece)
        else:
            bpy.data.objects.remove(piece, do_unlink=True)
    return pieces


def match_tone(face, base, alpha):
    """Give the painted face the head skin's mean tone and contrast, measured where the two meet.

    The ring around the cut is the one place both images show skin, so its mean and spread set
    a per-channel gain and offset (the gain is kept modest so the painted features stay).
    """
    import numpy as np
    ring = ((alpha[..., 0] > 0.15) & (alpha[..., 0] < 0.95))
    if ring.sum() < 64:
        return face
    mean_face, mean_base = face[ring].mean(axis=0), base[ring].mean(axis=0)
    spread = (base[ring].std(axis=0) / np.maximum(face[ring].std(axis=0), 1e-4)).clip(0.8, 1.25)
    return ((face - mean_face) * spread + mean_base).clip(0, 1)


def add_faces(sex):
    """Cut the front of the bare head into `skin-head` and give it ten textured copies, `head-face-<x>`.

    The pack eyebrows go with the bare patch: every face has its own painted brows.
    """
    skin = bpy.data.objects["skin"]
    baked = json.loads((FACES / f"{sex}-faces.json").read_text())
    patch = faces_at(skin, baked["centres"])
    u0, v0, u1, v1 = baked["rect"]
    atlas = base_texture(skin.data.materials[0]).image
    if atlas.size[0] > TEXTURE_SIZE:
        atlas.scale(TEXTURE_SIZE, TEXTURE_SIZE * atlas.size[1] // atlas.size[0])
    images = {letter: bpy.data.images.load(str(FACES / f"{sex}-face-{letter}.webp")) for letter in "abcdefghij"}
    base, alpha = feather(skin, patch, baked["rect"], atlas, images["a"].size)
    bare = skin.copy()
    bare.data = skin.data.copy()
    bpy.context.scene.collection.objects.link(bare)
    keep_faces(bare, lambda f: f.index in patch, preserve_normals=True)
    keep_faces(skin, lambda f: f.index not in patch, preserve_normals=True)
    source = bare.data.materials[0]
    for letter, image in images.items():
        head = bare.copy()
        head.data = bare.data.copy()
        bpy.context.scene.collection.objects.link(head)
        uv = head.data.uv_layers[0].data
        face_uv = head.data.uv_layers.new(name="face")
        for i, loop in enumerate(uv):
            u, v = (loop.uv.x - u0) / (u1 - u0), (loop.uv.y - v0) / (v1 - v0)
            assert 0 <= u <= 1 and 0 <= v <= 1, "the face patch leaves the baked rectangle"
            face_uv.data[i].uv = (u, v)
        material = source.copy()
        material.name = f"face-{letter}"
        nodes, links = material.node_tree.nodes, material.node_tree.links
        texture = base_texture(material)
        colours = pixels(image)
        colours[..., :3] = base * (1 - alpha) + match_tone(colours[..., :3], base, alpha) * alpha
        image.pixels.foreach_set(colours.ravel())
        image.pack()
        texture.image = image
        mapping = nodes.new("ShaderNodeUVMap")
        mapping.uv_map = "face"
        links.new(mapping.outputs[0], texture.inputs["Vector"])
        head.data.materials[0] = material
        head.name = head.data.name = f"head-face-{letter}"
    join([bare, bpy.data.objects["eyebrows"]], "skin-head")


def head_box(body):
    """Rest-pose bounds of the body's vertices that the head bone mostly carries."""
    from mathutils import Vector
    head = body.vertex_groups["Head"].index
    points = [body.matrix_world @ v.co for v in body.data.vertices
              if any(g.group == head and g.weight > 0.5 for g in v.groups)]
    low = Vector(min(p[i] for p in points) for i in range(3))
    high = Vector(max(p[i] for p in points) for i in range(3))
    return (low + high) / 2, high - low


def refit(meshes, source, target):
    """Move hair modelled on the source head onto the target head: match their centres and sizes."""
    (from_centre, from_size), (to_centre, to_size) = source, target
    for mesh in meshes:
        inverse = mesh.matrix_world.inverted()
        for v in mesh.data.vertices:
            p = mesh.matrix_world @ v.co
            p = to_centre + type(p)(
                ((p - from_centre)[i] * to_size[i] / from_size[i] for i in range(3)))
            v.co = inverse @ p


def rename_paths(action):
    for layer in action.layers:
        for strip in layer.strips:
            for slot in action.slots:
                bag = strip.channelbag(slot)
                for curve in bag.fcurves if bag else ():
                    for source, name in BONES.items():
                        curve.data_path = curve.data_path.replace(f'"{source}"', f'"{name}"')


def level_feet(rig, action):
    """The packs' standing clips hold the right foot about 7 mm above the left. On every frame,
    stretch the higher leg in its own bend plane until its ball meets the other, keeping the
    foot's angle, so both soles rest on the ground."""
    from mathutils import Matrix
    rig.animation_data.action = action
    rig.animation_data.action_slot = action.slots[0]
    bones = rig.pose.bones
    layer = bpy.context.view_layer

    def turn(bone, pivot, a, b):
        bone.matrix = Matrix.Translation(pivot) @ a.rotation_difference(b).to_matrix().to_4x4() \
            @ Matrix.Translation(-pivot) @ bone.matrix
        layer.update()

    first, last = (int(f) for f in action.frame_range)
    for frame in range(first, last + 1):
        bpy.context.scene.frame_set(frame)
        balls = {side: bones[f"ball_{side.lower()}"].head.z for side in "LR"}
        high = max(balls, key=balls.get)
        drop = balls[high] - min(balls.values())
        if drop < 0.001:
            continue
        thigh, shin, foot = (bones[f"{part}.{high}"] for part in ("thigh", "shin", "foot"))
        hip, knee, ankle = thigh.head.copy(), shin.head.copy(), foot.head.copy()
        keep = foot.matrix.copy()
        goal = ankle.copy()
        goal.z -= drop
        upper, lower = (knee - hip).length, (ankle - knee).length
        axis = goal - hip
        reach = min(axis.length, upper + lower - 1e-4)
        axis.normalize()
        bend = (knee - hip) - axis * (knee - hip).dot(axis)
        bend.normalize()
        along = (upper * upper - lower * lower + reach * reach) / (2 * reach)
        target_knee = hip + axis * along + bend * max(0, upper * upper - along * along) ** 0.5
        turn(thigh, hip, knee - hip, target_knee - hip)
        turn(shin, shin.head.copy(), foot.head - shin.head, goal - shin.head)
        keep.translation = foot.head
        foot.matrix = keep
        layer.update()
        for bone in (thigh, shin, foot):
            bone.keyframe_insert("rotation_quaternion", frame=frame)
    rig.animation_data.action = None


def build(sex, packs, output):
    look = LOOKS[sex]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = FPS
    rig, parts = bring(find(packs, f"{look['outfit']}.gltf"), None)
    by = {o.name.rsplit("_", 1)[-1]: o for o in parts}
    # The outfit's arm piece holds bracers and bare hands: keep the bracers, the body supplies the hands.
    arms = by["Arms"]
    cloth = [i for i, m in enumerate(arms.data.materials) if "Peasant" in m.name]
    keep_faces(arms, lambda f: f.material_index in cloth)
    join([by["Body"], arms], "garment-tunic")
    tunic = by["Body"]
    # Her sleeves end in fingerless gloves: hide them under worn gloves, or the two fight for the same pixels.
    hands = SHELLS["gloves"][0]
    owners = dominant(tunic)
    if any(o.startswith(hands) for o in owners):
        cuffs = tunic.copy()
        cuffs.data = tunic.data.copy()
        bpy.context.scene.collection.objects.link(cuffs)
        keep_faces(cuffs, lambda f: owners[f.index].startswith(hands))
        cuffs.name = cuffs.data.name = "garment-tunic@gloves"
        keep_faces(tunic, lambda f: not owners[f.index].startswith(hands))
    by["Legs"].name = "garment-trousers"
    by["Feet"].name = "garment-boots"
    _, body = bring(find(packs, f"{look['body']}.gltf"), rig)
    heads = {}
    for name, other in LOOKS.items():
        # Measure both base heads: hairstyles made for one body are refitted to the other.
        if name == sex:
            heads[name] = head_box(next(o for o in body if o.name.lower().startswith("superhero")))
        else:
            before = set(bpy.data.objects)
            bpy.ops.import_scene.gltf(filepath=str(find(packs, f"{other['body']}.gltf")))
            new = set(bpy.data.objects) - before
            heads[name] = head_box(next(o for o in new if o.name.lower().startswith("superhero")))
            for o in new:
                bpy.data.objects.remove(o, do_unlink=True)
    bare = next(o for o in body if o.name.lower().startswith("superhero"))
    # The shirt's body sits under the tunic: hide it there, and its sleeves too when the tunic has long ones.
    covered = ("spine_", "clavicle_", *look["sleeves"])
    for name, (bones, offset, colour) in SHELLS.items():
        open_ = tuple(b for b in bones if b not in covered)
        split = (("@tunic", covered), ("", open_)) if name == "shirt" else None
        shell(bare, name, bones, offset, colour, split)
    _, hood = bring(find(packs, f"{look['outfit'].split('_')[0]}_Ranger_Head_Hood.gltf"), rig)
    hood = join(hood, "garment-hood")
    centre, size = heads[sex]
    inverse = hood.matrix_world.inverted()
    for vertex in hood.data.vertices:
        point = hood.matrix_world @ vertex.co
        # The fabric behind and above the skull needs less ease than the original hood.
        if point.z > centre.z:
            point.y -= max(0, point.y - centre.y - size.y * 0.50) * 0.45
            point.z -= max(0, point.z - centre.z - size.z * 0.50) * 0.35
        vertex.co = inverse @ point
    for o in body:
        if o.name.lower().startswith("superhero"):
            skin = bpy.data.images.load(str(find(packs, look["skin"])))
            skin.scale(TEXTURE_SIZE, TEXTURE_SIZE * skin.size[1] // skin.size[0])
            prepare_skin_atlas(skin)
            for material in o.data.materials:
                base_texture(material).image = skin
            split_body(o, by["Feet"], by["Legs"], look["sleeves"])
        else:
            o.name = o.data.name = o.name.lower()
    add_faces(sex)
    for kind in ("hair", "beard"):
        derived = {style: look[kind][base] for style, base in DERIVED.items()} if kind == "hair" else {}
        for style, source in {**look[kind], **derived}.items():
            _, meshes = bring(find(packs, f"{source}.gltf"), rig)
            if HAIR_BODY[source] != sex:
                refit(meshes, heads[HAIR_BODY[source]], heads[sex])
            hair = join(meshes, f"{kind}-{style}")
            bind_to_head(hair, rig)
            if style in DERIVED:
                grow(hair, style, (rig.matrix_world @ rig.data.bones["Head"].head_local).z + 0.015)
                hair.vertex_groups["Head"].add(range(len(hair.data.vertices)), 1.0, "REPLACE")
    for material in bpy.data.materials:
        # Two normal maps the packs reference are missing; an exported texture without an image breaks loaders.
        for node in list(material.node_tree.nodes if material.node_tree else ()):
            image = node.image if node.type == "TEX_IMAGE" else False
            if image is None or image and not image.packed_file and not Path(bpy.path.abspath(image.filepath)).is_file():
                material.node_tree.nodes.remove(node)
    for image in bpy.data.images:
        if image.name.startswith("T_Hair") and "Normal" not in image.name:
            # The hair textures are grey, made for tinting: bake a mid brown that the game's hair tones scale.
            pixels = list(image.pixels)
            for i in range(0, len(pixels), 4):
                pixels[i:i + 3] = (pixels[i] * HAIR[0], pixels[i + 1] * HAIR[1], pixels[i + 2] * HAIR[2])
            image.pixels = pixels
        if image.size[0] > TEXTURE_SIZE:
            image.scale(TEXTURE_SIZE, TEXTURE_SIZE * image.size[1] // image.size[0])
    for source, name in BONES.items():
        rig.data.bones[source].name = name
    rig.name = "rig"

    rig.animation_data_create()
    for path in sorted(packs.rglob("UAL*_Standard.glb")):
        before_objects, before_actions = set(bpy.data.objects), set(bpy.data.actions)
        bpy.ops.import_scene.gltf(filepath=str(path))
        for o in set(bpy.data.objects) - before_objects:
            bpy.data.objects.remove(o, do_unlink=True)
        for action in set(bpy.data.actions) - before_actions:
            names = [name for name, key in CLIPS.items() if key == action.name]
            if not names:
                bpy.data.actions.remove(action)
                continue
            rename_paths(action)
            action.name = names[0]
            for extra in names[1:]:
                action.copy().name = extra
    for name in STANDING:
        level_feet(rig, bpy.data.actions[name])
    for name in LOOPS:
        # The packs' loops end a hair away from their first pose: close them exactly before sampling.
        action = bpy.data.actions[name]
        for layer in action.layers:
            for strip in layer.strips:
                for slot in action.slots:
                    for curve in strip.channelbag(slot).fcurves:
                        keys = curve.keyframe_points
                        if len(keys) > 1:
                            keys[-1].co.y = keys[0].co.y
    add_cloak_bone(rig)
    objects = bpy.data.objects
    boots = add_generated_boots(rig, Path(__file__).resolve().parent / "boots")
    pieces = add_generated_pieces(rig, Path(__file__).resolve().parent / "pieces")
    check_pieces(pieces)
    if os.environ.get("KH_CHECKS_ONLY") == "1":
        # The fit is judged here; the export that follows takes the longest, so a fit under work can stop short of it.
        print("CHECKS_ONLY done", flush=True)
        raise SystemExit(0)
    clothes = [objects["garment-tunic"], objects["garment-trousers"]]
    # The sheaths keep clear of the bare legs too, which show when no trousers are worn.
    sheaths = hang_weapons(rig, clothes + boots + pieces + [objects[n] for n in ("skin-trousers", "skin-boots+trousers", "skin-boots", "skin-boots+calf", "skin-shins", "garment-boots")
                                                          if n in objects], LOOPS)
    # The cloak and the hood's capelet are shaped over the idle pose, so they wait for the clips; the
    # cloak drapes over the sheathed weapons as well.
    covered_body = [o for o in bpy.data.objects if o.type == "MESH" and (
        o.name.startswith("skin") and o.name != "skin-gloves"
        or o.name in ("garment-tunic", "garment-trousers", "garment-boots", "garment-shirt", "garment-shirt@tunic")
        or o.name.startswith(("garment-tunic-", "garment-trousers-")))]
    idle(rig)
    pads = padded(sheaths, margin=0.04)
    bare_legs = [objects[n] for n in ("garment-trousers", "skin-trousers", "skin-boots+trousers", "skin-boots+calf", "skin-shins") if n in objects]
    legs = [objects[n] for n in ("garment-trousers", "skin-trousers", "garment-boots", "skin-boots+trousers",
                                        "skin-boots", "skin-boots+calf", "skin-shins") if n in objects] + boots + [p for p in pieces if "-tunic-" not in p.name and not p.name.startswith("garment-tunic-")]
    _, capelet = cloak_and_capelet(rig, covered_body + pads, [hood])
    for pad in pads:
        bpy.data.objects.remove(pad, do_unlink=True)
    join([hood, capelet], "garment-hood")
    cloak = objects["garment-cloak"]
    gear = hang_gear(rig, [objects["skin"], objects["skin-head"]], clothes, cloak, sheaths)
    print("cloak vertices following the sheaths:", follow_sheaths(cloak, rig, sheaths))
    # The cloth pressed under the pack follows the chest, except right over the belt knife below it.
    follow_sheaths(cloak, rig, [gear["pack+cloak"]], reach=0.2)
    follow_sheaths(cloak, rig, [o for o in sheaths if o.name.endswith("@belt")], reach=0.06)
    clear_gait(rig, cloak, legs)
    crossings = clearance(rig, CLIPS, [
        *((o, [*legs, cloak, objects["garment-tunic"]]) for o in sheaths),
        (gear["pack+cloak"], [cloak]), (gear["pack"], [objects["garment-tunic"]]),
        (gear["helmet"], [objects["skin"], objects["skin-head"]]),
        (cloak, legs),
        # A generated boot's shaft must stay outside the leg it is worn on and the trousers over it.
        # A tall one hides the calf panel, so only what is left above it must stay outside.
        *((boot, [o for o in bare_legs if not (boot.name.replace("garment-boots-", "boot-") in TALL and o.name == "skin-boots+calf")])
          for boot in boots),
        # A generated pair of trousers must stay outside the bare legs it is worn over (not the trousers it replaces).
        *((piece, [o for o in bare_legs if o.name != "garment-trousers"]) for piece in pieces if piece.name.startswith("garment-trousers-")),
        # The hairstyles that hang behind the head must clear the collar, the cloak and the packs.
        *((objects[f"hair-{style}"], [objects["garment-tunic"], cloak, gear["pack"], gear["pack+cloak"]])
          for style in DERIVED),
    ])
    refused = report_crossings(crossings, sheaths)
    if refused and not ALLOW_CROSSINGS:
        raise SystemExit("an item crosses the figure in a clip")
    for name in CLIPS:
        action = bpy.data.actions[name]
        track = rig.animation_data.nla_tracks.new()
        track.name = name
        track.strips.new(name, int(action.frame_range[0]), action)
        track.mute = True
    bpy.ops.export_scene.gltf(
        filepath=str(output), export_image_format="WEBP",
        export_animation_mode="NLA_TRACKS", export_frame_range=False,
        export_force_sampling=True, export_optimize_animation_size=True,
    )
    seal_loops(output, LOOPS)


if __name__ == "__main__":
    sex, packs, output = sys.argv[sys.argv.index("--") + 1:]
    build(sex, Path(packs).resolve(), Path(output).resolve())
