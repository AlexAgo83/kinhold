import { type BiomeProfile, smoothstep } from "./biome-profile";
import { fractalNoise, valueNoise } from "./noise";

/**
 * Thistlewake: the hill country around the ford and the gentle prairie beyond it (docs/design/biomes.md).
 *
 * The baked start square is hills and valleys with a fine eroded texture: about 160 m of relief to the
 * kilometre and a mean slope near 0.25 around the ford, against 30 m and 0.07 on its outer tiles. Without a
 * profile the generator gave a smooth plain there. This profile reproduces the two regimes from the plan
 * alone: the mask is the hilliness, full around the ford and falling to a gentle prairie with the distance,
 * its reach wandering with the seed, and everything below follows from it. Three scales are layered, each in
 * the place its cost belongs: hills and valleys over hundreds of metres in the slow relief (paid once per
 * 32 m lattice point), the folds of the valley sides at tens of metres and the eroded roughness of a few
 * metres per sample.
 */

/** The ford, the centre of the baked start square, in the plan frame. */
const fordX = 1030;
const fordY = 1030;

/** Hash layers of this profile (the coarse field uses 1 to 4, the tile detail 5, the other biomes 6 to 18). */
const layerReach = 20;
const layerHill = 21;
const layerFold = 22;
const layerGrain = 23;

/** The distance from the ford at which the hills start to give way, and at which they have gone, in metres. */
const reachFrom = 1100;
const reachTo = 2300;
/** How far the seed moves the edge of the hill country, in metres, and the wavelength of that wander. */
const reachSwing = 250;
const reachScale = 2600;
/** The hilliness that is left far from the ford: a gentle rolling prairie. */
const prairie = 0.12;

/** Hills and valleys: wavelength and amplitude in metres at full hilliness. */
const hillScale = 1500;
const hillSwing = 300;
/** How fast the hills fade with the hilliness: above 1, the outer prairie keeps little of them. */
const hillReach = 1.6;
/** Folds of the valley sides, and the grain of the eroded ground. */
const foldScale = 60;
const foldSwing = 6;
const grainScale = 6;
const grainSwing = 1.1;
/** How fast the grain fades with the hilliness. */
const grainReach = 1.3;

export const thistlewake: BiomeProfile = {
	id: "thistlewake",

	mask(seed, x, y) {
		const wander =
			(fractalNoise(seed, layerReach, x / reachScale, y / reachScale, 2) -
				0.5) *
			2 *
			reachSwing;
		const dx = x - fordX;
		const dy = y - fordY;
		const distance = Math.sqrt(dx * dx + dy * dy) + wander;
		const hill = 1 - smoothstep(reachFrom, reachTo, distance);
		return prairie + (1 - prairie) * hill;
	},

	relief(seed, x, y, mask) {
		// Ridged noise gives valleys that converge, which is what the drainage of a hill country does.
		const noise = fractalNoise(
			seed,
			layerHill,
			x / hillScale,
			y / hillScale,
			2,
		);
		const ridge = 1 - Math.abs(2 * noise - 1);
		return mask ** hillReach * hillSwing * (ridge - 0.5);
	},

	offset(seed, x, y, _base, mask, relief = 0) {
		// Ridged folds give the valley sides small converging gullies; one octave each keeps the cost of the
		// 2 m samples low.
		const fold = valueNoise(seed, layerFold, x / foldScale, y / foldScale);
		const gullies = (1 - Math.abs(2 * fold - 1) - 0.5) * 2 * foldSwing;
		const grain =
			(valueNoise(seed, layerGrain, x / grainScale, y / grainScale) - 0.5) *
			2 *
			grainSwing;
		return relief + mask * mask * gullies + mask ** grainReach * grain;
	},
};
