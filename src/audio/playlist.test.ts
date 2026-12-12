import { expect, test } from "vitest";
import { ambientPlaylist } from "./playlist";

/** A small seeded generator, so the order is the same on every run. */
function seeded(seed: number) {
	let state = seed;
	return () => {
		state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
		return state / 2_147_483_648;
	};
}

const tracks = ["a", "b", "c", "d", "e", "f"];
const draw = (seed: number, count: number) => {
	const list = ambientPlaylist(tracks, seeded(seed), { mode: () => "shuffle" });
	return Array.from({ length: count }, () => list.next());
};

test("the playlist never plays the same track twice in a row, and reaches every track", () => {
	const order = draw(7, 200);
	for (let index = 1; index < order.length; index++)
		expect(order[index]).not.toBe(order[index - 1]);
	expect(new Set(order)).toEqual(new Set(tracks));
});

test("the same seed draws the same order", () => {
	expect(draw(3, 30)).toEqual(draw(3, 30));
	expect(draw(3, 30)).not.toEqual(draw(4, 30));
});

test("a dropped track never comes back, and an emptied playlist has nothing left", () => {
	const list = ambientPlaylist(["a", "b"], seeded(1));
	list.drop("a");
	expect([list.next(), list.next()]).toEqual(["b", "b"]);
	list.drop("b");
	expect(list.next()).toBeUndefined();
});

test("cycle keeps manifest order, skips disabled tracks and wraps", () => {
	const disabled = new Set(["b"]);
	const list = ambientPlaylist(["a", "b", "c"], seeded(1), {
		enabled: (track) => !disabled.has(track),
	});
	expect([list.next(), list.next(), list.next()]).toEqual(["a", "c", "a"]);
	disabled.add("a");
	expect(list.next()).toBe("c");
	disabled.add("c");
	expect(list.next()).toBeUndefined();
});

test("shuffle never picks a disabled track or immediately repeats the previous track", () => {
	const list = ambientPlaylist(["a", "b", "c"], () => 0, {
		previous: "a",
		mode: () => "shuffle",
		enabled: (track) => track !== "b",
	});
	expect([list.next(), list.next(), list.next()]).toEqual(["c", "a", "c"]);
});

test("repeat keeps the current track until it is skipped or disabled", () => {
	const disabled = new Set<string>();
	const list = ambientPlaylist(["a", "b", "c"], () => 0, {
		mode: () => "repeat",
		enabled: (track) => !disabled.has(track),
	});
	expect([list.next(), list.next(), list.next(true), list.next()]).toEqual([
		"a",
		"a",
		"b",
		"b",
	]);
	disabled.add("b");
	expect(list.next()).toBe("c");
});
