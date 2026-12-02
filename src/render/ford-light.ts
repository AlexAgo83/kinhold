import type { Scene } from "@babylonjs/core/scene.js";
import { lightScene } from "./bench-light";

export function fordLight(scene: Scene) {
	const { sun, ambient } = lightScene(scene, 335);
	return (hour: number) => {
		const daylight = hour >= 6 && hour < 18;
		const twilight = hour === 0 || hour === 5 || hour === 18;
		sun.intensity = daylight ? 1.5 : twilight ? 0.78 : 0.23;
		ambient.intensity = daylight ? 0.85 : twilight ? 0.64 : 0.46;
		sun.direction.set(
			hour === 18 ? 0.55 : -0.55,
			daylight ? -0.8 : -0.42,
			0.28,
		);
	};
}
