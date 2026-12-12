import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { borderPoint } from "./baked-border";
import { checksum } from "./checksum";
import { generateTile, tileGrid } from "./tile-field";

/** The real baked tiles: the generated ground must meet them, so read them rather than the data module. */
const range = { min: -151.488, max: 388.1420541445211 };
const bakedMetres = (value: number) =>
	range.min + (value * (range.max - range.min)) / 65535;
const generatedMetres = (value: number) => -160 + (value * 1560) / 65535;

const baked = new Map<string, Uint16Array>();
function bakedTile(x: number, z: number): Uint16Array {
	const key = `${x}:${z}`;
	let known = baked.get(key);
	if (!known) {
		const bytes = readFileSync(
			fileURLToPath(
				new URL(
					`../../../assets/region/thistlewake/tile-${x}-${z}.bin`,
					import.meta.url,
				),
			),
		);
		known = new Uint16Array(
			bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length),
		);
		baked.set(key, known);
	}
	return known;
}

/** Generated tiles built once and shared by the tests that read them. */
const generated = new Map<string, ReturnType<typeof generateTile>>();
function tile(tx: number, ty: number, spacing = 2) {
	const key = `${tx}:${ty}:${spacing}`;
	let known = generated.get(key);
	if (!known) {
		// The baked square's border, which only the ground of `startProfile: false` meets (M-2005).
		known = generateTile(7, tx, ty, spacing, { startProfile: false });
		generated.set(key, known);
	}
	return known;
}

/** Coarse copies (8 m spacing) hold exactly the full tile's heights at the same positions. */
const COARSE = 8;
const coarseGrid = 1024 / COARSE + 1;
const coarseLast = coarseGrid - 1;
/** Baked samples (2 m) per coarse sample. */
const ratio = COARSE / 2;

const last = tileGrid - 1;
/** The most the generated border may differ from the baked one: the two encodings' own rounding. */
const TOLERANCE = 0.02;

function worstDifference(
	pairs: Iterable<readonly [generated: number, baked: number]>,
) {
	let worst = 0;
	for (const [made, real] of pairs)
		worst = Math.max(
			worst,
			Math.abs(generatedMetres(made) - bakedMetres(real)),
		);
	return worst;
}

/**
 * The east edge is read on a 4 m copy of the tile: every second baked row, 257 of the 513. A full 2 m tile was
 * the one tile in this file that cost a runner over two seconds under load, and a copy holds exactly the full
 * tile's heights at the same positions (tile-field.scenario.test.ts), so this is the same border at half the rows.
 */
const EAST = 4;
const eastGrid = 1024 / EAST + 1;
const eastRatio = EAST / 2;

test("generated ground meets the baked east edge", () => {
	const outer = tile(4, 1, EAST).heights;
	const inner = bakedTile(3, 1);
	const pairs = Array.from({ length: eastGrid }, (_, row) => [
		outer[row * eastGrid] as number,
		inner[row * eastRatio * tileGrid + last] as number,
	]) as [number, number][];
	expect(worstDifference(pairs)).toBeLessThan(TOLERANCE);
});

test("a coarse copy meets the baked west edge", () => {
	const outer = tile(-3, 1, COARSE).heights;
	const inner = bakedTile(-2, 1);
	const pairs = Array.from({ length: coarseGrid }, (_, row) => [
		outer[row * coarseGrid + coarseLast] as number,
		inner[row * ratio * tileGrid] as number,
	]) as [number, number][];
	expect(worstDifference(pairs)).toBeLessThan(TOLERANCE);
});

test("a coarse copy meets the baked north edge", () => {
	const outer = tile(1, 4, COARSE).heights;
	const inner = bakedTile(1, 3);
	const pairs = Array.from({ length: coarseGrid }, (_, column) => [
		outer[column] as number,
		inner[last * tileGrid + column * ratio] as number,
	]) as [number, number][];
	expect(worstDifference(pairs)).toBeLessThan(TOLERANCE);
});

test("a coarse copy meets the baked south edge", () => {
	const outer = tile(1, -3, COARSE).heights;
	const inner = bakedTile(1, -2);
	const pairs = Array.from({ length: coarseGrid }, (_, column) => [
		outer[coarseLast * coarseGrid + column] as number,
		inner[column * ratio] as number,
	]) as [number, number][];
	expect(worstDifference(pairs)).toBeLessThan(TOLERANCE);
});

test("a coarse copy meets the baked corner", () => {
	const outer = tile(4, 4, COARSE).heights;
	const inner = bakedTile(3, 3);
	expect(
		worstDifference([
			[outer[0] as number, inner[last * tileGrid + last] as number],
		]),
	).toBeLessThan(TOLERANCE);
});

test("two coarse copies in the apron still agree on their shared edge", () => {
	const lower = tile(4, 1, COARSE).heights;
	const upper = tile(4, 2, COARSE).heights;
	for (let column = 0; column < coarseGrid; column++)
		expect(upper[column]).toBe(lower[coarseLast * coarseGrid + column]);
});

test("the apron ends inside the adjacent tile: its far edge still meets the next tile", () => {
	const near = tile(4, 1, COARSE).heights;
	const beyond = tile(5, 1, COARSE).heights;
	for (let row = 0; row < coarseGrid; row++)
		expect(beyond[row * coarseGrid]).toBe(near[row * coarseGrid + coarseLast]);
});

test("the blended tile next to the baked square keeps a pinned checksum", () => {
	// The 8 m copy of tile 4, 1 of seed 7: the blend changes it, so this pins the blend on every engine.
	expect(checksum(tile(4, 1, COARSE).heights)).toBe(3726898489);
});

test("the generated ground blend on the baked east edge is the baked one", () => {
	const outer = tile(4, 1, COARSE).pixels;
	for (let row = 0; row < coarseGrid; row++) {
		const point = borderPoint(4096, 1024 + row * COARSE);
		expect(outer[row * coarseGrid * 4 + 1]).toBe(point.earth);
		expect(outer[row * coarseGrid * 4 + 2]).toBe(point.pebbles);
	}
});

test("the ground blend of the four coarse copies next to the square keeps pinned checksums", () => {
	// Pins the ground blend of the border on every engine; the heights of the first are the pinned
	// ones above. One tile per side, built once and shared with the other tests.
	expect(checksum(tile(4, 1, COARSE).pixels)).toBe(2538974160);
	expect(checksum(tile(-3, 1, COARSE).pixels)).toBe(163845811);
	expect(checksum(tile(1, 4, COARSE).pixels)).toBe(2857525345);
	expect(checksum(tile(1, -3, COARSE).pixels)).toBe(264386111);
});
