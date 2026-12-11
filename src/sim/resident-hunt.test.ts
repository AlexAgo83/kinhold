import { expect, it } from "vitest";
import { deerHerd } from "./deer";
import { createCamp } from "./resident-camp";
import {
	butcher,
	deerRations,
	nearestQuarry,
	startHunt,
} from "./resident-hunt";
import { restoreCamp, snapshotCamp } from "./resident-save";

const fire = { x: 100, y: 100 };

it("chooses the closest in-range deer and skips a reserved quarry", () => {
	const animals = [
		...deerHerd({ x: 160, y: 100 }, 2, 8),
		...deerHerd({ x: 120, y: 100 }, 2, 9),
	];
	const target = nearestQuarry(animals, fire, []);
	expect(target).toBe(2);
	const deer = animals[2];
	if (!deer) throw new Error("Missing deer");
	expect(nearestQuarry(animals, fire, [startHunt(2, deer, 8)])).toBe(3);
});

it("consumes a whole body once even if two hunters reach it together", () => {
	const animals = deerHerd(fire, 1, 8);
	const body = animals[0];
	if (!body) throw new Error("Missing body");
	const first = startHunt(0, body, 8);
	const second = startHunt(0, body, 8);
	const ground = { animals: () => animals, wind: () => 0 };
	expect(butcher(first, body, ground)).toBe(0);
	body.state = "dead";
	expect(butcher(first, body, ground)).toBe(deerRations);
	expect(butcher(second, body, ground)).toBe(0);
	expect(body).toMatchObject({ ...fire, y: fire.y + 2.5, state: "gone" });
});

it("migrates version one with the same stock and duty history and no outings", () => {
	const camp = createCamp(4101, fire, 8, 3);
	const saved = snapshotCamp(camp);
	const stock = { wood: 12, berries: 2, rations: 3 };
	const { roles } = saved.residentCamp;
	const migrated = restoreCamp({
		residents: saved.residents,
		residentCamp: { version: 1, stock, roles },
	});
	if (!migrated) throw new Error("Missing migrated camp");
	expect(snapshotCamp(migrated)).toEqual({
		residents: saved.residents,
		residentCamp: {
			version: 2,
			stock,
			roles,
			hunts: [null, null, null],
			huntAfter: 0,
		},
	});
});
