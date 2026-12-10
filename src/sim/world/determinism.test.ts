import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { checksum } from "./checksum";
import { hash32, hashUnit } from "./hash";
import { valueNoise } from "./noise";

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

test("the checksum reads wider elements least significant byte first", () => {
	expect(checksum(new Uint16Array([0x0201, 0x0403]))).toBe(
		checksum(new Uint8Array([1, 2, 3, 4])),
	);
	expect(checksum(new Uint32Array([0x04030201]))).toBe(
		checksum(new Uint8Array([1, 2, 3, 4])),
	);
	expect(checksum(new Uint8Array(0))).toBe(0x811c9dc5);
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
