import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import type { Scene } from "@babylonjs/core/scene.js";

export function profileRegion(scene: Scene, canvas: HTMLCanvasElement) {
	const mode = new URLSearchParams(location.search).get("regionProfile");
	if (!mode) return;
	if (mode === "post") scene.postProcessesEnabled = false;
	const gl = canvas.getContext("webgl2");
	const info = gl?.getExtension("WEBGL_debug_renderer_info");
	const timer = gl?.getExtension("EXT_disjoint_timer_query_webgl2");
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
	const queries: WebGLQuery[] = [];
	const samples: { frame: number; cpu: number }[] = [];
	let previous = 0;
	let count = 0;
	let collect = false;
	let measureGpu = false;
	function readCompletedQueries() {
		if (!gl || !timer) return;
		while (
			queries[0] &&
			gl.getQueryParameter(queries[0], gl.QUERY_RESULT_AVAILABLE)
		) {
			const query = queries.shift();
			if (!query) break;
			if (gl.getParameter(timer.GPU_DISJOINT_EXT)) {
				gl.deleteQuery(query);
				for (const pending of queries.splice(0)) gl.deleteQuery(pending);
				return;
			}
			profile.gpuSamples.push(
				gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6,
			);
			gl.deleteQuery(query);
		}
	}

	const profile = {
		held: false,
		gpu,
		gpuTimer: Boolean(timer),
		samples,
		gpuSamples: [] as number[],
		view: undefined as
			| { x: number; z: number; yaw: number; pitch: number; distance: number }
			| undefined,
		count: () => count,
		dressed: () =>
			scene
				.getActiveMeshes()
				.data.slice(0, scene.getActiveMeshes().length)
				.some((mesh) => mesh.name.startsWith("ground-cover-")),

		begin(gpuTiming: boolean) {
			measureGpu = gpuTiming;
			collect = true;
			previous = 0;
			samples.length = 0;
			profile.gpuSamples.length = 0;
		},
		async end() {
			profile.held = true;
			for (let i = 0; i < 120 && queries.length && !gl?.isContextLost(); i++) {
				await new Promise(requestAnimationFrame);
				readCompletedQueries();
			}
			for (const query of queries.splice(0)) gl?.deleteQuery(query);
		},

		render(now: number) {
			const began = performance.now();
			if (cheap || mode === "terrain") {
				for (const mesh of scene.meshes) {
					if (!terrain(mesh.name)) continue;
					if (cheap) mesh.material = cheap;
					else mesh.isVisible = false;
				}
			}
			if (measureGpu) readCompletedQueries();
			const query =
				measureGpu && timer && queries.length < 8
					? gl?.createQuery()
					: undefined;
			if (query && timer) gl?.beginQuery(timer.TIME_ELAPSED_EXT, query);
			const draw = performance.now();
			scene.render();
			const render = performance.now() - draw;
			if (query && timer) {
				gl?.endQuery(timer.TIME_ELAPSED_EXT);
				queries.push(query);
			}
			if (collect && previous && samples.length < 4000)
				samples.push({ frame: now - previous, cpu: began - now + render });
			previous = now;
			count++;
		},
	};
	Object.assign(window, { kinfallRegionProfile: profile });
	return profile;
}
