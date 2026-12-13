import { expect, test } from "vitest";
import { checksum } from "./checksum";
import { coarseHeightAt, generateCoarseField } from "./coarse-field";
import { waterways } from "./polylines";

test("the coarse field gives the same bytes for the same seed and others for another", () => {
	const a = generateCoarseField(7, 32);
	const b = generateCoarseField(7, 32);
	expect(checksum(a.heights)).toBe(checksum(b.heights));
	expect(checksum(a.weights)).toBe(checksum(b.weights));
	const differs = [0, 4000, 9000].some(
		(x) => coarseHeightAt(7, x, 700) !== coarseHeightAt(8, x, 700),
	);
	expect(differs).toBe(true);
});

// Re-pinned by M-2001: the gorge of the Great river through the Ochre Steps, and a coarser field kept under it.
// Re-pinned by M-2005: a coarser field carries the slow hills of Thistlewake (horizonHeightAt).
// Re-pinned by M-2049: the horizon follows the whole slow relief of Thistlewake, swells included.
// Re-pinned by M-2056: the horizon opens the Thistlewake hills into the start valley as the tiles do.
// Re-pinned by M-2150: the island shore lowers the ground to the sea floor beyond the coast.
// Re-pinned by M-2188: the rivers meander and the roads sway, which moves their carving.
// Re-pinned by M-2191: the Great river is routed across the start square, so its course north of it moves.
const PINNED_HEIGHTS = 3875678940;
const PINNED_WEIGHTS = 4094735629;

test("the coarse field is pinned: any change of the algorithm changes these checksums", () => {
	const field = generateCoarseField(7, 32);
	expect(field.side).toBe(33);
	expect(checksum(field.heights)).toBe(PINNED_HEIGHTS);
	expect(checksum(field.weights)).toBe(PINNED_WEIGHTS);
});

test("the 128 m field the distant mesh draws stays under the floor of the Ochre gorge", () => {
	// The gorge is narrower than a 128 m cell: read at its corners and blended, the field must not stand
	// above the 32 m ground along the river, or the distant mesh covers the gorge (M-2001).
	const seed = 7;
	const field = generateCoarseField(seed, 4);
	const decode = (value: number) =>
		field.range.min + value * ((field.range.max - field.range.min) / 65535);
	const segments = waterways(seed).rivers.segments;
	let checked = 0;
	for (let k = 0; k < segments.length / 4; k++) {
		const x = segments[k * 4] as number;
		const y = segments[k * 4 + 1] as number;
		if (y > -6000 || y < -15000) continue;
		const u = (x - field.minX) / field.cell;
		const v = (y - field.minY) / field.cell;
		const c = Math.floor(u);
		const r = Math.floor(v);
		const at = (cc: number, rr: number) =>
			decode(field.heights[rr * field.side + cc] ?? 0);
		const blended =
			(at(c, r) * (1 - (u - c)) + at(c + 1, r) * (u - c)) * (1 - (v - r)) +
			(at(c, r + 1) * (1 - (u - c)) + at(c + 1, r + 1) * (u - c)) * (v - r);
		expect(blended).toBeLessThanOrEqual(coarseHeightAt(seed, x, y) + 0.05);
		checked++;
	}
	expect(checked).toBeGreaterThan(20);
});

test("the field of the distant horizon (one sample every 256 m, the code path region-session uses at 128 m) prints its build time", () => {
	// It samples the whole slow relief of Thistlewake since M-2049. The time is printed, not bounded: on a
	// loaded runner the same build took 297 ms and 1142 ms, so a wall-clock bound would test the host.
	const start = performance.now();
	// One sample every 256 m: the same code path as the 128 m field, a quarter of the work. A runner under load
	// took 2.2 s for the 128 m field against 0.5 s here, past the 2 s budget of a scenario test (M-2159).
	const field = generateCoarseField(11, 8);
	console.log(
		`CHECK horizon field seed 11 built in ${(performance.now() - start).toFixed(0)} ms`,
	);
	expect(field.heights.length).toBeGreaterThan(0);
});
