// The picture of the world map: the terrain of a seed painted once, the fog of exploration composed over it.
// The raster is composed in plan order, then drawn with east to the left.

import { waterways } from "../sim/world/polylines";
import {
	type BiomeId,
	biomeIds,
	planMinX,
	planMinY,
} from "../sim/world/world-plan";
import { type Explored, exploredCount } from "../sim/world-explored";
import {
	type Baked,
	type Field,
	pinnedMetres,
	planExtent,
} from "./world-field";
import { fogSide, paintFog } from "./world-map-image-fog";
import { strokeSegments } from "./world-map-image-lines";

/**
 * The side of the whole-Broad picture, in pixels: 32 m to a pixel, the finest cell of the generated field, so a
 * pixel never invents detail and the cached image stays at 4 MB.
 */
export const mapSide = 1024;

/** A square of the plan: the south-west corner and the side, in metres. */
export type MapWindow = { x: number; y: number; extent: number };
export const wholeBroad: MapWindow = {
	x: planMinX,
	y: planMinY,
	extent: planExtent,
};

/** The blank parchment the fog shows, the paper of the panels. */
export const parchment: readonly number[] = [234, 224, 198];

/** One flat colour per biome on the map, softer than the in-world ground so the lines read over them. */
const biomeInk: Record<BiomeId, readonly number[]> = {
	lanternfell: [136, 158, 172],
	saltmeadow: [228, 216, 178],
	"ochre-steps": [192, 128, 76],
	thistlewake: [148, 172, 96],
};
/** The colour the highest ground fades towards, a pale stone. */
const stone: readonly number[] = [232, 228, 216];
/** The metres at which the stone tint starts and the metres over which it reaches its strength. */
const stoneFrom = 220;
const stoneOver = 320;
const stoneShare = 0.55;

const riverInk = { colour: [52, 140, 164], width: 3, opacity: 0.95 } as const;
const roadInk = { colour: [104, 72, 50], width: 1.9, opacity: 0.95 } as const;
const roadCasing = {
	colour: [244, 236, 214],
	width: 3.4,
	opacity: 0.55,
} as const;

const clamp = (n: number, min: number, max: number) =>
	Math.max(min, Math.min(max, n));

/** What each sample of the field looks like: its colour and its light, before any pixel asks for them. */
function cellLook(field: Field, baked: Baked | undefined) {
	const count = field.side;
	const height = new Float32Array(count * count);
	for (let row = 0; row < count; row++)
		for (let column = 0; column < count; column++) {
			const index = row * count + column;
			height[index] = baked
				? pinnedMetres(
						field.metres[index] ?? 0,
						planMinX + column * field.cell,
						planMinY + row * field.cell,
						baked,
					)
				: (field.metres[index] ?? 0);
		}
	const at = (column: number, row: number) =>
		height[clamp(row, 0, count - 1) * count + clamp(column, 0, count - 1)] ?? 0;
	const shade = new Float32Array(count * count);
	const colour = new Float32Array(count * count * 3);
	for (let row = 0; row < count; row++)
		for (let column = 0; column < count; column++) {
			const index = row * count + column;
			// Light from the north west: the faces that look west and north are lit.
			const towardEast =
				(at(column + 1, row) - at(column - 1, row)) / (2 * field.cell);
			const towardNorth =
				(at(column, row + 1) - at(column, row - 1)) / (2 * field.cell);
			shade[index] = clamp(0.95 + 6.5 * (towardEast - towardNorth), 0.55, 1.25);
			const stoneWeight =
				stoneShare *
				clamp(((height[index] ?? 0) - stoneFrom) / stoneOver, 0, 1);
			for (let channel = 0; channel < 3; channel++) {
				let blended = 0;
				let total = 0;
				for (let k = 0; k < biomeIds.length; k++) {
					const weight = field.weights[index * 4 + k] ?? 0;
					blended += weight * (biomeInk[biomeIds[k] as BiomeId][channel] ?? 0);
					total += weight;
				}
				const biome = total > 0 ? blended / total : (parchment[channel] ?? 0);
				colour[index * 3 + channel] =
					biome + ((stone[channel] ?? 0) - biome) * stoneWeight;
			}
		}
	return { shade, colour };
}

/**
 * The terrain of a window of the plan as RGBA bytes, north up (line 0 is the northern row): the biome colours blended by
 * their weights, shaded by the relief, the rivers and the roads of the seed over them. A pure function of the field, the
 * seed and the window; it is meant to run once per seed.
 */
