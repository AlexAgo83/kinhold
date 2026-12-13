/**
 * The start square of a seed, as a CHECK line each: `npx tsx tools/start-check.ts <seed>...`. Over the square
 * (-2048..4096, a point every 128 m): the ground range and median, the steepest grade over 100 m, the share of its area
 * under the sea level plus 1.5 m, the biome shares inside it, whether the ford (1030, 1030) is dry with its ground, and
 * the distance from the ford to the coast (rays every 10 degrees, 100 m steps).
 */
import { biomeWeightsAt, coarseHeightAt } from "../src/sim/world/coarse-field";
import { seaLevel } from "../src/sim/world/island";
import {
	roadDistanceSquared,
	startCourse,
	startFord,
	waterways,
} from "../src/sim/world/polylines";
import { startSite } from "../src/sim/world/start-site";
import { biomeIds } from "../src/sim/world/world-plan";

const min = -2048;
const max = 4096;
const ford = { x: 1030, y: 1030 };

for (const seed of process.argv.slice(2).map(Number)) {
	const heights: number[] = [];
	let wet = 0;
	let steepest = 0;
	const shares = biomeIds.map(() => 0);
	let count = 0;
	for (let x = min; x <= max; x += 128)
		for (let y = min; y <= max; y += 128) {
			const h = coarseHeightAt(seed, x, y);
			heights.push(h);
			count++;
			if (h < seaLevel + 1.5) wet++;
			for (const [dx, dy] of [
				[100, 0],
				[0, 100],
			] as const)
				steepest = Math.max(
					steepest,
					Math.abs(coarseHeightAt(seed, x + dx, y + dy) - h) / 100,
				);
			const weights = biomeWeightsAt(seed, x, y);
			weights.forEach((w, k) => {
				shares[k] = (shares[k] ?? 0) + w;
			});
		}
	heights.sort((a, b) => a - b);
	const fordHeight = coarseHeightAt(seed, ford.x, ford.y);
	const coast = coastFrom(seed, ford.x, ford.y);
	// Road and river metres inside the square, and the distance from the ford to the nearest road.
	const waters = waterways(seed);
	const inside = (segments: Float64Array) => {
		let metres = 0;
		for (let k = 0; k < segments.length / 4; k++) {
			const ax = segments[k * 4] as number;
			const ay = segments[k * 4 + 1] as number;
			const bx = segments[k * 4 + 2] as number;
			const by = segments[k * 4 + 3] as number;
			const mx = (ax + bx) / 2;
			const my = (ay + by) / 2;
			if (mx >= min && mx <= max && my >= min && my <= max)
				metres += Math.hypot(bx - ax, by - ay);
		}
		return metres;
	};
	const roadKm = (inside(waters.roads.segments) / 1000).toFixed(1);
	// The Great river across the square is the start river's course (polylines.ts `startCourse`), kept out of
	// the rivers' index: counted with it, with the distance from the seed's ford to it.
	const course = startCourse(seed);
	const courseSegments = new Float64Array(Math.max(0, course.length - 1) * 4);
	course.slice(1).forEach(([x, y], k) => {
		const [px, py] = course[k] as [number, number];
		courseSegments.set([px, py, x, y], k * 4);
	});
	const riverKm = (
		(inside(waters.rivers.segments) + inside(courseSegments)) /
		1000
	).toFixed(1);
	const seedFord = startFord(seed);
	const fordRiver = Math.min(
		...course.map(([x, y]) => Math.hypot(x - seedFord.x, y - seedFord.y)),
	).toFixed(0);
	const fordRoad = Math.sqrt(
		roadDistanceSquared(waters, ford.x, ford.y),
	).toFixed(0);
	console.log(
		`CHECK start seed ${seed}: ground ${heights[0]?.toFixed(0)}..${heights.at(-1)?.toFixed(0)} median ${heights[Math.floor(heights.length / 2)]?.toFixed(0)} m, steepest ${(steepest * 100).toFixed(0)} percent, under water ${((wet / count) * 100).toFixed(1)} percent, biomes ${biomeIds.map((id, k) => `${id} ${(((shares[k] ?? 0) / count) * 100).toFixed(0)}%`).join(" ")}, ford ${fordHeight.toFixed(0)} m ${fordHeight >= seaLevel + 1.5 ? "dry" : "WET"}, coast ${(coast / 1000).toFixed(1)} km, roads ${roadKm} km and rivers ${riverKm} km inside, road ${fordRoad} m from the ford, river ${fordRiver} m from the seed's ford`,
	);
	// The start found on the generated world (M-2201), which replaces the square.
	const site = startSite(seed);
	console.log(
		`CHECK start site seed ${seed}: at ${site.x},${site.y}, ground ${site.ground.toFixed(0)} m, slope ${(site.slope * 100).toFixed(1)} percent over 128 m, water ${site.water.toFixed(0)} m, coast ${(coastFrom(seed, site.x, site.y) / 1000).toFixed(1)} km`,
	);
}

/** The distance from a point to the coast: rays every 10 degrees, 100 m steps, to the first ground under the sea. */
function coastFrom(seed: number, x: number, y: number): number {
	let coast = Number.POSITIVE_INFINITY;
	for (let degrees = 0; degrees < 360; degrees += 10)
		for (let r = 100; r < 20000; r += 100)
			if (
				coarseHeightAt(
					seed,
					x + Math.cos((degrees * Math.PI) / 180) * r,
					y + Math.sin((degrees * Math.PI) / 180) * r,
				) <
				seaLevel + 1
			) {
				coast = Math.min(coast, r);
				break;
			}
	return coast;
}
