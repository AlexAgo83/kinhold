import type { AudioEngine } from "./audio-engine";

/** Plays one music track at a time on the music bus, fading in and out. */
export function musicPlayer(engine: AudioEngine) {
	const buffers = new Map<string, Promise<AudioBuffer | undefined>>();
	let wanted:
		| { url: string; loop: boolean; then?: (played: boolean) => void }
		| undefined;
	let playing: { source: AudioBufferSourceNode; gain: GainNode } | undefined;
	const load = (context: AudioContext, url: string) => {
		let buffer = buffers.get(url);
		if (!buffer) {
			// A track that fails to load or decode is skipped: the game plays on in silence.
			buffer = fetch(url)
				.then((response) => response.arrayBuffer())
				.then((data) => context.decodeAudioData(data))
				.catch(() => undefined);
			buffers.set(url, buffer);
		}
		return buffer;
	};
	function fadeOut(seconds: number) {
		if (!playing) return;
		const { source, gain } = playing;
		const time = gain.context.currentTime;
		gain.gain.cancelScheduledValues(time);
		gain.gain.setValueAtTime(gain.gain.value, time);
		gain.gain.linearRampToValueAtTime(0, time + seconds);
		source.stop(time + seconds);
		playing = undefined;
	}
	async function begin() {
		const output = engine.output("music");
		const target = wanted;
		if (!output || !target) return;
		const buffer = await load(output.context, target.url);
		if (wanted !== target) return;
		// A track that cannot play leaves the music free for the next one.
		if (!buffer) {
			wanted = undefined;
			target.then?.(false);
			return;
		}
		fadeOut(2);
		const { context, destination } = output;
		const gain = context.createGain();
		gain.gain.setValueAtTime(0, context.currentTime);
		gain.gain.linearRampToValueAtTime(1, context.currentTime + 3);
		gain.connect(destination);
		const source = context.createBufferSource();
		source.buffer = buffer;
		source.loop = target.loop;
		source.connect(gain);
		source.addEventListener("ended", () => {
			if (playing?.source === source) playing = undefined;
			// Only a track that ran out calls on: a stopped or replaced one does not.
			if (wanted !== target) return;
			wanted = undefined;
			target.then?.(true);
		});
		source.start();
		playing = { source, gain };
	}
	engine.onStart(() => void begin());
	return {
		/**
		 * Starts a track, once audio has started; the current one fades out. `then` hears whether it played
		 * to its end (true) or could not load (false).
		 */
		play(url: string, loop = false, then?: (played: boolean) => void) {
			wanted = { url, loop, then };
			void begin();
		},
		/** Lowers the track under an important sound, then brings it back. */
		duck(depth = 0.4, seconds = 1.2) {
			if (!playing) return;
			const { gain } = playing.gain;
			const time = playing.gain.context.currentTime;
			gain.cancelScheduledValues(time);
			gain.setValueAtTime(gain.value, time);
			gain.linearRampToValueAtTime(depth, time + 0.05);
			gain.linearRampToValueAtTime(1, time + seconds);
		},
		stop(seconds = 3) {
			wanted = undefined;
			fadeOut(seconds);
		},
		/** Whether a track is playing or waiting to. */
		get busy() {
			return Boolean(playing || wanted);
		},
	};
}
