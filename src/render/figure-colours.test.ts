import { expect, test } from "vitest";
import { recolourIris } from "./figure-colours";

// A 40x40 eye: a white field, a brown iris of radius 3 around a black pupil in the middle.
function eye() {
	const size = 40;
	const pixels = new Uint8Array(size * size * 4);
	for (let y = 0; y < size; y++)
		for (let x = 0; x < size; x++) {
			const d = Math.hypot(x - 20, y - 20);
			const colour =
				d < 1.5 ? [10, 8, 4] : d < 3.5 ? [103, 74, 46] : [230, 225, 220];
			pixels.set([...colour, 255], 4 * (y * size + x));
		}
	return pixels;
}
const at = (pixels: Uint8Array, x: number, y: number) => [
	...pixels.subarray(4 * (y * 40 + x), 4 * (y * 40 + x) + 3),
];

test("the iris takes the new colour while the pupil stays dark and the white stays", () => {
	const source = eye();
	const blue = recolourIris(source, 40, 40, "#4a7bb0");
	const [r, g, b] = at(blue, 22, 20);
	expect(b).toBeGreaterThan(r ?? 0);
	expect(b).toBeGreaterThan(g ?? 0);
	// The pupil takes the colour at its own darkness: it stays near black.
	expect(Math.max(...at(blue, 20, 20))).toBeLessThan(25);
	expect(at(blue, 2, 2)).toEqual(at(source, 2, 2));
	expect(recolourIris(source, 40, 40, "blue")).toEqual(source);
});
