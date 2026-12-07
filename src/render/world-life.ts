import { TargetCamera } from "@babylonjs/core/Cameras/targetCamera.js";
import type { Scene } from "@babylonjs/core/scene.js";
import { setFloraWind } from "./flora-sway";
import { fordLight } from "./ford-light";
import {
	particleCaps,
	particleLevels,
	worldParticles,
} from "./world-particles";
import { windAt } from "./world-wind";

type Quality = "low" | "medium" | "high" | "custom";

/**
 * The light of the hour and the world's motion: the shared wind bends the flora and carries the particles.
 * One function a frame updates both, so the region scene calls it as it called the light.
 * `game.totalHours` gives the time since the first day (the wind is drawn per day); without it the day is
 * taken as the first. Reduced motion freezes the sway and removes the particles; the low preset has none.
 */
export function worldLife(
	scene: Scene,
	viewDistance: () => number,
	game: {
		hour(elapsed: number): number;
		/** Hours since the first day; the session adds it to the game it hands the scene. */
		totalHours?: () => number;
		quality?: () => Quality;
		reducedMotion?: () => boolean;
	},
) {
	const light = fordLight(scene, viewDistance);
	let particles: ReturnType<typeof worldParticles> | undefined;
	let capsKey = "";
	let frozen = 0;
	const centre = { x: 0, y: 0, z: 0 };
	return (hour: number) => {
		light(hour);
		const hours = game.totalHours?.() ?? hour;
		const wind = windAt(hours);
		const still = game.reducedMotion?.() ?? false;
		// Reduced motion keeps the plants where they stood: a fixed lean, no sway, no gust passing.
		if (!still) frozen = hours * 60;
		setFloraWind(still ? { ...wind, strength: 0.3 } : wind, frozen);
		const quality = game.quality?.() ?? "high";
		const caps = particleCaps(quality === "custom" ? "high" : quality, still);
		const key = Object.values(caps).join();
		if (key !== capsKey) {
			capsKey = key;
			particles?.dispose();
			particles = Object.values(caps).some(Boolean)
				? worldParticles(scene, caps)
				: undefined;
		}
		const camera = scene.activeCamera;
		if (!particles || !camera) return;
		// The air life is centred where the camera looks, which the rig keeps just above the ground.
		if (!(camera instanceof TargetCamera)) return;
		const target = camera.getTarget();
		centre.x = target.x;
		centre.y = target.y - 1.15;
		centre.z = target.z;
		particles.frame(centre, wind, particleLevels(hour, wind));
	};
}
