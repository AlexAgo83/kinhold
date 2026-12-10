import { afterEach, expect, test, vi } from "vitest";
import { bandits } from "../sim/npc";
import { listSaves, type RegionSave, readSave, writeSave } from "./ford-save";
import { withRecruit } from "./region-recruit";

afterEach(() => vi.unstubAllGlobals());

const raider = {
	...bandits({ x: 1040, y: 1030 }, 1, 1)[0],
	spared: true,
} as ReturnType<typeof bandits>[number];

const save: RegionSave = {
	version: 8,
	scene: "region",
	region: "thistlewake",
	day: 1,
	hour: 10,
	company: [{ position: { x: 1030, y: 1030 }, heading: 0, character: null }],
	selected: 0,
	session: {
		speed: 1,
		selected: true,
		others: [],
		groups: [],
		pack: {
			dogs: [raider],
			spawnedOn: 1,
			seen: true,
			clock: 0,
			stances: ["attack"],
			fallen: [],
			memberNext: [0],
		},
	},
};

test("a spared raider joins the roster with its body, gear and a low loyalty, and leaves the pack", () => {
	const joined = withRecruit(save, 0) as RegionSave;
	const recruit = joined.company[1];
	expect(joined.company).toHaveLength(2);
	expect(recruit?.character?.body).toBe("man");
	expect(recruit?.sheet?.profile).toEqual(raider.profile);
	expect(recruit?.sheet?.loyalty).toBe(20);
	expect(
		recruit?.sheet?.inventory.items.map(({ kind, at }) => [kind, at]),
	).toEqual(raider.gear?.map(({ kind, slot }) => [kind, slot]));
	expect(joined.session?.pack?.dogs[0]?.state).toBe("gone");
	expect(withRecruit(save, 3)).toBeUndefined();
});

test("a recruit comes back from a save as it was saved", () => {
	const store = new Map<string, string>();
	vi.stubGlobal("localStorage", {
		getItem: (key: string) => store.get(key) ?? null,
		setItem: (key: string, value: string) => store.set(key, value),
	});
	const joined = withRecruit(save, 0) as RegionSave;
	expect(writeSave(joined, "thistlewake")).toBe(true);
	const loaded = readSave(listSaves()[0]?.id);
	// Loading fills the look's colours and face as for any member; the sheet, place and name come back as saved.
	const [back, saved] = [loaded?.company[1], joined.company[1]];
	expect(back?.sheet).toEqual(saved?.sheet);
	expect(back?.position).toEqual(saved?.position);
	expect(back?.character?.name).toBe(saved?.character?.name);
});
