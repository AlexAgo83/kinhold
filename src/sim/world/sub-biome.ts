import { valueNoise } from "./noise";

/**
 * Sub-biomes (docs/design/sub-biomes.md): a weight inside its biome, from 0 to 1, read like the biome weights. A
 * point's share of a sub-biome is its biome's weight times the sub-biome's own share there, so a sub-biome fades
 * out with its biome at the border and never shows outside it. Pure functions of (seed, position, height): the
 * exact operations of the determinism kit only, no trigonometry.
 *
 * The pilot is Lanternfell's snowy ridges: snow above a snow line that the seed's noise moves a little, and lower
 * on the crests, where the ground stands over its surroundings.
 */

/** The height the snow starts at on even ground, in metres: about the upper fifth of Lanternfell on most seeds. */
export const snowLine = 420;
/** The snow line moves this far up or down across the highland, in slow cells of `lineCell` metres. */
const lineWobble = 30;
const lineCell = 900;
/** The snow thickens from nothing to full over this height, in metres, centred on the line. */
const snowFade = 120;
/** A crest standing this far over its surroundings (the fine relief over the coarse ground) brings the line down by `crestDrop`. */
const crestRise = 6;
const crestDrop = 60;
const snowLayer = 941;

const clamp01 = (value: number) => (value <= 0 ? 0 : value >= 1 ? 1 : value);

/** A smooth step from 0 to 1, without trigonometry. */
const smooth = (value: number) => {
	const t = clamp01(value);
	return t * t * (3 - 2 * t);
};

/**
 * The share of Lanternfell's snowy ridges at a point, from 0 to 1, before the biome weight: `height` is the ground
 * there in metres and `crest` how far it stands over the coarse ground round it (0 where only the coarse ground is known).
 */
export function snowShare(
	seed: number,
	x: number,
	y: number,
	height: number,
	crest = 0,
): number {
	const wobble =
		lineWobble *
		(2 * valueNoise(seed, snowLayer, x / lineCell, y / lineCell) - 1);
	const drop = crestDrop * clamp01(crest / crestRise);
	const line = snowLine + wobble - drop;
	return smooth((height - line) / snowFade + 0.5);
}

/** The snow weight of a point: Lanternfell's weight there times the snow's share. */
export function snowWeight(
	seed: number,
	x: number,
	y: number,
	lantern: number,
	height: number,
	crest = 0,
): number {
	if (lantern <= 0) return 0;
	return lantern * snowShare(seed, x, y, height, crest);
}

/** The slope (rise over run) where scree starts, and the width of the band over which it comes to full, on faces under the crests. */
const screeFrom = 0.45;
const screeBand = 0.25;
/** A crest standing this far over its surroundings holds no scree: it is bare rock or snow, and the stone slides off its flanks. */
const screeCrest = 6;

/**
 * The share of Lanternfell's scree slopes at a point, from 0 to 1, before the biome weight: loose stone on steep
 * faces (`slope` is the ground's rise over run), not on the crest itself (`crest`, as for the snow).
 */
export function screeShare(slope: number, crest = 0): number {
	return (
		smooth((slope - screeFrom) / screeBand) * (1 - smooth(crest / screeCrest))
	);
}

/** The scree weight of a point: Lanternfell's weight there times the scree's share, and snow lies over scree (`snow`, 0 to 1). */
export function screeWeight(
	lantern: number,
	slope: number,
	crest = 0,
	snow = 0,
): number {
	if (lantern <= 0) return 0;
	return lantern * screeShare(slope, crest) * (1 - clamp01(snow));
}

/** A hollow this deep under its surroundings (the fine ground under the coarse ground, in metres) is full bog; the share starts at `bogFrom`. */
const bogFrom = 1;
const bogDepth = 5;
/** Ground steeper than this (rise over run) drains and holds no bog. */
const bogSlope = 0.12;

/**
 * The share of Lanternfell's tarns and peat bog at a point, from 0 to 1, before the biome weight: in hollows of the
 * high ground (`crest` negative, as the snow reads it) on gentle ground (`slope`).
 */
export function bogShare(slope: number, crest = 0): number {
	return smooth((-crest - bogFrom) / bogDepth) * (1 - smooth(slope / bogSlope));
}

/** The bog weight of a point: Lanternfell's weight there times the bog's share; snow and scree take the ground first (`taken`, 0 to 1). */
export function bogWeight(
	lantern: number,
	slope: number,
	crest = 0,
	taken = 0,
): number {
	if (lantern <= 0) return 0;
	return lantern * bogShare(slope, crest) * (1 - clamp01(taken));
}

