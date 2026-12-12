import { expect, test } from "vitest";
import {
	ambientAll,
	fightTracks,
	homeTracks,
	musicFiles,
	musicMoment,
	placeTracks,
	preferredRegionTracks,
	regionTracks,
	tracks,
} from "./tracks";

const thistlewake = {
	"thistlewake-explore": "day",
	"thistlewake-evening": "night",
	"thistlewake-ford": "day",
	"thistlewake-hearth": "night",
	"thistlewake-high-grass": "day",
};
const fight = [
	{ id: "ford-tension", role: "tension" },
	{ id: "ford-combat", role: "combat" },
	{ id: "ford-aftermath", role: "aftermath" },
];

test("the manifest lists every Opus file once and every entry resolves to its file", () => {
	expect(
		tracks.map(({ id }) => `../../assets/audio/${id}.opus`).sort(),
	).toEqual(Object.keys(musicFiles).sort());
	for (const { id, file } of tracks)
		expect(file).toBe(musicFiles[`../../assets/audio/${id}.opus`]);
});

test("the shipped soundtracks keep their group, biome and fight role", () => {
	expect(homeTracks.map(({ id }) => id)).toContain("main-theme");
	expect(ambientAll.map(({ id }) => id)).toEqual(
		expect.arrayContaining(Object.keys(thistlewake)),
	);
	for (const id of Object.keys(thistlewake))
		expect(
			regionTracks("thistlewake").find((track) => track.id === id)?.biome,
		).toBe("thistlewake");
	expect(placeTracks.map(({ id }) => id)).toContain("close-ambient");
	expect(ambientAll.map(({ id }) => id)).not.toContain("close-ambient");
	for (const biome of ["lanternfell", "saltmeadow", "ochre-steps"])
		expect(regionTracks(biome)).toEqual([]);
	for (const { id, role } of fight)
		expect(fightTracks.find((track) => track.id === id)?.role).toBe(role);
});

test("every track has a supported moment and Thistlewake tracks have assigned moments", () => {
	expect(
		tracks.every(({ moment }) => ["day", "night", "any"].includes(moment)),
	).toBe(true);
	for (const id of [
		"main-theme",
		"close-ambient",
		...fight.map((track) => track.id),
	])
		expect(tracks.find((track) => track.id === id)?.moment).toBe("any");
	for (const [id, moment] of Object.entries(thistlewake))
		expect(tracks.find((track) => track.id === id)?.moment).toBe(moment);
});

test("music changes moment at 06:00 and 20:00, with 19:00 still in the day", () => {
	expect([0, 5.99, 6, 19, 19.99, 20, 23.99].map(musicMoment)).toEqual([
		"night",
		"night",
		"day",
		"day",
		"day",
		"night",
		"night",
	]);
});

test("the biome pool admits global tracks and prefers the current or unrestricted moment", () => {
	const base = { group: "ambient", title: "", file: "" } as const;
	const localDay = {
		...base,
		id: "local-day",
		biome: "local",
		moment: "day",
	} as const;
	const localAny = { ...localDay, id: "local-any", moment: "any" } as const;
	const globalNight = {
		...localDay,
		id: "global-night",
		biome: "any",
		moment: "night",
	} as const;
	const other = { ...localDay, id: "other", biome: "other" } as const;
	const pool = regionTracks("local", [localDay, localAny, globalNight, other]);
	expect(pool).toEqual([localDay, localAny, globalNight]);
	expect(preferredRegionTracks(pool, "local", "night")).toEqual([
		localAny,
		globalNight,
	]);
	expect(preferredRegionTracks(pool, "local", "day")).toEqual([
		localDay,
		localAny,
	]);
	expect(preferredRegionTracks([localDay], "local", "night")).toEqual([
		localDay,
	]);
	expect(
		preferredRegionTracks([globalNight, localDay], "local", "night"),
	).toEqual([globalNight]);
	const globalDay = { ...globalNight, moment: "day" } as const;
	expect(
		preferredRegionTracks([globalDay, localDay], "local", "night"),
	).toEqual([localDay]);
	expect(preferredRegionTracks([globalDay], "local", "night")).toEqual([
		globalDay,
	]);
	expect(preferredRegionTracks([], "local", "night")).toEqual([]);
});
