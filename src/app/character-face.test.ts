import { expect, test } from "vitest";
import { faceShapeKeys } from "../render/face-shape";
import { faceSettings, faceSliders } from "../ui/character-face";

test("the creator's face sliders are the settings the renderer shapes", () => {
	expect(faceSliders.map(([key]) => key)).toEqual([...faceShapeKeys]);
});

test("stored face settings keep known keys, clamped to the slider step", () => {
	expect(faceSettings({ shape: -2, eyes: 0.123, mouth: 0, x: 1 })).toEqual({
		shape: -1,
		eyes: 0.12,
	});
	expect(faceSettings("broken")).toEqual({});
});
