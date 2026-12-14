import { lanternfell } from "./biome-lantern";
import { ochreSteps } from "./biome-ochre";
import { type BiomeProfile, smoothstep } from "./biome-profile";
import { poolDepth, saltmeadow } from "./biome-saltmeadow";
import { thistlewake } from "./biome-thistlewake";
import {
	biomeWeightsAt,
	coarseCell,
	coarseHeightAt,
	encodeHeight,
	type HeightRange,
} from "./coarse-field";
import {
	altitudeEarth,
	rockAltStart,
	rockBed,
	rockShare,
	rockSlopeStart,
} from "./ground-rock";
import { seabedEarth, seabedShare, seabedTop } from "./ground-seabed";
import { islandLand, seaLevel } from "./island";
import { fillFractalNoiseGrid, fractalNoise } from "./noise";
import {
	bedReach,
	channelReach,
	falloff,
	type RoadHit,
	riverDistanceSquared,
	roadBed,
	roadDistanceSquared,
	roadHit,
	roadReach,
	waterways,
	waterwaysTouch,
	wideRoadsTouch,
} from "./polylines";
import { gradedHeight, gradeWeight } from "./road-grade";
import { packSalt } from "./salt-ground";
import { nearestRiverPoint } from "./start-river";
import {
	badlandsBand,
	badlandsWeight,
	birchRise,
	birchWeight,
	bogWeight,
	creekWeight,
	darkWeight,
	duneWeight,
	floodWeight,
	mesaWeight,
	oasisWeight,
	reedWeight,
	screeWeight,
	snowWeight,
} from "./sub-biome";
import { biomeIds } from "./world-plan";

/** How far full scree takes the pebble layer: a little more than plain rock (ground-rock.ts), grey loose stone. */
const screeBed = 0.95;
/** How far full bog wears the meadow to dark wet earth. */
const bogEarth = 0.9;
/** How far a grey badlands stripe takes the pebble layer. */
const badGrey = 0.85;
/** How far full mesa top bares the ground to red stone (the pebble layer). */
const mesaBed = 0.75;
/** How far full dune belt takes the pale pebble layer (sand). */
const duneBed = 0.6;
/** The height of one ripple band of the dunes' pale layer, in metres (a triangle wave: no trigonometry in the simulation). */
const duneBand = 1.6;
/** Past these distances from a river's line the reed marsh and the flood meadows are zero (sub-biome.ts): skipped before the work. */
const reedReach = 45;
const floodReach = 90;
/** How far full reed marsh wears the meadow to damp dark earth. */
const reedEarth = 0.8;
/** How far full flood meadow wears the ground to lush meadow. */
const floodMeadow = 0.9;
/** How far a full tidal creek wears the ground to wet mud (the earth layer). */
const creekMud = 0.95;
/** How far full dark pine hollows darken the ground (the earth layer under the trees). */
const darkEarth = 0.3;
/** How far a full oasis brings the green meadow layer back (scrub colour). */
const oasisGreen = 0.85;
/** How far full birch copse wears the meadow toward leaf-litter earth. */
const birchEarth = 0.35;
/**
 * L2 of the procedural Broad: the detail of one 1,024 m tile, a pure function of (seed, tx, ty).
 * Every sample is computed from world coordinates only (the coarse lattice sampled bilinearly plus a
 * global noise lattice), never from the tile's neighbours or from the order tiles are built in, so
 * two neighbouring tiles agree on their shared edge byte for byte with no extra work. Only the exact
 * operations of the determinism kit are used (+ - * /, floor, the kit's hash and noise).
 *
 * Layout: `heights` is `grid * grid` uint16 values and `pixels` is `grid * grid` RGBA bytes, both
 * row-major. Column 0 sits at the tile's west edge (x = tx * 1024) and grows east; row 0 sits at the
 * tile's south edge (y = ty * 1024) and grows north. The colour channels are the weights of the
 * three ground layers the renderer already blends: red meadow, green trodden earth, blue riverbed
 * pebbles. Roads wear the ground to earth and rivers lay pebbles, from the polylines of polylines.ts,
 * and only a tile with a river or a road within reach pays for it. Alpha is 255.
 */
const tileSize = 1024;
const baseSpacing = 2;
/** Samples per side at the full 2 m spacing, the size of every baked tile. */
export const tileGrid = tileSize / baseSpacing + 1;

/** The metres a stored height covers: the same range as the coarse field. */
const heightRange: HeightRange = { min: -160, max: 1400 };

const layerDetail = 5;
/** Wavelength of the coarsest detail octave, in metres; each further octave halves it. */
const detailScale = 128;
const detailOctaves = 4;

