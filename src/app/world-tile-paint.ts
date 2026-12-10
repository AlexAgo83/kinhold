// Draws the computed window of the World tab's Checksum and Seams layers on the map canvas.
import { type Layer, tileSize, toPixels, type View } from "./world-map";
import { tileImage, windowRange } from "./world-relief";
import {
	checksumColour,
	hex,
	type Seam,
	type Tile,
	type TileInfo,
	tileKey,
} from "./world-tiles";

export type Computed = {
	seed: number;
	tiles: readonly Tile[];
	infos: ReadonlyMap<string, TileInfo>;
	seams: readonly Seam[];
};

/** The metres of a tile as the canvas rectangle [x, y, width, height]. */
function tileRect(view: View, tx: number, ty: number) {
	const a = toPixels(view, tx * tileSize, (ty + 1) * tileSize);
	const b = toPixels(view, (tx + 1) * tileSize, ty * tileSize);
	return [a.px, a.py, b.px - a.px, b.py - a.py] as const;
}

export function paintTiles(
	context: CanvasRenderingContext2D,
	view: View,
	layer: Layer,
	dusk: boolean,
	computed: Computed,
	window: readonly Tile[],
) {
	context.save();
	if (layer === "relief") {
		const range = windowRange(computed.infos, computed.seed, computed.tiles);
		context.imageSmoothingEnabled = true;
		for (const tile of computed.tiles) {
			const info = computed.infos.get(tileKey(computed.seed, tile.tx, tile.ty));
			if (!info || !range) continue;
			const [x, y, width, height] = tileRect(view, tile.tx, tile.ty);
			context.drawImage(
				tileImage(info, computed.seed, tile, range, dusk),
				x,
				y,
				width,
				height,
			);
		}
	} else if (layer === "checksum") {
		context.textAlign = "center";
		context.font = "bold 14px monospace";
		for (const { tx, ty } of computed.tiles) {
			const info = computed.infos.get(tileKey(computed.seed, tx, ty));
			if (!info) continue;
			const [x, y, width, height] = tileRect(view, tx, ty);
			context.fillStyle = checksumColour(info.heights, dusk);
			context.fillRect(x, y, width, height);
			if (width >= 120) {
				context.fillStyle = dusk ? "#f2ead6" : "#201808";
				context.fillText(hex(info.heights), x + width / 2, y + height / 2);
				context.fillText(hex(info.ground), x + width / 2, y + height / 2 + 18);
			}
		}
	} else {
		context.lineWidth = 5;
		for (const seam of computed.seams) {
			context.strokeStyle =
				seam.state === "differs"
					? "#e0302a"
					: seam.state === "baked"
						? dusk
							? "#7fd0ff"
							: "#0a4a8a"
						: dusk
							? "#5fe08a"
							: "#1f8a3a";
			context.setLineDash(seam.state === "baked" ? [8, 6] : []);
			const from = toPixels(view, seam.from.x, seam.from.y);
			const to = toPixels(view, seam.to.x, seam.to.y);
			context.beginPath();
			context.moveTo(from.px, from.py);
			context.lineTo(to.px, to.py);
			context.stroke();
		}
	}
	// The window the tab asked for, so a tile that is not coloured reads as "not computed", not "empty".
	if (window.length > 0) {
		const xs = window.map(({ tx }) => tx);
		const ys = window.map(({ ty }) => ty);
		const low = tileRect(view, Math.min(...xs), Math.min(...ys));
		const high = tileRect(view, Math.max(...xs), Math.max(...ys));
		context.setLineDash([3, 5]);
		context.lineWidth = 2;
		context.strokeStyle = dusk ? "#f2ead6" : "#201808";
		context.strokeRect(
			low[0],
			high[1],
			high[0] + high[2] - low[0],
			low[1] + low[3] - high[1],
		);
	}
	context.restore();
}
