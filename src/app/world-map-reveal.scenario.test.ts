import { expect, it } from "vitest";
import { biomeWeightsAt, coarseHeightAt } from "../sim/world/coarse-field";
import { biomeIds, planMinX, planMinY } from "../sim/world/world-plan";
import { createExplored } from "../sim/world-explored";
import type { Field } from "./world-field";
import { worldMapImage } from "./world-map-image";

/** A coarse field of one cell per two generation tiles (2,048 m), as world-map-image.test.ts builds it. */
function smallField(seed: number): Field {
	const cell = 2048;
	const side = 32768 / cell + 1;
	const metres = new Float32Array(side * side);
	const weights = new Uint8Array(side * side * 4);
	for (let row = 0; row < side; row++)
		for (let column = 0; column < side; column++) {
			const x = planMinX + column * cell;
			const y = planMinY + row * cell;
			const blend = biomeWeightsAt(seed, x, y);
			const index = row * side + column;
			metres[index] = coarseHeightAt(seed, x, y, blend);
			for (let k = 0; k < biomeIds.length; k++)
				weights[index * 4 + k] = Math.round((blend[k] as number) * 255);
		}
	return { seed, stride: 32, side, cell, metres, weights };
}

it("the developer map composes the bare terrain whatever was explored, and the fog again once it is off", () => {
	const image = worldMapImage(smallField(11), 11, 64);
	const fogged = Uint8ClampedArray.from(image.compose(createExplored()));
	expect(fogged).not.toEqual(image.terrain);
	expect(image.compose(createExplored(), true)).toEqual(image.terrain);
	expect(image.compose(createExplored(), false)).toEqual(fogged);
});
