import { expect, test } from "vitest";
import { rightClick } from "./right-click";

test("a right click takes the primary action of what is under the pointer", () => {
	const at = { leader: 0, selected: true };
	expect(rightClick("dog-2", at)).toEqual({ type: "attack", dog: 2 });
	expect(rightClick("member-1", at)).toEqual({ type: "member", index: 1 });
	expect(rightClick("chest-3", at)).toEqual({ type: "loot", id: "chest-3" });
	expect(rightClick(undefined, at)).toEqual({ type: "move" });
});

test("the leader itself, a hostile without a selection and a queued order move", () => {
	expect(rightClick("member-0", { leader: 0, selected: true })).toEqual({
		type: "move",
	});
	expect(rightClick("dog-0", { leader: 0, selected: false })).toEqual({
		type: "move",
	});
	for (const key of ["dog-1", "member-1", "bag-2"])
		expect(rightClick(key, { leader: 0, selected: true, queue: true })).toEqual(
			{
				type: "move",
			},
		);
});
