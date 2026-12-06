import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import type { Scene } from "@babylonjs/core/scene.js";
import { fordMaterial } from "./ford-pawns";

// Leaf clumps as [x, y, z, size], about a metre wide and 0.8 m tall before the bush's scale.
const clumps = [
	[0, 0.35, 0, 0.8],
	[0.3, 0.3, 0.15, 0.55],
	[-0.28, 0.28, -0.1, 0.6],
	[0.05, 0.55, -0.2, 0.5],
	[-0.1, 0.25, 0.3, 0.5],
] as const;

/** A berry bush: leaf clumps with red berries that show only while it bears fruit. */
export function berryBush(scene: Scene, root: TransformNode) {
	// A third larger than the clumps, so the bush reads from the default camera height.
	root.scaling.setAll(1.35);
	const leaves = fordMaterial(scene, "bush-leaves", "#3f5f2e", false);
	const red = fordMaterial(scene, "bush-berries", "#a3252f", false);
	const parts = clumps.map(([x, y, z, size], index) => {
		const clump = CreateSphere(
			`bush-clump-${index}`,
			{ diameter: size, segments: 6 },
			scene,
		);
		clump.position.set(x, y, z);
		clump.scaling.y = 0.8;
		return clump;
	});
	const body = Mesh.MergeMeshes(parts, true);
	if (body) {
		body.parent = root;
		body.material = leaves;
	}
	const fruit = Array.from({ length: 14 }, (_, index) => {
		// Spread evenly over the outside of the bush with the golden angle.
		const turn = index * 2.4;
		const rise = 0.15 + (index / 14) * 0.5;
		const berry = CreateSphere(
			`bush-berry-${index}`,
			{ diameter: 0.12, segments: 4 },
			scene,
		);
		berry.position.set(Math.cos(turn) * 0.45, rise, Math.sin(turn) * 0.42);
		return berry;
	});
	const berries = Mesh.MergeMeshes(fruit, true);
	if (berries) {
		berries.parent = root;
		berries.material = red;
	}
	return {
		// Inside the foliage, so a pick aimed at the marker hits the bush.
		top: new Vector3(0, 0.7, 0),
		ripe(ripe: boolean) {
			berries?.setEnabled(ripe);
		},
	};
}
