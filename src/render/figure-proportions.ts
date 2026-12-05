import type { AnimationGroup } from "@babylonjs/core/Animations/animationGroup.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { VertexBuffer } from "@babylonjs/core/Meshes/buffer.js";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";

/** Body sliders for the generated humanoids: ratios around 1, and build from -1 (lean) to 1 (heavy). */
const proportionKeys = [
	"build",
	"height",
	"legs",
	"arms",
	"shoulders",
	"head",
] as const;
export type Proportions = Record<(typeof proportionKeys)[number], number>;

const along = (node: TransformNode) => {
	// A bone runs toward its first child joint: that is its length axis in its own space.
	const child = node.getChildTransformNodes(true)[0];
	if (!child) return 1;
	const p = child.position;
	const a = [Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)];
	return a.indexOf(Math.max(...a));
};

const shoulderKeys = ["shoulders-narrow", "shoulders-wide"];
// Clones share target arrays: rewrite each once and remember the arm shifts it measured, in mesh space.
const rigidArms = new WeakMap<object, Map<string, Vector3>>();

function makeArmsRigid(
	positions: ArrayLike<number>,
	base: ArrayLike<number>,
	armWeight: (side: string, v: number, hand: boolean) => number,
) {
	const next = Float32Array.from(positions);
	const shifts = new Map<string, Vector3>();
	for (const side of ["L", "R"]) {
		const sum = new Vector3();
		let count = 0;
		for (let v = 0; v < base.length / 3; v++) {
			const all = armWeight(side, v, true);
			if (all === 0) continue;
			const i = v * 3;
			const delta = [0, 1, 2].map(
				(a) => (positions[i + a] ?? 0) - (base[i + a] ?? 0),
			);
			if (armWeight(side, v, false) >= 0.5) {
				sum.addInPlaceFromFloats(delta[0] ?? 0, delta[1] ?? 0, delta[2] ?? 0);
				count++;
			}
			for (const a of [0, 1, 2])
				next[i + a] = (base[i + a] ?? 0) + (1 - all) * (delta[a] ?? 0);
		}
		if (count) shifts.set(side, sum.scaleInPlace(1 / count));
	}
	rigidArms.set(next, shifts);
	return next;
}

/**
 * The Blender shoulder keys slide the arm vertices sideways but leave the rebuilt hands behind, and the shoulder
 * joint never moves. Make each arm rigid inside those keys and return, per key and side, the shift its
 * upperarm joint takes instead, in the chest's space: the arm, hand and sleeve then follow the joint.
 */
function armShifts(root: TransformNode) {
	const shifts = new Map<string, Vector3>();
	for (const mesh of root.getChildMeshes(false)) {
		const targets = mesh.morphTargetManager;
		const bones = mesh.skeleton?.bones;
		const joints = mesh.getVerticesData(VertexBuffer.MatricesIndicesKind);
		const weights = mesh.getVerticesData(VertexBuffer.MatricesWeightsKind);
		const base = mesh.getVerticesData(VertexBuffer.PositionKind);
		const chest = bones?.find((bone) => bone.name === "chest");
		if (!targets || !bones || !joints || !weights || !base || !chest) continue;
		const armWeight = (side: string, v: number, hand: boolean) => {
			let w = 0;
			for (let k = 0; k < 4; k++) {
				const name = bones[joints[v * 4 + k] ?? 0]?.name;
				if (
					name === `upperarm.${side}` ||
					name === `forearm.${side}` ||
					(hand && name === `hand.${side}`)
				)
					w += weights[v * 4 + k] ?? 0;
			}
			return w;
		};
		for (const key of shoulderKeys) {
			const target = targets.getTargetByName(key);
			let positions = target?.getPositions();
			if (!target || !positions) continue;
			if (!rigidArms.has(positions)) {
				positions = makeArmsRigid(positions, base, armWeight);
				target.setPositions(positions);
			}
			for (const [side, shift] of rigidArms.get(positions) ?? [])
				if (!shifts.has(`${key}.${side}`))
					shifts.set(
						`${key}.${side}`,
						Vector3.TransformNormal(
							shift,
							chest.getAbsoluteInverseBindMatrix(),
						),
					);
		}
	}
	return shifts;
}

