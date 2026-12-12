import { expect, test, vi } from "vitest";
import type { AudioEngine } from "./audio-engine";
import { musicPlayer } from "./music";

test.each([
	{ duration: 60, expectedOffset: 12, fade: 1.5 },
	{ duration: Number.NaN, expectedOffset: undefined, fade: 3 },
])(
	"starts at the playable offset with a $fade-second fade and snapshots the audio clock",
	async ({ duration, expectedOffset, fade }) => {
		const source = Object.assign(new EventTarget(), {
			start: vi.fn(),
			connect: vi.fn(),
			loop: false,
		});
		const gain = {
			setValueAtTime: vi.fn(),
			linearRampToValueAtTime: vi.fn(),
		};
		const context = {
			currentTime: 7,
			createGain: () => ({ context, gain, connect: vi.fn() }),
			createBufferSource: () => source,
			decodeAudioData: async () => ({ duration }),
		};
		const engine = {
			onStart: vi.fn(),
			output: () => ({ context, destination: {} }),
		} as unknown as AudioEngine;
		vi.stubGlobal("fetch", async () => ({
			arrayBuffer: async () => new ArrayBuffer(0),
		}));
		try {
			const music = musicPlayer(engine);
			await new Promise<void>((started) =>
				music.play("track", false, undefined, { offset: 12, started }),
			);
			expect(source.start.mock.calls).toEqual(
				expectedOffset === undefined ? [[]] : [[0, expectedOffset]],
			);
			expect(gain.linearRampToValueAtTime).toHaveBeenCalledWith(1, 7 + fade);
			context.currentTime += 2;
			expect(music.snapshot()).toEqual({
				track: "track",
				position: (expectedOffset ?? 0) + 2,
			});
			if (expectedOffset !== undefined) {
				music.setLoop(true);
				expect(source.loop).toBe(true);
				context.currentTime += duration;
				expect(music.snapshot()?.position).toBe(expectedOffset + 2);
				music.setLoop(false);
				expect(source.loop).toBe(false);
				context.currentTime += 3;
				expect(music.snapshot()?.position).toBe(expectedOffset + 5);
			}
		} finally {
			vi.unstubAllGlobals();
		}
	},
);
