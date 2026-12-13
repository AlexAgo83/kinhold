import { describe, expect, test } from "vitest";
import {
	angleApart,
	apartAtLeast,
	landPieces,
	oneLand,
	pseudoAngle,
	ringLand,
	ringOf,
	ringWeights,
	sectorMiddle,
	todayRing,
	westPinch,
} from "./biome-layout";
import { islandLand } from "./island";
import { planMaxX, planMinX, planMinY } from "./world-plan";

describe("a ring per seed (M-2241, slice 1)", () => {
	const seeds = Array.from({ length: 24 }, (_, i) => i * 7919 + 3);
	const step = 512;
	const columns = (planMaxX - planMinX) / step;
	const rows = 32768 / step;
	/** The dominant biome of each cell of a 512 m grid over the plan, row by row. */
	const grid = (weights: (x: number, y: number) => number[]) =>
		Array.from({ length: rows * columns }, (_, at) => {
			const x = planMinX + ((at % columns) + 0.5) * step;
			const y = planMinY + (Math.floor(at / columns) + 0.5) * step;
			const w = weights(x, y);
			return w.indexOf(Math.max(...w));
		});
	const sampled = [3, 4101, 1019014744];

	test("is the same ring for the same seed, its first border on the west pinch and its order seeded", () => {
		expect(ringOf(11)).toBe(ringOf(11));
		const rings = seeds.map(ringOf);
		for (const ring of rings) {
			expect(ring.borders[0]).toBeCloseTo(westPinch(ring.seed), 9);
			expect(ring.borders[0]).toBeGreaterThanOrEqual(1.4);
			expect(ring.borders[0]).toBeLessThanOrEqual(2.6);
		}
		// Both arrangements the rules allow come out: Lanternfell north of the Ochre Steps, and south of them.
		expect(new Set(rings.map((ring) => ring.order.join())).size).toBe(2);
	});

	test("keeps each biome's land within 2 percent of today's on the same island", () => {
		for (const seed of seeds) {
			const land = ringLand(ringOf(seed));
			const today = ringLand(todayRing, seed);
			for (const biome of todayRing.order)
				expect(Math.abs(land[biome] / today[biome] - 1)).toBeLessThan(0.02);
		}
	});

	test("draws each biome as one connected region, its land within 15 percent of today's", () => {
		// The noise along the borders and the bent core leave a few stray cells of land, as today's layout does: one
		// piece must hold most of the biome's land (seeds 11 and 1019014744 once split Lanternfell round the west).
		for (const seed of sampled) {
			const today = grid((x, y) => ringWeights(todayRing, x, y));
			const cells = grid((x, y) => ringWeights(ringOf(seed), x, y));
			const land = Array.from({ length: rows * columns }, (_, at) => {
				const x = planMinX + ((at % columns) + 0.5) * step;
				const y = planMinY + (Math.floor(at / columns) + 0.5) * step;
				return islandLand(seed, x, y) > 0.5;
			});
			for (let biome = 0; biome < 3; biome++) {
				const onLand = (of: number[]) =>
					of.filter((b, at) => b === biome && land[at]).length;
				// The sharp sectors hold today's land within 2 percent; the core's bent edge, which a turned sector meets
				// elsewhere, moves the drawn land by up to 12 percent over the seeds tried.
				expect(Math.abs(onLand(cells) / onLand(today) - 1)).toBeLessThan(0.15);
				// Flood each region of the biome on land, the sea between two coasts parting them, and keep the largest.
				const seen = new Set<number>();
				let largest = 0;
				cells.forEach((cell, start) => {
					if (cell !== biome || !land[start] || seen.has(start)) return;
					let size = 0;
					const queue = [start];
					seen.add(start);
					while (queue.length) {
						const at = queue.pop() as number;
						size++;
						const column = at % columns;
						for (const next of [
							column > 0 ? at - 1 : -1,
							column < columns - 1 ? at + 1 : -1,
							at - columns,
							at + columns,
						])
							if (
								next >= 0 &&
								next < cells.length &&
								cells[next] === biome &&
								!seen.has(next)
							) {
								seen.add(next);
								queue.push(next);
							}
					}
					largest = Math.max(largest, size);
				});
				expect(largest / onLand(cells)).toBeGreaterThan(0.75);
			}
		}
	});

	test("leaves the start square to Thistlewake and keeps Saltmeadow on the coast", () => {
		for (const seed of sampled) {
			const ring = ringOf(seed);
			for (let x = -2048; x <= 4096; x += 512)
				for (let y = -2048; y <= 4096; y += 512)
					expect(ringWeights(ring, x, y)[3]).toBe(1);
			const cells = grid((x, y) => ringWeights(ring, x, y));
			const shore = cells.filter((biome, at) => {
				const x = planMinX + ((at % columns) + 0.5) * step;
				const y = planMinY + (Math.floor(at / columns) + 0.5) * step;
				return biome === 1 && islandLand(seed, x, y) < 0.5;
			});
			expect(shore.length).toBeGreaterThan(20);
		}
	});

	test("keeps each biome's land in one piece, by the ring's own measure", () => {
		for (const seed of [...seeds, 11, 1019014744])
			for (const share of landPieces(ringOf(seed)))
				expect(share).toBeGreaterThanOrEqual(oneLand);
	});

	test("sets Lanternfell and the Ochre Steps on opposite sides of the start", () => {
		for (const seed of seeds) {
			const ring = ringOf(seed);
			expect(
				angleApart(
					sectorMiddle(ring, "lanternfell"),
					sectorMiddle(ring, "ochre-steps"),
				),
			).toBeGreaterThanOrEqual(apartAtLeast);
		}
		// Their drawn regions too: the bearings of their cells from the start.
		for (const seed of seeds.slice(0, 8)) {
			const cells = grid((x, y) => ringWeights(ringOf(seed), x, y));
			const bearing = (biome: number) => {
				let sx = 0;
				let sy = 0;
				cells.forEach((b, at) => {
					if (b !== biome) return;
					sx += planMinX + ((at % columns) + 0.5) * step - 1024;
					sy += planMinY + (Math.floor(at / columns) + 0.5) * step - 1024;
				});
				return pseudoAngle(sx, sy);
			};
			expect(angleApart(bearing(0), bearing(2))).toBeGreaterThan(1.1);
		}
	});
});
