"""Builds Kinhold's own biome plants in Blender: trunk, branches and foliage cards with a painted cut-out.

blender -b --python-exit-code 1 -P tools/animation/flora_species.py -- <out dir> [species ...]

Each species writes `<id>.glb` (glTF, Y up, metres, standing on its foot at the origin), and each tree also
`<id>-impostor.png`, the orthographic bake the distant tree cards show, and `<id>-turntable.png`, four views a
quarter turn apart on a light ground for review. Every measure is printed on a `CHECK ` line: triangles,
height, crown width, and for a tree the impostor's `size` and `centre` for the table in
src/render/region-flora.ts. The textures are painted here from seeded strokes, so the models are this
repository's own work under its licence. Nothing reads the network.
"""

import math
import os
import random
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
out_dir = os.path.abspath(argv[0] if argv else "flora-out")
wanted = argv[1:]
os.makedirs(out_dir, exist_ok=True)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def hex_rgb(code):
    code = code.lstrip("#")
    return [int(code[i : i + 2], 16) / 255 for i in (0, 2, 4)]


# ---------------------------------------------------------------------------------------------------------
# Painted cut-out textures: strokes of round dabs into an RGBA array, v up the branch.


class Canvas:
    def __init__(self, width, height):
        self.width = width
        self.height = height
        self.pixels = np.zeros((height, width, 4), dtype=np.float32)

    def dab(self, x, y, radius, colour):
        x0, x1 = int(max(0, x - radius - 1)), int(min(self.width, x + radius + 2))
        y0, y1 = int(max(0, y - radius - 1)), int(min(self.height, y + radius + 2))
        if x0 >= x1 or y0 >= y1:
            return
        ys, xs = np.mgrid[y0:y1, x0:x1]
        cover = np.clip(radius + 0.5 - np.hypot(xs + 0.5 - x, ys + 0.5 - y), 0, 1)
        cell = self.pixels[y0:y1, x0:x1]
        mask = cover > cell[..., 3]
        for channel in range(3):
            cell[..., channel] = np.where(mask, colour[channel], cell[..., channel])
        cell[..., 3] = np.maximum(cell[..., 3], cover)

    def stroke(self, start, end, radius_from, radius_to, colour):
        """A stroke between two points in 0..1 texture space, tapering from one radius to the other (pixels)."""
        ax, ay = start[0] * self.width, start[1] * self.height
        bx, by = end[0] * self.width, end[1] * self.height
        steps = max(2, int(math.hypot(bx - ax, by - ay) / 0.6))
        for step in range(steps + 1):
            t = step / steps
            self.dab(
                ax + (bx - ax) * t,
                ay + (by - ay) * t,
                radius_from + (radius_to - radius_from) * t,
                colour,
            )

    def image(self, name):
        image = bpy.data.images.new(name, self.width, self.height, alpha=True)
        image.pixels.foreach_set(self.pixels.ravel())
        image.pack()
        return image


def shade(rng, base, spread):
    """A colour near `base`, each channel moved by up to `spread`, the same way for the three."""
    shift = rng.uniform(-spread, spread)
    return [min(1, max(0, channel + shift + rng.uniform(-0.015, 0.015))) for channel in base]


def needle_spray(seed, colours, twig):
    """A pine branch seen from above: a twig up the middle and needles slanting toward its tip."""
    rng = random.Random(seed)
    canvas = Canvas(128, 512)
    canvas.stroke((0.5, 0.0), (0.5, 0.97), 3.2, 1.2, twig)
    # Side twigs, then needles on everything, the outline an elongated leaf: widest a third of the way up.
    stems = [(0.5, 0.02, 0.5, 0.97)]
    for t in np.arange(0.06, 0.88, 0.07):
        for side in (-1, 1):
            reach = 0.4 * math.sin(math.pi * min(1, (1 - t) * 1.2)) + 0.08
            end = (0.5 + side * reach, t + 0.16 + rng.uniform(-0.03, 0.03))
            canvas.stroke((0.5, t), end, 1.6, 0.8, twig)
            stems.append((0.5, t, *end))
    for x0, y0, x1, y1 in stems:
        length = math.hypot(x1 - x0, (y1 - y0) * 4)
        for step in range(int(length * 160)):
            t = rng.random()
            x, y = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t
            for side in (-1, 1):
                angle = math.radians(rng.uniform(25, 55))
                size = rng.uniform(0.09, 0.14) * (1 - 0.3 * t)
                dx = side * math.sin(angle) * size
                dy = math.cos(angle) * size * 0.25
                tip = (min(0.99, max(0.01, x + dx)), min(0.995, y + dy))
                canvas.stroke((x, y), tip, 1.7, 0.8, shade(rng, rng.choice(colours), 0.05))
    return canvas


