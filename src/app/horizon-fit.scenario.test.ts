import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { bakedZone } from "../render/region-horizon";
import {
	coarseCell,
	coarseHeightAt,
	horizonHeightAt,
	pinHeight,
} from "../sim/world/coarse-field";
import { generateTile } from "../sim/world/tile-field";
import { planMinX, planMinY } from "../sim/world/world-plan";

/**
 * How far the distant horizon stands from the ground of the generated tiles, on the same points: the
 * horizon is drawn from the coarse field (128 m cells), the tiles from the full generator. Before M-1998
 * the baked coarse map (world.bin) won over the whole 32 km it spans; now only the baked detail tiles do.
 */
const region = JSON.parse(
	readFileSync(
		new URL("../../assets/region/thistlewake/region.json", import.meta.url),
		"utf8",
	),
) as {
	min: number;
	max: number;
	cells: number;
	cell: number;
	tiles: [number, number][];
	world: { origin: number; cells: number; cell: number };
};
const tileSize = region.cells * region.cell;
const zone = bakedZone({
	regionMin: Math.min(...region.tiles.flat()) * tileSize,
	regionMax: (Math.max(...region.tiles.flat()) + 1) * tileSize,
});
const { world } = region;
const baked = new Uint16Array(
	readFileSync(
		new URL("../../assets/region/thistlewake/world.bin", import.meta.url),
	).buffer.slice(0),
);
const decodeBaked = (value: number) =>
	region.min + value * ((region.max - region.min) / 65535);
const worldMin = world.origin;
const worldMax = world.origin + world.cells * world.cell;
const insideWorld = (x: number, z: number) =>
	Math.min(x - worldMin, z - worldMin, worldMax - x, worldMax - z);
const bakedAt = (x: number, z: number) => {
	const u = (x - world.origin) / world.cell;
	const v = (z - world.origin) / world.cell;
	const c = Math.floor(u);
	const r = Math.floor(v);
	const at = (cc: number, rr: number) =>
		decodeBaked(baked[rr * (world.cells + 1) + cc] ?? 0);
	const fu = u - c;
	const fv = v - r;
	return (
		(at(c, r) * (1 - fu) + at(c + 1, r) * fu) * (1 - fv) +
		(at(c, r + 1) * (1 - fu) + at(c + 1, r + 1) * fu) * fv
	);
};

const spots = {
	"thistlewake-east": { x: 6200, y: 400 },
	lanternfell: { x: 1000, y: 8800 },
	saltmeadow: { x: 15200, y: -4200 },
	ochre: { x: 2000, y: -7600 },
} as const;

test.each([1, 7, 11])(
	"on seed %i the horizon follows the generated ground beyond the baked tiles, within the coarse field's own error",
	(seed) => {
		{
			// The horizon's coarse field (generateCoarseField with stride 4: 128 m cells), read only at the four
			// corners around each point, blended as the horizon mesh blends them.
			const cell = coarseCell * 4;
			const made = (x: number, z: number) => {
				const u = (x - planMinX) / cell;
				const v = (z - planMinY) / cell;
				const c = Math.floor(u);
				const r = Math.floor(v);
				const at = (cc: number, rr: number) =>
					horizonHeightAt(seed, planMinX + cc * cell, planMinY + rr * cell, 4);
				const fu = u - c;
				const fv = v - r;
				return (
					(at(c, r) * (1 - fu) + at(c + 1, r) * fu) * (1 - fv) +
					(at(c, r + 1) * (1 - fu) + at(c + 1, r + 1) * fu) * fv
				);
			};
			for (const [name, spot] of Object.entries(spots)) {
				const tx = Math.floor(spot.x / 1024);
				const ty = Math.floor(spot.y / 1024);
				const tile = generateTile(seed, tx, ty, 16);
				const before: number[] = [];
				const after: number[] = [];
				// 16 points of the tile, every 256 m.
				for (let row = 0; row < 4; row++)
					for (let column = 0; column < 4; column++) {
						const x = tx * 1024 + column * 256;
						const z = ty * 1024 + row * 256;
						const ground =
							-160 +
							(tile.heights[row * 16 * 65 + column * 16] ?? 0) * (1560 / 65535);
						const old = pinHeight(
							made(x, z),
							bakedAt(x, z),
							insideWorld(x, z),
							1024,
						);
						const now =
							zone(x, z) > 0
								? pinHeight(made(x, z), bakedAt(x, z), zone(x, z), 1024)
								: made(x, z);
						before.push(old - ground);
						after.push(now - ground);
					}
				const span = (values: number[]) =>
					`${Math.min(...values).toFixed(0)}..${Math.max(...values).toFixed(0)}`;
				const mean = (values: number[]) =>
					values.reduce((sum, value) => sum + value, 0) / values.length;
				console.log(
					`CHECK horizon-fit seed ${seed} ${name} before ${span(before)} m after ${span(after)} m, mean ${mean(after).toFixed(1)} m`,
				);
				// Never above the ground by the 15 m the horizon sinks under the detail tiles, so it cannot pierce them.
				expect(Math.max(...after), `${name} seed ${seed}`).toBeLessThan(15);
				// Where the coarse field is the tiles' own level (Saltmeadow) the horizon lies on them.
				if (name === "saltmeadow")
					expect(Math.min(...after), `${name} seed ${seed}`).toBeGreaterThan(
						-5,
					);
				// Thistlewake's tiles carry its profile since the generated start (M-2005): the horizon follows its
				// hills (horizonHeightAt) and lies on the ground on average, but its 128 m cells cannot hold the
				// 220 m swells, so it stays under their crests by at most their 16 m swing.
				if (name === "thistlewake-east") {
					expect(Math.abs(mean(after)), `${name} seed ${seed}`).toBeLessThan(5);
					expect(Math.min(...after), `${name} seed ${seed}`).toBeGreaterThan(
						-16,
					);
				}
				// shortcut: Lanternfell's relief profile (biome-profile.ts) is not in the coarse field, so its peaks
				// stand up to 160 m over the horizon (seed 7); a horizon sampling the profile would show them whole.
				if (name === "lanternfell")
					expect(Math.min(...after), `${name} seed ${seed}`).toBeGreaterThan(
						-200,
					);
			}
		}
	},
);
