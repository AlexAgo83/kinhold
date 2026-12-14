import type { BiomeLooks } from "../sim/world/biome-look";
import type { Dressing } from "../sim/world/dressing";
import type { Region, TilePosition } from "./region-terrain";
import type { StillWater } from "./region-water";

/** The ground of one generated tile, in the same layout as a baked tile once decoded. */
/** The generated start area, as the simulation works it out (src/sim/world/start-river.ts). */
export type StartArea = {
	/** The generated ground before the waterways cut it, in metres. */
	ground(x: number, y: number): number;
	/** The distance to the start river's line, in metres. */
	river(x: number, y: number): number;
	/**
	 * The same distance, exact up to `nearRiver` metres and `nearRiver` beyond: cheap enough for every vertex of
	 * the ground and every plant, which never look further.
	 */
	near(x: number, y: number): number;
	/** The level of the start river's water at a point, in metres; minus infinity where it is not drawn. */
	water(x: number, y: number): number;
	/** The point of the river nearest (x, y), at its water's level: where it is heard from. */
	sound(x: number, y: number): readonly [number, number, number];
	/** The nearest point of the river past the ford's shallows: browser tests swim there. */
	deep: { x: number; y: number };
	/** The generated start site of the seed (start-site.ts): a new game's company arrives round it. */
	site: { x: number; y: number };
};

type GeneratedGround = {
	heights: ArrayBuffer;
	pixels: ArrayBuffer;
	/** The rivers' water: level and distance to the river's line in pairs, every 8 m (tile-field.ts). */
	water?: ArrayBuffer;
	/** Lanternfell's snow, one byte a sample, only on a tile that has some (tile-field.ts, sub-biome.ts). */
	snow?: ArrayBuffer;
};

/**
 * Tiles the app generates instead of fetching (the generator lives in the simulation layer, which
 * the renderer may only import as types, so the app hands it in).
 */
export type GeneratedTiles = {
	/** Which tiles to generate, given the start square's. */
	around(
		square: readonly (readonly [number, number])[],
	): readonly (readonly [number, number])[];
	/** The metres a stored generated height covers. */
	range: { min: number; max: number };
	generate(x: number, z: number, signal: AbortSignal): Promise<GeneratedGround>;
	/** What the arrival and the ford read of the start square (the simulation's start area). */
	start: StartArea;
	/** How thickly each kind of plant grows on the generated ground (see the simulation's dressing). */
	dressing?: Dressing;
	/** How each biome is lit and tinted (see the simulation's biome look). */
	look?: BiomeLooks;
	/** Saltmeadow's pools and Lanternfell's cold lake (see region-water.ts). */
	water?: StillWater;
};

export type StreamedTile = TilePosition & { id: string };

const key = (x: number, z: number) => `${x}:${z}`;

/** Every tile the streaming may load, once each. */
export function tileList(
	tiles: readonly (readonly [number, number])[],
): StreamedTile[] {
	const seen = new Set<string>();
	const list: StreamedTile[] = [];
	for (const [x, z] of tiles) {
		if (seen.has(key(x, z))) continue;
		seen.add(key(x, z));
		list.push({ x, z, id: key(x, z) });
	}
	return list;
}

/** The ids of the tiles within `radius` tiles of the tile (`x`, `z`), the square of them, the centre included. */
export function tileWindow(x: number, z: number, radius: number): string[] {
	const ids: string[] = [];
	for (let column = x - radius; column <= x + radius; column++)
		for (let row = z - radius; row <= z + radius; row++)
			ids.push(key(column, row));
	return ids;
}

/** How a stored height becomes metres, over the generator's range. */
export function heightDecoder(generated: { min: number; max: number }) {
	const scale = (generated.max - generated.min) / 65535;
	return (value: number) => generated.min + value * scale;
}

/** The square, in metres on both axes, that the start square and the generated tiles cover together. */
export function detailExtent(
	region: Pick<Region, "regionMin" | "regionMax" | "tileSize" | "tiles">,
	generated: Pick<GeneratedTiles, "around">,
) {
	let min = region.regionMin;
	let max = region.regionMax;
	for (const [x, z] of generated.around(region.tiles)) {
		min = Math.min(min, x * region.tileSize, z * region.tileSize);
		max = Math.max(max, (x + 1) * region.tileSize, (z + 1) * region.tileSize);
	}
	return { min, max };
}

/**
 * The tile index of a coordinate. The company is held to the square the tiles cover, so a point exactly
 * on its far edge belongs to the last tile behind it, not to a tile that does not exist.
 */
export function tileCell(metres: number, tileSize: number, farEdge: number) {
	return Math.floor(metres / tileSize) - (metres === farEdge ? 1 : 0);
}