# ---------------------------------------------------------------------------------------------------------
# Geometry helpers.


def material(name, image=None, colour=(0.3, 0.25, 0.2), roughness=1.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = 0
    if image is None:
        bsdf.inputs["Base Color"].default_value = (*colour, 1)
        return mat
    texture = mat.node_tree.nodes.new("ShaderNodeTexImage")
    texture.image = image
    texture.interpolation = "Linear"
    mat.node_tree.links.new(texture.outputs["Color"], bsdf.inputs["Base Color"])
    mat.node_tree.links.new(texture.outputs["Alpha"], bsdf.inputs["Alpha"])
    mat.surface_render_method = "DITHERED"
    return mat


class Builder:
    """Collects quads and tube rings into one mesh per material."""

    def __init__(self):
        self.parts = {}

    def _part(self, mat):
        return self.parts.setdefault(mat.name, {"mat": mat, "verts": [], "faces": [], "uvs": []})

    def card(self, mat, base, along, across, uv=(0, 0, 1, 1)):
        """A quad from `base` (middle of its root edge) along `along`, `across` wide (a full-width vector)."""
        part = self._part(mat)
        start = len(part["verts"])
        half = across / 2
        part["verts"] += [base - half, base + half, base + along + half, base + along - half]
        u0, v0, u1, v1 = uv
        part["faces"].append(((start, start + 1, start + 2, start + 3), [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]))

    def tube(self, mat, points, radii, sides=7):
        """A tapering tube through `points` (bottom to top), closed at the top."""
        part = self._part(mat)
        start = len(part["verts"])
        for index, (point, radius) in enumerate(zip(points, radii)):
            ahead = points[min(index + 1, len(points) - 1)] - points[max(index - 1, 0)]
            axis = ahead.normalized()
            side = axis.orthogonal().normalized()
            other = axis.cross(side)
            for k in range(sides):
                a = 2 * math.pi * k / sides
                part["verts"].append(point + (side * math.cos(a) + other * math.sin(a)) * radius)
        rings = len(points)
        for ring in range(rings - 1):
            for k in range(sides):
                a = start + ring * sides + k
                b = start + ring * sides + (k + 1) % sides
                uv = [(k / sides, ring / rings), ((k + 1) / sides, ring / rings),
                      ((k + 1) / sides, (ring + 1) / rings), (k / sides, (ring + 1) / rings)]
                part["faces"].append(((a, b, b + sides, a + sides), uv))

    def objects(self, name):
        made = []
        for key, part in self.parts.items():
            mesh = bpy.data.meshes.new(f"{name}-{key}")
            mesh.from_pydata([tuple(v) for v in part["verts"]], [], [face for face, _ in part["faces"]])
            layer = mesh.uv_layers.new(name="UVMap")
            for polygon, (_, uvs) in zip(mesh.polygons, part["faces"]):
                for loop, uv in zip(polygon.loop_indices, uvs):
                    layer.data[loop].uv = uv
            mesh.materials.append(part["mat"])
            mesh.update()
            obj = bpy.data.objects.new(f"{name}-{key}", mesh)
            bpy.context.scene.collection.objects.link(obj)
            made.append(obj)
        return made


# ---------------------------------------------------------------------------------------------------------
# Species.


def pine(variant):
    """A Lanternfell pine: a straight trunk and whorls of drooping needle sprays, narrowing to a point."""
    shapes = [
        # height, crown base (share of height), widest branch, droop, whorl spacing, seed
        (11.0, 0.22, 2.7, 0.30, 0.36, 11),
        (8.5, 0.12, 2.5, 0.22, 0.32, 23),
        (13.5, 0.36, 2.3, 0.36, 0.4, 37),
    ]
    height, crown, widest, droop, spacing, seed = shapes[variant]
    rng = random.Random(seed)
    greens = [hex_rgb(c) for c in ("#2c4a30", "#35583a", "#3f6340", "#2a4234")]
    bark = material(f"pine-bark-{variant}", colour=hex_rgb("#2e221a"))
    needles = material(
        f"pine-needles-{variant}",
        needle_spray(seed, greens, hex_rgb("#3a3026")).image(f"pine-needles-{variant}"),
    )
    built = Builder()
    lean = Vector((rng.uniform(-0.15, 0.15), rng.uniform(-0.15, 0.15), 0))
    trunk = [Vector((0, 0, 0)) + lean * (z / height) ** 2 * height * 0.03 + Vector((0, 0, z))
             for z in np.linspace(0, height * 0.8, 7)]
    built.tube(bark, trunk, [height * 0.022 * (1 - 0.85 * (i / 6)) + 0.03 for i in range(7)])
    z = height * crown
    whorl = 0
    while z < height * 0.985:
        up = (z - height * crown) / (height * (1 - crown))
        reach = widest * (1 - up) ** 0.85 + 0.35 * (1 - up) + 0.12
        count = 8 if up < 0.6 else 6
        turn = rng.uniform(0, math.tau)
        centre = trunk[0].lerp(trunk[-1], z / height)
        for k in range(count):
            a = turn + math.tau * k / count + rng.uniform(-0.25, 0.25)
            out = Vector((math.cos(a), math.sin(a), 0))
            fall = droop * (1 - up * 0.6) + rng.uniform(-0.06, 0.06)
            along = (out + Vector((0, 0, -fall))).normalized() * reach * rng.uniform(0.72, 1.15)
            # Each branch leaves the trunk a little above or below its whorl: no even slats.
            root = centre + Vector((0, 0, spacing * rng.uniform(-0.35, 0.35)))
            flat = out.cross(Vector((0, 0, 1))).normalized()
            width = reach * 0.8
            built.card(needles, root, along, flat * width)
            # A second, steeper card through the same branch: the spray has volume seen from the side.
            built.card(needles, root, along, (flat * 0.35 + Vector((0, 0, 1))).normalized() * width * 0.75)
            # A shorter inner spray between whorls hides the trunk inside the crown.
            if k % 2 == 0:
                inner = Vector((math.cos(a + 0.4), math.sin(a + 0.4), 0))
                built.card(needles, centre + Vector((0, 0, spacing * 0.45)),
                           (inner + Vector((0, 0, -fall))).normalized() * reach * 0.55,
                           inner.cross(Vector((0, 0, 1))).normalized() * width * 0.6)
        z += spacing * rng.uniform(0.65, 1.35) * (1 - 0.35 * up)
        whorl += 1
    return f"pine_0{variant + 1}", built, True


species = {
    "pine": [lambda: pine(0), lambda: pine(1), lambda: pine(2)],
}


# ---------------------------------------------------------------------------------------------------------
# Output: GLB, measures, impostor and turntable.


def bounds(objects):
    corners = [obj.matrix_world @ Vector(c) for obj in objects for c in obj.bound_box]
    low = Vector((min(c.x for c in corners), min(c.y for c in corners), min(c.z for c in corners)))
    high = Vector((max(c.x for c in corners), max(c.y for c in corners), max(c.z for c in corners)))
    return low, high


def triangles(objects):
    return sum(len(p.vertices) - 2 for obj in objects for p in obj.data.polygons)


def export(objects, path):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_image_format="AUTO",
        export_materials="EXPORT",
    )