/** Amplitude of the fine relief in metres, per biome, in the order of the plan's biome ids. */
const detailAmplitude: readonly number[] = [12, 0.4, 6, 3];
/** How much a biome leans towards bare earth where the ground is level, from 0 to 1. */
const earthLean: readonly number[] = [0.35, 0.6, 0.45, 0.05];

/**
 * The biome profiles that shape the fine ground. Each one adds metres where its biome has weight
 * (see biome-profile.ts); a biome without a profile keeps the plain detail noise.
 */
const profiles: readonly BiomeProfile[] = [
	lanternfell,
	ochreSteps,
	saltmeadow,
	thistlewake,
];
/** Where Thistlewake's profile sits in `profiles`: last, so the lattice can leave it out of the others' loops. */
const defaultProfileCount = profiles.indexOf(thistlewake);
const profileBiome: readonly number[] = profiles.map((profile) =>
	biomeIds.indexOf(profile.id),
);
const saltProfile = profiles.indexOf(saltmeadow);
const lanternProfile = profiles.indexOf(lanternfell);
const ochreProfile = profiles.indexOf(ochreSteps);
const thistleProfile = profiles.indexOf(thistlewake);
/**
 * How fast a slope turns the ground to bare earth (squared slope times this, capped at 1), and the gentler
 * rate of Thistlewake's meadow: with the plain rate the generated start was bare earth on a quarter of its
 * hills where the baked square keeps a meadow, and plants grow on the meadow share (M-2064).
 */
const steepRate = 4;
const thistleSteepRate = 2;
const roadHitSpot: RoadHit = { segment: 0, t: 0, distanceSquared: 0 };

/** Lattice points the tile reads: one beyond each side for the slope margin, plus one for the cell. */
// Two lattice points beyond the tile on each side: the smooth read of the Thistlewake relief takes four
// points across, one more than the bilinear read (M-2033).
const latticeSide = tileSize / coarseCell + 5;
const latticeOffset = 2;

export type GeneratedTile = {
	heights: Uint16Array;
	pixels: Uint8Array;
	/**
	 * The rivers' water on a tile a river reaches: every `waterStep` metres, the level of the water surface
	 * in metres and the distance to the river's line, in pairs (NaN level where no river is near).
	 */
	water?: Float32Array;
	/**
	 * Lanternfell's snow (sub-biome.ts), one byte a sample (0 none, 255 full), in the order of `heights`: only on a
	 * tile where some sample has snow. Kept apart from `pixels`, so a tile without snow is byte for byte what it was.
	 */
	snow?: Uint8Array;
};

/** The spacing of the water levels of a tile, in metres: the step of the renderer's water sheets. */
const waterStep = 8;
/** How much of its channel's depth a river fills: the rest is the bank above the water. */
const riverFill = 0.6;
/** How deep the river must have cut a sample, in metres, for water to stand there. */
const channelCut = 0.2;

/** Options of a generated tile. */
export type TileOptions = {
	/**
	 * Shapes the Thistlewake ground with its biome profile (M-1951), on by default. `false` leaves the profile
	 * out, the plain generator as it was before: the golden tiles and the profile tool compare against it.
	 */
	thistleProfile?: boolean;
	/**
	 * Called as each stage of the tile ends (lattice, heights, ground), so a
	 * measuring tool can time them; the simulation itself reads no clock.
	 */
	mark?: (stage: string) => void;
};

type Lattice = {
	/** How many of the profiles this tile uses. */
	profileCount: number;
	height: Float64Array;
	amplitude: Float64Array;
	lean: Float64Array;
	/** The slope and the height from which rock starts, blended by the biome weights (ground-rock.ts). */
	rockSlope: Float64Array;
	rockAlt: Float64Array;
	/** Per profile: the weight of its biome and the value of its own mask at the lattice points. */
	profileWeight: Float64Array[];
	profileMask: Float64Array[];
	/** Per profile: the value of its slow relief at the lattice points (see biome-profile.ts). */
	profileRelief: Float64Array[];
	/** Per profile: whether its biome has any weight in this tile, so other tiles skip its cost. */
	profileActive: boolean[];
};

/**
 * The generated ground of one tile. `spacing` is the metres between samples (2 for a real tile);
 * a larger power of two gives a coarse copy of the very same field, which is what the fast tests
 * and the seam checks use. The samples of a coarse copy are exactly those of the full tile at the
 * same positions, except the earth weight, which reads its slope over its own spacing.
 */
