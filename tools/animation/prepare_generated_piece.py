"""Prepare an image-to-3D garment for the figure build: stand it upright, decimate it, bake its texture.

Run through Blender 4.2 or later, which renders the bake with Cycles:
blender -b --python-exit-code 1 -P tools/animation/prepare_generated_piece.py -- KIND SOURCE.glb OUT.glb ICON.webp [TURN]

KIND is `trousers` or `torso`: a piece worn on both sides of the body, drawn as one mesh. SOURCE is the
image-to-3D result. The output is one mesh, centred across and front to back, its lowest point at height 0
and one metre tall, facing -Y (the game's front): build_quaternius.py fits it to each figure from the figure's
own garment of that kind (figure_pieces.py). The width is put along X by itself; TURN is 0 or 180 degrees about Z, to
bring the front to -Y when the piece comes out back to front (the generator does not mark front from back:
look at the first render and pass 180). Its texture is baked again on fresh UVs with a wide
margin, so the dark gaps between the generator's texture charts do not bleed along the seams.
"""

import sys

import bmesh
import bpy
from math import radians

from mathutils import Matrix, Vector

# Triangle budget and texture size by kind: the figure stays under the crowd character budget
# (70,000 triangles) with a variant of every kind worn.
BUDGET = {"trousers": 6000, "torso": 8000}
TEXTURE = {"trousers": 1024, "torso": 1024}

kind, source, output, icon = sys.argv[sys.argv.index("--") + 1:][:4]
turn = float((sys.argv[sys.argv.index("--") + 1:] + ["", "", "", "", "0"])[4] or 0)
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
bm.to_mesh(high.data)
bm.free()


def box(points):
    return (Vector([min(p[i] for p in points) for i in range(3)]),
            Vector([max(p[i] for p in points) for i in range(3)]))


lo, hi = box([v.co for v in high.data.vertices])
# A garment is wider than it is deep: the generator may stand it facing along X, so the width goes along X first.
if hi.y - lo.y > hi.x - lo.x:
    high.data.transform(Matrix.Rotation(radians(-90), 4, "Z"))
high.data.transform(Matrix.Rotation(radians(turn), 4, "Z"))
lo, hi = box([v.co for v in high.data.vertices])
height = hi.z - lo.z
high.data.transform(Matrix.Scale(1 / height, 4) @ Matrix.Translation(-Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))))
lo, hi = box([v.co for v in high.data.vertices])
print("PIECE", kind, "size", [round(v, 3) for v in (hi - lo)])


low = high.copy()
low.data = high.data.copy()
low.name = low.data.name = name
bpy.context.scene.collection.objects.link(low)
decimate = low.modifiers.new("decimate", "DECIMATE")
decimate.ratio = min(1, BUDGET[kind] / len(low.data.polygons))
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

image = bpy.data.images.new(name, TEXTURE[kind], TEXTURE[kind])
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

# The inventory icon: a backpack tile, three-quarter view from the front and above, on a transparent ground.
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
view = Vector((-0.45, -1, 0.35)).normalized()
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