# The impostor card is drawn unlit, so its bake carries the light: kept as dark as the island trees' bakes.
impostor_sky = (0.45, 0.48, 0.5)
impostor_sun = 2.4


def mean_colour(path):
    """The mean sRGB colour (0..255) of the opaque pixels of a PNG."""
    image = bpy.data.images.load(path)
    pixels = np.array(image.pixels[:], dtype=np.float32).reshape(-1, 4)
    bpy.data.images.remove(image)
    opaque = pixels[pixels[:, 3] > 0.5][:, :3]
    return [round(float(v) * 255, 1) for v in opaque.mean(axis=0)] if len(opaque) else None


def stage(transparent, ground, sun_energy=3.2):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 48
    scene.cycles.use_denoising = False
    scene.render.film_transparent = transparent
    scene.view_settings.view_transform = "Standard"
    world = bpy.data.worlds.new("sky")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (*ground, 1)
    world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.9
    scene.world = world
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = sun_energy
    sun.rotation_euler = (math.radians(40), 0, math.radians(30))
    scene.collection.objects.link(sun)


def camera(ortho, size, centre, distance=60):
    cam = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
    bpy.context.scene.collection.objects.link(cam)
    cam.location = (0, -distance, centre)
    cam.rotation_euler = (math.pi / 2, 0, 0)
    if ortho:
        cam.data.type = "ORTHO"
        cam.data.ortho_scale = size
    else:
        cam.data.lens = 50 * distance / (size * 1.45)
    cam.data.clip_end = distance * 3
    bpy.context.scene.camera = cam
    return cam


