import { benchOff, watchFinishes } from "./bench-off";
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
export function fordLight(
	scene: Scene,
	{ deferSky = false, preview = false } = {},
) {
	scene.environmentIntensity = 0.75;
	let backdrop: HDRCubeTexture | undefined;
	let skyLevel = 1;

	function loadSky() {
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
		const box = CreateBox(resources.sky, { size: 1_400 }, scene);
		const boxMaterial = new StandardMaterial(resources.sky, scene);
		boxMaterial.backFaceCulling = false;
		boxMaterial.disableLighting = true;
		boxMaterial.disableDepthWrite = true;
		backdrop = sky.clone();
		backdrop.coordinatesMode = Texture.SKYBOX_MODE;
		backdrop.level = skyLevel;
		boxMaterial.reflectionTexture = backdrop;
		boxMaterial.diffuseColor.set(0, 0, 0);
		boxMaterial.specularColor.set(0, 0, 0);
		boxMaterial.fogEnabled = false;
		box.material = boxMaterial;
		box.infiniteDistance = true;
		box.isPickable = false;
		box.renderingGroupId = 0;
		return sky;
	}

	if (!deferSky) loadSky();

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

	// The orbit preview lights a single model at close range. It only needs one shadow map.
	const shadows =
		!preview && CascadedShadowGenerator.IsSupported
			? new CascadedShadowGenerator(2048, sun)
			: new ShadowGenerator(2048, sun);
	if (shadows instanceof CascadedShadowGenerator) {
		shadows.numCascades = benchOff("cascade2") ? 2 : 3;
		shadows.shadowMaxZ = benchOff("cascade2") ? 100 : 180;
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
		!mesh.name.startsWith("river") &&
		!mesh.name.startsWith("ford-water") &&
		!mesh.name.startsWith("ground-cover");
	const register = (mesh: AbstractMesh) => {
		mesh.receiveShadows = true;
		// Loaders rename a mesh right after adding it: decide once the name is final. A hidden instance source
		// left in the list would cast the shadow of every one of its instances.
		queueMicrotask(() => {
			if (casts(mesh)) shadows.addShadowCaster(mesh, false);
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
		if (!preview) {
			try {
				occlusion = new SSAO2RenderingPipeline("ford-ao", scene, 0.5, [camera]);
			} catch (error) {
				// Ambient occlusion is a finish, not a requirement.
				console.warn("Ambient occlusion unavailable", error);
			}
		}
		if (occlusion) {
			occlusion.radius = 1.4;
			occlusion.totalStrength = 1.1;
			occlusion.samples = 16;
			occlusion.maxZ = 160;
		}
		// The player's settings, now and whenever they change in game.
		const manager = scene.postProcessRenderPipelineManager;
		let occluding = Boolean(occlusion);
		watchFinishes(() => {
			sun.shadowEnabled = !benchOff("shadows");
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

	function hour(hour: number) {
		const daylight = hour >= 6 && hour < 18;
		const twilight = hour === 0 || hour === 5 || hour === 18;
		// Night is moonlit, not black: the player must still read the ground and the people.
		sun.intensity = daylight ? 2.4 : twilight ? 1.9 : 1.1;
		ambient.intensity = daylight ? 0.55 : twilight ? 0.5 : 0.42;
		ambient.diffuse = Color3.FromHexString(
			daylight || twilight ? "#b9cbe6" : "#7f95c8",
		);
		scene.environmentIntensity = daylight ? 0.75 : twilight ? 0.65 : 0.4;
		skyLevel = daylight ? 1 : twilight ? 0.75 : 0.35;
		if (backdrop) backdrop.level = skyLevel;
		scene.fogColor = Color3.FromHexString(
			daylight ? "#cfdbe6" : twilight ? "#c9b8a8" : "#3a4660",
		);
		sun.diffuse = Color3.FromHexString(
			daylight ? "#ffe2b0" : twilight ? "#ffe0b0" : "#a9bcf0",
		);
		sun.direction.set(
			hour === 18 ? 0.6 : -0.5,
			daylight ? -1.1 : twilight ? -0.95 : -0.9,
			0.6,
		);
	}

	return { hour, loadSky };
}
