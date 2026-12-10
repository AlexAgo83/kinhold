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

test("a raider cuts with its blade and leaves it on the body", () => {
	const band = bandits({ x: 0, y: 0 }, 3);
	const weapon = band[0]?.weapon;
	expect(["sword", "knife"]).toContain(weapon);
	expect(spoils(band[0] as never)).toEqual(
		expect.arrayContaining([weapon, "rations", "boots"]),
	);
	expect(spoils({ kind: undefined } as never)).toEqual(["meat", "meat"]);
	expect(stepPack).toBeTypeOf("function");
});

test("a slain raider leaves its blade, ration and boots, and by its seed a helmet or a gambeson", () => {
	const raider = (seed: number) =>
		({ kind: "bandit", weapon: "sword", seed }) as never;
	expect(spoils(raider(1))).toEqual(["sword", "rations", "boots"]);
	expect(spoils(raider(3))).toContain("helmet");
	expect(spoils(raider(4))).toContain("gambeson");
	expect(spoils({ kind: undefined } as never)).toEqual(["meat", "meat"]);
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