def render(path, resolution):
    scene = bpy.context.scene
    scene.render.resolution_x = resolution
    scene.render.resolution_y = resolution
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


def build(make):
    reset()
    name, built, tree = make()
    objects = built.objects(name)
    low, high = bounds(objects)
    print(f"CHECK {name} triangles={triangles(objects)} height={high.z - low.z:.2f} "
          f"width={max(high.x - low.x, high.y - low.y):.2f}")
    export(objects, os.path.join(out_dir, f"{name}.glb"))
    size = round(max(high.z - low.z, high.x - low.x, high.y - low.y) * 1.04, 3)
    centre = round((low.z + high.z) / 2, 3)
    if tree:
        print(f"CHECK {name} impostor size={size} centre={centre}")
        stage(True, impostor_sky, impostor_sun)
        camera(True, size, centre)
        impostor = os.path.join(out_dir, f"{name}-impostor.png")
        render(impostor, 256)
        print(f"CHECK {name} impostor mean {mean_colour(impostor)}")
    # Turntable: four views a quarter turn apart, side by side, on a light ground.
    pivot = bpy.data.objects.new("pivot", None)
    bpy.context.scene.collection.objects.link(pivot)
    for obj in objects:
        obj.parent = pivot
    if not tree:
        stage(False, (0.86, 0.87, 0.84))
    else:
        bpy.context.scene.render.film_transparent = False
        bpy.context.scene.world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.86, 0.87, 0.84, 1)
    if bpy.context.scene.camera is None:
        camera(False, size, centre)
    else:
        bpy.context.scene.camera.data.type = "PERSP"
        bpy.context.scene.camera.data.lens = 50 * 60 / (size * 1.45)
    views = []
    for quarter in range(4):
        pivot.rotation_euler = (0, 0, quarter * math.pi / 2)
        path = os.path.join(out_dir, f"{name}-view{quarter}.png")
        render(path, 384)
        image = bpy.data.images.load(path)
        views.append(np.array(image.pixels[:], dtype=np.float32).reshape(384, 384, 4))
        bpy.data.images.remove(image)
        os.remove(path)
    sheet = np.concatenate(views, axis=1)
    out = bpy.data.images.new(f"{name}-turntable", sheet.shape[1], sheet.shape[0], alpha=True)
    out.pixels.foreach_set(sheet.ravel())
    out.filepath_raw = os.path.join(out_dir, f"{name}-turntable.png")
    out.file_format = "PNG"
    out.save()


if os.environ.get("KH_MEASURE"):
    for path in os.environ["KH_MEASURE"].split(","):
        print(f"CHECK reference {os.path.basename(path)} mean {mean_colour(path)}")

for kind, makers in species.items():
    if wanted and kind not in wanted:
        continue
    for make in makers:
        build(make)
print("CHECK done")
