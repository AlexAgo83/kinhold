import { expect, test } from "vitest";
import { itemMenuActions } from "../ui/character-sheet-model";
import { fieldCharacterSession } from "./field-character-session";
import { regionCamp } from "./region-camp";

/** A camp on a clock the test moves, with one member at the origin carrying `wood`. */
function stage(wood: number, start = 12) {
	let hours = start;
	const carried = { wood };
	const told: string[] = [];
	const camp = regionCamp({
		hours: () => hours,
		wood: (index) => (index === 0 ? carried : undefined),
		places: () => [{ position: { x: 0, y: 0 } }],
		journal: (message) => told.push(String(message)),
	});
	return { camp, carried, told, at: (next: number) => (hours = next) };
}

test("a member with two wood lights a fire where they stand; it burns, warms them, then goes out", () => {
	// Two in the morning of the first day: the weather draws those hours dry.
	const { camp, carried, told, at } = stage(3, 2.25);
	expect(camp.canLight(0)).toBe(true);
	expect(camp.light(0)).toBe(true);
	expect(carried.wood).toBe(1);
	expect(camp.canLight(0)).toBe(false);
	at(2.4);
	camp.frame();
	// Laid 1.2 m in front of the member, who faces north: still within reach of its warmth.
	expect(camp.shown()).toMatchObject({ lit: true, at: { x: 0, y: 1.2 } });
	expect(camp.warm(0)).toBe(true);
	at(6.5);
	camp.frame();
	expect(camp.shown().lit).toBe(false);
	expect(told).toEqual([
		"hudEventFireLighting",
		"hudEventFireLit",
		"hudEventFireOut",
	]);
	// The fire and the camp come back from a save.
	const again = stage(0, 2.4);
	again.camp.restore({ fire: { x: 0, y: 0, litAt: 2.33 } });
	expect(again.camp.shown().lit).toBe(true);
	again.camp.restore({ fire: { x: Number.NaN } } as never);
	expect(again.camp.shown().at).toBeUndefined();
});

test("a member by a lit fire recovers fatigue faster and gains morale", () => {
	let hour = 10;
	const make = (warm: boolean) =>
		fieldCharacterSession(
			null,
			10,
			undefined,
			() => hour,
			() => {},
			undefined,
			() => warm,
		);
	const [cold, warm] = [make(false), make(true)];
	for (const session of [cold, warm]) {
		session.needs().fatigue = 60;
		session.needs().morale = 30;
	}
	hour = 12;
	expect(warm.needs().fatigue).toBe(cold.needs().fatigue - 12);
	expect(warm.needs().morale).toBe(cold.needs().morale + 4);
});

test("rations cook over the fire into a hot meal that feeds more", () => {
	const session = fieldCharacterSession(
		null,
		10,
		undefined,
		() => 10,
		() => {},
	);
	const { inventory } = session.sheet(
		"Scout",
		() => ({ x: 0, y: 0 }),
		() => false,
		() => true,
	);
	const rations = inventory.items.find(({ kind }) => kind === "rations");
	if (!rations) throw new Error("Missing rations");
	expect(
		itemMenuActions(inventory, rations).map(({ action }) => action),
	).toContain("cook");
	expect(inventory.cook(rations.id)).toBe(true);
	expect(rations.kind).toBe("hotMeal");
	session.needs().hunger = 40;
	expect(inventory.use(rations.id)).toBe(true);
	// Cooked at level 1: 45 * (1 + 1 / 200).
	expect(session.needs().hunger).toBeCloseTo(85.225);
});
