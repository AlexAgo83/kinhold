import { expect, test } from "vitest";
import {
	doublePress,
	markerRange,
	revealKey,
	withinRange,
} from "./loot-reveal";

test("markers show up to 500 metres from the camera and not beyond", () => {
	expect(markerRange).toBe(500);
	expect(withinRange(0)).toBe(true);
	expect(withinRange(500)).toBe(true);
	expect(withinRange(500.1)).toBe(false);
	expect(withinRange(undefined)).toBe(true);
});

test("held shows the markers, a double press keeps them and a single press turns them off", () => {
	let clock = 0;
	const key = revealKey(() => clock);
	expect(key.active).toBe(false);
	// Held: shown while down, gone on release.
	key.press();
	expect(key.active).toBe(true);
	key.release();
	expect(key.active).toBe(false);
	// Two quick presses keep the mode on after release.
	clock += 1000;
	key.press();
	key.release();
	clock += doublePress - 50;
	key.press();
	key.release();
	expect(key.active).toBe(true);
	// A later single press shows while down and then turns the mode off.
	clock += 1000;
	key.press();
	expect(key.active).toBe(true);
	key.release();
	expect(key.active).toBe(false);
});

test("two slow presses do not keep the mode, and losing focus ends it", () => {
	let clock = 0;
	const key = revealKey(() => clock);
	key.press();
	key.release();
	clock += doublePress + 1;
	key.press();
	key.release();
	expect(key.active).toBe(false);
	clock += 10;
	key.press();
	key.release();
	expect(key.active).toBe(true);
	key.reset();
	expect(key.active).toBe(false);
});
