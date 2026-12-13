import { smoothstep } from "./biome-profile";
import { hash32, hashUnit } from "./hash";
import { islandLand } from "./island";
import { simplexNoise } from "./simplex";
import { planMinX, planMinY } from "./world-plan";

/**
 * The biome layout of the island (docs/design/world-map): Thistlewake is a core round the start square,
 * and three sectors lie round it, Lanternfell north and west, Saltmeadow east and Ochre Steps south. The
 * seed bends the core and moves the borders between the sectors; the plan's places keep their biome for
 * any seed (coarse-field.test.ts). Only the exact operations of the determinism kit are used: the sectors
 * are cut by a pseudo-angle (a ratio, not atan2), so every engine agrees.
 */
const coreX = 1024;
const coreY = 1024;
/** The mean radius of the core, in metres, and how far noise bends it as a share of that. */
const coreRadius = 8300;
const coreBend = 0.2;
/** The width over which one biome fades into the next, in metres. */
const fade = 900;
/** The width of the foothills, over which the heights of two biomes blend (coarse-field.ts): a mountain edge is a slope, not a wall. */
export const foothillFade = 3600;
/** The borders in pseudo-angle (0 east, 1 north, 2 west, 3 south), before the seed moves them. */
const bordersFrom = [0.45, 2.25, 3.6] as const;
/** How far the seed moves a border and how far noise wobbles it, in pseudo-angle units. */
const jitter = 0.1;
const wobble = 0.08;
const layerCore = 85;
const layerBorder = 86;
const layerWobble = 87;

/** A monotonic stand-in for the angle: 0 east, 1 north, 2 west, 3 south, 4 east again. */
export function pseudoAngle(dx: number, dy: number): number {
	const ratio = dx / (Math.abs(dx) + Math.abs(dy) || 1);
	return dy >= 0 ? 1 - ratio : 3 + ratio;
}

/** The signed distance from `border` along the circle of length 4, in [-2, 2). */
function around(angle: number, border: number): number {
	const shifted = angle - border + 2;
	return shifted - 4 * Math.floor(shifted / 4) - 2;
}

/**
 * The weights of Lanternfell, Saltmeadow, Ochre Steps and Thistlewake at a point, in that order; they sum to 1. They
 * fade over `width` metres (900 unless a wider blend is asked for, as the heights do with `foothillFade`).
 */
export function layoutWeights(
	seed: number,
	x: number,
	y: number,
	width = fade,
): [number, number, number, number] {
	const dx = x - coreX;
	const dy = y - coreY;
	const distance = Math.sqrt(dx * dx + dy * dy);
	const radius =
		coreRadius *
		(1 +
			(simplexNoise(seed, layerCore, x / 6000, y / 6000, 3) - 0.5) *
				2 *
				coreBend);
	const core = 1 - smoothstep(-width / 2, width / 2, distance - radius);
	if (core >= 1) return [0, 0, 0, 1];
	const half = width / 2 / (Math.max(distance, 3000) * 1.5708);
	const angle =
		pseudoAngle(dx, dy) +
		(simplexNoise(seed, layerWobble, x / 5000, y / 5000, 3) - 0.5) * 2 * wobble;
	const border = (index: number) =>
		(bordersFrom[index] as number) +
		(hashUnit(seed, layerBorder, index, 0) - 0.5) * 2 * jitter;
	const past = (index: number) =>
		smoothstep(-half, half, around(angle, border(index)));
	const lanternfell = past(0) * (1 - past(1));
	const ochre = past(1) * (1 - past(2));
	const saltmeadow = Math.max(0, 1 - lanternfell - ochre);
	const outside = 1 - core;
	return [lanternfell * outside, saltmeadow * outside, ochre * outside, core];
}

/*
 * Slice 1 of the moving biomes (M-2241, docs/design/biome-layout.md): a ring per seed. It turns today's three
 * sectors by a seeded angle and may mirror their order, then widens or narrows each sector until it holds as much of
 * the seed's island as the biome holds today: the core is off the middle of the island, so a sector facing the short
 * west side, mostly sea, needs a wider angle than one facing east. Nothing in the game reads a ring yet:
 * `layoutWeights` still draws today's.
 */
