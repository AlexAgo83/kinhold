import { smoothstep } from "./biome-profile";
import { hashUnit } from "./hash";
import { fade } from "./polylines";
import { planMaxX, planMinX, planMinY } from "./world-plan";

/**
 * The large relief of a world, drawn from its seed: a few mountain chains and a few basins laid over the
 * coarse field (docs/design/world-geography.md). The plan fixes where the biomes lie; this gives each world
 * its own ranges to cross and its own bowls to fill, and the rivers (river-route.ts) are routed round the
 * chains and gather in the basins. It fades to nothing on the start square and over 2 km round it, like the
 * rest of what the seed moves, and uses only the exact operations of the determinism kit (no exp, sin or
 * cos: the chains are segments and the falloffs are smoothsteps).
 */
const chains = 4;
const basins = 4;
const layerChain = 71;
const layerBasin = 72;

/** One mountain chain: a segment, how far its slopes reach on either side and how high its crest stands. */
type Chain = {
	ax: number;
	ay: number;
	bx: number;
	by: number;
	reach: number;
	crest: number;
};
/** One basin: a centre, its radius and how deep its floor lies below the ground round it. */
type Basin = { x: number; y: number; radius: number; depth: number };

const cache = new Map<number, { chains: Chain[]; basins: Basin[] }>();

const planHeight = 32768;
const inPlan = (unit: number, from: number, size: number, margin: number) =>
	from + margin + unit * (size - 2 * margin);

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
		list.push({
			ax: x - dx * half,
			ay: y - dy * half,
			bx: x + dx * half,
			by: y + dy * half,
			reach: 700 + hashUnit(seed, layerChain, index, 5) * 700,
			crest: 90 + hashUnit(seed, layerChain, index, 6) * 90,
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
	for (const chain of ranges) {
		const dx = chain.bx - chain.ax;
		const dy = chain.by - chain.ay;
		const along =
			((x - chain.ax) * dx + (y - chain.ay) * dy) / (dx * dx + dy * dy);
		const t = along < 0 ? 0 : along > 1 ? 1 : along;
		const px = chain.ax + t * dx - x;
		const py = chain.ay + t * dy - y;
		const distance = Math.sqrt(px * px + py * py);
		if (distance >= chain.reach) continue;
		// The crest falls away at both ends of the chain, so it is a spine and not a wall.
		const taper = smoothstep(0, 0.15, t) * (1 - smoothstep(0.85, 1, t));
		height += chain.crest * taper * (1 - smoothstep(0, chain.reach, distance));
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
