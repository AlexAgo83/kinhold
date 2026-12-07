/** Fixed seed: the same clouds on every frame and every reload. */
const seed = 1_337;

/** A stable pseudo-random value in [0, 1) for an integer lattice point. */
function lattice(x: number, y: number, z: number) {
	let h = (x * 374_761_393 + y * 668_265_263 + z * 2_147_483_647 + seed) | 0;
	h = Math.imul(h ^ (h >>> 13), 1_274_126_177);
	h ^= h >>> 16;
	return (h >>> 0) / 4_294_967_296;
}

const fade = (t: number) => t * t * (3 - 2 * t);

/** Smooth value noise in 3D, in [0, 1). */
function noise(x: number, y: number, z: number) {
	const [ix, iy, iz] = [Math.floor(x), Math.floor(y), Math.floor(z)];
	const [fx, fy, fz] = [fade(x - ix), fade(y - iy), fade(z - iz)];
	const mix = (a: number, b: number, t: number) => a + (b - a) * t;
	const corner = (dx: number, dy: number, dz: number) =>
		lattice(ix + dx, iy + dy, iz + dz);
	return mix(
		mix(
			mix(corner(0, 0, 0), corner(1, 0, 0), fx),
			mix(corner(0, 1, 0), corner(1, 1, 0), fx),
			fy,
		),
		mix(
			mix(corner(0, 0, 1), corner(1, 0, 1), fx),
			mix(corner(0, 1, 1), corner(1, 1, 1), fx),
			fy,
		),
		fz,
	);
}

const smooth = (from: number, to: number, x: number) =>
	fade(Math.max(0, Math.min(1, (x - from) / (to - from))));

/**
 * How cloudy the sky is toward a direction (azimuth and elevation in radians), from 0 (clear) to 1:
 * soft drifting banks, thinning toward the horizon where the haze takes over.
 */
export function cloudCover(azimuth: number, elevation: number) {
	if (elevation <= 0) return 0;
	const x = Math.cos(elevation) * Math.cos(azimuth);
	const y = Math.sin(elevation);
	const z = Math.cos(elevation) * Math.sin(azimuth);
	let sum = 0;
	let weight = 0;
	for (const [scale, part] of [
		[2.2, 0.55],
		[4.7, 0.3],
		[9.8, 0.15],
	] as const) {
		sum += noise(x * scale + 11, y * scale * 1.6, z * scale - 7) * part;
		weight += part;
	}
	return smooth(0.48, 0.72, sum / weight) * smooth(0.02, 0.2, y) * 0.85;
}

/** The dome's rings and segments: soft clouds need few vertices. */
export const domeRings = 24;
export const domeSegments = 96;

/** Positions on a unit dome (y up) and the cover at each, ring by ring from the horizon up. */
export function domeVertices() {
	const positions: number[] = [];
	const covers: number[] = [];
	const indices: number[] = [];
	for (let ring = 0; ring <= domeRings; ring++) {
		const elevation = (ring / domeRings) * (Math.PI / 2);
		for (let segment = 0; segment <= domeSegments; segment++) {
			const azimuth = (segment / domeSegments) * Math.PI * 2;
			positions.push(
				Math.cos(elevation) * Math.cos(azimuth),
				Math.sin(elevation),
				Math.cos(elevation) * Math.sin(azimuth),
			);
			covers.push(cloudCover(azimuth, elevation));
			if (ring < domeRings && segment < domeSegments) {
				const at = ring * (domeSegments + 1) + segment;
				const above = at + domeSegments + 1;
				indices.push(at, above, at + 1, at + 1, above, above + 1);
			}
		}
	}
	return { positions, covers, indices };
}
