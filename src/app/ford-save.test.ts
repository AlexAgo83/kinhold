import { afterEach, expect, test, vi } from "vitest";
import { fordContent } from "../../content/ford";
import { ferrySites, fordFieldEncounter } from "../../content/ford-field";
import { createFerrySurvivors } from "../sim/ferry-survivors";
import {
	type FordSave,
	type RegionSave,
	readSave,
	writeSave,
} from "./ford-save";

afterEach(() => vi.unstubAllGlobals());

const fordSave: FordSave = {
	version: 1,
	seed: 77,
	clock: 20_000_000,
	journal: [{ at: 0, op: "guard" }],
	savedAt: "2026-01-01T00:00:00.000Z",
	day: 1,
	hour: 1,
};

const regionSave: RegionSave = {
	version: 2,
	scene: "region",
	region: "thistlewake",
	position: { x: 1006.25, y: 1007.5 },
	heading: 0.75,
	day: 2,
	hour: 14,
	character: null,
};

test("reads a version 1 save for the Ford without changing its journal", () => {
	const getItem = vi.fn(() => JSON.stringify(fordSave));
	vi.stubGlobal("localStorage", { getItem });

	const saved = readSave();
	expect(getItem).toHaveBeenCalledWith("kinfall.save");
	expect(saved?.version).toBe(1);
	expect(saved).toEqual(fordSave);
});

test("reports a throwing region write and keeps the previous save readable", () => {
	vi.stubGlobal("localStorage", {
		getItem: () => JSON.stringify(fordSave),
		setItem: () => {
			throw new DOMException("Storage is full", "QuotaExceededError");
		},
	});

	expect(writeSave(regionSave)).toBe(false);
	expect(readSave()).toEqual(fordSave);
});

// A save replays the player's orders from the seed: the game must come back identical whether
// time passed in many small frames or in one jump to each order.
test("replaying the order journal in one jump rebuilds the same game", () => {
	const encounter = fordFieldEncounter();
	const setup = {
		...encounter,
		fighters: encounter.fighters.filter(({ id }) => id === 1),
	};
	const [lead] = setup.fighters;
	if (!lead) throw new Error("No lead");
	const order = {
		kind: "move" as const,
		point: { x: Math.round(lead.x + 12), y: Math.round(lead.y - 6) },
	};
	const played = createFerrySurvivors(fordContent, setup, ferrySites, 77);
	let clock = 0;
	const frame = (us: number) => {
		played.advance(us);
		clock += us;
	};
	for (let i = 0; i < 300; i++) frame(16_000 + ((i * 7919) % 17_000));
	const at = clock;
	played.combat.queue([lead.id], order);
	for (let i = 0; i < 900; i++) frame(33_000 + ((i * 104_729) % 21_000));

	const loaded = createFerrySurvivors(fordContent, setup, ferrySites, 77);
	loaded.advance(at);
	loaded.combat.queue([lead.id], order);
	loaded.advance(clock - at);

	expect(loaded.combat.snapshot()).toEqual(played.combat.snapshot());
	expect(loaded.snapshot()).toEqual(played.snapshot());
});
