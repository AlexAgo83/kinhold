import { expect, test } from "vitest";
import { checksum } from "./checksum";
import { coarseHeightAt, generateCoarseField } from "./coarse-field";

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

const PINNED_HEIGHTS = 1022796599;
const PINNED_WEIGHTS = 410616138;

test("the coarse field is pinned: any change of the algorithm changes these checksums", () => {
	const field = generateCoarseField(7, 32);
	expect(field.side).toBe(33);
	expect(checksum(field.heights)).toBe(PINNED_HEIGHTS);
	expect(checksum(field.weights)).toBe(PINNED_WEIGHTS);
});
