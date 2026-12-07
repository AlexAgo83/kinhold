import { closeSync, openSync, readSync } from "node:fs";
import { expect, test } from "vitest";
import { shapes } from "../render/body-shapes";
import { figureHeight, wolfScale } from "../render/ford-pawns";
import { figureSpacing } from "../render/member-spread";
import { bodyShapes, manRadius, wolfCircles } from "../sim/bodies";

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
		type Triple = [number, number, number];
		/** Rotates `p` by the unit quaternion `q`. */
		const rotate = (
			[x, y, z]: Triple,
			[qx, qy, qz, qw]: [number, number, number, number],
		): Triple => {
			const [tx, ty, tz] = [
				2 * (qy * z - qz * y),
				2 * (qz * x - qx * z),
				2 * (qx * y - qy * x),
			];
			return [
				x + qw * tx + (qy * tz - qz * ty),
				y + qw * ty + (qz * tx - qx * tz),
				z + qw * tz + (qx * ty - qy * tx),
			];
		};
		/** A node's rest position in the model, through its parents' transforms. */
		const at = (name: string) => {
			let index: number | undefined = nodes.findIndex(
				(node) => node.name === name,
			);
			let point: Triple = [0, 0, 0];
			while (index !== undefined && nodes[index]) {
				const {
					translation = [0, 0, 0],
					rotation = [0, 0, 0, 1],
					scale = [1, 1, 1],
				} = nodes[index] as Node;
				const scaled = point.map(
					(value, axis) => value * (scale[axis] ?? 1),
				) as Triple;
				point = rotate(
					scaled,
					rotation as [number, number, number, number],
				).map((value, axis) => value + (translation[axis] ?? 0)) as Triple;
				index = parent.get(index);
			}
			return { x: point[0], y: point[1], z: point[2] };
		};
		// The skinned meshes are stored in the model's own space.
		const corners = nodes.flatMap((node) =>
			node.mesh === undefined
				? []
				: (meshes[node.mesh]?.primitives ?? []).flatMap(
						({ attributes }) => accessors[attributes.POSITION] ?? [],
					),
		);
		const min = {
			x: Math.min(...corners.map(({ min }) => min[0] ?? 0)),
			z: Math.min(...corners.map(({ min }) => min[2] ?? 0)),
		};
		const max = {
			x: Math.max(...corners.map(({ max }) => max[0] ?? 0)),
			y: Math.max(...corners.map(({ max }) => max[1] ?? 0)),
			z: Math.max(...corners.map(({ max }) => max[2] ?? 0)),
		};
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

test("members' figures part to the width of a man's body as the fight sees it", () => {
	expect(figureSpacing).toBe(manRadius * 2);
});

test("picking stands each body as tall as the game draws it, with the fight's numbers", () => {
	const wolf = rest("assets/ford/wolf.glb");
	expect(
		Math.abs(bodyShapes.wolf.height - wolf.max.y * wolfScale),
	).toBeLessThan(0.03);
	expect(bodyShapes.man.height).toBe(figureHeight);
	expect(shapes).toEqual(bodyShapes);
});
