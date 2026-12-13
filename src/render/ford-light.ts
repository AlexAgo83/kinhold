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
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture.js";
import { GeometryBufferRenderer } from "@babylonjs/core/Rendering/geometryBufferRenderer.js";
import { HDRCubeTexture } from "@babylonjs/core/Materials/Textures/hdrCubeTexture.js";
import { RenderTargetTexture } from "@babylonjs/core/Materials/Textures/renderTargetTexture.js";
import { Texture } from "@babylonjs/core/Materials/Textures/texture.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh.js";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder.js";
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { DefaultRenderingPipeline } from "@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline.js";
import { SSAO2RenderingPipeline } from "@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/ssao2RenderingPipeline.js";
import { Scene } from "@babylonjs/core/scene.js";
import type { BiomeLook } from "../sim/world/biome-look";
import { resources } from "./bench-resources";
import { biomeLight, gradeCurves } from "./biome-light";
import { rainLook } from "./region-rain";
import { skyDome } from "./sky-dome";

/** Flora too small to show a shadow beyond the nearest cascade. */
const smallFlora = /^region-flora-(shrub|stone|rock)/;

/**
 * A render list that leaves out the meshes whose names match `out`, from layer (cascade) `from` on; the default
 * list below it. One array is kept and refilled, so no list is allocated a frame.
 */
