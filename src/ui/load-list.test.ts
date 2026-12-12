import { expect, test } from "vitest";
import { createTranslator } from "./catalogs/format-message";
import { playTime, saveDate, sortSaves, unknownValue } from "./load-list";
import type { MenuSave } from "./load-menu";

const fr = createTranslator(["fr"]);
const now = new Date(2026, 11, 12, 14, 20).getTime();
const at = (day: number, hour: number, minute: number) =>
	new Date(2026, 11, day, hour, minute).getTime();

test("labels a save date by day, then weekday, then date", () => {
	expect(saveDate("fr", at(12, 13, 55), now)).toBe("aujourd’hui, 13:55");
	expect(saveDate("fr", at(11, 21, 40), now)).toBe("hier, 21:40");
	expect(saveDate("fr", at(10, 13, 47), now)).toBe("jeudi, 13:47");
	expect(saveDate("fr", at(1, 7, 27), now)).toBe("1 décembre, 07:27");
	expect(saveDate("fr", new Date(2025, 0, 3, 9, 5).getTime(), now)).toBe(
		"3 janvier 2025, 09:05",
	);
	// A clock set back still reads as today, never as a future day.
	expect(saveDate("fr", now + 3_600_000, now)).toMatch(/^aujourd’hui/);
	expect(saveDate("fr", null, now)).toBeNull();
});

test("shows play time in hours and minutes, a dash when unknown", () => {
	expect(playTime(fr, 6 * 3600 + 5 * 60 + 40)).toBe("6 h 05");
	expect(playTime(fr, 48 * 60)).toBe("48 min");
	expect(playTime(fr, undefined)).toBe(unknownValue);
	expect(playTime(fr, Number.NaN)).toBe(unknownValue);
});

test("sorts saves by date either way and by name, undated last", () => {
	const save = (id: string, savedAt: number | null, name?: string) =>
		({
			id,
			name,
			savedAt,
			day: 1,
			hour: 1,
			place: "thistlewake",
			kind: "manual",
		}) satisfies MenuSave;
	const saves = [
		save("b", 2, "Élise"),
		save("none", null, "Zoé"),
		save("c", 3, "Avel"),
		save("a", 1),
	];
	const ids = (order: "recent" | "oldest" | "name") =>
		sortSaves(saves, order, fr).map(({ id }) => id);
	expect(ids("recent")).toEqual(["c", "b", "a", "none"]);
	expect(ids("oldest")).toEqual(["a", "b", "c", "none"]);
	// A save without a name shows as Varn and sorts as Varn.
	expect(ids("name")).toEqual(["c", "b", "a", "none"]);
});