/** The outer biomes, in the weight order of `biomeIds`. */
export type Outer = "lanternfell" | "saltmeadow" | "ochre-steps";
export type Ring = {
	seed: number;
	/** How far the ring is turned from today's, in pseudo-angle units (0 to 4): its first border is on the west pinch. */
	turn: number;
	/** The sectors counter-clockwise from the west pinch, and the pseudo-angle each one starts at. */
	order: readonly [Outer, Outer, Outer];
	borders: readonly [number, number, number];
};

const layerOrder = 88;
/** Today's sectors, the ones `layoutWeights` draws for every seed (before its seeded jitter). */
export const todayRing: Ring = {
	seed: 0,
	turn: 0,
	order: ["lanternfell", "ochre-steps", "saltmeadow"],
	borders: bordersFrom,
};
/** The narrowest sector, in pseudo-angle units (about 22 degrees). */
const narrowest = 0.25;
/** The side of the cells the island's land is counted in, in metres. */
const landStep = 512;
const planExtent = 32768;
const landSide = planExtent / landStep;
type Land = {
	/** The pseudo-angle of each land cell outside the core's mean circle, sorted. */
	sorted: Float64Array;
	/** The pseudo-angle of every cell of the grid, row by row, NaN for the sea and the core. */
	cells: Float64Array;
};
const lands = new Map<number, Land>();

/** The land of a seed's island outside the core's mean circle, in cells of `landStep` metres. */
function landOf(seed: number): Land {
	const known = lands.get(seed);
	if (known) return known;
	const cells = new Float64Array(landSide * landSide).fill(Number.NaN);
	const angles: number[] = [];
	for (let row = 0; row < landSide; row++)
		for (let column = 0; column < landSide; column++) {
			const dx = planMinX + (column + 0.5) * landStep - coreX;
			const dy = planMinY + (row + 0.5) * landStep - coreY;
			if (dx * dx + dy * dy <= coreRadius * coreRadius) continue;
			if (islandLand(seed, dx + coreX, dy + coreY) <= 0.5) continue;
			const angle = pseudoAngle(dx, dy);
			cells[row * landSide + column] = angle;
			angles.push(angle);
		}
	const land = { sorted: Float64Array.from(angles).sort(), cells };
	if (lands.size >= 64) lands.clear();
	lands.set(seed, land);
	return land;
}

/**
 * The share of each sector's land that lies in its largest piece, the land cells joined side to side: a sector
 * round the west, where the core nearly meets the coast, can hold two pieces of land with sea between them.
 */
export function landPieces(
	ring: Ring,
	seed = ring.seed,
): [number, number, number] {
	const { cells } = landOf(seed);
	const sector = new Int8Array(cells.length).fill(-1);
	cells.forEach((angle, at) => {
		if (Number.isNaN(angle)) return;
		for (let index = 0; index < 3; index++) {
			const into = (((angle - (ring.borders[index] as number)) % 4) + 4) % 4;
			if (into < sectorSpan(ring, index)) sector[at] = index;
		}
	});
	const totals = [0, 0, 0];
	const largest = [0, 0, 0];
	const seen = new Uint8Array(cells.length);
	for (let start = 0; start < cells.length; start++) {
		const index = sector[start] as number;
		if (index < 0 || seen[start]) continue;
		let size = 0;
		const queue = [start];
		seen[start] = 1;
		while (queue.length) {
			const at = queue.pop() as number;
			size++;
			const column = at % landSide;
			for (const next of [
				column > 0 ? at - 1 : -1,
				column < landSide - 1 ? at + 1 : -1,
				at - landSide,
				at + landSide,
			])
				if (
					next >= 0 &&
					next < cells.length &&
					!seen[next] &&
					sector[next] === index
				) {
					seen[next] = 1;
					queue.push(next);
				}
		}
		totals[index] = (totals[index] as number) + size;
		largest[index] = Math.max(largest[index] as number, size);
	}
	return largest.map(
		(size, index) => size / ((totals[index] as number) || 1),
	) as [number, number, number];
}

