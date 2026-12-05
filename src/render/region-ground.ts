import type { Texture } from "@babylonjs/core/Materials/Textures/texture.js";
import type { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import type { Scene } from "@babylonjs/core/scene.js";
import type { CombatPoint } from "../sim/combat-types";
import {
	buildFordGround,
	disposeFordGroundMaterial,
	fordGroundMaterial,
} from "./ford-ground";
import { clamp, detailedStride, type Region } from "./region-terrain";

export function patchDistance(
	point: CombatPoint,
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
	camera: CombatPoint,
	river: (x: number, z: number) => number,
) {
	const { tileSize, cells } = region;
	const across = 4;
	const size = tileSize / across;
	const segments = cells / detailedStride / across;
	const nearMaterial = fordGroundMaterial(scene, mix, tileSize, true);
	const farMaterial = fordGroundMaterial(scene, mix.clone(), tileSize, false);
	const patches: {
		mesh: Mesh;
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
			patch: {
				u: (x - tileX) / tileSize,
				v: (z - tileZ) / tileSize,
				scale: 1 / across,
				edgeSteps: stride,
				tileSize,
			},
		});
		mesh.freezeWorldMatrix();
		return mesh;
	};
	for (let row = 0; row < across; row++) {
		for (let col = 0; col < across; col++) {
			const x = tileX + col * size;
			const z = tileZ + row * size;
			const gap = patchDistance(camera, x, z, size);
			const bank = gap < 650 && river(x + size / 2, z + size / 2) < size;
			const detail = gap < 165;
			patches.push({ mesh: build(x, z, detail, bank), x, z, detail, bank });
		}
	}
	return {
		get meshes() {
			return patches.map(({ mesh }) => mesh);
		},
		update(camera: CombatPoint) {
			for (const patch of patches) {
				const gap = patchDistance(camera, patch.x, patch.z, size);
				const detail = gap < (patch.detail ? 195 : 165);
				const bank =
					gap < (patch.bank ? 700 : 650) &&
					river(patch.x + size / 2, patch.z + size / 2) < size;
				if (detail === patch.detail && (detail || bank === patch.bank))
					continue;
				const previous = patch.mesh;
				const mesh = build(patch.x, patch.z, detail, bank);
				previous.dispose();
				Object.assign(patch, { mesh, detail, bank });
			}
		},
		dispose() {
			for (const { mesh } of patches) mesh.dispose();
			disposeFordGroundMaterial(nearMaterial);
			disposeFordGroundMaterial(farMaterial);
		},
	};
}
