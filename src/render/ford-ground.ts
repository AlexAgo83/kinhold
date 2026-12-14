import { Constants } from "@babylonjs/core/Engines/constants.js";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture.js";
import { Texture } from "@babylonjs/core/Materials/Textures/texture.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData.js";
import type { Scene } from "@babylonjs/core/scene.js";
import { TerrainMaterial } from "@babylonjs/materials/terrain/terrainMaterial.js";
import { resources } from "./bench-resources";
import { useTriplanarGround } from "./ground-triplanar";
import {
	groundNoise,
	groundRelief,
	groundSurface,
	stoneLift,
} from "./ground-variation";
import { saltScaleNow, trackSalt } from "./salt-light";
import { saltTint } from "./salt-tint";
import { faceGround, fixGroundBump, groundFlag } from "./world-handedness";

/** Weights of the three ground layers: meadow, trodden earth, riverbed pebbles. */
/** How far the colour multipliers go to white under full snow. */
const snowLift = 0.85;

export type GroundMix = (x: number, z: number) => [number, number, number];

const texture = (name: string, scene: Scene, tiles: number) => {
	const url = new URL(`../../assets/ford/ground/${name}.jpg`, import.meta.url);
	const map = new Texture(url.href, scene);
	map.uScale = tiles;
	map.vScale = tiles;
	map.anisotropicFilteringLevel = 8;
	return map;
};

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
		patch?: {
			u: number;
			v: number;
			scale: number;
			edgeSteps: number;
			tileSize: number;
		};
		material?: TerrainMaterial;
		/** Distance from the river's centre line, to green the banks. */
		water?: (x: number, z: number) => number;
		/** The alpha byte of the generated ground blend at a point (see salt-tint.ts). */
		salt?: (x: number, z: number) => number;
		/**
		 * Lanternfell's snow at a point, from 0 to 1 (sub-biome.ts). The shader draws the snow from the blend map's
		 * alpha (ground-triplanar.ts); here the colour multipliers give way to white under it.
		 */
		snow?: (x: number, z: number) => number;
		/** The pebble layer's weight in the blend map at a point, from 0 to 1: scree on a steep face (see stoneLift). */
		pebble?: (x: number, z: number) => number;
		/** The biome's ground colour multiplier at a point (see biome-light.ts). */
		tint?: (x: number, z: number) => readonly [number, number, number];
	},
) {
	// A region tile sits at its own origin, samples heights in world space across its borders for
	// seamless normals, and repeats the ground photographs a whole number of times.
	const segments = tile?.segments ?? 400;
	const origin = { x: tile?.x ?? 0, z: tile?.z ?? 0 };
	const step = side / segments;
	const patch = tile?.patch;
	const positions: number[] = [];
	const uvs: number[] = [];
	const colors: number[] = [];
	// The vertices that carry salt, so their blue can follow the light (salt-light.ts).
	const salted: { at: number; chain: number; alpha: number }[] = [];
	const scale = saltScaleNow();
	const indices: number[] = [];
	const warm = Color3.FromHexString("#e2e8cc");
	const cool = Color3.FromHexString("#c2d1a6");
	const vertex = (col: number, row: number) => {
		const index = positions.length / 3;
		const x = origin.x + col * step;
		const z = origin.z + row * step;
		positions.push(x, height(x, z), z);
		uvs.push(
			(patch?.u ?? 0) + (col / segments) * (patch?.scale ?? 1),
			(patch?.v ?? 0) + (row / segments) * (patch?.scale ?? 1),
		);
		const n =
			0.5 * groundNoise(x + 17.3, z * 0.93 + 41.1, 61, 11) +
			0.3 * groundNoise(z + 5.7, x * 1.07 + 13.9, 23, 12) +
			0.2 * groundNoise(x * 0.97 + 3.1, z + 29.3, 7, 13);
		const tint = Color3.Lerp(cool, warm, n);
		const [gr, gg, gb] = groundSurface(x, z, height, tile?.water);
		const [br, bg, bb] = tile?.tint?.(x, z) ?? [1, 1, 1];
		const pebble = tile?.pebble?.(x, z) ?? 0;
		const [r, g, b] =
			pebble > 0
				? stoneLift(
						[gr * br, gg * bg, gb * bb],
						pebble,
						groundRelief(x, z, height, tile?.water).slope,
					)
				: [gr * br, gg * bg, gb * bb];
		const alpha = tile?.salt?.(x, z) ?? 255;
		const [sr, sg, sb] = saltTint(alpha, scale);
		if (alpha < 255)
			salted.push({ at: index * 4 + 2, chain: tint.b * b, alpha });
		// Under snow the colour multipliers give way to white (not all the way: a full white blew the exposure out on a flat snowfield), so the snow is not tinted green by the meadow's chain.
		const white = snowLift * (tile?.snow?.(x, z) ?? 0);
		const lift = (value: number) => value + (1 - value) * white;
		colors.push(
			lift(tint.r * r * sr),
			lift(tint.g * g * sg),
			lift(tint.b * b * sb),
			1,
		);
		return index;
	};
	const edgeSteps = patch?.edgeSteps ?? 1;
	for (let row = 0; row <= segments; row++)
		for (let col = 0; col <= segments; col++) vertex(col, row);
	for (let row = 0; row < segments; row++) {
		for (let col = 0; col < segments; col++) {
			const a = row * (segments + 1) + col;
			const b = a + 1;
			const c = a + segments + 1;
			const d = c + 1;
			if (
				edgeSteps === 1 ||
				(row && col && row < segments - 1 && col < segments - 1)
			) {
				indices.push(a, b, c, b, d, c);
				continue;
			}
			// The coarse patch keeps all fine samples along its perimeter. Fan each
			// edge cell to its centre so either neighbour can change LOD independently.
			const rim = [a];
			for (let i = 1; row === 0 && i < edgeSteps; i++)
				rim.push(vertex(col + i / edgeSteps, row));
			rim.push(b);
			for (let i = 1; col === segments - 1 && i < edgeSteps; i++)
				rim.push(vertex(col + 1, row + i / edgeSteps));
			rim.push(d);
			for (let i = 1; row === segments - 1 && i < edgeSteps; i++)
				rim.push(vertex(col + 1 - i / edgeSteps, row + 1));
			rim.push(c);
			for (let i = 1; col === 0 && i < edgeSteps; i++)
				rim.push(vertex(col, row + 1 - i / edgeSteps));
			const middle = vertex(col + 0.5, row + 0.5);
			for (let i = 0; i < rim.length; i++)
				indices.push(
					rim[i] as number,
					rim[(i + 1) % rim.length] as number,
					middle,
				);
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
			const border = patch
				? x % patch.tileSize === 0 || z % patch.tileSize === 0
				: x === origin.x ||
					x === origin.x + side ||
					z === origin.z ||
					z === origin.z + side;
			const sample =
				tile.horizon?.height ?? ((border && tile.edgeHeight) || height);
			const span = step / edgeSteps;
			const dx = sample(x + span, z) - sample(x - span, z);
			const dz = sample(x, z + span) - sample(x, z - span);
			const length = Math.hypot(dx, 2 * span, dz);
			data.normals.push(-dx / length, (2 * span) / length, -dz / length);
		}
	} else VertexData.ComputeNormals(positions, indices, data.normals);
	const ground = faceGround(
		new Mesh(tile?.horizon ? "region-horizon" : resources.ground, scene),
	);
	data.applyToMesh(ground, salted.length > 0);
	if (salted.length > 0) trackSalt(ground, Float32Array.from(colors), salted);

	if (tile?.material) ground.material = tile.material;
	else {
		const mixMap = mix instanceof Texture ? mix : paintMix(scene, side, mix);
		const material = fordGroundMaterial(
			scene,
			mixMap,
			side,
			!tile?.horizon,
			tile?.horizon?.repeatEvery,
		);
		if (tile?.horizon) material.zOffset = 2;
		ground.material = material;
		ground.onDisposeObservable.addOnce(() =>
			disposeFordGroundMaterial(material),
		);
	}
	ground.receiveShadows = !tile?.horizon && !groundFlag("noshadow");
	return ground;
}

