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
