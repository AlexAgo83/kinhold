"""Generate the original 2 × 2 km erosion preview and its diagnostic maps."""
import json
import math
import time

import numpy as np
from PIL import Image


def write_preview(out, seed, noise, erode, slump, N, SIZE, CELL):
    t0 = time.time()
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
    hardness = 0.35 + 0.65 * ridges ** 2               # harder rock erodes less
    height = height.astype(np.float64)
    before = height.copy()


    # The river: follow the lowest ground down the valley from north to south and cut a continuous
    # bed that only ever descends, 6 to 10 m wide, with sloping banks; then let a little rain settle it.
    river = np.zeros(N, dtype=int)
    bed = np.zeros(N)
    x = int(centre[0, 0] * N)
    for row in range(N):
        lo = max(2, x - 6)
        hi = min(N - 3, x + 7)
        x = lo + int(np.argmin(height[row, lo:hi]))
        river[row] = x
        bed[row] = height[row, x] - 2.5
    for row in range(1, N):
        bed[row] = min(bed[row], bed[row - 1] - 0.004)
    cols = np.arange(N)
    for row in range(N):
        distance = np.abs(cols - river[row]) * CELL
        width = 4 + 1.5 * math.sin(row * 0.013)
        bank = np.clip((distance - width) / 14, 0, 1)
        carved = bed[row] + bank * (height[row] - bed[row])
        height[row] = np.minimum(height[row], carved)


    # Detail tiles: each 1 km tile erodes on its own, with its own rain, over a 128 m apron on its
    # neighbours; the results are blended across the aprons so the seams cannot show. This is how the
    # world will be built: a coarse world map first (here the base field and the river), tiles after.
    TILE = N // 2
    APRON = 64
    total_h = np.zeros((N, N))
    total_change = np.zeros((N, N))
    total_flow = np.zeros((N, N))
    weights = np.zeros((N, N))
    for ty in range(2):
        for tx in range(2):
            y0 = max(0, ty * TILE - APRON)
            y1 = min(N, (ty + 1) * TILE + APRON)
            x0 = max(0, tx * TILE - APRON)
            x1 = min(N, (tx + 1) * TILE + APRON)
            part = np.ascontiguousarray(height[y0:y1, x0:x1])
            c, f = erode(part, np.ascontiguousarray(hardness[y0:y1, x0:x1]), 140_000, seed * 10 + ty * 2 + tx, CELL)
            slump(part, 1.4 * CELL, 12)
            # Weight 1 inside the tile, falling to 0 at the apron's outer edge (map borders stay 1).
            wy = np.ones(y1 - y0)
            wx = np.ones(x1 - x0)
            for w, start, end, lo, hi in ((wy, y0, y1, ty * TILE, (ty + 1) * TILE), (wx, x0, x1, tx * TILE, (tx + 1) * TILE)):
                idx = np.arange(start, end)
                if lo > 0:
                    w *= np.clip((idx - (lo - APRON)) / (2 * APRON), 0, 1)
                if hi < N:
                    w *= np.clip(((hi + APRON) - idx) / (2 * APRON), 0, 1)
            w2 = wy[:, None] * wx[None, :]
            total_h[y0:y1, x0:x1] += part * w2
            total_change[y0:y1, x0:x1] += c * w2
            total_flow[y0:y1, x0:x1] += f * w2
            weights[y0:y1, x0:x1] += w2
    height = total_h / weights
    change = total_change / weights
    flow = total_flow / weights
    river_path = river.copy()
    for row in range(N):
        flow[row, max(0, river[row] - 2): river[row] + 3] += flow.max()
    print(f"eroded in {time.time() - t0:.0f} s", flush=True)

    gy, gx = np.gradient(height, CELL)
    slope = np.degrees(np.arctan(np.hypot(gx, gy)))
    flow_log = np.log1p(flow) / max(np.log1p(flow).max(), 1e-9)
    # Moisture: water that gathers here, plus nearness to the valley floor.
    low = 1 - (height - height.min()) / (height.max() - height.min())
    moisture = np.clip(0.6 * flow_log + 0.5 * low ** 2, 0, 1)
    deposit = np.clip(change, 0, None)
    deposit = deposit / max(deposit.max(), 1e-9)


    def save(name, array, bits=8):
        a = np.clip(array, 0, 1)
        if bits == 16:
            Image.fromarray((a * 65535).astype(np.uint16)).save(f"{out}/{name}.png")
        else:
            Image.fromarray((a * 255).astype(np.uint8)).save(f"{out}/{name}.png")


    hmin, hmax = float(height.min()), float(height.max())
    save("height", (height - hmin) / (hmax - hmin), 16)
    save("slope", slope / 60)
    save("flow", flow_log)
    save("moisture", moisture)
    save("deposit", deposit ** 0.5)

    # Preview: ground colour from the maps (meadow, dry grass, earth, rock, river), lit from the north-west.
    light = np.array([-1.0, -1.0, 1.4])
    light /= np.linalg.norm(light)
    nx, ny, nz = -gx, -gy, np.ones_like(gx)
    norm = np.sqrt(nx * nx + ny * ny + nz * nz)
    shade = np.clip((nx * light[0] + ny * light[1] + nz * light[2]) / norm, 0, 1)
    meadow = np.array([0.55, 0.70, 0.33])
    dry = np.array([0.80, 0.70, 0.42])
    earth = np.array([0.55, 0.44, 0.30])
    rock = np.array([0.58, 0.56, 0.52])
    water = np.array([0.30, 0.48, 0.58])
    grass_mix = np.clip(moisture * 1.6, 0, 1)[..., None]
    colour = meadow * grass_mix + dry * (1 - grass_mix)
    colour = colour * (1 - deposit[..., None] * 0.6) + earth * deposit[..., None] * 0.6
    rocky = np.clip((slope - 28) / 12, 0, 1)[..., None]
    colour = colour * (1 - rocky) + rock * rocky
    river = np.clip((flow_log - 0.78) / 0.08, 0, 1)[..., None]
    colour = colour * (1 - river) + water * river
    image = colour * (0.35 + 0.75 * shade[..., None])
    Image.fromarray((np.clip(image, 0, 1) * 255).astype(np.uint8)).save(f"{out}/preview.png")
    json.dump(
        {"seed": seed, "cells": N, "metres": SIZE, "height": [round(hmin, 1), round(hmax, 1)],
         "carved_m": round(float((before - height).max()), 1), "filled_m": round(float((height - before).max()), 1),
         "steep_share": round(float((slope > 30).mean()), 3), "seconds": round(time.time() - t0)},
        open(f"{out}/terrain.json", "w"),
    )
    print(open(f"{out}/terrain.json").read())

    # Game data, one file pair per 1 km tile: heights as little-endian uint16 on a 513 x 513 grid
    # (the last row and column repeat the neighbour's first, so tiles meet exactly), and a ground mix
    # map (red meadow, green bare earth, blue rock and river bed) the terrain material blends from.
    # Babylon's terrain material chains blends rather than averaging: red scales the meadow, green
    # is how far to blend towards bare earth, blue how far towards rock and river bed.
    earth_w = np.clip(deposit * 1.8 + np.clip(0.35 - moisture, 0, 1) * 0.8, 0, 0.85)
    bed_w = np.clip(np.clip((slope - 26) / 12, 0, 1) + np.clip((flow_log - 0.8) / 0.1, 0, 1), 0, 1)
    mix = np.stack([np.full_like(earth_w, 0.72), earth_w, bed_w], axis=-1)  # red under 1 tones the bright meadow photo down
    padded = np.pad(height, ((0, 1), (0, 1)), mode="edge")
    for ty in range(2):
        for tx in range(2):
            y0, x0 = ty * TILE, tx * TILE
            tile = padded[y0:y0 + TILE + 1, x0:x0 + TILE + 1]
            ((tile - hmin) / (hmax - hmin) * 65535).round().astype("<u2").tofile(f"{out}/tile-{tx}-{ty}.bin")
            Image.fromarray((mix[y0:y0 + TILE, x0:x0 + TILE] * 255).astype(np.uint8)).save(f"{out}/tile-{tx}-{ty}-mix.png")
    # The river for the game: the carved path smoothed (a 9-row running mean removes the pixel steps),
    # one point every 8 m with the water surface 1.2 m above the bed.
    smooth_x = np.convolve(np.pad(river_path.astype(float), 4, mode="edge"), np.ones(9) / 9, mode="valid")
    river_points = [
        [round(float(smooth_x[r]) * CELL, 2), round(r * CELL, 2), round(float(bed[r]) + 1.2, 2)]
        for r in range(0, N, 4)
    ]
    json.dump(
        {"tiles": 2, "cells": TILE, "cell": CELL, "min": round(hmin, 3), "max": round(hmax, 3),
         "river": river_points},
        open(f"{out}/region.json", "w"),
    )
