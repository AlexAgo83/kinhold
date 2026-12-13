import { smoothstep } from "./biome-profile";
import { hashUnit } from "./hash";
import { fade } from "./polylines";
import { simplexNoise } from "./simplex";
import { planMaxX, planMinX, planMinY } from "./world-plan";

/**
 * The large relief of a world, drawn from its seed: a few mountain chains and a few basins laid over the
 * coarse field (docs/design/world-geography.md). The plan fixes where the biomes lie; this gives each world
 * its own ranges to cross and its own bowls to fill, and the rivers (river-route.ts) are routed round the
 * chains and gather in the basins. It fades to nothing on the start square and over 2 km round it, like the
 * rest of what the seed moves, and uses only the exact operations of the determinism kit (no exp, sin or
 * cos: the chains are polylines and the falloffs are smoothsteps).
 */
const chains = 4;
const basins = 4;
const layerChain = 71;
const layerBasin = 72;

/** One mountain chain: a meandering polyline, how far its slopes reach on either side and how high its crest stands. */
type Chain = { points: [number, number][]; reach: number; crest: number };
/** One basin: a centre, its radius and how deep its floor lies below the ground round it. */
type Basin = { x: number; y: number; radius: number; depth: number };

const cache = new Map<number, { chains: Chain[]; basins: Basin[] }>();

const planHeight = 32768;
const inPlan = (unit: number, from: number, size: number, margin: number) =>
	from + margin + unit * (size - 2 * margin);
const layerEdge = 73;
const layerCrest = 74;

function drawn(seed: number) {
	const known = cache.get(seed);
	if (known) return known;
	const list: Chain[] = [];
	for (let index = 0; index < chains; index++) {
		const x = inPlan(
			hashUnit(seed, layerChain, index, 0),
			planMinX,
			planMaxX - planMinX,
			5000,
		);
		const y = inPlan(
			hashUnit(seed, layerChain, index, 1),
			planMinY,
			planHeight,
			5000,
		);
		// A direction from two signed draws, normalised: no cosine, so every engine agrees.
		let dx = hashUnit(seed, layerChain, index, 2) * 2 - 1;
		let dy = hashUnit(seed, layerChain, index, 3) * 2 - 1;
		const length = Math.sqrt(dx * dx + dy * dy) || 1;
		dx /= length;
		dy /= length;
		const half = 2500 + hashUnit(seed, layerChain, index, 4) * 3500;
		// Five points along the spine, each pushed sideways by up to a fifth of the spine: it meanders.
		const points: [number, number][] = [];
		for (let k = 0; k < 5; k++) {
			const along = (k / 4) * 2 - 1;
			const side =
				(hashUnit(seed, layerChain, index, 10 + k) * 2 - 1) * half * 0.4;
			points.push([
				x + dx * half * along - dy * side,
				y + dy * half * along + dx * side,
			]);
		}
		list.push({
			points,
			reach: 1400 + hashUnit(seed, layerChain, index, 5) * 1000,
			crest: 110 + hashUnit(seed, layerChain, index, 6) * 110,
		});
	}
	const bowls: Basin[] = [];
	for (let index = 0; index < basins; index++)
		bowls.push({
			x: inPlan(
				hashUnit(seed, layerBasin, index, 0),
				planMinX,
				planMaxX - planMinX,
				4000,
			),
			y: inPlan(
				hashUnit(seed, layerBasin, index, 1),
				planMinY,
				planHeight,
				4000,
			),
			radius: 2200 + hashUnit(seed, layerBasin, index, 2) * 2200,
			depth: 25 + hashUnit(seed, layerBasin, index, 3) * 25,
		});
	if (cache.size >= 4) cache.delete(cache.keys().next().value as number);
	const built = { chains: list, basins: bowls };
	cache.set(seed, built);
	return built;
}

/** The metres the large relief adds to the ground at a point of the plan frame: raised on a chain, lowered in a basin. */
export function macroRelief(seed: number, x: number, y: number): number {
	const share = fade(x, y);
	if (share <= 0) return 0;
	const { chains: ranges, basins: bowls } = drawn(seed);
	let height = 0;
	for (const [index, chain] of ranges.entries()) {
		// The nearest point of the polyline, and how far along the spine it lies (0 to 1).
		let best = Number.POSITIVE_INFINITY;
		let spine = 0;
		const segments = chain.points.length - 1;
		for (let k = 0; k < segments; k++) {
			const [ax, ay] = chain.points[k] as [number, number];
			const [bx, by] = chain.points[k + 1] as [number, number];
			const dx = bx - ax;
			const dy = by - ay;
			const along = ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy);
			const t = along < 0 ? 0 : along > 1 ? 1 : along;
			const px = ax + t * dx - x;
			const py = ay + t * dy - y;
			const squared = px * px + py * py;
			if (squared < best) {
				best = squared;
				spine = (k + t) / segments;
			}
		}
		// The edge is warped by noise so that it is never a straight line.
		const warp =
			0.7 + 0.6 * simplexNoise(seed, layerEdge + index, x / 900, y / 900);
		const distance = Math.sqrt(best) * warp;
		if (distance >= chain.reach) continue;
		// The crest falls away at both ends and rises and sags along the spine.
		const taper = smoothstep(0, 0.2, spine) * (1 - smoothstep(0.8, 1, spine));
		const swell =
			0.5 + 0.5 * simplexNoise(seed, layerCrest + index, x / 1800, y / 1800);
		const slope = 1 - smoothstep(0, chain.reach, distance);
		height += chain.crest * taper * swell * slope * slope;
	}
	for (const bowl of bowls) {
		const dx = x - bowl.x;
		const dy = y - bowl.y;
		const distance = Math.sqrt(dx * dx + dy * dy);
		if (distance < bowl.radius)
			height -= bowl.depth * (1 - smoothstep(0, bowl.radius, distance));
	}
	return height * share;
}

/**
 * The highest points of each chain of a seed along its spine, where a river may rise: up to two per chain, at
 * least 2 km apart, the higher first. Each is a point and its height in metres.
 */
export function chainSprings(
	seed: number,
): { x: number; y: number; height: number }[] {
	const springs: { x: number; y: number; height: number }[] = [];
	for (const [index, chain] of drawn(seed).chains.entries()) {
		const candidates = chain.points.slice(1, -1).map(([x, y]) => {
			const swell =
				0.5 + 0.5 * simplexNoise(seed, layerCrest + index, x / 1800, y / 1800);
			return { x, y, height: chain.crest * swell };
		});
		candidates.sort((a, b) => b.height - a.height);
		const first = candidates[0];
		if (!first) continue;
		springs.push(first);
		const second = candidates.find(
			(c) => c !== first && Math.hypot(c.x - first.x, c.y - first.y) >= 2000,
		);
		if (second) springs.push(second);
	}
	return springs;
}
