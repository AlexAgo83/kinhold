import { type BiomeProfile, smoothstep } from "./biome-profile";
import { fractalNoise } from "./noise";
import { placesOf } from "./seed-places";

/**
 * Saltmeadow: white salt flats, glare and shallow brackish pools (docs/design/biomes.md).
 *
 * Four things shape the ground on top of the coarse field. Pans: where the pan band of the mask is
 * strong the ground is dead level apart from a crust, a network of fine cracks a few centimetres
 * deep that breaks the glare into polygons. Pools: round hollows of a few tens of centimetres with
 * a flat bed, so a later water pass can fill them to one level. Dunes: where the band is weak, at the
 * edge towards the neighbouring biomes, low ridges of salt and silt a few metres high. The lagoon:
 * one wider and deeper hollow beside the salt post, which moves with the seed by up to about 300 m,
 * within the kilometre the plan allows.
 */

/** The salt post and its lagoon, where the seed's biome layout puts the post (seed-places.ts, M-2245). */
const saltPost = (seed: number) =>
	placesOf(seed).find((place) => place.id === "salt-post") ?? {
		x: 14336,
		y: -2575,
	};

/** Hash layers of this profile (the coarse field uses 1 to 4, the tile detail 5, Ochre 6 to 9, Lanternfell 10 to 13). */
const layerShift = 14;
const layerBand = 15;
const layerCrack = 16;
const layerPool = 17;
const layerDune = 18;

/** How far the seed moves the lagoon, in metres. */
const anchorShift = 300;

/** Wavelength of the pan band in metres; the band is the mask. */
const bandScale = 2800;
const bandFrom = 0.3;
const bandTo = 0.6;

/** Cracks: wavelength of the network, the band of the ridge that is cut, and the depth in metres. */
const crackScale = 6;
const crackFrom = 0.82;
const crackTo = 0.97;
const crackDepth = 0.04;

/** Pools: wavelength, the band of the noise that is hollowed, and the depth of the flat bed in metres. */
const poolScale = 320;
const poolFrom = 0.64;
const poolTo = 0.72;
export const poolDepth = 0.45;

/** Dunes: wavelengths along the two axes (long ridges, oriented with the prevailing wind), band and height. */
const duneAlong = 420;
const duneAcross = 130;
const duneFrom = 0.45;
const duneTo = 0.95;
const duneHeight = 3.2;

/** The lagoon: the radius of its flat bed and of its outer rim, and its depth, in metres. */
const bedRadius = 150;
const rimRadius = 420;
const lagoonDepth = 1.4;

export const saltmeadow: BiomeProfile = {
	id: "saltmeadow",

	mask(seed, x, y) {
		return smoothstep(
			bandFrom,
			bandTo,
			fractalNoise(seed, layerBand, x / bandScale, y / bandScale, 2),
		);
	},

	relief(seed, x, y, mask) {
		// Pools and dunes vary over 100 m or more: the tile reads them back from the 32 m lattice.
		let relief = 0;
		if (mask > 0) {
			const pool = smoothstep(
				poolFrom,
				poolTo,
				fractalNoise(seed, layerPool, x / poolScale, y / poolScale, 1),
			);
			relief -= mask * pool * poolDepth;
		}
		if (mask < 1) {
			// Dunes: long ridges where the pans give way to the neighbouring ground.
			const wave = fractalNoise(
				seed,
				layerDune,
				x / duneAlong + y / duneAcross,
				y / duneAlong - x / duneAcross,
				1,
			);
			relief +=
				(1 - mask) *
				duneHeight *
				smoothstep(duneFrom, duneTo, 1 - Math.abs(2 * wave - 1));
		}
		return relief;
	},

	offset(seed, x, y, _base, mask, relief = 0) {
		// The anchor moves by at most anchorShift: far from the lagoon the seed shift is not needed.
		const reach = rimRadius + anchorShift;
		let hollow = 0;
		const { x: lagoonX, y: lagoonY } = saltPost(seed);
		if (Math.abs(x - lagoonX) < reach && Math.abs(y - lagoonY) < reach) {
			const lagoonDx = x - (lagoonX + anchorShift * shift(seed, 0));
			const lagoonDy = y - (lagoonY + anchorShift * shift(seed, 1));
			hollow =
				1 -
				smoothstep(
					bedRadius * bedRadius,
					rimRadius * rimRadius,
					lagoonDx * lagoonDx + lagoonDy * lagoonDy,
				);
		}
		const calm = 1 - hollow;
		let offset = calm * relief - hollow * lagoonDepth;
		if (mask > 0) {
			// Pans: a flat crust cut by a network of cracks.
			const crack =
				1 -
				Math.abs(
					2 *
						fractalNoise(seed, layerCrack, x / crackScale, y / crackScale, 1) -
						1,
				);
			offset -=
				calm * mask * crackDepth * smoothstep(crackFrom, crackTo, crack);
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
