import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData.js";
import type { Scene } from "@babylonjs/core/scene.js";

/**
 * The sea round the island (docs/design/world-map): one flat sheet at the sea level that reaches far past the
 * plan, so the sea runs to the fogged horizon in every direction. The ground draws the shoreline: it rises
 * through the sheet along the beach, and the depth test cuts the water there, as for the lakes (region-water.ts).
 */
export function buildSea(
	scene: Scene,
	level: number,
	/** The middle of the sheet and its half side, in metres. */
	middle: { x: number; z: number; reach: number },
) {
	const sea = new StandardMaterial("sea", scene);
	sea.diffuseColor = new Color3(0.06, 0.16, 0.22);
	sea.emissiveColor = new Color3(0.02, 0.06, 0.09);
	sea.specularColor = new Color3(0.45, 0.5, 0.52);
	sea.specularPower = 80;
	sea.alpha = 0.94;
	sea.backFaceCulling = false;
	// Draw over the ground where the two are a few centimetres apart, so the shallows do not flicker.
	sea.zOffset = -1;
	const { x, z, reach } = middle;
	const data = new VertexData();
	data.positions = [
		x - reach,
		level,
		z - reach,
		x + reach,
		level,
		z - reach,
		x - reach,
		level,
		z + reach,
		x + reach,
		level,
		z + reach,
	];
	data.indices = [0, 2, 1, 1, 2, 3];
	data.normals = [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0];
	const mesh = new Mesh("sea", scene);
	data.applyToMesh(mesh);
	mesh.material = sea;
	mesh.isPickable = false;
	mesh.freezeWorldMatrix();
	return mesh;
}
