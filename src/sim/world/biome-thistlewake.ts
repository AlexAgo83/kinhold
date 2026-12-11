import { type BiomeProfile, smoothstep } from "./biome-profile";
import { fractalNoise, valueNoise } from "./noise";

/**
 * Thistlewake: the hill country around the ford and the gentle prairie beyond it (docs/design/biomes.md).
 *
 * The baked start square is hills and valleys with a fine eroded texture: about 160 m of relief to the
 * kilometre and a mean slope near 0.25 around the ford, against 30 m and 0.07 on its outer tiles. Without a
 * profile the generator gave a smooth plain there. This profile reproduces the two regimes from the plan
 * alone: the mask is the hilliness, full around the ford and falling to a gentle prairie with the distance,
 * its reach wandering with the seed, and everything below follows from it. Hills and valleys over hundreds of
 * metres and the swells of the prairie go in the slow relief (paid once per 32 m lattice point); the eroded
 * roughness of a few metres is the only noise paid per sample. Tuned in M-1999 against the baked square
 * (docs/design/world-generation.md, "Thistlewake profile").
 */

/** The ford, the centre of the baked start square, in the plan frame. */
const fordX = 1030;
const fordY = 1030;

/** Hash layers of this profile (the coarse field uses 1 to 4, the tile detail 5, the other biomes 6 to 18). */
const layerReach = 20;
const layerHill = 21;
const layerGrain = 23;
const layerSwell = 24;
const layerMid = 25;
const layerRavine = 26;

/** The distance from the ford at which the hills start to give way, and at which they have gone, in metres. */
const reachFrom = 900;
const reachTo = 1600;
/** How far the seed moves the edge of the hill country, in metres, and the wavelength of that wander. */
const reachSwing = 60;
const reachScale = 2600;
/** The hilliness that is left far from the ford: a gentle rolling prairie. */
const prairie = 0.22;

/** Hills and valleys: wavelength and amplitude in metres at full hilliness. */
const hillScale = 1500;
const hillSwing = 330;
/** How fast the hills fade with the hilliness: above 1, the outer prairie keeps little of them. */
const hillReach = 1.6;
/** The middle scale the generic detail used to give, now paid on the lattice: wavelength and amplitude in metres. */
const midScale = 200;
const midSwing = 4;
/**
 * Ravines: narrow channels cut along the middle isoline of one noise, which branches and joins as the
 * isolines of a noise do. Wavelength, depth in metres at full hilliness, and the share of the noise around the
 * isoline the channel takes (its width).
 */
const ravineScale = 300;
const ravineDepth = 4;
const ravineWidth = 0.15;
/** The cosine and sine of the turn of the ravine axes (0.65 rad). */
const ravineCos = 0.7960837985490559;
const ravineSin = 0.6051864057360395;
/** How round the floor of a crease is: a sharp V shows as steps between the 32 m lattice points. */
const creaseSoftness = 0.06;
/** The swells of the prairie, where the hills have gone: wavelength and amplitude in metres. */
const swellScale = 220;
const swellSwing = 16;
/** The grain of the eroded ground; it fades as the hilliness to the power 1.5. */
const grainScale = 4.6;
const grainSwing = 0.75;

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
		// Creased noise: the valley floors follow the middle isoline of the noise, a connected line, so water
		// finds a way out instead of pooling in the round hollows a ridged noise leaves (M-1999: the drainage went
		// from 0.2 to 0.4 of the baked network to 0.6 to 1.2).
		const noise = fractalNoise(
			seed,
			layerHill,
			x / hillScale,
			y / hillScale,
			2,
		);
		const centred = 2 * noise - 1;
		const crease = Math.sqrt(
			centred * centred + creaseSoftness * creaseSoftness,
		);
		const swell =
			(fractalNoise(seed, layerSwell, x / swellScale, y / swellScale, 2) -
				0.5) *
			2 *
			swellSwing;
		const mid =
			(fractalNoise(seed, layerMid, x / midScale, y / midScale, 2) - 0.5) *
			2 *
			midSwing;
		return (
			mask ** hillReach * hillSwing * (crease - 0.5) + (1 - mask) * swell + mid
		);
	},

	offset(seed, x, y, _base, mask, relief = 0) {
		// One octave keeps the cost of the 2 m samples low. The 60 m gullies this used to add left a hollow in
		// every fold, which cut the drainage to a fifth of the baked one: they are gone (M-1999).
		const grain =
			(valueNoise(seed, layerGrain, x / grainScale, y / grainScale) - 0.5) *
			2 *
			grainSwing;
		// mask to the power 1.5, without the cost of a general power per sample.
		// Read on axes turned by 0.65 rad, so the channels run every way instead of drawing the
		// rounded squares of a value noise along its own grid; one octave keeps the cost to one noise call.
		const u = (x * ravineCos - y * ravineSin) / ravineScale;
		const v = (x * ravineSin + y * ravineCos) / ravineScale;
		const cut =
			Math.abs(2 * valueNoise(seed, layerRavine, u, v) - 1) / ravineWidth;
		const ravine = cut < 1 ? (1 - cut) * (1 - cut) * ravineDepth * mask : 0;
		return relief + mask * Math.sqrt(mask) * grain - ravine;
	},
};
