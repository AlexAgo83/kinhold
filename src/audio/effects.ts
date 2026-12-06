import { type AudioEngine, place } from "./audio-engine";

type Vector = readonly [number, number, number];
const asset = (name: string) => new URL(name, import.meta.url).href;
// Kenney's CC0 packs, transcoded to Opus (see THIRD_PARTY.md).
const files = {
	"step-1": asset("../../assets/audio/effects/step-1.opus"),
	"step-2": asset("../../assets/audio/effects/step-2.opus"),
	"step-3": asset("../../assets/audio/effects/step-3.opus"),
	"step-4": asset("../../assets/audio/effects/step-4.opus"),
	"step-5": asset("../../assets/audio/effects/step-5.opus"),
	"chest-open": asset("../../assets/audio/effects/chest-open.opus"),
	pickup: asset("../../assets/audio/effects/pickup.opus"),
	use: asset("../../assets/audio/effects/use.opus"),
	rummage: asset("../../assets/audio/effects/rummage.opus"),
	page: asset("../../assets/audio/effects/page.opus"),
	click: asset("../../assets/audio/effects/click.opus"),
};
export type Effect = keyof typeof files;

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
