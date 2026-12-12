import { expect, test } from "vitest";
import { generateTile } from "./tile-field";

// The plants grow on the meadow share of the ground mix (src/render/ford-plants.ts). On the hills of the
// generated start a slope wore the ground to bare earth at the plain rate: tile 0,1 of seed 7 kept a meadow
// share of 0.47, under 0.3 on 38 percent of it, where the baked square keeps 0.79 and nowhere under 0.3
// (M-2064, measured with tools/flora-density.mjs). Thistlewake's meadow now wears at half the rate: 0.66,
// under 0.3 on 9 percent, and over the four start tiles every plant kind lands within 25 percent of the baked.
test("the hills of the generated start keep a meadow, as the baked square does", () => {
	const tile = generateTile(7, 0, 1, 8);
	let meadow = 0;
	let bare = 0;
	const count = tile.pixels.length / 4;
	for (let at = 0; at < tile.pixels.length; at += 4) {
		const share =
			(1 - (tile.pixels[at + 1] as number) / 255) *
			(1 - (tile.pixels[at + 2] as number) / 255);
		meadow += share;
		if (share < 0.3) bare++;
	}
	expect(meadow / count).toBeGreaterThan(0.6);
	expect(bare / count).toBeLessThan(0.15);
});
