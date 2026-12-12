import { expect, test } from "vitest";
import { type RegionSave, upgradeSave } from "./ford-save";
import { moveSession } from "./save-moved";

const current: RegionSave = {
	version: 11,
	worldSeed: 1234,
	scene: "region",
	region: "thistlewake",
	day: 1,
	hour: 10,
	company: [{ position: { x: 1030, y: 1030 }, heading: 0, character: null }],
	selected: 0,
};

test("a version 10 save, from the baked start square, loads marked to move to the generated start", () => {
	const upgraded = upgradeSave({ ...current, version: 10 });
	expect(upgraded?.version).toBe(11);
	expect(upgraded?.moved).toBe(true);
	// Its places are kept as they were: the session moves them once the arrival is known.
	expect(upgraded?.company[0]?.position).toEqual({ x: 1030, y: 1030 });
});

test("a version 11 save stands on the generated start already and does not move", () => {
	expect(upgradeSave(current)?.moved).toBeUndefined();
});

test("moving a session shifts every point of the camp and the pack by the leader's move, and nothing else", () => {
	const session = {
		speed: 1 as const,
		selected: true,
		others: [],
		groups: [],
		camp: {
			fire: { x: 10, y: 20, litAt: 5 },
			lighting: { x: 11, y: 21, until: 6 },
		},
		residentCamp: {
			version: 2 as const,
			hunts: [null],
			huntAfter: 9,
			stock: { wood: 4, berries: 3, rations: 2 },
			roles: [null],
		},
		pack: {
			dogs: [{ x: 30, y: 40, heading: 1 }],
			spawnedOn: 2,
			seen: true,
			clock: 7,
			stances: [],
		},
	} as unknown as NonNullable<RegionSave["session"]>;
	const moved = moveSession(session, { x: 0, y: 0 }, { x: 100, y: -50 });
	expect(moved?.camp).toEqual({
		fire: { x: 110, y: -30, litAt: 5 },
		lighting: { x: 111, y: -29, until: 6 },
	});
	expect(moved?.pack?.dogs[0]).toMatchObject({ x: 130, y: -10, heading: 1 });
	expect(moved?.pack?.clock).toBe(7);
	// The stock carries no place: it stays as it was.
	expect(moved?.residentCamp).toEqual(session.residentCamp);
	expect(moved?.speed).toBe(1);
	// The saved session itself is left as it was.
	expect(session.camp?.fire).toEqual({ x: 10, y: 20, litAt: 5 });
	expect(
		moveSession(undefined, { x: 0, y: 0 }, { x: 1, y: 1 }),
	).toBeUndefined();
});
