import { bakedBorderData } from "./baked-border-data";

/**
 * The border of Thistlewake's baked square, as the generator's boundary condition: generated ground
 * next to the baked area takes the baked edge heights and the baked edge ground blend and gives them
 * up over `apronReach` metres, so the two meet without a step or a colour seam (world-generation.md,
 * "Edge of the baked area"). The data come from the baked tiles themselves (tools/bake-border.mjs)
 * and the blend is a pure function of the world position, so two generated tiles agree on their
 * shared edge exactly as they do without it.
 */
const { min, max, spacing, range } = bakedBorderData;
const sampleCount = (max - min) / spacing + 1;

/** Metres from the baked square over which a generated height gives way to the baked edge height. */
export const apronReach = 768;

const alphabet =
	"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/** Decodes base64 text into `length` bytes (the simulation layer has no `atob`). */
function bytesOf(text: string, length: number): Uint8Array {
	const bytes = new Uint8Array(length);
	let bits = 0;
	let held = 0;
	let written = 0;
	for (let at = 0; at < text.length && written < bytes.length; at++) {
		const value = alphabet.indexOf(text.charAt(at));
		if (value < 0) break;
		bits = ((bits << 6) | value) & 0xffffff;
		held += 6;
		if (held >= 8) {
			held -= 8;
			bytes[written++] = (bits >> held) & 255;
		}
	}
	return bytes;
}

/** Decodes base64 text of little-endian uint16 values. */
function decode(text: string): Uint16Array {
	const bytes = bytesOf(text, sampleCount * 2);
	const values = new Uint16Array(sampleCount);
	for (let index = 0; index < sampleCount; index++)
		values[index] =
			(bytes[index * 2] as number) + (bytes[index * 2 + 1] as number) * 256;
	return values;
}

const west = decode(bakedBorderData.west);
const east = decode(bakedBorderData.east);
const south = decode(bakedBorderData.south);
const north = decode(bakedBorderData.north);
/** The ground blend along each side: the earth weight then the pebbles weight, a byte each. */
const mixWest = bytesOf(bakedBorderData.mix.west, sampleCount * 2);
const mixEast = bytesOf(bakedBorderData.mix.east, sampleCount * 2);
const mixSouth = bytesOf(bakedBorderData.mix.south, sampleCount * 2);
const mixNorth = bytesOf(bakedBorderData.mix.north, sampleCount * 2);

/** A point where the baked river leaves the square, with the unit direction it leaves in. */
export type RiverExit = { x: number; y: number; dx: number; dy: number };

/**
 * Where the baked river crosses the south and the north border, and the unit direction (`dx`, `dy`)
 * it leaves the square in, so the generated river can start on the same point and bend away from the
 * same heading instead of kinking at the border.
 */
export const bakedRiverExits: readonly [RiverExit, RiverExit] = [
	bakedBorderData.riverExits[0] as RiverExit,
	bakedBorderData.riverExits[1] as RiverExit,
];

/** The baked height, in metres, at the border sample `index` of a side. */
function metres(side: Uint16Array, index: number): number {
	return (
		range.min + ((side[index] as number) * (range.max - range.min)) / 65535
	);
}

/**
 * Whether a tile of `size` metres whose corner is at (`originX`, `originY`) lies outside the baked
 * square but within reach of it, so its heights need the blend. A tile inside the square is baked
 * and never generated for the game.
 */
export function touchesApron(
	originX: number,
	originY: number,
	size: number,
): boolean {
	const inside =
		originX >= min &&
		originY >= min &&
		originX + size <= max &&
		originY + size <= max;
	if (inside) return false;
	const gapX = Math.max(0, min - (originX + size), originX - max);
	const gapY = Math.max(0, min - (originY + size), originY - max);
	return gapX * gapX + gapY * gapY < apronReach * apronReach;
}

type BorderPoint = {
	/** Squared metres from the baked square; 0 for a point on or inside it. */
	distanceSquared: number;
	/** The border point the position is measured from, in metres. */
	x: number;
	y: number;
	/** The baked height at that border point, in metres. */
	height: number;
	/** The baked earth and pebbles weights of the ground blend at that border point, 0 to 255. */
	earth: number;
	pebbles: number;
};

const clamp = (value: number) => Math.min(Math.max(value, min), max);

/**
 * The nearest point of the baked border to a world position and the baked height there. A position
 * inside the square (only the one-sample ring the generator reads for slopes) counts as on its
 * nearest side.
 */
export function borderPoint(x: number, y: number): BorderPoint {
	let borderX = clamp(x);
	let borderY = clamp(y);
	const outsideX = borderX !== x;
	const outsideY = borderY !== y;
	if (!outsideX && !outsideY) {
		const gaps = [x - min, max - x, y - min, max - y];
		let nearest = 0;
		for (let side = 1; side < 4; side++)
			if ((gaps[side] as number) < (gaps[nearest] as number)) nearest = side;
		if (nearest === 0) borderX = min;
		else if (nearest === 1) borderX = max;
		else if (nearest === 2) borderY = min;
		else borderY = max;
	}
	const dx = x - borderX;
	const dy = y - borderY;
	let side: Uint16Array;
	let ground: Uint8Array;
	let index: number;
	if (borderX === max) {
		side = east;
		ground = mixEast;
		index = Math.round((borderY - min) / spacing);
	} else if (borderX === min) {
		side = west;
		ground = mixWest;
		index = Math.round((borderY - min) / spacing);
	} else if (borderY === max) {
		side = north;
		ground = mixNorth;
		index = Math.round((borderX - min) / spacing);
	} else {
		side = south;
		ground = mixSouth;
		index = Math.round((borderX - min) / spacing);
	}
	return {
		distanceSquared: outsideX || outsideY ? dx * dx + dy * dy : 0,
		x: borderX,
		y: borderY,
		height: metres(side, index),
		earth: ground[index * 2] as number,
		pebbles: ground[index * 2 + 1] as number,
	};
}
