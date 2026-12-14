import { type BiomeProfile, smoothstep } from "./biome-profile";
import { biomeWeightsAt, coarseHeightAt } from "./coarse-field";
import { fractalNoise } from "./noise";
import { coldLakeOf, placesOf } from "./seed-places";
import { biomeIds } from "./world-plan";

/**
 * Lanternfell: cool highlands of pine slopes and ridges (docs/design/biomes.md).
 *
 * Three things shape the ground on top of the coarse field. Ridges: ridged noise, domain-warped so
 * the crests wind, raises steep pine slopes where the highland band of the mask is strong and leaves
 * plateaus where it is weak. A basin: a round hollow where the plan puts the cold lake, pulled onto
 * one flat bed that the lake fills (`coldLake`). Terraces: around the lantern town the ground is pulled
 * onto short flat treads, as in the Ochre Steps but lower and softer. The lake and the town move
 * with the seed by up to about 300 m, within the kilometre the plan allows.
 */

/** The cold lake and the town of broad-plan.md, where the seed's biome layout puts them (seed-places.ts). */
const town = (seed: number) =>
	placesOf(seed).find((place) => place.id === "lanternfell") ?? {
		x: 3062,
		y: 12288,
	};

/** Hash layers of this profile (the coarse field uses 1 to 4, the tile detail 5, Ochre 6 to 9). */
const layerShift = 10;
const layerBand = 11;
const layerWarp = 12;
const layerRidge = 13;

/** How far the seed moves the lake and the town, in metres. */
const anchorShift = 300;

/** Wavelength of the highland band in metres; the band is the mask. */
const bandScale = 3000;
const bandFrom = 0.35;
const bandTo = 0.65;

/** Ridge noise: wavelength, how far a point is warped, and the band of the crest that is raised. */
const ridgeScale = 700;
const warpScale = 1600;
const warpSwing = 220;
const crestFrom = 0.55;
const crestTo = 0.95;
/** The height of a crest above its foot, and the broad sink between ridges, in metres. */
const crestHeight = 200;
const footSink = 8;

/** The lake basin: the radius of its flat bed and of its outer rim, and its depth, in metres. */
const bedRadius = 380;
const rimRadius = 900;
const basinDepth = 42;

/** The terraces: the radius of full effect and of the fade, the tread spacing and the cliff band. */
const townRadius = 520;
const townFade = 700;
const treadHeight = 6;
const cliffFrom = 0.45;
const cliffTo = 0.55;

export const lanternfell: BiomeProfile = {
	id: "lanternfell",

	mask(seed, x, y) {
		return smoothstep(
			bandFrom,
			bandTo,
			fractalNoise(seed, layerBand, x / bandScale, y / bandScale, 2),
		);
	},

	offset(seed, x, y, base, mask) {
		const [lakeX, lakeY] = coldLakeOf(seed);
		const lakeDx = x - (lakeX + anchorShift * shift(seed, 0));
		const lakeDy = y - (lakeY + anchorShift * shift(seed, 1));
		const hollow =
			1 -
			smoothstep(
				bedRadius * bedRadius,
				rimRadius * rimRadius,
				lakeDx * lakeDx + lakeDy * lakeDy,
			);
		const { x: townX, y: townY } = town(seed);
		const townDx = x - (townX + anchorShift * shift(seed, 2));
		const townDy = y - (townY + anchorShift * shift(seed, 3));
		const tame =
			1 -
			smoothstep(
				townRadius * townRadius,
				townFade * townFade,
				townDx * townDx + townDy * townDy,
			);
		// Ridges rise only where the lake and the town leave the ground alone.
		const calm = (1 - hollow) * (1 - tame);
		let offset = 0;
		if (calm * mask > 0) {
			const wx =
				x +
				(fractalNoise(seed, layerWarp, x / warpScale, y / warpScale, 1) - 0.5) *
					2 *
					warpSwing;
			const wy =
				y +
				(fractalNoise(seed, layerWarp, y / warpScale + 97, x / warpScale, 1) -
					0.5) *
					2 *
					warpSwing;
			const noise = fractalNoise(
				seed,
				layerRidge,
				wx / ridgeScale,
				wy / ridgeScale,
				2,
			);
			const ridge = 1 - Math.abs(2 * noise - 1);
			offset =
				calm *
				mask *
				(crestHeight * smoothstep(crestFrom, crestTo, ridge) - footSink);
		}
		// The basin pulls the ground onto one flat bed, so the lake it holds has an even depth.
		if (hollow > 0) offset += hollow * (coldLake(seed).bed - base);
		// A moraine: where a seed lays the lake on a slope (M-2245), the ground on the downhill side falls under the
		// level just past the shore, where the water is not drawn. It is raised there to `moraineRise` over the
		// level, and the lift fades out over `moraineFade` metres.
		const reachSquared = lakeDx * lakeDx + lakeDy * lakeDy;
		const lake = coldLake(seed);
		const inner = lake.radius - moraineIn;
		const outer = lake.radius + moraineHold + moraineFade;
		if (reachSquared > inner * inner && reachSquared < outer * outer) {
			const short = lake.level + moraineRise - (base + offset);
			if (short > 0)
				offset +=
					short *
					smoothstep(inner * inner, lake.radius * lake.radius, reachSquared) *
					(1 -
						smoothstep(
							(lake.radius + moraineHold) * (lake.radius + moraineHold),
							outer * outer,
							reachSquared,
						));
		}
		if (tame > 0) {
			const steps = base / treadHeight;
			const tread = Math.floor(steps);
			// Inside the town the risers are cliffs; in the fade ring around it they spread over the whole tread, so
			// the weak pull that reaches a massif slope leaves a gentle wave and not a scarp every few metres.
			const cliff = smoothstep(
				cliffFrom * tame,
				1 - (1 - cliffTo) * tame,
				steps - tread,
			);
			offset += tame * (treadHeight * (tread + cliff) - base);
		}
		return offset;
	},
};

