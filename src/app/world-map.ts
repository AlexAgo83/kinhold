// The pure side of the World tab: the Broad's frame, the view maths and the relief shading.

/** The Broad in the plan frame of docs/design/broad-plan.md: metres, x east, y north. */
export const broad = {
	minX: -10240,
	maxX: 22528,
	minY: -16384,
	maxY: 16384,
} as const;
export const tileSize = 1024;
export const regionSize = 8192;
/** Tiles of the start square, on both axes (start-square.ts in the simulation). */
export const startTiles = { min: -2, max: 3 } as const;
/** The canvas backing size; the page scales it with CSS. */
export const canvasSize = 1024;

export type Layer =
	| "height"
	| "biomes"
	| "checksum"
	| "seams"
	| "relief"
	| "history";
/** The layers that read generated tiles of a bounded window, not the coarse field. */
export const isTileLayer = (layer: Layer) =>
	layer === "checksum" || layer === "seams" || layer === "relief";
export type View = { x: number; y: number; scale: number };

export const clamp = (n: number, min: number, max: number) =>
	Math.max(min, Math.min(max, n));

export const tileIndex = (metres: number) => Math.floor(metres / tileSize);

export const isStart = (tx: number, ty: number) =>
	tx >= startTiles.min &&
	tx <= startTiles.max &&
	ty >= startTiles.min &&
	ty <= startTiles.max;

/** The planning region of a point (columns A to D west to east, rows 1 to 4 north to south), if it lies in the Broad. */
export function regionName(x: number, y: number): string | undefined {
	if (x < broad.minX || x >= broad.maxX || y < broad.minY || y >= broad.maxY)
		return undefined;
	const column = Math.floor((x - broad.minX) / regionSize);
	const row = Math.floor((broad.maxY - y) / regionSize);
	if (column < 0 || column > 3 || row < 0 || row > 3) return undefined;
	return `${"ABCD"[column]}${row + 1}`;
}

/** Pixels per metre that fit the whole Broad in the canvas. */
export const fitScale = () => canvasSize / (broad.maxX - broad.minX);
/** The deepest zoom: one tile fills the canvas. */
const deepScale = () => canvasSize / tileSize;

export function wholeBroad(): View {
	return {
		x: (broad.minX + broad.maxX) / 2,
		y: (broad.minY + broad.maxY) / 2,
		scale: fitScale(),
	};
}

export function clampView(view: View): View {
	return {
		scale: clamp(view.scale, fitScale(), deepScale()),
		x: clamp(view.x, broad.minX, broad.maxX),
		y: clamp(view.y, broad.minY, broad.maxY),
	};
}

export function toMetres(view: View, px: number, py: number) {
	return {
		x: view.x + (px - canvasSize / 2) / view.scale,
		y: view.y - (py - canvasSize / 2) / view.scale,
	};
}

export function toPixels(view: View, x: number, y: number) {
	return {
		px: canvasSize / 2 + (x - view.x) * view.scale,
		py: canvasSize / 2 - (y - view.y) * view.scale,
	};
}

/** Zoom by a factor while keeping the metre under (px, py) where it is. */
export function zoomAt(
	view: View,
	px: number,
	py: number,
	factor: number,
): View {
	const before = toMetres(view, px, py);
	const scale = clamp(view.scale * factor, fitScale(), deepScale());
	return clampView({
		scale,
		x: before.x - (px - canvasSize / 2) / scale,
		y: before.y + (py - canvasSize / 2) / scale,
	});
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * A shaded relief with a height tint, as RGBA bytes, north up: row 0 of the image is the northernmost row of the
 * heights. Light comes from the north west. Heights are raw 16-bit values over `range` metres, `cell` metres apart.
 */
export function relief(
	heights: Uint16Array,
	count: number,
	range: number,
	cell: number,
	dusk: boolean,
): Uint8ClampedArray<ArrayBuffer> {
	const pixels = new Uint8ClampedArray(new ArrayBuffer(count * count * 4));
	const at = (column: number, row: number) =>
		heights[clamp(row, 0, count - 1) * count + clamp(column, 0, count - 1)] ??
		0;
	const metresPerUnit = range / 65535;
	for (let line = 0; line < count; line += 1) {
		const row = count - 1 - line;
		for (let column = 0; column < count; column += 1) {
			const slopeX =
				((at(column + 1, row) - at(column - 1, row)) * metresPerUnit) /
				(2 * cell);
			const slopeY =
				((at(column, row + 1) - at(column, row - 1)) * metresPerUnit) /
				(2 * cell);
			const shade = clamp(0.62 + 3 * (slopeY - slopeX), 0.3, 1.2);
			const t = at(column, row) / 65535;
			const low = t < 0.5 ? t * 2 : 1;
			const high = t < 0.5 ? 0 : (t - 0.5) * 2;
			const light = dusk ? 0.62 : 1;
			const base = [
				lerp(lerp(96, 168, low), 238, high),
				lerp(lerp(124, 146, low), 236, high),
				lerp(lerp(78, 98, low), 230, high),
			];
			const offset = (line * count + column) * 4;
			pixels[offset] = (base[0] ?? 0) * shade * light;
			pixels[offset + 1] = (base[1] ?? 0) * shade * light;
			pixels[offset + 2] = (base[2] ?? 0) * shade * light * (dusk ? 1.15 : 1);
			pixels[offset + 3] = 255;
		}
	}
	return pixels;
}
