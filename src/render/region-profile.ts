import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import type { Scene } from "@babylonjs/core/scene.js";

import type { RegionFrame, RegionTiming } from "./region-timing";

export function profileRegion(scene: Scene, canvas: HTMLCanvasElement) {
	const mode = new URLSearchParams(location.search).get("regionProfile");
	if (!mode) return;
	return (timing: RegionTiming) => createProfile(scene, canvas, mode, timing);
}

function createProfile(
	scene: Scene,
	canvas: HTMLCanvasElement,
	mode: string,
	timing: RegionTiming,
) {
	if (mode === "post") scene.postProcessesEnabled = false;
	const gl = canvas.getContext("webgl2");
	const info = gl?.getExtension("WEBGL_debug_renderer_info");
	const gpu =
		info && gl
			? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))
			: "unknown";
	const terrain = (name: string) =>
		name === "terrain" || name === "region-horizon";
	const cheap =
		mode === "ground"
			? new StandardMaterial("profile-ground", scene)
			: undefined;
	const samples: RegionFrame[] = [];
	let count = 0;

	const profile = {
		held: false,
		/** For diagnostics from the bench page. */
		scene,
		gpu,
		gpuTimer: timing.gpuTimer,
		collect: false,
		samples,
		view: undefined as
			| { x: number; z: number; yaw: number; pitch: number; distance: number }
			| undefined,
		count: () => count,
		dressed: () =>
			scene
				.getActiveMeshes()
				.data.slice(0, scene.getActiveMeshes().length)
				.some((mesh) => mesh.name.startsWith("ground-cover-")),

		begin() {
			profile.collect = true;
			timing.resetInterval();
			samples.length = 0;
		},
		async end() {
			profile.held = true;
			profile.collect = false;
			await timing.drainGpu();
		},
		render(previous?: RegionFrame) {
			if (cheap || mode === "terrain") {
				for (const mesh of scene.meshes) {
					if (!terrain(mesh.name)) continue;
					if (cheap) mesh.material = cheap;
					else mesh.isVisible = false;
				}
			}
			timing.render(() => scene.render());
			if (profile.collect && previous) samples.push(previous);
			count++;
		},
	};
	Object.assign(window, { kinfallRegionProfile: profile });
	return profile;
}
