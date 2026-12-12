import { expect, test } from "vitest";
import { coverCrop } from "./frame-capture";

test("crops a wide or tall frame to 16:9 around its centre", () => {
	expect(coverCrop(1920, 1080, 480, 270)).toEqual({
		x: 0,
		y: 0,
		w: 1920,
		h: 1080,
	});
	expect(coverCrop(1000, 1000, 480, 270)).toEqual({
		x: 0,
		y: 218.75,
		w: 1000,
		h: 562.5,
	});
	expect(coverCrop(2560, 1080, 480, 270)).toEqual({
		x: 320,
		y: 0,
		w: 1920,
		h: 1080,
	});
});
