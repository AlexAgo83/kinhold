import "@babylonjs/core/Particles/particleSystemComponent.js";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture.js";
import { Color4 } from "@babylonjs/core/Maths/math.color.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { ParticleSystem } from "@babylonjs/core/Particles/particleSystem.js";
import type { Scene } from "@babylonjs/core/scene.js";
import type { Wind } from "./world-wind";

export type ParticleKind =
	| "leaves"
	| "dust"
	| "pollen"
	| "fireflies"
	| "birds"
	| "butterflies";

/** The most particles of each kind alive at once: the pools are made at this size and never grow. */
const full: Record<ParticleKind, number> = {
	leaves: 60,
	dust: 40,
	pollen: 80,
	fireflies: 50,
	birds: 6,
	butterflies: 14,
};

/** Particle pools by quality: none on the low preset or with reduced motion, half on medium. */
export function particleCaps(
	quality: "low" | "medium" | "high",
	reducedMotion: boolean,
): Record<ParticleKind, number> {
	const share =
		reducedMotion || quality === "low" ? 0 : quality === "medium" ? 0.5 : 1;
	return Object.fromEntries(
		Object.entries(full).map(([kind, count]) => [
			kind,
			Math.floor(count * share),
		]),
	) as Record<ParticleKind, number>;
}

/** How hard each kind is emitting at an hour, from 0 to 1: pollen by day, fireflies from dusk, leaves on gusts. */
export function particleLevels(hour: number, wind: Wind) {
	const day = hour >= 7 && hour < 18 ? 1 : 0;
	const dark = hour >= 19.5 || hour < 5 ? 1 : 0;
	return {
		leaves: Math.max(0, (wind.strength - 0.35) / 0.65),
		dust: day * (0.3 + 0.7 * wind.strength),
		pollen: day * (1 - 0.6 * wind.strength),
		fireflies: dark * (1 - wind.strength),
		birds: hour >= 6 && hour < 19 ? 1 : 0,
		// Butterflies fly in the warm, calm hours of the day only.
		butterflies:
			hour >= 9 && hour < 17 ? Math.max(0, 1 - 1.4 * wind.strength) : 0,
	} satisfies Record<ParticleKind, number>;
}

/** A soft round sprite, or a small "v" for a bird, drawn once. */
function sprite(scene: Scene, name: string, shape: "soft" | "bird" | "wings") {
	const texture = new DynamicTexture(name, 32, scene, false);
	const context = texture.getContext() as CanvasRenderingContext2D;
	if (shape === "wings") {
		context.fillStyle = "white";
		for (const [cx, rx] of [
			[10, 8],
			[22, 8],
		] as const) {
			context.beginPath();
			context.ellipse(cx, 14, rx, 11, 0, 0, Math.PI * 2);
			context.fill();
		}
	} else if (shape === "bird") {
		context.strokeStyle = "white";
		context.lineWidth = 3;
		context.beginPath();
		context.moveTo(3, 12);
		context.quadraticCurveTo(10, 8, 16, 18);
		context.quadraticCurveTo(22, 8, 29, 12);
		context.stroke();
	} else {
		const glow = context.createRadialGradient(16, 16, 0, 16, 16, 16);
		glow.addColorStop(0, "rgba(255,255,255,1)");
		glow.addColorStop(1, "rgba(255,255,255,0)");
		context.fillStyle = glow;
		context.fillRect(0, 0, 32, 32);
	}
	texture.hasAlpha = true;
	texture.update();
	return texture;
}

type Look = {
	colours: [string, string];
	size: [number, number];
	life: [number, number];
	/** The box around the view's centre where they start, as half sizes in metres: across, up from, and above. */
	box: [number, number, number];
	speed: number;
	additive?: boolean;
};

const looks: Record<ParticleKind, Look> = {
	leaves: {
		colours: ["#7f9a3c", "#a8823e"],
		size: [0.14, 0.26],
		life: [3, 6],
		box: [24, 0.2, 2],
		speed: 3.5,
	},
	dust: {
		colours: ["#d8c49a", "#bfa77a"],
		size: [0.5, 1.1],
		life: [2, 4],
		box: [24, 0, 0.6],
		speed: 1.2,
	},
	pollen: {
		colours: ["#fff6c8", "#f4f1e0"],
		size: [0.06, 0.12],
		life: [6, 10],
		box: [20, 0.3, 2.5],
		speed: 0.4,
	},
	fireflies: {
		colours: ["#e8ff7a", "#c9f25a"],
		size: [0.1, 0.16],
		life: [3, 6],
		box: [20, 0.2, 1.5],
		speed: 0.3,
		additive: true,
	},
	birds: {
		colours: ["#2b2a28", "#3a3632"],
		size: [1.2, 1.8],
		life: [20, 28],
		box: [80, 45, 70],
		speed: 7,
	},
	butterflies: {
		colours: ["#f0a030", "#f4d34a"],
		size: [0.28, 0.45],
		life: [5, 9],
		box: [26, 0.3, 1.8],
		speed: 0.5,
	},
};

type Mix = { colours: [string, string]; size: [number, number] };

/** The birds of each biome (Lanternfell crows, Saltmeadow gulls, Ochre Steps vultures, Thistlewake swallows). */
const birdKinds: readonly Mix[] = [
	{ colours: ["#2b2a28", "#3a3632"], size: [1.2, 1.8] },
	{ colours: ["#f4f1e8", "#d8d4c8"], size: [1.0, 1.5] },
	{ colours: ["#3b2e26", "#5a4636"], size: [2.0, 2.8] },
	{ colours: ["#2f3f66", "#46567c"], size: [0.8, 1.2] },
];

