import { type AudioEngine, place } from "./audio-engine";

type Vector = readonly [number, number, number];
// Kenney's CC0 packs, transcoded to Opus (see THIRD_PARTY.md). Each path stays literal so the build emits the file.
const files = {
	"step-1": new URL("../../assets/audio/effects/step-1.opus", import.meta.url)
		.href,
	"step-2": new URL("../../assets/audio/effects/step-2.opus", import.meta.url)
		.href,
	"step-3": new URL("../../assets/audio/effects/step-3.opus", import.meta.url)
		.href,
	"step-4": new URL("../../assets/audio/effects/step-4.opus", import.meta.url)
		.href,
	"step-5": new URL("../../assets/audio/effects/step-5.opus", import.meta.url)
		.href,
	"chest-open": new URL(
		"../../assets/audio/effects/chest-open.opus",
		import.meta.url,
	).href,
	pickup: new URL("../../assets/audio/effects/pickup.opus", import.meta.url)
		.href,
	use: new URL("../../assets/audio/effects/use.opus", import.meta.url).href,
	rummage: new URL("../../assets/audio/effects/rummage.opus", import.meta.url)
		.href,
	page: new URL("../../assets/audio/effects/page.opus", import.meta.url).href,
	click: new URL("../../assets/audio/effects/click.opus", import.meta.url).href,
};
export type Effect = keyof typeof files;
export type FightSound =
	| "bite"
	| "blow"
	| "cut"
	| "clang"
	| "cry"
	| "yelp"
	| "fall"
	| "whoosh";

/**
 * Short sounds on the effects bus. A sound given a world point plays from there through an HRTF panner,
 * so it pans and fades from the camera; without one it plays flat, like the interface.
 */
export function soundEffects(engine: AudioEngine) {
	const buffers = new Map<Effect, AudioBuffer>();
	engine.onStart(() => {
		const output = engine.output("effects");
		if (!output) return;
		for (const [name, url] of Object.entries(files) as [Effect, string][])
			fetch(url)
				.then((response) => response.arrayBuffer())
				.then((data) => output.context.decodeAudioData(data))
				.then((buffer) => buffers.set(name, buffer))
				// A sound that fails to load is left out.
				.catch(() => undefined);
	});
	function spatial(context: AudioContext, destination: AudioNode, at?: Vector) {
		if (!at) return destination;
		const panner = context.createPanner();
		panner.panningModel = "HRTF";
		panner.distanceModel = "inverse";
		panner.refDistance = 4;
		panner.rolloffFactor = 1.2;
		place(panner, at);
		panner.connect(destination);
		return panner;
	}
	return {
		play(
			name: Effect,
			{
				at,
				volume = 1,
				rate = 1,
			}: { at?: Vector; volume?: number; rate?: number } = {},
		) {
			const output = engine.output("effects");
			const buffer = buffers.get(name);
			if (!output || !buffer) return;
			const { context, destination } = output;
			const gain = context.createGain();
			gain.gain.value = volume;
			gain.connect(spatial(context, destination, at));
			const source = context.createBufferSource();
			source.buffer = buffer;
			source.playbackRate.value = rate;
			source.connect(gain);
			source.start();
		},
		/** A splash made from a burst of filtered noise: no recording needed. */
		splash(at: Vector, volume = 0.5) {
			const output = engine.output("effects");
			if (!output) return;
			const { context, destination } = output;
			const length = Math.round(context.sampleRate * 0.35);
			const noise = context.createBuffer(1, length, context.sampleRate);
			const samples = noise.getChannelData(0);
			for (let index = 0; index < length; index++)
				samples[index] = (Math.random() * 2 - 1) * (1 - index / length) ** 2;
			const source = context.createBufferSource();
			source.buffer = noise;
			const band = context.createBiquadFilter();
			band.type = "bandpass";
			band.frequency.value = 900 + Math.random() * 600;
			band.Q.value = 0.8;
			const gain = context.createGain();
			gain.gain.value = volume;
			source
				.connect(band)
				.connect(gain)
				.connect(spatial(context, destination, at));
			source.start();
		},
		/**
		 * The sounds of a fight, made from oscillators and noise like the splash: a bite, a blow landed, a blade
		 * cutting flesh, steel ringing on steel or armour, a cry of pain, a dog's yelp, a body falling, a swing that misses.
		 */
		fight(kind: FightSound, at: Vector, volume = 0.7) {
			const output = engine.output("effects");
			if (!output) return;
			const { context, destination } = output;
			const now = context.currentTime;
			const target = spatial(context, destination, at);
			const out = context.createGain();
			out.gain.value = volume;
			out.connect(target);
			const tone = (
				type: OscillatorType,
				from: number,
				to: number,
				length: number,
				level: number,
			) => {
				const oscillator = context.createOscillator();
				const gain = context.createGain();
				oscillator.type = type;
				oscillator.frequency.setValueAtTime(from, now);
				oscillator.frequency.exponentialRampToValueAtTime(to, now + length);
				gain.gain.setValueAtTime(level, now);
				gain.gain.exponentialRampToValueAtTime(0.001, now + length);
				oscillator.connect(gain).connect(out);
				oscillator.start(now);
				oscillator.stop(now + length);
			};
			const noise = (
				length: number,
				filter: BiquadFilterType,
				frequency: number,
				level: number,
			) => {
				const samples = Math.round(context.sampleRate * length);
				const buffer = context.createBuffer(1, samples, context.sampleRate);
				const data = buffer.getChannelData(0);
				for (let index = 0; index < samples; index++)
					data[index] = (Math.random() * 2 - 1) * (1 - index / samples) ** 2;
				const source = context.createBufferSource();
				source.buffer = buffer;
				const band = context.createBiquadFilter();
				band.type = filter;
				band.frequency.value = frequency;
				const gain = context.createGain();
				gain.gain.value = level;
				source.connect(band).connect(gain).connect(out);
				source.start(now);
			};
			if (kind === "bite") {
				noise(0.18, "bandpass", 2200, 0.8);
				tone("sawtooth", 150, 70, 0.25, 0.35);
			} else if (kind === "blow") {
				tone("sine", 140, 45, 0.22, 0.9);
				noise(0.1, "lowpass", 900, 0.6);
			} else if (kind === "cut") {
				noise(0.12, "highpass", 2600, 0.55);
				tone("sawtooth", 320, 90, 0.16, 0.3);
				noise(0.08, "lowpass", 700, 0.4);
			} else if (kind === "clang") {
				tone("triangle", 1850, 1780, 0.45, 0.45);
				tone("sine", 2730, 2650, 0.3, 0.25);
				noise(0.05, "highpass", 5200, 0.35);
			} else if (kind === "cry") {
				tone("triangle", 460, 240, 0.4, 0.6);
				tone("sawtooth", 230, 120, 0.4, 0.15);
			} else if (kind === "yelp") {
				tone("square", 900, 420, 0.22, 0.25);
			} else if (kind === "fall") {
				tone("sine", 90, 35, 0.5, 0.9);
				noise(0.4, "lowpass", 400, 0.6);
			} else noise(0.16, "highpass", 3000, 0.25);
		},
		/** A dry click on every button press, here and in later screens. */
		clickButtons() {
			document.addEventListener(
				"click",
				(event) => {
					if (
						event.target instanceof Element &&
						event.target.closest("button, [role=tab], summary")
					)
						this.play("click", { volume: 0.5 });
				},
				true,
			);
		},
	};
}
