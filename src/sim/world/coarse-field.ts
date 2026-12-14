import { foothillFade, ringOf, ringWeights } from "./biome-layout";
import { smoothstep } from "./biome-profile";
import { thistlewake, thistlewakeRelief } from "./biome-thistlewake";
import { seaLevel, withSea } from "./island";
import { macroRelief } from "./macro-relief";
import { fractalNoise } from "./noise";
import {
	anyCell,
	falloff,
	joinTargets,
	type RoadHit,
	riverDistanceSquared,
	riverHit,
	riverHitWithin,
	riverReach,
	riverSegments,
	useRiverRelief,
	useSeededRivers,
	valleyReach,
	waterways,
} from "./polylines";
import { seededRivers } from "./river-sources";
import { coldLakeOf } from "./seed-places";
import {
	type BiomeId,
	biomeIds,
	biomePolygons,
	insidePolygon,
	planMaxX,
	planMinX,
	planMinY,
	polygonEdgeDistanceSquared,
} from "./world-plan";

/**
 * L1 of the procedural Broad: a coarse field of heights and biome weights for the whole plan frame,
 * 1,025 x 1,025 samples at 32 m, computed from the seed with the exact operations of the
 * determinism kit only. The rivers cut a shallow valley into it (see polylines.ts); the roads are
 * too narrow for a 32 m lattice and are cut into the tiles only.
 */
export const coarseCell = 32;
export const coarseSide = (planMaxX - planMinX) / coarseCell + 1;

/** How far the noise may move a biome outline, in metres (the plan allows about 1 km). */
export const outlineShift = 1000;
/** The width over which a biome fades into its neighbours, in metres. */
const fadeWidth = 768;
const fadeSquared = fadeWidth * fadeWidth;

/** The metres a stored height covers, the range the baked region.json also uses. */
export type HeightRange = { min: number; max: number };

const layerShiftX = 1;
const layerShiftY = 2;
const layerRelief = 3;
const layerDetail = 4;

/** The biome weights of a point, in the order of `biomeIds`; they sum to 1. */
export function biomeWeightsAt(
	seed: number,
	x: number,
	y: number,
): [number, number, number, number] {
	// The seed's own layout of the biomes (docs/design/biome-layout.md, M-2245).
	return ringWeights(ringOf(seed), x, y);
}

/** The height in metres of one biome's ground at a point. */
function biomeHeight(id: BiomeId, relief: number, detail: number): number {
	switch (id) {
		case "lanternfell":
			return 100 + 1250 * relief * relief + 30 * detail;
		case "saltmeadow":
			return -5 + 12 * relief;
		case "ochre-steps": {
			const steps = relief * 5;
			const floor = Math.floor(steps);
			const fraction = steps - floor;
			return (
				20 +
				52 * (floor + fraction * fraction * (3 - 2 * fraction)) +
				10 * detail
			);
		}
		default:
			return 30 + 90 * relief + 20 * detail;
	}
}

/**
 * The generated height of the coarse field at a point of the plan frame, in metres: the ground with its
 * valleys and gorge (`groundHeightAt`), cut or filled to the bed of any river near it (`riverBeds`).
 */
export function coarseHeightAt(
	seed: number,
	x: number,
	y: number,
	weights = biomeWeightsAt(seed, x, y),
): number {
	const height = groundHeightAt(seed, x, y, weights);
	if (nearLake(seed, x, y)) return height;
	const waters = waterways(seed);
	if (!riverHit(waters, x, y, nearHit)) return height;
	const share = riverBedShare(nearHit.distanceSquared);
	if (share <= 0) return height;
	const beds = riverBeds(seed);
	const bed =
		(beds.start[nearHit.segment] as number) +
		((beds.end[nearHit.segment] as number) -
			(beds.start[nearHit.segment] as number)) *
			nearHit.t;
	return height + (bed - height) * share;
}

/**
 * The cold lake sits by the Great river (biome-lantern.ts: its basin holds its water up to its lowest
 * shore), so the bed is not laid within `lakeClear` metres of where it may stand: a river cutting its shore
 * would let the lake run out. The lake itself takes the river in.
 */
const lakeClear = 1500;
export function nearLake(seed: number, x: number, y: number): boolean {
	const [lakeX, lakeY] = coldLakeOf(seed);
	const dx = x - lakeX;
	const dy = y - lakeY;
	return dx * dx + dy * dy < lakeClear * lakeClear;
}

const nearHit: RoadHit = { segment: 0, t: 0, distanceSquared: 0 };

/** How much of the river's bed a point takes: all of it on the floor of the channel, none past its walls. */
function riverBedShare(distanceSquared: number): number {
	if (distanceSquared >= bedEdge * bedEdge) return 0;
	return 1 - smoothstep(bedFloor, bedEdge, Math.sqrt(distanceSquared));
}

