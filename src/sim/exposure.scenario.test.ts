import { expect, test } from "vitest";
import { exposure, warmth } from "./exposure";

const shirt = ["shirt"];
const dressed = ["shirt", "tunic", "trousers", "boots-riding"];
const cloaked = [...dressed, "cloak", "hood"];

test("worn wool keeps warm, and a generated variant as much as its family", () => {
	expect(warmth(shirt)).toBe(1);
	expect(warmth(dressed)).toBe(7);
	expect(warmth(["boots-riding"])).toBe(warmth(["boots"]));
	expect(warmth(["sword:rightHand", "pack"])).toBe(0);
});

test("a day without rain asks nothing of anyone", () => {
	expect(
		exposure({ night: false, rain: false, garments: [], fire: false }),
	).toEqual({
		state: "warm",
		fatigue: 0,
		health: 0,
	});
});

test("a cold night wears a member in a shirt down, slowly", () => {
	const bare = exposure({
		night: true,
		rain: false,
		garments: shirt,
		fire: false,
	});
	expect(bare.state).toBe("cold");
	expect(bare.fatigue).toBe(5);
	expect(bare.health).toBeCloseTo(1.5);
});

test("dressed, the same night costs nothing: they are covered", () => {
	expect(
		exposure({ night: true, rain: false, garments: dressed, fire: false }),
	).toEqual({
		state: "covered",
		fatigue: 0,
		health: 0,
	});
});

test("by a lit fire nobody is cold, whatever they wear", () => {
	expect(
		exposure({ night: true, rain: true, garments: [], fire: true }).state,
	).toBe("warm");
});

test("rain at night soaks a dressed member through; a cloak and hood keep it off", () => {
	const wet = exposure({
		night: true,
		rain: true,
		garments: dressed,
		fire: false,
	});
	expect(wet.state).toBe("soaked");
	expect(wet.fatigue).toBe(3);
	expect(
		exposure({ night: true, rain: true, garments: cloaked, fire: false }).state,
	).toBe("covered");
	// Rain by day is borne dressed, not in a shirt.
	expect(
		exposure({ night: false, rain: true, garments: dressed, fire: false })
			.state,
	).toBe("covered");
	expect(
		exposure({ night: false, rain: true, garments: shirt, fire: false }).state,
	).toBe("soaked");
});
