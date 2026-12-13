import { expect, test } from "vitest";
import { swimmerHeight, swimPose, swimSink } from "./swimmers";

const ground = () => -2;
const water = { afloat: (x: number) => x > 0, surface: () => 0.5 };

test("a swimmer is drawn at the surface less its sink, anything else on the ground", () => {
	expect(swimmerHeight(water, ground, 3, 0, swimSink.figure)).toEqual({
		y: 0.5,
		afloat: true,
	});
	expect(swimmerHeight(water, ground, 3, 0, swimSink.wolf).y).toBeCloseTo(
		-0.2,
		9,
	);
	expect(swimmerHeight(water, ground, -3, 0, swimSink.deer)).toEqual({
		y: -2,
		afloat: false,
	});
	expect(swimmerHeight(undefined, ground, 3, 0, 0)).toEqual({
		y: -2,
		afloat: false,
	});
	expect(swimPose(true)).toBe("swim");
	expect(swimPose(false)).toBe("tread");
});
