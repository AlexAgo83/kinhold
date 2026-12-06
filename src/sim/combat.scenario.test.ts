import { expect, test } from "vitest";
import { type Beast, ditchdog, type Fighter, fight } from "./combat-fight";
import { startingProfile } from "./field-character";
import { seededRandom } from "./random";

const member = (
	weapon: Fighter["weapon"],
	stance: Fighter["stance"] = "attack",
) => ({
	profile: startingProfile(10, "thistlewake", "scout"),
	weapon,
	stance,
});
const pack = (): Beast[] => [ditchdog(), ditchdog(), ditchdog()];
const runs = Array.from({ length: 10 }, (_, index) => index + 1);

test("the starting company, a sword and two knives, beats a pack of three in most fights and always bleeds for it", () => {
	const results = runs.map((seed) =>
		fight(
			seededRandom(seed),
			[member("sword"), member("knife"), member("knife")],
			pack(),
		),
	);
	expect(
		results.filter((r) => r.outcome === "pack-beaten").length,
	).toBeGreaterThanOrEqual(7);
	for (const result of results) {
		expect(result.wounds.some((count) => count > 0)).toBe(true);
		expect(result.seconds).toBeLessThan(120);
	}
});

test("one member alone against the pack falls in most fights", () => {
	const results = runs.map((seed) =>
		fight(seededRandom(seed), [member("sword")], pack()),
	);
	expect(
		results.filter((r) => r.members[0]?.down || r.members[0]?.dead).length,
	).toBeGreaterThanOrEqual(7);
});

test("a fight replays the same from the same seed", () => {
	const run = () =>
		fight(
			seededRandom(3),
			[member("sword"), member("knife"), member("knife")],
			pack(),
		);
	expect(run()).toEqual(run());
});

test("a member who flees takes no part and is left alone", () => {
	const result = fight(
		seededRandom(5),
		[member("sword", "flee"), member("knife", "flee")],
		pack(),
	);
	expect(result.outcome).toBe("company-fallen");
	expect(result.wounds).toEqual([0, 0]);
});
