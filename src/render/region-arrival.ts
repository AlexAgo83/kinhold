import type { MapPoint } from "../sim/point";

/** What the arrival choice reads of a region's terrain, in metres. */
export type ArrivalTerrain = {
	/** Ground height. */
	height(x: number, y: number): number;
	/** Distance to the river's flow line. */
	river(x: number, y: number): number;
	/** Height of the river's water nearest a point. */
	water(x: number, y: number): number;
	/** Whether a point lies well inside the region. */
	inside(x: number, y: number): boolean;
};

/** Metres from the river's flow line the arrival keeps: its water is drawn up to 18 m out, so 25 m past it. */
export const arrivalRiverGap = 43;
/** Metres further from the flow line than the start the arrival keeps: away from the water, not along it. */
export const arrivalRetreat = 15;
/** Metres the arrival stands above the river's water. */
export const arrivalRise = 1.5;
/** The steepest slope a company arrives on: about 8 degrees. */
export const arrivalSlope = 0.14;
/** Radius of the ground the company stands on in formation, with room around it. */
export const arrivalRoom = 5;
/** Radius kept clear of trees and rocks round the arrival: the company's room and a step past it. */
export const arrivalClearing = arrivalRoom + 3;

/** The first draw of `seededRandom` (src/sim/random.ts) for a seed: render may not call into the simulation. */
export function firstDraw(seed: number) {
	const state = ((seed >>> 0) + 0x6d2b79f5) >>> 0;
	let mixed = Math.imul(state ^ (state >>> 15), state | 1);
	mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
	return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
}

const rings = { from: 24, to: 156, step: 6 };
const bearings = 24;

/** The slope at a point, from heights 2 m either side. */
function slope(terrain: ArrivalTerrain, x: number, y: number) {
	const across = terrain.height(x + 2, y) - terrain.height(x - 2, y);
	const along = terrain.height(x, y + 2) - terrain.height(x, y - 2);
	return Math.hypot(across, along) / 4;
}

/** The arrival's footprint: its centre and eight points round the edge of the company's room. */
const footprint = ({ x, y }: MapPoint) => [
	{ x, y },
	...Array.from({ length: 8 }, (_, i) => ({
		x: x + Math.cos((i * Math.PI) / 4) * arrivalRoom,
		y: y + Math.sin((i * Math.PI) / 4) * arrivalRoom,
	})),
];

/** Whether the whole company can arrive here: dry, high, gentle and inside the region. */
export function arrivalFits(
	terrain: ArrivalTerrain,
	at: MapPoint,
	gap = arrivalRiverGap,
) {
	return footprint(at).every(
		({ x, y }) =>
			terrain.inside(x, y) &&
			terrain.river(x, y) >= gap &&
			terrain.height(x, y) >= terrain.water(x, y) + arrivalRise &&
			slope(terrain, x, y) <= arrivalSlope,
	);
}

/** Whether the straight way from the start keeps to its bank: it never comes nearer the flow line than half
 * the start's own distance, which a crossing would. */
function sameBank(terrain: ArrivalTerrain, start: MapPoint, at: MapPoint) {
	const keep = terrain.river(start.x, start.y) / 2;
	const steps = Math.ceil(Math.hypot(at.x - start.x, at.y - start.y) / 3);
	for (let i = 1; i <= steps; i++) {
		const x = start.x + ((at.x - start.x) * i) / steps;
		const y = start.y + ((at.y - start.y) * i) / steps;
		if (terrain.river(x, y) < keep) return false;
	}
	return true;
}

/**
 * Where a new game's company arrives: the nearest place to the region's start, ring by ring outward and on
 * the start's own bank, where the whole company stands dry, above the river and on gentle ground. The seed
 * turns the order the bearings of a ring are tried in, so two seeds choose different places. Without such a
 * place within reach, the driest gentle point on that bank, else the start itself.
 */
export function chooseArrival(
	start: MapPoint,
	seed: number,
	terrain: ArrivalTerrain,
): MapPoint {
	const turn = firstDraw(seed) * 2 * Math.PI;
	const gap = Math.max(
		arrivalRiverGap,
		terrain.river(start.x, start.y) + arrivalRetreat,
	);
	let fallback: { at: MapPoint; score: number } | undefined;
	for (let distance = rings.from; distance <= rings.to; distance += rings.step)
		for (let i = 0; i < bearings; i++) {
			const angle = turn + (i * 2 * Math.PI) / bearings;
			const at = {
				x: Math.round((start.x + Math.cos(angle) * distance) * 10) / 10,
				y: Math.round((start.y + Math.sin(angle) * distance) * 10) / 10,
			};
			if (!sameBank(terrain, start, at)) continue;
			if (arrivalFits(terrain, at, gap)) return at;
			if (
				!terrain.inside(at.x, at.y) ||
				terrain.height(at.x, at.y) < terrain.water(at.x, at.y) ||
				slope(terrain, at.x, at.y) > arrivalSlope
			)
				continue;
			const score = terrain.river(at.x, at.y);
			if (!fallback || score > fallback.score) fallback = { at, score };
		}
	return fallback?.at ?? start;
}
