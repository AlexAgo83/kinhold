import { expect, test } from "vitest";
import { checksum } from "./checksum";
import { generateTile, tileGrid } from "./tile-field";

/** A 65 x 65 copy of a tile (16 m spacing): the reduced grid the fast tests use. */
const SPACING = 16;
const GRID = 65;

/** Golden checksums (FNV-1a) of fixed tiles: any change of the generator changes them, on any engine. */
const GOLDEN = {
	heights: 938175862,
	pixels: 1641692773,
};

test("a tile has the size of a baked tile at 2 m spacing", () => {
	expect(tileGrid).toBe(513);
	const tile = generateTile(7, 14, -9, SPACING);
	expect(tile.heights.length).toBe(GRID * GRID);
	expect(tile.pixels.length).toBe(GRID * GRID * 4);
});

test("the same tile twice, alone or after others, is the same bytes", () => {
	const first = generateTile(7, 14, -9, SPACING);
	generateTile(7, -5, 3, SPACING);
	generateTile(42, 14, -9, SPACING);
	const again = generateTile(7, 14, -9, SPACING);
	expect(checksum(again.heights)).toBe(checksum(first.heights));
	expect(checksum(again.pixels)).toBe(checksum(first.pixels));
});

test("a different seed gives a different tile", () => {
	const one = generateTile(7, 14, -9, SPACING);
	const other = generateTile(8, 14, -9, SPACING);
	expect(checksum(other.heights)).not.toBe(checksum(one.heights));
});

test("the ground weights are three layers that sum to the full byte", () => {
	const { pixels } = generateTile(7, -5, 3, SPACING);
	for (let index = 0; index < GRID * GRID; index++) {
		const red = pixels[index * 4] as number;
		const green = pixels[index * 4 + 1] as number;
		expect(pixels[index * 4 + 2]).toBe(0);
		expect(pixels[index * 4 + 3]).toBe(255);
		expect(Math.abs(red + green - 255)).toBeLessThanOrEqual(1);
	}
});

test("fixed tiles keep their golden checksums", () => {
	const tile = generateTile(7, 14, -9, SPACING);
	expect({
		heights: checksum(tile.heights),
		pixels: checksum(tile.pixels),
	}).toEqual(GOLDEN);
});

test("an unsupported spacing is refused", () => {
	expect(() => generateTile(7, 0, 0, 32)).toThrow();
	expect(() => generateTile(7, 0, 0, 3)).toThrow();
});