/** How many of the sorted angles are below `angle`. */
function below(angles: Float64Array, angle: number): number {
	let low = 0;
	let high = angles.length;
	while (low < high) {
		const middle = (low + high) >> 1;
		if ((angles[middle] as number) < angle) low = middle + 1;
		else high = middle;
	}
	return low;
}

/** How many land cells lie counter-clockwise from `from` over `span` pseudo-angle units. */
function landWithin(angles: Float64Array, from: number, span: number): number {
	if (span >= 4) return angles.length;
	const start = ((from % 4) + 4) % 4;
	const end = start + span;
	if (end <= 4) return below(angles, end) - below(angles, start);
	return angles.length - below(angles, start) + below(angles, end - 4);
}

/** The span of a sector, counter-clockwise from its border to the next one. */
function sectorSpan(ring: Ring, index: number): number {
	const from = ring.borders[index] as number;
	const next = ring.borders[(index + 1) % 3] as number;
	return (((next - from) % 4) + 4) % 4 || 4;
}

/** Each outer biome's land in a ring on a seed's island, in cells of 512 m (0.26 square kilometres). */
export function ringLand(ring: Ring, seed = ring.seed): Record<Outer, number> {
	const angles = landOf(seed).sorted;
	const land = {} as Record<Outer, number>;
	ring.order.forEach((biome, index) => {
		land[biome] = landWithin(
			angles,
			ring.borders[index] as number,
			sectorSpan(ring, index),
		);
	});
	return land;
}

/**
 * The share of a biome's land its largest piece must hold. The core's circle leaves a few cells of the west coast
 * apart in today's layout too (its largest piece holds 83 to 100 percent over 300 seeds).
 */
export const oneLand = 0.8;
/** How far apart the middles of Lanternfell's and the Ochre Steps' sectors stay, in pseudo-angle units (126 degrees). */
export const apartAtLeast = 1.4;
const cache = new Map<number, Ring>();

/** The middle of a biome's sector in a ring, as a pseudo-angle. */
export function sectorMiddle(ring: Ring, biome: Outer): number {
	const index = ring.order.indexOf(biome);
	return ((ring.borders[index] as number) + sectorSpan(ring, index) / 2) % 4;
}

/** How far apart two pseudo-angles are round the circle, from 0 to 2. */
export function angleApart(a: number, b: number): number {
	const gap = (((a - b) % 4) + 4) % 4;
	return Math.min(gap, 4 - gap);
}

/** A ring whose first border is at `start`, each of its first two sectors widened until it holds today's land. */
function fitted(
	seed: number,
	start: number,
	order: [Outer, Outer, Outer],
): Ring {
	const angles = landOf(seed).sorted;
	const today = ringLand(todayRing, seed);
	const borders: number[] = [start];
	for (let index = 0; index < 2; index++) {
		const from = borders[index] as number;
		const target = today[order[index] as Outer];
		let low = narrowest;
		let high = start + 4 - narrowest * (2 - index) - from;
		for (let round = 0; round < 24; round++) {
			const middle = (low + high) / 2;
			if (landWithin(angles, from, middle) < target) low = middle;
			else high = middle;
		}
		borders.push(from + high);
	}
	return {
		seed,
		turn: (((start - bordersFrom[0]) % 4) + 4) % 4,
		order,
		borders: borders.map((border) => border % 4) as [number, number, number],
	};
}

/**
 * Where the island's land round the core is thinnest on its west side, as a pseudo-angle: the core nearly meets the
 * west coast, so the land round it is a horseshoe open there, and a sector across that gap would hold two pieces.
 */
export function westPinch(seed: number): number {
	const angles = landOf(seed).sorted;
	let best = 2;
	let least = Number.POSITIVE_INFINITY;
	for (let step = 0; step <= 60; step++) {
		const angle = 1.4 + step * 0.02;
		const land = landWithin(angles, angle - 0.06, 0.12);
		if (land < least) {
			least = land;
			best = angle;
		}
	}
	return best;
}