export function leaving(
	out: RegExp,
	from = 0,
): NonNullable<RenderTargetTexture["getCustomRenderList"]> {
	const kept: AbstractMesh[] = [];
	return (layer, list, length) => {
		if (layer < from || !list) return null;
		kept.length = 0;
		for (let index = 0; index < length; index++) {
			const mesh = list[index] as AbstractMesh;
			if (!out.test(mesh.name)) kept.push(mesh);
		}
		return kept;
	};
}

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

	const bodies = {
		sun: skyBody(scene, "sky-sun", 170, [
			[0, "rgba(255,248,226,1)"],
			[0.16, "rgba(255,244,214,1)"],
			[0.2, "rgba(255,214,150,0.55)"],
			[1, "rgba(255,190,120,0)"],
		]),
		moon: skyBody(scene, "sky-moon", 90, [
			[0, "rgba(236,240,255,1)"],
			[0.3, "rgba(226,232,252,1)"],
			[0.36, "rgba(170,188,240,0.4)"],
			[1, "rgba(150,170,230,0)"],
		]),
	};

	const clouds = skyDome(scene);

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
	// Shrubs, stones and rocks cast only in the nearest cascade: farther out their shadows are a few pixels, and
	// casting them there cost 75 draws a frame (docs/design/performance.md).
	const map =
		shadows instanceof CascadedShadowGenerator && shadows.getShadowMap();
	if (map) map.getCustomRenderList = leaving(smallFlora, 1);
	// Ground cover stays out of the depth pass (depth of field, the hover outline): grass lies on the ground and
	// shares its depth to a few centimetres, and drawing it there cost 66 draws a frame. The pass is made by
	// whichever needs it first, so it is caught when it appears.
	const shallow = leaving(/^ground-cover/);
	scene.onBeforeRenderObservable.add(() => {
		for (const depth of Object.values(scene._depthRenderer ?? {})) {
			const depthMap = depth.getDepthMap();
			if (depthMap.getCustomRenderList !== shallow)
				depthMap.getCustomRenderList = shallow;
		}
	});
	const casts = (mesh: AbstractMesh) =>
		mesh.name !== resources.ground &&
		!mesh.name.startsWith("sky") &&
		mesh.name !== "region-horizon" &&
		!mesh.name.startsWith("river") &&
		!mesh.name.startsWith("ford-water") &&
		!mesh.name.startsWith("ground-cover") &&
		(!regionViewDistance || (mesh.isVisible && mesh.name !== "tree-impostor"));
	const register = (mesh: AbstractMesh) => {
		// The sky sits outside every shadow cascade: sampling one there gave NaN and a black sky.
		mesh.receiveShadows =
			!mesh.name.startsWith("sky") && mesh.name !== "region-horizon";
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
	// The colour grading the biome look moves, once the post-process pipeline exists.
	let grading: Parameters<typeof gradeCurves>[0] | undefined;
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
		grading = grade;
		grade.toneMappingEnabled = true;
		grade.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
		grade.exposure = 1.05;
		grade.contrast = 1.18;
		grade.vignetteEnabled = true;
		grade.vignetteWeight = 1.6;
		grade.vignetteColor.set(0.12, 0.08, 0.04, 0);
		let occlusion: SSAO2RenderingPipeline | undefined;
		try {
			// Half the screen's CSS pixels whatever its density, the depth and normals it reads included: a Retina
			// screen draws the frame at twice the size each way, and the occlusion's own full-size depth pass cost the
			// MacBook about 10 ms a frame (M-2216). The occlusion is blurred, so a dense screen loses nothing it
			// showed; a screen of density 1 keeps the same buffers.
			const density = Math.max(1, globalThis.devicePixelRatio || 1);
			occlusion = new SSAO2RenderingPipeline(
				"ford-ao",
				scene,
				0.5 / density,
				[camera],
				density > 1 ? new GeometryBufferRenderer(scene, 0.5 / density) : false,
			);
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
			// The cheaper level: one hard-edged map refreshed every other frame, a shorter reach and a lighter tone.
			const lite = benchOff("shadowsLite");
			shadows.usePercentageCloserFiltering = !lite;
			shadows.filteringQuality = lite
				? ShadowGenerator.QUALITY_LOW
				: ShadowGenerator.QUALITY_MEDIUM;
			shadows.darkness = lite ? 0.7 : 0.58;
			const map = shadows.getShadowMap();
			if (map)
				map.refreshRate = lite
					? RenderTargetTexture.REFRESHRATE_RENDER_ONEVERYTWOFRAMES
					: RenderTargetTexture.REFRESHRATE_RENDER_ONEVERYFRAME;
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

	let discKey = "";
	return (hour: number, rain = 0, look?: BiomeLook) => {
		const light = daylightAt(hour);
		const wet = rainLook(rain);
		const biome = biomeLight(look, light.dusk);
		sun.direction.copyFrom(light.direction);
		sun.intensity = light.sun * wet.light;
		sun.diffuse = light.sunColour.multiply(biome.sun);
		ambient.intensity = light.ambient * (1 - 0.5 * (1 - wet.light));
		ambient.diffuse = light.ambientColour.multiply(biome.ambient);
		if (grading) gradeCurves(grading, biome.grade);
		// The sun's disc takes the colour of its light and the biome's sun, repainted when it moves visibly.
		const disc = light.sunColour.multiply(biome.sun);
		const top = Math.max(disc.r, disc.g, disc.b, 1e-6);
		disc.scaleInPlace(1 / top);
		const key = [disc.r, disc.g, disc.b].map((v) => Math.round(v * 40)).join();
		if (key !== discKey) {
			discKey = key;
			bodies.sun.paint(disc);
		}
		// By day the fog takes the biome's colour; the night keeps the engine's own.
		const fog = Color3.Lerp(
			light.fog,
			biome.fog,
			biome.fogShare * light.daylight,
		);
		scene.environmentIntensity = light.environment;
		backdrop.level = light.sky * wet.sky;
		// Rain pulls the fog to a flat grey as dark as the hour's own.
		const grey = (fog.r + fog.g + fog.b) / 3;
		scene.fogColor = Color3.Lerp(fog, rainGrey.set(grey, grey, grey), wet.grey);
		const sky = skyBodies(hour);
		// The discs hang just inside the far plane: any ground or horizon drawn in front of them hides them.
		const far = (scene.activeCamera?.maxZ ?? skyDistance / 0.97) * 0.97;
		clouds.update(far, fog);
		for (const [name, body] of Object.entries(bodies) as [
			"sun" | "moon",
			typeof bodies.sun,
		][]) {
			const { toward, shown } = sky[name];
			body.position.copyFrom(toward.scale(far));
			// The sun swells a little and takes the evening's colour as it sets.
			const swell = name === "sun" ? 1 + 0.5 * light.dusk : 1;
			body.scaling.setAll((far / skyDistance) * swell);
			// Cloud cover dims a disc that passes behind it.
			body.visibility = shown * (1 - clouds.coverToward(toward));
			body.setEnabled(body.visibility > 0.01);
		}
	};
}

/** Scratch for the fog colour rain pulls toward. */
const rainGrey = new Color3();

/** The distance the discs' sizes are given for; they are scaled to hang just inside the far plane. */
const skyDistance = 600;

/** A glowing disc that stays at a fixed bearing in the sky and always faces the camera. */
function skyBody(
	scene: Scene,
	name: string,
	size: number,
	stops: readonly (readonly [number, string])[],
) {
	const texture = new DynamicTexture(name, 128, scene, true);
	const context = texture.getContext();
	texture.hasAlpha = true;
	// Paints the disc, its colours multiplied by a tint (white keeps them).
	const paint = (tint: Color3) => {
		const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64);
		for (const [at, colour] of stops) {
			const [r = 0, g = 0, b = 0, a = 1] = (colour.match(/[\d.]+/g) ?? []).map(
				Number,
			);
			gradient.addColorStop(
				at,
				`rgba(${Math.round(r * tint.r)},${Math.round(g * tint.g)},${Math.round(b * tint.b)},${a})`,
			);
		}
		context.clearRect(0, 0, 128, 128);
		context.fillStyle = gradient;
		context.fillRect(0, 0, 128, 128);
		texture.update();
	};
	paint(Color3.White());
	const plane = CreatePlane(name, { size }, scene);
	const material = new StandardMaterial(name, scene);
	material.emissiveTexture = texture;
	material.opacityTexture = texture;
	material.disableLighting = true;
	material.backFaceCulling = false;
	material.fogEnabled = false;
	material.disableDepthWrite = true;
	plane.material = material;
	plane.billboardMode = Mesh.BILLBOARDMODE_ALL;
	plane.infiniteDistance = true;
	plane.isPickable = false;
	// Drawn before the cloud layer, so the clouds pass over it.
	plane.alphaIndex = 0;
	return Object.assign(plane, { paint });
}

