import { afterEach, beforeAll, expect, test, vi } from "vitest";
import {
	detailExtent,
	heightDecoder,
	tileCell,
	tileList,
	tileWindow,
} from "../render/region-tile-source";
import { waterways } from "../sim/world/polylines";
import { createGeneratedTiles, generatedRing } from "./ground-tiles";
import { rendererMix } from "./world-tile-mix";

const square: [number, number][] = [];
for (let x = -2; x <= 3; x++) for (let z = -2; z <= 3; z++) square.push([x, z]);

// Building the rivers of a seed routes them over the ground, once; the first test to need them would pay for it.
beforeAll(() => {
	for (const seed of [1, 7, 12345]) waterways(seed);
});

test("the generated tiles are the start square and a ring round it", () => {
	const ring = generatedRing(square, 2);
	expect(ring).toHaveLength(10 * 10);
	expect(ring).toContainEqual([0, 0]);
	expect(ring).toContainEqual([4, 0]);
	expect(ring).toContainEqual([-4, -4]);
});

test("with no reach the generated tiles are the whole plan", () => {
	const all = generatedRing(square);
	// The plan is 32 by 32 tiles of 1,024 m.
	expect(all).toHaveLength(32 * 32);
	expect(all).toContainEqual([-10, -16]);
	expect(all).toContainEqual([21, 15]);
	expect(all).toContainEqual([14, -9]);
	expect(all.some(([x, z]) => x < -10 || x > 21 || z < -16 || z > 15)).toBe(
		false,
	);
	expect(new Set(all.map(([x, z]) => `${x}:${z}`)).size).toBe(all.length);
});

test("the generated tiles are listed once for the same start square", () => {
	const tiles = createGeneratedTiles(1, { min: 0, max: 1 });
	expect(tiles.around(square)).toBe(tiles.around(square));
});

test("the streaming window is the square of tiles round a tile", () => {
	const ids = tileWindow(3, -5, 2);
	expect(ids).toHaveLength(25);
	expect(ids).toContain("3:-5");
	expect(ids).toContain("1:-7");
	expect(ids).toContain("5:-3");
	expect(ids).not.toContain("6:-5");
});

test("the ring is cut at the edge of the plan", () => {
	expect(generatedRing([[-10, 0]], 1).some(([x]) => x < -10)).toBe(false);
});

test("the tile list keeps the order and drops duplicates", () => {
	const list = tileList([...square, [4, 0], [3, 3]]);
	expect(list).toHaveLength(37);
	expect(list[0]).toEqual({ x: -2, z: -2, id: "-2:-2" });
	expect(list[36]).toEqual({ x: 4, z: 0, id: "4:0" });
});

test("the detail extent grows to the generated tiles", () => {
	const region = {
		regionMin: -2048,
		regionMax: 4096,
		tileSize: 1024,
		tiles: square,
	};
	const generated = {
		around: (): [number, number][] => [
			[-4, 0],
			[5, 5],
		],
		range: { min: 0, max: 1 },
		generate: () => Promise.reject(new Error("unused")),
	};
	expect(detailExtent(region, { around: () => [] })).toEqual({
		min: -2048,
		max: 4096,
	});
	expect(detailExtent(region, generated)).toEqual({ min: -4096, max: 6144 });
	// Streamed over the whole plan, the party may stand anywhere the plan reaches.
	const everywhere = createGeneratedTiles(1, { min: 0, max: 1 });
	expect(detailExtent(region, everywhere)).toEqual({
		min: -16384,
		max: 22528,
	});
});

test("heights decode with the generator's range", () => {
	const made = heightDecoder({ min: -160, max: 640 });
	expect(made(0)).toBe(-160);
	expect(made(65535)).toBe(640);
});