/**
 * The moraine round the cold lake: it rises over `moraineIn` metres inside the shore, holds `moraineRise` metres
 * over the level out to `moraineHold` past the shore, and fades over `moraineFade` metres.
 */
const moraineIn = 60;
const moraineRise = 1.5;
const moraineHold = 220;
const moraineFade = 300;

/** Where the cold lake's shore may reach, as a share of the basin hollow, and its margin below the lowest shore. */
const shoreHollow = 0.45;
const shoreMargin = 3;

/** Sixteen directions round a circle (cos and sin of k * 22.5 degrees), since the kit has no trigonometry. */
const ring = [
	[1, 0],
	[0.92388, 0.382683],
	[Math.SQRT1_2, Math.SQRT1_2],
	[0.382683, 0.92388],
	[0, 1],
	[-0.382683, 0.92388],
	[-Math.SQRT1_2, Math.SQRT1_2],
	[-0.92388, 0.382683],
	[-1, 0],
	[-0.92388, -0.382683],
	[-Math.SQRT1_2, -Math.SQRT1_2],
	[-0.382683, -0.92388],
	[0, -1],
	[0.382683, -0.92388],
	[Math.SQRT1_2, -Math.SQRT1_2],
	[0.92388, -0.382683],
] as const;

/**
 * The cold lake of a world: its centre, the radius within which its water may lie and the level of its
 * flat surface. The coarse ground under the basin is not level, so the basin pulls it onto one flat bed
 * `basinDepth` below the lowest coarse ground of the shore circle (where the hollow falls to
 * `shoreHollow`), and the water fills it up to that lowest shore, less a margin for the fine relief: the
 * water never stands above its shore, and outside `radius` it is never drawn (biome-lantern.scenario.test.ts).
 */
export function coldLake(seed: number): ColdLake {
	const known = lakes.get(seed);
	if (known) return known;
	const [lakeX, lakeY] = coldLakeOf(seed);
	const x = lakeX + anchorShift * shift(seed, 0);
	const y = lakeY + anchorShift * shift(seed, 1);
	const lantern = biomeIds.indexOf("lanternfell");
	// Where the hollow falls to `shoreHollow`, solved on the squared smoothstep of the basin.
	const t = shoreT(1 - shoreHollow);
	const radius = Math.sqrt(
		bedRadius * bedRadius + t * (rimRadius * rimRadius - bedRadius * bedRadius),
	);
	const shores = ring.map(([dx, dy]) => {
		const px = x + dx * radius;
		const py = y + dy * radius;
		const weights = biomeWeightsAt(seed, px, py);
		return {
			base: coarseHeightAt(seed, px, py, weights),
			share: weights[lantern] as number,
		};
	});
	// The bed lies `basinDepth` below the lowest coarse ground of the shore circle.
	const bed = Math.min(...shores.map((shore) => shore.base)) - basinDepth;
	let level = Number.POSITIVE_INFINITY;
	for (const { base, share } of shores) {
		// At the shore the ground is part way down to the bed, and the ridges there lose part of their foot.
		const shore =
			base +
			share * (shoreHollow * (bed - base) - (1 - shoreHollow) * footSink);
		level = Math.min(level, shore - shoreMargin);
	}
	const lake = { x, y, radius, bed, level };
	lakes.set(seed, lake);
	return lake;
}

type ColdLake = {
	x: number;
	y: number;
	radius: number;
	bed: number;
	level: number;
};
/** Each world's lake, worked out once: every Lanternfell sample near the basin reads its bed. */
const lakes = new Map<number, ColdLake>();

/** The fraction t in [0, 1] where t * t * (3 - 2 * t) equals `value`, by bisection (exact operations only). */
function shoreT(value: number): number {
	let low = 0;
	let high = 1;
	for (let i = 0; i < 40; i++) {
		const mid = (low + high) / 2;
		if (mid * mid * (3 - 2 * mid) < value) low = mid;
		else high = mid;
	}
	return (low + high) / 2;
}

/** A seed-dependent shift in [-1, 1) for one anchor coordinate. */
function shift(seed: number, which: number): number {
	return (
		(fractalNoise(seed, layerShift, which * 3.7 + 0.5, which * 1.3 + 0.5, 1) -
			0.5) *
		2
	);
}