/** The floor of a river's corridor and where its walls end, in metres either side of the line. */
const bedFloor = 30;
const bedEdge = 96;
/** The least a river falls per metre of its course, so that no stretch of bed is quite flat. */
const bedFall = 0.0004;

/** The beds per segment (the height at its start and at its end), and where each line's divide lies. */
type RiverBeds = {
	start: Float64Array;
	end: Float64Array;
	/** Per line, the first segment and the node (0 for the start of its first segment) of its divide. */
	lines: { first: number; count: number; divide: number }[];
};
const bedCache = new Map<number, RiverBeds>();

/**
 * The bed of every river, per segment. A river must fall from its source to its mouth, but the plan draws
 * each line from one end to the other across whatever the relief is, so a line's source is taken where its
 * ground is highest, its divide: from there the bed follows the ground of the river's own line while that
 * falls, and keeps falling by `bedFall` per metre where the ground rises, in both directions. A river
 * never climbs a hill: it cuts through the small ones (a gorge), and the routing (river-route.ts) has
 * already led it round the big ones.
 */
export function riverBeds(seed: number): RiverBeds {
	const known = bedCache.get(seed);
	if (known) return known;
	const segments = riverSegments(waterways(seed));
	const count = segments.length / 4;
	const start = new Float64Array(count);
	const end = new Float64Array(count);
	const lines: RiverBeds["lines"] = [];
	const ground = (x: number, y: number) =>
		groundHeightAt(seed, x, y, biomeWeightsAt(seed, x, y));
	let first = 0;
	while (first < count) {
		let last = first;
		while (
			last + 1 < count &&
			segments[(last + 1) * 4] === segments[last * 4 + 2] &&
			segments[(last + 1) * 4 + 1] === segments[last * 4 + 3]
		)
			last++;
		const nodes = last - first + 2;
		const heights = new Float64Array(nodes);
		const gaps = new Float64Array(nodes);
		for (let n = 0; n < nodes; n++) {
			const k = Math.min(first + n, last);
			const at = n === nodes - 1 ? k * 4 + 2 : k * 4;
			heights[n] = ground(segments[at] as number, segments[at + 1] as number);
			if (n > 0) {
				const j = first + n - 1;
				const dx =
					(segments[j * 4 + 2] as number) - (segments[j * 4] as number);
				const dy =
					(segments[j * 4 + 3] as number) - (segments[j * 4 + 1] as number);
				gaps[n] = Math.sqrt(dx * dx + dy * dy);
			}
		}
		let divide = 0;
		for (let n = 1; n < nodes; n++)
			if ((heights[n] as number) > (heights[divide] as number)) divide = n;
		const bed = new Float64Array(nodes);
		bed[divide] = heights[divide] as number;
		for (let n = divide + 1; n < nodes; n++)
			bed[n] = Math.min(
				(bed[n - 1] as number) - bedFall * (gaps[n] as number),
				heights[n] as number,
			);
		for (let n = divide - 1; n >= 0; n--)
			bed[n] = Math.min(
				(bed[n + 1] as number) - bedFall * (gaps[n + 1] as number),
				heights[n] as number,
			);
		for (let k = first; k <= last; k++) {
			start[k] = bed[k - first] as number;
			end[k] = bed[k - first + 1] as number;
		}
		lines.push({ first, count: last - first + 1, divide });
		first = last + 1;
	}
	if (bedCache.size >= 4)
		bedCache.delete(bedCache.keys().next().value as number);
	const built = { start, end, lines };
	bedCache.set(seed, built);
	return built;
}

/** The ground of the coarse field at a point with no river in it: what the rivers are routed over. */
function reliefHeightAt(
	seed: number,
	x: number,
	y: number,
	weights: readonly number[],
): number {
	const relief = fractalNoise(seed, layerRelief, x / 6144, y / 6144, 5);
	const detail = fractalNoise(seed, layerDetail, x / 1536, y / 1536, 3);
	// The heights blend the biomes over the foothills' width, wider than the colours: a mountain edge is a slope.
	const blend = ringWeights(ringOf(seed), x, y, foothillFade);
	let height = 0;
	for (let index = 0; index < biomeIds.length; index++)
		height +=
			(blend[index] as number) *
			biomeHeight(biomeIds[index] as BiomeId, relief, detail);
	return withSea(seed, x, y, aboveSea(height + macroRelief(seed, x, y)));
}

/**
 * Inland ground never sinks under `inlandFloor`: with the biomes moved by the seed (M-2245), the low Saltmeadow
 * can lie over a hollow of the macro relief, which would go under the sea level and flood. The floor is met
 * smoothly over `floorBlend` metres either side, so it reads as a flat salt plain, not a cut.
 */
