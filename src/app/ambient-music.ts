import type { musicPlayer } from "../audio/music";
import type { ambientPlaylist } from "../audio/playlist";

// shortcut: the four new takes (tools/music/specs 07 to 10) still have to be generated; until then they fail to load and are dropped.
/** The ambient playlist the menu and the region draw from; fight music stays apart. */
export const ambientTracks = [
	new URL("../../assets/audio/main-theme.opus", import.meta.url).href,
	new URL("../../assets/audio/thistlewake-explore.opus", import.meta.url).href,
	new URL("../../assets/audio/thistlewake-evening.opus", import.meta.url).href,
	new URL("../../assets/audio/ford-river.opus", import.meta.url).href,
	new URL("../../assets/audio/kin-hearth.opus", import.meta.url).href,
	new URL("../../assets/audio/high-grass.opus", import.meta.url).href,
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
