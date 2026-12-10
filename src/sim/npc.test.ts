import { expect, test } from "vitest";
import { strikeDamage } from "./combat";
import { hurtHostile, npcRaider, strength, threatLevel } from "./npc";
import { bandits } from "./pack";

test("a raider is drawn from its seed: the same seed gives the same character and gear, another seed another", () => {
	expect(npcRaider(8011, 2)).toEqual(npcRaider(8011, 2));
	const looks = new Set(
		[8010, 8011, 8012, 8013, 8014].map((seed) =>
			JSON.stringify(npcRaider(seed, 2).gear),
		),
	);
	expect(looks.size).toBeGreaterThan(1);
	const [raider] = bandits({ x: 0, y: 0 }, 1, 1);
	expect(raider?.profile?.health).toEqual({
		head: 100,
		torso: 100,
		belly: 100,
		leftArm: 100,
		rightArm: 100,
		leftLeg: 100,
		rightLeg: 100,
	});
	expect(raider?.melee).toBe(raider?.profile?.stats.melee.level);
	expect(raider?.weapon).toBe(
		raider?.gear?.find(({ slot }) => slot === "rightHand")?.kind,
	);
});

test("the threat level grows with the days and hardens the raider and its gear", () => {
	expect([1, 4, 8].map(threatLevel)).toEqual([1, 2, 3]);
	const seeds = Array.from({ length: 20 }, (_, index) => 9000 + index);
	const mean = (
		threat: 1 | 3,
		read: (raider: ReturnType<typeof npcRaider>) => number,
	) =>
		seeds.reduce((sum, seed) => sum + read(npcRaider(seed, threat)), 0) /
		seeds.length;
	const melee = ({ melee }: ReturnType<typeof npcRaider>) => melee;
	const torso = ({ armor }: ReturnType<typeof npcRaider>) => armor.torso ?? 0;
	expect(mean(3, melee)).toBeGreaterThan(mean(1, melee) + 1);
	expect(mean(3, torso)).toBeGreaterThan(mean(1, torso));
	// Level 3 always wears a gambeson, level 1 never.
	expect(seeds.every((seed) => npcRaider(seed, 3).armor.torso === 7)).toBe(
		true,
	);
	expect(seeds.some((seed) => npcRaider(seed, 1).armor.torso === 7)).toBe(
		false,
	);
});

test("a blow wounds one body part as a member's would, less the armour there, and the raider falls by the members' rules", () => {
	const raider = npcRaider(8020, 3);
	const hostile = { ...raider, health: 100 };
	// Draws: 0.65 picks the torso for a sword (legs 0.3, arms 0.3), the side draw does not matter there.
	const draws = [0.65, 0.2];
	const random = () => draws.shift() ?? 0.65;
	const blow = hurtHostile(hostile, 14, "sword", random, 12);
	expect(blow.part).toBe("torso");
	expect(blow.lost).toBe(14 - 7);
	expect(raider.profile.health.torso).toBe(93);
	expect(raider.profile.wounds).toMatchObject([
		{ part: "torso", bleeding: true },
	]);
	expect(hostile.health).toBe(93);
	expect(blow.out).toBe(false);
	raider.profile.health.torso = 5;
	expect(hurtHostile(hostile, 14, "sword", () => 0.65, 12).out).toBe(true);
	expect(hostile.health).toBe(0);
});

test("a dog, or a raider from an older save without a profile, loses the blow from its pooled health", () => {
	const dog = { health: 75 };
	expect(hurtHostile(dog, 10, "sword", () => 0.5, 12)).toEqual({
		lost: 10,
		out: false,
	});
	expect(dog.health).toBe(65);
	expect(strength({})).toBe(10);
});

test("a raider strikes with its own Force", () => {
	const raider = npcRaider(8030, 3);
	expect(strikeDamage("sword", strength(raider))).toBe(
		strikeDamage("sword", raider.profile.stats.strength.level),
	);
	expect(raider.profile.stats.strength.level).toBeGreaterThanOrEqual(11);
});
