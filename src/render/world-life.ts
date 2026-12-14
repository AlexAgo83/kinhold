import { TargetCamera } from "@babylonjs/core/Cameras/targetCamera.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import type { Scene } from "@babylonjs/core/scene.js";
import type { BiomeLook } from "../sim/world/biome-look";
import { setFloraWind } from "./flora-sway";
import { fordLight } from "./ford-light";
import { rainCap, rainLook, regionRain } from "./region-rain";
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
		/** How wet the day is, from 0 to 1 (src/app/region-weather.ts); dry when absent. */
		rain?: () => number;
	},
	/** The dry fog density of the place; the light starts from its own default, which this replaces. */
	fogDensity?: number,
	/** The biome look at a point of the ground (see the simulation's biome look); none keeps the engine's light. */
	lookAt?: (x: number, z: number) => BiomeLook,
) {
	const light = fordLight(scene, viewDistance);
	// Set before the first frame: the dry density is read from the scene once, on that first frame.
	if (fogDensity !== undefined) scene.fogDensity = fogDensity;
	let particles: ReturnType<typeof worldParticles> | undefined;
	let capsKey = "";
	let rain: ReturnType<typeof regionRain> | undefined;
	let rainSize = -1;
	let dryFog: number | undefined;
	let frozen = 0;
	const centre = { x: 0, y: 0, z: 0 };
	let look: BiomeLook | undefined;
	// Far away at first, so the first frame reads the look (a NaN would never compare above 8 m).
	let lookFrom = { x: Number.POSITIVE_INFINITY, z: 0 };
	return (hour: number) => {
		const share = game.rain?.() ?? 0;
		// The look is read where the camera stands, again once it has moved 8 m: borders fade as it crosses them.
		const seen = scene.activeCamera?.position;
		if (
			lookAt &&
			seen &&
			Math.hypot(seen.x - lookFrom.x, seen.z - lookFrom.z) > 8
		) {
			look = lookAt(seen.x, seen.z);
			lookFrom = { x: seen.x, z: seen.z };
		}
		light(hour, share, look);
		// Rain thickens the fog the scene set: the dry density is read once and kept.
		dryFog ??= scene.fogDensity;
		scene.fogDensity =
			(dryFog + (look?.fog.add ?? 0)) * (look?.fog.mul ?? 1) +
			rainLook(share).fog;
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
				? worldParticles(
						scene,
						caps,
						typeof location !== "undefined" &&
							new URLSearchParams(location.search).get("fauna") === "boost",
					)
				: undefined;
		}
		const size = rainCap(quality === "custom" ? "high" : quality, still);
		if (size !== rainSize) {
			rainSize = size;
			rain?.dispose();
			rain = size > 0 ? regionRain(scene, size) : undefined;
		}
		const camera = scene.activeCamera;
		if ((!particles && !rain) || !camera) return;
		// The air life is centred where the camera looks, which the rig keeps just above the ground.
		if (!(camera instanceof TargetCamera)) return;
		const target = camera.getTarget();
		centre.x = target.x;
		centre.y = target.y - 1.15;
		centre.z = target.z;
		rain?.frame(centre, wind, share, Vector3.Distance(camera.position, target));
		const levels = particleLevels(hour, wind);
		// Pollen, dust and fireflies stay down in the rain.
		for (const kind of ["dust", "pollen", "fireflies", "butterflies"] as const)
			levels[kind] *= 1 - share;
		particles?.frame(centre, wind, levels, look?.biomes);
	};
}
