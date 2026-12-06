import { expect, test } from "vitest";
import { defaultSound, loadSound } from "./settings-sound";

test("stored sound settings keep valid volumes and fall back on the rest", () => {
	expect(loadSound()).toEqual(defaultSound);
	expect(
		loadSound({ master: 0.3, music: 2, ambience: -1, background: true }),
	).toEqual({ ...defaultSound, master: 0.3, background: true });
});