/** Badlands lie on slopes between these two (rise over run): soft faces, neither flat nor a cliff; the clay is striped every `badStripe` metres of height. */
const badFrom = 0.08;
const badTo = 0.5;
const badStripe = 3;

/** The share of the Ochre Steps' badlands at a point, from 0 to 1, before the biome weight: a band of slopes (`slope`). */
export function badlandsShare(slope: number): number {
	return (
		smooth((slope - badFrom) / 0.12) *
		(1 - smooth((slope - (badTo - 0.15)) / 0.15))
	);
}

/** The badlands weight of a point: the Ochre Steps' weight times the badlands' share. */
export function badlandsWeight(ochre: number, slope: number): number {
	return ochre <= 0 ? 0 : ochre * badlandsShare(slope);
}

/** Which clay band a height lies in: 0 (grey, pebbly) or 1 (ochre, earthy), in stripes of `badStripe` metres. */
export function badlandsBand(height: number): number {
	const phase = height / badStripe;
	return phase - Math.floor(phase) < 0.5 ? 0 : 1;
}

/** Mesa tops: flat ground (under `mesaSlope`, rise over run) that stands level with or over its surroundings. */
const mesaSlope = 0.06;

/** The share of the Ochre Steps' mesa tops at a point, from 0 to 1, before the biome weight: flat ground on the high side (`crest` from -0.5 m up). */
export function mesaShare(slope: number, crest = 0): number {
	return (1 - smooth(slope / mesaSlope)) * smooth((crest + 0.5) / 2);
}

/** The mesa weight of a point: the Ochre Steps' weight times the mesa's share. */
export function mesaWeight(ochre: number, slope: number, crest = 0): number {
	return ochre <= 0 ? 0 : ochre * mesaShare(slope, crest);
}

/** The dune belt: land within `duneReach` metres of height over the sea level, in ridges `duneCell` metres across (long along x, short along y). */
const duneReach = 14;
const duneCell = 36;
const duneLayer = 947;

/**
 * The share of Saltmeadow's dune belt at a point, from 0 to 1, before the biome weight: low land near the sea
 * (`aboveSea` metres over the sea level, from 1 m), pale ridges where the slow noise is high.
 */
export function duneShare(
	seed: number,
	x: number,
	y: number,
	aboveSea: number,
): number {
	const coast =
		smooth((aboveSea - 1) / 2) * (1 - smooth((aboveSea - duneReach + 4) / 4));
	const ridge = smooth(
		(valueNoise(seed, duneLayer, x / (duneCell * 2), y / duneCell) - 0.35) /
			0.3,
	);
	return coast * ridge;
}

/** The dune weight of a point: Saltmeadow's weight times the dune belt's share. */
export function duneWeight(
	salt: number,
	seed: number,
	x: number,
	y: number,
	aboveSea: number,
): number {
	return salt <= 0 ? 0 : salt * duneShare(seed, x, y, aboveSea);
}

/** The reed marsh lies between these distances from a river's line, in metres: damp ground beside the bed, fading out. */
const reedNear = 6;
const reedFar = 45;

/** The share of Saltmeadow's reed marsh at a point, from 0 to 1, before the biome weight: a band along a river (`distance` to its line, metres). */
export function reedShare(distance: number): number {
	return (
		smooth((distance - reedNear) / 6) *
		(1 - smooth((distance - (reedFar - 15)) / 15))
	);
}

/** The reed marsh weight of a point: Saltmeadow's weight times the band's share. */
export function reedWeight(salt: number, distance: number): number {
	return salt <= 0 ? 0 : salt * reedShare(distance);
}

/** The flood meadows lie between these distances from the river's line, in metres, on ground no higher than `floodRise` over its surroundings. */
const floodNear = 8;
const floodFar = 90;
const floodRise = 1.5;

/** The share of Thistlewake's flood meadows at a point, from 0 to 1, before the biome weight: low ground along a river (`distance` to its line, `crest` as the snow reads it). */
export function floodShare(distance: number, crest = 0): number {
	return (
		smooth((distance - floodNear) / 8) *
		(1 - smooth((distance - (floodFar - 30)) / 30)) *
		(1 - smooth((crest - floodRise) / 2))
	);
}