/** Prepare the generated rig before starting any animation group. */
export function figureProportions(
	root: TransformNode,
	groups: readonly AnimationGroup[],
) {
	const nodes = new Map(
		root
			.getDescendants(false)
			.map((node) => [node.name, node as TransformNode]),
	);
	const joint = (name: string) => nodes.get(name);
	if (!joint("thigh.L") || !joint("upperarm.L") || !joint("head"))
		return undefined;
	// Sampled exports key a constant scale on each joint. A running group
	// retains those animations even if they are removed from its target list.
	for (const group of groups)
		for (const target of [...group.targetedAnimations])
			if (target.animation.targetProperty === "scaling")
				group.removeTargetedAnimation(target.animation);
	const stretch = (name: string, ratio: number, axes: "length" | "all") => {
		const node = joint(name);
		if (!node) return;
		const axis = along(node);
		const s = [1, 1, 1].map((_, i) =>
			axes === "all" || i === axis ? ratio : 1,
		);
		node.scaling.set(s[0] ?? 1, s[1] ?? 1, s[2] ?? 1);
	};
	function ankleHeight() {
		root.computeWorldMatrix(true);
		for (const node of nodes.values()) node.computeWorldMatrix(true);
		return Math.min(
			...["foot.L", "foot.R"].map(
				(name) => joint(name)?.getAbsolutePosition().y ?? 0,
			),
		);
	}
	const meshes = root.getChildMeshes(false);
	const shifts = armShifts(root);
	const shoulderRest = new Map(
		["L", "R"].map((side) => [
			side,
			joint(`upperarm.${side}`)?.position.clone(),
		]),
	);
	// The joint moves with the keys, so drop the sampled exports' constant translation track on it.
	for (const group of groups)
		for (const target of [...group.targetedAnimations])
			if (
				target.animation.targetProperty === "position" &&
				(target.target as TransformNode).name?.startsWith("upperarm.")
			)
				group.removeTargetedAnimation(target.animation);
	function apply(values: Proportions, scale = 1) {
		const influence: Record<string, number> = {
			"shoulders-narrow": Math.max(0, (1 - values.shoulders) / 0.25),
			"shoulders-wide": Math.max(0, (values.shoulders - 1) / (1.3 - 1)),
		};
		for (const side of ["L", "R"]) {
			stretch(`thigh.${side}`, values.legs, "length");
			stretch(`upperarm.${side}`, values.arms, "length");
		}
		stretch("head", values.head, "all");
		// Build and shoulders blend the body and every garment between shape keys made in Blender: the shoulder keys
		// widen the chest from 0.75 to 1.3 while the neck and arms keep their size, which no bone scale can do.
		for (const mesh of meshes) {
			const targets = mesh.morphTargetManager;
			if (!targets) continue;
			for (let i = 0; i < targets.numTargets; i++) {
				const target = targets.getTarget(i);
				if (target.name === "lean")
					target.influence = Math.max(0, -values.build);
				if (target.name === "heavy")
					target.influence = Math.max(0, values.build);
				const shoulder = influence[target.name];
				if (shoulder !== undefined) target.influence = shoulder;
			}
		}
		for (const [side, rest] of shoulderRest) {
			const node = joint(`upperarm.${side}`);
			if (!node || !rest) continue;
			node.position.copyFrom(rest);
			for (const key of shoulderKeys)
				node.position.addInPlace(
					(shifts.get(`${key}.${side}`) ?? Vector3.Zero()).scale(
						influence[key] ?? 0,
					),
				);
		}
		root.scaling.setAll(values.height * scale);
	}
	return { apply, ankleHeight };
}
