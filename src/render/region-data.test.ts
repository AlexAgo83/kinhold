import { readFileSync, statSync } from "node:fs";
import { beforeAll, expect, test } from "vitest";
import type { Region } from "./region-terrain";

const root = new URL("../../assets/region/thistlewake/", import.meta.url);
const region: Region = JSON.parse(
	readFileSync(new URL("region.json", root), "utf8"),
);
const grid = region.cells + 1;
const files = new Map<string, Buffer>();

beforeAll(() => {
	for (const [x, z] of region.tiles)
		files.set(`${x}:${z}`, readFileSync(new URL(`tile-${x}-${z}.bin`, root)));
});

test("ships a centred world and 36 height tiles within the asset budget", () => {
	const { world, start } = region;
	expect(world.cells).toBe(1024);
	expect(world.cell).toBe(32);
	expect(region.cells).toBe(512);
	expect(region.cell).toBe(2);
	expect(world.origin + (world.cells * world.cell) / 2).toBe(1024);
	expect(start).toEqual({ x: 1030, y: 1030 });
	expect([...files.keys()].sort()).toEqual(
		Array.from(
			{ length: 36 },
			(_, i) => `${(i % 6) - 2}:${Math.floor(i / 6) - 2}`,
		).sort(),
	);
	const worldBytes = statSync(new URL(world.height, root)).size;
	expect(worldBytes).toBe(1025 ** 2 * 2);
	let bytes =
		worldBytes +
		statSync(new URL(world.colour, root)).size +
		statSync(new URL("region.json", root)).size;
	for (const [x, z] of region.tiles) {
		const height = files.get(`${x}:${z}`);
		expect(height?.byteLength).toBe(513 ** 2 * 2);
		bytes +=
			(height?.byteLength ?? 0) +
			statSync(new URL(`tile-${x}-${z}-mix.png`, root)).size;
	}
	expect(bytes).toBeLessThan(40_000_000);
});

test("matches detailed heights on all 60 shared Thistlewake borders", () => {
	let edges = 0;
	let maxStep = 0;
	for (const [x, z] of region.tiles) {
		const current = files.get(`${x}:${z}`);
		if (!current) throw new Error(`Missing heights at ${x}:${z}`);
		const east = files.get(`${x + 1}:${z}`);
		const south = files.get(`${x}:${z + 1}`);
		if (east) edges++;
		if (south) edges++;
		for (let i = 0; i < grid; i++) {
			if (east) {
				const step =
					current.readUInt16LE(2 * (i * grid + grid - 1)) -
					east.readUInt16LE(2 * i * grid);
				maxStep = Math.max(maxStep, Math.abs(step));
			}
			if (south) {
				const step =
					current.readUInt16LE(2 * ((grid - 1) * grid + i)) -
					south.readUInt16LE(2 * i);
				maxStep = Math.max(maxStep, Math.abs(step));
			}
		}
	}
	expect(edges).toBe(60);
	expect((maxStep * (region.max - region.min)) / 65535).toBeLessThan(0.05);
});
