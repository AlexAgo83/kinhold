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
import { fillFractalNoiseGrid } from "./noise";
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
import {
	ravineAt,
	ravineField,
	ravineGridTouches,
	ravineWithin,
} from "./start-drainage";
import {
	carvingValley,
	startBedAt,
	startChannelDepth,
	startRiverDistanceSquared,
	startRiverNear,
	startRiverTouches,
	startValley,
} from "./start-river";
import { biomeIds } from "./world-plan";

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
/** The cut of a ravine or gully, in metres, under which the grain is calmed out on its floor (M-2056). */
const calmCut = 0.6;
/** How much of the grain the floor of a ravine or gully loses. */
const calmShare = 0.6;
/** Beyond this much of the hills kept at every corner of its cell, a sample is out of the start river's reach. */
const searchValley = carvingValley(coarseCell * Math.SQRT2);
const latticeOffset = 2;

export type GeneratedTile = {
	heights: Uint16Array;
	pixels: Uint8Array;
	/**
	 * The rivers' water on a tile a river reaches: every `waterStep` metres, the level of the water surface
	 * in metres and the distance to the river's line, in pairs (NaN level where no river is near).
	 */
	water?: Float32Array;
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
	 * Shapes the Thistlewake ground with its biome profile (M-1951), the start area's since M-2005. `false`
	 * leaves the profile out, the plain generator as it was before: the golden tiles and the profile tool
	 * compare against it. Until M-2067 it also met the baked square's border.
	 */
	startProfile?: boolean;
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
	/**
	 * With the start profile, how much of the Thistlewake hills the valley along the river across the start
	 * square leaves at the lattice points (start-river.ts): below 1 within 320 m of the river.
	 */
	valley?: Float64Array;
	/** With the start profile, the ravines of the seed on their fine grid (start-drainage.ts). */
	ravines?: Float64Array;
	/** Per lattice cell, whether a ravine cuts it: a sample of a cell without one reads no ravine. */
	ravineCells?: Uint8Array;
	/** With the start profile, the start river's bed at the lattice points near it (startBedAt). */
	bed?: Float64Array;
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
	const startProfile = options.startProfile ?? true;
	const lattice = coarseLattice(
		seed,
		tx,
		ty,
		startProfile ? profiles.length : defaultProfileCount,
	);
	options.mark?.("lattice");
	const waters = waterways(seed);
	// A tile with no river or road within reach skips every water test and stays byte for byte what
	// it was before the waterways existed.
	const startRiver =
		startProfile &&
		startRiverTouches(
			seed,
			originX - waterMargin,
			originY - waterMargin,
			originX + tileSize + waterMargin,
			originY + tileSize + waterMargin,
		);
	const wet =
		startRiver ||
		waterwaysTouch(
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
				// heightAt left the cell of this sample located: where every corner of it keeps more of the hills
				// than a point within the reach of its channel (24 m) and a cell diagonal of the sample would, the
				// sample is beyond that reach, so its search is skipped (the bilinear read is a mean of the corners).
				const start =
					startRiver &&
					lattice.bed &&
					bilinear(lattice.valley as Float64Array) <= searchValley
						? startRiverDistanceSquared(seed, x, y)
						: Number.POSITIVE_INFINITY;
				// Its bed, read in the cell located by heightAt.
				const bed =
					start < channelReach * channelReach && lattice.bed
						? bilinear(lattice.bed)
						: 0;
				const outer = riverDistanceSquared(waters, x, y);
				const road = roadDistanceSquared(waters, x, y);
				riverSquared[at] = Math.min(outer, start);
				roadSquared[at] = road;
				height = carve(height, lattice, outer, road, channelDepth);
				// The floor of the river across the start square is laid on its bed (startBedAt), which falls all the
				// way downstream: cut through a swell, raised over a hollow, so no pond is left behind either.

				if (start < channelReach * channelReach)
					height += (bed - height) * falloff(start, channelReach);
				const nearer = Math.min(outer, start);
				if (
					water &&
					nearer < channelReach * channelReach &&
					// Only in the channel: where another river cut the ground, or within half the start river's
					// reach, whose floor is laid on its bed; a dip of the valley floor beside a river holds no water.
					(start <= outer
						? falloff(start, channelReach) > 0.5
						: uncut - height > channelCut) &&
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
					// The start river fills its share of the channel over its bed, shallow at the ford; another river
					// its share below the ground it was cut from. The renderer draws it only where it is over the ground.
					// Another river's water never stands over the ground it was cut from, so it stays between its banks.
					water[index] =
						start <= outer
							? bed + riverFill * startChannelDepth(seed, x, y, channelDepth)
							: Math.min(
									uncut - (1 - riverFill) * channelDepth,
									uncut - channelCut,
								);
					water[index + 1] = Math.sqrt(nearer);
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
			heights[index] = encodeHeight(height, heightRange);
			// Rock and scree take the pebble layer where the ground is steep or high, and altitude wears the meadow.
			const rockSlopeHere = bilinear(lattice.rockSlope);
			const rockAltHere = bilinear(lattice.rockAlt);
			const rock = rockShare(
				rockSlopeHere,
				rockAltHere,
				Math.sqrt(slopeX * slopeX + slopeY * slopeY),
				height,
			);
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
			pixels[index * 4 + 3] = salty ? packSalt(salt.crust, salt.pool) : 255;
		}
	}
	options.mark?.("ground");
	return { heights, pixels, water };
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
	const valley =
		profileCount > defaultProfileCount ? new Float64Array(count) : undefined;
	const ravines =
		valley &&
		ravineGridTouches(
			firstX * coarseCell,
			firstY * coarseCell,
			(firstX + latticeSide) * coarseCell,
			(firstY + latticeSide) * coarseCell,
		)
			? ravineField(seed)
			: undefined;
	const ravineCells = ravines ? new Uint8Array(count) : undefined;
	const bed = valley ? new Float64Array(count) : undefined;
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
			if (valley) valley[index] = startValley(seed, x, y);
			// The start river's bed, wherever a sample of a cell of this point may be within its carving reach.
			if (bed && (valley?.[index] as number) <= searchValley)
				bed[index] = startBedAt(seed, x, y, channelDepth);
			if (ravineCells && ravines)
				ravineCells[index] = ravineWithin(ravines, x, y, coarseCell) ? 1 : 0;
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
						(profileRelief[p] as Float64Array)[index] =
							profile.relief(seed, x, y, mask) *
							// The Thistlewake hills open into a valley along the river across the start
							// square; the grain stays on its floor (M-2033).
							(p === defaultProfileCount ? (valley?.[index] ?? 1) : 1);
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
		valley,
		ravines,
		ravineCells,
		bed,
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
 * The start river seen from (x, y): the distance to its line, the level of its water and the nearest
 * point of its line, in metres. The bed is set once per seed for the channel's full depth, so it is read only here.
 */
export function startWaterAt(
	seed: number,
	x: number,
	y: number,
): { distance: number; level: number; x: number; y: number } {
	const near = startRiverNear(seed, x, y, channelDepth);
	const { distance, bed } = near;
	return {
		distance,
		x: near.x,
		y: near.y,
		level: bed + riverFill * startChannelDepth(seed, x, y, channelDepth),
	};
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
 * The slow ground at a point: the coarse lattice and the Thistlewake relief, without the fine grain, the
 * generic detail or the ravines. What the arrival reads, as it read the smooth field over the baked square.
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
		// The ravines the water carves through the start hills (start-drainage.ts, M-2035), and the gullies
		// between them (erosion.ts, M-2056). The grain is calmed on their floors: a bump of it left a pit there.
		const cut =
			p === defaultProfileCount &&
			lattice.ravines &&
			lattice.ravineCells?.[cellAt]
				? ravineAt(lattice.ravines, x, y)
				: 0;
		// The offset reads no lattice, so the located cell still holds for the next profile.
		height +=
			weight *
			(profile.offset(
				seed,
				x,
				y,
				base,
				mask,
				relief,
				cut > 0 ? 1 - calmShare * smoothstep(0, calmCut, cut) : 1,
			) -
				cut);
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
	lattice: Lattice,
	river: number,
	road: number,
	depth: number,
): number {
	let carved = height;
	if (road < roadReach * roadReach) {
		const base = bilinear(lattice.height);
		carved += (base - carved) * roadBed(road);
	}
	if (river < channelReach * channelReach)
		carved -= depth * falloff(river, channelReach);
	return carved;
}

/** How much of the pebble layer a full salt crust lays, from 0 to 1: the pale layer is what makes the pans white. */
const crustBed = 0.85;
/** How deep the channel of a river is cut below the valley floor, in metres. */
const channelDepth = 5;
/** Metres beyond a tile within which a river or a road can still touch its samples. */
const waterMargin = 72;

function lerp(from: number, to: number, t: number): number {
	return from + (to - from) * t;
}
