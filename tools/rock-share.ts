/**
 * How much of the ground shows rock: `npx tsx tools/rock-share.ts <seed>...`. A 64 m grid of tiles (every fourth sample
 * of the 16 m tile pixels) over the plan on land; the pebble layer weight above 127 (half) counts as rock, River
 * beds and salt pans included, so compare before and after rather than reading the figure as pure rock. One CHECK line per
 * seed with the share of rock per biome (the dominant biome of the tile's middle) and the time the tiles took.
 */
import { biomeWeightsAt } from "../src/sim/world/coarse-field";
import { islandLand } from "../src/sim/world/island";
import { generateTile } from "../src/sim/world/tile-field";
import { biomeIds } from "../src/sim/world/world-plan";

for (const seed of process.argv.slice(2).map(Number)) {
	const rock = biomeIds.map(() => 0);
	const total = biomeIds.map(() => 0);
	const started = Date.now();
	let tiles = 0;
	for (let tx = -9; tx < 22; tx += 2)
		for (let ty = -15; ty < 15; ty += 2) {
			if (islandLand(seed, tx * 1024 + 512, ty * 1024 + 512) < 1) continue;
			const weights = biomeWeightsAt(seed, tx * 1024 + 512, ty * 1024 + 512);
			const biome = weights.indexOf(Math.max(...weights));
			const tile = generateTile(seed, tx, ty, 16);
			tiles++;
			for (let k = 0; k < tile.pixels.length; k += 4) {
				total[biome] = (total[biome] ?? 0) + 1;
				if ((tile.pixels[k + 2] as number) > 127)
					rock[biome] = (rock[biome] ?? 0) + 1;
			}
		}
	console.log(
		`CHECK rock seed ${seed}: ${biomeIds.map((id, k) => `${id} ${(((rock[k] ?? 0) / Math.max(total[k] ?? 1, 1)) * 100).toFixed(1)}%`).join(", ")} over ${tiles} tiles in ${Date.now() - started} ms`,
	);
}