export function generateTile(
	seed: number,
	tx: number,
	ty: number,
	spacing = baseSpacing,
	options: TileOptions = {},
): GeneratedTile {
	// A margin of one sample on each side must stay inside the lattice: spacings 2, 4, 8 and 16.
	if (spacing < baseSpacing || spacing > 16 || tileSize % spacing !== 0)
		throw new Error(`A tile spacing of ${spacing} m is not supported.`);
	const grid = tileSize / spacing + 1;
	const originX = tx * tileSize;
	const originY = ty * tileSize;
	const profiled = options.thistleProfile ?? true;
	const lattice = coarseLattice(
		seed,
		tx,
		ty,
		profiled ? profiles.length : defaultProfileCount,
	);
	options.mark?.("lattice");
	const waters = waterways(seed);
	// A tile with no river or road within reach skips every water test and stays byte for byte what
	// it was before the waterways existed.
	const wet = waterwaysTouch(
		waters,
		originX - waterMargin,
		originY - waterMargin,
		originX + tileSize + waterMargin,
		originY + tileSize + waterMargin,
	);
	// A road within reach of a Lanternfell tile grades the ground along it (road-grade.ts).
	const graded =
		lattice.profileActive[lanternProfile] === true &&
		wideRoadsTouch(
			waters,
			originX - waterMargin,
			originY - waterMargin,
			originX + tileSize + waterMargin,
			originY + tileSize + waterMargin,
		);
	// One extra ring of heights on every side, so the slope of an edge sample reads its true
	// neighbours in the next tile and the two tiles agree on it.
	const wide = grid + 2;
	const field = new Float64Array(wide * wide);
	// Store the detail noise in the height buffer and replace each sample as its height is built.
	if (lattice.amplitude.some((swing) => swing !== 0))
		fillFractalNoiseGrid(
			field,
			seed,
			layerDetail,
			originX,
			originY,
			spacing,
			wide,
			detailScale,
			detailOctaves,
		);
	// Squared distances to the nearest river and road, kept for the ground colours.
	const riverSquared = wet ? new Float64Array(wide * wide) : undefined;
	const roadSquared = wet ? new Float64Array(wide * wide) : undefined;
	// The water levels, at every `waterStep` metres of the tile (none on the coarse copies of a tile).
	const waterEvery = waterStep / spacing;
	const waterSide = tileSize / waterStep + 1;
	const water =
		wet && Number.isInteger(waterEvery)
			? new Float32Array(waterSide * waterSide * 2).fill(Number.NaN)
			: undefined;
	for (let row = 0; row < wide; row++) {
		const y = originY + (row - 1) * spacing;
		for (let column = 0; column < wide; column++) {
			const x = originX + (column - 1) * spacing;
			const at = row * wide + column;
			let height = heightAt(seed, x, y, tx, ty, lattice, field[at] as number);
			const uncut = height;
			if (riverSquared && roadSquared) {
				const outer = riverDistanceSquared(waters, x, y);
				const road = roadDistanceSquared(waters, x, y);
				riverSquared[at] = outer;
				roadSquared[at] = road;
				// A road lies on the smooth ground under it: the same ground without its fine grain (M-2210).
				const smoothGround =
					road < roadReach * roadReach
						? heightAt(seed, x, y, tx, ty, lattice, 0.5, 0)
						: height;
				height = carve(height, smoothGround, outer, road, channelDepth);
				if (
					water &&
					outer < channelReach * channelReach &&
					// Only in the channel, where the river cut the ground: a dip beside a river holds no water.
					uncut - height > channelCut &&
					row >= 1 &&
					column >= 1 &&
					row <= grid &&
					column <= grid &&
					(row - 1) % waterEvery === 0 &&
					(column - 1) % waterEvery === 0
				) {
					const index =
						(((row - 1) / waterEvery) * waterSide + (column - 1) / waterEvery) *
						2;
					// A river fills its share of the channel below the ground it was cut from, so it stays between
					// its banks; the renderer draws it only where it is over the ground.
					water[index] = Math.min(
						uncut - (1 - riverFill) * channelDepth,
						uncut - channelCut,
					);
					water[index + 1] = Math.sqrt(outer);
				}
			}
			if (graded && roadHit(waters, x, y, roadHitSpot)) {
				const share =
					bilinear(lattice.profileWeight[lanternProfile] as Float64Array) *
					gradeWeight(roadHitSpot.distanceSquared);
				if (share > 0)
					height += (gradedHeight(seed, waters, roadHitSpot) - height) * share;
			}
			field[at] = height;
		}
	}
	if (water) holdUnderBanks(water, waterSide, field, wide, waterEvery);
	options.mark?.("heights");
	const heights = new Uint16Array(grid * grid);
	const pixels = new Uint8Array(grid * grid * 4);
	const salty = lattice.profileActive[saltProfile] === true;
	// Lanternfell's snowy ridges (sub-biome.ts): the fine ground over the coarse ground is the crest that lowers the line.
	const lanternWeights = lattice.profileActive[lanternProfile]
		? (lattice.profileWeight[lanternProfile] as Float64Array)
		: undefined;
	const ochreWeights = lattice.profileActive[ochreProfile]
		? (lattice.profileWeight[ochreProfile] as Float64Array)
		: undefined;
	let snow: Uint8Array | undefined;
	const shore = nearSea(seed, originX, originY);
	const run = spacing * 2;
	// Thistlewake's weight on the lattice: read once where it is the same over the whole tile (the usual case).
	const meadowLattice = lattice.profileActive[thistleProfile]
		? (lattice.profileWeight[thistleProfile] as Float64Array)
		: undefined;
	const meadowEven = !meadowLattice
		? 0
		: meadowLattice.every((weight) => weight === meadowLattice[0])
			? (meadowLattice[0] as number)
			: undefined;
	for (let row = 0; row < grid; row++) {
		const y = originY + row * spacing;
		for (let column = 0; column < grid; column++) {
			const at = (row + 1) * wide + column + 1;
			const height = field[at] as number;
			const slopeX =
				((field[at + 1] as number) - (field[at - 1] as number)) / run;
			const slopeY =
				((field[at + wide] as number) - (field[at - wide] as number)) / run;
			const x = originX + column * spacing;
			locate(x, y, tx, ty);
			const lean = bilinear(lattice.lean);
			const meadowWeight =
				meadowEven ?? bilinear(meadowLattice as Float64Array);
			const rate = steepRate + (thistleSteepRate - steepRate) * meadowWeight;
			const steep = Math.min((slopeX * slopeX + slopeY * slopeY) * rate, 1);
			const earth = Math.min(lean + steep * (1 - lean), 1);
			const index = row * grid + column;
			// A creek's channel is a pool: the shader darkens it like a salt pool (0 outside Saltmeadow's creeks).
			let creekPool = 0;
			// Read once for the sub-biomes below (sub-biome.ts): the slope's length, the ground over its surroundings,
			// the Ochre Steps' and Saltmeadow's weights and the distance to the nearest river.
			const slopeLength = Math.sqrt(slopeX * slopeX + slopeY * slopeY);
			const crestHere = height - bilinear(lattice.height);
			const ochreHere = ochreWeights ? bilinear(ochreWeights) : 0;
			const saltHere = salty
				? bilinear(lattice.profileWeight[saltProfile] as Float64Array)
				: 0;
			const riverDistance = riverSquared
				? Math.sqrt(riverSquared[at] as number)
				: Number.POSITIVE_INFINITY;
			heights[index] = encodeHeight(height, heightRange);
			// Rock and scree take the pebble layer where the ground is steep or high, and altitude wears the meadow.
			const rockSlopeHere = bilinear(lattice.rockSlope);
			const rockAltHere = bilinear(lattice.rockAlt);
			const rock = rockShare(rockSlopeHere, rockAltHere, slopeLength, height);
			let worn = earth + (1 - earth) * altitudeEarth(rockAltHere, height);
			let bed = rock * rockBed;
			// Under the sea the meadow wears to wet earth and the floor turns to sand and gravel (ground-seabed.ts). Only
			// on a shore tile: a hollow inland under the sea level holds no sea water and keeps its ground.
			if (shore && height < seaLevel + seabedTop) {
				worn += (1 - worn) * seabedEarth(height);
				bed = Math.max(bed, seabedShare(height));
			}
			if (salty) {
				// Salt crust shows as the pale pebble layer; the pools keep the earth and are darkened in the shader.
				saltAt(lattice);
				bed = Math.max(bed, salt.crust * crustBed);
			}
			if (riverSquared && roadSquared) {
				const road = roadSquared[at] as number;
				if (road < roadReach * roadReach) worn += (1 - worn) * roadBed(road);
				const river = riverSquared[at] as number;
				if (river < bedReach * bedReach)
					bed = Math.max(bed, falloff(river, bedReach));
			}
			if (lanternWeights) {
				// Lanternfell's snow and scree (sub-biome.ts): scree takes the pebble layer, and snow lies over it.
				const lantern = bilinear(lanternWeights);
				const crest = crestHere;
				const snowHere = snowWeight(seed, x, y, lantern, height, crest);
				const snowByte = Math.floor(snowHere * 255 + 0.5);
				if (snowByte > 0) {
					snow ??= new Uint8Array(grid * grid);
					snow[index] = snowByte;
				}
				const screeHere = screeWeight(lantern, slopeLength, crest, snowHere);
				const screeByte = Math.floor(screeHere * 255 + 0.5);
				if (screeByte > 0) {
					bed = Math.max(bed, screeHere * screeBed);
				}
				const darkHere = darkWeight(lantern, height);
				if (darkHere > 0) worn += (1 - worn) * darkHere * darkEarth;
				const bogHere = bogWeight(
					lantern,
					slopeLength,
					crest,
					Math.max(snowHere, screeHere),
				);
				if (bogHere > 0) {
					worn += (1 - worn) * bogHere * bogEarth;
					bed *= 1 - bogHere;
				}
			}
			if (ochreWeights) {
				// The Ochre Steps' badlands (sub-biome.ts): striped clay, grey and pebbly or ochre and earthy by height band.
				const bad = badlandsWeight(ochreHere, slopeLength);
				const mesa = mesaWeight(ochreHere, slopeLength, crestHere);
				if (riverSquared) {
					const oasis = oasisWeight(ochreHere, riverDistance, crestHere);
					if (oasis > 0) {
						worn *= 1 - oasis * oasisGreen;
						bed *= 1 - oasis;
					}
				}
				if (mesa > 0) {
					worn *= 1 - mesa;
					bed = Math.max(bed, mesa * mesaBed);
				}
				if (bad > 0) {
					if (badlandsBand(height) === 0) bed = Math.max(bed, bad * badGrey);
					else {
						worn += (1 - worn) * bad;
						bed *= 1 - bad;
					}
				}
			}
			if (saltHere > 0) {
				// Saltmeadow's dune belt (sub-biome.ts): pale sand ridges near the sea.
				const dune = duneWeight(saltHere, seed, x, y, height - seaLevel);
				if (riverDistance < reedReach) {
					const reed = reedWeight(saltHere, riverDistance);
					if (reed > 0) {
						worn += (1 - worn) * reed * reedEarth;
						bed *= 1 - reed;
					}
				}
				const creek = creekWeight(saltHere, seed, x, y, height - seaLevel);
				creekPool = creek;
				if (creek > 0) {
					worn += (1 - worn) * creek * creekMud;
					bed *= 1 - creek;
				}
				if (dune > 0) {
					worn *= 1 - dune;
					// Ripples: the pale layer in contour bands of the dune's height, so the ridges read at human height.
					const band = ((height - seaLevel) / duneBand) % 1;
					const ripple = 0.72 + 0.28 * Math.abs(2 * band - 1);
					bed = Math.max(bed, dune * duneBed * ripple);
				}
			}
			if (meadowWeight > 0 && riverDistance < floodReach) {
				// Thistlewake's flood meadows (sub-biome.ts): the meadow layer in full along the river on low ground.
				const flood = floodWeight(meadowWeight, riverDistance, crestHere);
				if (flood > 0) {
					worn *= 1 - flood * floodMeadow;
					bed *= 1 - flood;
				}
			}
			if (meadowWeight > 0 && crestHere > birchRise) {
				// Thistlewake's birch copses (sub-biome.ts): a little leaf-litter earth under the patches.
				const birch = birchWeight(meadowWeight, seed, x, y, crestHere);
				if (birch > 0) worn += (1 - worn) * birch * birchEarth;
			}
			const blue = Math.floor(bed * 255 + 0.5);
			const red = Math.floor((1 - worn) * (1 - bed) * 255 + 0.5);
			pixels[index * 4] = red;
			// Without pebbles the two ground layers keep their own rounding; with them the green layer
			// takes what is left, so the three always sum to the full byte.
			pixels[index * 4 + 1] =
				blue === 0
					? Math.floor(worn * 255 + 0.5)
					: Math.max(255 - blue - red, 0);
			pixels[index * 4 + 2] = blue;
			pixels[index * 4 + 3] = salty
				? packSalt(salt.crust * (1 - creekPool), Math.max(salt.pool, creekPool))
				: 255;
		}
	}
	options.mark?.("ground");
	return {
		heights,
		pixels,
		water,
		...(snow ? { snow } : {}),
	};
}

