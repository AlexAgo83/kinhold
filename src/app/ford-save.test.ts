import { afterEach, expect, test, vi } from "vitest";
import { listSaves, type RegionSave, readSave, writeSave } from "./ford-save";

const save: RegionSave = {
	version: 2,
	scene: "region",
	region: "thistlewake",
	position: { x: 1030, y: 1030 },
	heading: 0,
	day: 1,
	hour: 10,
	character: null,
};

afterEach(() => vi.unstubAllGlobals());

test("a new game saves and loads outside a secure context, where randomUUID is missing", () => {
	const store = new Map<string, string>();
	vi.stubGlobal("localStorage", {
		getItem: (key: string) => store.get(key) ?? null,
		setItem: (key: string, value: string) => store.set(key, value),
	});
	vi.stubGlobal("crypto", {});
	expect(writeSave(save, "thistlewake")).toBe(true);
	expect(writeSave({ ...save, hour: 11 }, "thistlewake")).toBe(true);
	const slots = listSaves();
	expect(slots).toHaveLength(2);
	expect(new Set(slots.map(({ id }) => id)).size).toBe(2);
	expect(readSave(slots[1]?.id)).toEqual(save);
});
