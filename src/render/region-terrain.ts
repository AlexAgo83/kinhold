export type TilePosition = { x: number; z: number };
/**
 * The detail tiles of the start square: 512 cells of 2 m each (1024 m), tiles -2 to 3 on both axes, where the
 * baked square lay until M-2067. The generated tiles stream round it and over it; the company arrives near
 * `start` when no place was chosen.
 */
const cells = 512;
const cell = 2;
const first = -2;
const last = 3;
const region = {
	tiles: Array.from({ length: (last - first + 1) ** 2 }, (_, index) => [
		first + (index % (last - first + 1)),
		first + Math.floor(index / (last - first + 1)),
	]) as [number, number][],
	cells,
	cell,
	start: { x: 1030, y: 1030 },
	tileSize: cells * cell,
	regionMin: first * cells * cell,
	regionMax: (last + 1) * cells * cell,
};

export async function loadRegion() {
	return region;
}

export type Region = Awaited<ReturnType<typeof loadRegion>>;
export const detailedStride = 2;

export const clamp = (n: number, min: number, max: number) =>
	Math.max(min, Math.min(max, n));

/** Interpolate the actual mesh triangles, whose shared diagonal runs from top right to bottom left. */
export function sampleSurface(
	x: number,
	z: number,
	cells: number,
	sample: (x: number, z: number) => number,
) {
	const ix = Math.min(cells - 1, Math.max(0, Math.floor(x)));
	const iz = Math.min(cells - 1, Math.max(0, Math.floor(z)));
	const fx = clamp(x - ix, 0, 1);
	const fz = clamp(z - iz, 0, 1);
	const b = sample(ix + 1, iz);
	const c = sample(ix, iz + 1);
	if (fx + fz <= 1) {
		const a = sample(ix, iz);
		return a + fx * (b - a) + fz * (c - a);
	}
	const d = sample(ix + 1, iz + 1);
	return d + (1 - fx) * (c - d) + (1 - fz) * (b - d);
}
