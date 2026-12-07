import type { musicPlayer } from "../audio/music";
import type { ambientPlaylist } from "../audio/playlist";

// shortcut: the four new Thistlewake takes (tools/music/specs 07 to 10) still have to be generated; until then they fail to load and are dropped.
/** Ambient tracks by biome, named after it; fight music stays apart. */
export const biomeTracks = {
	thistlewake: [
		new URL("../../assets/audio/thistlewake-explore.opus", import.meta.url)
			.href,
		new URL("../../assets/audio/thistlewake-evening.opus", import.meta.url)
			.href,
		new URL("../../assets/audio/thistlewake-ford.opus", import.meta.url).href,
		new URL("../../assets/audio/thistlewake-hearth.opus", import.meta.url).href,
		new URL("../../assets/audio/thistlewake-high-grass.opus", import.meta.url)
			.href,
	],
	closes: [
		new URL("../../assets/audio/close-ambient.opus", import.meta.url).href,
	],
} as const;

/** Each region declares the ambient tracks it plays, from its biome. */
export const regionTracks = {
	thistlewake: biomeTracks.thistlewake,
} as const;

/** The menu draws from every biome, and from the main theme. */
export const menuTracks: readonly string[] = [
	new URL("../../assets/audio/main-theme.opus", import.meta.url).href,
	...Object.values(biomeTracks).flat(),
];

/**
 * Plays the playlist's next track. A track that cannot load is dropped and the next one tried; with
 * `cycle`, a track that ends fades into the next instead of leaving silence.
 */
export function playAmbient(
	music: ReturnType<typeof musicPlayer>,
	playlist: ReturnType<typeof ambientPlaylist>,
	cycle: boolean,
) {
	const track = playlist.next();
	if (!track) return;
	music.play(track, false, (played) => {
		if (!played) playlist.drop(track);
		if (!played || cycle) playAmbient(music, playlist, cycle);
	});
}
