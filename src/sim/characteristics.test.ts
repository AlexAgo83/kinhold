import { expect, test } from "vitest";
import {
	attributes,
	type LevelRise,
	roseToday,
	skillFamilies,
	startingCharacteristics,
	train,
} from "./characteristics";

test("starts each attribute and skill with only its origin and trade bonuses", () => {
	const stats = startingCharacteristics("thistlewake", "scout");
	expect(attributes.map((key) => stats[key].level)).toEqual([10, 15, 10, 10]);
	expect(
		Object.values(skillFamilies)
			.flat()
			.map((key) => stats[key].level),
	).toEqual([1, 6, 1, 11, 1, 1, 1, 1, 1, 1]);
	const herbalist = startingCharacteristics("gleaner", "herbalist");
	expect([
		herbalist.perception.level,
		herbalist.medicine.level,
		herbalist.cooking.level,
	]).toEqual([15, 11, 6]);
	const carpenter = startingCharacteristics("ferryman", "carpenter");
	expect([
		carpenter.strength.level,
		carpenter.building.level,
		carpenter.crafting.level,
	]).toEqual([15, 11, 6]);
	const hunter = startingCharacteristics("thistlewake", "hunter");
	expect([hunter.ranged.level, hunter.stealth.level]).toEqual([11, 6]);
});

test("harder uses give more experience and higher levels give diminishing gains", () => {
	const easy = startingCharacteristics("thistlewake", "scout");
	const hard = startingCharacteristics("thistlewake", "scout");
	const veteran = startingCharacteristics("thistlewake", "scout");
	veteran.agility.level = 80;
	train(easy, "run", 0.4, 1);
	train(hard, "run", 0.8, 1);
	train(veteran, "run", 0.8, 1);
	expect(hard.agility.experience).toBe(2 * easy.agility.experience);
	expect(veteran.agility.experience).toBeLessThan(easy.agility.experience);
	expect(easy.perception.experience).toBe(0);
});

test("emits each level rise, caps levels at 100 and keeps them after the daily mark expires", () => {
	const stats = startingCharacteristics("thistlewake", "scout");
	stats.lockpicking.level = 98;
	const events: LevelRise[] = [];
	train(stats, "pickLock", 10_000, 30, (event) => events.push(event));
	expect(events).toEqual([
		{ type: "levelRise", statistic: "lockpicking", level: 99 },
		{ type: "levelRise", statistic: "lockpicking", level: 100 },
	]);
	expect(stats.lockpicking).toEqual({
		level: 100,
		experience: 0,
		lastUse: "pickLock",
		roseAt: 30,
	});
	expect(roseToday(stats.lockpicking, 53.99)).toBe(true);
	expect(roseToday(stats.lockpicking, 54)).toBe(false);
	expect(stats.lockpicking.level).toBe(100);
	expect(roseToday(stats.haggling, 30)).toBe(false);
});
