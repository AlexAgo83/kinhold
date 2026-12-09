import { expect, test } from "vitest";
import {
	faceLandmarks,
	faceOffset,
	faceSeam,
	faceValues,
	faceWeights,
} from "./face-shape";

// A small patch shaped like the man's: 19 cm tall, nose tip forward, the bottom and side rows on the scalp.
const patch = [
	[0, 1.577, 0.07],
	[-0.07, 1.62, 0.02],
	[0.07, 1.62, 0.02],
	[0, 1.594, 0.086],
	[0, 1.657, 0.115],
	[0.004, 1.65, 0.105],
	[0.03, 1.699, 0.09],
	[0, 1.769, 0.08],
].flat();
const scalp = [
	0, 1.577, 0.07, -0.07, 1.62, 0.02, 0.07, 1.62, 0.02, 0, 1.769, 0.08,
];

test("face settings clamp to -1..1 and read 0 when missing or broken", () => {
	const values = faceValues({ nose: 4, chin: -0.5, jaw: Number.NaN });
	expect(values).toMatchObject({ nose: 1, chin: -0.5, jaw: 0, shape: 0 });
	expect(Object.values(faceValues(undefined)).every((v) => v === 0)).toBe(true);
});

test("the seam with the scalp stays put and a neutral face does not move", () => {
	const seam = faceSeam(patch, scalp);
	expect(seam).toEqual(scalp);
	const weights = faceWeights(patch, seam);
	expect([...weights].filter((weight) => weight === 0)).toHaveLength(4);
	const face = faceLandmarks(patch);
	expect(face.nose).toEqual([0, 1.657, 0.115]);
	expect(faceOffset(0, 1.657, 0.115, face, faceValues({}))).toEqual([0, 0, 0]);
});

test("a larger nose pushes its tip forward and a longer chin drops", () => {
	const face = faceLandmarks(patch);
	const [, , tip] = faceOffset(0, 1.657, 0.115, face, faceValues({ nose: 1 }));
	expect(tip).toBeGreaterThan(0.005);
	const [, chin] = faceOffset(0, 1.594, 0.086, face, faceValues({ chin: 1 }));
	expect(chin).toBeLessThan(-0.005);
	const [wide] = faceOffset(0.05, 1.6, 0.05, face, faceValues({ jaw: 1 }));
	expect(wide).toBeGreaterThan(0);
});

test("a follower far from the face surface does not move", () => {
	const seam = faceSeam(patch, scalp);
	const [near, far] = faceWeights([0, 1.65, 0.1, 0, 1.65, -0.1], seam, patch);
	expect(near).toBeGreaterThan(0.5);
	expect(far).toBe(0);
});
