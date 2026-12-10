import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { checksum } from "./checksum";
import { hash32, hashUnit } from "./hash";
import { fractalNoise, valueNoise } from "./noise";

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

test("the same seed and inputs give the same hash, whatever was hashed before", () => {
	const first = hash32(12345, 3, 10, -20);
	hash32(99, 1, 5, 5);
	hash32(12345, 3, 11, -20);
	expect(hash32(12345, 3, 10, -20)).toBe(first);
	expect(hashUnit(12345, 3, 10, -20)).toBe(first / 4294967296);
});

test("different seeds, layers and positions give different hashes", () => {
	const base = hash32(1, 1, 0, 0);
	expect(hash32(2, 1, 0, 0)).not.toBe(base);
	expect(hash32(1, 2, 0, 0)).not.toBe(base);
	expect(hash32(1, 1, 1, 0)).not.toBe(base);
	expect(hash32(1, 1, 0, 1)).not.toBe(base);
	expect(hash32(1, 1, 1, 0)).not.toBe(hash32(1, 1, 0, 1));
});

test("hashed units stay in [0, 1) and spread over the range", () => {
	let low = 1;
	let high = 0;
	for (let x = -50; x < 50; x++) {
		const unit = hashUnit(42, 0, x, 3 * x);
		expect(unit).toBeGreaterThanOrEqual(0);
		expect(unit).toBeLessThan(1);
		low = Math.min(low, unit);
		high = Math.max(high, unit);
	}
	expect(low).toBeLessThan(0.1);
	expect(high).toBeGreaterThan(0.9);
});

test("noise is continuous across lattice lines and stays in [0, 1)", () => {
	for (let step = -20; step < 20; step++) {
		const x = step * 0.37;
		const here = valueNoise(5, 2, x, 1.25);
		const nearby = valueNoise(5, 2, x + 1e-9, 1.25);
		expect(Math.abs(here - nearby)).toBeLessThan(1e-6);
		expect(here).toBeGreaterThanOrEqual(0);
		expect(here).toBeLessThan(1);
	}
});

test("the same tile twice, alone or after other tiles, is equal byte for byte", () => {
	const alone = heightSample(7, 64, 128);
	heightSample(7, 0, 0);
	heightSample(8, 64, 128);
	const after = heightSample(7, 64, 128);
	expect(checksum(after)).toBe(checksum(alone));
	expect(Array.from(after)).toEqual(Array.from(alone));
});

test("neighbouring samples agree on their shared edge", () => {
	const west = heightSample(7, 0, 0);
	const east = heightSample(7, SIZE - 1, 0);
	for (let row = 0; row < SIZE; row++) {
		expect(east[row * SIZE]).toBe(west[row * SIZE + SIZE - 1]);
	}
});

test("a different seed gives a different checksum", () => {
	expect(checksum(heightSample(8, 0, 0))).not.toBe(
		checksum(heightSample(7, 0, 0)),
	);
	expect(checksum(hashSample(2))).not.toBe(checksum(hashSample(1)));
});

test("the checksum reads wider elements least significant byte first", () => {
	expect(checksum(new Uint16Array([0x0201, 0x0403]))).toBe(
		checksum(new Uint8Array([1, 2, 3, 4])),
	);
	expect(checksum(new Uint32Array([0x04030201]))).toBe(
		checksum(new Uint8Array([1, 2, 3, 4])),
	);
	expect(checksum(new Uint8Array(0))).toBe(0x811c9dc5);
});

test("golden checksums pin the algorithms: any change of the generator fails here", () => {
	expect(checksum(hashSample(1))).toBe(2992858790);
	expect(checksum(heightSample(7, 0, 0))).toBe(329684363);
	expect(checksum(heightSample(7, 64, 128))).toBe(1065145914);
});

test("nothing under src/sim/world reads implementation defined math, randomness or the clock", () => {
	const forbidden = new RegExp(
		`Math\\.(${["random", "sin", "cos", "tan", "exp", "pow", "log", "atan2"].join("|")})\\b|Date\\.now|${["new", "Date"].join(" ")}`,
	);
	const directory = new URL(".", import.meta.url);
	for (const name of readdirSync(directory)) {
		if (!name.endsWith(".ts")) continue;
		const text = readFileSync(new URL(name, directory), "utf8");
		expect(forbidden.test(text), name).toBe(false);
	}
});