/**
 * Whether the sea reaches a tile: some point of a 5 x 5 grid over the tile and `seaReach` metres round it is not wholly
 * land (`islandLand`). The shallows start before the land share falls (the ground is under the sea level up to a few
 * hundred metres inside the beach band), and a hollow inland lies kilometres from any such point.
 */
const seaReach = 512;
function nearSea(seed: number, originX: number, originY: number): boolean {
	const span = tileSize + seaReach * 2;
	for (let row = 0; row <= 4; row++)
		for (let column = 0; column <= 4; column++)
			if (
				islandLand(
					seed,
					originX - seaReach + (span * column) / 4,
					originY - seaReach + (span * row) / 4,
				) < 1
			)
				return true;
	return false;
}

/** The coarse heights, detail amplitudes and earth lean at the lattice points the tile reads. */
function coarseLattice(
	seed: number,
	tx: number,
	ty: number,
	profileCount: number,
): Lattice {
	const count = latticeSide * latticeSide;
	const height = new Float64Array(count);
	const amplitude = new Float64Array(count);
	const lean = new Float64Array(count);
	const rockSlope = new Float64Array(count);
	const rockAlt = new Float64Array(count);
	const profileWeight = profiles.map(() => new Float64Array(count));
	const profileMask = profiles.map(() => new Float64Array(count));
	const profileRelief = profiles.map(() => new Float64Array(count));
	const profileActive = profiles.map(() => false);
	const firstX = tx * (tileSize / coarseCell) - latticeOffset;
	const firstY = ty * (tileSize / coarseCell) - latticeOffset;
	// With the Thistlewake profile on, its own relief and grain replace the generic detail there, so the
	// four octaves of detail noise are not paid where Thistlewake is the whole ground (M-2033).
	const profiledBiome =
		profileCount > defaultProfileCount
			? (profileBiome[defaultProfileCount] as number)
			: -1;
	for (let row = 0; row < latticeSide; row++) {
		for (let column = 0; column < latticeSide; column++) {
			const x = (firstX + column) * coarseCell;
			const y = (firstY + row) * coarseCell;
			const weights = biomeWeightsAt(seed, x, y);
			const index = row * latticeSide + column;
			height[index] = coarseHeightAt(seed, x, y, weights);
			let swing = 0;
			let tilt = 0;
			let slopeStart = 0;
			let altStart = 0;
			for (let k = 0; k < 4; k++) {
				slopeStart += (weights[k] as number) * (rockSlopeStart[k] as number);
				altStart += (weights[k] as number) * (rockAltStart[k] as number);
				if (k !== profiledBiome)
					swing += (weights[k] as number) * (detailAmplitude[k] as number);
				tilt += (weights[k] as number) * (earthLean[k] as number);
			}
			amplitude[index] = swing;
			lean[index] = tilt;
			rockSlope[index] = slopeStart;
			rockAlt[index] = altStart;
			for (let p = 0; p < profileCount; p++) {
				const weight = weights[profileBiome[p] as number] as number;
				(profileWeight[p] as Float64Array)[index] = weight;
				// A mask matters only where its biome has weight: skip its cost elsewhere.
				if (weight > 0) {
					profileActive[p] = true;
					const profile = profiles[p] as BiomeProfile;
					const mask = profile.mask(seed, x, y);
					(profileMask[p] as Float64Array)[index] = mask;
					if (profile.relief)
						(profileRelief[p] as Float64Array)[index] = profile.relief(
							seed,
							x,
							y,
							mask,
						);
				}
			}
		}
	}
	return {
		profileCount,
		height,
		amplitude,
		lean,
		rockSlope,
		rockAlt,
		profileWeight,
		profileMask,
		profileRelief,
		profileActive,
	};
}

