import { NullEngine } from "@babylonjs/core/Engines/nullEngine.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import { Scene } from "@babylonjs/core/scene.js";
import { afterAll, beforeAll, expect, test } from "vitest";
import { figureProportions } from "./figure-proportions";

// One engine for the file, warmed once outside any test, so the first test does not pay Babylon's
// start-up cost under load; every test still gets its own scene, disposed with the engine at the end.
let engine: NullEngine;
const scenes: Scene[] = [];

beforeAll(() => {
	engine = new NullEngine();
	new Scene(engine).dispose();
});

afterAll(() => {
	for (const scene of scenes.splice(0)) scene.dispose();
	engine.dispose();
});

function rig() {
	const scene = new Scene(engine);
	scenes.push(scene);
	const node = (
		name: string,
		parent: TransformNode | null,
		x: number,
		y: number,
	) => {
		const joint = new TransformNode(name, scene);
		joint.parent = parent;
		joint.position.set(x, y, 0);
		return joint;
	};
	const root = node("root", null, 0, 0);
	const hips = node("hips", root, 0, 1);
	const waist = node("spine_02", node("spine", hips, 0, 0.1), 0, 0.1);
	const chest = node("chest", waist, 0, 0.15);
	node("top", node("head", node("neck", chest, 0, 0.2), 0, 0.1), 0, 0.2);
	for (const [side, x] of [
		["L", 1],
		["R", -1],
	] as const) {
		const clavicle = node(
			`clavicle_${side.toLowerCase()}`,
			chest,
			0.02 * x,
			0.15,
		);
		const arm = node(`upperarm.${side}`, clavicle, 0.15 * x, 0);
		node(`hand.${side}`, node(`forearm.${side}`, arm, 0.3 * x, 0), 0.25 * x, 0);
		node(
			`foot.${side}`,
			node(`shin.${side}`, node(`thigh.${side}`, hips, 0.1 * x, 0), 0, -0.45),
			0,
			-0.45,
		);
	}
	const joints = root.getDescendants(false) as TransformNode[];
	// The world matrices are recomputed once after each apply, not once per read.
	const refresh = () => {
		root.computeWorldMatrix(true);
		for (const joint of joints) joint.computeWorldMatrix(true);
	};
	const at = (name: string) =>
		(scene.getTransformNodeByName(name) as TransformNode)
			.getAbsolutePosition()
			.clone();
	const size = (name: string) => {
		const scale = new Vector3();
		(scene.getTransformNodeByName(name) as TransformNode)
			.getWorldMatrix()
			.decompose(scale);
		return scale;
	};
	const shape = figureProportions(root, []);
	if (!shape) throw new Error("Missing figure rig");
	const apply = (look: Parameters<typeof shape.apply>[0]) => {
		shape.apply(look);
		refresh();
	};
	return { shape, apply, at, size };
}

const base = { build: 0, height: 1, legs: 1, arms: 1, shoulders: 1, head: 1 };

test("moves the arms and hands with the shoulders and keeps their size", () => {
	const { shape, apply, at, size } = rig();
	apply(base);
	const hand = at("hand.L").x;
	const handSize = size("hand.L");
	apply({ ...base, shoulders: 1.3 });
	expect(shape.shoulderWide).toBeCloseTo(1, 5);
	expect(at("hand.L").x).toBeGreaterThan(hand + 0.005);
	expect(at("hand.R").x).toBeLessThan(-hand - 0.005);
	apply({ ...base, shoulders: 0.75 });
	expect(shape.shoulderWide).toBe(0);
	expect(at("hand.L").x).toBeLessThan(hand - 0.004);
	for (const axis of ["x", "y", "z"] as const)
		expect(size("hand.L")[axis]).toBeCloseTo(handSize[axis], 5);
});

test("lengthens the legs by moving the knee and ankle, keeping the foot's size", () => {
	const { apply, at, size } = rig();
	apply(base);
	const ankle = at("foot.L").y;
	apply({ ...base, legs: 0.8, build: 1 });
	expect(at("foot.L").y).toBeCloseTo(1 - 0.9 * 0.8, 5);
	expect(ankle).toBeCloseTo(0.1, 5);
	for (const axis of ["x", "y", "z"] as const)
		expect(size("foot.L")[axis]).toBeCloseTo(1, 5);
});

test("thickens the thighs, upper arms and waist with build but keeps the chest, head and feet", () => {
	const { apply, at, size } = rig();
	apply(base);
	const head = at("head");
	for (const build of [-1, 1]) {
		apply({ ...base, build });
		const girth = 1 + 0.15 * build;
		expect(size("thigh.L").x).toBeCloseTo(girth, 5);
		expect(size("thigh.L").y).toBeCloseTo(1, 5);
		expect(size("spine_02").x).toBeCloseTo(girth, 5);
		for (const name of ["chest", "head", "foot.L"])
			for (const axis of ["x", "y", "z"] as const)
				expect(size(name)[axis], `${name} ${axis}`).toBeCloseTo(1, 5);
		expect(at("head").y).toBeCloseTo(head.y, 5);
	}
});
