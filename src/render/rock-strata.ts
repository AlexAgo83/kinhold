/**
 * Rock in layers. The ground blends three textures (meadow, earth, pebbles) and the generated tiles send rock
 * as pebble weight (ground-rock.ts), so a cliff is one flat grey. A cliff is read as stone by its beds: here
 * the rock weight is split between the earth layer and the pebble layer by altitude, in bands a few metres
 * thick, so the face shows dark earthy courses between pale stone ones. The bands are a pure function of the
 * height, so they stay level across tiles and along the whole cliff, and they tilt with a slow wave so they
 * do not read as contour lines. Where there is no rock the weights do not change.
 */

/** Thickness of one course and of the fine courses, in metres. */
export const courseThickness = 3.4;
const fineThickness = 0.9;
/** Rock weight under which the ground is left alone. */
const rockFloor = 0.12;

function smooth(edge0: number, edge1: number, value: number) {
	const t = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)));
	return t * t * (3 - 2 * t);
}

/** 0 for an earthy course, 1 for a stone one, from the height and the ground position. */
export function course(height: number, x: number, z: number) {
	const tilt =
		0.55 * Math.sin(x * 0.011 + z * 0.007) +
		0.3 * Math.sin(z * 0.023 - x * 0.013);
	const lift = height + tilt;
	const coarse = (lift / courseThickness) % 1;
	const fine = (lift / fineThickness) % 1;
	const wide =
		smooth(0.15, 0.3, (coarse + 1) % 1) - smooth(0.62, 0.78, (coarse + 1) % 1);
	const thin = 0.5 + 0.5 * Math.sin(fine * 2 * Math.PI);
	return Math.min(1, Math.max(0, 0.7 * wide + 0.3 * thin));
}

/** The meadow, earth and pebble weights with the rock part split into courses by altitude. */
export function strata(
	weights: [number, number, number],
	height: number,
	x: number,
	z: number,
): [number, number, number] {
	const [meadow, earth, pebble] = weights;
	if (pebble < rockFloor) return weights;
	const share = smooth(rockFloor, 0.6, pebble);
	const stone = course(height, x, z);
	// Dark courses move up to 55 % of the rock weight to the earth layer; pale ones keep it all.
	const moved = pebble * share * 0.55 * (1 - stone);
	return [meadow, earth + moved, pebble - moved];
}
