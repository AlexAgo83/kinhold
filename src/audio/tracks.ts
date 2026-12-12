import type { FightCue } from "./fight-music";

type Moment = "day" | "night";
type Entry = {
	id: string;
	title: string;
	moment: Moment | "any";
} & (
	| { group: "home" | "place" }
	| { group: "ambient"; biome: string }
	| { group: "fight"; role: FightCue }
);
type Track = Entry & { file: string };

export const musicFiles = import.meta.glob<string>(
	"../../assets/audio/*.opus",
	{
		eager: true,
		query: "?url",
		import: "default",
	},
);

// Each ID is also the basename of its Opus file.
// biome-ignore format: Keep one track per line.
const entries: readonly Entry[] = [
	{ id: "main-theme", title: "Main Theme", group: "home", moment: "any" },
	{ id: "thistlewake-explore", title: "Thistlewake Exploration", group: "ambient", biome: "thistlewake", moment: "day" },
	{ id: "thistlewake-evening", title: "Thistlewake Evening", group: "ambient", biome: "thistlewake", moment: "night" },
	{ id: "thistlewake-ford", title: "Thistlewake Ford", group: "ambient", biome: "thistlewake", moment: "day" },
	{ id: "thistlewake-hearth", title: "Thistlewake Hearth", group: "ambient", biome: "thistlewake", moment: "night" },
	{ id: "thistlewake-high-grass", title: "Thistlewake High Grass", group: "ambient", biome: "thistlewake", moment: "day" },
	{ id: "close-ambient", title: "Close Ambience", group: "place", moment: "any" },
	{ id: "ford-tension", title: "Ford Tension", group: "fight", role: "tension", moment: "any" },
	{ id: "ford-combat", title: "Ford Combat", group: "fight", role: "combat", moment: "any" },
	{ id: "ford-aftermath", title: "Ford Aftermath", group: "fight", role: "aftermath", moment: "any" },
	{ id: "ford-tension-2-1", title: "Ford - Tension II (take 1)", group: "fight", role: "tension", moment: "any" },
	{ id: "ford-tension-2-2", title: "Ford - Tension II (take 2)", group: "fight", role: "tension", moment: "any" },
	{ id: "ford-tension-3-1", title: "Ford - Tension III (take 1)", group: "fight", role: "tension", moment: "any" },
	{ id: "ford-tension-3-2", title: "Ford - Tension III (take 2)", group: "fight", role: "tension", moment: "any" },
	{ id: "ford-combat-2-1", title: "Ford - Skirmish II (take 1)", group: "fight", role: "combat", moment: "any" },
	{ id: "ford-combat-2-2", title: "Ford - Skirmish II (take 2)", group: "fight", role: "combat", moment: "any" },
	{ id: "ford-combat-3-1", title: "Ford - Skirmish III (take 1)", group: "fight", role: "combat", moment: "any" },
	{ id: "ford-combat-3-2", title: "Ford - Skirmish III (take 2)", group: "fight", role: "combat", moment: "any" },
	{ id: "ford-aftermath-2-1", title: "Ford - Aftermath II (take 1)", group: "fight", role: "aftermath", moment: "any" },
	{ id: "ford-aftermath-2-2", title: "Ford - Aftermath II (take 2)", group: "fight", role: "aftermath", moment: "any" },
	{ id: "ford-aftermath-3-1", title: "Ford - Aftermath III (take 1)", group: "fight", role: "aftermath", moment: "any" },
	{ id: "ford-aftermath-3-2", title: "Ford - Aftermath III (take 2)", group: "fight", role: "aftermath", moment: "any" },
	{ id: "lanternfell-day-highlands-1", title: "Lanternfell Pine Ridge (take 1)", group: "ambient", biome: "lanternfell", moment: "day" },
	{ id: "lanternfell-day-highlands-2", title: "Lanternfell Pine Ridge (take 2)", group: "ambient", biome: "lanternfell", moment: "day" },
	{ id: "lanternfell-day-fog-1", title: "Lanternfell Drizzle (take 1)", group: "ambient", biome: "lanternfell", moment: "day" },
	{ id: "lanternfell-day-fog-2", title: "Lanternfell Drizzle (take 2)", group: "ambient", biome: "lanternfell", moment: "day" },
	{ id: "lanternfell-night-lanterns-1", title: "Lanternfell Lanterns (take 1)", group: "ambient", biome: "lanternfell", moment: "night" },
	{ id: "lanternfell-night-lanterns-2", title: "Lanternfell Lanterns (take 2)", group: "ambient", biome: "lanternfell", moment: "night" },
	{ id: "lanternfell-night-snow-1", title: "Lanternfell First Snow (take 1)", group: "ambient", biome: "lanternfell", moment: "night" },
	{ id: "lanternfell-night-snow-2", title: "Lanternfell First Snow (take 2)", group: "ambient", biome: "lanternfell", moment: "night" },
	{ id: "saltmeadow-day-glare-1", title: "Saltmeadow Glare (take 1)", group: "ambient", biome: "saltmeadow", moment: "day" },
	{ id: "saltmeadow-day-glare-2", title: "Saltmeadow Glare (take 2)", group: "ambient", biome: "saltmeadow", moment: "day" },
	{ id: "saltmeadow-day-mirage-1", title: "Saltmeadow Mirage (take 1)", group: "ambient", biome: "saltmeadow", moment: "day" },
	{ id: "saltmeadow-day-mirage-2", title: "Saltmeadow Mirage (take 2)", group: "ambient", biome: "saltmeadow", moment: "day" },
	{ id: "saltmeadow-night-pools-1", title: "Saltmeadow Pools (take 1)", group: "ambient", biome: "saltmeadow", moment: "night" },
	{ id: "saltmeadow-night-pools-2", title: "Saltmeadow Pools (take 2)", group: "ambient", biome: "saltmeadow", moment: "night" },
	{ id: "saltmeadow-night-dome-1", title: "Saltmeadow Pale Dome (take 1)", group: "ambient", biome: "saltmeadow", moment: "night" },
	{ id: "saltmeadow-night-dome-2", title: "Saltmeadow Pale Dome (take 2)", group: "ambient", biome: "saltmeadow", moment: "night" },
	{ id: "ochre-day-mesas-1", title: "Ochre Steps Mesas (take 1)", group: "ambient", biome: "ochre-steps", moment: "day" },
	{ id: "ochre-day-mesas-2", title: "Ochre Steps Mesas (take 2)", group: "ambient", biome: "ochre-steps", moment: "day" },
	{ id: "ochre-day-dust-1", title: "Ochre Steps Dust Wind (take 1)", group: "ambient", biome: "ochre-steps", moment: "day" },
	{ id: "ochre-day-dust-2", title: "Ochre Steps Dust Wind (take 2)", group: "ambient", biome: "ochre-steps", moment: "day" },
	{ id: "ochre-night-canyon-1", title: "Ochre Steps Canyon Night (take 1)", group: "ambient", biome: "ochre-steps", moment: "night" },
	{ id: "ochre-night-canyon-2", title: "Ochre Steps Canyon Night (take 2)", group: "ambient", biome: "ochre-steps", moment: "night" },
	{ id: "ochre-night-embers-1", title: "Ochre Steps Cold Embers (take 1)", group: "ambient", biome: "ochre-steps", moment: "night" },
	{ id: "ochre-night-embers-2", title: "Ochre Steps Cold Embers (take 2)", group: "ambient", biome: "ochre-steps", moment: "night" },
];

export const tracks: readonly Track[] = entries.map((entry) => ({
	...entry,
	file: musicFiles[`../../assets/audio/${entry.id}.opus`] ?? "",
}));

export const ambientAll = tracks.filter((track) => track.group === "ambient");
export const homeTracks = tracks.filter((track) => track.group === "home");
export const placeTracks = tracks.filter((track) => track.group === "place");
export const fightTracks = tracks.filter((track) => track.group === "fight");

const nightStartsAt = 20;

export function musicMoment(hourOfDay: number): Moment {
	return hourOfDay >= 6 && hourOfDay < nightStartsAt ? "day" : "night";
}

export function regionTracks(biome: string, pool = ambientAll) {
	return pool.filter((track) => track.biome === biome || track.biome === "any");
}

/** Ranks the available tracks after the last pick and failed files have been excluded. */
export function preferredRegionTracks(
	pool: readonly (typeof ambientAll)[number][],
	biome: string,
	moment: Moment,
) {
	const matching = pool.filter(
		(track) => track.moment === moment || track.moment === "any",
	);
	if (matching.length) return matching;
	const local = pool.filter((track) => track.biome === biome);
	return local.length ? local : pool;
}
