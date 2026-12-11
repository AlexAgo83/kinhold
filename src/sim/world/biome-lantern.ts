import { type BiomeProfile, smoothstep } from "./biome-profile";
import { fractalNoise } from "./noise";

/**
 * Lanternfell: cool highlands of pine slopes and ridges (docs/design/biomes.md).
 *
 * Three things shape the ground on top of the coarse field. Ridges: ridged noise, domain-warped so
 * the crests wind, raises steep pine slopes where the highland band of the mask is strong and leaves
 * plateaus where it is weak. A basin: a round hollow where the plan puts the cold lake, deep enough
 * for a lake bed that water can fill later. Terraces: around the lantern town the ground is pulled
 * onto short flat treads, as in the Ochre Steps but lower and softer. The lake and the town move
 * with the seed by up to about 300 m, within the kilometre the plan allows.
 */

/** The cold lake and the town of broad-plan.md and the plan's places. */
const lakeX = 2048;
const lakeY = 13825;
const townX = 3062;
const townY = 12288;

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
		const lakeDx = x - (lakeX + anchorShift * shift(seed, 0));
		const lakeDy = y - (lakeY + anchorShift * shift(seed, 1));
		const hollow =
			1 -
			smoothstep(
				bedRadius * bedRadius,
				rimRadius * rimRadius,
				lakeDx * lakeDx + lakeDy * lakeDy,
			);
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
		offset -= hollow * basinDepth;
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

/** A seed-dependent shift in [-1, 1) for one anchor coordinate. */
function shift(seed: number, which: number): number {
	return (
		(fractalNoise(seed, layerShift, which * 3.7 + 0.5, which * 1.3 + 0.5, 1) -
			0.5) *
		2
	);
}