/** The flood meadow weight of a point: Thistlewake's weight times the band's share. */
export function floodWeight(
	meadow: number,
	distance: number,
	crest = 0,
): number {
	return meadow <= 0 ? 0 : meadow * floodShare(distance, crest);
}

/** Tidal creeks: thin lines where a slow noise crosses its middle, on flats within `creekReach` metres of height over the sea level. */
const creekCell = 70;
const creekWidth = 0.035;
const creekReach = 6;
const creekLayer = 953;

/** The share of Saltmeadow's tidal creeks at a point, from 0 to 1, before the biome weight: winding lines across low flats (`aboveSea` metres over the sea level). */
export function creekShare(
	seed: number,
	x: number,
	y: number,
	aboveSea: number,
): number {
	const line =
		1 -
		smooth(
			Math.abs(
				valueNoise(seed, creekLayer, x / creekCell, y / creekCell) - 0.5,
			) / creekWidth,
		);
	return (
		line * (1 - smooth((aboveSea - creekReach + 2) / 2)) * smooth(aboveSea / 1)
	);
}

/** The creek weight of a point: Saltmeadow's weight times the creeks' share. */
export function creekWeight(
	salt: number,
	seed: number,
	x: number,
	y: number,
	aboveSea: number,
): number {
	return salt <= 0 ? 0 : salt * creekShare(seed, x, y, aboveSea);
}

/** Birch copses: patches of a slow noise (cells of `birchCell` metres), on ground standing `birchRise` metres or more over its surroundings (the rolling high ground). */
const birchCell = 160;
export const birchRise = -0.5;
const birchLayer = 959;

/** The share of Thistlewake's birch copses at a point, from 0 to 1, before the biome weight: noise patches on the higher ground (`crest` as the snow reads it). */
export function birchShare(
	seed: number,
	x: number,
	y: number,
	crest = 0,
): number {
	const patch = smooth(
		(valueNoise(seed, birchLayer, x / birchCell, y / birchCell) - 0.55) / 0.15,
	);
	return patch * smooth((crest - birchRise) / 1.5);
}

/** The birch copse weight of a point: Thistlewake's weight times the patches' share. */
export function birchWeight(
	meadow: number,
	seed: number,
	x: number,
	y: number,
	crest = 0,
): number {
	return meadow <= 0 ? 0 : meadow * birchShare(seed, x, y, crest);
}

/** The dry wash oasis lies within `oasisReach` metres of a river's line, on low ground (no more than `oasisRise` over its surroundings). */
const oasisReach = 40;
const oasisRise = 1;

/** The share of the Ochre Steps' dry wash oasis at a point, from 0 to 1, before the biome weight: a band along a river bed on low ground. */
export function oasisShare(distance: number, crest = 0): number {
	return (
		(1 - smooth((distance - (oasisReach - 20)) / 20)) *
		(1 - smooth((crest - oasisRise) / 2))
	);
}

/** The oasis weight of a point: the Ochre Steps' weight times the band's share. */
export function oasisWeight(
	ochre: number,
	distance: number,
	crest = 0,
): number {
	return ochre <= 0 ? 0 : ochre * oasisShare(distance, crest);
}

/** The dark pine hollows lie in the valleys: full below `darkFull` metres, gone by `darkNone`, both under the snow line. */
const darkFull = snowLine - 180;
const darkNone = snowLine - 100;

/** The share of Lanternfell's dark pine hollows at a height, from 0 to 1, before the biome weight: the valleys under the snow line. */
export function darkShare(height: number): number {
	return 1 - smooth((height - darkFull) / (darkNone - darkFull));
}

/** The dark pine weight of a point: Lanternfell's weight times the valleys' share. */
export function darkWeight(lantern: number, height: number): number {
	return lantern <= 0 ? 0 : lantern * darkShare(height);
}

/** In full dark pine hollows the pines grow this many times as thickly. */
const darkPineDensity = 2;

/** The pines' density multiplier at a dark pine weight. */
export const pineDensityOver = (dark: number) =>
	1 + (darkPineDensity - 1) * clamp01(dark);

/** How the snow thins the pines and shrinks them: on full snow a pine grows this share as thickly, and this much smaller. */
const snowPineDensity = 0.35;
const snowPineSize = 0.6;

/** The pines' density multiplier at a snow weight. */
export const pineDensityUnder = (snow: number) =>
	1 - (1 - snowPineDensity) * clamp01(snow);
/** The pines' size multiplier at a snow weight. */
export const pineSizeUnder = (snow: number) =>
	1 - (1 - snowPineSize) * clamp01(snow);
