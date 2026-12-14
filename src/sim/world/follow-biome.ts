import {
	coreBend,
	coreRadius,
	coreX,
	coreY,
	type Outer,
	pseudoAngle,
	ringOf,
	ringWeights,
	sectorSpan,
	todayRing,
} from "./biome-layout";
import { bareLand } from "./island";
import { biomeIds, type Point } from "./world-plan";

/**
 * Where the fixed plan's places and features lie in a seed's layout of the biomes (docs/design/biome-layout.md,
 * slice 2, M-2245).
 */

/** The unit vector of a pseudo-angle, read modulo 4. */
function direction(angle: number): Point {
	const wrapped = ((angle % 4) + 4) % 4;
	const quarter = Math.floor(wrapped);
	const f = wrapped - quarter;
	const x =
		quarter === 0 ? 1 - f : quarter === 1 ? -f : quarter === 2 ? f - 1 : f;
	const y =
		quarter === 0 ? f : quarter === 1 ? 1 - f : quarter === 2 ? -f : f - 1;
	const length = Math.sqrt(x * x + y * y);
	return [x / length, y / length];
}

/** How finely the share across a sector is turned when the point's own ray finds no land. */
const turnSteps = 20;

/** The eight directions a feature's rim is checked in, as unit vectors. */
const rimDirections = [
	[1, 0],
	[Math.SQRT1_2, Math.SQRT1_2],
	[0, 1],
	[-Math.SQRT1_2, Math.SQRT1_2],
	[-1, 0],
	[-Math.SQRT1_2, -Math.SQRT1_2],
	[0, -1],
	[Math.SQRT1_2, -Math.SQRT1_2],
] as const;

/** How a place moved by its biome looks along its ray for land inside its biome: steps in metres, and how many. */
const landwardStep = 250;
const landwardSteps = 32;

/**
 * Where a point of the fixed plan lies in a seed's ring (M-2245): a point of the core stays, and a point of an outer
 * biome keeps its distance from the core's middle and its share of the way across its biome's sector, carried from
 * today's sector to the biome's sector in the ring. It then moves along its ray to the nearest point on land and well
 * inside its biome, with `clearance` metres of the biome round it and, if given, away from `keepFrom`.
 */
export function followBiome(
	seed: number,
	x: number,
	y: number,
	clearance = 0,
	keepFrom?: readonly [Point, number],
): Point {
	const dx = x - coreX;
	const dy = y - coreY;
	const distance = Math.sqrt(dx * dx + dy * dy);
	if (distance <= coreRadius) return [x, y];
	const angle = pseudoAngle(dx, dy);
	const ring = ringOf(seed);
	let index = 0;
	for (let at = 0; at < 3; at++) {
		const into = (((angle - (todayRing.borders[at] as number)) % 4) + 4) % 4;
		if (into < sectorSpan(todayRing, at)) index = at;
	}
	const biome = todayRing.order[index] as Outer;
	const share =
		((((angle - (todayRing.borders[index] as number)) % 4) + 4) % 4) /
		sectorSpan(todayRing, index);
	const slot = ring.order.indexOf(biome);
	let ux = 0;
	let uy = 0;
	const at = (reach: number): Point => [coreX + ux * reach, coreY + uy * reach];
	// The nearest distance along the ray, either way, where the point stands on land and well inside its biome: the
	// core's edge is bent by the seed and the coast is not where it was.
	const slotOf = biomeIds.indexOf(biome);
	const inside = (px: number, py: number) =>
		(ringWeights(ring, px, py)[slotOf] as number) >= 0.9;
	// Land well inland: the bare coast, without the land kept round the places.
	const solid = (px: number, py: number) =>
		bareLand(seed, px, py) >= 0.6 && inside(px, py);
	const ringAround = (
		px: number,
		py: number,
		around: number,
		holds: (qx: number, qy: number) => boolean,
	) =>
		rimDirections.every(([cx, cy]) =>
			holds(px + cx * around, py + cy * around),
		);
	// A feature that must not crowd another (the cold lake and its town's terraces) keeps `keepFrom` away from it.
	const tooNear = (px: number, py: number) => {
		if (!keepFrom) return false;
		const [[kx, ky], apart] = keepFrom;
		return (px - kx) * (px - kx) + (py - ky) * (py - ky) < apart * apart;
	};
	// A feature with a rim (the cold lake, the salt pan, a ravine field) keeps `clearance` metres of its biome round
	// it, on land if it can; where no point of the ray allows that, of its biome alone, and then a narrower rim.
	const asks: [number, (qx: number, qy: number) => boolean][] = [
		[clearance, solid],
		[clearance, inside],
		[clearance * 0.75, inside],
		[clearance / 2, inside],
		[0, inside],
	];
	// The ray keeps the point's share across its sector; where it finds no land (the sea west of the core), the
	// share is moved a twentieth at a time either way, within the sector.
	for (const [around, holds] of asks) {
		for (let turn = 0; turn <= 2 * turnSteps; turn++) {
			// The point's own share first, then a twentieth further either way, over the whole sector.
			const turned =
				share + (((turn & 1) === 1 ? 1 : -1) * Math.ceil(turn / 2)) / turnSteps;
			if (turned < 0.05 || turned > 0.95) continue;
			[ux, uy] = direction(
				(ring.borders[slot] as number) + turned * sectorSpan(ring, slot),
			);
			for (let step = 0; step <= landwardSteps; step++)
				for (const reach of [
					distance - step * landwardStep,
					distance + step * landwardStep,
				]) {
					if (reach <= coreRadius * (1 - coreBend)) continue;
					const [px, py] = at(reach);
					if (
						solid(px, py) &&
						ringAround(px, py, around, holds) &&
						!tooNear(px, py)
					)
						return [px, py];
				}
		}
		if (clearance === 0) break;
	}
	[ux, uy] = direction(
		(ring.borders[slot] as number) + share * sectorSpan(ring, slot),
	);
	return at(distance);
}