const inlandFloor = seaLevel + 4;
const floorBlend = 4;
function aboveSea(height: number): number {
	if (height >= inlandFloor + floorBlend) return height;
	if (height <= inlandFloor - floorBlend) return inlandFloor;
	const over = height - inlandFloor + floorBlend;
	return inlandFloor + (over * over) / (4 * floorBlend);
}

useRiverRelief((seed, x, y) =>
	reliefHeightAt(seed, x, y, biomeWeightsAt(seed, x, y)),
);
useSeededRivers((seed) =>
	seededRivers(
		seed,
		(x, y) => reliefHeightAt(seed, x, y, biomeWeightsAt(seed, x, y)),
		joinTargets,
	),
);

/** The ground of the coarse field at a point, before any river bed is laid. */
function groundHeightAt(
	seed: number,
	x: number,
	y: number,
	weights: [number, number, number, number],
): number {
	let height = reliefHeightAt(seed, x, y, weights);
	const river = riverDistanceSquared(waterways(seed), x, y);
	if (river < riverReach * riverReach) {
		height -= valleyDepth * falloff(river, valleyReach);
		height = cutGorge(height, river, y, weights[ochreIndex] as number);
	}
	return height;
}

/**
 * How much of the gorge floor a point is on, from 0 beyond its walls to 1 on its floor (the river's
 * own share of the cut, without the Ochre weight): the Ochre Steps profile lays no mesa steps there,
 * so the river does not climb them.
 */
export function gorgeShare(seed: number, x: number, y: number): number {
	if (y >= gorgeStartY) return 0;
	const river = riverDistanceSquared(waterways(seed), x, y);
	if (river >= gorgeEdge * gorgeEdge) return 0;
	return 1 - smoothstep(gorgeFloor, gorgeEdge, Math.sqrt(river));
}

/** Where the Ochre Steps sit in the biome weights. */
const ochreIndex = biomeIds.indexOf("ochre-steps");

/**
 * The gorge of the Great river through the Ochre Steps (broad-plan.md: "where the river sinks into a
 * gorge", M-2001). The mesas rise 60 to 100 m above the level the river enters them at, so instead of
 * climbing them the river keeps a bed that only falls downstream: it starts at `gorgeTop` metres where
 * the river comes south of `gorgeStartY` and falls `gorgeFall` metres per metre southwards, the way the
 * river runs there. Ground above the bed is cut down to it on a floor `gorgeFloor` metres either side of
 * the river, with walls out to `gorgeEdge`; ground below it is left as it is. The cut comes in with the
 * Ochre weight, full from a weight of `gorgeBlend`, so it fades at the edge of the biome.
 */
function cutGorge(
	height: number,
	riverSquared: number,
	y: number,
	ochre: number,
): number {
	if (ochre <= 0 || y >= gorgeStartY) return height;
	const bed = gorgeTop - gorgeFall * (gorgeStartY - y);
	if (height <= bed) return height;
	const share =
		smoothstep(0, gorgeBlend, ochre) *
		(1 - smoothstep(gorgeFloor, gorgeEdge, Math.sqrt(riverSquared)));
	return height - (height - bed) * share;
}

/** How deep the valley of a river sinks below the surrounding ground at the coarse scale, in metres. */
const valleyDepth = 6;
const gorgeStartY = -5000;
const gorgeTop = 78;
const gorgeFall = 0.003;
const gorgeFloor = 30;
const gorgeEdge = 96;
const gorgeBlend = 0.3;

export function encodeHeight(height: number, range: HeightRange): number {
	const value = Math.floor(
		((height - range.min) / (range.max - range.min)) * 65535 + 0.5,
	);
	return value < 0 ? 0 : Math.min(value, 65535);
}

/** The metres a stored height covers: a little wider than the baked region's range. */
const generatedHeightRange: HeightRange = { min: -160, max: 1400 };

export type CoarseField = {
	seed: number;
	/** The metres the stored heights cover, so a reader needs no other source to decode them. */
	range: HeightRange;
	/** Where the first sample sits, the spacing of the samples and the side covered, in metres. */
	minX: number;
	minY: number;
	cell: number;
	extent: number;
	/** 1 for the full 32 m field, 4 for the 128 m grid the distant mesh draws. */
	stride: number;
	side: number;
	heights: Uint16Array;
	/** Four weights per sample (`biomeIds` order), each a byte, summing to about 255. */
	weights: Uint8Array;
};