/** The butterflies of each biome: pale blue, white, yellow, orange. */
const butterflyKinds: readonly Mix[] = [
	{ colours: ["#a9cdf0", "#d3e6f8"], size: [0.26, 0.4] },
	{ colours: ["#f8f8ee", "#e8ecd8"], size: [0.28, 0.42] },
	{ colours: ["#ecc34a", "#f6dc7a"], size: [0.28, 0.42] },
	{ colours: ["#f0a030", "#f4d34a"], size: [0.3, 0.48] },
];

const channel = (hex: string, at: number) =>
	Number.parseInt(hex.slice(1 + at * 2, 3 + at * 2), 16);

/** The biome-weighted blend of the kinds' colours and sizes; the first kind when the weights are unknown. */
export function blendKinds(
	kinds: readonly Mix[],
	weights?: readonly number[],
): Mix {
	const total = weights?.reduce((a, b) => a + b, 0) ?? 0;
	const at = (index: number) =>
		total > 0 ? (weights?.[index] ?? 0) / total : index === 0 ? 1 : 0;
	const colour = (which: 0 | 1) =>
		`#${[0, 1, 2]
			.map((c) =>
				Math.round(
					kinds.reduce(
						(sum, kind, i) => sum + channel(kind.colours[which], c) * at(i),
						0,
					),
				)
					.toString(16)
					.padStart(2, "0"),
			)
			.join("")}`;
	const size = (which: 0 | 1) =>
		kinds.reduce((sum, kind, i) => sum + kind.size[which] * at(i), 0);
	return { colours: [colour(0), colour(1)], size: [size(0), size(1)] };
}

/**
 * Light life in the air around the view: leaves and blades on gusts, dust by day, pollen by day, fireflies at
 * dusk and night, a few birds crossing high. Each kind is one pooled system sized by `caps`; a frame only moves
 * the emitters and sets rates, allocating nothing.
 */
export function worldParticles(
	scene: Scene,
	caps: Record<ParticleKind, number>,
	/** Capture aid (`?fauna=boost`): birds and butterflies drawn four times larger and closer, so a frame shows them. */
	boost = false,
) {
	const systems = (Object.keys(looks) as ParticleKind[])
		.filter((kind) => caps[kind] > 0)
		.map((kind) => {
			const look = looks[kind];
			const system = new ParticleSystem(`world-${kind}`, caps[kind], scene);
			system.particleTexture = sprite(
				scene,
				`world-${kind}`,
				kind === "birds" ? "bird" : kind === "butterflies" ? "wings" : "soft",
			);
			system.emitter = new Vector3();
			system.color1 = Color4.FromHexString(`${look.colours[0]}ff`);
			system.color2 = Color4.FromHexString(`${look.colours[1]}ff`);
			system.colorDead = new Color4(
				system.color2.r,
				system.color2.g,
				system.color2.b,
				0,
			);
			const grow =
				boost && (kind === "birds" || kind === "butterflies") ? 3 : 1;
			[system.minSize, system.maxSize] = [
				look.size[0] * grow,
				look.size[1] * grow,
			];
			[system.minLifeTime, system.maxLifeTime] = look.life;
			const across = boost && kind === "birds" ? look.box[0] / 4 : look.box[0];
			system.minEmitBox = new Vector3(-across, look.box[1], -across);
			system.maxEmitBox = new Vector3(
				across,
				look.box[1] + look.box[2] / (boost && kind === "birds" ? 4 : 1),
				across,
			);
			system.minEmitPower = look.speed * 0.6;
			system.maxEmitPower = look.speed;
			system.blendMode = look.additive
				? ParticleSystem.BLENDMODE_ADD
				: ParticleSystem.BLENDMODE_STANDARD;
			system.emitRate = 0;
			system.start();
			return { kind, system, look, emitter: system.emitter as Vector3 };
		});
	let seenBiomes = "";
	return {
		/** Centres the systems on a ground point and points them down the wind; `levels` from `particleLevels`. */
		frame(
			centre: { x: number; y: number; z: number },
			wind: Wind,
			levels: Record<ParticleKind, number>,
			/** The biome weights at the centre: they choose the birds and the butterflies. */
			biomes?: readonly number[],
		) {
			if (biomes) {
				const key = biomes.map((w) => w.toFixed(2)).join();
				if (key !== seenBiomes) {
					seenBiomes = key;
					for (const { kind, system } of systems) {
						const mix =
							kind === "birds"
								? blendKinds(birdKinds, biomes)
								: kind === "butterflies"
									? blendKinds(butterflyKinds, biomes)
									: undefined;
						if (!mix) continue;
						system.color1 = Color4.FromHexString(`${mix.colours[0]}ff`);
						system.color2 = Color4.FromHexString(`${mix.colours[1]}ff`);
						[system.minSize, system.maxSize] = [
							mix.size[0] * (boost ? 4 : 1),
							mix.size[1] * (boost ? 4 : 1),
						];
					}
				}
			}
			const x = Math.cos(wind.direction);
			const z = Math.sin(wind.direction);
			for (const { kind, system, look, emitter } of systems) {
				emitter.set(centre.x, centre.y, centre.z);
				system.direction1.set(
					x * 0.8 - z * 0.3,
					kind === "birds" ? 0 : 0.15,
					z * 0.8 + x * 0.3,
				);
				system.direction2.set(
					x * 0.8 + z * 0.3,
					kind === "fireflies" ? 0.3 : kind === "butterflies" ? 0.12 : 0.05,
					z * 0.8 - x * 0.3,
				);
				const life = (look.life[0] + look.life[1]) / 2;
				system.emitRate = (levels[kind] * system.getCapacity()) / life;
			}
		},
		dispose() {
			for (const { system } of systems) system.dispose();
		},
	};
}