// The lattice cell of the sample being read and the place in it, from 0 to 1: filled once a sample by
// locate, so every array read for that sample skips the same index arithmetic (M-2033).
let cellAt = 0;
let cellX = 0;
let cellY = 0;

function locate(x: number, y: number, tx: number, ty: number): void {
	const column = Math.floor(x / coarseCell);
	const row = Math.floor(y / coarseCell);
	cellX = (x - column * coarseCell) / coarseCell;
	cellY = (y - row * coarseCell) / coarseCell;
	cellAt =
		(row - (ty * (tileSize / coarseCell) - latticeOffset)) * latticeSide +
		column -
		(tx * (tileSize / coarseCell) - latticeOffset);
}

/**
 * Lowers each water point to the ground of its dry neighbours where it stands over them: a channel along a
 * hollow of the valley floor held its water metres above the dry bank beside it, and the renderer drew a
 * sheet hanging over that bank (M-2056). The points on the tile's edge are left as they are, so the two
 * tiles that share them agree.
 */
function holdUnderBanks(
	water: Float32Array,
	side: number,
	field: Float64Array,
	wide: number,
	every: number,
) {
	const ground = (r: number, c: number) =>
		field[(1 + r * every) * wide + 1 + c * every] as number;
	for (let r = 1; r < side - 1; r++)
		for (let c = 1; c < side - 1; c++) {
			const at = (r * side + c) * 2;
			let level = water[at] as number;
			if (Number.isNaN(level)) continue;
			for (const [dr, dc] of banks) {
				if (!Number.isNaN(water[((r + dr) * side + c + dc) * 2] as number))
					continue;
				level = Math.min(level, ground(r + dr, c + dc));
			}
			water[at] = level;
		}
}