export function generateCoarseField(
	seed: number,
	stride = 1,
	range: HeightRange = generatedHeightRange,
): CoarseField {
	const side = (coarseSide - 1) / stride + 1;
	const heights = new Uint16Array(side * side);
	const weights = new Uint8Array(side * side * 4);
	for (let row = 0; row < side; row++) {
		for (let column = 0; column < side; column++) {
			const x = planMinX + column * coarseCell * stride;
			const y = planMinY + row * coarseCell * stride;
			const index = row * side + column;
			const blend = biomeWeightsAt(seed, x, y);
			const own = coarseHeightAt(seed, x, y, blend);
			const height =
				stride > 1 ? horizonHeightAt(seed, x, y, stride, own, blend) : own;
			heights[index] = encodeHeight(height, range);
			for (let k = 0; k < 4; k++)
				weights[index * 4 + k] = Math.floor((blend[k] as number) * 255 + 0.5);
		}
	}
	return {
		seed,
		range,
		minX: planMinX,
		minY: planMinY,
		cell: coarseCell * stride,
		extent: planMaxX - planMinX,
		stride,
		side,
		heights,
		weights,
	};
}

const thistlewakeIndex = biomeIds.indexOf("thistlewake");

/**
 * A sample of a field coarser than 32 m, the distant horizon's: the coarse ground, with the slow hills of
 * Thistlewake the tiles carry there (M-2005), held under the Ochre gorge.
 */
export function horizonHeightAt(
	seed: number,
	x: number,
	y: number,
	stride: number,
	own = coarseHeightAt(seed, x, y),
	blend: readonly number[] = biomeWeightsAt(seed, x, y),
): number {
	const hills = blend[thistlewakeIndex] as number;
	// The whole slow relief, swells included: with the hills alone the horizon stayed up to 16 m under the
	// swells' crests (M-2049).
	const height =
		hills > 0
			? own +
				hills * thistlewakeRelief(seed, x, y, thistlewake.mask(seed, x, y))
			: own;
	return underGorge(seed, x, y, stride, height, blend);
}

/**
 * A sample of a field coarser than 32 m near the Ochre gorge (M-2001). The gorge is narrower than such a
 * field's cells, so a sample beside it stands above its floor and the distant mesh drawn from the field
 * would cover the gorge. Within reach of the river, the sample is held at most at the gorge bed one cell
 * further south: the bed falls southwards, so that is the lowest the floor goes within the sample's cells.
 */
function underGorge(
	seed: number,
	x: number,
	y: number,
	stride: number,
	startHeight: number,
	blend: readonly number[],
): number {
	let height = startHeight;
	const cell = coarseCell * stride;
	const reach = cell * 1.5 + gorgeEdge;
	height = underRiverBed(seed, x, y, reach, height);
	if (y - cell >= gorgeStartY || (blend[ochreIndex] as number) <= 0)
		return height;
	const waters = waterways(seed);
	if (!anyCell(waters.rivers, x - reach, y - reach, x + reach, y + reach))
		return height;
	if (riverDistanceSquared(waters, x, y) >= reach * reach) return height;
	return Math.min(height, gorgeTop - gorgeFall * (gorgeStartY - (y - cell)));
}

/**
 * A horizon sample within `reach` of a river is held at most at the lowest bed of the nearest segment: the
 * bed is narrower than a distant cell, and a sample beside it would otherwise cover the river's corridor.
 */
function underRiverBed(
	seed: number,
	x: number,
	y: number,
	reach: number,
	height: number,
): number {
	if (nearLake(seed, x, y)) return height;
	if (!riverHitWithin(waterways(seed), x, y, reach, nearHit)) return height;
	const beds = riverBeds(seed);
	const segments = riverSegments(waterways(seed));
	const count = segments.length / 4;
	// The segments are shorter than a distant cell since the rivers meander (polylines.ts `sway`): the
	// lowest bed is read over the nearest segment and up to `bedSpan` joined segments on either side.
	let low = Math.min(
		height,
		beds.start[nearHit.segment] as number,
		beds.end[nearHit.segment] as number,
	);
	for (
		let k = nearHit.segment + 1;
		k < count &&
		k <= nearHit.segment + bedSpan &&
		segments[k * 4] === segments[k * 4 - 2] &&
		segments[k * 4 + 1] === segments[k * 4 - 1];
		k++
	)
		low = Math.min(low, beds.end[k] as number);
	for (
		let k = nearHit.segment - 1;
		k >= 0 &&
		k >= nearHit.segment - bedSpan &&
		segments[k * 4 + 2] === segments[k * 4 + 4] &&
		segments[k * 4 + 3] === segments[k * 4 + 5];
		k--
	)
		low = Math.min(low, beds.start[k] as number);
	return low;
}

/** How many joined river segments on either side of the nearest one a distant sample's bed is read over. */
const bedSpan = 3;
