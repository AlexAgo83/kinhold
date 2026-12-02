import { Constants } from "@babylonjs/core/Engines/constants.js";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight.js";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight.js";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial.js";
import { RawTexture3D } from "@babylonjs/core/Materials/Textures/rawTexture3D.js";
import { Texture } from "@babylonjs/core/Materials/Textures/texture.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder.js";
import { Scene } from "@babylonjs/core/scene.js";
import {
	resources,
	skyAttributes,
	skyShader,
	skyUniforms,
} from "./bench-resources";

export function lightScene(scene: Scene, fogEnd: number) {
	const sky = CreateSphere(
		resources.sky,
		{ diameter: 2_500, segments: 16 },
		scene,
	);
	const skyMaterial = new ShaderMaterial(resources.sky, scene, skyShader, {
		attributes: skyAttributes,
		uniforms: skyUniforms,
	});
	skyMaterial.backFaceCulling = false;
	skyMaterial.disableDepthWrite = true;
	sky.renderingGroupId = 0;
	sky.infiniteDistance = true;
	sky.alwaysSelectAsActiveMesh = true;
	sky.material = skyMaterial;

	const sun = new DirectionalLight(
		resources.sun,
		new Vector3(-0.55, -0.8, 0.28),
		scene,
	);
	sun.diffuse = new Color3(1, 0.87, 0.67);
	sun.intensity = 1.5;
	const ambient = new HemisphericLight(resources.ambient, Vector3.Up(), scene);
	ambient.diffuse = new Color3(0.58, 0.72, 0.96);
	ambient.groundColor = new Color3(0.33, 0.43, 0.59);
	ambient.intensity = 0.85;
	scene.fogColor = Color3.FromHexString(resources.skyTint);
	scene.fogMode = Scene.FOGMODE_LINEAR;
	scene.fogStart = 65;
	scene.fogEnd = fogEnd;

	// One procedural noon grade for the meadow biome.
	const size = 16;
	const graded = new Uint8Array(size ** 3 * 4);
	for (let b = 0; b < size; b++) {
		for (let g = 0; g < size; g++) {
			for (let r = 0; r < size; r++) {
				const i = (r + g * size + b * size * size) * 4;
				graded.set(
					[
						Math.round(4 + (248 * r) / (size - 1)),
						Math.round(5 + (246 * g) / (size - 1)),
						Math.round(10 + (234 * b) / (size - 1)),
						255,
					],
					i,
				);
			}
		}
	}
	const lut = new RawTexture3D(
		graded,
		size,
		size,
		size,
		Constants.TEXTUREFORMAT_RGBA,
		scene,
		false,
		false,
		Texture.BILINEAR_SAMPLINGMODE,
	);
	lut.wrapU = Texture.CLAMP_ADDRESSMODE;
	lut.wrapV = Texture.CLAMP_ADDRESSMODE;
	lut.wrapR = Texture.CLAMP_ADDRESSMODE;
	scene.imageProcessingConfiguration.colorGradingTexture = lut;
	scene.imageProcessingConfiguration.colorGradingEnabled = true;
	return { sun, ambient };
}
