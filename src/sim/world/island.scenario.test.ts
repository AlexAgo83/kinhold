import { describe, expect, it } from "vitest";
import { coarseHeightAt } from "./coarse-field";
import { islandLand, seaFloor, seaLevel } from "./island";
import { places } from "./world-plan";

describe("the sea level", () => {
	it("keeps the sea level between the sea floor and every inland ground, so no hollow is flooded", () => {
		expect(seaLevel).toBeGreaterThan(seaFloor);
		for (const seed of [4101, 9277, 7])
			for (let x = -10240; x < 22528; x += 1024)
				for (let y = -16384; y < 16384; y += 1024)
					if (islandLand(seed, x, y) >= 1)
						expect(coarseHeightAt(seed, x, y)).toBeGreaterThan(seaLevel + 2);
	});
});

describe("the shore", () => {
	it("rises from the waterline over a shelf, not as a cliff", () => {
		// Rays leave the middle of the island; the grade is taken over 200 m windows from the shore to 1.5 km inland, leaving
		// out the windows within 1.4 km of a place (land is kept round places whatever their height).
		const seed = 11;
		const grades: number[] = [];
		for (let degrees = 0; degrees < 360; degrees += 4) {
			const dx = Math.cos((degrees * Math.PI) / 180);
			const dy = Math.sin((degrees * Math.PI) / 180);
			let r = 20000;
			while (
				r > 0 &&
				coarseHeightAt(seed, 6144 + dx * r, dy * r) < seaLevel + 1
			)
				r -= 100;
			if (r <= 0 || r >= 19900) continue;
			let previous = coarseHeightAt(seed, 6144 + dx * r, dy * r);
			for (let back = 200; back <= 1500; back += 200) {
				const x = 6144 + dx * (r - back);
				const y = dy * (r - back);
				const height = coarseHeightAt(seed, x, y);
				if (!places.some((p) => Math.hypot(p.x - x, p.y - y) < 1400))
					grades.push((Math.abs(height - previous) / 200) * 100);
				previous = height;
			}
		}
		grades.sort((a, b) => a - b);
		expect(grades.length).toBeGreaterThan(400);
		// Measured on seed 11: median 5 percent, 95th percentile 54 percent (it was about 100 percent without the shelf).
		expect(grades[Math.floor(grades.length * 0.5)]).toBeLessThan(10);
		expect(grades[Math.floor(grades.length * 0.95)]).toBeLessThan(70);
	});
});
