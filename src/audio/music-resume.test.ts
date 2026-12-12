import { expect, test } from "vitest";
import {
	homeThemePlayed,
	markHomeThemePlayed,
	readMusicResume,
	resumeOffset,
	saveMusicResume,
} from "./music-resume";

function fakeStorage() {
	const values = new Map<string, string>();
	return {
		getItem: (key: string) => values.get(key) ?? null,
		setItem: (key: string, value: string) => values.set(key, value),
		removeItem: (key: string) => values.delete(key),
	};
}

const clock = { departure: 20_000, arrival: 21_500 };
const track = { track: "ambient", position: 15 };
const playlist = [{ id: track.track }];

test("resumes a track within ten seconds and adds the navigation gap", () => {
	const storage = fakeStorage();
	saveMusicResume(storage, track, clock.departure);
	expect(readMusicResume(storage, playlist, false, clock.arrival)).toEqual({
		track: track.track,
		position: 16.5,
	});
});

test("ignores stale state at the ten-second boundary", () => {
	const storage = fakeStorage();
	saveMusicResume(storage, track, clock.departure);
	expect(
		readMusicResume(storage, playlist, false, clock.departure + 10_000),
	).toBeUndefined();
});

test("ignores a track outside the destination playlist", () => {
	const storage = fakeStorage();
	saveMusicResume(storage, { ...track, track: "other" }, clock.departure);
	expect(
		readMusicResume(storage, playlist, false, clock.arrival),
	).toBeUndefined();
});

test("ignores saved music when the destination is muted", () => {
	const storage = fakeStorage();
	saveMusicResume(storage, track, clock.departure);
	expect(
		readMusicResume(storage, playlist, true, clock.arrival),
	).toBeUndefined();
});

test("uses the track start when its duration is unknown or the offset has passed its end", () => {
	expect(resumeOffset(Number.NaN, 15)).toBeUndefined();
	expect(resumeOffset(Infinity, 15)).toBeUndefined();
	expect(resumeOffset(15, 15)).toBeUndefined();
	expect(resumeOffset(16, 15)).toBe(15);
});

test("remembers the home theme independently of the current track", () => {
	const storage = fakeStorage();
	expect(homeThemePlayed(storage)).toBe(false);
	markHomeThemePlayed(storage);
	saveMusicResume(storage, undefined, clock.departure);
	expect(homeThemePlayed(storage)).toBe(true);
	expect(homeThemePlayed(fakeStorage())).toBe(false);
});
