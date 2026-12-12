import { expect, test } from "vitest";
import {
	ambientAll,
	fightTracks,
	homeTracks,
	musicFiles,
	regionTracks,
	tracks,
} from "./tracks";

const thistlewake = [
	"thistlewake-explore",
	"thistlewake-evening",
	"thistlewake-ford",
	"thistlewake-hearth",
	"thistlewake-high-grass",
];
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
		expect.arrayContaining([...thistlewake, "close-ambient"]),
	);
	for (const id of thistlewake)
		expect(
			regionTracks.thistlewake.find((track) => track.id === id)?.biome,
		).toBe("thistlewake");
	expect(
		regionTracks.closes.find(({ id }) => id === "close-ambient")?.biome,
	).toBe("closes");
	for (const { id, role } of fight)
		expect(fightTracks.find((track) => track.id === id)?.role).toBe(role);
});

test("every track has a supported moment and the original tracks have no time restriction", () => {
	expect(
		tracks.every(({ moment }) => ["day", "night", "any"].includes(moment)),
	).toBe(true);
	for (const id of [
		"main-theme",
		...thistlewake,
		"close-ambient",
		...fight.map((track) => track.id),
	])
		expect(tracks.find((track) => track.id === id)?.moment).toBe("any");
});
