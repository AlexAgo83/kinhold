import { expect, test } from "vitest";
import type { LevelRise } from "../sim/characteristics";
import { fieldOrders } from "../sim/field-orders";
import { fieldCharacterSession } from "./field-character-session";

test("field orders train the member and a save restores practice, wounds and equipment", () => {
	const events: LevelRise[] = [];
	const origin = { x: 0, y: 0 };
	const clock = () => 10;
	const session = fieldCharacterSession(null, 10, undefined, clock, (event) =>
		events.push(event),
	);
	const orders = fieldOrders(session.paceFactor, session.complete);
	const member = session.sheet(
		"Scout",
		() => origin,
		() => false,
	);
	orders.setGait("run");
	orders.add({ x: 12, y: 0 }, "move", false);
	orders.advance(
		4000,
		origin,
		() => true,
		() => {},
	);
	const experience = session.save().profile.stats.agility.experience;
	expect(experience).toBeGreaterThan(0);
	expect(member.inventory.move("helmet", "head")).toBe(true);
	expect(member.inventory.use("bandages")).toBe(true);
	expect(events).toEqual([
		{ type: "levelRise", statistic: "medicine", level: 2 },
	]);

	const saved = JSON.parse(JSON.stringify(session.save())) as ReturnType<
		typeof session.save
	>;
	const restored = fieldCharacterSession(
		null,
		saved.hour,
		saved,
		clock,
		() => {},
	);
	const loaded = restored.sheet(
		"Scout",
		() => origin,
		() => false,
	);
	expect(restored.save().profile.stats.agility.experience).toBe(experience);
	expect(loaded.profile().wound).toEqual({ part: "leftArm", days: 1 });
	expect(
		loaded.profile().families.flatMap(({ skills }) => skills),
	).toContainEqual({
		statistic: "medicine",
		level: 2,
		lastUse: "treat",
		improved: true,
	});
	expect(loaded.inventory.items.find(({ id }) => id === "helmet")?.at).toBe(
		"head",
	);
	expect(loaded.inventory.items.some(({ id }) => id === "bandages")).toBe(
		false,
	);
	expect(loaded.inventory.load()).toEqual({
		weight: 15_700,
		limit: 30_000,
		tier: "normal",
	});
});
