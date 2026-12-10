"""Prepare an image-to-3D boot for the figure build: stand it on its sole, decimate it, bake its texture.

Run through Blender 4.2 or later, which renders the bake with Cycles:
blender -b --python-exit-code 1 -P tools/animation/prepare_generated_boot.py -- SOURCE.glb OUT.glb ICON.webp

SOURCE is one right boot. Loose fragments are dropped. The output is one mesh, toe along -Y, sole at height 0, heel at y 0, toe at
y -1 (1 m long), centred across: build_quaternius.py fits it to each foot from the figure's own boots
(figure_boots.py). Its texture is baked again on fresh UVs with a wide margin, so the dark gaps between
the generator's texture charts do not bleed along the seams.
"""

import sys

import bmesh
import bpy
from math import radians

from mathutils import Matrix, Vector

# Under the riding boot prepared at 3,000 (2,994 kept): a variant adds no triangles beyond it.
TRIANGLES = 2900
TEXTURE = 512
# A piece under this share of the largest one's vertices is a loose fragment, not part of the boot.
ISLAND = 0.02

source, output, icon = sys.argv[sys.argv.index("--") + 1:][:3]
name = output.rsplit("/", 1)[-1].removesuffix(".glb")
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=source)
high = next(o for o in bpy.data.objects if o.type == "MESH")
bpy.context.view_layer.objects.active = high
high.select_set(True)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

# The generator writes every triangle on its own vertices: weld them so decimation sees one surface.
bm = bmesh.new()
bm.from_mesh(high.data)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
# Keep the boot's own pieces: the generator leaves loose fragments beside it, which float by the ankle once worn.
bm.verts.ensure_lookup_table()
parts, seen = [], set()
for start in bm.verts:
    if start.index in seen:
        continue
    seen.add(start.index)
    part, stack = [], [start]
    while stack:
        v = stack.pop()
        part.append(v)
        for e in v.link_edges:
            w = e.other_vert(v)
            if w.index not in seen:
                seen.add(w.index)
                stack.append(w)
    parts.append(part)
largest = max(len(p) for p in parts)
stray = [v for p in parts if len(p) < ISLAND * largest for v in p]
bmesh.ops.delete(bm, geom=stray, context="VERTS")
print("BOOT islands", len(parts), "kept", sum(len(p) >= ISLAND * largest for p in parts))
bm.to_mesh(high.data)
bm.free()


def box(points):
    return (Vector([min(p[i] for p in points) for i in range(3)]),
            Vector([max(p[i] for p in points) for i in range(3)]))


points = [v.co.copy() for v in high.data.vertices]
lo, hi = box(points)
size = hi - lo
# The boot stands upright: its length runs along the longer horizontal side, and the toe end is the
# lower one, the shaft rising over the heel.
axis = 0 if size.x > size.y else 1
quarter = size[axis] / 4
low_end = [p.z for p in points if p[axis] < lo[axis] + quarter]
high_end = [p.z for p in points if p[axis] > hi[axis] - quarter]
toe_at_max = sum(high_end) / len(high_end) < sum(low_end) / len(low_end)
turn = {(0, True): -90, (0, False): 90, (1, True): 180, (1, False): 0}[(axis, toe_at_max)]
high.data.transform(Matrix.Rotation(radians(turn), 4, "Z"))
lo, hi = box([v.co for v in high.data.vertices])
length = hi.y - lo.y
high.data.transform(Matrix.Scale(1 / length, 4) @ Matrix.Translation(-Vector(((lo.x + hi.x) / 2, hi.y, lo.z))))
print("BOOT length axis", "xy"[axis], "toe at max", toe_at_max, "size", [round(v / length, 3) for v in (hi - lo)])

low = high.copy()
low.data = high.data.copy()
low.name = low.data.name = name
bpy.context.scene.collection.objects.link(low)
decimate = low.modifiers.new("decimate", "DECIMATE")
decimate.ratio = min(1, TRIANGLES / len(low.data.polygons))
bpy.context.view_layer.objects.active = low
bpy.ops.object.select_all(action="DESELECT")
low.select_set(True)
bpy.ops.object.modifier_apply(modifier=decimate.name)
bpy.ops.object.shade_smooth()
while low.data.uv_layers:
    low.data.uv_layers.remove(low.data.uv_layers[0])
low.data.uv_layers.new(name="UVMap")
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.smart_project(island_margin=0.03)
bpy.ops.object.mode_set(mode="OBJECT")

image = bpy.data.images.new(name, TEXTURE, TEXTURE)
material = bpy.data.materials.new(name)
material.use_nodes = True
nodes = material.node_tree.nodes
shader = nodes["Principled BSDF"]
shader.inputs["Roughness"].default_value = 0.85
texture = nodes.new("ShaderNodeTexImage")
texture.image = image
material.node_tree.links.new(texture.outputs["Color"], shader.inputs["Base Color"])
nodes.active = texture
low.data.materials.clear()
low.data.materials.append(material)

scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples = 16
bake = scene.render.bake
bake.use_selected_to_active = True
bake.cage_extrusion = 0.02
bake.margin = 24
high.select_set(True)
low.select_set(True)
bpy.context.view_layer.objects.active = low
bpy.ops.object.bake(type="DIFFUSE", pass_filter={"COLOR"})
image.pack()
bpy.data.objects.remove(high, do_unlink=True)
print("TRIANGLES", sum(len(p.vertices) - 2 for p in low.data.polygons))

bpy.ops.export_scene.gltf(filepath=output, export_format="GLB", export_image_format="WEBP", use_selection=False)

# The inventory icon, framed as tools/animation/render_item_icons.py frames the figure's boots: a
# backpack tile, three-quarter view from the side and above, on a transparent ground.
scene.render.engine = "BLENDER_EEVEE_NEXT"
scene.render.resolution_x = scene.render.resolution_y = 320
scene.render.film_transparent = True
scene.render.image_settings.file_format = "WEBP"
scene.render.image_settings.color_mode = "RGBA"
scene.view_settings.view_transform = "Standard"
world = bpy.data.worlds.new("icon")
world.color = (0.55, 0.52, 0.48)
scene.world = world
sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
sun.data.energy = 3.5
sun.rotation_euler = (radians(50), radians(10), radians(35))
scene.collection.objects.link(sun)
camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
camera.data.type = "ORTHO"
scene.collection.objects.link(camera)
scene.camera = camera
points = [low.matrix_world @ v.co for v in low.data.vertices]
view = Vector((-1, -0.55, 0.4)).normalized()
camera.rotation_euler = (-view).to_track_quat("-Z", "Y").to_euler()
camera.location = view * 4
bpy.context.view_layer.update()
seen = [camera.matrix_world.inverted() @ p for p in points]
lo2 = Vector(min(p[i] for p in seen) for i in range(2))
hi2 = Vector(max(p[i] for p in seen) for i in range(2))
camera.location = camera.matrix_world @ Vector(((lo2.x + hi2.x) / 2, (lo2.y + hi2.y) / 2, 0))
camera.data.ortho_scale = 1.08 * max(hi2 - lo2)
scene.render.filepath = icon
bpy.ops.render.render(write_still=True)
