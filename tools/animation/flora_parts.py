"""Shared parts of tools/animation/flora_species.py: painted cut-out textures, materials and a mesh builder.

Kept apart so the species script stays short; Blender loads it from the species script's folder.
"""

import math

import bpy
import numpy as np
from mathutils import Vector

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
