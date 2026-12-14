import { expect, test } from "vitest";
import { fordPlants } from "../render/ford-plants";
import { createDressing } from "../sim/world/dressing";

/**
 * The flowers' ceilings, in candidates per hectare at the thickest dressing (ceiling times the dressing's peak
 * weight, before the clump mask and the fertility field thin it). Measured on seeds 11 and 7 with the real scatter,
 * the three flowers together stay near 250 instances in a 60 m radius on average, and under 600 in the densest patch.
 */
const ceilings = { heather_01: 260, poppy_01: 520, cornflower_01: 364 };

test("flower ceilings stay sparse", () => {
	const plants = fordPlants({
		mix: () => [1, 0, 0],
		river: () => 100,
		centre: undefined,
	});
	const peak = createDressing(11).peak;
	const kinds = {
		heather_01: "heather",
		poppy_01: "poppy",
		cornflower_01: "cornflower",
	} as const;
	for (const [id, kind] of Object.entries(kinds)) {
		const plant = plants.find((candidate) => candidate.id === id);
		const maximum = (plant?.density ?? 0) * peak[kind] * 10000;
		expect(maximum).toBeCloseTo(ceilings[id as keyof typeof ceilings], 0);
	}
});
