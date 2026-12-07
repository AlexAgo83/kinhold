import type { StandardMaterial as Standard } from "@babylonjs/core/Materials/standardMaterial.js";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import type { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData.js";
import type { Scene } from "@babylonjs/core/scene.js";
import { cloudCover, domeVertices } from "./sky-clouds";

/**
 * The cloud layer: a dome of vertex-coloured cover baked once, drawn after the sun and the moon so they pass
 * behind it. It hangs just inside the camera's far plane, so any ground or horizon in view hides it.
 */
export function skyDome(scene: Scene) {
	const { positions, covers, indices } = domeVertices();
	const data = new VertexData();
	data.positions = positions;
	data.indices = indices;
	data.colors = covers.flatMap((cover) => [1, 1, 1, cover]);
	const dome = new Mesh("sky-clouds", scene);
	data.applyToMesh(dome);
	dome.hasVertexAlpha = true;
	const material: Standard = new StandardMaterial("sky-clouds", scene);
	material.disableLighting = true;
	material.backFaceCulling = false;
	material.fogEnabled = false;
	material.disableDepthWrite = true;
	material.diffuseColor.set(0, 0, 0);
	material.specularColor.set(0, 0, 0);
	dome.material = material;
	dome.infiniteDistance = true;
	dome.isPickable = false;
	// Transparent meshes draw by rising alpha index: the discs first, then this layer, then the rest.
	dome.alphaIndex = 1;
	return {
		dome,
		/** Places the dome under the far plane and tints it with the light of the hour. */
		update(far: number, tint: Color3) {
			dome.scaling.setAll(far * 0.95);
			material.emissiveColor.copyFrom(Color3.Lerp(tint, Color3.White(), 0.25));
		},
		/** How much cloud lies toward a direction, to dim what shines through it. */
		coverToward: (toward: Vector3) =>
			cloudCover(Math.atan2(toward.z, toward.x), Math.asin(toward.y)),
	};
}
