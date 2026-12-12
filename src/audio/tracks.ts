type Biome = "thistlewake" | "closes" | "any";
type FightRole = "tension" | "combat" | "aftermath";
type Entry = {
	id: string;
	title: string;
	moment: "day" | "night" | "any";
} & (
	| { group: "home" }
	| { group: "ambient"; biome: Biome }
	| { group: "fight"; role: FightRole }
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
	{ id: "thistlewake-explore", title: "Thistlewake Exploration", group: "ambient", biome: "thistlewake", moment: "any" },
	{ id: "thistlewake-evening", title: "Thistlewake Evening", group: "ambient", biome: "thistlewake", moment: "any" },
	{ id: "thistlewake-ford", title: "Thistlewake Ford", group: "ambient", biome: "thistlewake", moment: "any" },
	{ id: "thistlewake-hearth", title: "Thistlewake Hearth", group: "ambient", biome: "thistlewake", moment: "any" },
	{ id: "thistlewake-high-grass", title: "Thistlewake High Grass", group: "ambient", biome: "thistlewake", moment: "any" },
	{ id: "close-ambient", title: "Close Ambience", group: "ambient", biome: "closes", moment: "any" },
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
export const regionTracks = {
	thistlewake: ambientAll.filter(
		({ biome }) => biome === "thistlewake" || biome === "any",
	),
	closes: ambientAll.filter(
		({ biome }) => biome === "closes" || biome === "any",
	),
};
export const fightTracks = tracks.filter((track) => track.group === "fight");