/** The distant surface keeps the photographs and erosion weights, with no normal-map reads. */
export function fordGroundMaterial(
	scene: Scene,
	mixMap: Texture,
	side: number,
	detail: boolean,
	repeatEvery = side,
) {
	fixGroundBump();
	const material = new TerrainMaterial("ford-ground", scene);
	material.mixTexture = mixMap;
	const repeats = side / repeatEvery;
	const tiles = Math.round(repeatEvery / 3.5);
	const rocks = Math.round(tiles * 1.4) * repeats;
	material.diffuseTexture1 = texture("meadow-diff", scene, tiles * repeats);
	material.diffuseTexture2 = texture("path-diff", scene, tiles * repeats);
	material.diffuseTexture3 = texture("bed-diff", scene, rocks);
	// Steep faces read the photographs from the side too, at the same repeats per metre (M-2229).
	if (!groundFlag("planar"))
		useTriplanarGround([
			(tiles * repeats) / side,
			(tiles * repeats) / side,
			rocks / side,
		]);
	if (detail && !groundFlag("nobump")) {
		material.bumpTexture1 = texture("meadow-nor", scene, tiles * repeats);
		material.bumpTexture2 = texture("path-nor", scene, tiles * repeats);
		material.bumpTexture3 = texture("bed-nor", scene, rocks);
	}
	material.specularColor = new Color3(0.04, 0.04, 0.035);
	material.specularPower = 24;
	return material;
}

export function disposeFordGroundMaterial(material: TerrainMaterial) {
	for (const texture of material.getActiveTextures())
		if (texture !== material.mixTexture) texture.dispose();
	material.dispose();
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
