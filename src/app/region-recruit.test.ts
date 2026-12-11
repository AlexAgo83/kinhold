import { afterEach, expect, test, vi } from "vitest";
import { bandits } from "../sim/npc";
import { listSaves, type RegionSave, readSave, writeSave } from "./ford-save";
import { recruitMember } from "./region-recruit";

afterEach(() => vi.unstubAllGlobals());

const raider = {
	...bandits({ x: 1040, y: 1030 }, 1, 1)[0],
	spared: true,
} as ReturnType<typeof bandits>[number];

const save: RegionSave = {
	version: 10,
	worldSeed: 1,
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

test("a spared raider becomes a member with its own figure, body, gear and a low loyalty", () => {
	const recruit = recruitMember(raider, 10);
	expect(recruit?.character?.body).toBe("man");
	// Its figure is drawn from the seed the raider was drawn from, so it keeps its face.
	expect(recruit?.character?.seed).toBe(raider.seed);
	expect(recruit?.position).toEqual({ x: raider.x, y: raider.y });
	expect(recruit?.sheet?.profile).toEqual(raider.profile);
	expect(recruit?.sheet?.loyalty).toBe(20);
	expect(
		recruit?.sheet?.inventory.items.map(({ kind, at }) => [kind, at]),
	).toEqual(raider.gear?.map(({ kind, slot }) => [kind, slot]));
	// A ditchdog has no character to join with.
	expect(recruitMember({ ...raider, profile: undefined }, 10)).toBeUndefined();
});

test("a recruit comes back from a save as it was saved, its figure seed included", () => {
	const store = new Map<string, string>();
	vi.stubGlobal("localStorage", {
		getItem: (key: string) => store.get(key) ?? null,
		setItem: (key: string, value: string) => store.set(key, value),
	});
	const member = recruitMember(raider, 10);
	if (!member) throw new Error("The raider could not join");
	const joined = { ...save, company: [...save.company, member] };
	expect(writeSave(joined, "thistlewake")).toBe(true);
	const loaded = readSave(listSaves()[0]?.id);
	// Loading fills the look's colours and face as for any member; the sheet, place, name and seed come back as saved.
	const back = loaded?.company[1];
	expect(back?.sheet).toEqual(member.sheet);
	expect(back?.position).toEqual(member.position);
	expect(back?.character?.name).toBe(member.character?.name);
	expect(back?.character?.seed).toBe(raider.seed);
});
