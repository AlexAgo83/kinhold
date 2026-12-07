import { closeSync, openSync, readSync } from "node:fs";
import {
	Matrix,
	Quaternion,
	Vector3,
} from "@babylonjs/core/Maths/math.vector.js";
import { expect, test } from "vitest";
import { manRadius, wolfCircles } from "../sim/bodies";
import { wolfScale } from "./ford-pawns";

type Node = {
	name?: string;
	mesh?: number;
	children?: number[];
	translation?: number[];
	rotation?: number[];
	scale?: number[];
};

/** The nodes of a model file with their rest positions, and the rest bounds of its meshes, read from its JSON. */
function rest(path: string) {
	const file = openSync(path, "r");
	try {
		const header = Buffer.alloc(20);
		readSync(file, header);
		const data = Buffer.alloc(header.readUInt32LE(12));
		readSync(file, data);
		const { nodes, meshes, accessors } = JSON.parse(data.toString()) as {
			nodes: Node[];
			meshes: { primitives: { attributes: { POSITION: number } }[] }[];
			accessors: { min: number[]; max: number[] }[];
		};
		const parent = new Map<number, number>();
		nodes.forEach((node, index) => {
			for (const child of node.children ?? []) parent.set(child, index);
		});
		const local = ({ translation, rotation, scale }: Node) =>
			Matrix.Compose(
				Vector3.FromArray(scale ?? [1, 1, 1]),
				Quaternion.FromArray(rotation ?? [0, 0, 0, 1]),
				Vector3.FromArray(translation ?? [0, 0, 0]),
			);
		const at = (name: string) => {
			let index: number | undefined = nodes.findIndex(
				(node) => node.name === name,
			);
			let world = Matrix.Identity();
			while (index !== undefined && nodes[index]) {
				world = world.multiply(local(nodes[index] as Node));
				index = parent.get(index);
			}
			return world.getTranslation();
		};
		// The skinned meshes are stored in the model's own space.
		const corners = nodes.flatMap((node) =>
			node.mesh === undefined
				? []
				: (meshes[node.mesh]?.primitives ?? []).flatMap(({ attributes }) => {
						const { min, max } = accessors[attributes.POSITION] ?? {
							min: [],
							max: [],
						};
						return [Vector3.FromArray(min), Vector3.FromArray(max)];
					}),
		);
		const min = corners.reduce((a, b) => Vector3.Minimize(a, b));
		const max = corners.reduce((a, b) => Vector3.Maximize(a, b));
		return { at, min, max };
	} finally {
		closeSync(file);
	}
}

test("the wolf's circles cover its drawn body from haunches to snout, and no wider than it stands", () => {
	const wolf = rest("assets/ford/wolf.glb");
	const nose = wolf.max.z * wolfScale;
	const hindFeet = wolf.at("BackLowerLeg.L").z * wolfScale;
	const front = Math.max(
		...wolfCircles.map(({ ahead, radius }) => ahead + radius),
	);
	const back = Math.min(
		...wolfCircles.map(({ ahead, radius }) => ahead - radius),
	);
	expect(Math.abs(front - nose)).toBeLessThan(0.05);
	expect(back).toBeLessThan(hindFeet);
	// The tail, which sweeps, is left out.
	expect(back).toBeGreaterThan(wolf.min.z * wolfScale);
	const width = (wolf.max.x - wolf.min.x) * wolfScale;
	for (const { radius } of wolfCircles)
		expect(radius * 2).toBeLessThan(width + 0.2);
	expect(
		Math.max(...wolfCircles.map(({ radius }) => radius)) * 2,
	).toBeGreaterThan(width);
});

test("a man's circle holds his shoulders at the height the game draws the figures", () => {
	const man = rest("assets/ford/man-average-outfit.glb");
	// The base body is 1.77 m tall and drawn at 1.8 m: its metres are the game's, within 2 %.
	const shoulder = man.at("upperarm.L").x * 1.02;
	expect(manRadius).toBeGreaterThan(shoulder + 0.1);
	expect(manRadius).toBeLessThan(shoulder + 0.3);
});
