export type TilePosition = { x: number; z: number };
type RegionMetadata = {
	tiles: [number, number][];
	cells: number;
	cell: number;
	min: number;
	max: number;
	start: { x: number; y: number };
	world: {
		height: string;
		colour: string;
		origin: number;
		cells: number;
		cell: number;
		stride: number;
		inset: number;
	};
	river: [number, number, number][];
};

export async function loadRegion() {
	const url = new URL(
		"../../assets/region/thistlewake/region.json",
		import.meta.url,
	);
	const response = await fetch(url);
	if (!response.ok) throw new Error("Could not load the region metadata");
	const metadata: RegionMetadata = await response.json();
	const tileSize = metadata.cells * metadata.cell;
	return {
		...metadata,
		tileSize,
		regionMin: Math.min(...metadata.tiles.flat()) * tileSize,
		regionMax: (Math.max(...metadata.tiles.flat()) + 1) * tileSize,
		decodeHeight: (value: number) =>
			metadata.min + value * ((metadata.max - metadata.min) / 65535),
	};
}

export type Region = Awaited<ReturnType<typeof loadRegion>>;
export const detailedStride = 2;

export function regionAsset(file: string) {
	const name = file.slice(0, -4);
	if (file.endsWith(".bin"))
		return new URL(
			`../../assets/region/thistlewake/${name}.bin`,
			import.meta.url,
		).href;
	return new URL(`../../assets/region/thistlewake/${name}.png`, import.meta.url)
		.href;
}

export const clamp = (n: number, min: number, max: number) =>
	Math.max(min, Math.min(max, n));

export async function fetchRegionAsset(name: string, signal?: AbortSignal) {
	const response = await fetch(regionAsset(name), { signal });
	if (!response.ok) throw new Error(`Could not load region asset ${name}`);
	return response;
}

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
