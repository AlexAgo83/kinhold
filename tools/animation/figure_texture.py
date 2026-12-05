"""Texture sampling and feathered neck repair for the figure build."""

import numpy as np


def material_image(material):
    return next(node.image for node in material.node_tree.nodes if node.type == "TEX_IMAGE")


def pixels(image):
    width, height = image.size
    colors = np.empty(width * height * 4, dtype=np.float32)
    image.pixels.foreach_get(colors)
    return colors.reshape(height, width, 4)


def sample(colors, uv):
    height, width, _ = colors.shape
    x, y = round(uv[0] * (width - 1)), round(uv[1] * (height - 1))
    return colors[y % height, x % width, :3]


def patch_back_neck(mesh, head):
    image = material_image(mesh.data.materials[0])
    colors = pixels(image)
    height, width, _ = colors.shape
    data = mesh.data
    data.calc_loop_triangles()
    uv = data.uv_layers.active.data
    rim = []
    patch = []
    for triangle in data.loop_triangles:
        points = np.array([mesh.matrix_world @ data.vertices[i].co for i in triangle.vertices])
        center = points.mean(axis=0)
        coords = np.array([uv[i].uv for i in triangle.loops])
        if head - 0.047 < center[2] < head - 0.008:
            if -0.035 < center[1] < 0.003 and abs(center[0]) > 0.023:
                rim.append(sample(colors, coords.mean(axis=0)))
        if center[1] > 0.003 and head - 0.070 < center[2] < head + 0.045:
            patch.append((points, coords))
    if not rim:
        raise ValueError(f"No neck color samples on {mesh.name}")
    tone = np.median(rim, axis=0)
    coverage = np.zeros((height, width), dtype=np.float32)

    def smooth(a):
        t = a.clip(0, 1)
        return t * t * (3 - 2 * t)

    for points, coords in patch:
        coords *= (width - 1, height - 1)
        x0, y0 = np.maximum(0, np.floor(coords.min(axis=0)).astype(int))
        x1, y1 = np.minimum((width, height), np.ceil(coords.max(axis=0)).astype(int) + 1)
        if x1 <= x0 or y1 <= y0:
            continue
        a, b, c = coords
        edges = np.stack((b - a, c - a)).T
        if abs(np.linalg.det(edges)) < 1e-8:
            continue
        y, x = np.mgrid[y0:y1, x0:x1]
        local = np.stack((x - a[0], y - a[1]), axis=-1) @ np.linalg.inv(edges).T
        u, v = local[..., 0], local[..., 1]
        visible = (u >= -0.015) & (v >= -0.015) & (u + v <= 1.015)
        p = points[0] + u[..., None] * (points[1] - points[0]) + v[..., None] * (points[2] - points[0])
        alpha = (smooth((p[..., 1] - 0.006) / 0.020) *
                 smooth((head + 0.041 - p[..., 2]) / 0.031) *
                 smooth((p[..., 2] - head + 0.070) / 0.018))
        old = coverage[y0:y1, x0:x1]
        np.maximum(old, alpha * visible, out=old)
    alpha = coverage[..., None]
    colors[..., :3] *= 1 - alpha
    colors[..., :3] += alpha * tone
    image.pixels.foreach_set(colors.ravel())
    image.update()
    image.pack()
