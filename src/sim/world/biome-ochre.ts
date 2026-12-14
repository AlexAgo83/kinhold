import { type BiomeProfile, smoothstep } from "./biome-profile";
import { coarseHeightAt, gorgeShare } from "./coarse-field";
import { followBiome } from "./follow-biome";
import { fractalNoise } from "./noise";
import {
	insidePolygon,
	type Point,
	polygonEdgeDistanceSquared,
} from "./world-plan";

/**
 * The Ochre Steps: terraced canyons under dry heat (docs/design/biomes.md).
 *
 * Two things shape the ground on top of the coarse field. Mesas: the height is pulled onto flat
 * treads joined by short cliffs, so the land rises in steps. Ravines: inside the two ravine fields
 * of broad-plan.md, narrow slots are cut along the ridges of a noise, deep enough to read as
 * canyons from the mesa tops. The outlines of the fields move with the seed by up to about 600 m,
 * within the kilometre the plan allows.
 */

/** The two ravine fields of broad-plan.md, corners in order. */
const ravineFields: readonly (readonly Point[])[] = [
	[
		[6144, -10220],
		[10240, -9206],
		[11254, -13302],
		[7158, -14356],
	],
	[
		[-6144, -9206],
		[-2048, -8699],
		[-1034, -13302],
		[-5130, -14356],
	],
];

const movedFields = new Map<number, readonly (readonly Point[])[]>();

/**
 * The ravine fields of a seed (M-2245): each is carried, without turning, to where its middle lies in the seed's biome
 * layout (`followBiome`), so the ravines stay in the Ochre Steps wherever they are.
 */
export function ravineFieldsOf(seed: number): readonly (readonly Point[])[] {
	const known = movedFields.get(seed);
	if (known) return known;
	const moved = ravineFields.map((field) => {
		let cx = 0;
		let cy = 0;
		for (const [x, y] of field) {
			cx += x / field.length;
			cy += y / field.length;
		}
		const [mx, my] = followBiome(seed, cx, cy, 1800);
		return field.map(([x, y]): Point => [x + mx - cx, y + my - cy]);
	});
	if (movedFields.size >= 64) movedFields.clear();
	movedFields.set(seed, moved);
	return moved;
}

/** Hash layers of this profile (the coarse field uses 1 to 4, the tile detail 5). */
const layerShiftX = 6;
const layerShiftY = 7;
const layerRavine = 8;
const layerMesa = 9;

/** How far the seed moves a ravine outline, in metres. */
const outlineShift = 600;
/** The width over which a ravine fades in from the edge of its field, in metres. */
const fadeWidth = 256;
const fadeSquared = fadeWidth * fadeWidth;

/** The ground level of the lowest mesa tread and the height of one step, in metres. */
const treadFloor = 20;
const stepHeight = 26;
/** Where in a step the cliff begins and ends, as fractions of the step. */
const cliffFrom = 0.38;
const cliffTo = 0.62;

/** Wavelength of the mesa noise in metres, and how far it lifts or lowers the height before stepping. */
const mesaScale = 900;
const mesaSwing = 22;

/** Wavelength of the ravine noise in metres, and the ridge band that is cut. */
const ravineScale = 640;
const slotFrom = 0.8;
const slotTo = 0.93;
/** How deep the slots go at the heart of a field, and the broad floor sink around them. */
const slotDepth = 128;
const floorSink = 10;

/** The coarse slope (rise over run) from which the steps fade, and the one at which they are gone. */
const steepFrom = 0.35;
const steepTo = 0.7;
/** Half the span the coarse slope is read over, in metres: under the 32 m lattice cell, so a wall is not averaged away. */
const slopeReach = 12;

/** How much the steps give way to the steep coarse ground at a point, from 0 to 1. */
function steepShare(seed: number, x: number, y: number): number {
	const dx =
		coarseHeightAt(seed, x + slopeReach, y) -
		coarseHeightAt(seed, x - slopeReach, y);
	const dy =
		coarseHeightAt(seed, x, y + slopeReach) -
		coarseHeightAt(seed, x, y - slopeReach);
	const slope = Math.sqrt(dx * dx + dy * dy) / (2 * slopeReach);
	return smoothstep(steepFrom, steepTo, slope);
}

export const ochreSteps: BiomeProfile = {
	id: "ochre-steps",

	mask(seed, x, y) {
		const wx =
			x +
			(fractalNoise(seed, layerShiftX, x / 4096, y / 4096, 3) - 0.5) *
				2 *
				outlineShift;
		const wy =
			y +
			(fractalNoise(seed, layerShiftY, x / 4096, y / 4096, 3) - 0.5) *
				2 *
				outlineShift;
		let best = 0;
		for (const field of ravineFieldsOf(seed)) {
			if (!insidePolygon(wx, wy, field)) continue;
			const near = Math.min(
				polygonEdgeDistanceSquared(wx, wy, field) / fadeSquared,
				1,
			);
			if (near > best) best = near;
		}
		return best;
	},

	// The share of the river's gorge floor at the lattice points (coarse-field.ts): the steps and the
	// slots give way on it, so the river keeps the bed the coarse field cut for it (M-2001). They give way on
	// steep coarse ground too (M-2249): there a 26 m step rises over a few metres, narrower than the ground mesh,
	// and the stacked risers came out as a zigzag of teeth down the gorge's walls.
	relief(seed, x, y) {
		const gorge = gorgeShare(seed, x, y);
		return gorge >= 1 ? 1 : Math.max(gorge, steepShare(seed, x, y));
	},

	offset(seed, x, y, base, mask, gorge = 0) {
		// The steps follow the contours of a slow noise, so a tread appears even where the coarse
		// field is nearly level.
		const lift =
			(fractalNoise(seed, layerMesa, x / mesaScale, y / mesaScale, 3) - 0.5) *
			2 *
			mesaSwing;
		const steps = (base + lift - treadFloor) / stepHeight;
		const tread = Math.floor(steps);
		const cliff = smoothstep(cliffFrom, cliffTo, steps - tread);
		let offset = treadFloor + stepHeight * (tread + cliff) - base;
		if (mask > 0) {
			const noise = fractalNoise(
				seed,
				layerRavine,
				x / ravineScale,
				y / ravineScale,
				2,
			);
			const ridge = 1 - Math.abs(2 * noise - 1);
			offset -=
				mask * (floorSink + slotDepth * smoothstep(slotFrom, slotTo, ridge));
		}
		return offset * (1 - gorge);
	},
};
