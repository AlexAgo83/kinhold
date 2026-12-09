"""Prepare an image-to-3D helmet for the figures: drop the hanging strap, decimate, bake its texture.

Run through Blender 4.2 or later, which renders the bake with Cycles:
blender -b --python-exit-code 1 -P tools/animation/prepare_generated_helmet.py -- SOURCE.glb OUT.glb ICON.webp

The output is one mesh, brim plane at height 0, centred on the brim, 1 m across it: the game fits it to
each head from the figure's own helmet. Its texture is baked again on fresh UVs with a wide margin, so
the dark gaps between the generator's texture charts no longer bleed into a sawtooth along the brim.
"""

import sys

import bmesh
import bpy
from math import radians

from mathutils import Matrix, Vector

TRIANGLES = 3000
TEXTURE = 512
BINS = 60

source, output, icon = sys.argv[sys.argv.index("--") + 1:][:3]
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
# The brim is the widest band of the dome; the strap and its rings hang below it.
zs = [v.co.z for v in bm.verts]
low_z, high_z = min(zs), max(zs)
centre = Vector(((min(v.co.x for v in bm.verts) + max(v.co.x for v in bm.verts)) / 2,
                 (min(v.co.y for v in bm.verts) + max(v.co.y for v in bm.verts)) / 2, 0))
radius = [0.0] * BINS
for v in bm.verts:
    k = min(BINS - 1, int((v.co.z - low_z) / (high_z - low_z) * BINS))
    radius[k] = max(radius[k], (v.co.xy - centre.xy).length)
widest = max(range(BINS), key=lambda k: radius[k])
# Cut on a plane through the top of the widest band: the generator's ragged rim teeth hang below it,
# so the brim ends on a clean ring and the strap goes with them.
brim_z = low_z + (widest + 1) / BINS * (high_z - low_z)
geometry = bm.verts[:] + bm.edges[:] + bm.faces[:]
bmesh.ops.bisect_plane(bm, geom=geometry, dist=1e-6, plane_co=(0, 0, brim_z), plane_no=(0, 0, 1), clear_inner=True)
bm.to_mesh(high.data)
bm.free()
diameter = 2 * radius[widest]
high.data.transform(Matrix.Scale(1 / diameter, 4) @ Matrix.Translation(-Vector((centre.x, centre.y, brim_z))))
print("BRIM diameter", round(diameter, 4), "strap cut below", round(brim_z - low_z, 4))

low = high.copy()
low.data = high.data.copy()
low.name = "helmet-hammered"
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

image = bpy.data.images.new("helmet-hammered", TEXTURE, TEXTURE)
material = bpy.data.materials.new("helmet-hammered")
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

# The inventory icon, framed as tools/animation/render_item_icons.py frames the figure's helmet: a 2 by 2
# backpack tile, three-quarter view from the front and above, on a transparent ground.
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
view = Vector((0.45, -1, 0.35)).normalized()
camera.rotation_euler = (-view).to_track_quat("-Z", "Y").to_euler()
camera.location = view * 4
bpy.context.view_layer.update()
seen = [camera.matrix_world.inverted() @ p for p in points]
lo = Vector(min(p[i] for p in seen) for i in range(2))
hi = Vector(max(p[i] for p in seen) for i in range(2))
camera.location = camera.matrix_world @ Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, 0))
camera.data.ortho_scale = 1.08 * max(hi - lo)
scene.render.filepath = icon
bpy.ops.render.render(write_still=True)