/** The six orders of the three outer biomes along the horseshoe. */
const orders: readonly [Outer, Outer, Outer][] = [
	["lanternfell", "saltmeadow", "ochre-steps"],
	["ochre-steps", "saltmeadow", "lanternfell"],
	["lanternfell", "ochre-steps", "saltmeadow"],
	["saltmeadow", "ochre-steps", "lanternfell"],
	["ochre-steps", "lanternfell", "saltmeadow"],
	["saltmeadow", "lanternfell", "ochre-steps"],
];

/**
 * The ring of a seed: its first border on the west pinch, the three outer biomes in a seeded order along the horseshoe
 * of land round the core, each sector fitted to today's land of its biome. The seed tries the orders from a seeded
 * one on and keeps the first where Lanternfell and the Ochre Steps lie at least `apartAtLeast` apart and each biome's
 * land is one piece (`oneLand`); if none does, it keeps today's sectors.
 */
export function ringOf(seed: number): Ring {
	const known = cache.get(seed);
	if (known) return known;
	const start = westPinch(seed);
	const first = hash32(seed, layerOrder, 0, 0) % orders.length;
	let ring = { ...todayRing, seed };
	for (let draw = 0; draw < orders.length; draw++) {
		const tried = fitted(
			seed,
			start,
			orders[(first + draw) % orders.length] as [Outer, Outer, Outer],
		);
		if (
			angleApart(
				sectorMiddle(tried, "lanternfell"),
				sectorMiddle(tried, "ochre-steps"),
			) >= apartAtLeast &&
			landPieces(tried).every((share) => share >= oneLand)
		) {
			ring = tried;
			break;
		}
	}
	if (cache.size >= 256) cache.clear();
	cache.set(seed, ring);
	return ring;
}

/**
 * The weights of Lanternfell, Saltmeadow, the Ochre Steps and Thistlewake at a point for a ring, in that order,
 * summing to 1: the same core, fade and wobble as `layoutWeights`, with the ring's sectors.
 */
export function ringWeights(
	ring: Ring,
	x: number,
	y: number,
	width = fade,
): [number, number, number, number] {
	const { seed } = ring;
	const dx = x - coreX;
	const dy = y - coreY;
	const distance = Math.sqrt(dx * dx + dy * dy);
	const radius =
		coreRadius *
		(1 +
			(simplexNoise(seed, layerCore, x / 6000, y / 6000, 3) - 0.5) *
				2 *
				coreBend);
	const core = 1 - smoothstep(-width / 2, width / 2, distance - radius);
	if (core >= 1) return [0, 0, 0, 1];
	const half = width / 2 / (Math.max(distance, 3000) * 1.5708);
	const angle =
		pseudoAngle(dx, dy) +
		(simplexNoise(seed, layerWobble, x / 5000, y / 5000, 3) - 0.5) * 2 * wobble;
	// A sector may span more than half the circle, which the half-circle test of `layoutWeights` cannot hold: each
	// sector reads instead how deep the point lies in it, positive inside, negative outside, zero on its borders.
	const share = (index: number) => {
		const from = ring.borders[index] as number;
		const next = ring.borders[(index + 1) % 3] as number;
		const span = (((next - from) % 4) + 4) % 4 || 4;
		const into = (((angle - from) % 4) + 4) % 4;
		const depth =
			into < span
				? Math.min(into, span - into)
				: -Math.min(into - span, 4 - into);
		return smoothstep(-half, half, depth);
	};
	const shares = [share(0), share(1), share(2)];
	const total =
		(shares[0] as number) + (shares[1] as number) + (shares[2] as number);
	const [first, second, third] = shares.map((value) => value / total) as [
		number,
		number,
		number,
	];
	const outside = 1 - core;
	const weights: [number, number, number, number] = [0, 0, 0, core];
	const slot = { lanternfell: 0, saltmeadow: 1, "ochre-steps": 2 } as const;
	weights[slot[ring.order[0]]] = first * outside;
	weights[slot[ring.order[1]]] = second * outside;
	weights[slot[ring.order[2]]] = third * outside;
	return weights;
}
