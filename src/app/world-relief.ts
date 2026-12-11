// The Tile relief layer of the World tab: the real generated heights of the computed window as a shaded relief,
// tinted over the window's own lowest and highest ground so a basin of forty metres shows beside a ridge.
import { clamp, relief, tileSize } from "./world-map";
import { type Tile, type TileInfo, tileKey } from "./world-tiles";

/** The metres a stored tile height covers (the generator's own range, see `heightRange` of tile-field.ts). */
export const storedRange = { min: -160, max: 1400 } as const;
const metresOf = (raw: number) =>
	storedRange.min + (raw / 65535) * (storedRange.max - storedRange.min);

/** The lowest and highest ground, in metres, of the computed tiles of a window. */
export function windowRange(
	infos: ReadonlyMap<string, TileInfo>,
	seed: number,
	tiles: readonly Tile[],
): { min: number; max: number } | undefined {
	let low = 65535;
	let high = 0;
	let seen = false;
	for (const { tx, ty } of tiles) {
		const info = infos.get(tileKey(seed, tx, ty));
		if (!info) continue;
		seen = true;
		for (const value of info.relief) {
			if (value < low) low = value;
			if (value > high) high = value;
		}
	}
	return seen ? { min: metresOf(low), max: metresOf(high) } : undefined;
}

/** The reading of a window's range, "low → high m", or nothing before a tile is computed. */
export function rangeText(
	infos: ReadonlyMap<string, TileInfo>,
	seed: number,
	tiles: readonly Tile[],
	format: (metres: number) => string,
): string {
	const range = windowRange(infos, seed, tiles);
	return range ? `${format(range.min)} → ${format(range.max)} m` : "";
}

/** One tile as RGBA bytes, north up, shaded with the light of the other layers and tinted over `range`. */
export function shadeTile(
	info: TileInfo,
	range: { min: number; max: number },
	dusk: boolean,
): { size: number; pixels: Uint8ClampedArray<ArrayBuffer> } {
	const size = Math.round(Math.sqrt(info.relief.length));
	const span = Math.max(range.max - range.min, 1);
	const spread = new Uint16Array(info.relief.length);
	for (let index = 0; index < spread.length; index++)
		spread[index] = clamp(
			Math.round(
				((metresOf(info.relief[index] as number) - range.min) / span) * 65535,
			),
			0,
			65535,
		);
	return {
		size,
		pixels: relief(spread, size, span, tileSize / (size - 1), dusk),
	};
}

const images = new Map<string, HTMLCanvasElement>();
/** Images kept at most: a few windows of 25 tiles, light and dark. */
const kept = 150;

/** The canvas of one tile for a window range, kept while the range and the theme stay the same. */
export function tileImage(
	info: TileInfo,
	seed: number,
	tile: Tile,
	range: { min: number; max: number },
	dusk: boolean,
): HTMLCanvasElement {
	const key = `${tileKey(seed, tile.tx, tile.ty)}|${dusk}|${range.min}|${range.max}`;
	const known = images.get(key);
	if (known) return known;
	const { size, pixels } = shadeTile(info, range, dusk);
	const canvas = document.createElement("canvas");
	canvas.width = size;
	canvas.height = size;
	canvas
		.getContext("2d")
		?.putImageData(new ImageData(pixels, size, size), 0, 0);
	if (images.size >= kept) images.delete(images.keys().next().value ?? "");
	images.set(key, canvas);
	return canvas;
}
