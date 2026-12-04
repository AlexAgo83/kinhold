"""Generate Thistlewake's eroded world map and overlapping detail tiles offline."""
import argparse
import json
import math
from pathlib import Path
import time

import numpy as np
from numba import njit
from PIL import Image

N = 1024
SIZE = 2048.0
CELL = SIZE / N


def noise(octaves, base, persistence=0.5):
    """Fractal value noise: random lattices, bilinearly upsampled, summed by octave."""
    total = np.zeros((N, N))
    amp, freq, norm = 1.0, base, 0.0
    for _ in range(octaves):
        g = rng.random((freq + 1, freq + 1))
        y = np.linspace(0, freq, N, endpoint=False)
        i = y.astype(int)
        f = y - i
        f = f * f * (3 - 2 * f)
        a = g[i][:, i] * (1 - f)[None, :] + g[i][:, i + 1] * f[None, :]
        b = g[i + 1][:, i] * (1 - f)[None, :] + g[i + 1][:, i + 1] * f[None, :]
        total += amp * (a * (1 - f)[:, None] + b * f[:, None])
        norm += amp
        amp *= persistence
        freq *= 2
    return total / norm


@njit(cache=True)
def erode(h, hardness, drops, seed, cell):
    """Droplet erosion: each drop runs downhill, picks up sediment where it speeds up and lays it
    down where it slows or fills a hollow. Returns how much each cell lost or gained, and flow."""
    np.random.seed(seed)
    n = h.shape[0]
    change = np.zeros_like(h)
    flow = np.zeros_like(h)
    inertia, capacity_k, deposit_k, erode_k, evaporate, gravity = 0.05, 4.0, 0.3, 0.3, 0.012, 4.0
    for _ in range(drops):
        x = np.random.random() * (n - 2)
        y = np.random.random() * (n - 2)
        dx = 0.0
        dy = 0.0
        speed = 1.0
        water = 1.0
        sediment = 0.0
        for _step in range(90):
            ix = int(x)
            iy = int(y)
            fx = x - ix
            fy = y - iy
            h00 = h[iy, ix]
            h10 = h[iy, ix + 1]
            h01 = h[iy + 1, ix]
            h11 = h[iy + 1, ix + 1]
            gx = (h10 - h00) * (1 - fy) + (h11 - h01) * fy
            gy = (h01 - h00) * (1 - fx) + (h11 - h10) * fx
            here = h00 * (1 - fx) * (1 - fy) + h10 * fx * (1 - fy) + h01 * (1 - fx) * fy + h11 * fx * fy
            dx = dx * inertia - gx * (1 - inertia)
            dy = dy * inertia - gy * (1 - inertia)
            length = math.sqrt(dx * dx + dy * dy)
            if length < 1e-9:
                break
            dx /= length
            dy /= length
            x += dx
            y += dy
            if x < 0 or y < 0 or x >= n - 2 or y >= n - 2:
                break
            flow[iy, ix] += water
            jx = int(x)
            jy = int(y)
            gfx = x - jx
            gfy = y - jy
            there = (h[jy, jx] * (1 - gfx) * (1 - gfy) + h[jy, jx + 1] * gfx * (1 - gfy)
                     + h[jy + 1, jx] * (1 - gfx) * gfy + h[jy + 1, jx + 1] * gfx * gfy)
            drop = there - here
            capacity = max(-drop / cell, 0.01) * speed * water * capacity_k
            if sediment > capacity or drop > 0:
                amount = min(drop, sediment) if drop > 0 else (sediment - capacity) * deposit_k
                sediment -= amount
                h[iy, ix] += amount * (1 - fx) * (1 - fy)
                h[iy, ix + 1] += amount * fx * (1 - fy)
                h[iy + 1, ix] += amount * (1 - fx) * fy
                h[iy + 1, ix + 1] += amount * fx * fy
                change[iy, ix] += amount
            else:
                # Never dig deeper than the drop just fell, nor more than 0.4 m in one step.
                amount = min((capacity - sediment) * erode_k * (1 - hardness[iy, ix] * 0.8), -drop * 0.5, 0.4)
                # Spread the pick-up over a small brush so drops carve gullies, not one-cell scratches;
                # cells beyond the map edge are skipped, never folded back onto the edge.
                total = 0.0
                for oy in range(-2, 3):
                    for ox in range(-2, 3):
                        cy = iy + oy
                        cx = ix + ox
                        if 0 <= cy < n and 0 <= cx < n:
                            total += max(0.0, 2.6 - math.sqrt(ox * ox + oy * oy))
                for oy in range(-2, 3):
                    for ox in range(-2, 3):
                        cy = iy + oy
                        cx = ix + ox
                        if 0 <= cy < n and 0 <= cx < n:
                            h[cy, cx] -= amount * max(0.0, 2.6 - math.sqrt(ox * ox + oy * oy)) / total
                change[iy, ix] -= amount
                sediment += amount
            speed = math.sqrt(max(speed * speed + drop * gravity * -1, 0.0))
            water *= 1 - evaporate
    return change, flow


