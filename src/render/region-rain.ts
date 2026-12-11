import "@babylonjs/core/Particles/particleSystemComponent.js";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture.js";
import { Color4 } from "@babylonjs/core/Maths/math.color.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { ParticleSystem } from "@babylonjs/core/Particles/particleSystem.js";
import type { Scene } from "@babylonjs/core/scene.js";
import type { Wind } from "./world-wind";

/** How many streaks are alive at once in steady rain, by quality: none with reduced motion. */
export function rainCap(
	quality: "low" | "medium" | "high",
	reducedMotion: boolean,
) {
	if (reducedMotion) return 0;
	return quality === "low" ? 160 : quality === "medium" ? 300 : 450;
}

/** What rain does to the light and the air, for a rain share from 0 to 1. */
export function rainLook(share: number) {
	return {
		/** Scales the sun and the sky fill. */
		light: 1 - 0.4 * share,
		/** Scales the painted sky. */
		sky: 1 - 0.3 * share,
		/** Added to the fog density. */
		fog: 0.0024 * share,
		/** How far the fog colour is pulled to a flat grey. */
		grey: 0.55 * share,
	};
}

/** A thin pale streak, drawn once: opaque at its head and fading toward its tail. */
function streak(scene: Scene) {
	const texture = new DynamicTexture(
		"rain-streak",
		{ width: 8, height: 64 },
		scene,
		false,
	);
	const context = texture.getContext() as CanvasRenderingContext2D;
	const fade = context.createLinearGradient(0, 0, 0, 64);
	fade.addColorStop(0, "rgba(255,255,255,0)");
	fade.addColorStop(1, "rgba(255,255,255,1)");
	context.fillStyle = fade;
	context.fillRect(1, 0, 6, 64);
	texture.hasAlpha = true;
	texture.update();
	return texture;
}

const fall = 22;
const life = 0.55;
const nearHalf = 10;

/**
 * How far the layer reaches for a camera `distance` from its target: the half width of the emit box, in
 * metres, and the factor that grows each streak so a wider, thinner layer still reads. Near the ground it is
 * the original 20 m square; zoomed out it follows the view, up to a ceiling that keeps the pool visible.
 */
export function rainReach(distance: number) {
	const half = Math.min(90, Math.max(nearHalf, 0.6 * distance));
	return { half, streak: Math.sqrt(half / nearHalf) };
}

/**
 * A light layer of falling streaks around the view: one pooled particle system, sized by `cap` and never
 * grown, whose emitter follows the camera. A frame only moves the emitter, leans the fall with the wind and
 * sets the rate from the rain share, so it allocates nothing.
 */
export function regionRain(scene: Scene, cap: number) {
	const system = new ParticleSystem("region-rain", cap, scene);
	system.particleTexture = streak(scene);
	const emitter = new Vector3();
	system.emitter = emitter;
	// Upright quads that turn to face the camera: each streak is a tall, thin sprite.
	system.billboardMode = ParticleSystem.BILLBOARDMODE_Y;
	system.color1 = new Color4(0.85, 0.92, 1, 0.8);
	system.color2 = new Color4(0.75, 0.85, 0.95, 0.6);
	system.colorDead = new Color4(0.7, 0.8, 0.9, 0);
	system.minSize = 0.5;
	system.maxSize = 0.7;
	system.minScaleX = 0.08;
	system.maxScaleX = 0.12;
	system.minScaleY = 2.5;
	system.maxScaleY = 3.5;
	system.minLifeTime = life * 0.9;
	system.maxLifeTime = life * 1.1;
	const low = new Vector3(-nearHalf, 0, -nearHalf);
	const high = new Vector3(nearHalf, 0, nearHalf);
	system.minEmitBox = low;
	system.maxEmitBox = high;
	system.minEmitPower = fall * 0.9;
	system.maxEmitPower = fall * 1.1;
	system.blendMode = ParticleSystem.BLENDMODE_STANDARD;
	system.emitRate = 0;
	system.start();
	return {
		/**
		 * Centres the layer a few metres above a ground point; `share` is the rain share, from 0 to 1 and
		 * `distance` is how far the camera sits from that point, which widens the layer.
		 */
		frame(
			centre: { x: number; y: number; z: number },
			wind: Wind,
			share: number,
			distance = 0,
		) {
			const reach = rainReach(distance);
			low.set(-reach.half, 0, -reach.half);
			high.set(reach.half, 0, reach.half);
			system.minScaleX = 0.08 * reach.streak;
			system.maxScaleX = 0.12 * reach.streak;
			system.minScaleY = 2.5 * reach.streak;
			system.maxScaleY = 3.5 * reach.streak;
			emitter.set(centre.x, centre.y + 8, centre.z);
			// The streaks lean a little down the wind.
			const lean = 0.12 + 0.25 * wind.strength;
			const x = Math.cos(wind.direction) * lean;
			const z = Math.sin(wind.direction) * lean;
			system.direction1.set(x - 0.03, -1, z - 0.03);
			system.direction2.set(x + 0.03, -1, z + 0.03);
			system.emitRate = share > 0.02 ? (share * cap) / life : 0;
		},
		dispose() {
			system.dispose();
		},
	};
}