const day = {
	sunHigh: Color3.FromHexString("#ffe2b0"),
	sunLow: Color3.FromHexString("#ffa860"),
	moon: Color3.FromHexString("#a9bcf0"),
	skyDay: Color3.FromHexString("#b9cbe6"),
	skyNight: Color3.FromHexString("#7f95c8"),
	skyDusk: Color3.FromHexString("#e6b48c"),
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
 * Where the sun and the moon hang in the sky at an hour: a unit vector from the viewer towards each, and
 * how visible it is (fading out as it sinks to the horizon). They follow the arcs of the light, but keep
 * going below the horizon instead of holding low.
 */
export function skyBodies(hour: number) {
	const angle = ((hour - 6) / 12) * Math.PI;
	const place = (arc: number) => {
		const level = Math.sin(arc);
		const elevation =
			level >= 0
				? lowestElevation + (highestElevation - lowestElevation) * level
				: lowestElevation + highestElevation * level;
		const toward = new Vector3(
			Math.cos(arc) * Math.cos(elevation),
			Math.sin(elevation),
			-Math.sin(arc) * Math.cos(elevation),
		);
		return { toward, shown: smooth(-0.04, 0.12, Math.sin(elevation)) };
	};
	return { sun: place(angle), moon: place(angle + Math.PI) };
}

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
	// The evening starts warming from 16 h (the sun 30 degrees up) and peaks as the sun meets the horizon.
	const dusk = smooth(0.55, 0, Math.abs(sunUp)) * smooth(-0.3, 0, sunUp);
	// Around sunset the ground would lose most of its light in under an hour: the glowing sky lifts it,
	// most just after sunset, and gives it back to the night values once the sun is 27 degrees down (20 h).
	const twilight = smooth(-0.45, -0.2, sunUp) * smooth(0.2, -0.05, sunUp);
	const direction = lightDirection(arc);
	const sun = sunIsUp ? 2.4 * rise : 1.1 * rise;
	// What the ground loses when the body is low, given back as sky fill so dawn and dusk never go black.
	const fill = sun * Math.max(0, grazing + direction.y);
	return {
		direction,
		sun,
		sunColour: sunIsUp
			? Color3.Lerp(day.sunLow, day.sunHigh, smooth(0.15, 0.85, up))
			: day.moon.clone(),
		// Around the hand-over the light is dim: the sky's glow makes up for it.
		ambient:
			lerp(0.42, 0.55, daylight) + 0.3 * (1 - rise) + fill + 0.45 * twilight,
		// The evening sky glows warm: its fill turns gold with the dusk instead of staying blue.
		ambientColour: Color3.Lerp(
			Color3.Lerp(day.skyNight, day.skyDay, daylight),
			day.skyDusk,
			0.7 * dusk,
		),
		// The photographed sky lights models (PBR) but not the ground: kept high, it lit the figures evenly from
		// every side, day and night, so they looked flat while the ground followed the sun. It now stays a
		// small fill that dims with the day, and the sun and the sky light shape the figures as they do the ground.
		environment: lerp(0.06, 0.3, daylight),
		sky: lerp(0.35, 1, daylight),
		daylight,
		dusk,
		fog: Color3.Lerp(
			Color3.Lerp(day.fogNight, day.fogDay, daylight),
			day.fogDusk,
			dusk * 0.6,
		),
	};
}

/**
 * How much cooler (bluer) the light that falls on the ground is at an hour than at noon: the red and the blue of the
 * sun and the sky fill together, blue over red, as a ratio of the same ratio at 12 h. 1 at noon, above 1 at night.
 */
export function groundCooling(hour: number) {
	const blueOverRed = (at: number) => {
		const light = daylightAt(at);
		const red =
			light.sunColour.r * light.sun + light.ambientColour.r * light.ambient;
		const blue =
			light.sunColour.b * light.sun + light.ambientColour.b * light.ambient;
		return blue / red;
	};
	return blueOverRed(hour) / blueOverRed(12);
}
