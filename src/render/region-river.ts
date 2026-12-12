import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture.js";
import { Texture } from "@babylonjs/core/Materials/Textures/texture.js";
import type { Scene } from "@babylonjs/core/scene.js";
import type { Region } from "./region-terrain";

/** One current texture per scene: the rivers' sheets share it and its flow. */
const currents = new WeakMap<Scene, Texture>();

function currentTexture(scene: Scene) {
	const known = currents.get(scene);
	if (known) return known;
	const width = 64;
	const length = 128;
	const texels = new Uint8Array(width * length * 4);
	for (let row = 0; row < length; row++) {
		const v = (2 * Math.PI * row) / length;
		for (let col = 0; col < width; col++) {
			const u = (col / (width - 1)) * 2 - 1;
			const ripple =
				Math.sin(v * 7 + 4 * u + Math.sin(v * 2 + u * 13)) *
				Math.sin(v * 3 - u * 23);
			const foam = Math.max(0, ripple - 0.6) * 22;
			const shallow = Math.abs(u) ** 2 * 24;
			texels.set(
				[39 + shallow + foam, 99 + shallow + foam, 116 + foam, 255],
				(row * width + col) * 4,
			);
		}
	}
	const texture = RawTexture.CreateRGBATexture(
		texels,
		width,
		length,
		scene,
		true,
		false,
		Texture.TRILINEAR_SAMPLINGMODE,
	);
	texture.wrapU = Texture.CLAMP_ADDRESSMODE;
	texture.wrapV = Texture.WRAP_ADDRESSMODE;
	currents.set(scene, texture);
	return texture;
}

/**
 * The rivers' water (region-water.ts draws their sheets): its current read across the channel (u, 0.5 on
 * the line, 1 at the edge) and along it.
 */
export function riverMaterial(scene: Scene) {
	const material = new StandardMaterial("river", scene);
	material.diffuseTexture = currentTexture(scene);
	material.emissiveColor.set(0.025, 0.085, 0.11);
	material.specularColor.set(0.1, 0.14, 0.16);
	material.specularPower = 64;
	material.alpha = 0.8;
	material.backFaceCulling = false;
	return material;
}

/** Moves the current of every river of the scene downstream: the per-frame update. */
export function riverFlow(scene: Scene) {
	const current = currentTexture(scene);
	let flow = 0;
	return (elapsed: number, reducedMotion: boolean) => {
		if (reducedMotion) return;
		// Subtract distance in the texture lookup to carry ripples towards lower elevations (+Z).
		flow = (flow + elapsed * 0.00015) % 1;
		current.vOffset = -flow;
	};
}

/** The terrain in metres from where a new game's company arrives: what its wild loot is laid on. */
export function startGround(
	region: Region,
	height: (x: number, z: number) => number,
	river: (x: number, z: number) => number,
	origin = region.start,
) {
	const { x: startX, y: startZ } = origin;
	const { regionMin, regionMax } = region;
	return {
		height: (x: number, y: number) => height(startX + x, startZ + y),
		/** Metres to the river's edge. */
		river: (x: number, y: number) => river(startX + x, startZ + y),
		/** At least 20 m inside the region's edge. */
		inside: (x: number, y: number) =>
			Math.min(
				startX + x - regionMin,
				startZ + y - regionMin,
				regionMax - startX - x,
				regionMax - startZ - y,
			) > 20,
	};
}