@njit(cache=True)
def slump(h, talus, rounds):
    """Thermal erosion: material slides from any cell steeper than the talus angle to its lowest neighbour."""
    n = h.shape[0]
    for _ in range(rounds):
        for y in range(1, n - 1):
            for x in range(1, n - 1):
                lowest = h[y, x]
                ly = y
                lx = x
                for oy in (-1, 0, 1):
                    for ox in (-1, 0, 1):
                        v = h[y + oy, x + ox]
                        if v < lowest:
                            lowest = v
                            ly = y + oy
                            lx = x + ox
                diff = h[y, x] - lowest
                if diff > talus:
                    move = (diff - talus) * 0.5
                    h[y, x] -= move
                    h[ly, lx] += move



def original_river():
    """Locate the original Thistlewake channel before extending it across the world."""
    ys, xs = np.mgrid[0:N, 0:N] / N
    # A valley winding from north to south, about 350 m wide at the floor.
    centre = 0.5 + 0.12 * np.sin(ys * math.pi * 1.6 + 0.6) + 0.05 * np.sin(ys * math.pi * 4.3)
    across = np.abs(xs - centre)
    valley = np.clip(across / 0.36, 0, 1) ** 1.6
    hills = noise(7, 3)
    ridges = 1 - np.abs(noise(5, 4) * 2 - 1)          # sharp crests where rock is harder
    height = 18 + 95 * valley * (0.55 + 0.7 * hills) + 40 * valley * ridges ** 3
    height += 6 * noise(6, 12) - 3                     # small relief everywhere
    height += 22 * (1 - ys)                             # the valley falls from north to south


    path = np.empty(N)
    x = int(centre[0, 0] * N)
    for row in range(N):
        lo, hi = max(2, x - 6), min(N - 3, x + 7)
        x = lo + int(np.argmin(height[row, lo:hi]))
        path[row] = x * CELL
    return np.convolve(np.pad(path, 4, mode="edge"), np.ones(9) / 9, mode="valid")


TILE = 512
APRON = 64
WORLD_CELL = 32
# The horizon mesh takes every fourth sample. Keep the detail perimeter on that lattice.
HORIZON_STRIDE = 4
TILE_MIN, TILE_MAX = -2, 4
WORLD_ORIGIN = int((SIZE - N * WORLD_CELL) / 2)


def ramp(value):
    t = np.clip(value, 0, 1)
    return t * t * (3 - 2 * t)


def surface(field, x, z, cell, origin):
    """Sample the same triangle split used by both ground meshes."""
    gx = np.clip((x - origin) / cell, 0, field.shape[1] - 1)
    gz = np.clip((z - origin) / cell, 0, field.shape[0] - 1)
    ix = np.minimum(gx.astype(int), field.shape[1] - 2)
    iz = np.minimum(gz.astype(int), field.shape[0] - 2)
    fx, fz = gx - ix, gz - iz
    a, b = field[iz, ix], field[iz, ix + 1]
    c, d = field[iz + 1, ix], field[iz + 1, ix + 1]
    return np.where(fx + fz <= 1, a + fx * (b - a) + fz * (c - a),
                    d + (1 - fx) * (c - d) + (1 - fz) * (b - d))


def river_cut(height, x, path, bed, width, bank):
    distance = np.abs(x - path[:, None])
    banks = ramp((distance - width) / bank)
    return np.minimum(height, bed[:, None] + banks * (height - bed[:, None]))


