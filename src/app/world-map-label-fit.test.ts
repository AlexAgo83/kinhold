import { describe, expect, it } from "vitest";
import { createExplored } from "../sim/world-explored";
import { createPlaceStates } from "../sim/world-places";
import en from "../ui/catalogs/en.json";
import { mapLabels } from "./world-map-image-labels";
import { biomeBox, boxesOverlap, fitBiomeLabels } from "./world-map-label-fit";

describe("fitBiomeLabels", () => {
	it("detects overlapping and separate boxes", () => {
		const a = { x: 0, y: 0, w: 10, h: 10 };
		expect(boxesOverlap(a, { x: 5, y: 5, w: 10, h: 10 })).toBe(true);
		expect(boxesOverlap(a, { x: 11, y: 0, w: 10, h: 10 })).toBe(false);
	});

	it("keeps the first label and moves the colliding one clear", () => {
		const one = { px: 500, py: 500, text: "LANTERNFELL" };
		const two = { px: 520, py: 505, text: "THISTLEWAKE" };
		const [first, second] = fitBiomeLabels([one, two], 1024);
		if (!first || !second) throw new Error("two spots expected");
		expect(first).toEqual({ px: 500, py: 500 });
		expect(
			boxesOverlap(
				biomeBox({ ...first, text: one.text }, 1),
				biomeBox({ ...second, text: two.text }, 1),
			),
		).toBe(false);
	});

	it("keeps clear of an obstacle such as a place name", () => {
		const text = "LANTERNFELL";
		const mark = { x: 480, y: 495, w: 80, h: 18 };
		const [spot] = fitBiomeLabels(
			[{ px: 500, py: 500, text }],
			1024,
			undefined,
			[mark],
		);
		if (!spot) throw new Error("a spot expected");
		expect(boxesOverlap(biomeBox({ ...spot, text }, 1), mark)).toBe(false);
	});

	it("pulls a label back inside the frame", () => {
		const [fit] = fitBiomeLabels(
			[{ px: 3, py: 1020, text: "SALTMEADOW" }],
			1024,
		);
		if (!fit) throw new Error("a spot expected");
		const box = biomeBox({ ...fit, text: "SALTMEADOW" }, 1);
		expect(box.x).toBeGreaterThanOrEqual(0);
		expect(box.y + box.h).toBeLessThanOrEqual(1024);
	});

	it.each([11, 7, 1])(
		"leaves no two biome names touching on seed %i",
		(seed) => {
			const labels = mapLabels({
				seed,
				explored: createExplored(),
				places: createPlaceStates(),
				msg: (key) => (en as Record<string, string>)[key] ?? key,
			}).filter((label) => label.kind === "biome");
			const boxes = labels.map((label) => biomeBox(label, 1));
			for (const [i, a] of boxes.entries())
				for (const b of boxes.slice(i + 1))
					expect(boxesOverlap(a, b)).toBe(false);
			for (const box of boxes) {
				expect(box.x).toBeGreaterThanOrEqual(0);
				expect(box.x + box.w).toBeLessThanOrEqual(1024);
			}
		},
	);
});