const banks = [
	[0, 1],
	[1, 0],
	[0, -1],
	[-1, 0],
] as const;

/** The bilinear read of one lattice array in the cell `locate` found. */
function bilinear(values: Float64Array): number {
	const at = cellAt;
	const near = lerp(values[at] as number, values[at + 1] as number, cellX);
	const far = lerp(
		values[at + latticeSide] as number,
		values[at + latticeSide + 1] as number,
		cellX,
	);
	return lerp(near, far, cellY);
}

/** Catmull-Rom read of one lattice array in the cell `locate` found: continuous in value and slope across cells. */
function smooth(values: Float64Array): number {
	const t = cellX;
	let at = cellAt - latticeSide;
	const a = catmullRom(
		values[at - 1] as number,
		values[at] as number,
		values[at + 1] as number,
		values[at + 2] as number,
		t,
	);
	at += latticeSide;
	const b = catmullRom(
		values[at - 1] as number,
		values[at] as number,
		values[at + 1] as number,
		values[at + 2] as number,
		t,
	);
	at += latticeSide;
	const c = catmullRom(
		values[at - 1] as number,
		values[at] as number,
		values[at + 1] as number,
		values[at + 2] as number,
		t,
	);
	at += latticeSide;
	const d = catmullRom(
		values[at - 1] as number,
		values[at] as number,
		values[at + 1] as number,
		values[at + 2] as number,
		t,
	);
	return catmullRom(a, b, c, d, cellY);
}