def world_field():
    old_river = original_river()
    axis = WORLD_ORIGIN + np.arange(N + 1) * WORLD_CELL
    x, z = axis[None, :], axis[:, None]
    # Extend the same channel in both directions. The original course controls the central
    # valley and blends into wide meanders upstream and downstream.
    north = old_river[0] + 950 * np.sin(axis / 1700)
    south = old_river[-1] + 1100 * np.sin((axis - SIZE + CELL) / 2300)
    path = np.where(axis < 0, north, np.where(axis >= SIZE, south,
                    np.interp(axis, np.arange(N) * CELL, old_river)))
    across = np.abs(x - path[:, None])
    central = 1 - ramp((np.abs(z - SIZE / 2) - SIZE / 2) / 1800)
    valley = ramp(across / (1280 - 550 * central))
    hills = np.pad(noise(7, 9), (0, 1), mode="edge")
    ridges = 1 - np.abs(np.pad(noise(5, 6), (0, 1), mode="edge") * 2 - 1)
    bed = 38 - 0.011 * axis
    height = bed[:, None] + 3 + valley * (55 + 90 * hills + 55 * ridges ** 3)
    height += 9 * (hills - 0.5)
    change, flow = erode(height, 0.35 + 0.65 * ridges ** 2, 900_000, seed, WORLD_CELL)
    slump(height, 1.4 * WORLD_CELL, 12)
    height = river_cut(height, x, path, bed + 2, 24, 110)
    return axis, height, path, bed, change, flow


def apron_blend(height):
    total_h = np.zeros_like(height)
    total_change = np.zeros_like(height)
    total_flow = np.zeros_like(height)
    weights = np.zeros_like(height)
    indices = np.arange(-APRON, TILE + APRON + 1)
    taper = ramp((indices + APRON) / (2 * APRON)) * ramp((TILE + APRON - indices) / (2 * APRON))
    weight = taper[:, None] * taper[None, :]
    size = len(indices)
    hardness = np.full((size, size), 0.58)
    for ty in range(TILE_MAX - TILE_MIN):
        for tx in range(TILE_MAX - TILE_MIN):
            section = np.s_[ty * TILE:ty * TILE + size, tx * TILE:tx * TILE + size]
            part = height[section].copy()
            change, flow = erode(part, hardness, 140_000, seed * 100 + ty * 6 + tx, CELL)
            slump(part, 1.4 * CELL, 12)
            total_h[section] += part * weight
            total_change[section] += change * weight
            total_flow[section] += flow * weight
            weights[section] += weight
    inner = np.s_[APRON:-APRON, APRON:-APRON]
    return tuple(total[inner] / weights[inner] for total in (total_h, total_change, total_flow))


def ground_mix(height, change, flow, cell, wet):
    gy, gx = np.gradient(height, cell)
    slope = np.degrees(np.arctan(np.hypot(gx, gy)))
    flow_log = np.log1p(flow)
    flow_log /= max(flow_log.max(), 1e-9)
    moisture = np.clip(0.6 * flow_log + 0.5 * wet, 0, 1)
    deposit = np.clip(change, 0, None)
    deposit /= max(deposit.max(), 1e-9)
    earth = np.clip(deposit * 1.8 + np.maximum(0.35 - moisture, 0) * 0.8, 0, 0.85)
    rock = np.clip((slope - 26) / 12 + (flow_log > 0.8) * (flow_log - 0.8) * 10, 0, 1)
    return earth, rock


