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
	mix: GroundMix | Texture,
	tile?: {
		x: number;
		z: number;
		segments: number;
		edgeHeight?: (x: number, z: number) => number;
		horizon?: { repeatEvery: number; height: (x: number, z: number) => number };
	},
) {
	// A region tile sits at its own origin, samples heights in world space across its borders for
	// seamless normals, and repeats the ground photographs a whole number of times.
	const segments = tile?.segments ?? 400;
	const origin = { x: tile?.x ?? 0, z: tile?.z ?? 0 };
	const step = side / segments;
	const positions: number[] = [];
	const uvs: number[] = [];
	const colors: number[] = [];
	const indices: number[] = [];
	const warm = Color3.FromHexString("#e2e8cc");
	const cool = Color3.FromHexString("#c2d1a6");
	for (let row = 0; row <= segments; row++) {
		for (let col = 0; col <= segments; col++) {
			const x = origin.x + col * step;
			const z = origin.z + row * step;
			positions.push(x, height(x, z), z);
			// Texture coordinates stay local to the ground, so each tile reads its own mix map whole.
			uvs.push((x - origin.x) / side, (z - origin.z) / side);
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
	if (tile) {
		// Normals from the height field itself, which reaches past the tile, so edges match the neighbour.
		for (let i = 0; i < positions.length; i += 3) {
			const x = positions[i] ?? 0;
			const z = positions[i + 2] ?? 0;
			const border =
				x === origin.x ||
				x === origin.x + side ||
				z === origin.z ||
				z === origin.z + side;
			const sample =
				tile.horizon?.height ?? ((border && tile.edgeHeight) || height);
			const dx = sample(x + step, z) - sample(x - step, z);
			const dz = sample(x, z + step) - sample(x, z - step);
			const length = Math.hypot(dx, 2 * step, dz);
			data.normals.push(-dx / length, (2 * step) / length, -dz / length);
		}
	} else VertexData.ComputeNormals(positions, indices, data.normals);
	const ground = new Mesh(
		tile?.horizon ? "region-horizon" : resources.ground,
		scene,
	);
	data.applyToMesh(ground);

	const mixMap = mix instanceof Texture ? mix : paintMix(scene, side, mix);
	const material = new TerrainMaterial("ford-ground", scene);
	material.mixTexture = mixMap;
	// Each texture covers about 3.5 m of ground, a whole number of times per ground so tiles meet.
	const repeatEvery = tile?.horizon?.repeatEvery ?? side;
	const repeats = side / repeatEvery;
	const tiles = Math.round(repeatEvery / 3.5);
	const rocks = Math.round(tiles * 1.4) * repeats;
	material.diffuseTexture1 = texture("meadow-diff", scene, tiles * repeats);
	material.diffuseTexture2 = texture("path-diff", scene, tiles * repeats);
	material.diffuseTexture3 = texture("bed-diff", scene, rocks);
	material.bumpTexture1 = texture("meadow-nor", scene, tiles * repeats);
	material.bumpTexture2 = texture("path-nor", scene, tiles * repeats);
	material.bumpTexture3 = texture("bed-nor", scene, rocks);
	// Coplanar at the playable perimeter: keep the detail samples in front.
	if (tile?.horizon) material.zOffset = 2;
	material.specularColor = new Color3(0.04, 0.04, 0.035);
	material.specularPower = 24;
	material.maxSimultaneousLights = 4;
	ground.material = material;
	const layers = material
		.getActiveTextures()
		.filter((layer) => layer !== mixMap);
	ground.onDisposeObservable.addOnce(() => {
		for (const layer of layers) layer.dispose();
	});
	ground.receiveShadows = !tile?.horizon;
	return ground;
}

function paintMix(scene: Scene, side: number, mix: GroundMix) {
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
	return mixMap;
}
