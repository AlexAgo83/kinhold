import type { AudioEngine } from "./audio-engine";

/** Plays one music track at a time on the music bus, fading in and out. */
export function musicPlayer(engine: AudioEngine) {
	const buffers = new Map<string, Promise<AudioBuffer | undefined>>();
	let wanted: { url: string; loop: boolean } | undefined;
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
		if (!buffer || wanted !== target) return;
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
			if (wanted === target) wanted = undefined;
		});
		source.start();
		playing = { source, gain };
	}
	engine.onStart(() => void begin());
	return {
		/** Starts a track, once audio has started; the current one fades out. */
		play(url: string, loop = false) {
			wanted = { url, loop };
			void begin();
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