function catmullRom(a: number, b: number, c: number, d: number, t: number) {
	return (
		b +
		0.5 *
			t *
			(c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
	);
}

/**
 * The rivers seen from (x, y), for the start's arrival, loot, sound and swimmers: the distance to the nearest river's
 * line, the nearest point of it and the level of its water there, in metres. The level is the tiles' own: the river's
 * share of the channel below the full ground it was cut from, with the biome relief and the fine grain, as
 * `generateTile` draws it. The coarse field alone stood up to 10 m above the drawn water where a relief lowers the
 * ground, and swimmers rode in the air over the river (M-2242).
 */
export function startWaterAt(
	seed: number,
	x: number,
	y: number,
): { distance: number; level: number; x: number; y: number } {
	const near = nearestRiverPoint(seed, x, y);
	return {
		distance: near.distance,
		x: near.x,
		y: near.y,
		level: Math.min(
			uncutHeight(seed, near.x, near.y) - (1 - riverFill) * channelDepth,
			uncutHeight(seed, near.x, near.y) - channelCut,
		),
	};
}

/** The lattices `uncutHeight` read last, by seed and tile; a few tiles round a swimmer or a listener. */
const uncutLattices = new Map<string, Lattice>();

/** The ground at a point before the waterways cut it: the height `generateTile` starts each sample from. */
function uncutHeight(seed: number, x: number, y: number): number {
	const tx = Math.floor(x / tileSize);
	const ty = Math.floor(y / tileSize);
	const key = `${seed}:${tx}:${ty}`;
	let lattice = uncutLattices.get(key);
	if (!lattice) {
		if (uncutLattices.size >= 16) uncutLattices.clear();
		lattice = coarseLattice(seed, tx, ty, profiles.length);
		uncutLattices.set(key, lattice);
	}
	const detail = lattice.amplitude.some((swing) => swing !== 0)
		? fractalNoise(
				seed,
				layerDetail,
				x / detailScale,
				y / detailScale,
				detailOctaves,
			)
		: 0;
	return heightAt(seed, x, y, tx, ty, lattice, detail);
}

/**
 * The generated ground at any point, before the waterways cut it and without its fine grain: what a new
 * game's arrival reads of the start area (M-2005). It builds the lattice of each tile it is asked about once.
 */
export function generatedGround(seed: number) {
	const lattices = new Map<string, Lattice>();
	return (x: number, y: number) => {
		const tx = Math.floor(x / tileSize);
		const ty = Math.floor(y / tileSize);
		const key = `${tx}:${ty}`;
		let lattice = lattices.get(key);
		if (!lattice) {
			lattice = coarseLattice(seed, tx, ty, profiles.length);
			lattices.set(key, lattice);
		}
		return slowHeightAt(x, y, tx, ty, lattice);
	};
}

/**
 * The slow ground at a point: the coarse lattice and the Thistlewake relief, without the fine grain or the
 * generic detail. What the arrival reads.
 */
function slowHeightAt(
	x: number,
	y: number,
	tx: number,
	ty: number,
	lattice: Lattice,
): number {
	locate(x, y, tx, ty);
	let height = bilinear(lattice.height);
	const p = defaultProfileCount;
	if (p < lattice.profileCount && lattice.profileActive[p])
		height +=
			bilinear(lattice.profileWeight[p] as Float64Array) *
			smooth(lattice.profileRelief[p] as Float64Array);
	return height;
}

function heightAt(
	seed: number,
	x: number,
	y: number,
	tx: number,
	ty: number,
	lattice: Lattice,
	detail: number,
	calm = 1,
): number {
	locate(x, y, tx, ty);
	const base = bilinear(lattice.height);
	const swing = bilinear(lattice.amplitude);
	let height = base;
	if (swing !== 0) height += swing * (detail - 0.5) * 2;
	for (let p = 0; p < lattice.profileCount; p++) {
		if (!lattice.profileActive[p]) continue;
		const weight = bilinear(lattice.profileWeight[p] as Float64Array);
		if (weight <= 0) continue;
		const mask = bilinear(lattice.profileMask[p] as Float64Array);
		const profile = profiles[p] as BiomeProfile;
		const reliefs = lattice.profileRelief[p] as Float64Array;
		// The Thistlewake relief is read with a smooth curve: a bilinear read of its swells drew the facets of
		// the 32 m lattice in the hillshade (M-2033). The other biomes keep their bilinear read.
		const relief = !profile.relief
			? 0
			: p === defaultProfileCount
				? smooth(reliefs)
				: bilinear(reliefs);
		// The offset reads no lattice, so the located cell still holds for the next profile.
		height += weight * profile.offset(seed, x, y, base, mask, relief, calm);
	}
	return height;
}

/** What Saltmeadow does to one sample: the white crust of a pan and the damp edge of a pool, each from 0 to 1. */
const salt = { crust: 0, pool: 0 };

/** Fills `salt` for the located sample of a tile that Saltmeadow reaches. */
function saltAt(lattice: Lattice): void {
	salt.crust = 0;
	salt.pool = 0;
	const weight = bilinear(lattice.profileWeight[saltProfile] as Float64Array);
	if (weight <= 0) return;
	const mask = bilinear(lattice.profileMask[saltProfile] as Float64Array);
	const relief = bilinear(lattice.profileRelief[saltProfile] as Float64Array);
	// A pool is where the slow relief sinks by its depth; the crust is the pan that is not a pool.
	const pool = Math.min(Math.max(-relief / poolDepth, 0), 1);
	salt.crust = weight * mask * (1 - pool);
	salt.pool = weight * pool;
}

/** The cut of the waterways in a height: a river bed sinks it, a road bed levels it to the coarse ground. */
function carve(
	height: number,
	smoothGround: number,
	river: number,
	road: number,
	depth: number,
): number {
	let carved = height;
	// The road bed is levelled to the smooth ground under it, by at most `roadLevel` metres either way: it
	// lies on the land, neither in a trench nor on a causeway. Until M-2210 it was levelled to the coarse
	// lattice, which stands metres over the Thistlewake hollows: the roads rode 8 to 15 m causeways there.
	if (road < roadReach * roadReach) {
		const level = Math.min(
			Math.max(smoothGround - carved, -roadLevel),
			roadLevel,
		);
		carved += level * roadBed(road);
	}
	if (river < channelReach * channelReach)
		carved -= depth * falloff(river, channelReach);
	return carved;
}

/** How much of the pebble layer a full salt crust lays, from 0 to 1: the pale layer is what makes the pans white. */
const crustBed = 0.85;
/** The most a road bed is raised or lowered towards the smooth ground, in metres. */
const roadLevel = 0.5;
/** How deep the channel of a river is cut below the valley floor, in metres. */
const channelDepth = 5;
/** Metres beyond a tile within which a river or a road can still touch its samples. */
const waterMargin = 72;

function lerp(from: number, to: number, t: number): number {
	return from + (to - from) * t;
}
