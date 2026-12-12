import { expect, test, vi } from "vitest";
import { audioEngine } from "../audio/audio-engine";
import { musicPlayer } from "../audio/music";
import { ambientPlaylist } from "../audio/playlist";
import { ambientAll, homeTracks } from "../audio/tracks";
import { playAmbient, startAmbientMusic } from "./ambient-music";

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
	startAmbientMusic(first as never, storage, undefined, true, () => 0);
	startAmbientMusic(second as never, storage, undefined, true, () => 0);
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
		() => 0,
	);
	expect(music.played[0]).toBe(first.file);
	for (let index = 1; index < music.played.length; index++)
		expect(music.played[index]).not.toBe(music.played[index - 1]);
});

test("a failed track cannot trigger an immediate repeat of the only playable track", () => {
	const [first, ...missing] = ambientAll;
	const failures = new Set(missing.map(({ file }) => file));
	const music = fakeMusic(failures, 20);
	startAmbientMusic(music as never, undefined, undefined, false, () => 0);
	expect(music.played.filter((file) => !failures.has(file))).toEqual([
		first?.file,
	]);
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