def write_world():
    axis, coarse, path, bed, change, flow = world_field()
    horizon = coarse[::HORIZON_STRIDE, ::HORIZON_STRIDE]
    horizon_cell = WORLD_CELL * HORIZON_STRIDE
    extent = (TILE_MAX - TILE_MIN) * TILE
    start = TILE_MIN * TILE * CELL
    end = TILE_MAX * TILE * CELL
    points = start + np.arange(-APRON, extent + APRON + 1) * CELL
    x, z = points[None, :], points[:, None]
    channel = np.interp(points, axis, path)
    levels = np.interp(points, axis, bed)
    base = surface(coarse, x, z, WORLD_CELL, WORLD_ORIGIN)
    # Fine relief is defined in one coordinate system before independently eroding each apron.
    base += 2.4 * np.sin(x / 32 + np.sin(z / 71)) * np.sin(z / 43 + np.sin(x / 89))
    height, detail_change, detail_flow = apron_blend(river_cut(base, x, channel, levels, 4, 14))
    inner = points[APRON:-APRON]
    x, z = inner[None, :], inner[:, None]
    channel, levels = channel[APRON:-APRON], levels[APRON:-APRON]
    height = river_cut(height, x, channel, levels, 4, 14)
    distance = np.abs(x - channel[:, None])
    edge = np.minimum(np.minimum(x - start, end - x), np.minimum(z - start, end - z))
    blend = ramp(edge / horizon_cell)
    far = surface(horizon, x, z, horizon_cell, WORLD_ORIGIN)
    # Draw the fine terrain above the horizon surface. Lower the horizon under the playable
    # area so the narrow, cut channel can remain below the broad coarse valley floor.
    horizon_axis = axis[::HORIZON_STRIDE]
    hx, hz = horizon_axis[None, :], horizon_axis[:, None]
    horizon_edge = np.minimum(np.minimum(hx - start, end - hx), np.minimum(hz - start, end - hz))
    underlay = horizon - 15 * np.clip(horizon_edge / horizon_cell, 0, 1)
    floor = surface(underlay, x, z, horizon_cell, WORLD_ORIGIN)
    height = np.maximum(far + blend * (height - far), floor + 0.2 * blend)

    low, high = float(min(coarse.min(), height.min())), float(max(coarse.max(), height.max()))

    def write_height(name, field):
        ((field - low) * (65535 / (high - low))).round().astype("<u2").tofile(out / name)

    write_height("world.bin", coarse)
    coarse_distance = np.abs(axis[None, :] - path[:, None])
    earth, rock = ground_mix(coarse, change, flow, WORLD_CELL, np.exp(-coarse_distance / 300))
    rock = np.maximum(rock, 0.75 * np.exp(-(coarse_distance / 36) ** 2))
    world_earth, world_rock = ((layer * 31).round() * 8 for layer in (earth, rock))
    colour = np.stack([np.full_like(earth, 184), world_earth, world_rock], axis=-1).astype(np.uint8)
    Image.fromarray(colour).save(out / "world.png", optimize=True)

    earth, rock = ground_mix(height, detail_change, detail_flow, CELL, np.exp(-distance / 135))
    rock = np.maximum(rock, 1 - ramp((distance - 4.5) / 5))
    # Blend back to the world colours around the region perimeter. The coarse colour map is
    # bilinearly filtered, so use the same sample positions as the renderer.
    def colour_at(layer):
        u = (x - WORLD_ORIGIN) / (N * WORLD_CELL) * (N + 1) - 0.5
        v = (z - WORLD_ORIGIN) / (N * WORLD_CELL) * (N + 1) - 0.5
        i, j = u.astype(int), v.astype(int)
        fx, fz = u - i, v - j
        top = layer[j, i] * (1 - fx) + layer[j, i + 1] * fx
        bottom = layer[j + 1, i] * (1 - fx) + layer[j + 1, i + 1] * fx
        return top * (1 - fz) + bottom * fz

    fine_earth = blend * ((earth * 31).round() * 8) + (1 - blend) * colour_at(world_earth)
    fine_rock = blend * ((rock * 31).round() * 8) + (1 - blend) * colour_at(world_rock)
    mix = np.stack([np.full_like(earth, 184), fine_earth.round(), fine_rock.round()], axis=-1).astype(np.uint8)
    tiles = []
    for ty in range(TILE_MIN, TILE_MAX):
        for tx in range(TILE_MIN, TILE_MAX):
            i, j = (tx - TILE_MIN) * TILE, (ty - TILE_MIN) * TILE
            section = np.s_[j:j + TILE + 1, i:i + TILE + 1]
            name = f"tile-{tx}-{ty}"
            write_height(f"{name}.bin", height[section])
            Image.fromarray(mix[section]).save(out / f"{name}-mix.png", optimize=True)
            tiles.append([tx, ty])

    def water_height(z, level):
        distance = min(z - start, end - z)
        return level + 1.2 - (1 - float(ramp(distance / horizon_cell))) * 12

    river = [[round(float(channel[i]), 2), round(float(z), 2),
              round(water_height(z, levels[i]), 2)] for i, z in enumerate(inner) if i % 4 == 0]
    region = {
        "tiles": tiles, "cells": TILE, "cell": CELL, "min": low, "max": high,
        "start": {"x": SIZE / 2 + 6, "y": SIZE / 2 + 6},
        "world": {"height": "world.bin", "colour": "world.png", "origin": WORLD_ORIGIN,
                  "cells": N, "cell": WORLD_CELL, "stride": HORIZON_STRIDE, "inset": 15},
        "river": river,
    }
    (out / "region.json").write_text(json.dumps(region, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Generate the Thistlewake world and its detail tiles.")
    parser.add_argument("--world", action="store_true", help="write the world and detail assets")
    parser.add_argument("out", type=Path)
    parser.add_argument("seed", type=int, nargs="?", default=7)
    args = parser.parse_args()
    out, seed = args.out, args.seed
    rng = np.random.default_rng(seed)
    out.mkdir(parents=True, exist_ok=True)
    t0 = time.time()
    if args.world:
        write_world()
        print(f"Generated world and tiles in {time.time() - t0:.1f} s")
    else:
        from erosion_preview import write_preview
        write_preview(out, seed, noise, erode, slump, N, SIZE, CELL)
