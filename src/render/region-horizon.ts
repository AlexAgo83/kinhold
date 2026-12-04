import { Texture } from "@babylonjs/core/Materials/Textures/texture.js";
import type { Scene } from "@babylonjs/core/scene.js";
import { buildFordGround } from "./ford-ground";
import {
	clamp,
	fetchRegionAsset,
	type Region,
	regionAsset,
	sampleSurface,
} from "./region-terrain";

export async function buildRegionHorizon(scene: Scene, region: Region) {
	const { world, regionMin, regionMax, decodeHeight } = region;
	const heights = new Uint16Array(
		await (await fetchRegionAsset(world.height)).arrayBuffer(),
	);
	const segments = world.cells / world.stride;
	const step = world.cell * world.stride;
	const sample = (x: number, z: number) => {
		const i = (z * (world.cells + 1) + x) * world.stride;
		return decodeHeight(heights[i] ?? 0);
	};
	const underlay = (col: number, row: number) => {
		const x = world.origin + col * step;
		const z = world.origin + row * step;
		const edge = Math.min(
			x - regionMin,
			z - regionMin,
			regionMax - x,
			regionMax - z,
		);
		return sample(col, row) - world.inset * clamp(edge / step, 0, 1);
	};

	const at = (field: typeof sample) => (x: number, z: number) =>
		sampleSurface(
			(x - world.origin) / step,
			(z - world.origin) / step,
			segments,
			field,
		);
	const height = at(underlay);
	const edgeHeight = at(sample);
	const mix = new Texture(regionAsset(world.colour), scene, true, false);
	mix.wrapU = Texture.CLAMP_ADDRESSMODE;
	mix.wrapV = Texture.CLAMP_ADDRESSMODE;
	const mesh = buildFordGround(scene, world.cells * world.cell, height, mix, {
		x: world.origin,
		z: world.origin,
		segments,
		horizon: { repeatEvery: region.tileSize, height: edgeHeight },
	});
	mesh.isPickable = false;
	mesh.freezeWorldMatrix();
	return { mesh, height, edgeHeight };
}