export function paintTerrain(
	field: Field,
	seed: number,
	side = mapSide,
	window: MapWindow = wholeBroad,
	baked?: Baked,
): Uint8ClampedArray<ArrayBuffer> {
	const pixels = new Uint8ClampedArray(new ArrayBuffer(side * side * 4));
	const { shade, colour } = cellLook(field, baked);
	const count = field.side;
	const last = count - 1;
	const columnAt = new Int32Array(side);
	const columnShare = new Float32Array(side);
	for (let column = 0; column < side; column++) {
		const source = clamp(
			(window.x + ((column + 0.5) / side) * window.extent - planMinX) /
				field.cell,
			0,
			last,
		);
		const base = Math.min(Math.floor(source), last - 1);
		columnAt[column] = base;
		columnShare[column] = source - base;
	}
	for (let line = 0; line < side; line++) {
		const source = clamp(
			(window.y +
				window.extent -
				((line + 0.5) / side) * window.extent -
				planMinY) /
				field.cell,
			0,
			last,
		);
		const rowBase = Math.min(Math.floor(source), last - 1);
		const rowShare = source - rowBase;
		for (let column = 0; column < side; column++) {
			const base = columnAt[column] as number;
			const share = columnShare[column] as number;
			const a = rowBase * count + base;
			const b = a + 1;
			const c = a + count;
			const d = c + 1;
			const weightA = (1 - share) * (1 - rowShare);
			const weightB = share * (1 - rowShare);
			const weightC = (1 - share) * rowShare;
			const weightD = share * rowShare;
			const light =
				(shade[a] as number) * weightA +
				(shade[b] as number) * weightB +
				(shade[c] as number) * weightC +
				(shade[d] as number) * weightD;
			const offset = (line * side + column) * 4;
			for (let channel = 0; channel < 3; channel++)
				pixels[offset + channel] =
					light *
					((colour[a * 3 + channel] as number) * weightA +
						(colour[b * 3 + channel] as number) * weightB +
						(colour[c * 3 + channel] as number) * weightC +
						(colour[d * 3 + channel] as number) * weightD);
			pixels[offset + 3] = 255;
		}
	}
	const waters = waterways(seed);
	// A line grows with the picture and, more slowly, with the zoom, so a close window keeps readable lines.
	const zoom =
		Math.max(0.5, side / mapSide) *
		clamp(Math.sqrt(wholeBroad.extent / window.extent), 1, 6);
	strokeSegments(pixels, side, waters.rivers.segments, window, {
		...riverInk,
		width: riverInk.width * zoom,
	});
	strokeSegments(pixels, side, waters.roads.segments, window, {
		...roadCasing,
		width: roadCasing.width * zoom,
	});
	strokeSegments(pixels, side, waters.roads.segments, window, {
		...roadInk,
		width: roadInk.width * zoom,
		dash: { on: 8 * zoom, off: 4 * zoom },
	});
	return pixels;
}

/**
 * The fog over a painted terrain: unexplored ground shows the parchment, with a soft edge. Writes into `out`, which
 * has the terrain's size, and allocates nothing.
 */
export function composeFog(
	terrain: Uint8ClampedArray,
	fog: Float32Array,
	side: number,
	out: Uint8ClampedArray,
) {
	const scale = (fogSide - 1) / (side - 1);
	for (let line = 0; line < side; line++) {
		const fy = line * scale;
		const row = Math.min(Math.floor(fy), fogSide - 2);
		const rowShare = fy - row;
		for (let column = 0; column < side; column++) {
			const fx = column * scale;
			const base = Math.min(Math.floor(fx), fogSide - 2);
			const share = fx - base;
			const a = row * fogSide + base;
			const known =
				(fog[a] as number) * (1 - share) * (1 - rowShare) +
				(fog[a + 1] as number) * share * (1 - rowShare) +
				(fog[a + fogSide] as number) * (1 - share) * rowShare +
				(fog[a + fogSide + 1] as number) * share * rowShare;
			const offset = (line * side + column) * 4;
			for (let channel = 0; channel < 3; channel++) {
				const blank = parchment[channel] as number;
				out[offset + channel] =
					blank + ((terrain[offset + channel] as number) - blank) * known;
			}
			out[offset + 3] = 255;
		}
	}
}

/**
 * The map of one seed: the terrain painted once, then `compose` for each change of what is explored. Exploring only
 * adds tiles, so the number explored says whether the fog has to be rebuilt.
 */
export function worldMapImage(
	field: Field,
	seed: number,
	side = mapSide,
	baked?: Baked,
) {
	const terrain = paintTerrain(field, seed, side, wholeBroad, baked);
	const fog = new Float32Array(fogSide * fogSide);
	const picture = new Uint8ClampedArray(new ArrayBuffer(side * side * 4));
	let drawn = -1;
	return {
		side,
		terrain,
		/** The map for what is explored now; the same buffer every time, rewritten only when the mask grew. */
		compose(explored: Explored) {
			const count = exploredCount(explored);
			if (count !== drawn) {
				paintFog(explored, fog);
				composeFog(terrain, fog, side, picture);
				drawn = count;
			}
			return picture;
		},
	};
}

/** A point in the source raster, in pixels from its north-west corner. */
export function toMapPixel(
	x: number,
	y: number,
	side = mapSide,
	window: MapWindow = wholeBroad,
) {
	return {
		px: ((x - window.x) / window.extent) * side,
		py: ((window.y + window.extent - y) / window.extent) * side,
	};
}

/** Reflect the terrain, fog and linework together. The labels are drawn after restoring the transform. */
export function drawMapPicture(
	context: CanvasRenderingContext2D,
	picture: CanvasImageSource,
	left: number,
	top: number,
	side: number,
) {
	context.save();
	context.translate(left + side, top);
	context.scale(-1, 1);
	context.drawImage(picture, 0, 0, side, side);
	context.restore();
}
