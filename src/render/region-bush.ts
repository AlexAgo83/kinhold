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

// Herb tufts as [x, z, size]: a low patch about a metre across.
const tufts = [
	[0, 0, 0.42],
	[0.32, 0.12, 0.3],
	[-0.3, 0.08, 0.32],
	[0.1, -0.3, 0.28],
	[-0.12, 0.32, 0.26],
	[0.34, -0.22, 0.22],
] as const;

/** An herb patch: low dark tufts with violet flowers that stand out from the grass; picked, it is cut down to stubble until it grows back. */
export function herbPatch(scene: Scene, root: TransformNode) {
	root.scaling.setAll(1.7);
	const leaves = fordMaterial(scene, "herb-leaves", "#3d6b3a", false);
	const violet = fordMaterial(scene, "herb-flowers", "#8e5fc0", false);
	const parts = tufts.map(([x, z, size], index) => {
		const tuft = CreateSphere(
			`herb-tuft-${index}`,
			{ diameter: size, segments: 5 },
			scene,
		);
		tuft.position.set(x, size * 0.35, z);
		tuft.scaling.y = 1.3;
		return tuft;
	});
	const body = Mesh.MergeMeshes(parts, true);
	if (body) {
		body.parent = root;
		body.material = leaves;
	}
	const blooms = tufts.flatMap(([x, z, size], index) =>
		[0, 1].map((side) => {
			const flower = CreateSphere(
				`herb-flower-${index}-${side}`,
				{ diameter: 0.1, segments: 3 },
				scene,
			);
			const turn = index * 2.4 + side * Math.PI;
			flower.position.set(
				x + Math.cos(turn) * size * 0.3,
				size * 0.7,
				z + Math.sin(turn) * size * 0.3,
			);
			return flower;
		}),
	);
	const flowers = Mesh.MergeMeshes(blooms, true);
	if (flowers) {
		flowers.parent = root;
		flowers.material = violet;
	}
	return {
		// Inside the tufts, so a pick aimed at the marker hits the patch.
		top: new Vector3(0, 0.2, 0),
		ripe(ripe: boolean) {
			flowers?.setEnabled(ripe);
			if (body) body.scaling.y = ripe ? 1 : 0.35;
		},
	};
}
