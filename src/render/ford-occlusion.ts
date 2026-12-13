import type { Camera } from "@babylonjs/core/Cameras/camera.js";
import { SSAO2RenderingPipeline } from "@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/ssao2RenderingPipeline.js";
import { GeometryBufferRenderer } from "@babylonjs/core/Rendering/geometryBufferRenderer.js";
import type { Scene } from "@babylonjs/core/scene.js";

/**
 * The ambient occlusion of the region, or undefined where the browser cannot draw it: it is a finish, not a
 * requirement. It works at half the screen's CSS pixels whatever the density, the depth and normals it reads
 * included: a Retina screen draws the frame at twice the size each way, and the occlusion's own full-size depth pass
 * cost the MacBook about 10 ms a frame (M-2216). The occlusion is blurred, so a dense screen loses nothing it
 * showed; a screen of density 1 keeps the same buffers.
 */
export function createOcclusion(scene: Scene, camera: Camera) {
	let occlusion: SSAO2RenderingPipeline;
	try {
		const density = Math.max(1, globalThis.devicePixelRatio || 1);
		occlusion = new SSAO2RenderingPipeline(
			"ford-ao",
			scene,
			0.5 / density,
			[camera],
			density > 1 ? new GeometryBufferRenderer(scene, 0.5 / density) : false,
		);
	} catch (error) {
		console.warn("Ambient occlusion unavailable", error);
		return undefined;
	}
	occlusion.radius = 1.4;
	occlusion.totalStrength = 1.1;
	occlusion.samples = 16;
	occlusion.maxZ = 160;
	return occlusion;
}
