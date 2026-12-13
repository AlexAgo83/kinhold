import { expect, it } from "vitest";
import { parseViewLine, viewLine } from "./view-line";

const view = {
	seed: 4101,
	camera: [1203.46, 88.04, -7612.9],
	target: [1210, 62.5, -7600],
} as const;

it("writes the view as one line to a tenth of a metre", () => {
	expect(viewLine(view)).toBe(
		"seed=4101;cam=1203.5,88,-7612.9;target=1210,62.5,-7600",
	);
});

it("reads the line back, and refuses text that is not one", () => {
	expect(parseViewLine(viewLine(view))).toEqual({
		seed: 4101,
		camera: [1203.5, 88, -7612.9],
		target: [1210, 62.5, -7600],
	});
	expect(parseViewLine("seed=1;cam=1,2;target=1,2,3")).toBeUndefined();
	expect(parseViewLine("hello")).toBeUndefined();
});
