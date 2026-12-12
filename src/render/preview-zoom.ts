import type { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera.js";

/**
 * The creator's zoom as one number: 0 is the closest the orbit camera may come, 1 the farthest, spread on
 * a logarithmic scale so each step of a slider feels the same near and far.
 */
export function previewZoom(camera: ArcRotateCamera) {
	let listener: ((level: number) => void) | undefined;
	let reported = Number.NaN;
	const range = () => {
		const near = Math.max(camera.lowerRadiusLimit ?? 0.1, 0.01);
		const far = Math.max(camera.upperRadiusLimit ?? near * 8, near * 1.01);
		return [near, far] as const;
	};
	return {
		level() {
			const [near, far] = range();
			const level = Math.log(camera.radius / near) / Math.log(far / near);
			return Math.min(1, Math.max(0, level));
		},
		set(level: number) {
			const [near, far] = range();
			camera.inertialRadiusOffset = 0;
			camera.radius = near * (far / near) ** Math.min(1, Math.max(0, level));
		},
		/** Calls `next` with the level now and whenever the wheel or the framing moves it. */
		listen(next: (level: number) => void) {
			listener = next;
			reported = Number.NaN;
		},
		/** Run every frame: tells the listener when the level moved. */
		report() {
			if (!listener) return;
			const level = this.level();
			if (Math.abs(level - reported) < 0.002) return;
			reported = level;
			listener(level);
		},
	};
}
