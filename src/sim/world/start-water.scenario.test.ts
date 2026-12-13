import { expect, test } from "vitest";
import { generateTile } from "./tile-field";

// Around the ford the start river's bed is raised over the hollows of the valley floor; its water stood up to
// 7 m above the dry bank beside it on seed 1234, a sheet hanging in the air (M-2056). No water point inside a
// tile stands more than a metre over a dry neighbour now (the tile's edge points are left to agree with the
// next tile). One seed: the routing of a seed's river and ravines is most of the time of this test.
// One test per tile, each near the 2 s budget of a scenario test once the river is routed across the square.
test.each([
	[1234, 0, 0],
	[1234, 1, 1],
] as const)(
	"the start river's water never stands over the dry bank beside it (seed %i, tile %i, %i)",
	(seed, tx, ty) => {
		const tile = generateTile(seed, tx, ty, 8);
		const water = tile.water;
		if (!water) return;
		const side = Math.round(Math.sqrt(water.length / 2));
		const grid = Math.round(Math.sqrt(tile.heights.length));
		const every = (grid - 1) / (side - 1);
		const ground = (r: number, c: number) =>
			-160 +
			((tile.heights[r * every * grid + c * every] as number) / 65535) * 1560;
		let worst = 0;
		for (let r = 1; r < side - 1; r++)
			for (let c = 1; c < side - 1; c++) {
				const level = water[(r * side + c) * 2] as number;
				if (Number.isNaN(level)) continue;
				for (const [dr, dc] of [
					[0, 1],
					[1, 0],
					[0, -1],
					[-1, 0],
				] as const)
					if (Number.isNaN(water[((r + dr) * side + c + dc) * 2] as number))
						worst = Math.max(worst, level - ground(r + dr, c + dc));
			}
		expect(worst, `seed ${seed} tile ${tx},${ty}`).toBeLessThan(1);
	},
);
