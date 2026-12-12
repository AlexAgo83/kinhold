import { afterEach, expect, test, vi } from "vitest";
import { loadSettings, saveSettings } from "./settings";
import { loadPlaylist, type PlaylistTrack } from "./settings-playlist";

const home = {
	id: "theme",
	title: "Theme",
	group: "home",
	previewable: true,
} satisfies PlaylistTrack;
const fight = {
	id: "encounter",
	title: "Encounter",
	group: "fight",
	previewable: true,
} satisfies PlaylistTrack;
const ambient = {
	id: "field",
	title: "Field",
	group: "ambient",
	previewable: true,
} satisfies PlaylistTrack;
const tracks = [home, fight];

afterEach(() => vi.unstubAllGlobals());

test("an older save keeps its volume settings and defaults to all tracks and Cycle", () => {
	const raw = JSON.stringify({ sound: { music: 0.25, background: true } });
	vi.stubGlobal("localStorage", { getItem: () => raw });
	const settings = loadSettings("en", tracks);
	expect(settings.sound).toMatchObject({ music: 0.25, background: true });
	expect(settings.playlist).toEqual({ disabledTrackIds: [], mode: "cycle" });
});

test("disabled track IDs and playback mode round trip through the settings store", () => {
	const storage = new Map<string, string>();
	vi.stubGlobal("localStorage", {
		setItem: (key: string, value: string) => storage.set(key, value),
		getItem: (key: string) => storage.get(key) ?? null,
	});
	const settings = loadSettings("en", tracks);
	settings.playlist = { disabledTrackIds: [home.id], mode: "repeat" };
	saveSettings(settings);
	expect(loadSettings("en", tracks)).toEqual(settings);
});

test("unknown IDs are ignored, encounter tracks stay enabled and new tracks default to enabled", () => {
	const preferences = {
		disabledTrackIds: [home.id, "retired-track", fight.id, home.id],
		mode: "shuffle" as const,
	};
	const stored = loadPlaylist(preferences, tracks);
	expect(stored).toEqual({ disabledTrackIds: [home.id], mode: "shuffle" });
	expect(loadPlaylist(stored, [...tracks, ambient])).toEqual(stored);
});

test("malformed playlist preferences use the defaults", () => {
	expect(
		loadPlaylist(JSON.parse('{"mode":"obsolete","disabledTrackIds":true}')),
	).toEqual(loadPlaylist());
});
