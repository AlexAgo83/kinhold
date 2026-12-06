import { TargetCamera } from "@babylonjs/core/Cameras/targetCamera.js";
import { DepthOfFieldEffectBlurLevel } from "@babylonjs/core/PostProcesses/depthOfFieldEffect.js";
import { benchOff, finishScale, watchFinishes } from "./bench-off";
import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent.js";
import "@babylonjs/core/Rendering/depthRendererSceneComponent.js";
import "@babylonjs/core/Rendering/geometryBufferRendererSceneComponent.js";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight.js";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight.js";
import { CascadedShadowGenerator } from "@babylonjs/core/Lights/Shadows/cascadedShadowGenerator.js";
import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator.js";
import { ImageProcessingConfiguration } from "@babylonjs/core/Materials/imageProcessingConfiguration.js";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { HDRCubeTexture } from "@babylonjs/core/Materials/Textures/hdrCubeTexture.js";
import { Texture } from "@babylonjs/core/Materials/Textures/texture.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh.js";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder.js";
import { DefaultRenderingPipeline } from "@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline.js";
import { SSAO2RenderingPipeline } from "@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/ssao2RenderingPipeline.js";
import { Scene } from "@babylonjs/core/scene.js";
import { resources } from "./bench-resources";

/** Photographic sky, warm sun with soft shadows, haze and a filmic grade, after the illustrations. */
export function fordLight(scene: Scene, regionViewDistance?: () => number) {
	const url = new URL("../../assets/ford/ground/sky.hdr", import.meta.url);
	const sky = new HDRCubeTexture(
		url.href,
		scene,
		256,
		false,
		true,
		false,
		true,
	);
	sky.rotationY = 1.9;
	scene.environmentTexture = sky;
	scene.environmentIntensity = 0.3;
	const box = CreateBox(resources.sky, { size: 1_400 }, scene);
	const boxMaterial = new StandardMaterial(resources.sky, scene);
	boxMaterial.backFaceCulling = false;
	boxMaterial.disableLighting = true;
	boxMaterial.disableDepthWrite = true;
	const backdrop = sky.clone();
	backdrop.coordinatesMode = Texture.SKYBOX_MODE;
	boxMaterial.reflectionTexture = backdrop;
	boxMaterial.diffuseColor.set(0, 0, 0);
	boxMaterial.specularColor.set(0, 0, 0);
	boxMaterial.fogEnabled = false;
	box.material = boxMaterial;
	box.infiniteDistance = true;
	box.isPickable = false;
	box.renderingGroupId = 0;

	const sun = new DirectionalLight(
		resources.sun,
		new Vector3(-0.5, -0.62, 0.6),
		scene,
	);
	sun.diffuse = Color3.FromHexString("#ffe2b0");
	sun.intensity = 2.4;
	const ambient = new HemisphericLight(resources.ambient, Vector3.Up(), scene);
	ambient.diffuse = Color3.FromHexString("#b9cbe6");
	ambient.groundColor = Color3.FromHexString("#6b6248");
	ambient.intensity = 0.55;

	scene.fogMode = Scene.FOGMODE_EXP2;
	scene.fogDensity = 0.0042;
	scene.fogColor = Color3.FromHexString("#cfdbe6");

	// Cascades where the browser supports them, one plain shadow map otherwise.
	const reducedCascades = Boolean(regionViewDistance) || benchOff("cascade2");
	const shadows = CascadedShadowGenerator.IsSupported
		? new CascadedShadowGenerator(2048, sun)
		: new ShadowGenerator(2048, sun);
	if (shadows instanceof CascadedShadowGenerator) {
		shadows.numCascades = reducedCascades ? 2 : 3;
		shadows.shadowMaxZ = reducedCascades ? 100 : 180;
		if (regionViewDistance) {
			scene.onBeforeRenderObservable.add(() => {
				// Quantize the split range to keep tiny zoom changes from moving the shadows.
				const reach = Math.ceil((regionViewDistance() + 55) / 20) * 20;
				if (shadows.shadowMaxZ !== reach) shadows.shadowMaxZ = reach;
			});
		}
		shadows.lambda = 0.85;
		shadows.stabilizeCascades = true;
	}
	shadows.usePercentageCloserFiltering = true;
	shadows.filteringQuality = ShadowGenerator.QUALITY_MEDIUM;
	shadows.darkness = 0.58;
	shadows.bias = 0.004;
	shadows.normalBias = 0.02;
	const casts = (mesh: AbstractMesh) =>
		mesh.name !== resources.ground &&
		mesh.name !== resources.sky &&
		mesh.name !== "region-horizon" &&
		!mesh.name.startsWith("river") &&
		!mesh.name.startsWith("ford-water") &&
		!mesh.name.startsWith("ground-cover") &&
		(!regionViewDistance || (mesh.isVisible && mesh.name !== "tree-impostor"));
	const register = (mesh: AbstractMesh) => {
		// The sky sits outside every shadow cascade: sampling one there gave NaN and a black sky.
		mesh.receiveShadows =
			mesh.name !== resources.sky && mesh.name !== "region-horizon";
		// Loaders rename a mesh right after adding it: decide once the name is final. A hidden instance source
		// left in the list would cast the shadow of every one of its instances.
		queueMicrotask(() => {
			if (!mesh.isDisposed() && casts(mesh)) {
				shadows.addShadowCaster(mesh, false);
				if (regionViewDistance)
					mesh.onDisposeObservable.addOnce(() =>
						shadows.removeShadowCaster(mesh, false),
					);
			}
		});
	};
	for (const mesh of scene.meshes) register(mesh);
	scene.onNewMeshAddedObservable.add(register);

	const camera = scene.activeCamera;
	if (camera) {
		const pipeline = new DefaultRenderingPipeline("ford-grade", true, scene, [
			camera,
		]);
		pipeline.fxaaEnabled = true;
		pipeline.bloomEnabled = true;
		pipeline.bloomThreshold = 0.82;
		pipeline.bloomWeight = 0.18;
		pipeline.bloomKernel = 48;
		pipeline.imageProcessingEnabled = true;
		const grade = pipeline.imageProcessing;
		grade.toneMappingEnabled = true;
		grade.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
		grade.exposure = 1.05;
		grade.contrast = 1.18;
		grade.vignetteEnabled = true;
		grade.vignetteWeight = 1.6;
		grade.vignetteColor.set(0.12, 0.08, 0.04, 0);
		let occlusion: SSAO2RenderingPipeline | undefined;
		try {
			occlusion = new SSAO2RenderingPipeline("ford-ao", scene, 0.5, [camera]);
		} catch (error) {
			// Ambient occlusion is a finish, not a requirement.
			console.warn("Ambient occlusion unavailable", error);
		}
		if (occlusion) {
			occlusion.radius = 1.4;
			occlusion.totalStrength = 1.1;
			occlusion.samples = 16;
			occlusion.maxZ = 160;
		}
		// Depth of field keeps what the camera looks at sharp and blurs the background. Babylon measures
		// focus in millimetres; a focal length proportional to the focus distance gives the same blur at
		// every zoom: a soft blur that grows with distance, half of its full strength far behind.
		pipeline.depthOfFieldBlurLevel = DepthOfFieldEffectBlurLevel.Medium;
		pipeline.depthOfField.fStop = 1.4;
		scene.onBeforeRenderObservable.add(() => {
			if (!pipeline.depthOfFieldEnabled || !(camera instanceof TargetCamera))
				return;
			const focus =
				Vector3.Distance(camera.position, camera.getTarget()) * 1000;
			pipeline.depthOfField.focusDistance = focus;
			pipeline.depthOfField.focalLength = focus * 0.015 * finishScale("blur");
		});
		// The player's settings, now and whenever they change in game.
		const manager = scene.postProcessRenderPipelineManager;
		let occluding = Boolean(occlusion);
		watchFinishes(() => {
			sun.shadowEnabled = !benchOff("shadows");
			pipeline.depthOfFieldEnabled = !benchOff("dof");
			pipeline.bloomEnabled = !benchOff("bloom");
			const wanted = Boolean(occlusion) && !benchOff("ssao");
			if (occlusion && wanted !== occluding) {
				if (wanted)
					manager.attachCamerasToRenderPipeline(occlusion.name, camera);
				else manager.detachCamerasFromRenderPipeline(occlusion.name, camera);
				occluding = wanted;
			}
		});
	}

	return (hour: number) => {
		const light = daylightAt(hour);
		sun.direction.copyFrom(light.direction);
		sun.intensity = light.sun;
		sun.diffuse = light.sunColour;
		ambient.intensity = light.ambient;
		ambient.diffuse = light.ambientColour;
		scene.environmentIntensity = light.environment;
		backdrop.level = light.sky;
		scene.fogColor = light.fog;
	};
}

