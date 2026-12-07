import { expect, test } from "vitest";
import { ambientPlaylist } from "../audio/playlist";
import { playAmbient } from "./ambient-music";

/** A player whose tracks end at once: `missing` ones fail to load. */
function fakeMusic(missing: Set<string>, limit: number) {
	const played: string[] = [];
	return {
		played,
		play(url: string, _loop?: boolean, then?: (played: boolean) => void) {
			if (played.length >= limit) return;
			played.push(url);
			then?.(!missing.has(url));
		},
	};
}

const tracks = ["a", "b", "c"];
let seed = 0;
const random = () => (seed = (seed + 0.37) % 1);

test("the menu cycles the playlist and skips a track that cannot load", () => {
	const music = fakeMusic(new Set(["b"]), 12);
	playAmbient(music as never, ambientPlaylist(tracks, random), true);
	expect(music.played).toHaveLength(12);
	// The missing track is tried once, then dropped.
	expect(music.played.filter((url) => url === "b")).toHaveLength(1);
	const heard = music.played.filter((url) => url !== "b");
	for (let index = 1; index < heard.length; index++)
		expect(heard[index]).not.toBe(heard[index - 1]);
});

test("a region episode plays one track, then leaves silence", () => {
	const music = fakeMusic(new Set(), 12);
	playAmbient(music as never, ambientPlaylist(tracks, random), false);
	expect(music.played).toHaveLength(1);
});

test("when no track can load, the playlist runs dry instead of looping", () => {
	const music = fakeMusic(new Set(tracks), 100);
	playAmbient(music as never, ambientPlaylist(tracks, random), true);
	expect([...music.played].sort()).toEqual(tracks);
});
