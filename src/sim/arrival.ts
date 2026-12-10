import type { MapPoint } from "./point";
import { seededRandom } from "./random";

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

/** Metres from the river's flow line the arrival keeps: its banks reach about 11 m, so about 25 m past them. */
export const arrivalRiverGap = 36;
/** Metres the arrival stands above the river's water. */
export const arrivalRise = 1.5;
/** The steepest slope a company arrives on: about 8 degrees. */
export const arrivalSlope = 0.14;
/** Radius of the ground the company stands on in formation, with room around it. */
export const arrivalRoom = 5;
/** Radius kept clear of trees and rocks round the arrival: the company's room and a step past it. */
export const arrivalClearing = arrivalRoom + 3;

const rings = { from: 36, to: 132, step: 6 };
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
export function arrivalFits(terrain: ArrivalTerrain, at: MapPoint) {
	return footprint(at).every(
		({ x, y }) =>
			terrain.inside(x, y) &&
			terrain.river(x, y) >= arrivalRiverGap &&
			terrain.height(x, y) >= terrain.water(x, y) + arrivalRise &&
			slope(terrain, x, y) <= arrivalSlope,
	);
}

/**
 * Where a new game's company arrives: the nearest place to the region's start, ring by ring outward, where
 * the whole company stands dry, above the river and on gentle ground. The seed turns the order the bearings
 * of a ring are tried in, so two seeds can choose different sides of the river. Without such a place within
 * reach, the driest gentle point inside the region, else the start itself.
 */
export function chooseArrival(
	start: MapPoint,
	seed: number,
	terrain: ArrivalTerrain,
): MapPoint {
	const turn = seededRandom(seed)() * 2 * Math.PI;
	let fallback: { at: MapPoint; score: number } | undefined;
	for (let distance = rings.from; distance <= rings.to; distance += rings.step)
		for (let i = 0; i < bearings; i++) {
			const angle = turn + (i * 2 * Math.PI) / bearings;
			const at = {
				x: Math.round((start.x + Math.cos(angle) * distance) * 10) / 10,
				y: Math.round((start.y + Math.sin(angle) * distance) * 10) / 10,
			};
			if (arrivalFits(terrain, at)) return at;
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
