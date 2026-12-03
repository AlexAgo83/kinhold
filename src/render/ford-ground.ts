import { Constants } from "@babylonjs/core/Engines/constants.js";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture.js";
import { Texture } from "@babylonjs/core/Materials/Textures/texture.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData.js";
import type { Scene } from "@babylonjs/core/scene.js";
import { TerrainMaterial } from "@babylonjs/materials/terrain/terrainMaterial.js";
import { resources } from "./bench-resources";
import { seeded } from "./terrain";

/** Weights of the three ground layers: meadow, trodden earth, riverbed pebbles. */
export type GroundMix = (x: number, z: number) => [number, number, number];

const texture = (name: string, scene: Scene, tiles: number) => {
	const url = new URL(`../../assets/ford/ground/${name}.jpg`, import.meta.url);
	const map = new Texture(url.href, scene);
	map.uScale = tiles;
	map.vScale = tiles;
	map.anisotropicFilteringLevel = 8;
	return map;
};

/** Smooth value noise in [0, 1], for macro tint and patches. */
export function groundNoise(x: number, z: number, scale: number, seed: number) {
	const gx = Math.floor(x / scale);
	const gz = Math.floor(z / scale);
	const fx = x / scale - gx;
	const fz = z / scale - gz;
	const sx = fx * fx * (3 - 2 * fx);
	const sz = fz * fz * (3 - 2 * fz);
	const at = (i: number, j: number) => seeded(gx + i, gz + j, seed);
	const top = at(0, 0) + (at(1, 0) - at(0, 0)) * sx;
	const bottom = at(0, 1) + (at(1, 1) - at(0, 1)) * sx;
	return top + (bottom - top) * sz;
}

/** One textured ground for the whole valley: photographic layers blended by a painted mix map. */
export function buildFordGround(
	scene: Scene,
	side: number,
	height: (x: number, z: number) => number,
	mix: GroundMix,
) {
	const segments = 400;
	const step = side / segments;
	const positions: number[] = [];
	const uvs: number[] = [];
	const colors: number[] = [];
	const indices: number[] = [];
	const warm = Color3.FromHexString("#e2e8cc");
	const cool = Color3.FromHexString("#c2d1a6");
	for (let row = 0; row <= segments; row++) {
		for (let col = 0; col <= segments; col++) {
			const x = col * step;
			const z = row * step;
			positions.push(x, height(x, z), z);
			uvs.push(x / side, z / side);
			// Large soft variations keep the tiling from reading as a pattern.
			// Three offset octaves keep the variation soft and free of a visible grid.
			const n =
				0.5 * groundNoise(x + 17.3, z * 0.93 + 41.1, 61, 11) +
				0.3 * groundNoise(z + 5.7, x * 1.07 + 13.9, 23, 12) +
				0.2 * groundNoise(x * 0.97 + 3.1, z + 29.3, 7, 13);
			const tint = Color3.Lerp(cool, warm, n);
			colors.push(tint.r, tint.g, tint.b, 1);
			if (row && col) {
				const i = row * (segments + 1) + col;
				const above = i - segments - 1;
				indices.push(above - 1, above, i - 1, above, i, i - 1);
			}
		}
	}
	const data = new VertexData();
	data.positions = positions;
	data.indices = indices;
	data.uvs = uvs;
	data.colors = colors;
	data.normals = [];
	VertexData.ComputeNormals(positions, indices, data.normals);
	const ground = new Mesh(resources.ground, scene);
	data.applyToMesh(ground);

	const size = 1024;
	const pixels = new Uint8Array(size * size * 4);
	for (let v = 0; v < size; v++) {
		for (let u = 0; u < size; u++) {
			const [r, g, b] = mix(
				((u + 0.5) / size) * side,
				((v + 0.5) / size) * side,
			);
			const total = r + g + b || 1;
			pixels.set(
				[
					Math.round((255 * r) / total),
					Math.round((255 * g) / total),
					Math.round((255 * b) / total),
					255,
				],
				// Texture rows run opposite to the ground's v coordinate.
				((size - 1 - v) * size + u) * 4,
			);
		}
	}
	const mixMap = RawTexture.CreateRGBATexture(
		pixels,
		size,
		size,
		scene,
		true,
		false,
		Texture.TRILINEAR_SAMPLINGMODE,
		Constants.TEXTURETYPE_UNSIGNED_BYTE,
	);
	mixMap.wrapU = Texture.CLAMP_ADDRESSMODE;
	mixMap.wrapV = Texture.CLAMP_ADDRESSMODE;

	const material = new TerrainMaterial("ford-ground", scene);
	material.mixTexture = mixMap;
	// Each texture covers about 3.5 m of ground.
	const tiles = side / 3.5;
	material.diffuseTexture1 = texture("meadow-diff", scene, tiles);
	material.diffuseTexture2 = texture("path-diff", scene, tiles);
	material.diffuseTexture3 = texture("bed-diff", scene, tiles * 1.4);
	material.bumpTexture1 = texture("meadow-nor", scene, tiles);
	material.bumpTexture2 = texture("path-nor", scene, tiles);
	material.bumpTexture3 = texture("bed-nor", scene, tiles * 1.4);
	material.specularColor = new Color3(0.04, 0.04, 0.035);
	material.specularPower = 24;
	material.maxSimultaneousLights = 4;
	ground.material = material;
	ground.receiveShadows = true;
	return ground;
}
