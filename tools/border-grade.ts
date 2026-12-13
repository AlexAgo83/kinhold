/**
 * How steep the ground is across the biome borders: `npx tsx tools/border-grade.ts <seed>...`. On a 256 m grid, every point
 * of the plan on land where no weight is fully one (a border band, 900 m wide for the colours) gets the steepest grade to its
 * four neighbours; prints the median, 95th percentile and maximum in percent and the number of points, as a CHECK line.
 */
import { biomeWeightsAt, coarseHeightAt } from "../src/sim/world/coarse-field";
import { islandLand } from "../src/sim/world/island";

const cell = 256;
for (const seed of process.argv.slice(2).map(Number)) {
	const grades: number[] = [];
	for (let x = -8000; x < 20000; x += cell)
		for (let y = -14000; y < 14000; y += cell) {
			if (islandLand(seed, x, y) < 1) continue;
			const weights = biomeWeightsAt(seed, x, y);
			if (Math.max(...weights) > 0.97) continue;
			const h = coarseHeightAt(seed, x, y);
			let steepest = 0;
			for (const [dx, dy] of [
				[cell, 0],
				[-cell, 0],
				[0, cell],
				[0, -cell],
			] as const)
				steepest = Math.max(
					steepest,
					Math.abs(coarseHeightAt(seed, x + dx, y + dy) - h) / cell,
				);
			grades.push(steepest * 100);
		}
	grades.sort((a, b) => a - b);
	const at = (share: number) => grades[Math.floor(grades.length * share)] ?? 0;
	console.log(
		`CHECK borders seed ${seed}: grade median ${at(0.5).toFixed(0)} p95 ${at(0.95).toFixed(0)} max ${(grades.at(-1) ?? 0).toFixed(0)} percent over ${grades.length} border points`,
	);
}
