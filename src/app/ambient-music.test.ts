import { expect, test, vi } from "vitest";
import { audioEngine } from "../audio/audio-engine";
import { musicPlayer } from "../audio/music";
import { ambientPlaylist } from "../audio/playlist";
import {
	ambientAll,
	homeTracks,
	tracks as manifest,
	placeTracks,
	regionTracks,
} from "../audio/tracks";
import {
	playAmbient,
	startAmbientMusic,
	startRegionMusic,
} from "./ambient-music";
import { regionSounds } from "./region-sounds";

/** A player whose tracks end at once: `missing` ones fail to load. */
function fakeMusic(missing: Set<string>, limit: number) {
	const played: string[] = [];
	return {
		played,
		play(
			url: string,
			_loop?: boolean,
			then?: (played: boolean) => void,
			options?: { started?: () => void },
		) {
			if (played.length >= limit) return;
			played.push(url);
			if (!missing.has(url)) options?.started?.();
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

test("the first home visit starts the main theme and the second starts ambient music", () => {
	const values = new Map<string, string>();
	const storage = {
		getItem: (key: string) => values.get(key) ?? null,
		setItem: (key: string, value: string) => values.set(key, value),
		removeItem: (key: string) => values.delete(key),
	};
	const first = fakeMusic(new Set(), 2);
	const second = fakeMusic(new Set(), 1);
	startAmbientMusic(first as never, storage, undefined, true, {
		random: () => 0,
	});
	startAmbientMusic(second as never, storage, undefined, true, {
		random: () => 0,
	});
	expect(first.played).toEqual([homeTracks[0]?.file, ambientAll[0]?.file]);
	expect(second.played).toEqual([ambientAll[0]?.file]);
});

test("after a resume the ambient cycle excludes the previous track", () => {
	const first = ambientAll[0];
	if (!first) throw new Error("Missing ambient track");
	const music = fakeMusic(new Set(), 10);
	startAmbientMusic(
		music as never,
		undefined,
		{ track: first.id, position: 15 },
		false,
		{ random: () => 0 },
	);
	expect(music.played[0]).toBe(first.file);
	for (let index = 1; index < music.played.length; index++)
		expect(music.played[index]).not.toBe(music.played[index - 1]);
});

test("a failed track cannot trigger an immediate repeat of the only playable track", () => {
	const [first, ...missing] = ambientAll;
	const failures = new Set(missing.map(({ file }) => file));
	const music = fakeMusic(failures, 20);
	startAmbientMusic(music as never, undefined, undefined, false, {
		random: () => 0,
		settings: () => ({ disabledTrackIds: [], mode: "shuffle" }),
	});
	expect(music.played.filter((file) => !failures.has(file))).toEqual([
		first?.file,
	]);
});

test("the Close plays in the home cycle only", () => {
	const close = placeTracks[0];
	if (!close) throw new Error("Missing Close track");
	const resume = { track: close.id, position: 15 };
	const storage = { getItem: () => "1", setItem() {}, removeItem() {} };
	const home = fakeMusic(new Set(), 2);
	const other = fakeMusic(new Set(), 1);
	const region = fakeMusic(new Set(), 1);
	const shuffle = {
		random: () => 0.99,
		settings: () => ({ disabledTrackIds: [], mode: "shuffle" as const }),
	};
	startAmbientMusic(home as never, storage, undefined, true, shuffle);
	startAmbientMusic(other as never, undefined, resume, false, shuffle);
	startRegionMusic(region as never, resume, "saltmeadow", () => 12, {
		random: () => 0,
	});
	expect(home.played).toEqual([close.file, ambientAll.at(-1)?.file]);
	expect(other.played).toEqual([ambientAll.at(-1)?.file]);
	// The Close never plays in a region; Saltmeadow plays its own tracks, which are not the Close.
	expect(region.played).not.toContain(close.file);
	const saltmeadow = regionTracks("saltmeadow").map(({ file }) => file);
	for (const file of region.played) expect(saltmeadow).toContain(file);
});

test("the region keeps playing at a moment change and uses one cycle across moments and fights", () => {
	let hour = 19;
	let end: ((played: boolean) => void) | undefined;
	const played: string[] = [];
	const music = {
		play(url: string, _loop: boolean, then: (played: boolean) => void) {
			played.push(url);
			end = then;
		},
	};
	const file = (id: string) => manifest.find((track) => track.id === id)?.file;
	const cycle = startRegionMusic(
		music as never,
		undefined,
		"thistlewake",
		() => hour,
		{ random: () => 0 },
	);
	expect(played).toEqual([file("thistlewake-explore")]);
	hour = 20;
	expect(played).toHaveLength(1);
	end?.(true);
	expect(played.at(-1)).toBe(file("thistlewake-evening"));
	// The same cycle continues after combat takes over.
	cycle();
	expect(played.at(-1)).toBe(file("thistlewake-hearth"));
	hour = 6;
	end?.(true);
	expect(played.at(-1)).toBe(file("thistlewake-high-grass"));
	end?.(true);
	expect(played.at(-1)).toBe(file("thistlewake-explore"));
});

test("the region resumes an eligible track across a moment change and falls back without repeating it", () => {
	const evening = ambientAll.find(({ id }) => id === "thistlewake-evening");
	const hearth = ambientAll.find(({ id }) => id === "thistlewake-hearth");
	if (!evening || !hearth) throw new Error("Missing night tracks");
	const music = fakeMusic(new Set([hearth.file]), 4);
	startRegionMusic(
		music as never,
		{ track: evening.id, position: 15 },
		"thistlewake",
		() => 20,
		{ random: () => 0 },
	);
	expect(music.played).toEqual([
		evening.file,
		hearth.file,
		ambientAll.find(({ id }) => id === "thistlewake-ford")?.file,
		evening.file,
	]);
});

test("the home cycle skips the disabled theme and a disabled resume", () => {
	const [first, next] = ambientAll;
	const [theme] = homeTracks;
	if (!first || !next || !theme) throw new Error("Missing home cycle tracks");
	const music = fakeMusic(new Set(), 1);
	startAmbientMusic(
		music as never,
		undefined,
		{ track: first.id, position: 15 },
		true,
		{
			settings: () => ({
				disabledTrackIds: [first.id, theme.id],
				mode: "cycle",
			}),
		},
	);
	expect(music.played).toEqual([next.file]);
});

test("a region with every candidate disabled is silent and can recover when a track is enabled", () => {
	const pool = regionTracks("thistlewake");
	const [track] = pool;
	if (!track) throw new Error("Missing region track");
	const settings = {
		disabledTrackIds: pool.map(({ id }) => id),
		mode: "repeat" as const,
	};
	const music = { play: vi.fn() };
	const cycle = startRegionMusic(
		music as never,
		{ track: track.id, position: 15 },
		"thistlewake",
		() => 10,
		{ settings: () => settings },
	);
	expect(music.play).not.toHaveBeenCalled();
	settings.disabledTrackIds.shift();
	cycle();
	expect(music.play).toHaveBeenCalledExactlyOnceWith(
		track.file,
		true,
		expect.any(Function),
	);
});

test("the 19:00 episode uses the region cycle when music is idle", () => {
	vi.stubGlobal("document", new EventTarget());
	try {
		const cycle = vi.fn();
		const soundtrack = {
			audio: { listen() {}, onStart() {}, output: () => undefined },
			music: { busy: true },
			startRegion: vi.fn(() => cycle),
		};
		let hour = 18.9;
		const sounds = regionSounds(soundtrack as never, "saltmeadow", () => hour);
		const origin = [0, 0, 0] as const;
		const view = {
			listener: () => ({ position: origin, forward: origin, up: origin }),
			riverSound: () => origin,
			soundSources: () => [],
		};
		sounds.frame(view, hour);
		hour = 19;
		sounds.frame(view, hour);
		expect(cycle).not.toHaveBeenCalled();
		soundtrack.music.busy = false;
		sounds.frame(view, hour);
		hour = 20;
		sounds.frame(view, hour);
		expect(soundtrack.startRegion).toHaveBeenCalledWith(
			"saltmeadow",
			expect.any(Function),
			expect.any(Function),
		);
		expect(cycle.mock.calls).toEqual([[false]]);
	} finally {
		vi.unstubAllGlobals();
	}
});

test("music continues after the audio clock is interrupted during ambient and combat playback", async () => {
	vi.useFakeTimers();
	const input = new EventTarget();
	const page = Object.assign(new EventTarget(), { hidden: false });
	const active = new Set<Source>();
	const started: string[] = [];
	class Source extends EventTarget {
		buffer = "";
		loop = false;
		endsAt = Infinity;
		connect() {}
		start() {
			started.push(this.buffer);
			active.add(this);
			if (!this.loop) this.endsAt = context.currentTime + 60;
		}
		stop(time: number) {
			this.endsAt = time;
		}
	}
	let context!: FakeAudioContext;
	class FakeAudioContext {
		state = "running";
		currentTime = 0;
		destination = {};
		constructor() {
			context = this;
		}
		createGain() {
			return {
				context: this,
				connect: vi.fn(),
				gain: {
					setValueAtTime: vi.fn(),
					linearRampToValueAtTime: vi.fn(),
					setTargetAtTime: vi.fn(),
					cancelScheduledValues: vi.fn(),
				},
			};
		}
		createBufferSource() {
			return new Source();
		}
		async decodeAudioData(track: string) {
			return track;
		}
		async resume() {
			this.state = "running";
		}
	}
	async function advance(seconds: number) {
		if (context.state === "running") {
			context.currentTime += seconds;
			for (const source of active) {
				if (source.endsAt > context.currentTime) continue;
				active.delete(source);
				source.dispatchEvent(new Event("ended"));
			}
		}
		await vi.advanceTimersByTimeAsync(seconds * 1000);
	}
	try {
		vi.stubGlobal("addEventListener", input.addEventListener.bind(input));
		vi.stubGlobal("document", page);
		vi.stubGlobal("AudioContext", FakeAudioContext);
		vi.stubGlobal("fetch", async (track: string) => ({
			arrayBuffer: async () => track,
		}));
		const music = musicPlayer(
			audioEngine(() => ({
				master: 1,
				music: 1,
				ambience: 1,
				effects: 1,
				background: false,
			})),
		);
		const ambientTracks = ["a", "b"];
		playAmbient(
			music,
			ambientPlaylist(ambientTracks, () => 0),
			true,
		);
		input.dispatchEvent(new Event("pointerdown"));
		input.dispatchEvent(new Event("keydown"));
		await advance(0);
		for (let index = 0; index < 20; index++) await advance(60);
		expect(started).toEqual(
			Array.from({ length: 21 }, (_, index) => ambientTracks[index % 2]),
		);

		page.hidden = true;
		context.state = "interrupted";
		page.dispatchEvent(new Event("visibilitychange"));
		await advance(60);
		expect(started).toHaveLength(21);
		page.hidden = false;
		page.dispatchEvent(new Event("visibilitychange"));
		await advance(60);
		expect(started.slice(21)).toEqual(["b"]);

		music.play("combat", true);
		await advance(0);
		context.state = "suspended";
		input.dispatchEvent(new Event("keydown"));
		await advance(120);
		expect(context.state).toBe("running");
		expect(started.slice(22)).toEqual(["combat"]);
		expect(music.busy).toBe(true);

		music.play("aftermath");
		await advance(0);
		await advance(60);
		expect(started.slice(22)).toEqual(["combat", "aftermath"]);
		expect(music.busy).toBe(false);
	} finally {
		vi.useRealTimers();
		vi.unstubAllGlobals();
	}
});
