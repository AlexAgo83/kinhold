import { expect, test } from "vitest";
import { checksum } from "./checksum";
import { hash32 } from "./hash";
import { fractalNoise } from "./noise";

const SIZE = 65;

/** A 65 x 65 sample of fractal noise as uint16 heights, the shape of a reduced generated tile. */
function heightSample(seed: number, originX: number, originY: number) {
	const heights = new Uint16Array(SIZE * SIZE);
	for (let row = 0; row < SIZE; row++) {
		for (let column = 0; column < SIZE; column++) {
			const noise = fractalNoise(
				seed,
				1,
				(originX + column) / 16,
				(originY + row) / 16,
				4,
			);
			heights[row * SIZE + column] = Math.floor(noise * 65535);
		}
	}
	return heights;
}

/** Each sample is computed once per file and shared by the tests (the generator is deterministic). */
const samples = new Map<string, Uint16Array>();
function sample(seed: number, originX: number, originY: number) {
	const key = `${seed},${originX},${originY}`;
	let heights = samples.get(key);
	if (!heights) {
		heights = heightSample(seed, originX, originY);
		samples.set(key, heights);
	}
	return heights;
}

/** A run of raw hashes over a small lattice. */
function hashSample(seed: number) {
	const values = new Uint32Array(32 * 32);
	for (let y = 0; y < 32; y++) {
		for (let x = 0; x < 32; x++) {
			values[y * 32 + x] = hash32(seed, 7, x - 16, y - 16);
		}
	}
	return values;
}

test("the same tile twice, alone or after other tiles, is equal byte for byte", () => {
	const alone = heightSample(7, 64, 128);
	heightSample(7, 0, 0);
	heightSample(8, 64, 128);
	const after = heightSample(7, 64, 128);
	expect(checksum(after)).toBe(checksum(alone));
	expect(Array.from(after)).toEqual(Array.from(alone));
});

test("neighbouring samples agree on their shared edge", () => {
	const west = sample(7, 0, 0);
	const east = sample(7, SIZE - 1, 0);
	for (let row = 0; row < SIZE; row++) {
		expect(east[row * SIZE]).toBe(west[row * SIZE + SIZE - 1]);
	}
});

test("a different seed gives a different checksum", () => {
	expect(checksum(sample(8, 0, 0))).not.toBe(checksum(sample(7, 0, 0)));
	expect(checksum(hashSample(2))).not.toBe(checksum(hashSample(1)));
});

test("golden checksums pin the algorithms: any change of the generator fails here", () => {
	expect(checksum(hashSample(1))).toBe(2992858790);
	expect(checksum(sample(7, 0, 0))).toBe(329684363);
	expect(checksum(sample(7, 64, 128))).toBe(1065145914);
});