const day = {
	sunHigh: Color3.FromHexString("#ffe2b0"),
	sunLow: Color3.FromHexString("#ffa860"),
	moon: Color3.FromHexString("#a9bcf0"),
	skyDay: Color3.FromHexString("#b9cbe6"),
	skyNight: Color3.FromHexString("#7f95c8"),
	fogDay: Color3.FromHexString("#cfdbe6"),
	fogDusk: Color3.FromHexString("#d6a982"),
	fogNight: Color3.FromHexString("#3a4660"),
};
const smooth = (from: number, to: number, x: number) => {
	const t = Math.max(0, Math.min(1, (x - from) / (to - from)));
	return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const handOver = -Math.sin((15 * Math.PI) / 180);
// The body climbs from 8 degrees at sunrise and sunset to 62 degrees at its peak: low enough for long
// morning and evening shadows, never vertical, since a vertical light makes the cascade matrices degenerate.
const lowestElevation = (8 * Math.PI) / 180;
const highestElevation = (62 * Math.PI) / 180;
// Below this elevation the ground, lit almost only by this one light, would darken: the sky fill makes up for it.
const grazing = Math.sin((25 * Math.PI) / 180);
/**
 * From the body towards the ground. `arc` runs 0 to pi across the sky: the body rises in the east (+x),
 * crosses the south (-z) and sets in the west (-x), so its bearing sweeps 180 degrees.
 */
const lightDirection = (arc: number) => {
	const elevation =
		lowestElevation +
		(highestElevation - lowestElevation) * Math.max(0, Math.sin(arc));
	return new Vector3(
		-Math.cos(arc) * Math.cos(elevation),
		-Math.sin(elevation),
		Math.sin(arc) * Math.cos(elevation),
	);
};

/**
 * Continuous day: the sun rises in the east at 06:00, crosses the southern sky and sets at
 * 18:00; the moon takes the opposite arc. The one shadow-casting light follows whichever is up,
 * fading to nothing at the horizon so the hand-over never jumps. `hour` may be fractional.
 */
export function daylightAt(hour: number) {
	const angle = ((hour - 6) / 12) * Math.PI;
	const sunUp = Math.sin(angle);
	// The sun keeps the light until 15 degrees below the horizon, held low and warm, so dawn and dusk
	// stay sunlit; the moon takes over deep in the twilight, where a dim hand-over goes unnoticed.
	const sunIsUp = sunUp > handOver;
	const arc = sunIsUp ? angle : angle + Math.PI;
	const up = Math.sin(arc);
	const rise = sunIsUp
		? smooth(handOver, 0.05, up)
		: smooth(-handOver, 0.6, up);
	// Night stays readable: the sky dims to moonlight, never to black.
	const daylight = smooth(-0.2, 0.25, sunUp);
	const dusk = smooth(0.35, 0, Math.abs(sunUp)) * smooth(-0.3, 0, sunUp);
	const direction = lightDirection(arc);
	const sun = sunIsUp ? 2.4 * rise : 1.1 * rise;
	// What the ground loses when the body is low, given back as sky fill so dawn and dusk never go black.
	const fill = sun * Math.max(0, grazing + direction.y);
	return {
		direction,
		sun,
		sunColour: sunIsUp
			? Color3.Lerp(day.sunLow, day.sunHigh, smooth(0, 0.5, up))
			: day.moon.clone(),
		// Around the hand-over the light is dim: the sky's glow makes up for it.
		ambient: lerp(0.42, 0.55, daylight) + 0.3 * (1 - rise) + fill,
		ambientColour: Color3.Lerp(day.skyNight, day.skyDay, daylight),
		// The photographed sky lights models (PBR) but not the ground: kept high, it lit the figures evenly from
		// every side, day and night, so they looked flat while the ground followed the sun. It now stays a
		// small fill that dims with the day, and the sun and the sky light shape the figures as they do the ground.
		environment: lerp(0.06, 0.3, daylight),
		sky: lerp(0.35, 1, daylight),
		fog: Color3.Lerp(
			Color3.Lerp(day.fogNight, day.fogDay, daylight),
			day.fogDusk,
			dusk * 0.6,
		),
	};
}