test("generated ground weights become the renderer's earth and pebble fractions", () => {
	// meadow 51, earth 204, pebbles 0: earth is 80% of what is open.
	const out = rendererMix(new Uint8Array([51, 204, 0, 255, 0, 0, 255, 255]));
	expect(out[1]).toBe(204);
	expect(out[2]).toBe(0);
	expect(out[3]).toBe(255);
	// No open ground at all: no earth share, pebbles pass through.
	expect(out[5]).toBe(0);
	expect(out[6]).toBe(255);
	// A mixed pixel: meadow 100, earth 50, pebbles 105 keeps earth / (meadow + earth).
	const mixed = rendererMix(new Uint8Array([100, 50, 105, 255]));
	expect(mixed[1]).toBe(85);
	expect(mixed[2]).toBe(105);
});

class FakeWorker {
	static last: FakeWorker | undefined;
	onmessage: ((event: { data: unknown }) => void) | undefined;
	onerror: (() => void) | undefined;
	posted: unknown[] = [];
	constructor() {
		FakeWorker.last = this;
	}
	postMessage(message: unknown) {
		this.posted.push(message);
	}
}

afterEach(() => {
	vi.unstubAllGlobals();
	FakeWorker.last = undefined;
});

test("a worker that stops fails every waiting request instead of leaving it hanging", async () => {
	vi.stubGlobal("Worker", FakeWorker);
	const tiles = createGeneratedTiles(1, { min: 0, max: 1 });
	const waiting = tiles.generate(4, 0, new AbortController().signal);
	const second = tiles.generate(5, 0, new AbortController().signal);
	FakeWorker.last?.onerror?.();
	await expect(waiting).rejects.toThrow("stopped");
	await expect(second).rejects.toThrow("stopped");
});

test("a reply resolves its own request and a cancelled request rejects", async () => {
	vi.stubGlobal("Worker", FakeWorker);
	const tiles = createGeneratedTiles(1, { min: 0, max: 1 });
	const heights = new ArrayBuffer(2);
	const pixels = new ArrayBuffer(4);
	const done = tiles.generate(4, 0, new AbortController().signal);
	const controller = new AbortController();
	const cancelled = tiles.generate(5, 0, controller.signal);
	controller.abort();
	await expect(cancelled).rejects.toThrow("cancelled");
	FakeWorker.last?.onmessage?.({ data: { id: 1, heights, pixels } });
	await expect(done).resolves.toMatchObject({ heights, pixels });
	// The request carries the seed and the tile, nothing else: every tile is generated the same way.
	expect(FakeWorker.last?.posted[0]).toEqual({ id: 1, seed: 1, x: 4, z: 0 });
});

test("a generation error from the worker rejects the request with its message", async () => {
	vi.stubGlobal("Worker", FakeWorker);
	const tiles = createGeneratedTiles(1, { min: 0, max: 1 });
	const failing = tiles.generate(4, 0, new AbortController().signal);
	FakeWorker.last?.onmessage?.({ data: { id: 1, error: "boom" } });
	await expect(failing).rejects.toThrow("boom");
});

test("a point on the far edge of the square the tiles cover belongs to the last tile behind it", () => {
	expect(tileCell(4096, 1024, 4096)).toBe(3);
	expect(tileCell(4095.9, 1024, 4096)).toBe(3);
	expect(tileCell(4096.1, 1024, 4096)).toBe(4);
	expect(tileCell(-2048, 1024, 4096)).toBe(-2);
	expect(tileCell(0, 1024, 4096)).toBe(0);
});

test("with generated tiles the party may stand on the start square's far edge: it belongs to the tile beside it", () => {
	// The square covers the start square and a ring round it (x -4096 to 6144): only its own far edge is held back.
	expect(tileCell(4096, 1024, 6144)).toBe(4);
	expect(tileCell(6144, 1024, 6144)).toBe(5);
	expect(tileCell(-4096, 1024, 6144)).toBe(-4);
});

test("the start square's own tiles are generated", () => {
	const ring = generatedRing(
		[
			[0, 0],
			[1, 0],
		],
		1,
	);
	expect(ring).toContainEqual([0, 0]);
	expect(ring).toContainEqual([1, 0]);
	expect(ring).toHaveLength(4 * 3);
});
