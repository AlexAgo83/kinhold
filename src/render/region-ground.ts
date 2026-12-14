import type { Texture } from "@babylonjs/core/Materials/Textures/texture.js";
import type { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import type { Scene } from "@babylonjs/core/scene.js";
import type { MapPoint } from "../sim/point";
import { sampledTint } from "./biome-light";
import {
	buildFordGround,
	disposeFordGroundMaterial,
	fordGroundMaterial,
} from "./ford-ground";
import { addGroundDetails } from "./ground-details";
import { clamp, detailedStride, type Region } from "./region-terrain";

export function patchDistance(
	point: MapPoint,
	x: number,
	z: number,
	size: number,
) {
	return Math.hypot(
		point.x - clamp(point.x, x, x + size),
		point.y - clamp(point.y, z, z + size),
	);
}

export function buildRegionGround(
	scene: Scene,
	region: Region,
	tileX: number,
	tileZ: number,
	height: (x: number, z: number) => number,
	edgeHeight: (x: number, z: number) => number,
	mix: Texture,
	camera: MapPoint,
	river: (x: number, z: number) => number,
	/** The alpha byte of the generated ground blend at a point, where it carries salt. */
	salt?: (x: number, z: number) => number,
	/** The biome's ground colour multiplier at a point (see the simulation's biome look). */
	tint?: (x: number, z: number) => readonly [number, number, number],
	/** Lanternfell's snow at a point, from 0 to 1, on a tile that has some (sub-biome.ts). */
	snow?: (x: number, z: number) => number,
	/** The pebble layer's weight at a point, from 0 to 1. */
	pebble?: (x: number, z: number) => number,
) {
	const { tileSize, cells } = region;
	const across = 4;
	const size = tileSize / across;
	const segments = cells / detailedStride / across;
	const nearMaterial = fordGroundMaterial(scene, mix, tileSize, true);
	const farMaterial = fordGroundMaterial(scene, mix, tileSize, false);
	const patches: {
		mesh?: Mesh;
		x: number;
		z: number;
		detail: boolean;
		bank: boolean;
	}[] = [];
	const build = (x: number, z: number, detail: boolean, bank: boolean) => {
		const stride = detail ? 1 : bank ? 2 : 4;
		const mesh = buildFordGround(scene, size, height, mix, {
			x,
			z,
			segments: segments / stride,
			edgeHeight,
			material: detail ? nearMaterial : farMaterial,
			water: river,
			salt,
			snow,
			pebble,
			tint: tint && sampledTint(tint, x, z, size),
			patch: {
				u: (x - tileX) / tileSize,
				v: (z - tileZ) / tileSize,
				scale: 1 / across,
				edgeSteps: stride,
				tileSize,
			},
		});
		mesh.freezeWorldMatrix();
		if (detail) addGroundDetails(mesh, x, z, size, height, river);
		return mesh;
	};
	for (let row = 0; row < across; row++) {
		for (let col = 0; col < across; col++) {
			const x = tileX + col * size;
			const z = tileZ + row * size;
			patches.push({ x, z, detail: false, bank: false });
		}
	}
	let pending: (() => Mesh)[] = [];
	const update = (camera: MapPoint) => {
		pending = patches
			.map((patch) => ({
				patch,
				gap: patchDistance(camera, patch.x, patch.z, size),
			}))
			.sort((a, b) => a.gap - b.gap)
			.flatMap(({ patch, gap }) => {
				const detail = gap < (patch.detail ? 195 : 165);
				const bank =
					gap < (patch.bank ? 700 : 650) &&
					river(patch.x + size / 2, patch.z + size / 2) < size;
				if (
					patch.mesh &&
					detail === patch.detail &&
					(detail || bank === patch.bank)
				)
					return [];
				return [
					() => {
						const mesh = build(patch.x, patch.z, detail, bank);
						patch.mesh?.dispose();
						Object.assign(patch, { mesh, detail, bank });
						return mesh;
					},
				];
			});
	};
	update(camera);
	return {
		update,
		get pending() {
			return pending.length > 0;
		},
		walkable(x: number, z: number) {
			const col = clamp(Math.floor((x - tileX) / size), 0, across - 1);
			const row = clamp(Math.floor((z - tileZ) / size), 0, across - 1);
			return Boolean(patches[row * across + col]?.mesh);
		},
		step: () => pending.shift()?.(),
		dispose() {
			for (const { mesh } of patches) mesh?.dispose();
			disposeFordGroundMaterial(nearMaterial);
			disposeFordGroundMaterial(farMaterial);
			mix.dispose();
		},
	};
}
