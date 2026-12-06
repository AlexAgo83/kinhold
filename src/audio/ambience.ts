import { type AudioEngine, place } from "./audio-engine";

type Vector = readonly [number, number, number];

/** How much of the night it is, 0 by day to 1 at night, easing over two hours at dusk and dawn. */
export function nightShare(hourOfDay: number) {
	if (hourOfDay >= 21 || hourOfDay < 5) return 1;
	if (hourOfDay >= 19) return (hourOfDay - 19) / 2;
	if (hourOfDay < 7) return 1 - (hourOfDay - 5) / 2;
	return 0;
}

/**
 * The region's ambience, made from filtered noise so it needs no recordings: wind everywhere, quieter at
 * night; crickets after dusk; and the river, placed on its nearest point so it pans and fades with the camera.
 */
export function ambience(engine: AudioEngine) {
	let nodes: ReturnType<typeof build> | undefined;
	function build(context: AudioContext, destination: AudioNode) {
		const noise = context.createBuffer(
			1,
			context.sampleRate * 2,
			context.sampleRate,
		);
		const samples = noise.getChannelData(0);
		for (let index = 0; index < samples.length; index++)
			samples[index] = Math.random() * 2 - 1;
		const loop = () => {
			const source = context.createBufferSource();
			source.buffer = noise;
			source.loop = true;
			source.start(0, Math.random() * 2);
			return source;
		};
		const filter = (type: BiquadFilterType, frequency: number, q = 0.7) => {
			const node = context.createBiquadFilter();
			node.type = type;
			node.frequency.value = frequency;
			node.Q.value = q;
			return node;
		};
		const gain = (value: number) => {
			const node = context.createGain();
			node.gain.value = value;
			return node;
		};
		// Wind: a broad band of noise whose level drifts slowly, like gusts.
		const wind = gain(0);
		const gusts = context.createOscillator();
		gusts.frequency.value = 0.07;
		const gustDepth = gain(0.06);
		gusts.connect(gustDepth).connect(wind.gain);
		gusts.start();
		loop()
			.connect(filter("bandpass", 450, 0.5))
			.connect(wind)
			.connect(destination);
		// Crickets: a high tone trilled fast, in short bursts.
		const crickets = gain(0);
		const tone = context.createOscillator();
		tone.frequency.value = 4400;
		const trill = gain(0);
		const trillRate = context.createOscillator();
		trillRate.type = "square";
		trillRate.frequency.value = 28;
		trillRate.connect(trill.gain);
		const bursts = gain(0);
		const burstRate = context.createOscillator();
		burstRate.type = "square";
		burstRate.frequency.value = 1.3;
		burstRate.connect(bursts.gain);
		tone.connect(trill).connect(bursts).connect(crickets).connect(destination);
		for (const oscillator of [tone, trillRate, burstRate]) oscillator.start();
		// River: low rushing noise from a point that follows the nearest stretch of water.
		const river = context.createPanner();
		river.panningModel = "HRTF";
		river.distanceModel = "inverse";
		river.refDistance = 10;
		river.rolloffFactor = 1.4;
		loop()
			.connect(filter("lowpass", 900))
			.connect(filter("highpass", 120))
			.connect(gain(0.5))
			.connect(river)
			.connect(destination);
		return { context, wind, crickets, river };
	}
	let shownNight = -1;
	return {
		/** Called every frame with the hour of the day and where the river is heard from. */
		update(hourOfDay: number, river: Vector) {
			if (!nodes) {
				const output = engine.output("ambience");
				if (!output) return;
				nodes = build(output.context, output.destination);
			}
			place(nodes.river, river);
			const night = Math.round(nightShare(hourOfDay) * 20) / 20;
			if (night === shownNight) return;
			shownNight = night;
			const time = nodes.context.currentTime;
			nodes.wind.gain.setTargetAtTime(0.16 * (1 - 0.5 * night), time, 1);
			nodes.crickets.gain.setTargetAtTime(0.03 * night, time, 1);
		},
	};
}
