import { afterEach, expect, test, vi } from "vitest";
import {
	keepNewestPreviews,
	listSaves,
	previewLimit,
	type RegionSave,
	type SaveSlot,
	writeSave,
} from "./ford-save";
import { menuSaves } from "./menu-saves";
import version10 from "./save-v10.fixture.json";

const save: RegionSave = {
	version: 11,
	worldSeed: 1234,
	scene: "region",
	region: "thistlewake",
	day: 1,
	hour: 10,
	company: [{ position: { x: 1030, y: 1030 }, heading: 0, character: null }],
	selected: 0,
};

function storage(limit = Number.POSITIVE_INFINITY) {
	const store = new Map<string, string>();
	vi.stubGlobal("localStorage", {
		getItem: (key: string) => store.get(key) ?? null,
		setItem: (key: string, value: string) => {
			if (value.length > limit)
				throw new DOMException("full", "QuotaExceededError");
			store.set(key, value);
		},
		removeItem: (key: string) => store.delete(key),
	});
	return store;
}

afterEach(() => {
	vi.unstubAllGlobals();
});

test("only the newest saves keep their screenshot", () => {
	const slots: SaveSlot[] = Array.from(
		{ length: previewLimit + 3 },
		(_, index) => ({
			id: String(index),
			save,
			savedAt: 100 - index,
			kind: "manual",
			place: "thistlewake",
			// The third save never had one and does not count.
			preview: index === 2 ? undefined : `data:${index}`,
		}),
	);
	const kept = keepNewestPreviews(slots);
	expect(kept.filter(({ preview }) => preview)).toHaveLength(previewLimit);
	expect(kept[previewLimit]?.preview).toBe(`data:${previewLimit}`);
	expect(kept[previewLimit + 1]?.preview).toBeUndefined();
	expect(kept.map(({ id }) => id)).toEqual(slots.map(({ id }) => id));
});

test("a save keeps its play time and screenshot, and a full storage drops the screenshot, never the save", () => {
	storage();
	expect(writeSave(save, "ford", { playSeconds: 65, preview: "data:a" })).toBe(
		true,
	);
	expect(listSaves()[0]).toMatchObject({ playSeconds: 65, preview: "data:a" });
	storage(JSON.stringify([{ save }]).length + 400);
	expect(
		writeSave(save, "ford", { playSeconds: 3, preview: "x".repeat(5000) }),
	).toBe(true);
	const [written] = listSaves();
	expect(written?.playSeconds).toBe(3);
	expect(written?.preview).toBeUndefined();
});

test("a version 10 save shows as older, with no play time, screenshot or place name", () => {
	const store = storage();
	store.set(
		"kinfall.saves",
		JSON.stringify([
			{
				id: "old",
				save: version10,
				savedAt: 5,
				kind: "manual",
				place: "thistlewake",
			},
		]),
	);
	const [old] = menuSaves();
	expect(old).toMatchObject({ id: "old", fromVersion: 10, day: 3, hour: 16 });
	expect(old?.playSeconds).toBeUndefined();
	expect(old?.preview).toBeUndefined();
	expect(old?.placeName).toBeUndefined();
	// Rewriting the slots after another save keeps the mark of the older version.
	expect(writeSave(save, "ford")).toBe(true);
	expect(listSaves().find(({ id }) => id === "old")?.fromVersion).toBe(10);
	expect(listSaves()[0]?.fromVersion).toBeUndefined();
});
