import { expect, test } from "vitest";
import { bandits, ditchdogs } from "../sim/pack";
import { inspectedHostile } from "./region-combat";

const company = [{ name: () => "Varn" }, { name: () => "Ilsa" }];

test("the hostile sheet names the member a charging raider hunts", () => {
	const [raider] = bandits({ x: 0, y: 0 }, 1, 2);
	if (!raider) throw new Error("No raider");
	raider.state = "chase";
	raider.prey = 1;
	raider.health -= 3;
	expect(inspectedHostile(raider, company, undefined)).toEqual({
		kind: "bandit",
		health: raider.maxHealth - 3,
		maxHealth: raider.maxHealth,
		weapon: raider.weapon,
		state: "chase",
		prey: "Ilsa",
	});
});

test("a lurking ditchdog bites with its teeth and hunts no one yet", () => {
	const [dog] = ditchdogs({ x: 0, y: 0 }, 1);
	if (!dog) throw new Error("No dog");
	dog.prey = 0;
	expect(inspectedHostile(dog, company, undefined)).toMatchObject({
		kind: "dog",
		weapon: "bite",
		state: "lurk",
		prey: undefined,
	});
});

test("a dead or gone hostile has no sheet", () => {
	const [dog] = ditchdogs({ x: 0, y: 0 }, 1);
	if (!dog) throw new Error("No dog");
	dog.state = "dead";
	expect(inspectedHostile(dog, company, undefined)).toBeUndefined();
	expect(inspectedHostile(undefined, company, undefined)).toBeUndefined();
});
