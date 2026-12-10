import { expect, test } from "vitest";
import { bandits, type Dog, stepPack } from "../sim/pack";
import { raiderGarments, raiders, spoils } from "./region-pack-support";

const lead = { x: 100, y: 100 };

test("raiders come on some days, by day, once, and the same ones every time", () => {
	const days = Array.from({ length: 30 }, (_, day) => day + 1);
	const coming = days.filter((day) => raiders(day, 10, lead, -1, 20));
	expect(coming.length).toBeGreaterThan(5);
	expect(coming.length).toBeLessThan(25);
	const day = coming[0] ?? 0;
	expect(raiders(day, 10, lead, -1, 20)).toEqual(
		raiders(day, 10, lead, -1, 20),
	);
	expect(raiders(day, 20, lead, -1, 20)).toBeUndefined();
	expect(raiders(day, 10, lead, day, 20)).toBeUndefined();
});

test("a raider cuts with its blade and leaves it on the body, in its hand, with all it wore and a ration", () => {
	const band = bandits({ x: 0, y: 0 }, 3);
	const raider = band[0] as Dog;
	expect(["sword", "knife"]).toContain(raider.weapon);
	expect(spoils(raider)).toEqual([
		...(raider.gear ?? []).map(({ kind, slot }) => ({ kind, slot })),
		"rations",
	]);
	expect(spoils(raider)).toContainEqual({
		kind: raider.weapon,
		slot: "rightHand",
	});
	expect(spoils({ kind: undefined } as never)).toEqual(["meat", "meat"]);
	expect(stepPack).toBeTypeOf("function");
});

test("a raider from an older save leaves the gear its seed draws, with the blade it carried", () => {
	const older = { kind: "bandit", weapon: "sword", seed: 4 } as Dog;
	expect(spoils(older)).toContainEqual({ kind: "sword", slot: "rightHand" });
	expect(spoils(older).at(-1)).toBe("rations");
	expect(spoils({ ...older, seed: undefined })).toEqual([
		{ kind: "sword", slot: "rightHand" },
		"rations",
	]);
});

test("a raider shows what it wears: two raiders in different gear look different, and an older save shows its seed's gear", () => {
	const [light, heavy] = [1, 9].map(
		(day) => bandits({ x: 0, y: 0 }, day, 1)[0] as Dog,
	);
	const lightLook = raiderGarments(light as Dog);
	const heavyLook = raiderGarments(heavy as Dog);
	expect(lightLook).toContain(`${light?.weapon}:rightHand`);
	expect(heavyLook).toContain("tunic");
	expect(lightLook).not.toEqual(heavyLook);
	const older = {
		...light,
		gear: undefined,
		profile: undefined,
		weapon: "sword",
	} as Dog;
	expect(raiderGarments(older)).toContain("sword:rightHand");
	expect(raiderGarments({ ...older, seed: undefined })).toBeUndefined();
});
