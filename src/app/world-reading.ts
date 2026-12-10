// The reading of the World tab's tile layers for the selected tile and the computed window.
import type { Layer } from "./world-map";
import { rangeText } from "./world-relief";
import { hex, seamsOf, type Tile, type TileInfo, tileKey } from "./world-tiles";

/** What the reading shows of the generated tiles; each value is empty until it exists. */
export function tileReading(
	infos: ReadonlyMap<string, TileInfo>,
	seed: number,
	selected: Tile,
	window: readonly Tile[],
	layer: Layer,
	format: (metres: number) => string,
) {
	const info = infos.get(tileKey(seed, selected.tx, selected.ty));
	const compared = seamsOf(infos, seed, window).filter(
		({ state }) => state !== "baked",
	);
	const red = compared.filter(({ state }) => state === "differs").length;
	return {
		heights: info ? hex(info.heights) : "",
		ground: info ? hex(info.ground) : "",
		range: layer === "relief" ? rangeText(infos, seed, window, format) : "",
		seams: compared.length ? `${red} / ${compared.length}` : "",
	};
}
