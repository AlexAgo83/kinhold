import { VertexBuffer } from "@babylonjs/core/Buffers/buffer.js";
import type { BaseTexture } from "@babylonjs/core/Materials/Textures/baseTexture.js";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture.js";
import { Texture } from "@babylonjs/core/Materials/Textures/texture.js";
import type { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import type { Scene } from "@babylonjs/core/scene.js";
import {
	type HeadFrame,
	paintSkin,
	type SkinLayers,
	type SurfacePiece,
	surfaceMap,
} from "./skin-paint";

type SkinMaterial = { albedoTexture: BaseTexture | null };
/** Each skin material's texture as made, to come back to, and the painted ones by scene and look. */
const made = new WeakMap<SkinMaterial, BaseTexture>();
const painted = new WeakMap<Scene, Map<string, Promise<BaseTexture>>>();
/** The look last asked for each material: a slower painting must not override a later choice. */
const wanted = new WeakMap<SkinMaterial, string>();
/** The surface maps by texture: a texture always covers the same meshes of the same figure file. */
const maps = new WeakMap<BaseTexture, Float32Array>();

const uvKinds = [
	VertexBuffer.UVKind,
	VertexBuffer.UV2Kind,
	VertexBuffer.UV3Kind,
	VertexBuffer.UV4Kind,
] as const;

/** The vertex buffer of the UV set a texture reads, by its `coordinatesIndex` (the first set when unknown). */
export const uvKindFor = (coordinatesIndex: number) =>
	uvKinds[coordinatesIndex] ?? VertexBuffer.UVKind;

const piece = (mesh: Mesh, uvSet: number): SurfacePiece | undefined => {
	const positions = mesh.getVerticesData(VertexBuffer.PositionKind);
	const uvs = mesh.getVerticesData(uvKindFor(uvSet));
	const indices = mesh.getIndices();
	return positions && uvs && indices ? { positions, uvs, indices } : undefined;
};

/** Where the head sits, from the vertices of a head mesh. */
export function headFrame(head: Mesh): HeadFrame | undefined {
	const positions = head.getVerticesData(VertexBuffer.PositionKind);
	if (!positions?.length) return undefined;
	const frame = { bottom: Infinity, top: -Infinity, front: -Infinity };
	for (let i = 0; i < positions.length; i += 3) {
		const y = positions[i + 1] ?? 0;
		frame.bottom = Math.min(frame.bottom, y);
		frame.top = Math.max(frame.top, y);
		frame.front = Math.max(frame.front, positions[i + 2] ?? 0);
	}
	return frame;
}

async function paint(
	texture: BaseTexture,
	meshes: readonly Mesh[],
	head: HeadFrame,
	layers: SkinLayers,
	hair: readonly number[],
	gain: readonly number[],
	scene: Scene,
) {
	await new Promise<void>((resolve) =>
		Texture.WhenAllReady([texture], resolve),
	);
	const { width, height } = texture.getSize();
	const pixels = await texture.readPixels();
	if (!pixels) return texture;
	let map = maps.get(texture);
	if (!map) {
		map = surfaceMap(
			meshes.flatMap((mesh) => piece(mesh, texture.coordinatesIndex) ?? []),
			width,
			height,
		);
		maps.set(texture, map);
	}
	const data = paintSkin(
		new Uint8Array(pixels.buffer, pixels.byteOffset, pixels.byteLength),
		width * height,
		map,
		head,
		layers,
		hair,
		gain,
	);
	// The same row order as read, so the skin's UVs land where they did. The copy reads the same UV set as the
	// original: the face texture sits on the third one, and a copy left on the first came out smeared.
	const copy = RawTexture.CreateRGBATexture(
		data,
		width,
		height,
		scene,
		true,
		false,
	);
	copy.coordinatesIndex = texture.coordinatesIndex;
	copy.wrapU = texture.wrapU;
	copy.wrapV = texture.wrapV;
	copy.anisotropicFilteringLevel = texture.anisotropicFilteringLevel;
	return copy;
}

/**
 * Paints skin layers into a figure's skin textures, or gives back the textures as made without any.
 * `meshes` are all the figure's skin meshes, shown or not: together they cover each texture, though only
 * the shown ones are painted now. `hair` is the body hair colour (RGB 0-255) and `gain` the skin tone's
 * multiplier in sRGB. The figure must own its skin materials.
 */
export function layerSkin(
	meshes: readonly Mesh[],
	head: HeadFrame | undefined,
	layers: SkinLayers,
	hair: readonly number[],
	gain: readonly number[],
) {
	const any = Boolean(
		head && (layers.freckles || layers.scar || layers.bodyHair),
	);
	const look = JSON.stringify([
		layers.freckles,
		layers.scar,
		layers.bodyHair,
		hair.map(Math.round),
		gain.map((value) => value.toFixed(3)),
	]);
	const originals = meshes.map((mesh) => {
		const material = mesh.material as SkinMaterial | null;
		if (!material || !("albedoTexture" in material)) return undefined;
		const original = made.get(material) ?? material.albedoTexture ?? undefined;
		if (original) made.set(material, original);
		return original;
	});
	for (const [index, mesh] of meshes.entries()) {
		const material = mesh.material as unknown as SkinMaterial;
		const original = originals[index];
		if (!original) continue;
		if (!any || !head) {
			wanted.delete(material);
			material.albedoTexture = original;
			continue;
		}
		if (!mesh.isEnabled()) continue;
		wanted.set(material, look);
		const scene = mesh.getScene();
		const cache = painted.get(scene) ?? new Map<string, Promise<BaseTexture>>();
		painted.set(scene, cache);
		const key = `${original.uniqueId}:${look}`;
		let texture = cache.get(key);
		if (!texture) {
			const covering = meshes.filter(
				(_, other) => originals[other] === original,
			);
			texture = paint(original, covering, head, layers, hair, gain, scene);
			cache.set(key, texture);
		}
		void texture.then((ready) => {
			if (wanted.get(material) === look) material.albedoTexture = ready;
		});
	}
}
