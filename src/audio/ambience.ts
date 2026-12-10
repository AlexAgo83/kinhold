import { type AudioEngine, place } from "./audio-engine";

type Vector = readonly [number, number, number];

/** How much of the night it is, 0 by day to 1 at night, easing over two hours at dusk and dawn. */
export function nightShare(hourOfDay: number) {
	if (hourOfDay >= 21 || hourOfDay < 5) return 1;
	if (hourOfDay >= 19) return (hourOfDay - 19) / 2;
	if (hourOfDay < 7) return 1 - (hourOfDay - 5) / 2;
	return 0;
}

/** The level of the rain bed for a rain share from 0 to 1: nothing when dry, a steady hiss in rain. */
export function rainGain(share: number) {
	return 0.11 * share;
}

/**
 * The region's ambience, made from filtered noise so it needs no recordings: wind everywhere, quieter at
 * night; crickets after dusk; birds calling around the camera by day; and the river, placed on its nearest
 * point so it pans and fades with the camera.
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
		// Rain: a hiss of high noise on the leaves with a duller patter under it, silent until it rains.
		const rain = gain(0);
		loop()
			.connect(filter("highpass", 2400, 0.4))
			.connect(gain(0.8))
			.connect(rain);
		loop()
			.connect(filter("bandpass", 700, 0.6))
			.connect(gain(0.5))
			.connect(rain);
		rain.connect(destination);
		// Crickets: a high tone trilled fast, in short bursts.
		const crickets = gain(0);
		const tone = context.createOscillator();
		tone.frequency.value = 4400;
		// A square wave swings from -1 to 1: halved and added to 0.5 it gates the tone on and off.
		// Fed straight into a gain it only flips the tone's phase and leaves a continuous whistle.
		const gate = (rate: number) => {
			const node = gain(0.5);
			const clock = context.createOscillator();
			clock.type = "square";
			clock.frequency.value = rate;
			clock.connect(gain(0.5)).connect(node.gain);
			clock.start();
			return node;
		};
		const trill = gate(28);
		const bursts = gate(1.3);
		tone.connect(trill).connect(bursts).connect(crickets).connect(destination);
		tone.start();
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
		return { context, destination, wind, crickets, river, rain };
	}
	// A bird call: two to four quick falling whistles from a point near the camera.
	function chirp(
		{ context, destination }: { context: AudioContext; destination: AudioNode },
		at: Vector,
	) {
		const panner = context.createPanner();
		panner.panningModel = "HRTF";
		panner.refDistance = 6;
		place(panner, at);
		panner.connect(destination);
		const pitch = 2600 + Math.random() * 2200;
		const notes = 2 + Math.floor(Math.random() * 3);
		for (let note = 0; note < notes; note++) {
			const start = context.currentTime + note * 0.14;
			const tone = context.createOscillator();
			tone.frequency.setValueAtTime(pitch * 1.25, start);
			tone.frequency.exponentialRampToValueAtTime(pitch, start + 0.09);
			const level = context.createGain();
			level.gain.setValueAtTime(0, start);
			level.gain.linearRampToValueAtTime(0.025, start + 0.015);
			level.gain.linearRampToValueAtTime(0, start + 0.1);
			tone.connect(level).connect(panner);
			tone.start(start);
			tone.stop(start + 0.12);
		}
	}
	let shownNight = -1;
	let nextCall = 0;
	let shownRain = -1;
	return {
		/** Called every frame with the hour of the day, where the river is heard from and where the ears are. */
		update(
			hourOfDay: number,
			river: Vector,
			ears: Vector,
			strength = 0.4,
			rain = 0,
		) {
			if (!nodes) {
				const output = engine.output("ambience");
				if (!output) return;
				nodes = build(output.context, output.destination);
			}
			place(nodes.river, river);
			const night = Math.round(nightShare(hourOfDay) * 20) / 20;
			const wet = Math.round(rain * 20) / 20;
			if (wet !== shownRain) {
				shownRain = wet;
				nodes.rain.gain.setTargetAtTime(
					rainGain(wet),
					nodes.context.currentTime,
					1.5,
				);
			}
			// Birds keep quiet in the rain.
			if (night < 0.5 && wet < 0.3 && nodes.context.currentTime >= nextCall) {
				nextCall = nodes.context.currentTime + 2 + Math.random() * 7;
				const angle = Math.random() * 2 * Math.PI;
				const distance = 8 + Math.random() * 20;
				chirp(nodes, [
					ears[0] + Math.cos(angle) * distance,
					ears[1] + 3,
					ears[2] + Math.sin(angle) * distance,
				]);
			}
			if (night === shownNight) return;
			shownNight = night;
			const time = nodes.context.currentTime;
			// The wind is as loud as the shared wind blows: 0.4, an ordinary breeze, keeps the old level.
			nodes.wind.gain.setTargetAtTime(
				0.16 * (1 - 0.5 * night) * (0.4 + 1.5 * strength),
				time,
				1,
			);
			nodes.crickets.gain.setTargetAtTime(0.012 * night, time, 1);
		},
	};
}
