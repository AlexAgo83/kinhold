import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData.js";
import type { Scene } from "@babylonjs/core/scene.js";
import { seaAlpha, seaColour } from "./sea-depth";

/** A depth far past the opaque one, for the open sea outside the plan. */
const deepOpaque = 100;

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
	/** The ground the sea lies over: a square grid of heights (the horizon's own samples), from its corner. */
	plan?: {
		minX: number;
		minY: number;
		cell: number;
		side: number;
		height: (column: number, row: number) => number;
	},
) {
	const sea = new StandardMaterial("sea", scene);
	sea.diffuseColor = new Color3(0.06, 0.16, 0.22);
	sea.emissiveColor = new Color3(0.02, 0.06, 0.09);
	sea.specularColor = new Color3(0.45, 0.5, 0.52);
	sea.specularPower = 80;
	sea.backFaceCulling = false;
	// Draw over the ground where the two are a few centimetres apart, so the shallows do not flicker.
	sea.zOffset = -1;
	const { x, z, reach } = middle;
	const positions: number[] = [];
	const colors: number[] = [];
	const indices: number[] = [];
	const vertex = (px: number, pz: number, depth: number) => {
		positions.push(px, level, pz);
		const [r, g, b] = seaColour(depth);
		colors.push(r, g, b, seaAlpha(depth));
	};
	const quad = (x0: number, z0: number, x1: number, z1: number) => {
		const first = positions.length / 3;
		for (const [px, pz] of [
			[x0, z0],
			[x1, z0],
			[x0, z1],
			[x1, z1],
		] as const)
			vertex(px as number, pz as number, deepOpaque);
		indices.push(first, first + 2, first + 1, first + 1, first + 2, first + 3);
	};
	if (plan) {
		// Over the plan the sheet is a grid on the horizon's samples, clear where the ground reaches the sea.
		const { minX, minY, cell, side } = plan;
		const first = positions.length / 3;
		for (let row = 0; row < side; row++)
			for (let column = 0; column < side; column++)
				vertex(
					minX + column * cell,
					minY + row * cell,
					level - plan.height(column, row),
				);
		for (let row = 0; row < side - 1; row++)
			for (let column = 0; column < side - 1; column++) {
				const a = first + row * side + column;
				const c = a + side;
				indices.push(a, c, a + 1, a + 1, c, c + 1);
			}
		const maxX = minX + (side - 1) * cell;
		const maxY = minY + (side - 1) * cell;
		// The ring of open sea round it, to the fog.
		quad(x - reach, z - reach, x + reach, minY);
		quad(x - reach, maxY, x + reach, z + reach);
		quad(x - reach, minY, minX, maxY);
		quad(maxX, minY, x + reach, maxY);
	} else quad(x - reach, z - reach, x + reach, z + reach);
	const data = new VertexData();
	data.positions = positions;
	data.indices = indices;
	data.colors = colors;
	data.normals = positions.map((_, i) => (i % 3 === 1 ? 1 : 0));
	const mesh = new Mesh("sea", scene);
	data.applyToMesh(mesh);
	mesh.hasVertexAlpha = true;
	mesh.material = sea;
	mesh.isPickable = false;
	mesh.freezeWorldMatrix();
	return mesh;
}
